/* ==========================================================================
   El Museo de los Horrores — Nocturnal Architectural Gallery Hall (Canvas 2D)
   Full-viewport painted museum hall with vaulted arches, moonlit night windows,
   dynamic volumetric spotlights, velvet floor reflections, drifting dust motes,
   and knitted Hack-mas gala transformation in Sweater Mode.
   Zero external dependencies · Classic IIFE (works over file:// and HTTP)
   ========================================================================== */
(function (global) {
  'use strict';

  var canvas = null;
  var ctx = null;
  var rafId = 0;
  var reducedMotion = false;
  var sweaterMode = false;
  var spotlightIndex = -1; // -1 = all lit gently; 0..5 = dramatic focus on one vitrine
  var hoveredIndex = -1;
  var dustMotes = [];
  var snowflakes = [];
  var width = 1280;
  var height = 720;
  var dpr = 1;
  var timeSec = 0;
  var lastTs = 0;

  function seededRandom(seedObj) {
    seedObj.s = (seedObj.s * 16807) % 2147483647;
    return seedObj.s / 2147483647;
  }

  function initParticles() {
    var rng = { s: 20261230 };
    dustMotes = [];
    for (var i = 0; i < 64; i += 1) {
      dustMotes.push({
        x: seededRandom(rng),
        y: 0.08 + seededRandom(rng) * 0.72,
        r: 0.7 + seededRandom(rng) * 1.6,
        vx: (seededRandom(rng) - 0.5) * 0.004,
        vy: -0.003 - seededRandom(rng) * 0.006,
        phase: seededRandom(rng) * Math.PI * 2,
      });
    }
    snowflakes = [];
    for (var j = 0; j < 44; j += 1) {
      snowflakes.push({
        x: seededRandom(rng),
        y: seededRandom(rng),
        r: 1 + seededRandom(rng) * 2.1,
        vy: 0.025 + seededRandom(rng) * 0.04,
        sway: seededRandom(rng) * Math.PI * 2,
      });
    }
  }

  function resize() {
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, global.devicePixelRatio || 1);
    width = Math.max(320, Math.round(rect.width || global.innerWidth || 1280));
    height = Math.max(480, Math.round(rect.height || global.innerHeight || 720));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    drawFrame(timeSec);
  }

  function drawArchWindow(cx, topY, w, h, t) {
    var r = w / 2;
    var archCenterY = topY + r;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - r, topY + h);
    ctx.lineTo(cx - r, archCenterY);
    ctx.arc(cx, archCenterY, r, Math.PI, 0, false);
    ctx.lineTo(cx + r, topY + h);
    ctx.closePath();
    ctx.clip();

    // Midnight sky gradient inside window
    var skyGrad = ctx.createLinearGradient(0, topY, 0, topY + h);
    if (sweaterMode) {
      skyGrad.addColorStop(0, '#0a1638');
      skyGrad.addColorStop(0.55, '#1b2c5c');
      skyGrad.addColorStop(1, '#313764');
    } else {
      skyGrad.addColorStop(0, '#060916');
      skyGrad.addColorStop(0.55, '#0e162c');
      skyGrad.addColorStop(1, '#1a1f36');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(cx - r - 2, topY - 2, w + 4, h + 4);

    // Distant stars
    var rng = { s: Math.round(cx * 31) + 7 };
    for (var s = 0; s < 18; s += 1) {
      var sx = cx - r + seededRandom(rng) * w;
      var sy = topY + seededRandom(rng) * (h * 0.72);
      var twinkle = 0.35 + 0.55 * Math.sin(t * 1.4 + s * 1.7);
      ctx.fillStyle = 'rgba(246, 232, 198, ' + twinkle.toFixed(2) + ')';
      ctx.fillRect(Math.round(sx), Math.round(sy), 1.5, 1.5);
    }

    // Moon in the center window
    if (Math.abs(cx - width * 0.5) < width * 0.16) {
      var mx = cx + r * 0.28;
      var my = archCenterY + r * 0.12;
      var moonGlow = ctx.createRadialGradient(mx, my, 2, mx, my, r * 0.9);
      moonGlow.addColorStop(0, 'rgba(255, 224, 150, 0.34)');
      moonGlow.addColorStop(1, 'rgba(255, 224, 150, 0)');
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(mx, my, r * 0.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8e6b8';
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(8, r * 0.26), 0, Math.PI * 2);
      ctx.fill();

      // Crescent shadow
      ctx.fillStyle = sweaterMode ? '#14234e' : '#0b1224';
      ctx.beginPath();
      ctx.arc(mx + r * 0.1, my - r * 0.06, Math.max(7, r * 0.23), 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle snow outside window in Sweater Mode
    if (sweaterMode) {
      ctx.fillStyle = 'rgba(255, 248, 232, 0.78)';
      for (var k = 0; k < snowflakes.length; k += 1) {
        var f = snowflakes[k];
        var fx = cx - r + ((f.x + Math.sin(t * 0.9 + f.sway) * 0.06 + 1) % 1) * w;
        var fy = topY + ((f.y + t * f.vy) % 1) * h;
        ctx.beginPath();
        ctx.arc(fx, fy, f.r * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Gothic window mullions (crossbars)
    ctx.strokeStyle = sweaterMode ? 'rgba(60, 28, 38, 0.85)' : 'rgba(13, 15, 24, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, topY + h);
    ctx.moveTo(cx - r, archCenterY + h * 0.16);
    ctx.lineTo(cx + r, archCenterY + h * 0.16);
    ctx.moveTo(cx - r, archCenterY + h * 0.44);
    ctx.lineTo(cx + r, archCenterY + h * 0.44);
    ctx.stroke();

    ctx.restore();

    // Stone window arch frame
    ctx.strokeStyle = sweaterMode ? 'rgba(241, 198, 108, 0.28)' : 'rgba(217, 155, 67, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - r, topY + h);
    ctx.lineTo(cx - r, archCenterY);
    ctx.arc(cx, archCenterY, r, Math.PI, 0, false);
    ctx.lineTo(cx + r, topY + h);
    ctx.stroke();
  }

  function drawFestivalGarland(yBase, t) {
    var cols = 8;
    var span = width / cols;
    var bulbColors = ['#ff5a5f', '#ffd166', '#38d399', '#64b5f6', '#f4a261'];
    ctx.save();
    ctx.strokeStyle = '#1f4d3a';
    ctx.lineWidth = 4;
    for (var i = 0; i < cols; i += 1) {
      var x0 = i * span;
      var x1 = (i + 1) * span;
      var xm = (x0 + x1) / 2;
      var sag = 26 + (i % 2) * 8;
      ctx.beginPath();
      ctx.moveTo(x0, yBase);
      ctx.quadraticCurveTo(xm, yBase + sag, x1, yBase);
      ctx.stroke();

      for (var b = 1; b <= 3; b += 1) {
        var u = b / 4;
        var bx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * xm + u * u * x1;
        var by = (1 - u) * (1 - u) * yBase + 2 * (1 - u) * u * (yBase + sag) + u * u * yBase + 4;
        var color = bulbColors[(i * 3 + b) % bulbColors.length];
        var pulse = 0.65 + 0.35 * Math.sin(t * 2.8 + i + b * 1.3);

        var glow = ctx.createRadialGradient(bx, by, 1, bx, by, 16);
        glow.addColorStop(0, color);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = pulse * 0.55;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(bx, by, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.95;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSpotlightCone(x, topY, floorY, spread, colorRgba, intensity) {
    ctx.save();
    var grad = ctx.createLinearGradient(x, topY, x, floorY);
    grad.addColorStop(0, 'rgba(' + colorRgba + ', ' + (0.28 * intensity).toFixed(3) + ')');
    grad.addColorStop(0.55, 'rgba(' + colorRgba + ', ' + (0.11 * intensity).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(' + colorRgba + ', 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - 10, topY);
    ctx.lineTo(x + 10, topY);
    ctx.lineTo(x + spread, floorY);
    ctx.lineTo(x - spread, floorY);
    ctx.closePath();
    ctx.fill();

    // Brass ceiling track fixture
    ctx.fillStyle = '#24222c';
    ctx.fillRect(x - 11, topY - 8, 22, 9);
    ctx.fillStyle = 'rgba(' + colorRgba + ', ' + (0.85 * intensity).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(x, topY + 1, 9, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Floor reflection pool
    var pool = ctx.createRadialGradient(x, floorY + 18, 4, x, floorY + 18, spread * 0.92);
    pool.addColorStop(0, 'rgba(' + colorRgba + ', ' + (0.22 * intensity).toFixed(3) + ')');
    pool.addColorStop(1, 'rgba(' + colorRgba + ', 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(x, floorY + 18, spread * 0.92, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFrame(t) {
    if (!ctx) return;

    var floorY = Math.round(height * 0.72);
    var ceilingY = Math.round(height * 0.14);

    // 1. Back Museum Wall (warm dark architectural plaster)
    var wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    if (sweaterMode) {
      wallGrad.addColorStop(0, '#180c16');
      wallGrad.addColorStop(0.5, '#251220');
      wallGrad.addColorStop(1, '#140b14');
    } else {
      wallGrad.addColorStop(0, '#07080e');
      wallGrad.addColorStop(0.42, '#0f121d');
      wallGrad.addColorStop(1, '#0b0d15');
    }
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, floorY);

    // 2. Subtle architectural wainscoting / wall paneling & pilasters
    var pillarCount = width < 720 ? 4 : 7;
    var pillarStep = width / pillarCount;
    for (var p = 0; p <= pillarCount; p += 1) {
      var px = Math.round(p * pillarStep);
      var pGrad = ctx.createLinearGradient(px - 14, 0, px + 14, 0);
      pGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
      pGrad.addColorStop(0.5, sweaterMode ? 'rgba(130, 56, 72, 0.14)' : 'rgba(217, 155, 67, 0.06)');
      pGrad.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = pGrad;
      ctx.fillRect(px - 14, ceilingY - 20, 28, floorY - ceilingY + 20);
    }

    // Wainscoting chair rail
    var railY = Math.round(floorY * 0.77);
    ctx.fillStyle = sweaterMode ? 'rgba(241, 198, 108, 0.14)' : 'rgba(217, 155, 67, 0.1)';
    ctx.fillRect(0, railY, width, 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(0, railY + 2, width, floorY - railY - 2);

    // 3. Tall Arched Moonlit Gallery Windows
    var winW = Math.min(110, Math.max(66, Math.round(width * 0.082)));
    var winH = Math.round((floorY - ceilingY) * 0.56);
    var winTop = Math.round(ceilingY + (floorY - ceilingY) * 0.1);
    var winXs = width < 700 ? [width * 0.22, width * 0.5, width * 0.78] : [width * 0.16, width * 0.5, width * 0.84];
    for (var wIdx = 0; wIdx < winXs.length; wIdx += 1) {
      drawArchWindow(winXs[wIdx], winTop, winW, winH, t);
    }

    // 4. Vaulted ceiling beam & gallery track rail
    ctx.fillStyle = sweaterMode ? '#1c0b14' : '#08090f';
    ctx.fillRect(0, 0, width, ceilingY);
    ctx.fillStyle = sweaterMode ? 'rgba(241, 198, 108, 0.24)' : 'rgba(217, 155, 67, 0.16)';
    ctx.fillRect(0, ceilingY, width, 2);

    if (sweaterMode) {
      drawFestivalGarland(ceilingY + 2, t);
    }

    // 5. Perspective Checkered Marble / Obsidian Museum Floor
    var floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
    if (sweaterMode) {
      floorGrad.addColorStop(0, '#1c1018');
      floorGrad.addColorStop(0.45, '#130b12');
      floorGrad.addColorStop(1, '#09060b');
    } else {
      floorGrad.addColorStop(0, '#141724');
      floorGrad.addColorStop(0.4, '#0d1019');
      floorGrad.addColorStop(1, '#07080d');
    }
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, width, height - floorY);

    // Floor perspective tile lines
    ctx.save();
    ctx.strokeStyle = sweaterMode ? 'rgba(245, 200, 120, 0.08)' : 'rgba(217, 155, 67, 0.065)';
    ctx.lineWidth = 1;
    var vanishX = width / 2;
    var vanishY = floorY - height * 0.22;
    for (var col = -8; col <= 8; col += 1) {
      var bottomX = vanishX + col * (width / 8);
      ctx.beginPath();
      ctx.moveTo(vanishX + col * (width / 19), floorY);
      ctx.lineTo(bottomX, height);
      ctx.stroke();
    }
    for (var row = 1; row <= 5; row += 1) {
      var ratio = Math.pow(row / 5, 1.55);
      var ry = floorY + ratio * (height - floorY);
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(width, ry);
      ctx.stroke();
    }
    ctx.restore();

    // Baseboard trim
    ctx.fillStyle = sweaterMode ? 'rgba(241, 198, 108, 0.22)' : 'rgba(217, 155, 67, 0.16)';
    ctx.fillRect(0, floorY - 1, width, 2);

    // 6. Volumetric Overhead Spotlights aimed at the 6 Vitrine bays
    var bayCount = 6;
    var margin = Math.max(40, width * 0.075);
    var usableW = width - margin * 2;
    var activeFocus = spotlightIndex >= 0 ? spotlightIndex : hoveredIndex;

    for (var i = 0; i < bayCount; i += 1) {
      var bx = margin + (usableW / bayCount) * (i + 0.5);
      var isVault = i === 5;
      var colorRgb = isVault ? '228, 76, 72' : sweaterMode ? '255, 206, 108' : '225, 168, 82';
      var intensity = 0.72;
      if (activeFocus >= 0) {
        intensity = activeFocus === i ? 1.45 : 0.26;
      } else if (isVault) {
        intensity = 0.88 + 0.18 * Math.sin(t * 2.4);
      }
      var spread = Math.min(130, Math.max(66, (usableW / bayCount) * 0.62));
      drawSpotlightCone(bx, ceilingY + 2, floorY + 20, spread, colorRgb, intensity);
    }

    // 7. Drifting atmospheric dust motes caught in the gallery spotlight beams
    ctx.save();
    for (var m = 0; m < dustMotes.length; m += 1) {
      var mote = dustMotes[m];
      var mxPos = ((mote.x + t * mote.vx + 10) % 1) * width;
      var myPos = ((mote.y + t * mote.vy + 10) % 0.74) * height + ceilingY * 0.5;
      var alpha = 0.12 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.6 + mote.phase));
      ctx.fillStyle = sweaterMode
        ? 'rgba(255, 232, 168, ' + alpha.toFixed(3) + ')'
        : 'rgba(243, 224, 180, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(mxPos, myPos, mote.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 8. Soft theatrical vignette around edges so center gallery pops
    var vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      Math.min(width, height) * 0.24,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.76,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(4, 5, 9, 0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  function tick(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    timeSec += dt;
    drawFrame(timeSec);
    if (!reducedMotion) {
      rafId = global.requestAnimationFrame(tick);
    }
  }

  function init(canvasEl) {
    canvas = canvasEl;
    if (!canvas || !canvas.getContext) return;
    ctx = canvas.getContext('2d');
    reducedMotion =
      typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    initParticles();
    resize();

    if (typeof global.ResizeObserver === 'function') {
      new global.ResizeObserver(resize).observe(canvas);
    } else {
      global.addEventListener('resize', resize);
    }

    if (!reducedMotion && typeof global.requestAnimationFrame === 'function') {
      rafId = global.requestAnimationFrame(tick);
    }
  }

  function setSpotlight(index) {
    spotlightIndex = typeof index === 'number' ? index : -1;
    if (reducedMotion) drawFrame(timeSec);
  }

  function setHover(index) {
    hoveredIndex = typeof index === 'number' ? index : -1;
    if (reducedMotion) drawFrame(timeSec);
  }

  function setSweaterMode(enabled) {
    sweaterMode = Boolean(enabled);
    if (reducedMotion) drawFrame(timeSec);
  }

  global.MuseoScene = {
    init: init,
    setSpotlight: setSpotlight,
    setHover: setHover,
    setSweaterMode: setSweaterMode,
    redraw: function () {
      drawFrame(timeSec);
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
