(function () {
  "use strict";

  var data = window.IChingData;
  var overlay = document.getElementById("oracleOverlay");
  if (!data || !overlay) return;

  var bridge = window.__flipcoinBridge || {
    isMuted: function () { return false; },
    getAudio: function () { return null; },
    triggerHaptic: function () {},
    emitBurst: function () {},
    randBit: function () {
      var b = new Uint32Array(1);
      crypto.getRandomValues(b);
      return b[0] & 1;
    }
  };

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function levelClass(level) {
    if (level === "上上" || level === "中上") return "good";
    if (level === "中下" || level === "下下") return "bad";
    return "mid";
  }

  function randBit() {
    return bridge.randBit ? bridge.randBit() : 0;
  }

  // === 专属传统 Web Audio 音效 ===
  function playAudio(fn) {
    if (bridge.isMuted && bridge.isMuted()) return;
    if (!bridge.getAudio) return;
    var pair = bridge.getAudio();
    if (!pair || !pair.ctx || !pair.dest) return;
    var ctx = pair.ctx;
    if (ctx.state === "running") {
      fn(ctx, pair.dest);
    } else {
      ctx.resume().then(function () {
        if (!bridge.isMuted() && ctx.state === "running") fn(ctx, pair.dest);
      }).catch(function () {});
    }
  }

  // 三枚古铜钱齐落清响
  function playCopperCoinsToss() {
    playAudio(function (ctx, dest) {
      var offsets = [0, 0.055, 0.115];
      var baseFreqs = [1480, 1690, 1560];
      offsets.forEach(function (off, idx) {
        var t0 = ctx.currentTime + off;
        var f = baseFreqs[idx];
        [f, f * 1.84, f * 2.91].forEach(function (freq, k) {
          var osc = ctx.createOscillator();
          var g = ctx.createGain();
          osc.type = k === 0 ? "triangle" : "sine";
          osc.frequency.setValueAtTime(freq, t0);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.985, t0 + 0.19);
          var amp = [0.22, 0.13, 0.06][k];
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(amp, t0 + 0.003);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.19 - k * 0.03);
          osc.connect(g);
          g.connect(dest);
          osc.start(t0);
          osc.stop(t0 + 0.21);
        });
      });
    });
  }

  // 梅花易数古风五声音阶拨弦与玉磬
  function playGuqinChime() {
    playAudio(function (ctx, dest) {
      var notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (freq, i) {
        var t0 = ctx.currentTime + i * 0.12;
        var osc = ctx.createOscillator();
        var osc2 = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = "sine";
        osc2.type = "triangle";
        osc.frequency.setValueAtTime(freq, t0);
        osc2.frequency.setValueAtTime(freq * 2, t0);
        var g2 = ctx.createGain();
        g2.gain.value = 0.18;
        osc2.connect(g2);
        g2.connect(g);
        osc.connect(g);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.18, t0 + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.95);
        g.connect(dest);
        osc.start(t0);
        osc2.start(t0);
        osc.stop(t0 + 1.0);
        osc2.stop(t0 + 1.0);
      });
    });
  }

  // 投圣杯：合掌轻叩声（双木杯相碰）
  function playWoodClasp() {
    playAudio(function (ctx, dest) {
      var t0 = ctx.currentTime;
      [480, 860].forEach(function (base, i) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(base, t0);
        osc.frequency.exponentialRampToValueAtTime(base * 0.78, t0 + 0.032);
        var amp = i === 0 ? 0.16 : 0.10;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.036);
        osc.connect(g);
        g.connect(dest);
        osc.start(t0);
        osc.stop(t0 + 0.04);
      });
      var len = Math.floor(ctx.sampleRate * 0.014);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var ch = buf.getChannelData(0);
      for (var k = 0; k < len; k++) {
        ch[k] = (Math.random() * 2 - 1) * (1 - k / len);
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1120;
      bp.Q.value = 2.0;
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(0.11, t0);
      ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.015);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      src.start(t0);
    });
  }

  // 投圣杯：物理撞击帧实时触发硬木咔哒声（支持能量衰减与左右声像）
  function playWoodHit(energy, pitch, pan) {
    var e = Math.max(0.03, Math.min(1, energy == null ? 0.5 : energy));
    var p = pitch == null ? 1.0 : pitch;
    playAudio(function (ctx, dest) {
      var t0 = ctx.currentTime;
      var out = dest;
      if (ctx.createStereoPanner) {
        var sp = ctx.createStereoPanner();
        sp.pan.value = Math.max(-1, Math.min(1, pan || 0));
        sp.connect(dest);
        out = sp;
      }

      [560, 1060, 1840].forEach(function (base, i) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(base * p, t0);
        osc.frequency.exponentialRampToValueAtTime(base * p * 0.82, t0 + 0.045);
        var amp = e * [0.46, 0.30, 0.18][i];
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(Math.max(0.0002, amp), t0 + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.052);
        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.056);
      });

      var len = Math.floor(ctx.sampleRate * 0.018);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var ch = buf.getChannelData(0);
      for (var k = 0; k < len; k++) {
        ch[k] = (Math.random() * 2 - 1) * (1 - k / len);
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1380 * p;
      bp.Q.value = 2.3;
      var ng = ctx.createGain();
      ng.gain.setValueAtTime(Math.max(0.001, e * 0.38), t0);
      ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.018);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      src.start(t0);
    });
  }

  // === 饱满对称双面月牙木质筊杯 SVG 与 3D 厚度切片 ===
  // 严格关于 y=100 对称，保证 rotateX(180deg) 后正反面与边缘切片完全重合
  var CUP_PATH = "M 114 14 C 2 28, 2 172, 114 186 C 84 146, 84 54, 114 14 Z";
  var CUP_SLICES = [
    { z: -7.5, color: "#540c05" },
    { z: -5.8, color: "#620f07" },
    { z: -4.0, color: "#721309" },
    { z: -2.2, color: "#80170b" },
    { z: 0.0,  color: "#8d1c0e" },
    { z: 2.2,  color: "#962211" },
    { z: 4.0,  color: "#9d2a15" },
    { z: 5.8,  color: "#a3331a" },
    { z: 7.5,  color: "#a83b1e" }
  ];

  function crescentEdgeSvg(mirror, shade) {
    var flip = mirror ? ' transform="translate(150,0) scale(-1,1)"' : "";
    return (
      '<svg viewBox="0 0 150 200" xmlns="http://www.w3.org/2000/svg">' +
      '<g' + flip + '>' +
      '<path d="' + CUP_PATH + '" fill="' + shade + '" stroke="#3b0703" stroke-width="1.5" stroke-linejoin="round"/>' +
      '</g></svg>'
    );
  }

  function crescentCupSvg(isFlat, mirror) {
    var side = mirror ? "R" : "L";
    var flip = mirror ? ' transform="translate(150,0) scale(-1,1)"' : "";
    var cx = mirror ? 89 : 61;

    if (isFlat) {
      // 阳面（平面 · 浅原木切面 + 红漆外沿 + 正向「阳 / 平面」烙印）
      var gradId = "sbFlatGrad" + side;
      var clipId = "sbFlatClip" + side;
      return (
        '<svg viewBox="0 0 150 200" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
        '<linearGradient id="' + gradId + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#fcf2de"/>' +
        '<stop offset="52%" stop-color="#ebd4ac"/>' +
        '<stop offset="100%" stop-color="#cca572"/>' +
        '</linearGradient>' +
        '<clipPath id="' + clipId + '"><path d="' + CUP_PATH + '"/></clipPath>' +
        '</defs>' +
        '<g' + flip + '>' +
        '<path d="' + CUP_PATH + '" fill="url(#' + gradId + ')" stroke="#8f1e10" stroke-width="5.5" stroke-linejoin="round"/>' +
        '<g clip-path="url(#' + clipId + ')">' +
        '<path d="M 96 18 C 18 40, 18 160, 96 182" fill="none" stroke="#a87a46" stroke-opacity="0.34" stroke-width="2.1"/>' +
        '<path d="M 88 22 C 26 48, 26 152, 88 178" fill="none" stroke="#a87a46" stroke-opacity="0.26" stroke-width="1.5"/>' +
        '<path d="M 76 28 C 36 58, 36 142, 76 172" fill="none" stroke="#996a38" stroke-opacity="0.22" stroke-width="1.3"/>' +
        '<path d="M 65 38 C 46 66, 46 134, 65 162" fill="none" stroke="#a87a46" stroke-opacity="0.28" stroke-width="1.6"/>' +
        '<path d="M 99 42 C 74 72, 74 128, 99 158" fill="none" stroke="#8f6333" stroke-opacity="0.20" stroke-width="1.2"/>' +
        '<ellipse cx="52" cy="144" rx="5.5" ry="11" fill="none" stroke="#9c6c38" stroke-opacity="0.22" stroke-width="1.2"/>' +
        '<ellipse cx="52" cy="144" rx="2.4" ry="5" fill="#9c6c38" fill-opacity="0.14"/>' +
        '</g>' +
        '<path d="' + CUP_PATH + '" fill="none" stroke="rgba(255,250,236,0.52)" stroke-width="1.6" stroke-linejoin="round"/>' +
        '</g>' +
        // 正向烙印（置于 mirror <g> 外，避免右杯反字）
        '<g>' +
        '<circle cx="' + cx + '" cy="100" r="18" fill="rgba(255,248,232,0.50)" stroke="#9c6c38" stroke-width="1.4" stroke-opacity="0.82"/>' +
        '<text x="' + cx + '" y="99" text-anchor="middle" dominant-baseline="middle" fill="#6b3e17" font-size="18" font-weight="800" font-family="PingFang SC,Hiragino Sans GB,Microsoft YaHei,serif">阳</text>' +
        '<text x="' + cx + '" y="112" text-anchor="middle" dominant-baseline="middle" fill="#8b5526" font-size="8.5" font-weight="700" font-family="PingFang SC,Hiragino Sans GB,Microsoft YaHei,sans-serif">平面</text>' +
        '</g>' +
        '</svg>'
      );
    }

    // 阴面（凸面 · 油亮朱红大漆拱背 + 弧脊高光 + 正向暗金「阴 / 凸背」印记）
    var rGradId = "sbConvexGrad" + side;
    var rClipId = "sbConvexClip" + side;
    var rRimId = "sbConvexRim" + side;
    return (
      '<svg viewBox="0 0 150 200" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<radialGradient id="' + rGradId + '" cx="40%" cy="38%" r="68%">' +
      '<stop offset="0%" stop-color="#ff6d4f"/>' +
      '<stop offset="32%" stop-color="#c72414"/>' +
      '<stop offset="76%" stop-color="#6e0e06"/>' +
      '<stop offset="100%" stop-color="#3b0502"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + rRimId + '" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="rgba(28,2,1,0.52)"/>' +
      '<stop offset="45%" stop-color="rgba(255,140,112,0.08)"/>' +
      '<stop offset="100%" stop-color="rgba(28,2,1,0.60)"/>' +
      '</linearGradient>' +
      '<clipPath id="' + rClipId + '"><path d="' + CUP_PATH + '"/></clipPath>' +
      '</defs>' +
      '<g' + flip + '>' +
      '<path d="' + CUP_PATH + '" fill="url(#' + rGradId + ')" stroke="#3d0602" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<g clip-path="url(#' + rClipId + ')">' +
      '<path d="' + CUP_PATH + '" fill="url(#' + rRimId + ')"/>' +
      // 拱脊立体高光带
      '<path d="M 88 26 C 28 54, 28 146, 88 174" fill="none" stroke="#ffb6a0" stroke-opacity="0.42" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M 84 30 C 32 58, 32 142, 84 170" fill="none" stroke="#ffe2d6" stroke-opacity="0.58" stroke-width="3.2" stroke-linecap="round"/>' +
      // 边缘暗影内折线
      '<path d="M 106 18 C 80 56, 80 144, 106 182" fill="none" stroke="#2d0301" stroke-opacity="0.55" stroke-width="7"/>' +
      '</g>' +
      '<path d="' + CUP_PATH + '" fill="none" stroke="rgba(255,165,130,0.22)" stroke-width="1.4" stroke-linejoin="round"/>' +
      '</g>' +
      // 正向暗金印记（置于 mirror <g> 外，避免右杯反字）
      '<g>' +
      '<circle cx="' + cx + '" cy="100" r="18" fill="rgba(68,7,3,0.46)" stroke="rgba(255,212,138,0.72)" stroke-width="1.3"/>' +
      '<text x="' + cx + '" y="99" text-anchor="middle" dominant-baseline="middle" fill="#ffe2aa" font-size="18" font-weight="800" font-family="PingFang SC,Hiragino Sans GB,Microsoft YaHei,serif">阴</text>' +
      '<text x="' + cx + '" y="112" text-anchor="middle" dominant-baseline="middle" fill="#f0bd72" font-size="8.5" font-weight="700" font-family="PingFang SC,Hiragino Sans GB,Microsoft YaHei,sans-serif">凸背</text>' +
      '</g>' +
      '</svg>'
    );
  }

  function buildCup3dHtml(mirror) {
    var html = '<div class="sb-face back">' + crescentCupSvg(false, mirror) + '</div>';
    for (var i = 0; i < CUP_SLICES.length; i++) {
      var s = CUP_SLICES[i];
      html += '<div class="sb-edge" style="transform:translateZ(' + s.z + 'px)">' + crescentEdgeSvg(mirror, s.color) + '</div>';
    }
    html += '<div class="sb-face front">' + crescentCupSvg(true, mirror) + '</div>';
    return html;
  }

  function faceTagText(isFlat) {
    return isFlat ? "阳面 · 平面" : "阴面 · 凸背";
  }

  function setTagState(el, state) {
    if (!el) return;
    el.classList.remove("is-flat", "is-convex", "is-tossing");
    if (state === "tossing") {
      el.classList.add("is-tossing");
      el.textContent = "掷出中…";
    } else if (state === "flat") {
      el.classList.add("is-flat");
      el.textContent = "阳面 · 平面";
    } else {
      el.classList.add("is-convex");
      el.textContent = "阴面 · 凸背";
    }
  }

  // === 状态与外壳 ===
  var activeTab = "liuyao";
  var lyState = { question: "", rows: [], busy: false, autoTimer: null };
  var mhState = { mode: "number", question: "", n1: "", n2: "", n3: "", text: "", result: null, busy: false };
  var sbState = {
    question: "",
    mode: "single",
    streak: 0,
    sCount: 0,
    xCount: 0,
    yCount: 0,
    last: null,
    busy: false,
    leftFlat: true,
    rightFlat: false,
    rafId: null,
    poseL: { x: 0, y: 0, rz: -14, flat: true },
    poseR: { x: 0, y: 0, rz: 14, flat: false }
  };

  function cancelShengbeiAnim() {
    if (sbState.rafId !== null) {
      cancelAnimationFrame(sbState.rafId);
      sbState.rafId = null;
    }
    sbState.busy = false;
  }

  function buildShell() {
    overlay.innerHTML =
      '<div class="oracle-nav">' +
      '  <button class="oracle-back" id="oracleBack" type="button">← 返回</button>' +
      '  <div class="oracle-tabs" role="tablist">' +
      '    <button class="oracle-tab" data-tab="liuyao" type="button">六爻</button>' +
      '    <button class="oracle-tab" data-tab="meihua" type="button">梅花易数</button>' +
      '    <button class="oracle-tab" data-tab="shengbei" type="button">投圣杯</button>' +
      '  </div>' +
      '  <span class="oracle-nav-spacer" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="oracle-scroll" id="oracleScroll">' +
      '  <div class="oracle-container" id="oracleBody"></div>' +
      '</div>';

    document.getElementById("oracleBack").addEventListener("click", closeOracle);
    var tabs = overlay.querySelectorAll(".oracle-tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener("click", function () {
        switchTab(this.getAttribute("data-tab"));
      });
    }
  }

  function openOracle(tab) {
    if (!overlay.innerHTML.trim()) buildShell();
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    switchTab(tab || "liuyao");
  }

  function closeOracle() {
    if (lyState.autoTimer) {
      clearTimeout(lyState.autoTimer);
      lyState.autoTimer = null;
      lyState.busy = false;
    }
    cancelShengbeiAnim();
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function switchTab(tab) {
    if (lyState.autoTimer) {
      clearTimeout(lyState.autoTimer);
      lyState.autoTimer = null;
      lyState.busy = false;
    }
    cancelShengbeiAnim();
    activeTab = tab;
    var tabs = overlay.querySelectorAll(".oracle-tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("active", tabs[i].getAttribute("data-tab") === tab);
    }
    var scroll = document.getElementById("oracleScroll");
    if (scroll) scroll.scrollTop = 0;

    if (tab === "liuyao") renderLiuyao();
    else if (tab === "meihua") renderMeihua();
    else renderShengbei();
  }

  function hexTrioHtml(mainHex, mutHex, chgHex, movingCount) {
    var third = movingCount > 0
      ? '<div class="o-hex-box"><div class="o-hex-label">变卦（结局）</div><div class="o-hex-sym">' + chgHex.hex.symbol + '</div><div class="o-hex-name">' + chgHex.hex.name + '</div><div class="o-hex-sub">' + chgHex.upper.nature + chgHex.lower.nature + ' · 第' + chgHex.hex.num + '卦</div></div>'
      : '<div class="o-hex-box"><div class="o-hex-label">变卦（结局）</div><div class="o-hex-sym" style="opacity:.35">' + mainHex.hex.symbol + '</div><div class="o-hex-name" style="color:#8f8f9b">静卦无变</div><div class="o-hex-sub">以本卦为主断</div></div>';
    return (
      '<div class="o-hex-trio">' +
      '  <div class="o-hex-box"><div class="o-hex-label">本卦（当下）</div><div class="o-hex-sym">' + mainHex.hex.symbol + '</div><div class="o-hex-name">' + mainHex.hex.name + '</div><div class="o-hex-sub">' + mainHex.upper.nature + mainHex.lower.nature + ' · 第' + mainHex.hex.num + '卦</div></div>' +
      '  <div class="o-hex-box"><div class="o-hex-label">互卦（过程）</div><div class="o-hex-sym">' + mutHex.hex.symbol + '</div><div class="o-hex-name">' + mutHex.hex.name + '</div><div class="o-hex-sub">' + mutHex.upper.nature + mutHex.lower.nature + ' · 第' + mutHex.hex.num + '卦</div></div>' +
      third +
      '</div>'
    );
  }

  // =========================================================================
  // 模块 1：六爻（三枚古铜钱 3D 摇卦）
  // =========================================================================
  function coinHtml(idx) {
    return (
      '<div class="ly-coin-slot">' +
      '  <div class="ly-coin-wrap" id="lyCoin' + idx + '">' +
      '    <div class="ly-face front">' +
      '      <span class="ly-char t">乾</span><span class="ly-char b">隆</span>' +
      '      <span class="ly-char l">宝</span><span class="ly-char r">通</span>' +
      '      <div class="ly-hole"></div>' +
      '    </div>' +
      '    <div class="ly-face back">' +
      '      <span class="ly-cloud l"></span><span class="ly-cloud r"></span>' +
      '      <div class="ly-hole"></div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="ly-coin-shadow"></div>' +
      '  <div class="ly-coin-label" id="lyCoinLbl' + idx + '">铜钱 ' + (idx + 1) + '</div>' +
      '</div>'
    );
  }

  function renderLiuyao() {
    var body = document.getElementById("oracleBody");
    var nextPos = lyState.rows.length + 1;
    var done = lyState.rows.length >= 6;
    var labels = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"];

    var rowsHtml = "";
    for (var i = 0; i < 6; i++) {
      var r = lyState.rows[i];
      if (!r) {
        rowsHtml += '<div class="ly-row"><div class="ly-pos">' + labels[i] + '</div><div class="ly-bar-wrap"><div class="ly-bar-empty"></div></div><div class="ly-meta">待摇</div></div>';
      } else {
        var bar = r.val === 1 ? '<div class="ly-bar-solid"></div>' : '<div class="ly-bar-broken"><span></span><span></span></div>';
        var mark = r.moving ? (r.val === 1 ? " ○ 老阳动" : " × 老阴动") : (r.val === 1 ? " 少阳" : " 少阴");
        rowsHtml += '<div class="ly-row' + (r.moving ? " moving" : "") + '"><div class="ly-pos">' + labels[i] + '</div><div class="ly-bar-wrap">' + bar + '</div><div class="ly-meta' + (r.moving ? " moving" : "") + '">' + data.yaoName(i, r.val) + mark + '</div></div>';
      }
    }

    var resultHtml = done ? buildLiuyaoResultHtml() : "";

    body.innerHTML =
      '<div class="oracle-hero">' +
      '  <h2 class="oracle-title">六爻摇卦</h2>' +
      '  <p class="oracle-sub">三枚古铜钱诚心六掷，自下而上成卦（背为阳3，字为阴2）</p>' +
      '</div>' +
      '<div class="o-card">' +
      '  <input class="o-input" id="lyQuestion" type="text" maxlength="80" placeholder="心中默念所问之事，如：近期事业发展如何？（选填）" value="' + escHtml(lyState.question) + '">' +
      '  <div class="ly-stage">' + coinHtml(0) + coinHtml(1) + coinHtml(2) + '</div>' +
      '  <div class="o-btn-row">' +
      (done
        ? '<button class="o-btn o-btn-gold" id="lyResetBtn" type="button">重新起卦</button>'
        : '<button class="o-btn o-btn-gold" id="lyShakeBtn" type="button">摇第 ' + nextPos + ' 爻</button>' +
          '<button class="o-btn o-btn-ghost" id="lyAutoBtn" type="button">一键六连摇</button>' +
          (lyState.rows.length > 0 ? '<button class="o-btn o-btn-ghost" id="lyResetBtn" type="button">重置</button>' : '')
      ) +
      '  </div>' +
      '</div>' +
      '<div class="o-card">' +
      '  <div class="ly-lines-card">' + rowsHtml + '</div>' +
      '</div>' +
      resultHtml;

    var qEl = document.getElementById("lyQuestion");
    qEl.addEventListener("input", function () { lyState.question = this.value; });

    var shakeBtn = document.getElementById("lyShakeBtn");
    var autoBtn = document.getElementById("lyAutoBtn");
    var resetBtn = document.getElementById("lyResetBtn");

    if (shakeBtn) shakeBtn.addEventListener("click", function () { shakeOneYao(false); });
    if (autoBtn) autoBtn.addEventListener("click", function () { shakeOneYao(true); });
    if (resetBtn) resetBtn.addEventListener("click", function () {
      if (lyState.autoTimer) clearTimeout(lyState.autoTimer);
      lyState.autoTimer = null;
      lyState.busy = false;
      lyState.rows = [];
      renderLiuyao();
    });
  }

  function shakeOneYao(autoContinue) {
    if (lyState.busy || lyState.rows.length >= 6) return;
    lyState.busy = true;

    // 3枚铜钱，每枚背面(阳)=3分，字面(阴)=2分；总分 6老阴(动) 7少阳 8少阴 9老阳(动)
    var coins = [randBit(), randBit(), randBit()]; // 1=背(阳) 0=字(阴)
    var sum = coins.reduce(function (a, b) { return a + (b ? 3 : 2); }, 0);
    var val = (sum === 7 || sum === 9) ? 1 : 0;
    var moving = (sum === 6 || sum === 9);

    var sBtn = document.getElementById("lyShakeBtn");
    var aBtn = document.getElementById("lyAutoBtn");
    if (sBtn) sBtn.disabled = true;
    if (aBtn) aBtn.disabled = true;

    playCopperCoinsToss();
    bridge.triggerHaptic("tap");

    var dur = autoContinue ? 460 : 720;
    for (var i = 0; i < 3; i++) {
      var el = document.getElementById("lyCoin" + i);
      var lbl = document.getElementById("lyCoinLbl" + i);
      if (el) {
        el.classList.remove("tossing");
        el.style.setProperty("--dur", (dur + i * 55) + "ms");
        // 背面(阳)为 rotateX(180deg)，字面(阴)为 0deg
        el.style.setProperty("--end-rx", coins[i] ? "180deg" : "0deg");
        el.style.setProperty("--end-rz", ((i - 1) * 14) + "deg");
        void el.offsetWidth;
        el.classList.add("tossing");
      }
      if (lbl) lbl.textContent = "抛掷中...";
    }

    lyState.autoTimer = setTimeout(function () {
      lyState.autoTimer = null;
      lyState.rows.push({ val: val, moving: moving, sum: sum, coins: coins });
      lyState.busy = false;
      renderLiuyao();
      // 更新刚刚落定的铜钱文字标记
      for (var j = 0; j < 3; j++) {
        var lbl2 = document.getElementById("lyCoinLbl" + j);
        var ce = document.getElementById("lyCoin" + j);
        if (lbl2) lbl2.textContent = coins[j] ? "背 · 阳(3)" : "字 · 阴(2)";
        if (ce) ce.style.transform = "rotateX(" + (coins[j] ? 180 : 0) + "deg) rotateZ(" + ((j - 1) * 14) + "deg)";
      }

      if (lyState.rows.length === 6) {
        bridge.triggerHaptic("heads");
        var resEl = document.getElementById("lyResultCard");
        if (resEl && resEl.scrollIntoView) {
          setTimeout(function () { resEl.scrollIntoView({ behavior: "smooth", block: "start" }); }, 120);
        }
      } else if (autoContinue && activeTab === "liuyao" && overlay.classList.contains("open")) {
        lyState.autoTimer = setTimeout(function () { shakeOneYao(true); }, 110);
      }
    }, dur + 120);
  }

  function buildLiuyaoResultHtml() {
    var mainLines = lyState.rows.map(function (r) { return r.val; });
    var chgLines = lyState.rows.map(function (r) { return r.moving ? (1 - r.val) : r.val; });
    var movingPos = [];
    lyState.rows.forEach(function (r, idx) {
      if (r.moving) movingPos.push(data.yaoName(idx, r.val));
    });

    var mainHex = data.buildHexagram(mainLines);
    var mutHex = data.buildHexagram(data.getMutualLines(mainLines));
    var chgHex = data.buildHexagram(chgLines);

    var guideText = "";
    if (movingPos.length === 0) {
      guideText = "六爻安静（无动爻）：按朱熹古法，直接以本卦【" + mainHex.hex.name + "】卦辞断当前与大势。";
    } else if (movingPos.length === 1) {
      guideText = "独动一爻（" + movingPos[0] + "）：主看本卦【" + mainHex.hex.name + "】动爻之变，参看变卦【" + chgHex.hex.name + "】结局走向。";
    } else if (movingPos.length <= 3) {
      guideText = "动爻 " + movingPos.length + " 个（" + movingPos.join("、") + "）：本卦【" + mainHex.hex.name + "】为因，变卦【" + chgHex.hex.name + "】为果，合参最准。";
    } else {
      guideText = "动爻较多（" + movingPos.join("、") + "）：局势变动剧烈，宜以变卦【" + chgHex.hex.name + "】作为最终趋势主导。";
    }

    var qTag = lyState.question.trim() ? '<div class="o-question-tag">所问：' + escHtml(lyState.question.trim()) + '</div>' : "";
    return (
      '<div class="o-card o-result-card" id="lyResultCard">' +
      qTag +
      '  <div class="o-res-head">' +
      '    <div class="o-res-title">' + mainHex.hex.symbol + ' ' + mainHex.hex.name + (movingPos.length ? ' → ' + chgHex.hex.short : '') + '</div>' +
      '    <span class="o-level ' + levelClass(mainHex.hex.level) + '">' + mainHex.hex.level + '</span>' +
      '  </div>' +
      hexTrioHtml(mainHex, mutHex, chgHex, movingPos.length) +
      '  <blockquote class="o-quote">卦辞：' + mainHex.hex.judgement + '</blockquote>' +
      '  <p class="o-summary">' + mainHex.hex.meaning + '<br>' + guideText + '</p>' +
      '  <div class="o-grid">' +
      '    <div class="o-aspect"><b>事业 / 学业</b>' + mainHex.hex.career + '</div>' +
      '    <div class="o-aspect"><b>感情 / 人际</b>' + mainHex.hex.love + '</div>' +
      '    <div class="o-aspect"><b>财运 / 时机</b>' + mainHex.hex.wealth + '</div>' +
      '    <div class="o-aspect"><b>行动建议</b>' + mainHex.hex.advice + (movingPos.length ? '（后期留意转向【' + chgHex.hex.short + '】：' + chgHex.hex.advice + '）' : '') + '</div>' +
      '  </div>' +
      '</div>'
    );
  }

  // =========================================================================
  // 模块 2：梅花易数（3D 八卦罗盘 + 体用五行生克）
  // =========================================================================
  function getShichenIndex(hour) {
    return Math.floor(((hour + 1) % 24) / 2) + 1; // 子1 丑2 ... 亥12
  }
  function getShichenName(idx) {
    return ["", "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"][idx] || "子";
  }

  function renderMeihua() {
    var body = document.getElementById("oracleBody");
    var now = new Date();
    var shichen = getShichenIndex(now.getHours());

    var inputPanel = "";
    if (mhState.mode === "number") {
      inputPanel =
        '<div class="mh-num-grid">' +
        '  <div class="mh-field"><label>上卦数</label><input class="o-input" id="mhN1" type="number" inputmode="numeric" placeholder="如 18" value="' + escHtml(mhState.n1) + '"></div>' +
        '  <div class="mh-field"><label>下卦数</label><input class="o-input" id="mhN2" type="number" inputmode="numeric" placeholder="如 26" value="' + escHtml(mhState.n2) + '"></div>' +
        '  <div class="mh-field"><label>动爻数（可选）</label><input class="o-input" id="mhN3" type="number" inputmode="numeric" placeholder="自动" value="' + escHtml(mhState.n3) + '"></div>' +
        '</div>';
    } else if (mhState.mode === "time") {
      inputPanel =
        '<div class="mh-time-info">当前公历：<b>' + now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 ' +
        String(now.getHours()).padStart(2, "0") + ':' + String(now.getMinutes()).padStart(2, "0") + '</b><br>' +
        '时辰：<b>' + getShichenName(shichen) + '时（' + shichen + '）</b> · 点击下方「演易起卦」按月+日+时辰演卦</div>';
    } else {
      inputPanel =
        '<div style="margin-top:8px"><input class="o-input" id="mhText" type="text" maxlength="60" placeholder="输入任意一词一句（如：风和日丽）" value="' + escHtml(mhState.text) + '"></div>';
    }

    // 生成八方卦符
    var triOrder = [1, 2, 3, 4, 8, 7, 6, 5];
    var triHtml = "";
    for (var i = 0; i < 8; i++) {
      var deg = i * 45;
      var t = data.TRIGRAMS[triOrder[i]];
      triHtml += '<span class="mh-trigram-pt" style="transform:rotate(' + deg + 'deg) translate(0,-76px) translate(-50%,-50%)">' + t.symbol + '</span>';
    }

    body.innerHTML =
      '<div class="oracle-hero">' +
      '  <h2 class="oracle-title meihua">梅花易数</h2>' +
      '  <p class="oracle-sub">数字 / 时间 / 文字起卦，体用五行生克断吉凶</p>' +
      '</div>' +
      '<div class="o-card">' +
      '  <div class="mh-modes">' +
      '    <button class="mh-mode-btn' + (mhState.mode === "number" ? " active" : "") + '" data-mh="number" type="button">数字起卦</button>' +
      '    <button class="mh-mode-btn' + (mhState.mode === "time" ? " active" : "") + '" data-mh="time" type="button">时间起卦</button>' +
      '    <button class="mh-mode-btn' + (mhState.mode === "text" ? " active" : "") + '" data-mh="text" type="button">文字起卦</button>' +
      '  </div>' +
      '  <input class="o-input" id="mhQuestion" type="text" maxlength="80" placeholder="输入所占之事（选填）" value="' + escHtml(mhState.question) + '">' +
      inputPanel +
      '  <div class="o-btn-row">' +
      '    <button class="o-btn o-btn-jade" id="mhCastBtn" type="button">演易起卦</button>' +
      (mhState.mode === "number" ? '<button class="o-btn o-btn-ghost" id="mhRandBtn" type="button">随机采数</button>' : '') +
      '  </div>' +
      '</div>' +
      '<div class="o-card mh-stage">' +
      '  <div class="mh-compass-3d" id="mhCompass">' +
      '    <div class="mh-ring-outer">' + triHtml + '</div>' +
      '    <div class="mh-ring-inner"><div class="mh-taiji"></div></div>' +
      '  </div>' +
      '</div>' +
      (mhState.result ? buildMeihuaResultHtml(mhState.result) : "");

    var modeBtns = body.querySelectorAll(".mh-mode-btn");
    for (var j = 0; j < modeBtns.length; j++) {
      modeBtns[j].addEventListener("click", function () {
        mhState.mode = this.getAttribute("data-mh");
        renderMeihua();
      });
    }
    var qEl = document.getElementById("mhQuestion");
    qEl.addEventListener("input", function () { mhState.question = this.value; });
    var n1El = document.getElementById("mhN1");
    var n2El = document.getElementById("mhN2");
    var n3El = document.getElementById("mhN3");
    var txEl = document.getElementById("mhText");
    if (n1El) n1El.addEventListener("input", function () { mhState.n1 = this.value; });
    if (n2El) n2El.addEventListener("input", function () { mhState.n2 = this.value; });
    if (n3El) n3El.addEventListener("input", function () { mhState.n3 = this.value; });
    if (txEl) txEl.addEventListener("input", function () { mhState.text = this.value; });

    var randBtn = document.getElementById("mhRandBtn");
    if (randBtn) {
      randBtn.addEventListener("click", function () {
        var b = new Uint32Array(3);
        crypto.getRandomValues(b);
        mhState.n1 = String((b[0] % 99) + 1);
        mhState.n2 = String((b[1] % 99) + 1);
        mhState.n3 = String((b[2] % 6) + 1);
        renderMeihua();
      });
    }

    document.getElementById("mhCastBtn").addEventListener("click", castMeihua);
  }

  function mod1(n, base) {
    var v = Math.abs(Math.floor(n)) % base;
    return v === 0 ? base : v;
  }

  function castMeihua() {
    if (mhState.busy) return;
    mhState.busy = true;

    var now = new Date();
    var shichen = getShichenIndex(now.getHours());
    var upperId = 1;
    var lowerId = 1;
    var movingIdx = 0; // 0..5
    var basis = "";

    if (mhState.mode === "number") {
      var a = parseInt(mhState.n1, 10);
      var b = parseInt(mhState.n2, 10);
      if (isNaN(a) || isNaN(b)) {
        var rb = new Uint32Array(2);
        crypto.getRandomValues(rb);
        a = (rb[0] % 99) + 1;
        b = (rb[1] % 99) + 1;
        mhState.n1 = String(a);
        mhState.n2 = String(b);
      }
      var c = parseInt(mhState.n3, 10);
      upperId = mod1(a, 8);
      lowerId = mod1(b, 8);
      movingIdx = mod1(isNaN(c) ? (a + b + shichen) : c, 6) - 1;
      basis = "数起（上" + a + " · 下" + b + (isNaN(c) ? " + " + getShichenName(shichen) + "时" : " · 动" + c) + "）";
    } else if (mhState.mode === "time") {
      var yNum = (now.getFullYear() - 3) % 12 || 12;
      var mNum = now.getMonth() + 1;
      var dNum = now.getDate();
      upperId = mod1(yNum + mNum + dNum, 8);
      lowerId = mod1(yNum + mNum + dNum + shichen, 8);
      movingIdx = mod1(yNum + mNum + dNum + shichen, 6) - 1;
      basis = "时起（年支" + yNum + " + " + mNum + "月" + dNum + "日 + " + getShichenName(shichen) + "时）";
    } else {
      var txt = (mhState.text || "").trim() || (mhState.question || "").trim() || "梅花易数";
      var half = Math.max(1, Math.floor(txt.length / 2));
      var s1 = 0;
      var s2 = 0;
      for (var i = 0; i < txt.length; i++) {
        var code = txt.charCodeAt(i);
        if (i < half) s1 += code; else s2 += code;
      }
      if (s2 === 0) s2 = s1 + shichen;
      upperId = mod1(s1, 8);
      lowerId = mod1(s2, 8);
      movingIdx = mod1(s1 + s2 + shichen, 6) - 1;
      basis = "字起（" + escHtml(txt) + "）";
    }

    var lines = data.TRIGRAMS[lowerId].lines.concat(data.TRIGRAMS[upperId].lines);
    var chgLines = lines.slice();
    chgLines[movingIdx] = 1 - chgLines[movingIdx];

    var mainHex = data.buildHexagram(lines);
    var mutHex = data.buildHexagram(data.getMutualLines(lines));
    var chgHex = data.buildHexagram(chgLines);

    // 动爻在下卦(0..2)→下为用、上为体；动爻在上卦(3..5)→上为用、下为体
    var tiIsUpper = movingIdx < 3;
    var ti = tiIsUpper ? mainHex.upper : mainHex.lower;
    var yong = tiIsUpper ? mainHex.lower : mainHex.upper;
    var mutYong = tiIsUpper ? mutHex.lower : mutHex.upper;
    var chgYong = tiIsUpper ? chgHex.lower : chgHex.upper;

    var relMain = data.getElementRelation(ti.element, yong.element);
    var relMut = data.getElementRelation(ti.element, mutYong.element);
    var relChg = data.getElementRelation(ti.element, chgYong.element);

    var compass = document.getElementById("mhCompass");
    var btn = document.getElementById("mhCastBtn");
    if (btn) btn.disabled = true;
    if (compass) {
      compass.classList.remove("spinning");
      void compass.offsetWidth;
      compass.classList.add("spinning");
    }
    playGuqinChime();
    bridge.triggerHaptic("tap");

    setTimeout(function () {
      mhState.result = {
        basis: basis,
        question: mhState.question.trim(),
        mainHex: mainHex,
        mutHex: mutHex,
        chgHex: chgHex,
        movingIdx: movingIdx,
        ti: ti,
        yong: yong,
        relMain: relMain,
        relMut: relMut,
        relChg: relChg
      };
      mhState.busy = false;
      renderMeihua();
      bridge.triggerHaptic("heads");
      var card = document.getElementById("mhResultCard");
      if (card && card.scrollIntoView) {
        setTimeout(function () { card.scrollIntoView({ behavior: "smooth", block: "start" }); }, 100);
      }
    }, 1250);
  }

  function buildMeihuaResultHtml(r) {
    var qTag = r.question ? '<div class="o-question-tag">所问：' + escHtml(r.question) + '</div>' : "";
    return (
      '<div class="o-card o-result-card" id="mhResultCard">' +
      qTag +
      '  <div class="o-res-head">' +
      '    <div class="o-res-title">' + r.mainHex.hex.symbol + ' ' + r.mainHex.hex.name + ' → ' + r.chgHex.hex.short + '</div>' +
      '    <span class="o-level ' + levelClass(r.relChg.level) + '">' + r.relChg.badge + '</span>' +
      '  </div>' +
      '  <div class="o-tiyong">' +
      '    <span>体卦：<b>' + r.ti.name + '（' + r.ti.element + '）</b></span>' +
      '    <span>·</span>' +
      '    <span>用卦：<b>' + r.yong.name + '（' + r.yong.element + '）</b></span>' +
      '    <span class="badge">' + r.relMain.type + ' → ' + r.relMut.type + ' → ' + r.relChg.type + '</span>' +
      '  </div>' +
      hexTrioHtml(r.mainHex, r.mutHex, r.chgHex, 1) +
      '  <blockquote class="o-quote">起卦依据：' + r.basis + ' · 动爻：第 ' + (r.movingIdx + 1) + ' 爻（' + data.yaoName(r.movingIdx, r.mainHex.lines[r.movingIdx]) + '）<br>卦辞：' + r.mainHex.hex.judgement + '</blockquote>' +
      '  <p class="o-summary"><b>体用总断：</b>当前' + r.relMain.summary + '过程偏向' + r.relMut.type + '，最终' + r.relChg.summary + '</p>' +
      '  <div class="o-grid">' +
      '    <div class="o-aspect"><b>事业 / 学业</b>' + r.mainHex.hex.career + '</div>' +
      '    <div class="o-aspect"><b>感情 / 人际</b>' + r.mainHex.hex.love + '</div>' +
      '    <div class="o-aspect"><b>财运 / 时机</b>' + r.mainHex.hex.wealth + '</div>' +
      '    <div class="o-aspect"><b>综合建议</b>' + r.chgHex.hex.advice + '</div>' +
      '  </div>' +
      '</div>'
    );
  }

  // =========================================================================
  // 模块 3：投圣杯（3D 双月牙朱红木杯 · 真实刚体抛掷物理）
  // =========================================================================
  function applyCupTransform(cupEl, shadowEl, x, y, z, rx, ry, rz) {
    if (cupEl) {
      var scale = 1 + Math.max(0, z) * 0.00145;
      cupEl.style.transform =
        "translate3d(" + x.toFixed(1) + "px," + (y - z).toFixed(1) + "px,0px) " +
        "scale(" + scale.toFixed(4) + ") " +
        "rotateZ(" + rz.toFixed(1) + "deg) " +
        "rotateX(" + rx.toFixed(1) + "deg) " +
        "rotateY(" + ry.toFixed(1) + "deg)";
    }
    if (shadowEl) {
      var shScale = Math.max(0.45, 1 - z / 280);
      var shOp = Math.max(0.16, 0.88 - z / 220);
      shadowEl.style.transform =
        "translate3d(" + (x * 0.92).toFixed(1) + "px," + (y * 0.45 + 6).toFixed(1) + "px,0) " +
        "scale(" + shScale.toFixed(3) + "," + (shScale * 0.85).toFixed(3) + ")";
      shadowEl.style.opacity = shOp.toFixed(3);
    }
  }

  function buildShengbeiLampsHtml() {
    if (sbState.mode !== "three") return "";
    return (
      '<div class="sb-lamps" aria-label="三圣杯进度">' +
      '<span class="sb-lamp' + (sbState.streak >= 1 ? " lit" : "") + '"></span>' +
      '<span class="sb-lamp' + (sbState.streak >= 2 ? " lit" : "") + '"></span>' +
      '<span class="sb-lamp' + (sbState.streak >= 3 ? " lit" : "") + '"></span>' +
      '</div>'
    );
  }

  function buildShengbeiStatsHtml() {
    return (
      '<div class="sb-stats">' +
      '  <div class="sb-stat s"><b>' + sbState.sCount + '</b>圣杯</div>' +
      '  <div class="sb-stat x"><b>' + sbState.xCount + '</b>笑杯</div>' +
      '  <div class="sb-stat y"><b>' + sbState.yCount + '</b>阴杯</div>' +
      '</div>'
    );
  }

  function renderShengbei() {
    var body = document.getElementById("oracleBody");

    body.innerHTML =
      '<div class="oracle-hero">' +
      '  <h2 class="oracle-title shengbei">投圣杯（掷筊）</h2>' +
      '  <div class="sb-legend">' +
      '    <span class="sb-legend-item"><span class="sb-dot flat"></span>浅木平面 = 阳面</span>' +
      '    <span class="sb-legend-item"><span class="sb-dot convex"></span>朱红凸背 = 阴面</span>' +
      '    <span>· 一平一凸为圣杯</span>' +
      '  </div>' +
      '</div>' +
      '<div class="o-card">' +
      '  <div class="mh-modes" style="grid-template-columns:1fr 1fr">' +
      '    <button class="mh-mode-btn' + (sbState.mode === "single" ? " active" : "") + '" style="' + (sbState.mode === "single" ? "color:#ff9b8a" : "") + '" data-sb="single" type="button">单次掷筊</button>' +
      '    <button class="mh-mode-btn' + (sbState.mode === "three" ? " active" : "") + '" style="' + (sbState.mode === "three" ? "color:#ff9b8a" : "") + '" data-sb="three" type="button">三圣杯祈愿</button>' +
      '  </div>' +
      '  <input class="o-input" id="sbQuestion" type="text" maxlength="80" placeholder="输入所求之事，如：此事现在去做是否合适？（选填）" value="' + escHtml(sbState.question) + '">' +
      '  <div class="sb-stage" id="sbStage" title="点击掷筊">' +
      '    <div class="sb-cup-slot">' +
      '      <div class="sb-cup-arena">' +
      '        <div class="sb-shadow" id="sbShadowL"></div>' +
      '        <div class="sb-cup" id="sbCupL">' + buildCup3dHtml(false) + '</div>' +
      '      </div>' +
      '      <div class="sb-face-tag ' + (sbState.poseL.flat ? "is-flat" : "is-convex") + '" id="sbTagL">' + faceTagText(sbState.poseL.flat) + '</div>' +
      '    </div>' +
      '    <div class="sb-cup-slot">' +
      '      <div class="sb-cup-arena">' +
      '        <div class="sb-shadow" id="sbShadowR"></div>' +
      '        <div class="sb-cup" id="sbCupR">' + buildCup3dHtml(true) + '</div>' +
      '      </div>' +
      '      <div class="sb-face-tag ' + (sbState.poseR.flat ? "is-flat" : "is-convex") + '" id="sbTagR">' + faceTagText(sbState.poseR.flat) + '</div>' +
      '    </div>' +
      '  </div>' +
      '  <div id="sbLampsMount">' + buildShengbeiLampsHtml() + '</div>' +
      '  <div class="o-btn-row">' +
      '    <button class="o-btn o-btn-red" id="sbTossBtn" type="button">诚心掷筊</button>' +
      '    <button class="o-btn o-btn-ghost" id="sbResetBtn" type="button">清零</button>' +
      '  </div>' +
      '</div>' +
      '<div class="o-card" id="sbStatsMount">' + buildShengbeiStatsHtml() + '</div>' +
      '<div id="sbResultMount">' + (sbState.last ? buildShengbeiResultHtml(sbState.last) : "") + '</div>';

    // 按当前持久化姿态初始化，确保无闪跳
    applyCupTransform(
      document.getElementById("sbCupL"),
      document.getElementById("sbShadowL"),
      sbState.poseL.x,
      sbState.poseL.y,
      0,
      sbState.poseL.flat ? 0 : 180,
      0,
      sbState.poseL.rz
    );
    applyCupTransform(
      document.getElementById("sbCupR"),
      document.getElementById("sbShadowR"),
      sbState.poseR.x,
      sbState.poseR.y,
      0,
      sbState.poseR.flat ? 0 : 180,
      0,
      sbState.poseR.rz
    );

    var mBtns = body.querySelectorAll("[data-sb]");
    for (var i = 0; i < mBtns.length; i++) {
      mBtns[i].addEventListener("click", function () {
        cancelShengbeiAnim();
        sbState.mode = this.getAttribute("data-sb");
        sbState.streak = 0;
        renderShengbei();
      });
    }
    document.getElementById("sbQuestion").addEventListener("input", function () { sbState.question = this.value; });
    document.getElementById("sbTossBtn").addEventListener("click", tossShengbei);
    document.getElementById("sbStage").addEventListener("click", tossShengbei);
    document.getElementById("sbResetBtn").addEventListener("click", function () {
      cancelShengbeiAnim();
      sbState.sCount = 0;
      sbState.xCount = 0;
      sbState.yCount = 0;
      sbState.streak = 0;
      sbState.last = null;
      sbState.leftFlat = true;
      sbState.rightFlat = false;
      sbState.poseL = { x: 0, y: 0, rz: -14, flat: true };
      sbState.poseR = { x: 0, y: 0, rz: 14, flat: false };
      renderShengbei();
    });
  }

  function easeOutCubic(u) {
    return 1 - Math.pow(1 - u, 3);
  }

  function easeInOutQuad(u) {
    return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  }

  function planCup(idx, startPose, targetFlat, maxScatterX) {
    var isLeft = idx === 0;
    var gatherX = isLeft ? 24 : -24;
    var gatherY = -6;
    var gatherZ = 24;
    var gatherRz = isLeft ? -4 : 4;
    var gatherRy = isLeft ? 18 : -18;

    var startRx = startPose.flat ? 0 : 180;
    var endBaseRx = targetFlat ? 0 : 180;
    var extraTurns = Math.random() < 0.5 ? 2 : 3;
    var endRx = endBaseRx + extraTurns * 360;

    // 空中 Y 轴滚转必须严格是 360 的整数倍，确保落定后正背面与标签完全一致
    var ryDir = isLeft ? (Math.random() < 0.7 ? -1 : 1) : (Math.random() < 0.7 ? 1 : -1);
    var endRy = ryDir * 360;

    var endX = (Math.random() * 2 - 1) * maxScatterX;
    var endY = (Math.random() * 2 - 1) * 14;
    var endRz = isLeft ? (-30 + Math.random() * 40) : (-10 + Math.random() * 40);

    var d0 = isLeft ? (590 + Math.random() * 70) : (660 + Math.random() * 80);
    var h0 = 128 + Math.random() * 34;
    var d1 = 225 + Math.random() * 50;
    var h1 = 40 + Math.random() * 16;
    var d2 = 130 + Math.random() * 35;
    var h2 = 14 + Math.random() * 8;
    var d3 = 75 + Math.random() * 20;
    var h3 = 4 + Math.random() * 3;

    var bouncers = [
      { dur: d0, h: h0, energy: 0.72 + Math.random() * 0.14 },
      { dur: d1, h: h1, energy: 0.34 + Math.random() * 0.08 },
      { dur: d2, h: h2, energy: 0.15 + Math.random() * 0.05 },
      { dur: d3, h: h3, energy: 0.07 + Math.random() * 0.03 }
    ];

    var t = 0;
    for (var i = 0; i < bouncers.length; i++) {
      bouncers[i].t0 = t;
      t += bouncers[i].dur;
      bouncers[i].t1 = t;
      bouncers[i].fired = false;
    }

    var bounceTotal = t;
    var wobbleDur = targetFlat ? 480 : 150;
    var totalDur = 220 + bounceTotal + wobbleDur;

    return {
      isLeft: isLeft,
      startPose: startPose,
      startRx: startRx,
      targetFlat: targetFlat,
      gatherX: gatherX,
      gatherY: gatherY,
      gatherZ: gatherZ,
      gatherRz: gatherRz,
      gatherRy: gatherRy,
      endX: endX,
      endY: endY,
      endRx: endRx,
      endBaseRx: endBaseRx,
      endRy: endRy,
      endRz: endRz,
      bouncers: bouncers,
      bounceTotal: bounceTotal,
      wobbleDur: wobbleDur,
      totalDur: totalDur,
      pan: isLeft ? -0.35 : 0.35,
      pitch: isLeft ? (0.94 + Math.random() * 0.08) : (1.04 + Math.random() * 0.10),
      hitRxKick: (Math.random() < 0.5 ? 1 : -1) * (20 + Math.random() * 10),
      wobbleSign: isLeft ? -1 : 1,
      wobbleTapFired: false
    };
  }

  function evalCupAt(plan, elapsed, onHit) {
    var gatherDur = 220;
    if (elapsed <= gatherDur) {
      var u = easeInOutQuad(Math.max(0, elapsed / gatherDur));
      var shake = Math.sin(u * Math.PI * 4) * (1 - u * 0.35) * 6;
      return {
        x: plan.startPose.x + (plan.gatherX - plan.startPose.x) * u + shake * 0.45,
        y: plan.startPose.y + (plan.gatherY - plan.startPose.y) * u,
        z: plan.gatherZ * u + Math.abs(Math.sin(u * Math.PI * 4)) * 3.5,
        rx: plan.startRx + Math.sin(u * Math.PI * 4) * 5,
        ry: plan.gatherRy * u + shake * 0.7,
        rz: plan.startPose.rz + (plan.gatherRz - plan.startPose.rz) * u + shake * 0.65
      };
    }

    var bt = elapsed - gatherDur;
    if (bt < plan.bounceTotal) {
      var segIdx = 0;
      var seg = plan.bouncers[0];
      for (var i = 0; i < plan.bouncers.length; i++) {
        var b = plan.bouncers[i];
        if (bt >= b.t1 && !b.fired) {
          b.fired = true;
          if (onHit) onHit(b.energy, i, plan);
        }
        if (bt >= b.t0 && bt < b.t1) {
          segIdx = i;
          seg = b;
        }
      }
      var su = Math.max(0, Math.min(1, (bt - seg.t0) / seg.dur));
      var z = 4 * seg.h * su * (1 - su);

      // 水平位移与偏角在二弹结束前平滑减速到位
      var slideDur = plan.bouncers[2].t1;
      var slideU = Math.min(1, bt / slideDur);
      var slideE = easeOutCubic(slideU);
      var x = plan.gatherX + (plan.endX - plan.gatherX) * slideE;
      var y = plan.gatherY + (plan.endY - plan.gatherY) * slideE;
      var rz = plan.gatherRz + (plan.endRz - plan.gatherRz) * slideE;

      var rx, ry;
      if (segIdx === 0) {
        rx = plan.startRx + (plan.endRx - plan.startRx) * su;
        ry = plan.gatherRy + (plan.endRy - plan.gatherRy) * easeInOutQuad(su);
      } else if (segIdx === 1) {
        rx = plan.endRx + plan.hitRxKick * Math.sin(su * Math.PI);
        ry = plan.endRy + plan.wobbleSign * 14 * Math.sin(su * Math.PI);
      } else if (segIdx === 2) {
        rx = plan.endRx + plan.hitRxKick * 0.35 * Math.sin(su * Math.PI);
        ry = plan.endRy + plan.wobbleSign * 7 * Math.sin(su * Math.PI);
      } else {
        rx = plan.endRx;
        ry = plan.endRy + plan.wobbleSign * 3 * Math.sin(su * Math.PI);
      }

      return { x: x, y: y, z: z, rx: rx, ry: ry, rz: rz };
    }

    // 确保所有弹跳音效均已触发
    for (var j = 0; j < plan.bouncers.length; j++) {
      if (!plan.bouncers[j].fired) {
        plan.bouncers[j].fired = true;
        if (onHit) onHit(plan.bouncers[j].energy, j, plan);
      }
    }

    // 阶段 3：落地差异化余震收尾
    var wt = bt - plan.bounceTotal;
    if (wt < plan.wobbleDur) {
      var wu = wt / plan.wobbleDur;
      if (plan.targetFlat) {
        // 阳面朝上（弧背着地）→ 阻尼摇篮轻晃后停稳
        if (!plan.wobbleTapFired && wu >= 0.32) {
          plan.wobbleTapFired = true;
          playWoodHit(0.05, plan.pitch * 0.92, plan.pan);
        }
        var damp = Math.pow(1 - wu, 2.2);
        var osc = Math.sin(wu * Math.PI * 5);
        return {
          x: plan.endX,
          y: plan.endY,
          z: Math.abs(osc) * 1.8 * damp,
          rx: plan.endRx + Math.sin(wu * Math.PI * 3.5) * 7 * damp,
          ry: plan.endRy + osc * 18 * damp * plan.wobbleSign,
          rz: plan.endRz + Math.sin(wu * Math.PI * 2.5) * 3.5 * damp
        };
      }
      // 阴面朝上（平底着地）→ 干脆高阻尼微震归零
      var dampFlat = Math.pow(1 - wu, 3.0);
      return {
        x: plan.endX,
        y: plan.endY,
        z: 0,
        rx: plan.endRx,
        ry: plan.endRy + Math.sin(wu * Math.PI * 2) * 3.5 * dampFlat * plan.wobbleSign,
        rz: plan.endRz
      };
    }

    return {
      x: plan.endX,
      y: plan.endY,
      z: 0,
      rx: plan.endBaseRx,
      ry: 0,
      rz: plan.endRz
    };
  }

  function finishShengbeiToss(leftFlat, rightFlat, planL, planR) {
    sbState.rafId = null;
    sbState.leftFlat = leftFlat;
    sbState.rightFlat = rightFlat;
    sbState.poseL = { x: planL.endX, y: planL.endY, rz: planL.endRz, flat: leftFlat };
    sbState.poseR = { x: planR.endX, y: planR.endY, rz: planR.endRz, flat: rightFlat };

    var type = "sheng";
    if (leftFlat && rightFlat) type = "xiao";
    else if (!leftFlat && !rightFlat) type = "yin";

    var tripleHit = false;
    if (type === "sheng") {
      sbState.sCount += 1;
      sbState.streak = Math.min(3, sbState.streak + 1);
      if (sbState.mode === "three" && sbState.streak === 3) tripleHit = true;
    } else if (type === "xiao") {
      sbState.xCount += 1;
      sbState.streak = 0;
    } else {
      sbState.yCount += 1;
      sbState.streak = 0;
    }

    sbState.last = { type: type, tripleHit: tripleHit, question: sbState.question.trim() };
    sbState.busy = false;

    // 归一化角度，保持当前落点零跳变
    applyCupTransform(
      document.getElementById("sbCupL"),
      document.getElementById("sbShadowL"),
      sbState.poseL.x,
      sbState.poseL.y,
      0,
      leftFlat ? 0 : 180,
      0,
      sbState.poseL.rz
    );
    applyCupTransform(
      document.getElementById("sbCupR"),
      document.getElementById("sbShadowR"),
      sbState.poseR.x,
      sbState.poseR.y,
      0,
      rightFlat ? 0 : 180,
      0,
      sbState.poseR.rz
    );

    // 原地更新标签、指示灯、统计栏、结果卡片，绝不重建舞台
    setTagState(document.getElementById("sbTagL"), leftFlat ? "flat" : "convex");
    setTagState(document.getElementById("sbTagR"), rightFlat ? "flat" : "convex");
    var lampsMount = document.getElementById("sbLampsMount");
    if (lampsMount) lampsMount.innerHTML = buildShengbeiLampsHtml();
    var statsMount = document.getElementById("sbStatsMount");
    if (statsMount) statsMount.innerHTML = buildShengbeiStatsHtml();
    var resultMount = document.getElementById("sbResultMount");
    if (resultMount) resultMount.innerHTML = buildShengbeiResultHtml(sbState.last);
    var btn = document.getElementById("sbTossBtn");
    if (btn) btn.disabled = false;

    bridge.triggerHaptic(type === "sheng" ? "heads" : "tails");
    if (tripleHit && bridge.emitBurst) {
      bridge.emitBurst(window.innerWidth / 2, window.innerHeight * 0.36, 90, false);
    }
    if (tripleHit) {
      sbState.streak = 0;
      if (lampsMount) lampsMount.innerHTML = buildShengbeiLampsHtml();
    }
  }

  function tossShengbei() {
    if (sbState.busy) return;
    sbState.busy = true;

    var leftFlat = randBit() === 1;
    var rightFlat = randBit() === 1;

    var stage = document.getElementById("sbStage");
    var cupL = document.getElementById("sbCupL");
    var cupR = document.getElementById("sbCupR");
    var shL = document.getElementById("sbShadowL");
    var shR = document.getElementById("sbShadowR");
    var btn = document.getElementById("sbTossBtn");
    if (btn) btn.disabled = true;
    setTagState(document.getElementById("sbTagL"), "tossing");
    setTagState(document.getElementById("sbTagR"), "tossing");

    var stageW = stage ? stage.clientWidth : 480;
    var maxScatterX = stageW < 420 ? 10 : 22;

    var planL = planCup(0, sbState.poseL, leftFlat, maxScatterX);
    var planR = planCup(1, sbState.poseR, rightFlat, maxScatterX);
    var maxDur = Math.max(planL.totalDur, planR.totalDur);

    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      var rStart = performance.now();
      var rDur = 280;
      playWoodHit(0.55, 1.0, 0);
      function stepReduced(now) {
        var u = Math.min(1, (now - rStart) / rDur);
        var e = easeOutCubic(u);
        applyCupTransform(
          cupL, shL,
          planL.startPose.x + (planL.endX - planL.startPose.x) * e,
          planL.startPose.y + (planL.endY - planL.startPose.y) * e,
          Math.sin(u * Math.PI) * 18,
          planL.startRx + (planL.endBaseRx - planL.startRx) * e,
          0,
          planL.startPose.rz + (planL.endRz - planL.startPose.rz) * e
        );
        applyCupTransform(
          cupR, shR,
          planR.startPose.x + (planR.endX - planR.startPose.x) * e,
          planR.startPose.y + (planR.endY - planR.startPose.y) * e,
          Math.sin(u * Math.PI) * 18,
          planR.startRx + (planR.endBaseRx - planR.startRx) * e,
          0,
          planR.startPose.rz + (planR.endRz - planR.startPose.rz) * e
        );
        if (u < 1) {
          sbState.rafId = requestAnimationFrame(stepReduced);
        } else {
          finishShengbeiToss(leftFlat, rightFlat, planL, planR);
        }
      }
      sbState.rafId = requestAnimationFrame(stepReduced);
      return;
    }

    var startTs = performance.now();
    var claspPlayed = false;
    var firstTapHaptic = false;

    function onCupHit(energy, bounceIdx, plan) {
      playWoodHit(energy, plan.pitch * (1 + bounceIdx * 0.03), plan.pan);
      if (bounceIdx === 0 && !firstTapHaptic) {
        firstTapHaptic = true;
        bridge.triggerHaptic("tap");
      }
    }

    function step(now) {
      var elapsed = now - startTs;
      if (!claspPlayed && elapsed >= 95) {
        claspPlayed = true;
        playWoodClasp();
      }
      var pL = evalCupAt(planL, elapsed, onCupHit);
      var pR = evalCupAt(planR, elapsed, onCupHit);
      applyCupTransform(cupL, shL, pL.x, pL.y, pL.z, pL.rx, pL.ry, pL.rz);
      applyCupTransform(cupR, shR, pR.x, pR.y, pR.z, pR.rx, pR.ry, pR.rz);

      if (elapsed < maxDur) {
        sbState.rafId = requestAnimationFrame(step);
      } else {
        finishShengbeiToss(leftFlat, rightFlat, planL, planR);
      }
    }

    sbState.rafId = requestAnimationFrame(step);
  }

  function buildShengbeiResultHtml(r) {
    var title, level, cls, mean, adv;
    if (r.type === "sheng") {
      title = r.tripleHit ? "三圣杯大吉！" : "圣杯（允杯）";
      level = r.tripleHit ? "大吉 · 允准" : "吉 · 可行";
      cls = "good";
      mean = r.tripleHit
        ? "连续三掷皆得一平一凸，古称「三圣杯」，寓意时机成熟、心诚获允、诸事顺遂。"
        : "一平一凸，阴阳相合。神明示意此事可行、方向无误，可安心推进。";
      adv = r.tripleHit ? "放手去办，保持敬畏与初心，善果可期。" : "按计划踏实行动；若为重大祈愿，也可切到「三圣杯祈愿」续掷确认。";
    } else if (r.type === "xiao") {
      title = "笑杯（两阳面）";
      level = "中平 · 暂缓";
      cls = "mid";
      mean = "两平面朝上，犹如微笑不语。常代表时机未熟、问题还不够具体，或你内心早有答案。";
      adv = "先把所问之事理清具体化，或稍作沉淀、换个角度再行请示。";
    } else {
      title = "阴杯（怒杯）";
      level = "下 · 暂避";
      cls = "bad";
      mean = "两凸背朝上，代表此事当下阻力重重、条件不具备，或原定思路尚有隐患。";
      adv = "莫强求硬推，先停下来复盘调整方案，静待更合适时机。";
    }
    var qTag = r.question ? '<div class="o-question-tag">所求：' + escHtml(r.question) + '</div>' : "";
    return (
      '<div class="o-card o-result-card">' +
      qTag +
      '  <div class="o-res-head">' +
      '    <div class="o-res-title">' + title + '</div>' +
      '    <span class="o-level ' + cls + '">' + level + '</span>' +
      '  </div>' +
      '  <p class="o-summary">' + mean + '</p>' +
      '  <div class="o-aspect"><b>示意与建议</b>' + adv + '</div>' +
      '</div>'
    );
  }

  // 绑定主页底部三入口与 Esc 关闭
  var entries = document.querySelectorAll("[data-oracle]");
  for (var ei = 0; ei < entries.length; ei++) {
    entries[ei].addEventListener("click", function () {
      openOracle(this.getAttribute("data-oracle"));
    });
  }
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && overlay.classList.contains("open")) {
      closeOracle();
    }
  });

  window.OracleApp = {
    open: openOracle,
    close: closeOracle,
    isOpen: function () { return overlay.classList.contains("open"); }
  };
})();
