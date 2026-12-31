/* ==========================================================================
   El Museo de los Horrores — Living Interactive Pixel Christmas Scene
   - Warm plum-to-rose-gold festive dusk palette as permanent default
   - Smooth 60fps FX overlay (twinkling tree lights, rising cottage chimney
     smoke, shooting stars, pointer snow-sparkles, pixel confetti bursts!)
   - Live animated 240x140 pixel-art dioramas inside unwrapped gifts
   Zero external dependencies · Classic IIFE (works over file:// and HTTP)
   ========================================================================== */
(function (global) {
  'use strict';

  var hallCanvas = null;
  var pen = null;
  var fxCanvas = null;
  var fxPen = null;

  var H = 320;
  var W = 568;
  var center = 284;
  var seed = 251226;
  var activeGiftIndex = -1;
  var absolvedRatio = 0; // 0..1 brightens tree star & lights as pieces are absolved!
  var reducedMotion = false;

  // Dynamic FX state (lives on fxCanvas at low pixel resolution for crisp pixel particles!)
  var fairyLights = [];
  var chimneys = [];
  var particles = [];
  var shootingStars = [];
  var treePulse = 0;
  var scanActive = false;
  var scanElapsed = 0;
  var rafId = 0;
  var timeSec = 0;
  var lastTs = 0;

  // Animated 240x140 diorama loop inside open gift dialog
  var dioramaCanvas = null;
  var dioramaWing = null;
  var dioramaExhibit = null;
  var dioramaShake = 0;
  var dioramaRaf = 0;
  var dioramaTime = 0;

  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }

  function box(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function disc(ctx, x, y, r, color) {
    for (var i = -r; i <= r; i += 1) {
      var dx = Math.round(Math.sqrt(r * r - i * i));
      box(ctx, x - dx, y + i, 2 * dx + 1, 1, color);
    }
  }

  function glow(ctx, x, y, radius, color) {
    var light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + '00');
    box(ctx, x - radius, y - radius, 2 * radius, 2 * radius, light);
  }

  // ---------------------------------------------------------------------------
  // Static Festive Base Layer (Painted on resize, warm plum-rose-gold default!)
  // ---------------------------------------------------------------------------

  function paintWinterSky() {
    var dusk = pen.createLinearGradient(0, 0, 0, 215);
    ['#140a24', '#2d153e', '#5d244c', '#a8475a', '#f7b286'].forEach(function (c, i) {
      dusk.addColorStop(i / 4, c);
    });
    box(pen, 0, 0, W, H, dusk);

    for (var i = 0; i < W; i += 1) {
      var sx = random() * W;
      var sy = random() * 145;
      if (Math.abs(sx - center) < 126 && sy < 74) continue;
      if (i % 20 === 0) {
        glow(pen, sx, sy, 7, '#ffbe8a60');
        box(pen, sx - 1, sy, 3, 1, '#ffe2ad');
        box(pen, sx, sy - 2, 1, 5, '#fff8dc');
      } else {
        box(pen, sx, sy, 1, 1, i % 4 === 0 ? '#fff3d4' : '#f2c4e088');
      }
    }

    // Crescent winter moon
    var mx = Math.round(W * 0.84);
    var my = W < 360 ? 96 : 52;
    glow(pen, mx, my, 54, '#ffd4856e');
    disc(pen, mx, my, 12, '#ffd485');
    disc(pen, mx - 1, my - 1, 11, '#fff5c8');
    disc(pen, mx + 4, my - 4, 10, '#2c153d');

    for (var c = 0; c < W / 6; c += 1) {
      var cx = random() * W;
      var cy = 84 + random() * 78;
      box(pen, cx, cy, random() * 44, 1, '#ffd4d838');
      box(pen, cx + 6, cy - 1, random() * 18, 1, '#ffd4d824');
    }
  }

  function paintPine(x, bottom, height, shade, snow) {
    for (var i = 0; i < height; i += 1) {
      var radius = Math.floor((height - i) * 0.22 * (1 - (i % 8) * 0.045));
      box(pen, x - radius, bottom - i, radius * 2 + 1, 1, shade);
      if (i && i % 8 === 0) box(pen, x - radius, bottom - i, radius, 1, snow);
    }
  }

  function paintMountainVillage() {
    chimneys = [];
    for (var x = 0; x < W; x += 1) {
      var t = x * 0.017;
      var ridge =
        106 +
        38 * Math.abs(Math.sin(t + 0.6)) +
        16 * Math.abs(Math.sin(t * 2.2)) +
        random() * 2;
      var edge = Math.sin(t * 2 + 1.3) > 0;
      box(pen, x, ridge, 1, 115, edge ? '#594278' : '#433163');
      box(
        pen,
        x,
        ridge,
        1,
        5 + Math.sin(x * 0.22) * 3 + random() * 2,
        edge ? '#e0cbe8' : '#a896c9',
      );
      var y = 166 + Math.sin(t * 1.7) * 11;
      box(pen, x, y, 1, 72, '#342654');
      if (x % 3 === 0) paintPine(x, y + 4, 6 + random() * 11, '#342654', '#5c4b82');
    }

    for (var px = 0; px < W; px += 9) {
      paintPine(px, 204, 16 + random() * 28, '#231c42', '#5b4c80');
    }

    for (var gx = 16; gx < W; gx += 32) {
      if (Math.abs(gx - center) < 58) continue;
      var sz = 8 + Math.round(5 * random());
      var gh = Math.round(sz * 0.72);
      var gy = 202 + Math.round(random() * 4);
      var red = gx % 2 === 0;
      box(pen, gx - sz, gy - gh, sz * 2, gh, red ? '#933e49' : '#613c5d');
      box(pen, gx - sz, gy - gh, sz, gh, '#3b2447');
      // Chimney
      var chX = gx + Math.round(sz * 0.35);
      var chY = gy - gh * 2 - 3;
      box(pen, chX, chY, 3, gh, '#4b2d47');
      box(pen, chX - 1, chY, 5, 2, '#f0e2f7');
      chimneys.push({ x: chX + 1, y: chY - 1, phase: random() * 6.28 });

      for (var ri = 0; ri < gh + 3; ri += 1) {
        var rr = Math.round(ri * 1.25);
        box(pen, gx - rr, gy - 2 * gh - 3 + ri, 2 * rr + 1, 1, '#492544');
        box(pen, gx - rr, gy - 2 * gh - 4 + ri, rr * 2 + 1, 1, '#c8b8e2');
        box(pen, gx - rr, gy - 2 * gh - 4 + ri, rr + 1, 1, '#fdf0e4');
      }
      for (var wx = -sz + 2; wx < sz - 2; wx += 5) {
        if (random() < 0.16) continue;
        box(pen, gx + wx, gy - gh + 2, 3, gh - 4, '#ffb65c');
        box(pen, gx + wx, gy - gh + 2, 2, 2, '#fffcc0');
        glow(pen, gx + wx + 1, gy - gh + 3, 8, '#ffa85578');
      }
      box(pen, gx - sz - 2, gy, 2 * sz + 4, 2, '#ecdcf8');
    }

    // Snowy courtyard foreground
    box(pen, 0, 206, W, 114, '#8b8ec2');
    for (var s = 0; s < W; s += 1) {
      box(pen, random() * W, 208 + random() * 18, random() * 14, 1, s % 3 ? '#d4c9ef' : '#7376ab');
    }
    for (var fx = 0; fx < W; fx += 1) {
      var edgeDist = Math.abs(fx - center) / Math.max(1, center);
      var bankY = 220 + Math.sin(fx * 0.028) * 5 - edgeDist * 10;
      box(pen, fx, bankY, 1, 110, '#5a5f99');
      box(pen, fx, bankY, 1, 4, '#d1cef0');
      if (edgeDist > 0.62 && fx % 14 === 0) {
        paintPine(fx, bankY + 4, 14 + random() * Math.pow(edgeDist, 3) * 76, '#1b1d42', '#52578f');
      }
      var frontY = 229 + Math.cos(fx * 0.024) * 3 - edgeDist * 8;
      box(pen, fx, frontY, 1, 95, '#a7b1df');
      box(pen, fx, frontY, 1, 4, '#f6effb');
    }
    for (var d = 0; d < W / 2; d += 1) {
      box(pen, random() * W, 232 + random() * 52, 1 + random() * 7, 1, '#dddaf7');
    }

    var floorFade = pen.createLinearGradient(0, 234, 0, H);
    floorFade.addColorStop(0, '#18103800');
    floorFade.addColorStop(0.68, '#160d30dd');
    floorFade.addColorStop(1, '#0e0720');
    box(pen, 0, 234, W, H - 234, floorFade);
  }

  function paintGrandChristmasTree() {
    fairyLights = [];
    glow(pen, center, 152, 118, '#ff98607e');

    // Trunk
    box(pen, center - 8, 192, 17, 42, '#5c3442');
    box(pen, center - 8, 192, 6, 42, '#3d1f2d');

    // Five layered pine tiers with snow-dusted tips
    for (var tier = 4; tier >= 0; tier -= 1) {
      var r = 22 + tier * 11;
      var y = 88 + tier * 16;
      var h = 36 + tier * 7;
      for (var x = -r; x <= r; x += 1) {
        var d = Math.abs(x) / r;
        var top = y + (h - 7) * Math.pow(d, 0.74) + random() * 3;
        var hem =
          y +
          h +
          Math.sin(x * 0.62) * 2 +
          Math.cos(x * 0.19) * 2 +
          random() * 2 -
          d * 4;
        box(pen, center + x, top, 1, hem - top + 4, '#0c2036');
        box(pen, center + x, top, 1, hem - top, '#0f444e');
        box(pen, center + x, top, 1, (hem - top) * 0.74, x < 0 ? '#156a62' : '#125358');
        box(pen, center + x, top, 1, (hem - top) * 0.35, '#2b8f7c');
        if (d > 0.44) box(pen, center + x, top, 1, 1 + random() * 2, '#c4eae1');
        if (random() < 0.34) box(pen, center + x, hem - 7, 1, 5, '#0e3145');
      }
    }

    // Golden garlands + record fairy light coordinates for gentle live twinkling!
    var bulbPalette = ['#ffcf5a', '#ff736a', '#6df0d8', '#ffe994'];
    for (var k = 0; k < 5; k += 1) {
      var radius = 14 + k * 10;
      for (var gx = -radius; gx <= radius; gx += 1) {
        var gy =
          118 +
          k * 22 -
          8 * Math.pow(gx / radius, 2) +
          ((k % 2 ? 1 : -1) * 4 * gx) / radius;
        box(pen, center + gx, gy, 1, 1, '#d9934a');
        if ((gx + radius) % 7 === 0) {
          fairyLights.push({
            x: center + gx,
            y: gy,
            color: bulbPalette[(k * 5 + Math.abs(gx)) % bulbPalette.length],
            phase: (k * 1.3 + gx * 0.17) % 6.28,
          });
          glow(pen, center + gx, gy, 7, '#ffa62998');
          box(pen, center + gx - 1, gy - 1, 3, 3, '#ffce58');
          box(pen, center + gx, gy - 1, 1, 2, '#fffcd4');
        }
      }
    }

    var baubles = [
      [0, 107, 0],
      [-10, 127, 1],
      [12, 128, 0],
      [-24, 144, 0],
      [2, 150, 2],
      [24, 149, 1],
      [-33, 166, 1],
      [-9, 172, 0],
      [16, 173, 1],
      [35, 168, 2],
      [-41, 193, 0],
      [-19, 191, 2],
      [6, 194, 0],
      [31, 189, 0],
      [48, 196, 1],
    ];
    var darkCols = ['#85263e', '#ab5736', '#185c96'];
    var litCols = ['#fe645a', '#ffc45a', '#55e0d4'];
    baubles.forEach(function (b) {
      box(pen, center + b[0] - 1, b[1] - 5, 3, 2, '#d8a44d');
      disc(pen, center + b[0], b[1], 4, darkCols[b[2]]);
      disc(pen, center + b[0], b[1] - 1, 3, litCols[b[2]]);
      box(pen, center + b[0] - 2, b[1] - 2, 2, 2, '#fff7cf');
    });

    // Base star shape
    glow(pen, center, 86, 36, '#ffda59aa');
    var star = [
      '      *',
      '     ***',
      '     ***',
      '*************',
      ' ***********',
      '   *******',
      '   *******',
      '   *******',
      '  ***   ***',
      '  *       *',
    ];
    star.forEach(function (line, sy) {
      for (var sx = 0; sx < line.length; sx += 1) {
        if (line[sx] === '*') {
          box(pen, center + 2 * (sx - 6) - 1, 75 + 2 * sy, 2, 2, sy < 5 ? '#fff8b0' : '#ffbb3d');
        }
      }
    });
  }

  function paintHall() {
    if (!hallCanvas || !pen) return;
    seed = 251226;
    var cw = hallCanvas.clientWidth || global.innerWidth || 1280;
    var ch = hallCanvas.clientHeight || global.innerHeight || 720;
    W = Math.max(320, Math.round((cw / Math.max(1, ch)) * H));
    hallCanvas.width = W;
    hallCanvas.height = H;
    if (fxCanvas) {
      fxCanvas.width = W;
      fxCanvas.height = H;
    }
    center = Math.round(W / 2);

    paintWinterSky();
    paintMountainVillage();
    paintGrandChristmasTree();
  }

  // ---------------------------------------------------------------------------
  // Live 60fps Pixel FX Layer (Twinkling Lights, Chimney Smoke, Shooting Stars,
  // Pointer Sparkles & Pixel Confetti Bursts!)
  // ---------------------------------------------------------------------------

  function toSceneCoords(clientX, clientY) {
    if (!fxCanvas) return { x: center, y: H * 0.5 };
    var rect = fxCanvas.getBoundingClientRect();
    var rx = (clientX - rect.left) / Math.max(1, rect.width);
    var ry = (clientY - rect.top) / Math.max(1, rect.height);
    return { x: rx * W, y: ry * H };
  }

  function spawnSparkles(sceneX, sceneY, count, palette) {
    var colors = palette || ['#fff8c4', '#ffd062', '#ff7c75', '#8af0d8'];
    for (var i = 0; i < count; i += 1) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 14 + Math.random() * 58;
      particles.push({
        x: sceneX,
        y: sceneY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        gravity: 68,
        life: 0.55 + Math.random() * 0.75,
        maxLife: 1.25,
        size: Math.random() < 0.4 ? 2 : 1,
        color: colors[i % colors.length],
      });
    }
    if (particles.length > 260) {
      particles.splice(0, particles.length - 260);
    }
  }

  function triggerShootingStar(startX, startY) {
    var sx = typeof startX === 'number' ? startX : W * (0.68 + Math.random() * 0.24);
    var sy = typeof startY === 'number' ? startY : 24 + Math.random() * 44;
    shootingStars.push({
      x: sx,
      y: sy,
      vx: -145 - Math.random() * 55,
      vy: 42 + Math.random() * 24,
      life: 0.75,
      maxLife: 0.75,
    });
  }

  function triggerTreeBurst() {
    treePulse = 1.0;
    spawnSparkles(center, 85, 28, ['#fff8b8', '#ffd25a', '#ff756c', '#7ef2d4']);
    spawnSparkles(center, 155, 18, ['#ffe694', '#ffbb4a', '#ffffff']);
  }

  function triggerConfettiAt(clientX, clientY) {
    var pt = toSceneCoords(clientX, clientY);
    spawnSparkles(pt.x, pt.y, 26, ['#ffd25a', '#ff645e', '#6df0c8', '#fff5cc', '#c78cff']);
  }

  function startScanAnimation() {
    scanActive = true;
    scanElapsed = 0;
    treePulse = 0.8;
    triggerShootingStar(W * 0.86, 36);
  }

  function stopScanAnimation(success) {
    scanActive = false;
    if (success) {
      triggerTreeBurst();
      spawnSparkles(center - 62, 232, 20, ['#ffd25a', '#ff645e', '#6df0c8', '#fff5cc']);
      spawnSparkles(center + 62, 232, 20, ['#ffd25a', '#c78cff', '#6df0c8', '#fff5cc']);
      triggerShootingStar(W * 0.82, 32);
    }
  }

  function triggerCelebration() {
    triggerTreeBurst();
    spawnSparkles(center - 80, 190, 26, ['#ffd25a', '#ff645e', '#6df0c8', '#fff5cc', '#e6a0ff']);
    spawnSparkles(center + 80, 190, 26, ['#ffd25a', '#ff645e', '#6df0c8', '#fff5cc', '#e6a0ff']);
    spawnSparkles(center, 224, 30, ['#fff8c4', '#ffd25a', '#ff7c75', '#8ef0cf']);
    triggerShootingStar(W * 0.85, 30);
    triggerShootingStar(W * 0.65, 48);
  }

  function drawPixelSleigh(ctx, sx, sy) {
    var x = Math.round(sx);
    var y = Math.round(sy);
    glow(ctx, x + 8, y + 3, 18, '#ffd25a55');
    box(ctx, x - 20, y + 1, 5, 3, '#f7d59c');
    box(ctx, x - 22, y - 1, 2, 2, '#ff5f5a');
    box(ctx, x - 11, y + 2, 5, 3, '#f7d59c');
    box(ctx, x - 15, y + 2, 16, 1, '#ffd25a');
    box(ctx, x, y, 12, 5, '#d93848');
    box(ctx, x + 2, y - 2, 4, 2, '#fff5d4');
    box(ctx, x + 7, y - 2, 4, 2, '#2aa87c');
    box(ctx, x - 1, y + 5, 14, 1, '#ffd25a');
    box(ctx, x - 2, y + 4, 2, 1, '#ffd25a');
  }

  function renderFx(dt) {
    if (!fxPen || !fxCanvas) return;
    fxPen.clearRect(0, 0, W, H);

    // 1. Gentle twinkling tree fairy lights + dynamic star pulse (or lively scan wave!)
    if (treePulse > 0) treePulse = Math.max(0, treePulse - dt * 1.4);
    var scanBoost = scanActive ? 0.55 : 0;
    var starRadius =
      26 +
      absolvedRatio * 20 +
      (treePulse + scanBoost) * 26 +
      Math.sin(timeSec * (scanActive ? 7.5 : 2.4)) * (scanActive ? 8 : 4);
    glow(fxPen, center, 86, starRadius, '#ffe278' + (treePulse > 0.05 || scanActive ? 'cc' : '66'));

    for (var i = 0; i < fairyLights.length; i += 1) {
      var bulb = fairyLights[i];
      var wave = 0.5 + 0.5 * Math.sin(timeSec * (scanActive ? 8.0 : 2.6) + bulb.phase);
      if (wave > 0.45 || treePulse > 0.2 || scanActive) {
        var alphaHex = wave > 0.72 || treePulse > 0.2 ? 'd4' : '70';
        glow(fxPen, bulb.x, bulb.y, 6 + wave * 3 + (treePulse + scanBoost) * 4, bulb.color + alphaHex);
        box(fxPen, bulb.x - 1, bulb.y - 1, 2, 2, '#fffbe0');
      }
    }

    // 1b. Active GitHub Scan Magic: Santa's sleigh + spiraling golden sparkles up the tree!
    if (scanActive && !reducedMotion) {
      scanElapsed += dt;
      var sleighProgress = (scanElapsed * 0.28) % 1.25;
      var sleighX = W + 24 - sleighProgress * (W + 72);
      var sleighY = 38 + Math.sin(scanElapsed * 3.2) * 7;
      drawPixelSleigh(fxPen, sleighX, sleighY);

      if (Math.random() < dt * 26) {
        particles.push({
          x: sleighX + 12,
          y: sleighY + 3,
          vx: 14 + Math.random() * 18,
          vy: (Math.random() - 0.5) * 14,
          gravity: 16,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          size: Math.random() < 0.5 ? 2 : 1,
          color: Math.random() < 0.5 ? '#ffe78a' : '#ff9da8',
        });
      }

      var orbitT = scanElapsed * 3.4;
      for (var orb = 0; orb < 2; orb += 1) {
        var frac = (scanElapsed * 0.55 + orb * 0.5) % 1;
        var oy = 224 - frac * 136;
        var orad = (1 - frac * 0.85) * 58;
        var ox = center + Math.cos(orbitT + orb * Math.PI) * orad;
        glow(fxPen, ox, oy, 8, '#ffe07d99');
        box(fxPen, ox, oy, 2, 2, '#fffbe0');
      }

      if (Math.random() < dt * 1.4 && shootingStars.length < 3) {
        triggerShootingStar();
      }
    }

    // 2. Spotlight pool beneath active Autopilot Tour gift
    if (activeGiftIndex >= 0 && activeGiftIndex < 6) {
      var span = Math.min(W * 0.78, 340);
      var gxSpot = center - span / 2 + (span / 5) * activeGiftIndex;
      glow(fxPen, gxSpot, 244, 34 + Math.sin(timeSec * 3) * 4, '#ffe18480');
    }

    // 3. Soft pixel chimney smoke rising gently from snowy cottages
    for (var c = 0; c < chimneys.length; c += 1) {
      var ch = chimneys[c];
      for (var puff = 0; puff < 3; puff += 1) {
        var cycle = (timeSec * 0.35 + ch.phase + puff * 0.33) % 1;
        var sx = ch.x + Math.sin(cycle * 5 + ch.phase) * 3 + cycle * 4;
        var sy = ch.y - cycle * 18;
        var alpha = (1 - cycle) * 0.34;
        fxPen.fillStyle = 'rgba(246, 234, 248, ' + alpha.toFixed(2) + ')';
        fxPen.fillRect(Math.round(sx), Math.round(sy), cycle > 0.5 ? 2 : 1, cycle > 0.5 ? 2 : 1);
      }
    }

    // 4. Occasional ambient shooting stars
    if (!reducedMotion && Math.random() < dt * 0.14 && shootingStars.length < 2) {
      triggerShootingStar();
    }
    for (var s = shootingStars.length - 1; s >= 0; s -= 1) {
      var st = shootingStars[s];
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.life -= dt;
      if (st.life <= 0) {
        shootingStars.splice(s, 1);
        continue;
      }
      var ratio = st.life / st.maxLife;
      fxPen.strokeStyle = 'rgba(255, 245, 200, ' + (ratio * 0.9).toFixed(2) + ')';
      fxPen.lineWidth = 1.5;
      fxPen.beginPath();
      fxPen.moveTo(st.x, st.y);
      fxPen.lineTo(st.x - st.vx * 0.12, st.y - st.vy * 0.12);
      fxPen.stroke();
      box(fxPen, st.x, st.y, 2, 2, '#fffbe0');
    }

    // 5. Sparkles & pixel confetti particles
    for (var p = particles.length - 1; p >= 0; p -= 1) {
      var pt = particles[p];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.gravity * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(p, 1);
        continue;
      }
      fxPen.globalAlpha = Math.min(1, pt.life / 0.45);
      box(fxPen, pt.x, pt.y, pt.size, pt.size, pt.color);
    }
    fxPen.globalAlpha = 1;
  }

  function tick(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    timeSec += dt;
    renderFx(dt);
    if (!reducedMotion) {
      rafId = global.requestAnimationFrame(tick);
    }
  }

  // ---------------------------------------------------------------------------
  // Crisp 5x7 Pixel Bitmap Marquee ("MUSEO DE LOS HORRORES")
  // ---------------------------------------------------------------------------

  var BITMAP_FONT = {
    A: [14, 17, 17, 31, 17, 17, 17],
    B: [30, 17, 17, 30, 17, 17, 30],
    C: [14, 17, 16, 16, 16, 17, 14],
    D: [30, 17, 17, 17, 17, 17, 30],
    E: [31, 16, 16, 30, 16, 16, 31],
    F: [31, 16, 16, 30, 16, 16, 16],
    G: [14, 17, 16, 23, 17, 17, 14],
    H: [17, 17, 17, 31, 17, 17, 17],
    I: [14, 4, 4, 4, 4, 4, 14],
    L: [16, 16, 16, 16, 16, 16, 31],
    M: [17, 27, 21, 21, 17, 17, 17],
    N: [17, 25, 21, 19, 17, 17, 17],
    O: [14, 17, 17, 17, 17, 17, 14],
    P: [30, 17, 17, 30, 16, 16, 16],
    R: [30, 17, 17, 30, 20, 18, 17],
    S: [15, 16, 16, 14, 1, 1, 30],
    T: [31, 4, 4, 4, 4, 4, 4],
    U: [17, 17, 17, 17, 17, 17, 14],
    V: [17, 17, 17, 17, 17, 10, 4],
    '&': [12, 18, 20, 8, 21, 18, 13],
    ' ': [0, 0, 0, 0, 0, 0, 0],
  };

  function paintMarquee(canvasEl) {
    if (!canvasEl || !canvasEl.getContext) return;
    var text = 'COAL & COMMITS';
    var charW = 6;
    var scale = 2;
    canvasEl.width = text.length * charW * scale + 4;
    canvasEl.height = 18;
    var ctx = canvasEl.getContext('2d');
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);

    for (var i = 0; i < text.length; i += 1) {
      var glyph = BITMAP_FONT[text[i]] || BITMAP_FONT[' '];
      var ox = 2 + i * charW * scale;
      for (var row = 0; row < glyph.length; row += 1) {
        var bits = glyph[row];
        for (var bit = 0; bit < 5; bit += 1) {
          if (bits & (1 << (4 - bit))) {
            var px = ox + bit * scale;
            var py = 2 + row * scale;
            ctx.fillStyle = '#2d0c24';
            ctx.fillRect(px + 2, py + 2, scale, scale);
            ctx.fillStyle = row < 2 ? '#fff9dc' : row < 5 ? '#ffd66e' : '#e69d3c';
            ctx.fillRect(px, py, scale, scale);
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Live Animated 240x140 Pixel-Art Diorama Inside Unwrapped Gift Dialog
  // ---------------------------------------------------------------------------

  function drawDioramaFrame(ctx, wingId, exhibit, t, shakeAmt) {
    var ox = shakeAmt > 0 ? Math.round((Math.random() - 0.5) * shakeAmt * 6) : 0;
    var oy = shakeAmt > 0 ? Math.round((Math.random() - 0.5) * shakeAmt * 4) : 0;

    ctx.save();
    ctx.clearRect(0, 0, 240, 140);
    ctx.translate(ox, oy);

    var bg = ctx.createLinearGradient(0, 0, 0, 140);
    if (wingId === 'boveda-censurada') {
      bg.addColorStop(0, '#240c1b');
      bg.addColorStop(1, '#100712');
    } else {
      bg.addColorStop(0, '#241438');
      bg.addColorStop(1, '#110b22');
    }
    box(ctx, -6, -6, 252, 152, bg);

    // Animated spotlight breathing
    var spotR = 88 + Math.sin(t * 2.2) * 8;
    glow(ctx, 120, 26, spotR, wingId === 'boveda-censurada' ? '#f04e545c' : '#ffcf7255');

    // Warm floor & pedestal
    box(ctx, 0, 108, 240, 32, '#1f1636');
    box(ctx, 0, 108, 240, 2, '#7d5c8c');
    box(ctx, 74, 96, 92, 16, '#2d1e42');
    box(ctx, 72, 94, 96, 3, '#ffcf72');

    // Twinkling corner holiday pine sprigs
    for (var s = 0; s < 5; s += 1) {
      box(ctx, 8 + s * 4, 12 + (s % 2), 6, 3, '#1e735c');
      box(ctx, 226 - s * 4, 12 + (s % 2), 6, 3, '#1e735c');
    }
    var blink = Math.sin(t * 4) > 0;
    box(ctx, 14, 14, 2, 2, blink ? '#ff655c' : '#ffd25c');
    box(ctx, 224, 14, 2, 2, blink ? '#ffd25c' : '#6ef0d2');

    if (wingId === 'gran-commit-unico') {
      var bob = Math.round(Math.sin(t * 2) * 1.5);
      box(ctx, 92, 22 + bob, 56, 72, '#22223d');
      box(ctx, 96, 20 + bob, 48, 74, '#302d52');
      box(ctx, 120, 20 + bob, 24, 74, '#1b1a33');
      var crackCol = Math.sin(t * 4.5) > 0 ? '#ffe688' : '#ffaa44';
      box(ctx, 106, 30 + bob, 3, 14, crackCol);
      box(ctx, 109, 44 + bob, 6, 3, crackCol);
      box(ctx, 115, 47 + bob, 3, 18, crackCol);
      box(ctx, 112, 65 + bob, 3, 16, '#ff8b4a');
      for (var ln = 0; ln < 6; ln += 1) {
        var drift = Math.round(Math.sin(t * 3 + ln) * 2);
        box(ctx, 62 + drift, 38 + ln * 8, 22, 3, ln % 2 ? '#6ee6b8' : '#ff7b72');
        box(ctx, 156 - drift, 42 + ln * 8, 22, 3, ln % 2 ? '#ffcf6c' : '#b7a8eb');
      }
      box(ctx, 104, 48 + bob, 34, 20, '#ffe173');
      box(ctx, 104, 66 + bob, 34, 2, '#c9932c');
      ctx.fillStyle = '#241808';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.fillText('update', 107, 60 + bob);
    } else if (wingId === 'fix-eterno') {
      var tags = [
        { y: 24, x: 76, w: 46, c: '#3d3f75', t: 'fix' },
        { y: 38, x: 96, w: 50, c: '#544a8a', t: 'fix2' },
        { y: 52, x: 80, w: 66, c: '#963b4d', t: 'again' },
        { y: 66, x: 100, w: 64, c: '#c94b54', t: 'pls work' },
        { y: 80, x: 88, w: 48, c: '#236e6b', t: 'typo' },
      ];
      var activeIdx = Math.floor(t * 2.2) % tags.length;
      tags.forEach(function (tg, i) {
        var shift = i === activeIdx ? 4 : 0;
        box(ctx, tg.x + 2 + shift, tg.y + 2, tg.w, 12, '#09071a');
        box(ctx, tg.x + shift, tg.y, tg.w, 12, tg.c);
        box(ctx, tg.x + shift, tg.y, tg.w, 1, i === activeIdx ? '#ffffff' : '#fff3c9');
        ctx.fillStyle = '#fff8e2';
        ctx.font = 'bold 8px Consolas, monospace';
        ctx.fillText(tg.t, tg.x + 6 + shift, tg.y + 9);
      });
      box(ctx, 64, 30, 3, 56, '#ffd264');
      box(ctx, 174, 30, 3, 56, '#ffd264');
      box(ctx, 64, 28, 12, 3, '#ffd264');
      box(ctx, 165, 84, 12, 3, '#ffd264');
    } else if (wingId === 'archivo-inmortal') {
      var ghosts = [
        { x: 70, y: 36, ph: 0, body: '#363b69', rim: '#88c2f0', lbl: '_old' },
        { x: 124, y: 34, ph: 2.1, body: '#355175', rim: '#99e6f0', lbl: '_v2' },
        { x: 96, y: 22, ph: 4.2, body: '#396b82', rim: '#e0fcff', lbl: 'final2' },
      ];
      ghosts.forEach(function (g) {
        var fy = Math.round(g.y + Math.sin(t * 2.4 + g.ph) * 4);
        box(ctx, g.x, fy, 44, 54, g.body);
        box(ctx, g.x, fy, 34, 2, g.rim);
        box(ctx, g.x, fy, 2, 54, g.rim);
        box(ctx, g.x + 34, fy, 10, 10, g.rim);
        box(ctx, g.x + 12, fy + 20, 5, 6, '#091426');
        box(ctx, g.x + 26, fy + 20, 5, 6, '#091426');
        box(ctx, g.x + 13, fy + 21, 2, 2, '#d9fbff');
        box(ctx, g.x + 27, fy + 21, 2, 2, '#d9fbff');
        box(ctx, g.x + 6, fy + 52, 8, 4, '#130c24');
        box(ctx, g.x + 24, fy + 52, 8, 4, '#130c24');
        ctx.fillStyle = '#ffe596';
        ctx.font = 'bold 8px Consolas, monospace';
        ctx.fillText(g.lbl, g.x + 6, fy + 44);
      });
    } else if (wingId === 'madrugada-panico') {
      var rawClock =
        (exhibit && exhibit.evidence && exhibit.evidence.localTime && exhibit.evidence.localTime.slice(0, 5)) ||
        '03:42';
      var showColon = Math.floor(t * 2) % 2 === 0;
      var clockLabel = showColon ? rawClock : rawClock.replace(':', ' ');
      disc(ctx, 196, 30, 10, '#ffe394');
      disc(ctx, 200, 27, 9, '#221335');
      box(ctx, 64, 42, 92, 48, '#2b2447');
      box(ctx, 66, 40, 88, 4, '#ffcf72');
      box(ctx, 74, 34, 20, 6, '#e04f56');
      box(ctx, 72, 50, 76, 32, '#140910');
      box(ctx, 72, 50, 76, 2, '#e04f56');
      glow(ctx, 110, 66, 34, '#ff474d55');
      ctx.fillStyle = '#ff5a5f';
      ctx.font = 'bold 22px Consolas, monospace';
      ctx.fillText(clockLabel, 78, 73);
      // Coffee mug with rising animated steam
      box(ctx, 166, 68, 22, 22, '#f0e2c8');
      box(ctx, 188, 73, 5, 11, '#f0e2c8');
      box(ctx, 188, 75, 3, 7, '#160d26');
      box(ctx, 169, 71, 16, 4, '#5a2e1f');
      var st1 = Math.round((t * 14) % 14);
      var st2 = Math.round(((t * 14) + 7) % 14);
      box(ctx, 173 + Math.round(Math.sin(t * 3) * 1.5), 64 - st1, 2, 5, '#e8d8f5');
      box(ctx, 180 + Math.round(Math.cos(t * 3) * 1.5), 64 - st2, 2, 5, '#e8d8f5');
    } else if (wingId === 'borrar-y-pegar') {
      var swing = Math.round(Math.sin(t * 2.5) * 6);
      box(ctx, 94 + swing, 36, 52, 58, '#4e4c73');
      box(ctx, 98 + swing, 30, 44, 64, '#6b6594');
      box(ctx, 102 + swing, 26, 36, 6, '#9c94c9');
      box(ctx, 120 + swing, 26, 22, 68, '#47436b');
      ctx.fillStyle = '#fff5d4';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText('R.I.P.', 103 + swing, 52);
      ctx.fillStyle = '#99f0da';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.fillText('REVERT', 105 + swing, 68);
      ctx.fillStyle = '#ffb3a8';
      ctx.fillText('RE-ADD', 105 + swing, 80);
      box(ctx, 48, 54, 32, 4, '#ffd264');
      box(ctx, 52, 50, 4, 12, '#ffd264');
      box(ctx, 160, 68, 32, 4, '#99f0da');
      box(ctx, 184, 64, 4, 12, '#99f0da');
    } else if (wingId === 'mensaje-criptico') {
      var floatY = Math.round(Math.sin(t * 2.4) * 3);
      var msgs = ['"update"', '"wip"', '"stuff"', '"..."'];
      var shown = msgs[Math.floor(t * 1.2) % msgs.length];
      box(ctx, 64, 24 + floatY, 112, 46, '#2e214a');
      box(ctx, 66, 22 + floatY, 108, 4, '#ffd262');
      box(ctx, 68, 28 + floatY, 104, 38, '#19102e');
      box(ctx, 112, 70 + floatY, 14, 8, '#2e214a');
      box(ctx, 116, 78 + floatY, 8, 6, '#ffd262');
      ctx.fillStyle = '#ffe596';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.fillText(shown, 84, 52 + floatY);
      var q1 = Math.round(Math.sin(t * 3) * 4);
      ctx.fillStyle = '#8ef0cf';
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText('?', 46, 46 + q1);
      ctx.fillText('?', 186, 56 - q1);
    } else if (wingId === 'fin-de-semana') {
      box(ctx, 68, 26, 76, 66, '#fff2d4');
      box(ctx, 68, 26, 76, 18, '#c93848');
      box(ctx, 82, 20, 6, 10, '#ffd262');
      box(ctx, 124, 20, 6, 10, '#ffd262');
      ctx.fillStyle = '#fff8dc';
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.fillText('FRI 18:00', 80, 38);
      ctx.fillStyle = '#241335';
      ctx.font = 'bold 20px Consolas, monospace';
      ctx.fillText('SHIP!', 76, 68);
      ctx.fillStyle = '#a83446';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.fillText('WEEKEND', 86, 84);
      var ry = 66 - Math.round((t * 18) % 44);
      box(ctx, 166, ry, 12, 18, '#f0e8ff');
      box(ctx, 168, ry - 4, 8, 4, '#ff655c');
      box(ctx, 163, ry + 12, 3, 6, '#ff655c');
      box(ctx, 178, ry + 12, 3, 6, '#ff655c');
      box(ctx, 169, ry + 4, 6, 6, '#6fd8f0');
      box(ctx, 169, ry + 18, 6, 5 + Math.round(Math.sin(t * 14) * 2), '#ffd262');
    } else if (wingId === 'gran-purga') {
      box(ctx, 82, 46, 76, 46, '#2b2447');
      box(ctx, 80, 44, 80, 6, '#ff6a64');
      box(ctx, 90, 56, 60, 8, '#120b20');
      ctx.fillStyle = '#ff8b85';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText('-LINES', 96, 82);
      for (var strip = 0; strip < 5; strip += 1) {
        var fall = Math.round((t * 28 + strip * 9) % 34);
        box(ctx, 90 + strip * 12, 16 + fall, 8, 10, strip % 2 ? '#ff6a64' : '#ff9d98');
      }
      var sy = Math.round(Math.sin(t * 3.5) * 4);
      box(ctx, 54, 52 + sy, 4, 4, '#8ef0cf');
      box(ctx, 180, 44 - sy, 4, 4, '#ffd262');
    } else if (wingId === 'avalancha-deps') {
      var drop = Math.round(Math.abs(Math.sin(t * 2.4)) * 8);
      box(ctx, 86, 74, 24, 18, '#2b7a6c');
      box(ctx, 114, 74, 24, 18, '#3b528c');
      box(ctx, 142, 74, 18, 18, '#7d3f6b');
      box(ctx, 74, 24 + drop, 92, 44, '#c78836');
      box(ctx, 74, 24 + drop, 92, 4, '#ffe594');
      box(ctx, 78, 30 + drop, 84, 34, '#8f5920');
      ctx.fillStyle = '#fff5d4';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText('LOCK.JSON', 88, 50 + drop);
      ctx.fillStyle = '#ffe594';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.fillText('+3,420 LINES', 88, 60 + drop);
    } else if (wingId === 'espejismo-docs') {
      box(ctx, 74, 22, 92, 70, '#fff3d4');
      box(ctx, 74, 22, 92, 12, '#2a5f6b');
      ctx.fillStyle = '#fff8e2';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.fillText('README.md', 92, 31);
      var badgeBlink = Math.floor(t * 2.5) % 2 === 0;
      box(ctx, 82, 40, 32, 8, badgeBlink ? '#2ba87c' : '#ffd262');
      box(ctx, 118, 40, 38, 8, badgeBlink ? '#c93848' : '#6fd8f0');
      for (var row = 0; row < 4; row += 1) {
        box(ctx, 82, 54 + row * 8, 66 - (row % 2) * 14, 3, '#6b557a');
      }
      var qx = 154 + Math.round(Math.sin(t * 5) * 4);
      var qy = 54 + Math.round(Math.cos(t * 5) * 3);
      box(ctx, qx, qy, 18, 4, '#ffd262');
      box(ctx, qx + 12, qy - 6, 10, 6, '#fff8dc');
    } else if (wingId === 'reliquia-genesis') {
      glow(ctx, 120, 56, 44, '#ffd26255');
      disc(ctx, 120, 54, 30, '#2a406e');
      disc(ctx, 120, 54, 27, '#19274a');
      for (var sp = 0; sp < 8; sp += 1) {
        var sx = 100 + ((sp * 11) % 40);
        var sy2 = 34 + Math.round((t * 14 + sp * 7) % 36);
        box(ctx, sx, sy2, 2, 2, '#fff8dc');
      }
      var pulse = Math.sin(t * 4) > 0 ? '#fff9c4' : '#ffd262';
      box(ctx, 118, 40, 4, 12, pulse);
      box(ctx, 114, 44, 12, 4, pulse);
      ctx.fillStyle = '#8ef0cf';
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.fillText('GENESIS', 100, 68);
      box(ctx, 94, 80, 52, 12, '#8c5a2b');
      box(ctx, 98, 82, 44, 3, '#ffd262');
    } else {
      // Vault door with animated laser scan & pulsing alarm
      box(ctx, 76, 18, 88, 76, '#3b202d');
      box(ctx, 80, 22, 80, 68, '#22121d');
      box(ctx, 80, 22, 80, 2, '#f0545a');
      disc(ctx, 120, 52, 20, '#543242');
      disc(ctx, 120, 52, 16, '#1a0f16');
      // Subtle animated wheel spokes
      if (Math.floor(t * 2) % 2 === 0) {
        box(ctx, 118, 36, 4, 32, '#ffd068');
        box(ctx, 104, 50, 32, 4, '#ffd068');
      } else {
        box(ctx, 109, 41, 22, 22, '#ffd068');
        disc(ctx, 120, 52, 10, '#1a0f16');
        box(ctx, 118, 36, 4, 32, '#ffd068');
      }
      disc(ctx, 120, 52, 5, '#e85258');
      // Sweeping crimson laser line
      var laserY = 26 + Math.round(((Math.sin(t * 2.4) + 1) / 2) * 44);
      box(ctx, 82, laserY, 76, 1, '#ff4757cc');
      // Pulsing alarm beacon
      var alarmOn = Math.sin(t * 5) > 0;
      if (alarmOn) glow(ctx, 150, 30, 16, '#ff4048aa');
      box(ctx, 148, 28, 5, 5, alarmOn ? '#ff6266' : '#8a232b');
      // Hazard bar
      for (var hx = 74; hx < 166; hx += 12) {
        box(ctx, hx, 76, 6, 10, '#ffd052');
        box(ctx, hx + 6, 76, 6, 10, '#160d12');
      }
      box(ctx, 90, 77, 60, 8, '#160d12');
      ctx.fillStyle = '#ff9d98';
      ctx.font = 'bold 7px Consolas, monospace';
      ctx.fillText('REDACTED', 100, 83);
    }

    ctx.restore();
  }

  function stopDioramaLoop() {
    if (dioramaRaf && typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(dioramaRaf);
    }
    dioramaRaf = 0;
    dioramaCanvas = null;
  }

  function paintExhibitDiorama(canvasEl, wingId, exhibit) {
    stopDioramaLoop();
    if (!canvasEl || !canvasEl.getContext) return;
    canvasEl.width = 240;
    canvasEl.height = 140;
    dioramaCanvas = canvasEl;
    dioramaWing = wingId;
    dioramaExhibit = exhibit;
    dioramaShake = 0;
    var ctx = canvasEl.getContext('2d');

    function step() {
      if (!dioramaCanvas || !dioramaCanvas.isConnected) {
        stopDioramaLoop();
        return;
      }
      dioramaTime += 0.032;
      if (dioramaShake > 0) dioramaShake = Math.max(0, dioramaShake - 0.08);
      drawDioramaFrame(ctx, dioramaWing, dioramaExhibit, dioramaTime, dioramaShake);
      if (!reducedMotion && typeof global.requestAnimationFrame === 'function') {
        dioramaRaf = global.requestAnimationFrame(step);
      }
    }
    drawDioramaFrame(ctx, wingId, exhibit, dioramaTime, 0);
    if (!reducedMotion && typeof global.requestAnimationFrame === 'function') {
      dioramaRaf = global.requestAnimationFrame(step);
    }
  }

  function shakeDiorama() {
    dioramaShake = 1.0;
    if (reducedMotion && dioramaCanvas && dioramaCanvas.getContext) {
      drawDioramaFrame(dioramaCanvas.getContext('2d'), dioramaWing, dioramaExhibit, dioramaTime + 0.5, 0);
    }
  }

  function init(canvasEl, fxEl, marqueeEl) {
    hallCanvas = canvasEl;
    fxCanvas = fxEl;
    reducedMotion =
      typeof global.matchMedia === 'function' &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (hallCanvas && hallCanvas.getContext) {
      pen = hallCanvas.getContext('2d');
      if (fxCanvas && fxCanvas.getContext) fxPen = fxCanvas.getContext('2d');
      paintHall();
      if (typeof global.ResizeObserver === 'function') {
        new global.ResizeObserver(paintHall).observe(hallCanvas);
      } else {
        global.addEventListener('resize', paintHall);
      }
      if (!reducedMotion && typeof global.requestAnimationFrame === 'function') {
        rafId = global.requestAnimationFrame(tick);
      } else {
        renderFx(0.016);
      }
    }
    if (marqueeEl) {
      paintMarquee(marqueeEl);
    }
  }

  global.MuseoScene = {
    init: init,
    setSpotlight: function (idx) {
      activeGiftIndex = typeof idx === 'number' ? idx : -1;
    },
    setAbsolvedRatio: function (ratio) {
      absolvedRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    },
    triggerTreeBurst: triggerTreeBurst,
    triggerShootingStar: triggerShootingStar,
    triggerConfettiAt: triggerConfettiAt,
    startScanAnimation: startScanAnimation,
    stopScanAnimation: stopScanAnimation,
    triggerCelebration: triggerCelebration,
    spawnPointerSparkle: function (clientX, clientY) {
      if (reducedMotion) return;
      var pt = toSceneCoords(clientX, clientY);
      spawnSparkles(pt.x, pt.y, 1, ['#fff8d4', '#ffd268', '#ffdce8']);
    },
    paintExhibitDiorama: paintExhibitDiorama,
    shakeDiorama: shakeDiorama,
    stopDioramaLoop: stopDioramaLoop,
    redraw: paintHall,
  };
})(typeof window !== 'undefined' ? window : globalThis);
