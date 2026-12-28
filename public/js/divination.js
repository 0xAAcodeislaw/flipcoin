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

  // 在用户点击事件同步栈内预解锁 AudioContext，确保后续 rAF 撞击帧正常发声
  function primeAudio() {
    if (bridge.isMuted && bridge.isMuted()) return;
    if (bridge.primeAudio) {
      bridge.primeAudio();
      return;
    }
    if (!bridge.getAudio) return;
    var pair = bridge.getAudio();
    if (!pair || !pair.ctx) return;
    if (pair.ctx.state !== "running" && pair.ctx.resume) {
      pair.ctx.resume().catch(function () {});
    }
  }

  var fallbackNoiseBuf = null;
  var fallbackNoiseRate = 0;
  function getNoise(ctx) {
    if (bridge.getNoiseBuffer) return bridge.getNoiseBuffer(ctx);
    if (!fallbackNoiseBuf || fallbackNoiseRate !== ctx.sampleRate) {
      fallbackNoiseRate = ctx.sampleRate;
      var len = Math.floor(ctx.sampleRate * 0.08);
      fallbackNoiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var ch = fallbackNoiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    return fallbackNoiseBuf;
  }

  function cleanNode(src, tail) {
    if (!src || !tail) return;
    if (bridge.autoDisconnect) {
      bridge.autoDisconnect(src, tail);
      return;
    }
    src.onended = function () {
      try { tail.disconnect(); } catch (err) {}
    };
  }

  function makePannedOut(ctx, dest, pan) {
    if (ctx.createStereoPanner) {
      try {
        var sp = ctx.createStereoPanner();
        sp.pan.value = Math.max(-1, Math.min(1, pan || 0));
        sp.connect(dest);
        return sp;
      } catch (err) {}
    }
    return dest;
  }

  // 梅花罗盘 45° 卦格棘轮清脆刻度声（随转速动态调节音高与音量）
  function playCompassTick(speedNorm) {
    var s = Math.max(0.15, Math.min(1, speedNorm == null ? 0.6 : speedNorm));
    playAudio(function (ctx, dest) {
      var t0 = ctx.currentTime;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = "triangle";
      var f = 1680 + s * 620;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t0 + 0.022);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.045 + s * 0.075, t0 + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.026);
      osc.connect(g);
      g.connect(dest);
      cleanNode(osc, g);
      osc.start(t0);
      osc.stop(t0 + 0.03);
    });
  }

  // 合掌摇钱：铜钱互相磕碰的短脆金属声
  function playCopperShake(pan, pitch, amp) {
    var p = pitch == null ? 1.0 : pitch;
    var a = amp == null ? 0.24 : amp;
    playAudio(function (ctx, dest) {
      var t0 = ctx.currentTime;
      var out = makePannedOut(ctx, dest, pan);
      var lastOsc = null;

      [2350, 3740, 5620].forEach(function (base, i) {
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = i === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(base * p, t0);
        osc.frequency.exponentialRampToValueAtTime(base * p * 0.992, t0 + 0.048);
        var gainAmp = a * [0.55, 0.34, 0.22][i];
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(Math.max(0.0002, gainAmp), t0 + 0.0018);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.048 - i * 0.008);
        osc.connect(g);
        g.connect(out);
        if (out === dest) cleanNode(osc, g);
        if (i === 0) lastOsc = osc;
        osc.start(t0);
        osc.stop(t0 + 0.055);
      });

      var buf = getNoise(ctx);
      if (buf) {
        var src = ctx.createBufferSource();
        src.buffer = buf;
        var hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 4800 * Math.min(1.2, Math.max(0.85, p));
        var ng = ctx.createGain();
        ng.gain.setValueAtTime(Math.max(0.001, a * 0.42), t0);
        ng.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.01);
        src.connect(hp);
        hp.connect(ng);
        ng.connect(out);
        if (out === dest) cleanNode(src, ng);
        src.start(t0, 0, 0.012);
      }
      if (out !== dest && lastOsc) cleanNode(lastOsc, out);
    });
  }

  // 古铜钱落地撞击/边缘进动微响（非谐波青铜模态泛音 + 微失谐拍频 + 立体声声像 + 自动回收）
  function playCopperHit(energy, baseFreq, pan, isRimTick) {
    var e = Math.max(0.03, Math.min(1, energy == null ? 0.55 : energy));
    var f0 = baseFreq == null ? 2440 : baseFreq;
    var ringDur = isRimTick ? 0.065 : (0.16 + e * 0.18);
    playAudio(function (ctx, dest) {
      var t0 = ctx.currentTime;
      var out = makePannedOut(ctx, dest, pan);
      var longestOsc = null;

      var ratios = [1.0, 1.59, 2.14, 2.92, 3.84];
      var weights = [0.42, 0.28, 0.18, 0.12, 0.07];
      ratios.forEach(function (ratio, i) {
        var freq = f0 * ratio;
        if (freq > ctx.sampleRate * 0.45) return;
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = i === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, t0);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.994, t0 + ringDur);
        var modeDur = Math.max(0.035, ringDur * (1 - i * 0.14));
        var amp = e * weights[i] * (isRimTick ? 0.72 : 1.0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(Math.max(0.0002, amp), t0 + 0.0018);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + modeDur);
        osc.connect(g);
        g.connect(out);
        if (out === dest) cleanNode(osc, g);
        if (i === 0) longestOsc = osc;
        osc.start(t0);
        osc.stop(t0 + modeDur + 0.012);
      });

      if (!isRimTick) {
        var detuneOsc = ctx.createOscillator();
        var dg = ctx.createGain();
        detuneOsc.type = "sine";
        detuneOsc.frequency.setValueAtTime(f0 * 1.004, t0);
        dg.gain.setValueAtTime(0.0001, t0);
        dg.gain.linearRampToValueAtTime(Math.max(0.0002, e * 0.20), t0 + 0.0025);
        dg.gain.exponentialRampToValueAtTime(0.0001, t0 + ringDur * 0.92);
        detuneOsc.connect(dg);
        dg.connect(out);
        if (out === dest) cleanNode(detuneOsc, dg);
        detuneOsc.start(t0);
        detuneOsc.stop(t0 + ringDur + 0.01);
      }

      var buf = getNoise(ctx);
      if (buf) {
        var src = ctx.createBufferSource();
        src.buffer = buf;
        var bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 5200;
        bp.Q.value = 1.8;
        var ng = ctx.createGain();
        ng.gain.setValueAtTime(Math.max(0.001, e * (isRimTick ? 0.24 : 0.42)), t0);
        ng.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.01);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        if (out === dest) cleanNode(src, ng);
        src.start(t0, 0, 0.012);
      }
      if (out !== dest && longestOsc) cleanNode(longestOsc, out);
    });
  }

  // 梅花易数古风五声音阶拨弦与玉磬尾韵
  function playGuqinChime() {
    playAudio(function (ctx, dest) {
      var notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (freq, i) {
        var t0 = ctx.currentTime + i * 0.13;
        var osc = ctx.createOscillator();
        var osc2 = ctx.createOscillator();
        var osc3 = ctx.createOscillator();
        var g = ctx.createGain();
        var g2 = ctx.createGain();
        var g3 = ctx.createGain();
        osc.type = "sine";
        osc2.type = "triangle";
        osc3.type = "sine";
        osc.frequency.setValueAtTime(freq, t0);
        osc2.frequency.setValueAtTime(freq * 2, t0);
        osc3.frequency.setValueAtTime(freq * 3.01, t0);
        g2.gain.value = 0.22;
        g3.gain.value = 0.08;
        osc2.connect(g2);
        osc3.connect(g3);
        g2.connect(g);
        g3.connect(g);
        osc.connect(g);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.20, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
        g.connect(dest);
        cleanNode(osc, g);
        osc.start(t0);
        osc2.start(t0);
        osc3.start(t0);
        osc.stop(t0 + 1.2);
        osc2.stop(t0 + 1.2);
        osc3.stop(t0 + 1.2);
      });
    });
  }

  // 六爻成卦古青铜编钟三音和鸣
  function playHexagramCompleteChime() {
    playAudio(function (ctx, dest) {
      var freqs = [440, 587.33, 880];
      freqs.forEach(function (f, i) {
        var t0 = ctx.currentTime + i * 0.16;
        [1, 1.5, 2.01].forEach(function (r, k) {
          var osc = ctx.createOscillator();
          var g = ctx.createGain();
          osc.type = k === 0 ? "triangle" : "sine";
          osc.frequency.setValueAtTime(f * r, t0);
          var amp = [0.22, 0.11, 0.06][k];
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(amp, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25 - k * 0.2);
          osc.connect(g);
          g.connect(dest);
          cleanNode(osc, g);
          osc.start(t0);
          osc.stop(t0 + 1.3);
        });
      });
    });
  }

  // 三圣杯大吉庙宇铜磬浑厚和弦
  function playShengbeiCelebration() {
    playAudio(function (ctx, dest) {
      var notes = [261.63, 392.0, 523.25, 659.25];
      notes.forEach(function (f, i) {
        var t0 = ctx.currentTime + i * 0.09;
        [1, 2.003, 2.756].forEach(function (r, k) {
          var osc = ctx.createOscillator();
          var g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(f * r, t0);
          var amp = [0.20, 0.08, 0.045][k];
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(amp, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.85 - k * 0.35);
          osc.connect(g);
          g.connect(dest);
          cleanNode(osc, g);
          osc.start(t0);
          osc.stop(t0 + 1.9);
        });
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
        var amp = i === 0 ? 0.24 : 0.15;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.036);
        osc.connect(g);
        g.connect(dest);
        cleanNode(osc, g);
        osc.start(t0);
        osc.stop(t0 + 0.04);
      });
      var buf = getNoise(ctx);
      if (buf) {
        var src = ctx.createBufferSource();
        src.buffer = buf;
        var bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1120;
        bp.Q.value = 2.0;
        var ng = ctx.createGain();
        ng.gain.setValueAtTime(0.14, t0);
        ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.015);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(dest);
        cleanNode(src, ng);
        src.start(t0, 0, 0.016);
      }
    });
  }

  // 投圣杯：物理撞击帧实时触发硬木咔哒声（共享噪声缓冲 + 自动断开节点）
  function playWoodHit(energy, pitch, pan) {
    var e = Math.max(0.03, Math.min(1, energy == null ? 0.5 : energy));
    var p = pitch == null ? 1.0 : pitch;
    playAudio(function (ctx, dest) {
      var t0 = ctx.currentTime;
      var out = makePannedOut(ctx, dest, pan);
      var firstOsc = null;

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
        if (out === dest) cleanNode(osc, g);
        if (i === 0) firstOsc = osc;
        osc.start(t0);
        osc.stop(t0 + 0.058);
      });

      var buf = getNoise(ctx);
      if (buf) {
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
        if (out === dest) cleanNode(src, ng);
        src.start(t0, 0, 0.02);
      }
      if (out !== dest && firstOsc) cleanNode(firstOsc, out);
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
  var lyState = {
    question: "",
    rows: [],
    busy: false,
    autoTimer: null,
    rafId: null,
    poses: [
      { x: 0, y: 0, rz: -8, yang: false },
      { x: 0, y: 0, rz: 0, yang: true },
      { x: 0, y: 0, rz: 8, yang: false }
    ]
  };
  var mhState = {
    mode: "number",
    question: "",
    n1: "",
    n2: "",
    n3: "",
    text: "",
    result: null,
    busy: false,
    rafId: null,
    spinStart: 0,
    spinDur: 1500,
    outerDeg: 0,
    midDeg: 0,
    coreDeg: 0,
    tiltX: 28,
    tiltY: 0,
    upperId: null,
    lowerId: null,
    animMode: "idle",
    lastTs: 0,
    spinPending: null
  };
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
    fxTimers: [],
    poseL: { x: 0, y: 0, rz: -14, flat: true },
    poseR: { x: 0, y: 0, rz: 14, flat: false }
  };

  function cancelLiuyaoAnim() {
    if (lyState.autoTimer) {
      clearTimeout(lyState.autoTimer);
      lyState.autoTimer = null;
    }
    if (lyState.rafId !== null) {
      cancelAnimationFrame(lyState.rafId);
      lyState.rafId = null;
    }
    lyState.busy = false;
  }

  function cancelMeihuaAnim() {
    if (mhState.rafId !== null) {
      cancelAnimationFrame(mhState.rafId);
      mhState.rafId = null;
    }
    mhState.spinPending = null;
    mhState.animMode = "idle";
    mhState.busy = false;
  }

  function cancelShengbeiAnim() {
    if (sbState.rafId !== null) {
      cancelAnimationFrame(sbState.rafId);
      sbState.rafId = null;
    }
    if (sbState.fxTimers && sbState.fxTimers.length) {
      for (var i = 0; i < sbState.fxTimers.length; i++) clearTimeout(sbState.fxTimers[i]);
      sbState.fxTimers = [];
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
    cancelLiuyaoAnim();
    cancelMeihuaAnim();
    cancelShengbeiAnim();
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function switchTab(tab) {
    cancelLiuyaoAnim();
    cancelMeihuaAnim();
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
  // 模块 1：六爻（三枚古铜钱 · 真镂空 3D 立体切片 + 物理摇卦 + 金属音效）
  // =========================================================================
  // 外圆内方真镂空几何路径（evenodd）
  var LY_COIN_OUTER = "M 100 6 A 94 94 0 1 0 100 194 A 94 94 0 1 0 100 6 Z M 72 72 L 128 72 L 128 128 L 72 128 Z";
  var LY_COIN_FIELD = "M 100 20 A 80 80 0 1 0 100 180 A 80 80 0 1 0 100 20 Z M 64 64 L 136 64 L 136 136 L 64 136 Z";
  var LY_SLICES = [
    { z: -4.8, color: "#4f340e" },
    { z: -3.6, color: "#6c4b17" },
    { z: -2.4, color: "#906723" },
    { z: -1.2, color: "#b18435" },
    { z: 0.0,  color: "#cfa04d" },
    { z: 1.2,  color: "#b18435" },
    { z: 2.4,  color: "#906723" },
    { z: 3.6,  color: "#6c4b17" },
    { z: 4.8,  color: "#523710" }
  ];

  function copperEdgeSvg(shade) {
    return (
      '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="' + LY_COIN_OUTER + '" fill="' + shade + '" fill-rule="evenodd" stroke="#3c2608" stroke-width="1.4"/>' +
      '<rect x="72" y="72" width="56" height="56" fill="none" stroke="#332007" stroke-width="2.2"/>' +
      '</svg>'
    );
  }

  function copperFaceSvg(isBack, idx) {
    var pfx = (isBack ? "lyB" : "lyF") + idx;
    var rimGrad = pfx + "Rim";
    var fldGrad = pfx + "Fld";
    var sheenGrad = pfx + "Sheen";

    if (!isBack) {
      // 字面（阴 · 2分）：暖黄古铜「乾隆通宝」浮雕双层描影
      var chars = [
        { ch: "乾", x: 100, y: 45 },
        { ch: "隆", x: 100, y: 158 },
        { ch: "通", x: 158, y: 102 },
        { ch: "宝", x: 42,  y: 102 }
      ];
      var textHtml = "";
      for (var c = 0; c < chars.length; c++) {
        var it = chars[c];
        textHtml +=
          '<text x="' + (it.x + 1.2) + '" y="' + (it.y + 1.4) + '" text-anchor="middle" dominant-baseline="middle" fill="#3a2305" fill-opacity="0.72" font-size="27" font-weight="800" font-family="PingFang SC,Hiragino Sans GB,STSong,serif">' + it.ch + '</text>' +
          '<text x="' + it.x + '" y="' + it.y + '" text-anchor="middle" dominant-baseline="middle" fill="#fae29f" stroke="#7c5215" stroke-width="0.6" font-size="27" font-weight="800" font-family="PingFang SC,Hiragino Sans GB,STSong,serif">' + it.ch + '</text>';
      }

      return (
        '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
        '<radialGradient id="' + rimGrad + '" cx="32%" cy="26%" r="76%">' +
        '<stop offset="0%" stop-color="#f9e3a3"/>' +
        '<stop offset="46%" stop-color="#ce9f4a"/>' +
        '<stop offset="86%" stop-color="#8b611d"/>' +
        '<stop offset="100%" stop-color="#5d3f11"/>' +
        '</radialGradient>' +
        '<radialGradient id="' + fldGrad + '" cx="38%" cy="34%" r="70%">' +
        '<stop offset="0%" stop-color="#caa052"/>' +
        '<stop offset="58%" stop-color="#8f6724"/>' +
        '<stop offset="100%" stop-color="#523710"/>' +
        '</radialGradient>' +
        '<linearGradient id="' + sheenGrad + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="rgba(255,244,204,0.34)"/>' +
        '<stop offset="48%" stop-color="rgba(255,244,204,0)"/>' +
        '<stop offset="100%" stop-color="rgba(48,28,4,0.36)"/>' +
        '</linearGradient>' +
        '</defs>' +
        '<path d="' + LY_COIN_OUTER + '" fill="url(#' + rimGrad + ')" fill-rule="evenodd" stroke="#472d08" stroke-width="2.2"/>' +
        '<path d="' + LY_COIN_FIELD + '" fill="url(#' + fldGrad + ')" fill-rule="evenodd"/>' +
        // 同心车纹细环
        '<circle cx="100" cy="100" r="87" fill="none" stroke="rgba(255,238,186,0.32)" stroke-width="1.2"/>' +
        '<circle cx="100" cy="100" r="80" fill="none" stroke="rgba(52,32,6,0.68)" stroke-width="2.2"/>' +
        '<circle cx="100" cy="100" r="76" fill="none" stroke="rgba(255,232,170,0.18)" stroke-width="1"/>' +
        '<circle cx="100" cy="100" r="56" fill="none" stroke="rgba(255,232,170,0.08)" stroke-width="1"/>' +
        // 内方郭双层斜角边
        '<rect x="64" y="64" width="72" height="72" fill="none" stroke="rgba(52,32,6,0.72)" stroke-width="2.2"/>' +
        '<rect x="68" y="68" width="64" height="64" fill="none" stroke="rgba(250,224,152,0.45)" stroke-width="2.8"/>' +
        '<rect x="72" y="72" width="56" height="56" fill="none" stroke="#3b2406" stroke-width="2.0"/>' +
        '<path d="' + LY_COIN_OUTER + '" fill="url(#' + sheenGrad + ')" fill-rule="evenodd"/>' +
        textHtml +
        '</svg>'
      );
    }

    // 背面（阳 · 3分）：温润青古铜包浆色调 + 满文「宝泉」立体纹饰 + 上下祥云星点
    var manchuLeft =
      '<path d="M 41 66 C 46 69, 36 74, 43 79 C 48 83, 35 89, 42 96 C 47 101, 36 108, 43 114 C 48 119, 37 125, 42 132" fill="none" stroke-linecap="round" stroke-linejoin="round"';
    var manchuRight =
      '<path d="M 159 66 C 154 69, 164 74, 157 79 C 152 83, 165 89, 158 96 C 153 101, 164 108, 157 114 C 152 119, 163 125, 158 132" fill="none" stroke-linecap="round" stroke-linejoin="round"';

    return (
      '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<radialGradient id="' + rimGrad + '" cx="34%" cy="28%" r="76%">' +
      '<stop offset="0%" stop-color="#d8be84"/>' +
      '<stop offset="48%" stop-color="#a17b39"/>' +
      '<stop offset="86%" stop-color="#694c1d"/>' +
      '<stop offset="100%" stop-color="#422f11"/>' +
      '</radialGradient>' +
      '<radialGradient id="' + fldGrad + '" cx="40%" cy="34%" r="70%">' +
      '<stop offset="0%" stop-color="#8b7444"/>' +
      '<stop offset="56%" stop-color="#5d4c26"/>' +
      '<stop offset="100%" stop-color="#372b13"/>' +
      '</radialGradient>' +
      '<linearGradient id="' + sheenGrad + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="rgba(235,214,162,0.28)"/>' +
      '<stop offset="50%" stop-color="rgba(235,214,162,0)"/>' +
      '<stop offset="100%" stop-color="rgba(30,22,8,0.38)"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<path d="' + LY_COIN_OUTER + '" fill="url(#' + rimGrad + ')" fill-rule="evenodd" stroke="#33230a" stroke-width="2.2"/>' +
      '<path d="' + LY_COIN_FIELD + '" fill="url(#' + fldGrad + ')" fill-rule="evenodd"/>' +
      // 青铜微绿包浆暗光
      '<circle cx="100" cy="100" r="87" fill="none" stroke="rgba(220,204,158,0.28)" stroke-width="1.2"/>' +
      '<circle cx="100" cy="100" r="80" fill="none" stroke="rgba(36,26,9,0.72)" stroke-width="2.2"/>' +
      '<circle cx="100" cy="100" r="76" fill="none" stroke="rgba(130,162,126,0.24)" stroke-width="1.6"/>' +
      // 内方郭浮雕边
      '<rect x="64" y="64" width="72" height="72" fill="none" stroke="rgba(34,24,8,0.76)" stroke-width="2.2"/>' +
      '<rect x="68" y="68" width="64" height="64" fill="none" stroke="rgba(218,194,132,0.38)" stroke-width="2.8"/>' +
      '<rect x="72" y="72" width="56" height="56" fill="none" stroke="#2c1e08" stroke-width="2.0"/>' +
      // 上下祥云与星点纹
      '<path d="M 80 42 C 84 34, 93 34, 100 39 C 107 34, 116 34, 120 42" fill="none" stroke="rgba(32,22,7,0.68)" stroke-width="5.2" stroke-linecap="round"/>' +
      '<path d="M 80 41 C 84 33, 93 33, 100 38 C 107 33, 116 33, 120 41" fill="none" stroke="#e4c880" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="100" cy="48" r="2.8" fill="#e4c880" stroke="#473210" stroke-width="0.9"/>' +
      '<path d="M 80 158 C 84 166, 93 166, 100 161 C 107 166, 116 166, 120 158" fill="none" stroke="rgba(32,22,7,0.68)" stroke-width="5.2" stroke-linecap="round"/>' +
      '<path d="M 80 157 C 84 165, 93 165, 100 160 C 107 165, 116 165, 120 157" fill="none" stroke="#e4c880" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="100" cy="152" r="2.8" fill="#e4c880" stroke="#473210" stroke-width="0.9"/>' +
      // 左右对称满文「宝泉」立体浮雕笔触
      manchuLeft + ' stroke="rgba(30,20,6,0.72)" stroke-width="6.8" transform="translate(1.2,1.2)"/>' +
      manchuLeft + ' stroke="#e8cd87" stroke-width="4.6"/>' +
      '<path d="M 32 82 L 49 82 M 34 106 L 50 106 M 33 122 L 47 122" stroke="#e8cd87" stroke-width="3.2" stroke-linecap="round"/>' +
      manchuRight + ' stroke="rgba(30,20,6,0.72)" stroke-width="6.8" transform="translate(1.2,1.2)"/>' +
      manchuRight + ' stroke="#e8cd87" stroke-width="4.6"/>' +
      '<path d="M 151 82 L 168 82 M 150 106 L 166 106 M 153 122 L 167 122" stroke="#e8cd87" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path d="' + LY_COIN_OUTER + '" fill="url(#' + sheenGrad + ')" fill-rule="evenodd"/>' +
      '</svg>'
    );
  }

  function buildCopperCoin3dHtml(idx) {
    var html = '<div class="ly-face back">' + copperFaceSvg(true, idx) + '<div class="ly-glint" id="lyGlintB' + idx + '"></div></div>';
    for (var i = 0; i < LY_SLICES.length; i++) {
      var s = LY_SLICES[i];
      html += '<div class="ly-edge" style="transform:translateZ(' + s.z + 'px)">' + copperEdgeSvg(s.color) + '</div>';
    }
    html += '<div class="ly-face front">' + copperFaceSvg(false, idx) + '<div class="ly-glint" id="lyGlintF' + idx + '"></div></div>';
    return html;
  }

  function coinHtml(idx) {
    var pose = lyState.poses[idx];
    var cls = pose.yang ? "is-yang" : "is-yin";
    var txt = pose.yang ? "背 · 阳(3)" : "字 · 阴(2)";
    return (
      '<div class="ly-coin-slot">' +
      '  <div class="ly-coin-arena">' +
      '    <div class="ly-coin-shadow" id="lyShadow' + idx + '"></div>' +
      '    <div class="ly-coin-wrap" id="lyCoin' + idx + '">' + buildCopperCoin3dHtml(idx) + '</div>' +
      '  </div>' +
      '  <div class="ly-coin-label ' + cls + '" id="lyCoinLbl' + idx + '">' + txt + '</div>' +
      '</div>'
    );
  }

  function setLyLabelState(el, state) {
    if (!el) return;
    el.classList.remove("is-yang", "is-yin", "is-tossing");
    if (state === "tossing") {
      el.classList.add("is-tossing");
      el.textContent = "摇卦中…";
    } else if (state === "yang") {
      el.classList.add("is-yang");
      el.textContent = "背 · 阳(3)";
    } else {
      el.classList.add("is-yin");
      el.textContent = "字 · 阴(2)";
    }
  }

  function updateLyCoinGlint(idx, rx, ry) {
    var gf = document.getElementById("lyGlintF" + idx);
    var gb = document.getElementById("lyGlintB" + idx);
    if (!gf && !gb) return;
    var rRad = (rx * Math.PI) / 180;
    var yRad = (ry * Math.PI) / 180;
    var s = Math.min(1, Math.hypot(Math.sin(rRad), Math.sin(yRad) * 0.9));
    var op = (s * 0.52).toFixed(3);
    var pos = (22 + ((Math.sin(rRad) + 1) * 0.5) * 56).toFixed(1) + "%";
    var deg = (125 + Math.sin(yRad) * 44).toFixed(1) + "deg";
    if (gf) {
      gf.style.opacity = op;
      gf.style.setProperty("--ly-gpos", pos);
      gf.style.setProperty("--ly-gdeg", deg);
    }
    if (gb) {
      gb.style.opacity = op;
      gb.style.setProperty("--ly-gpos", pos);
      gb.style.setProperty("--ly-gdeg", deg);
    }
  }

  function applyLyCoinTransform(coinEl, shadowEl, x, y, z, rx, ry, rz, idx) {
    if (coinEl) {
      // 严禁在 preserve-3d 容器自身设置 filter，避免 CSS 规范强制扁平化导致最后一帧"变脸"
      var scale = 1 + Math.max(0, z) * 0.0017;
      coinEl.style.transform =
        "translate3d(" + x.toFixed(1) + "px," + (y - z).toFixed(1) + "px,0px) " +
        "scale(" + scale.toFixed(4) + ") " +
        "rotateZ(" + rz.toFixed(1) + "deg) " +
        "rotateX(" + rx.toFixed(1) + "deg) " +
        "rotateY(" + ry.toFixed(1) + "deg)";
      if (typeof idx === "number") updateLyCoinGlint(idx, rx, ry);
    }
    if (shadowEl) {
      var shScale = Math.max(0.42, 1 - z / 250);
      var shOp = Math.max(0.14, 0.88 - z / 210);
      shadowEl.style.transform =
        "translate3d(" + (x * 0.9).toFixed(1) + "px," + (y * 0.45 + 4).toFixed(1) + "px,0) " +
        "scale(" + shScale.toFixed(3) + "," + (shScale * 0.82).toFixed(3) + ")";
      shadowEl.style.opacity = shOp.toFixed(3);
    }
  }

  function buildLiuyaoRowsHtml() {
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
    return '<div class="ly-lines-card">' + rowsHtml + '</div>';
  }

  function buildLiuyaoButtonsHtml() {
    var nextPos = lyState.rows.length + 1;
    var done = lyState.rows.length >= 6;
    if (done) {
      return '<button class="o-btn o-btn-gold" id="lyResetBtn" type="button">重新起卦</button>';
    }
    return (
      '<button class="o-btn o-btn-gold" id="lyShakeBtn" type="button">摇第 ' + nextPos + ' 爻</button>' +
      '<button class="o-btn o-btn-ghost" id="lyAutoBtn" type="button">一键六连摇</button>' +
      (lyState.rows.length > 0 ? '<button class="o-btn o-btn-ghost" id="lyResetBtn" type="button">重置</button>' : '')
    );
  }

  function bindLiuyaoButtons() {
    var shakeBtn = document.getElementById("lyShakeBtn");
    var autoBtn = document.getElementById("lyAutoBtn");
    var resetBtn = document.getElementById("lyResetBtn");

    if (shakeBtn) shakeBtn.addEventListener("click", function () { shakeOneYao(false); });
    if (autoBtn) autoBtn.addEventListener("click", function () { shakeOneYao(true); });
    if (resetBtn) resetBtn.addEventListener("click", function () {
      cancelLiuyaoAnim();
      lyState.rows = [];
      lyState.poses = [
        { x: 0, y: 0, rz: -8, yang: false },
        { x: 0, y: 0, rz: 0, yang: true },
        { x: 0, y: 0, rz: 8, yang: false }
      ];
      renderLiuyao();
    });
  }

  function renderLiuyao() {
    var body = document.getElementById("oracleBody");
    var done = lyState.rows.length >= 6;

    var lastRow = lyState.rows.length > 0 ? lyState.rows[lyState.rows.length - 1] : null;
    var sealHtml = "";
    if (lastRow) {
      var rIdx = lyState.rows.length - 1;
      var yTxt = data.yaoName(rIdx, lastRow.val) + " · " + (lastRow.moving ? (lastRow.val === 1 ? "老阳动 ○" : "老阴动 ×") : (lastRow.val === 1 ? "少阳 —" : "少阴 - -"));
      sealHtml = '<div class="o-stage-seal ' + (lastRow.moving ? "crimson" : "mid") + '" id="lyStageSeal">第 ' + lyState.rows.length + ' 爻：' + yTxt + '</div>';
    } else {
      sealHtml = '<div class="o-stage-seal hidden" id="lyStageSeal"></div>';
    }

    body.innerHTML =
      '<div class="oracle-hero">' +
      '  <h2 class="oracle-title">六爻摇卦</h2>' +
      '  <p class="oracle-sub">三枚古铜钱诚心六掷，自下而上成卦（背为阳3，字为阴2）</p>' +
      '</div>' +
      '<div class="o-card">' +
      '  <input class="o-input" id="lyQuestion" type="text" maxlength="80" placeholder="心中默念所问之事，如：近期事业发展如何？（选填，回车即摇）" value="' + escHtml(lyState.question) + '">' +
      '  <div class="ly-stage" id="lyStage" title="点击摇卦">' + sealHtml + coinHtml(0) + coinHtml(1) + coinHtml(2) + '</div>' +
      '  <div class="o-btn-row" id="lyButtonsMount">' + buildLiuyaoButtonsHtml() + '</div>' +
      '</div>' +
      '<div class="o-card" id="lyLinesMount">' + buildLiuyaoRowsHtml() + '</div>' +
      '<div id="lyResultMount">' + (done ? buildLiuyaoResultHtml() : "") + '</div>';

    // 应用持久化的三钱姿态，避免跳回默认角度
    for (var i = 0; i < 3; i++) {
      var p = lyState.poses[i];
      applyLyCoinTransform(
        document.getElementById("lyCoin" + i),
        document.getElementById("lyShadow" + i),
        p.x, p.y, 0, p.yang ? 180 : 0, 0, p.rz, i
      );
    }

    var qEl = document.getElementById("lyQuestion");
    qEl.addEventListener("input", function () { lyState.question = this.value; });
    qEl.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        qEl.blur();
        if (!lyState.busy && lyState.rows.length < 6) shakeOneYao(false);
      }
    });
    var stageEl = document.getElementById("lyStage");
    if (stageEl) {
      stageEl.addEventListener("click", function () {
        if (!lyState.busy && lyState.rows.length < 6) shakeOneYao(false);
      });
      if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        stageEl.addEventListener("pointermove", function (ev) {
          if (lyState.busy) return;
          var rect = stageEl.getBoundingClientRect();
          var nx = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width) * 2 - 1));
          var ny = Math.max(-1, Math.min(1, ((ev.clientY - rect.top) / rect.height) * 2 - 1));
          for (var hi = 0; hi < 3; hi++) {
            var hp = lyState.poses[hi];
            applyLyCoinTransform(
              document.getElementById("lyCoin" + hi),
              document.getElementById("lyShadow" + hi),
              hp.x, hp.y, 0, (hp.yang ? 180 : 0) - ny * 11, nx * 12, hp.rz, hi
            );
          }
        });
        stageEl.addEventListener("pointerleave", function () {
          if (lyState.busy) return;
          for (var hi = 0; hi < 3; hi++) {
            var hp = lyState.poses[hi];
            applyLyCoinTransform(
              document.getElementById("lyCoin" + hi),
              document.getElementById("lyShadow" + hi),
              hp.x, hp.y, 0, hp.yang ? 180 : 0, 0, hp.rz, hi
            );
          }
        });
      }
    }
    bindLiuyaoButtons();
  }

  function planLyCoin(idx, startPose, targetYang, maxScatterX, fast, staggerDelay, isSuspenseCoin) {
    var gatherX = idx === 0 ? 34 : (idx === 2 ? -34 : (Math.random() * 8 - 4));
    var gatherY = -6 + (Math.random() * 4 - 2);
    var gatherZ = fast ? 22 : 34;
    var gatherRz = (idx - 1) * -6;
    var gatherRy = idx === 0 ? 16 : (idx === 2 ? -16 : 0);

    var startRx = startPose.yang ? 180 : 0;
    var endBaseRx = targetYang ? 180 : 0;
    var turns = fast ? (3 + Math.floor(Math.random() * 2)) : (5 + Math.floor(Math.random() * 3));
    var endRx = endBaseRx + turns * 360;

    // Y 轴空中翻滚必须以 360° 整数倍收尾，避免正背面与标签错位
    var ryDir = idx === 0 ? -1 : (idx === 2 ? 1 : (Math.random() < 0.5 ? -1 : 1));
    var endRy = ryDir * 360;

    var endX = (Math.random() * 2 - 1) * maxScatterX;
    var endY = (Math.random() * 2 - 1) * 10;
    var endRz = -36 + Math.random() * 72;

    var d0 = (fast ? (400 + Math.random() * 90) : (680 + Math.random() * 100)) + staggerDelay;
    var h0 = (fast ? (98 + Math.random() * 26) : (138 + Math.random() * 34)) + (isSuspenseCoin && !fast ? 18 : 0);
    var d1 = fast ? (165 + Math.random() * 40) : (275 + Math.random() * 60);
    var h1 = fast ? (28 + Math.random() * 12) : (44 + Math.random() * 18);
    var d2 = fast ? (105 + Math.random() * 25) : (175 + Math.random() * 40);
    var h2 = fast ? (10 + Math.random() * 5) : (18 + Math.random() * 8);
    var d3 = fast ? (60 + Math.random() * 18) : (105 + Math.random() * 30);
    var h3 = fast ? (4 + Math.random() * 2) : (6 + Math.random() * 4);

    var bouncers = [
      { dur: d0, h: h0, energy: 0.72 + Math.random() * 0.18 },
      { dur: d1, h: h1, energy: 0.38 + Math.random() * 0.08 },
      { dur: d2, h: h2, energy: 0.18 + Math.random() * 0.05 },
      { dur: d3, h: h3, energy: 0.09 + Math.random() * 0.03 }
    ];

    var t = 0;
    for (var i = 0; i < bouncers.length; i++) {
      bouncers[i].t0 = t;
      t += bouncers[i].dur;
      bouncers[i].t1 = t;
      bouncers[i].fired = false;
    }

    var gatherDur = fast ? 200 : 620;
    var bounceTotal = t;
    var wobbleDur = fast ? 210 : (600 + (isSuspenseCoin ? 150 : Math.floor(Math.random() * 90)));
    var baseFreqs = [2320, 2580, 2440];
    var pans = [-0.45, 0, 0.45];

    return {
      idx: idx,
      fast: fast,
      gatherDur: gatherDur,
      startPose: startPose,
      startRx: startRx,
      targetYang: targetYang,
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
      totalDur: gatherDur + bounceTotal + wobbleDur,
      baseFreq: baseFreqs[idx] + (Math.random() * 140 - 70),
      pan: pans[idx],
      hitKick: (Math.random() < 0.5 ? 1 : -1) * (16 + Math.random() * 10),
      rimSign: Math.random() < 0.5 ? -1 : 1,
      rimTick1: false,
      rimTick2: false,
      rimTick3: false,
      labelRevealed: false
    };
  }

  function evalLyCoinAt(plan, elapsed, onHit) {
    var gDur = plan.gatherDur;
    if (elapsed <= gDur) {
      var u = easeInOutQuad(Math.max(0, elapsed / gDur));
      var shakeFreq = plan.fast ? 5 : 10;
      var shake = Math.sin(u * Math.PI * shakeFreq) * (1 - u * 0.25) * 6.5;
      return {
        x: plan.startPose.x + (plan.gatherX - plan.startPose.x) * u + shake * 0.5,
        y: plan.startPose.y + (plan.gatherY - plan.startPose.y) * u + Math.cos(u * Math.PI * shakeFreq) * 2.2,
        z: plan.gatherZ * u + Math.abs(Math.sin(u * Math.PI * shakeFreq)) * 4.5,
        rx: plan.startRx + Math.sin(u * Math.PI * shakeFreq) * 8,
        ry: plan.gatherRy * u + shake * 0.9,
        rz: plan.startPose.rz + (plan.gatherRz - plan.startPose.rz) * u + shake * 0.9
      };
    }

    var bt = elapsed - gDur;
    if (bt < plan.bounceTotal) {
      var segIdx = 0;
      var seg = plan.bouncers[0];
      for (var i = 0; i < plan.bouncers.length; i++) {
        var b = plan.bouncers[i];
        if (bt >= b.t1 && !b.fired) {
          b.fired = true;
          // 仅在实时触地窗口（95ms 内）发声，避免后台切回跳帧时多段音效同帧叠加爆音
          if (onHit && (bt - b.t1) < 95) onHit(b.energy, i, plan);
        }
        if (bt >= b.t0 && bt < b.t1) {
          segIdx = i;
          seg = b;
        }
      }
      var su = Math.max(0, Math.min(1, (bt - seg.t0) / seg.dur));
      var z = 4 * seg.h * su * (1 - su);

      var slideDur = plan.bouncers[2].t1;
      var slideE = easeOutCubic(Math.min(1, bt / slideDur));
      var x = plan.gatherX + (plan.endX - plan.gatherX) * slideE;
      var y = plan.gatherY + (plan.endY - plan.gatherY) * slideE;
      var rz = plan.gatherRz + (plan.endRz - plan.gatherRz) * slideE;

      var spinDur = plan.bouncers[0].dur + plan.bouncers[1].dur;
      var rx, ry;
      if (bt < spinDur) {
        var rU = Math.min(1, bt / spinDur);
        rx = plan.startRx + (plan.endRx - plan.startRx) * (1 - Math.pow(1 - rU, 2.55));
      } else if (segIdx === 2) {
        rx = plan.endRx + plan.hitKick * 0.32 * Math.sin(su * Math.PI);
      } else {
        rx = plan.endRx;
      }

      if (segIdx === 0) {
        ry = plan.gatherRy + (plan.endRy - plan.gatherRy) * easeOutCubic(su);
      } else if (segIdx === 1) {
        ry = plan.endRy + plan.rimSign * 12 * Math.sin(su * Math.PI);
      } else if (segIdx === 2) {
        ry = plan.endRy + plan.rimSign * 7 * Math.sin(su * Math.PI);
      } else {
        ry = plan.endRy + plan.rimSign * 3.5 * Math.sin(su * Math.PI);
      }

      return { x: x, y: y, z: z, rx: rx, ry: ry, rz: rz };
    }

    for (var j = 0; j < plan.bouncers.length; j++) {
      if (!plan.bouncers[j].fired) {
        plan.bouncers[j].fired = true;
        if (onHit && (bt - plan.bouncers[j].t1) < 95) onHit(plan.bouncers[j].energy, j, plan);
      }
    }

    // 阶段 3：铜钱边缘加速进动晃动落平（Euler 盘悬念收尾，振幅始终 <= 19° << 90° 绝不变脸）
    var wt = bt - plan.bounceTotal;
    if (wt < plan.wobbleDur) {
      var wu = wt / plan.wobbleDur;
      if (!plan.rimTick1 && wu >= 0.22) {
        plan.rimTick1 = true;
        if (wu < 0.42) playCopperHit(0.13, plan.baseFreq * 1.05, plan.pan, true);
      }
      if (!plan.rimTick2 && wu >= 0.48) {
        plan.rimTick2 = true;
        if (wu < 0.68) playCopperHit(0.08, plan.baseFreq * 1.08, plan.pan, true);
      }
      if (!plan.rimTick3 && wu >= 0.72) {
        plan.rimTick3 = true;
        if (wu < 0.94) playCopperHit(0.045, plan.baseFreq * 1.11, plan.pan, true);
      }
      var damp = Math.pow(1 - wu, 1.85);
      var phase = Math.pow(wu, 1.35) * Math.PI * 11;
      return {
        x: plan.endX,
        y: plan.endY,
        z: damp * 2.6,
        rx: plan.endRx + Math.cos(phase) * 19 * damp,
        ry: plan.endRy + Math.sin(phase) * 19 * damp * plan.rimSign,
        rz: plan.endRz + Math.sin(phase * 0.5) * 2.8 * damp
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

  function finishLiuyaoShake(coins, val, moving, sum, plans, autoContinue) {
    lyState.rafId = null;
    for (var i = 0; i < 3; i++) {
      var p = plans[i];
      lyState.poses[i] = { x: p.endX, y: p.endY, rz: p.endRz, yang: coins[i] === 1 };
      applyLyCoinTransform(
        document.getElementById("lyCoin" + i),
        document.getElementById("lyShadow" + i),
        p.endX, p.endY, 0, coins[i] ? 180 : 0, 0, p.endRz, i
      );
      setLyLabelState(document.getElementById("lyCoinLbl" + i), coins[i] ? "yang" : "yin");
    }

    lyState.rows.push({ val: val, moving: moving, sum: sum, coins: coins });
    lyState.busy = false;

    var rIdx = lyState.rows.length - 1;
    var sealEl = document.getElementById("lyStageSeal");
    if (sealEl) {
      var yTxt = data.yaoName(rIdx, val) + " · " + (moving ? (val === 1 ? "老阳动 ○" : "老阴动 ×") : (val === 1 ? "少阳 —" : "少阴 - -"));
      sealEl.className = "o-stage-seal " + (moving ? "crimson" : "mid");
      sealEl.textContent = "第 " + lyState.rows.length + " 爻：" + yTxt;
      sealEl.style.animation = "none";
      void sealEl.offsetWidth;
      sealEl.style.animation = "";
    }

    // 原地更新按钮、排盘与结果卡，绝不重建舞台导致铜钱闪跳
    var btnsMount = document.getElementById("lyButtonsMount");
    if (btnsMount) btnsMount.innerHTML = buildLiuyaoButtonsHtml();
    bindLiuyaoButtons();
    var linesMount = document.getElementById("lyLinesMount");
    if (linesMount) linesMount.innerHTML = buildLiuyaoRowsHtml();
    var resMount = document.getElementById("lyResultMount");
    if (resMount && lyState.rows.length >= 6) resMount.innerHTML = buildLiuyaoResultHtml();

    if (lyState.rows.length === 6) {
      playHexagramCompleteChime();
      bridge.triggerHaptic("heads");
      var stRect = document.getElementById("lyStage");
      if (stRect && bridge.emitOracleBurst) {
        var r = stRect.getBoundingClientRect();
        bridge.emitOracleBurst(r.left + r.width / 2, r.top + r.height / 2, 92, "gold");
      }
      var resEl = document.getElementById("lyResultCard");
      if (resEl && resEl.scrollIntoView) {
        setTimeout(function () {
          if (overlay.classList.contains("open") && activeTab === "liuyao") {
            resEl.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }, 140);
      }
    } else if (autoContinue && activeTab === "liuyao" && overlay.classList.contains("open")) {
      lyState.autoTimer = setTimeout(function () {
        lyState.autoTimer = null;
        shakeOneYao(true);
      }, 130);
    }
  }

  function shakeOneYao(autoContinue) {
    if (lyState.busy || lyState.rows.length >= 6) return;
    lyState.busy = true;
    // 在用户手势同步栈内提前解锁 AudioContext
    primeAudio();
    bridge.triggerHaptic("tap");

    // 3枚铜钱，每枚背面(阳)=3分，字面(阴)=2分；总分 6老阴(动) 7少阳 8少阴 9老阳(动)
    var coins = [randBit(), randBit(), randBit()]; // 1=背(阳) 0=字(阴)
    var sum = coins.reduce(function (a, b) { return a + (b ? 3 : 2); }, 0);
    var val = (sum === 7 || sum === 9) ? 1 : 0;
    var moving = (sum === 6 || sum === 9);

    var sBtn = document.getElementById("lyShakeBtn");
    var aBtn = document.getElementById("lyAutoBtn");
    if (sBtn) sBtn.disabled = true;
    if (aBtn) aBtn.disabled = true;

    var lySeal = document.getElementById("lyStageSeal");
    if (lySeal) lySeal.className = "o-stage-seal hidden";

    var coinEls = [];
    var shEls = [];
    for (var i = 0; i < 3; i++) {
      coinEls.push(document.getElementById("lyCoin" + i));
      shEls.push(document.getElementById("lyShadow" + i));
      setLyLabelState(document.getElementById("lyCoinLbl" + i), "tossing");
    }

    var stage = document.getElementById("lyStage");
    var stageW = stage ? stage.clientWidth : 480;
    var maxScatterX = stageW < 400 ? 6 : 16;

    // 随机打乱三枚铜钱错落落定顺序，拉大第 3 枚「决胜钱」悬念间隔
    var order = [0, 1, 2];
    for (var sh = order.length - 1; sh > 0; sh--) {
      var sw = Math.floor(Math.random() * (sh + 1));
      var tmp = order[sh];
      order[sh] = order[sw];
      order[sw] = tmp;
    }
    var staggers = [0, 0, 0];
    if (autoContinue) {
      staggers[order[1]] = 65 + Math.random() * 25;
      staggers[order[2]] = staggers[order[1]] + 75 + Math.random() * 30;
    } else {
      staggers[order[1]] = 165 + Math.random() * 55;
      staggers[order[2]] = staggers[order[1]] + 190 + Math.random() * 75;
    }
    var suspenseIdx = order[2];

    var plans = [
      planLyCoin(0, lyState.poses[0], coins[0] === 1, maxScatterX, !!autoContinue, staggers[0], suspenseIdx === 0),
      planLyCoin(1, lyState.poses[1], coins[1] === 1, maxScatterX, !!autoContinue, staggers[1], suspenseIdx === 1),
      planLyCoin(2, lyState.poses[2], coins[2] === 1, maxScatterX, !!autoContinue, staggers[2], suspenseIdx === 2)
    ];
    var maxDur = Math.max(plans[0].totalDur, plans[1].totalDur, plans[2].totalDur);

    var shakeTimes = autoContinue ? [42, 118, 175] : [75, 165, 250, 345, 440, 535];
    var shakeFired = [];
    for (var sf = 0; sf < shakeTimes.length; sf++) shakeFired.push(false);

    var startTs = performance.now();
    var firstLandingHaptic = false;

    function onCoinHit(energy, bounceIdx, plan) {
      playCopperHit(energy, plan.baseFreq * (1 + bounceIdx * 0.015), plan.pan, false);
      if (bounceIdx === 0) {
        var ce = coinEls[plan.idx];
        if (ce && bridge.emitImpactSpark) {
          var cr = ce.getBoundingClientRect();
          bridge.emitImpactSpark(cr.left + cr.width / 2, cr.top + cr.height * 0.62, "gold", 8);
        }
        if (!firstLandingHaptic) {
          firstLandingHaptic = true;
          bridge.triggerHaptic("tap");
        }
      }
    }

    function step(now) {
      var elapsed = now - startTs;
      for (var s = 0; s < shakeTimes.length; s++) {
        if (!shakeFired[s] && elapsed >= shakeTimes[s]) {
          shakeFired[s] = true;
          var sp = (Math.random() * 0.7 - 0.35);
          playCopperShake(sp, 0.94 + Math.random() * 0.14, 0.22 + Math.random() * 0.08);
        }
      }
      for (var k = 0; k < 3; k++) {
        var pose = evalLyCoinAt(plans[k], elapsed, onCoinHit);
        applyLyCoinTransform(coinEls[k], shEls[k], pose.x, pose.y, pose.z, pose.rx, pose.ry, pose.rz, k);
        // 每枚铜钱各自落稳即刻点亮标签，层层揭晓悬念
        if (!plans[k].labelRevealed && elapsed >= plans[k].totalDur) {
          plans[k].labelRevealed = true;
          setLyLabelState(document.getElementById("lyCoinLbl" + k), coins[k] ? "yang" : "yin");
        }
      }
      if (elapsed < maxDur) {
        lyState.rafId = requestAnimationFrame(step);
      } else {
        finishLiuyaoShake(coins, val, moving, sum, plans, autoContinue);
      }
    }

    lyState.rafId = requestAnimationFrame(step);
  }

  function buildLiuyaoResultHtml() {
    var mainLines = lyState.rows.map(function (r) { return r.val; });
    var chgLines = lyState.rows.map(function (r) { return r.moving ? (1 - r.val) : r.val; });
    var mainHex = data.buildHexagram(mainLines);
    var mutHex = data.buildHexagram(data.getMutualLines(mainLines));
    var chgHex = data.buildHexagram(chgLines);

    if (window.OracleEngine && window.OracleEngine.buildLiuyaoReading) {
      return window.OracleEngine.buildLiuyaoReading(mainHex, mutHex, chgHex, lyState.rows, lyState.question);
    }

    var movingPos = [];
    lyState.rows.forEach(function (r, idx) {
      if (r.moving) movingPos.push(data.yaoName(idx, r.val));
    });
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
      '  <p class="o-summary">' + mainHex.hex.meaning + '</p>' +
      '</div>'
    );
  }

  // =========================================================================
  // 模块 2：梅花易数（4层悬浮 3D 八卦罗盘 + rAF 物理演易 + 体用五行生克）
  // =========================================================================
  function getShichenIndex(hour) {
    return Math.floor(((hour + 1) % 24) / 2) + 1; // 子1 丑2 ... 亥12
  }
  function getShichenName(idx) {
    return ["", "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"][idx] || "子";
  }

  function buildCompassBaseSvg() {
    var ticks = "";
    for (var i = 0; i < 24; i++) {
      var a = (i * 15) * Math.PI / 180;
      var r1 = i % 3 === 0 ? 86 : 90;
      var r2 = 96;
      ticks += '<line x1="' + (100 + r1 * Math.sin(a)).toFixed(1) + '" y1="' + (100 - r1 * Math.cos(a)).toFixed(1) + '" x2="' + (100 + r2 * Math.sin(a)).toFixed(1) + '" y2="' + (100 - r2 * Math.cos(a)).toFixed(1) + '" stroke="' + (i % 3 === 0 ? "rgba(232,199,128,0.68)" : "rgba(122,225,195,0.30)") + '" stroke-width="' + (i % 3 === 0 ? "1.6" : "1.0") + '"/>';
    }
    return (
      '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><radialGradient id="mhBaseG" cx="50%" cy="46%" r="54%">' +
      '<stop offset="0%" stop-color="#192122"/><stop offset="68%" stop-color="#131618"/><stop offset="100%" stop-color="#2c2416"/>' +
      '</radialGradient></defs>' +
      '<circle cx="100" cy="100" r="97" fill="url(#mhBaseG)" stroke="rgba(214,174,102,0.52)" stroke-width="2.2"/>' +
      '<circle cx="100" cy="100" r="84" fill="none" stroke="rgba(122,225,195,0.22)" stroke-width="1"/>' +
      ticks +
      '</svg>'
    );
  }

  function buildCompassOuterSvg(upperId, lowerId) {
    var triOrder = [1, 2, 3, 4, 8, 7, 6, 5];
    var items = "";
    for (var i = 0; i < 8; i++) {
      var id = triOrder[i];
      var deg = i * 45;
      var t = data.TRIGRAMS[id];
      var isUpper = upperId === id;
      var isLower = lowerId === id;
      var color = isUpper ? "#8ef0d3" : (isLower ? "#fce19c" : "#e2c27f");
      var glow = (isUpper || isLower) ? '<circle cx="100" cy="24" r="14" fill="' + (isUpper ? "rgba(122,225,195,0.22)" : "rgba(232,199,128,0.22)") + '" stroke="' + color + '" stroke-width="1.2"/>' : "";
      items +=
        '<g transform="rotate(' + deg + ' 100 100)">' +
        glow +
        '<text x="100" y="21" text-anchor="middle" dominant-baseline="middle" fill="' + color + '" font-size="14" font-weight="700">' + t.symbol + '</text>' +
        '<text x="100" y="34" text-anchor="middle" dominant-baseline="middle" fill="' + color + '" fill-opacity="0.88" font-size="7.5" font-weight="700" font-family="PingFang SC,sans-serif">' + t.name + '</text>' +
        '</g>';
    }
    return (
      '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="mhRingG" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#f5dc99"/><stop offset="50%" stop-color="#b68938"/><stop offset="100%" stop-color="#694c19"/>' +
      '</linearGradient></defs>' +
      '<circle cx="100" cy="100" r="90" fill="none" stroke="url(#mhRingG)" stroke-width="1.6"/>' +
      '<circle cx="100" cy="100" r="76" fill="none" stroke="rgba(214,174,102,0.28)" stroke-width="1"/>' +
      '<circle cx="100" cy="100" r="61" fill="none" stroke="rgba(122,225,195,0.34)" stroke-width="1.2" stroke-dasharray="4 4"/>' +
      items +
      '</svg>'
    );
  }

  function buildCompassMidSvg() {
    var els = [
      { name: "金", color: "#f6df98" },
      { name: "水", color: "#7cc8ff" },
      { name: "木", color: "#7de8c2" },
      { name: "火", color: "#ff957e" },
      { name: "土", color: "#dfb072" }
    ];
    var nodes = "";
    for (var i = 0; i < 5; i++) {
      var a = (i * 72) * Math.PI / 180;
      var x = 100 + 78 * Math.sin(a);
      var y = 100 - 78 * Math.cos(a);
      nodes +=
        '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="10.5" fill="rgba(16,20,22,0.88)" stroke="' + els[i].color + '" stroke-width="1.3"/>' +
        '<text x="' + x.toFixed(1) + '" y="' + (y + 0.5).toFixed(1) + '" text-anchor="middle" dominant-baseline="middle" fill="' + els[i].color + '" font-size="9.5" font-weight="800" font-family="PingFang SC,sans-serif">' + els[i].name + '</text>';
    }
    return (
      '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="100" cy="100" r="78" fill="none" stroke="rgba(122,225,195,0.45)" stroke-width="1.4" stroke-dasharray="6 4"/>' +
      '<circle cx="100" cy="100" r="64" fill="rgba(18,26,26,0.36)" stroke="rgba(214,174,102,0.32)" stroke-width="1"/>' +
      nodes +
      '</svg>'
    );
  }

  function buildCompassCoreSvg() {
    return (
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<radialGradient id="mhPearl" cx="35%" cy="28%" r="72%">' +
      '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.48"/>' +
      '<stop offset="45%" stop-color="#ffffff" stop-opacity="0.06"/>' +
      '<stop offset="100%" stop-color="#000000" stop-opacity="0.34"/>' +
      '</radialGradient>' +
      '</defs>' +
      '<circle cx="50" cy="50" r="46" fill="#181920" stroke="#e4c278" stroke-width="2.2"/>' +
      '<path d="M 50 4 A 46 46 0 0 1 50 96 A 23 23 0 0 1 50 50 A 23 23 0 0 0 50 4 Z" fill="#f3f1ea"/>' +
      '<circle cx="50" cy="27" r="7" fill="#181920"/>' +
      '<circle cx="50" cy="73" r="7" fill="#f3f1ea"/>' +
      '<circle cx="50" cy="50" r="46" fill="url(#mhPearl)"/>' +
      '</svg>'
    );
  }

  function applyMeihuaTransforms() {
    var compass = document.getElementById("mhCompass");
    var outer = document.getElementById("mhOuterRing");
    var mid = document.getElementById("mhMidRing");
    var core = document.getElementById("mhCoreTaiji");
    if (compass) {
      compass.style.transform = "rotateX(" + mhState.tiltX.toFixed(2) + "deg) rotateY(" + mhState.tiltY.toFixed(2) + "deg)";
    }
    if (outer) {
      outer.style.transform = "translateZ(0px) rotateZ(" + mhState.outerDeg.toFixed(2) + "deg)";
    }
    if (mid) {
      mid.style.transform = "translateZ(13px) rotateZ(" + mhState.midDeg.toFixed(2) + "deg)";
    }
    if (core) {
      core.style.transform = "translateZ(26px) rotateZ(" + mhState.coreDeg.toFixed(2) + "deg)";
    }
  }

  function startMeihuaLoop() {
    if (mhState.rafId !== null) return;
    mhState.lastTs = performance.now();
    function tick(now) {
      if (activeTab !== "meihua" || !overlay.classList.contains("open")) {
        mhState.rafId = null;
        return;
      }
      var dt = Math.min(0.05, Math.max(0.001, (now - mhState.lastTs) / 1000));
      mhState.lastTs = now;

      if (mhState.animMode === "idle" || mhState.animMode === "locked") {
        if (document.hidden) {
          mhState.rafId = null;
          return;
        }
        if (mhState.animMode === "idle") {
          mhState.outerDeg = (mhState.outerDeg + dt * 9) % 360;
        }
        mhState.midDeg = (mhState.midDeg - dt * (mhState.animMode === "locked" ? 7 : 15)) % 360;
        mhState.coreDeg = (mhState.coreDeg + dt * (mhState.animMode === "locked" ? 10 : 20)) % 360;
        var baseTx = 28 + Math.sin(now * 0.0009) * 3.0;
        var baseTy = Math.cos(now * 0.0007) * 3.5;
        mhState.tiltX = baseTx + (mhState.hoverTx || 0);
        mhState.tiltY = baseTy + (mhState.hoverTy || 0);
        applyMeihuaTransforms();
        mhState.rafId = requestAnimationFrame(tick);
        return;
      }

      // 演易三阶段物理旋盘（easeOutQuart 减速对齐 12 点钟上卦金针 + 45° 棘轮刻度音效）
      var elapsed = now - mhState.spinStart;
      var dur = mhState.spinDur;
      var u = Math.min(1, elapsed / dur);
      var sp = mhState.spinPending;
      if (sp) {
        var ease = 1 - Math.pow(1 - u, 4);
        mhState.outerDeg = sp.oStart + sp.oDelta * ease;
        mhState.midDeg = sp.mStart + sp.mDelta * ease;
        mhState.coreDeg = sp.cStart + sp.cDelta * ease;
        var pulse = Math.sin(u * Math.PI);
        mhState.tiltX = 28 + pulse * 10;
        mhState.tiltY = Math.sin(u * Math.PI * 2) * 8 * (1 - u);
        applyMeihuaTransforms();

        // 每越过一个 45° 卦位刻度发出清脆棘轮声，随转速自然变慢
        var curSlot = Math.floor((mhState.outerDeg + 22.5) / 45);
        if (sp.lastSlot !== undefined && curSlot !== sp.lastSlot) {
          sp.lastSlot = curSlot;
          if (!document.hidden && u < 0.985) {
            playCompassTick(Math.pow(1 - u, 1.4));
          }
        } else if (sp.lastSlot === undefined) {
          sp.lastSlot = curSlot;
        }

        if (!sp.midWave && u >= 0.48) {
          sp.midWave = true;
          var stageEl = document.getElementById("mhStage");
          if (stageEl && bridge.emitRipple) {
            var sr = stageEl.getBoundingClientRect();
            bridge.emitRipple(sr.left + sr.width / 2, sr.top + sr.height / 2, "122,225,195", 32, 128, 0.56, 0.45, 2.2, 0);
          }
        }
      }

      if (u >= 1) {
        var finished = sp ? sp.result : null;
        mhState.spinPending = null;
        mhState.animMode = finished ? "locked" : "idle";
        mhState.busy = false;
        var mhStage = document.getElementById("mhStage");
        if (mhStage) {
          mhStage.classList.remove("is-spinning");
          if (finished) mhStage.classList.add("is-locked");
        }
        var btn = document.getElementById("mhCastBtn");
        if (btn) btn.disabled = false;

        if (finished) {
          mhState.result = finished;
          mhState.upperId = finished.mainHex.upper.id;
          mhState.lowerId = finished.mainHex.lower.id;
          var outerRing = document.getElementById("mhOuterRing");
          if (outerRing) outerRing.innerHTML = buildCompassOuterSvg(mhState.upperId, mhState.lowerId);
          var tag = document.getElementById("mhResultTag");
          if (tag) {
            tag.classList.remove("empty");
            tag.textContent = finished.mainHex.hex.symbol + " " + finished.mainHex.hex.name + " → " + finished.chgHex.hex.short + " · 下滑看解卦";
          }
          var resMount = document.getElementById("mhResultMount");
          if (resMount) resMount.innerHTML = buildMeihuaResultHtml(finished);

          bridge.triggerHaptic("heads");
          var stEl = document.getElementById("mhStage");
          if (stEl && bridge.emitOracleBurst) {
            var r2 = stEl.getBoundingClientRect();
            bridge.emitOracleBurst(r2.left + r2.width / 2, r2.top + r2.height / 2, 92, "jade");
          }
          // 演易完成后保持页面焦点在 3D 罗盘动画上，不自动滚向下方解卦
        }
      }
      mhState.rafId = requestAnimationFrame(tick);
    }
    mhState.rafId = requestAnimationFrame(tick);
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
        '时辰：<b>' + getShichenName(shichen) + '时（' + shichen + '）</b> · 点击下方「演易起卦」按年支+月+日+时辰演卦</div>';
    } else {
      inputPanel =
        '<div style="margin-top:8px"><input class="o-input" id="mhText" type="text" maxlength="60" placeholder="输入任意一词一句（如：风和日丽）" value="' + escHtml(mhState.text) + '"></div>';
    }

    var tagText = mhState.result
      ? (mhState.result.mainHex.hex.symbol + " " + mhState.result.mainHex.hex.name + " → " + mhState.result.chgHex.hex.short + " · 下滑看解卦")
      : "点击罗盘或「演易起卦」推演";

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
      '  <input class="o-input" id="mhQuestion" type="text" maxlength="80" placeholder="输入所占之事，如：选A公司还是B公司？（选填）" value="' + escHtml(mhState.question) + '">' +
      inputPanel +
      '  <div class="o-btn-row">' +
      '    <button class="o-btn o-btn-jade" id="mhCastBtn" type="button">演易起卦</button>' +
      (mhState.mode === "number" ? '<button class="o-btn o-btn-ghost" id="mhRandBtn" type="button">随机采数</button>' : '') +
      '  </div>' +
      '</div>' +
      '<div class="o-card mh-stage' + (mhState.result ? " is-locked" : "") + '" id="mhStage" title="点击演易起卦">' +
      '  <div class="mh-aura"></div>' +
      '  <div class="mh-pointer-top" aria-hidden="true"></div>' +
      '  <div class="mh-compass-shadow"></div>' +
      '  <div class="mh-compass-3d" id="mhCompass">' +
      '    <div class="mh-layer mh-layer-base">' + buildCompassBaseSvg() + '</div>' +
      '    <div class="mh-layer mh-ring-outer" id="mhOuterRing">' + buildCompassOuterSvg(mhState.upperId, mhState.lowerId) + '</div>' +
      '    <div class="mh-layer mh-ring-mid" id="mhMidRing">' + buildCompassMidSvg() + '</div>' +
      '    <div class="mh-layer mh-core-taiji" id="mhCoreTaiji">' + buildCompassCoreSvg() + '</div>' +
      '  </div>' +
      '  <div class="mh-result-tag' + (mhState.result ? "" : " empty") + '" id="mhResultTag">' + tagText + '</div>' +
      '</div>' +
      '<div id="mhResultMount">' + (mhState.result ? buildMeihuaResultHtml(mhState.result) : "") + '</div>';

    applyMeihuaTransforms();
    startMeihuaLoop();

    var modeBtns = body.querySelectorAll(".mh-mode-btn");
    for (var j = 0; j < modeBtns.length; j++) {
      modeBtns[j].addEventListener("click", function () {
        cancelMeihuaAnim();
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

    [qEl, n1El, n2El, n3El, txEl].forEach(function (inp) {
      if (!inp) return;
      inp.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") {
          ev.preventDefault();
          inp.blur();
          castMeihua();
        }
      });
    });

    var mhStageEl = document.getElementById("mhStage");
    if (mhStageEl && window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      mhStageEl.addEventListener("pointermove", function (ev) {
        var rect = mhStageEl.getBoundingClientRect();
        var nx = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width) * 2 - 1));
        var ny = Math.max(-1, Math.min(1, ((ev.clientY - rect.top) / rect.height) * 2 - 1));
        mhState.hoverTx = -ny * 9;
        mhState.hoverTy = nx * 11;
      });
      mhStageEl.addEventListener("pointerleave", function () {
        mhState.hoverTx = 0;
        mhState.hoverTy = 0;
      });
    }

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
    document.getElementById("mhStage").addEventListener("click", castMeihua);
  }

  function mod1(n, base) {
    var v = Math.abs(Math.floor(n)) % base;
    return v === 0 ? base : v;
  }

  function castMeihua() {
    if (mhState.busy) return;
    mhState.busy = true;
    primeAudio();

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
        var n1In = document.getElementById("mhN1");
        var n2In = document.getElementById("mhN2");
        if (n1In) n1In.value = mhState.n1;
        if (n2In) n2In.value = mhState.n2;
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
      // 使用 Array.from + codePointAt 完整支持 Emoji 与生僻扩展汉字，杜绝拆裂 UTF-16 代理对
      var cps = Array.from(txt);
      var s1 = 0;
      var s2 = 0;
      if (cps.length === 1) {
        s1 = cps[0].codePointAt(0) || 1;
        s2 = s1 + shichen;
      } else {
        var half = Math.floor(cps.length / 2);
        for (var i = 0; i < cps.length; i++) {
          var cp = cps[i].codePointAt(0) || 1;
          if (i < half) s1 += cp; else s2 += cp;
        }
      }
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
    var mutLowerRel = data.getElementRelation(ti.element, mutHex.lower.element);
    var mutUpperRel = data.getElementRelation(ti.element, mutHex.upper.element);
    var mutYong = tiIsUpper ? mutHex.lower : mutHex.upper;
    var chgYong = tiIsUpper ? chgHex.lower : chgHex.upper;

    var relMain = data.getElementRelation(ti.element, yong.element);
    var relMut = data.getElementRelation(ti.element, mutYong.element);
    var relChg = data.getElementRelation(ti.element, chgYong.element);

    var stageEl = document.getElementById("mhStage");
    var btn = document.getElementById("mhCastBtn");
    if (btn) btn.disabled = true;
    if (stageEl) {
      stageEl.classList.remove("is-locked");
      stageEl.classList.add("is-spinning");
      if (stageEl.scrollIntoView) {
        stageEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
    var outerRingEl = document.getElementById("mhOuterRing");
    if (outerRingEl) outerRingEl.innerHTML = buildCompassOuterSvg(null, null);
    var tag = document.getElementById("mhResultTag");
    if (tag) {
      tag.classList.add("empty");
      tag.textContent = "乾坤运转，演卦中…";
    }

    playGuqinChime();
    bridge.triggerHaptic("tap");

    // 精确计算外环停角，使本次起出的「上卦」稳稳停在 12 点钟金针正下方，绝不末尾强行变脸
    var triOrder = [1, 2, 3, 4, 8, 7, 6, 5];
    var upperIdx = triOrder.indexOf(upperId);
    if (upperIdx < 0) upperIdx = 0;
    var targetMod = (360 - upperIdx * 45) % 360;
    var curMod = ((mhState.outerDeg % 360) + 360) % 360;
    var remDeg = (targetMod - curMod + 360) % 360;
    var exactODelta = 720 + remDeg;

    mhState.animMode = "spinning";
    mhState.spinStart = performance.now();
    mhState.spinDur = 1520;
    mhState.spinPending = {
      oStart: mhState.outerDeg,
      mStart: mhState.midDeg,
      cStart: mhState.coreDeg,
      oDelta: exactODelta,
      mDelta: -(900 + Math.random() * 120),
      cDelta: 1080,
      midWave: false,
      result: {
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
        relLowerMut: mutLowerRel,
        relUpperMut: mutUpperRel,
        relChg: relChg
      }
    };
    startMeihuaLoop();
  }

  function buildMeihuaResultHtml(r) {
    if (window.OracleEngine && window.OracleEngine.buildMeihuaReading) {
      return window.OracleEngine.buildMeihuaReading(r);
    }
    var qTag = r.question ? '<div class="o-question-tag">所问：' + escHtml(r.question) + '</div>' : "";
    return (
      '<div class="o-card o-result-card" id="mhResultCard">' +
      qTag +
      '  <div class="o-res-head">' +
      '    <div class="o-res-title">' + r.mainHex.hex.symbol + ' ' + r.mainHex.hex.name + ' → ' + r.chgHex.hex.short + '</div>' +
      '    <span class="o-level ' + levelClass(r.relChg.level) + '">' + r.relChg.badge + '</span>' +
      '  </div>' +
      hexTrioHtml(r.mainHex, r.mutHex, r.chgHex, 1) +
      '  <blockquote class="o-quote">起卦依据：' + r.basis + '</blockquote>' +
      '</div>'
    );
  }

  // =========================================================================
  // 模块 3：投圣杯（3D 双月牙朱红木杯 · 真实刚体抛掷物理）
  // =========================================================================
  function applyCupTransform(cupEl, shadowEl, x, y, z, rx, ry, rz) {
    if (cupEl) {
      // 严禁在 preserve-3d 容器自身设置 filter，避免 CSS 规范强制扁平化导致最后一帧"变脸"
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

  function buildShengbeiSealHtml(last) {
    if (!last) return '<div class="o-stage-seal hidden" id="sbStageSeal"></div>';
    var cls = "good";
    var txt = "圣杯 · 允准";
    if (last.type === "sheng") {
      cls = last.tripleHit ? "crimson" : "good";
      txt = last.tripleHit ? "三圣杯 · 大吉获允" : "圣杯 · 阴阳相合";
    } else if (last.type === "xiao") {
      cls = "mid";
      txt = "笑杯 · 微笑待定";
    } else {
      cls = "bad";
      txt = "阴杯 · 暂缓复盘";
    }
    return '<div class="o-stage-seal ' + cls + '" id="sbStageSeal">' + txt + '</div>';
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
      '  <input class="o-input" id="sbQuestion" type="text" maxlength="80" placeholder="输入所求之事，如：此事现在去做是否合适？（选填，回车即掷）" value="' + escHtml(sbState.question) + '">' +
      '  <div class="sb-stage" id="sbStage" title="点击掷筊">' +
      buildShengbeiSealHtml(sbState.last) +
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
    var sbQEl = document.getElementById("sbQuestion");
    sbQEl.addEventListener("input", function () { sbState.question = this.value; });
    sbQEl.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        sbQEl.blur();
        tossShengbei();
      }
    });
    document.getElementById("sbTossBtn").addEventListener("click", tossShengbei);
    var sbStageEl = document.getElementById("sbStage");
    sbStageEl.addEventListener("click", tossShengbei);
    if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      sbStageEl.addEventListener("pointermove", function (ev) {
        if (sbState.busy) return;
        var rect = sbStageEl.getBoundingClientRect();
        var nx = Math.max(-1, Math.min(1, ((ev.clientX - rect.left) / rect.width) * 2 - 1));
        var ny = Math.max(-1, Math.min(1, ((ev.clientY - rect.top) / rect.height) * 2 - 1));
        applyCupTransform(
          document.getElementById("sbCupL"),
          document.getElementById("sbShadowL"),
          sbState.poseL.x, sbState.poseL.y, 0,
          (sbState.poseL.flat ? 0 : 180) - ny * 10, nx * 11, sbState.poseL.rz
        );
        applyCupTransform(
          document.getElementById("sbCupR"),
          document.getElementById("sbShadowR"),
          sbState.poseR.x, sbState.poseR.y, 0,
          (sbState.poseR.flat ? 0 : 180) - ny * 10, nx * 11, sbState.poseR.rz
        );
      });
      sbStageEl.addEventListener("pointerleave", function () {
        if (sbState.busy) return;
        applyCupTransform(
          document.getElementById("sbCupL"),
          document.getElementById("sbShadowL"),
          sbState.poseL.x, sbState.poseL.y, 0,
          sbState.poseL.flat ? 0 : 180, 0, sbState.poseL.rz
        );
        applyCupTransform(
          document.getElementById("sbCupR"),
          document.getElementById("sbShadowR"),
          sbState.poseR.x, sbState.poseR.y, 0,
          sbState.poseR.flat ? 0 : 180, 0, sbState.poseR.rz
        );
      });
    }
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
          // 仅在实时触地窗口（95ms 内）发声，避免后台切回跳帧时多段音效同帧叠加爆音
          if (onHit && (bt - b.t1) < 95) onHit(b.energy, i, plan);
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

      var spinDur = plan.bouncers[0].dur + plan.bouncers[1].dur;
      var rx, ry;
      if (bt < spinDur) {
        var rU = Math.min(1, bt / spinDur);
        rx = plan.startRx + (plan.endRx - plan.startRx) * (1 - Math.pow(1 - rU, 2.35));
      } else if (segIdx === 2) {
        rx = plan.endRx + plan.hitRxKick * 0.28 * Math.sin(su * Math.PI);
      } else {
        rx = plan.endRx;
      }

      if (segIdx === 0) {
        ry = plan.gatherRy + (plan.endRy - plan.gatherRy) * easeOutCubic(su);
      } else if (segIdx === 1) {
        ry = plan.endRy + plan.wobbleSign * 12 * Math.sin(su * Math.PI);
      } else if (segIdx === 2) {
        ry = plan.endRy + plan.wobbleSign * 6.5 * Math.sin(su * Math.PI);
      } else {
        ry = plan.endRy + plan.wobbleSign * 3 * Math.sin(su * Math.PI);
      }

      return { x: x, y: y, z: z, rx: rx, ry: ry, rz: rz };
    }

    // 确保所有弹跳音效均已触发
    for (var j = 0; j < plan.bouncers.length; j++) {
      if (!plan.bouncers[j].fired) {
        plan.bouncers[j].fired = true;
        if (onHit && (bt - plan.bouncers[j].t1) < 95) onHit(plan.bouncers[j].energy, j, plan);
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
          if (wu < 0.75) playWoodHit(0.05, plan.pitch * 0.92, plan.pan);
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

    // 原地更新标签、舞台印章、指示灯、统计栏、结果卡片，绝不重建舞台
    setTagState(document.getElementById("sbTagL"), leftFlat ? "flat" : "convex");
    setTagState(document.getElementById("sbTagR"), rightFlat ? "flat" : "convex");
    var sbSeal = document.getElementById("sbStageSeal");
    if (sbSeal) {
      var sCls = type === "sheng" ? (tripleHit ? "crimson" : "good") : (type === "xiao" ? "mid" : "bad");
      var sTxt = type === "sheng" ? (tripleHit ? "三圣杯 · 大吉获允" : "圣杯 · 阴阳相合") : (type === "xiao" ? "笑杯 · 微笑待定" : "阴杯 · 暂缓复盘");
      sbSeal.className = "o-stage-seal " + sCls;
      sbSeal.textContent = sTxt;
      sbSeal.style.animation = "none";
      void sbSeal.offsetWidth;
      sbSeal.style.animation = "";
    }
    var lampsMount = document.getElementById("sbLampsMount");
    if (lampsMount) lampsMount.innerHTML = buildShengbeiLampsHtml();
    var statsMount = document.getElementById("sbStatsMount");
    if (statsMount) statsMount.innerHTML = buildShengbeiStatsHtml();
    var resultMount = document.getElementById("sbResultMount");
    if (resultMount) resultMount.innerHTML = buildShengbeiResultHtml(sbState.last);
    var btn = document.getElementById("sbTossBtn");
    if (btn) btn.disabled = false;

    bridge.triggerHaptic(type === "sheng" ? "heads" : "tails");
    var sbStage = document.getElementById("sbStage");
    var cx = window.innerWidth / 2;
    var cy = window.innerHeight * 0.36;
    if (sbStage) {
      var sr = sbStage.getBoundingClientRect();
      cx = sr.left + sr.width / 2;
      cy = sr.top + sr.height / 2;
    }
    if (tripleHit) {
      playShengbeiCelebration();
      if (bridge.emitOracleBurst) {
        bridge.emitOracleBurst(cx, cy, 108, "crimson");
        sbState.fxTimers.push(setTimeout(function () {
          if (overlay.classList.contains("open") && activeTab === "shengbei" && bridge.emitOracleBurst) {
            bridge.emitOracleBurst(cx - 56, cy - 16, 76, "gold");
          }
        }, 180));
        sbState.fxTimers.push(setTimeout(function () {
          if (overlay.classList.contains("open") && activeTab === "shengbei" && bridge.emitOracleBurst) {
            bridge.emitOracleBurst(cx + 56, cy - 16, 76, "amber");
          }
        }, 340));
      } else if (bridge.emitBurst) {
        bridge.emitBurst(cx, cy, 90, false);
      }
    } else if (type === "sheng" && bridge.emitOracleBurst) {
      bridge.emitOracleBurst(cx, cy, 80, "crimson");
    }
    // 保留三盏金灯齐亮状态，等下一次掷筊开始时再归零
  }

  function tossShengbei() {
    if (sbState.busy) return;
    sbState.busy = true;
    primeAudio();
    var sbSeal = document.getElementById("sbStageSeal");
    if (sbSeal) sbSeal.className = "o-stage-seal hidden";
    if (sbState.mode === "three" && sbState.streak >= 3) {
      sbState.streak = 0;
      var lm = document.getElementById("sbLampsMount");
      if (lm) lm.innerHTML = buildShengbeiLampsHtml();
    }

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

    var startTs = performance.now();
    var claspPlayed = false;
    var firstTapHaptic = false;

    function onCupHit(energy, bounceIdx, plan) {
      playWoodHit(energy, plan.pitch * (1 + bounceIdx * 0.03), plan.pan);
      if (bounceIdx === 0) {
        var targetCup = plan.isLeft ? cupL : cupR;
        if (targetCup && bridge.emitImpactSpark) {
          var tr = targetCup.getBoundingClientRect();
          bridge.emitImpactSpark(tr.left + tr.width / 2, tr.top + tr.height * 0.72, "amber", 6);
        }
        if (!firstTapHaptic) {
          firstTapHaptic = true;
          bridge.triggerHaptic("tap");
        }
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
    if (window.OracleEngine && window.OracleEngine.buildShengbeiReading) {
      return window.OracleEngine.buildShengbeiReading(r);
    }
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
    if (!overlay.classList.contains("open")) return;
    if (e.key === "Escape") {
      closeOracle();
      return;
    }
    // 在占卜页按空格键即可快捷摇卦 / 演易 / 掷筊（输入框焦点内除外）
    var tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : "";
    if (e.code === "Space" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "BUTTON") {
      e.preventDefault();
      if (activeTab === "liuyao") {
        if (!lyState.busy && lyState.rows.length < 6) shakeOneYao(false);
      } else if (activeTab === "meihua") {
        castMeihua();
      } else if (activeTab === "shengbei") {
        tossShengbei();
      }
    }
  });

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && overlay.classList.contains("open") && activeTab === "meihua") {
      startMeihuaLoop();
    }
  });

  window.OracleApp = {
    open: openOracle,
    close: closeOracle,
    isOpen: function () { return overlay.classList.contains("open"); }
  };
})();
