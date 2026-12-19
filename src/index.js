const DRAND_URL =
  "https://drand.cloudflare.com/52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971/public/latest";
const RANDOM_ORG_URL =
  "https://www.random.org/integers/?num=4&min=0&max=255&col=4&base=10&format=plain&rnd=new";
const LFD_QRNG_URL =
  "https://lfdr.de/qrng_api/qrng?length=4&format=HEX";
const EXTERNAL_TIMEOUT_MS = 420;
const QUANTUM_TIMEOUT_MS = 2000;

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { "cache-control": "no-cache" },
    });
  } finally {
    clearTimeout(timer);
  }
}

function hexToBytes(hex) {
  if (typeof hex !== "string" || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

async function fetchDrandEntropy() {
  try {
    const res = await fetchWithTimeout(DRAND_URL, EXTERNAL_TIMEOUT_MS);
    if (!res.ok) return null;
    const data = await res.json();
    const bytes = hexToBytes(data.randomness);
    if (!bytes || bytes.length === 0) return null;
    return {
      source: "drand-quicknet",
      round: typeof data.round === "number" ? data.round : null,
      bytes,
    };
  } catch {
    return null;
  }
}

async function fetchRandomOrgEntropy() {
  try {
    const res = await fetchWithTimeout(RANDOM_ORG_URL, EXTERNAL_TIMEOUT_MS);
    if (!res.ok) return null;
    const text = await res.text();
    const nums = text
      .trim()
      .split(/\s+/)
      .map((s) => Number.parseInt(s, 10))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 255);
    if (nums.length === 0) return null;
    return {
      source: "random.org-atmospheric",
      bytes: new Uint8Array(nums),
    };
  } catch {
    return null;
  }
}

async function fetchLfdQuantumEntropy() {
  try {
    const res = await fetchWithTimeout(LFD_QRNG_URL, QUANTUM_TIMEOUT_MS);
    if (!res.ok) return null;
    const data = await res.json();
    const rawHex = typeof data.qrn === "string" ? data.qrn.trim() : "";
    const bytes = hexToBytes(rawHex);
    if (!bytes || bytes.length === 0) return null;
    return {
      source: "lfd-quantum-optics",
      rawHex: rawHex.toLowerCase(),
      bytes,
    };
  } catch {
    return null;
  }
}

async function handleApiFlip(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, OPTIONS",
        "cache-control": "no-store",
      },
    });
  }

  if (request.method !== "GET") {
    return Response.json(
      { error: "Method not allowed" },
      { status: 405, headers: { "cache-control": "no-store" } }
    );
  }

  const startMs = Date.now();
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "quantum" ? "quantum" : "cloud";
  const rawJitter = (url.searchParams.get("jitter") || "").slice(0, 64);

  const edgeBytes = new Uint8Array(32);
  crypto.getRandomValues(edgeBytes);

  const metaEncoder = new TextEncoder();
  const metaBytes = metaEncoder.encode(`${Date.now()}|${rawJitter}|${mode}|${request.cf?.colo || ""}`);

  const chunks = [edgeBytes, metaBytes];
  const sources = [];
  let drandRound = null;
  let quantumRaw = null;

  if (mode === "quantum") {
    const [quantumResult, drandResult] = await Promise.all([
      fetchLfdQuantumEntropy(),
      fetchDrandEntropy(),
    ]);
    if (quantumResult) {
      chunks.push(quantumResult.bytes);
      sources.push(quantumResult.source);
      quantumRaw = quantumResult.rawHex;
    }
    if (drandResult) {
      chunks.push(drandResult.bytes);
      sources.push(drandResult.source);
      drandRound = drandResult.round;
    }
  } else {
    const [drandResult, randomOrgResult] = await Promise.all([
      fetchDrandEntropy(),
      fetchRandomOrgEntropy(),
    ]);
    if (drandResult) {
      chunks.push(drandResult.bytes);
      sources.push(drandResult.source);
      drandRound = drandResult.round;
    }
    if (randomOrgResult) {
      chunks.push(randomOrgResult.bytes);
      sources.push(randomOrgResult.source);
    }
  }

  sources.push("cf-edge-csprng");

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const combined = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }

  const digestBuf = await crypto.subtle.digest("SHA-256", combined);
  const digest = new Uint8Array(digestBuf);
  const isTails = (digest[0] & 1) === 1;
  const entropyHex = bytesToHex(digest.subarray(0, 8));
  const colo = request.cf?.colo || "EDGE";
  const latencyMs = Date.now() - startMs;

  console.log(
    JSON.stringify({
      event: "api_flip",
      mode,
      sources,
      drandRound,
      hasQuantum: Boolean(quantumRaw),
      colo,
      latencyMs,
    })
  );

  return Response.json(
    {
      mode,
      result: isTails ? "tails" : "heads",
      isTails,
      entropyHex,
      quantumRaw,
      sources,
      drandRound,
      colo,
      latencyMs,
    },
    {
      status: 200,
      headers: {
        "cache-control": "no-store, no-cache, must-revalidate",
        "access-control-allow-origin": "*",
      },
    }
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/flip") {
      return handleApiFlip(request);
    }
    if (url.pathname.startsWith("/api/")) {
      return Response.json(
        { error: "Not found" },
        { status: 404, headers: { "cache-control": "no-store" } }
      );
    }
    return env.ASSETS.fetch(request);
  },
};
