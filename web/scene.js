/* ==========================================================================
   El Museo de los Horrores — Handcrafted Pixel-Art Christmas Museum Scene
   Low-resolution pixel canvas (image-rendering: pixelated):
   - Full-viewport snowy Christmas Eve winter hall & lit fir tree
   - Crisp 5-pixel bitmap marquee ("MUSEO DE LOS HORRORES")
   - Bespoke 240x140 pixel-art diorama painter for each of the 6 horror wings
   Zero external dependencies · Classic IIFE (works over file:// and HTTP)
   ========================================================================== */
(function (global) {
  'use strict';

  var hallCanvas = null;
  var pen = null;
  var H = 320;
  var W = 568;
  var center = 284;
  var seed = 251226;
  var sweaterMode = false;
  var activeGiftIndex = -1;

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

  function paintWinterSky() {
    var dusk = pen.createLinearGradient(0, 0, 0, 215);
    var stops = sweaterMode
      ? ['#140a24', '#2d153e', '#5d244c', '#a8475a', '#f7b286']
      : ['#081029', '#132454', '#2c417d', '#6d6296', '#ebae87'];
    stops.forEach(function (c, i) {
      dusk.addColorStop(i / 4, c);
    });
    box(pen, 0, 0, W, H, dusk);

    // Pixel stars (keep title marquee zone calm)
    for (var i = 0; i < W; i += 1) {
      var sx = random() * W;
      var sy = random() * 145;
      if (Math.abs(sx - center) < 126 && sy < 74) continue;
      if (i % 21 === 0) {
        glow(pen, sx, sy, 7, '#ffbe8a60');
        box(pen, sx - 1, sy, 3, 1, '#ffe2ad');
        box(pen, sx, sy - 2, 1, 5, '#fff8dc');
      } else {
        box(pen, sx, sy, 1, 1, i % 4 === 0 ? '#fff3d4' : '#9ebff588');
      }
    }

    // Crescent winter moon
    var mx = Math.round(W * 0.84);
    var my = W < 360 ? 96 : 52;
    glow(pen, mx, my, 52, '#ffcf7d66');
    disc(pen, mx, my, 12, '#ffd085');
    disc(pen, mx - 1, my - 1, 11, '#fff3c4');
    disc(pen, mx + 4, my - 4, 10, sweaterMode ? '#2b153c' : '#182b60');

    // Soft twilight cloud bands
    for (var c = 0; c < W / 6; c += 1) {
      var cx = random() * W;
      var cy = 84 + random() * 78;
      box(pen, cx, cy, random() * 44, 1, '#f7c1cc34');
      box(pen, cx + 6, cy - 1, random() * 18, 1, '#f7c1cc22');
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
    for (var x = 0; x < W; x += 1) {
      var t = x * 0.017;
      var ridge =
        106 +
        38 * Math.abs(Math.sin(t + 0.6)) +
        16 * Math.abs(Math.sin(t * 2.2)) +
        random() * 2;
      var edge = Math.sin(t * 2 + 1.3) > 0;
      box(pen, x, ridge, 1, 115, edge ? '#4d5d94' : '#3a467d');
      box(
        pen,
        x,
        ridge,
        1,
        5 + Math.sin(x * 0.22) * 3 + random() * 2,
        edge ? '#c8cee9' : '#8fa1d4',
      );
      var y = 166 + Math.sin(t * 1.7) * 11;
      box(pen, x, y, 1, 72, '#2d376b');
      if (x % 3 === 0) paintPine(x, y + 4, 6 + random() * 11, '#2d376b', '#4d6094');
    }

    // Distant museum gallery pavilions / snowy gables with warm lit windows
    for (var px = 0; px < W; px += 9) {
      paintPine(px, 204, 16 + random() * 28, '#192b52', '#496399');
    }
    for (var gx = 16; gx < W; gx += 32) {
      if (Math.abs(gx - center) < 58) continue;
      var sz = 8 + Math.round(5 * random());
      var gh = Math.round(sz * 0.72);
      var gy = 202 + Math.round(random() * 4);
      var red = gx % 2 === 0;
      box(pen, gx - sz, gy - gh, sz * 2, gh, red ? '#8b434b' : '#583f63');
      box(pen, gx - sz, gy - gh, sz, gh, '#34294c');
      for (var ri = 0; ri < gh + 3; ri += 1) {
        var rr = Math.round(ri * 1.25);
        box(pen, gx - rr, gy - 2 * gh - 3 + ri, 2 * rr + 1, 1, '#442848');
        box(pen, gx - rr, gy - 2 * gh - 4 + ri, rr * 2 + 1, 1, '#b6c5ea');
        box(pen, gx - rr, gy - 2 * gh - 4 + ri, rr + 1, 1, '#faf0e2');
      }
      for (var wx = -sz + 2; wx < sz - 2; wx += 5) {
        if (random() < 0.18) continue;
        box(pen, gx + wx, gy - gh + 2, 3, gh - 4, '#ffb258');
        box(pen, gx + wx, gy - gh + 2, 2, 2, '#fffbb8');
        glow(pen, gx + wx + 1, gy - gh + 3, 8, '#ffa85570');
      }
      box(pen, gx - sz - 2, gy, 2 * sz + 4, 2, '#dce1fa');
    }

    // Snowy courtyard foreground leading up to the grand museum tree
    box(pen, 0, 206, W, 114, '#7d98cd');
    for (var s = 0; s < W; s += 1) {
      box(pen, random() * W, 208 + random() * 18, random() * 14, 1, s % 3 ? '#bfd2f2' : '#657cb0');
    }
    for (var fx = 0; fx < W; fx += 1) {
      var edgeDist = Math.abs(fx - center) / Math.max(1, center);
      var bankY = 220 + Math.sin(fx * 0.028) * 5 - edgeDist * 10;
      box(pen, fx, bankY, 1, 110, '#4f6aa6');
      box(pen, fx, bankY, 1, 4, '#bfd6f4');
      if (edgeDist > 0.62 && fx % 14 === 0) {
        paintPine(fx, bankY + 4, 14 + random() * Math.pow(edgeDist, 3) * 76, '#112546', '#46689c');
      }
      var frontY = 229 + Math.cos(fx * 0.024) * 3 - edgeDist * 8;
      box(pen, fx, frontY, 1, 95, '#9ab8e2');
      box(pen, fx, frontY, 1, 4, '#f2effb');
    }
    for (var d = 0; d < W / 2; d += 1) {
      box(pen, random() * W, 232 + random() * 52, 1 + random() * 7, 1, '#cde0f5');
    }

    // Soft cozy dark gradient at the floor so gift tags & footer stay crisp
    var floorFade = pen.createLinearGradient(0, 234, 0, H);
    floorFade.addColorStop(0, '#0f224d00');
    floorFade.addColorStop(0.68, '#0c1a3ddd');
    floorFade.addColorStop(1, '#070f28');
    box(pen, 0, 234, W, H - 234, floorFade);
  }

  function paintGrandChristmasTree() {
    // Warm hearth-gold halo behind the museum Christmas tree
    glow(pen, center, 152, 114, sweaterMode ? '#ff8b6077' : '#ffb86475');

    // Trunk
    box(pen, center - 8, 192, 17, 42, '#5c3645');
    box(pen, center - 8, 192, 6, 42, '#3d2230');

    // Five layered pine tiers with irregular snow tips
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
        box(pen, center + x, top, 1, hem - top + 4, '#0c2038');
        box(pen, center + x, top, 1, hem - top, '#0f414d');
        box(pen, center + x, top, 1, (hem - top) * 0.74, x < 0 ? '#146662' : '#125157');
        box(pen, center + x, top, 1, (hem - top) * 0.35, '#298879');
        if (d > 0.44) box(pen, center + x, top, 1, 1 + random() * 2, '#bbe3dc');
        if (random() < 0.34) box(pen, center + x, hem - 7, 1, 5, '#0e3145');
      }
    }

    // Golden garland swags & glowing pixel fairy lights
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
          glow(pen, center + gx, gy, 8, '#ffa629a8');
          box(pen, center + gx - 1, gy - 1, 3, 3, '#ffce58');
          box(pen, center + gx, gy - 1, 1, 2, '#fffcd4');
        }
      }
    }

    // Festive glass baubles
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

    // Shining pixel star atop the tree
    glow(pen, center, 86, 34, '#ffda59aa');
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

    // Subtle highlight puddle if Autopilot Tour spotlights one of the 6 gifts
    if (activeGiftIndex >= 0 && activeGiftIndex < 6) {
      var span = Math.min(W * 0.78, 340);
      var gxSpot = center - span / 2 + (span / 5) * activeGiftIndex;
      glow(pen, gxSpot, 245, 36, '#ffe08280');
    }
  }

  function paintHall() {
    if (!hallCanvas || !pen) return;
    seed = 251226;
    var cw = hallCanvas.clientWidth || global.innerWidth || 1280;
    var ch = hallCanvas.clientHeight || global.innerHeight || 720;
    W = Math.max(320, Math.round((cw / Math.max(1, ch)) * H));
    hallCanvas.width = W;
    hallCanvas.height = H;
    center = Math.round(W / 2);

    paintWinterSky();
    paintMountainVillage();
    paintGrandChristmasTree();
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
    ' ': [0, 0, 0, 0, 0, 0, 0],
  };

  function paintMarquee(canvasEl) {
    if (!canvasEl || !canvasEl.getContext) return;
    var text = 'MUSEO DE LOS HORRORES';
    var charW = 6;
    var scale = 2;
    var totalW = text.length * charW * scale + 4;
    var totalH = 18;
    canvasEl.width = totalW;
    canvasEl.height = totalH;
    var ctx = canvasEl.getContext('2d');
    ctx.clearRect(0, 0, totalW, totalH);

    for (var i = 0; i < text.length; i += 1) {
      var glyph = BITMAP_FONT[text[i]] || BITMAP_FONT[' '];
      var ox = 2 + i * charW * scale;
      for (var row = 0; row < glyph.length; row += 1) {
        var bits = glyph[row];
        for (var bit = 0; bit < 5; bit += 1) {
          if (bits & (1 << (4 - bit))) {
            var px = ox + bit * scale;
            var py = 2 + row * scale;
            // Deep midnight drop shadow
            ctx.fillStyle = '#0c1538';
            ctx.fillRect(px + 2, py + 2, scale, scale);
            // Warm gold-to-cream pixel shading
            ctx.fillStyle = row < 2 ? '#fff8d4' : row < 5 ? '#ffd46c' : '#e39b3b';
            ctx.fillRect(px, py, scale, scale);
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Bespoke 240x140 Pixel-Art Diorama Painter for Each of the 6 Horror Wings
  // Painted right inside the unwrapped gift dialog (zero generic AI SVGs!)
  // ---------------------------------------------------------------------------

  function paintExhibitDiorama(canvasEl, wingId, exhibit) {
    if (!canvasEl || !canvasEl.getContext) return;
    canvasEl.width = 240;
    canvasEl.height = 140;
    var ctx = canvasEl.getContext('2d');

    // Cozy museum showcase room backdrop
    var bg = ctx.createLinearGradient(0, 0, 0, 140);
    if (wingId === 'boveda-censurada') {
      bg.addColorStop(0, '#1e0b16');
      bg.addColorStop(1, '#0d0710');
    } else {
      bg.addColorStop(0, '#132446');
      bg.addColorStop(1, '#091328');
    }
    box(ctx, 0, 0, 240, 140, bg);

    // Overhead spotlight cone
    glow(ctx, 120, 26, 92, wingId === 'boveda-censurada' ? '#f04e5455' : '#ffcf7252');
    // Subtle wooden gallery plinth & floor
    box(ctx, 0, 108, 240, 32, '#14233e');
    box(ctx, 0, 108, 240, 2, '#5a78a8');
    box(ctx, 74, 96, 92, 16, '#223659');
    box(ctx, 72, 94, 96, 3, '#ffcf72');

    // Little decorative holiday pine sprigs on the corners of the showcase
    for (var s = 0; s < 5; s += 1) {
      box(ctx, 8 + s * 4, 12 + (s % 2), 6, 3, '#1e735c');
      box(ctx, 226 - s * 4, 12 + (s % 2), 6, 3, '#1e735c');
    }
    box(ctx, 14, 14, 2, 2, '#ff655c');
    box(ctx, 224, 14, 2, 2, '#ffcf5c');

    if (wingId === 'gran-commit-unico') {
      // Towering pixel obsidian monolith + tiny yellow sticky note "update"
      box(ctx, 92, 22, 56, 72, '#1f2842');
      box(ctx, 96, 20, 48, 74, '#2b3658');
      box(ctx, 120, 20, 24, 74, '#182038');
      // Glowing amber cracks
      box(ctx, 106, 30, 3, 14, '#ffd468');
      box(ctx, 109, 44, 6, 3, '#ffd468');
      box(ctx, 115, 47, 3, 18, '#ffd468');
      box(ctx, 112, 65, 3, 16, '#ff9c54');
      // Stacked overflowing code lines spilling from sides
      for (var ln = 0; ln < 6; ln += 1) {
        box(ctx, 64, 38 + ln * 8, 22, 3, ln % 2 ? '#6ee6b8' : '#ff7b72');
        box(ctx, 154, 42 + ln * 8, 22, 3, ln % 2 ? '#ffcf6c' : '#8fb2eb');
      }
      // Tiny yellow sticky note taped to front
      box(ctx, 104, 48, 34, 20, '#ffe173');
      box(ctx, 104, 66, 34, 2, '#c9932c');
      ctx.fillStyle = '#241808';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.fillText('update', 107, 60);
    } else if (wingId === 'fix-eterno') {
      // Endless stack of pixel retry tags & circular arrow
      var tags = [
        { y: 24, x: 76, w: 46, c: '#35507d', t: 'fix' },
        { y: 38, x: 96, w: 50, c: '#485a8f', t: 'fix2' },
        { y: 52, x: 80, w: 66, c: '#8f3b4a', t: 'otra vez' },
        { y: 66, x: 100, w: 64, c: '#c44b52', t: 'ahora si' },
        { y: 80, x: 88, w: 48, c: '#236e6b', t: 'typo' },
      ];
      tags.forEach(function (tg) {
        box(ctx, tg.x + 2, tg.y + 2, tg.w, 12, '#070f24');
        box(ctx, tg.x, tg.y, tg.w, 12, tg.c);
        box(ctx, tg.x, tg.y, tg.w, 1, '#fff3c9');
        ctx.fillStyle = '#fff8e2';
        ctx.font = 'bold 8px Consolas, monospace';
        ctx.fillText(tg.t, tg.x + 6, tg.y + 9);
      });
      // Circular loop rails on left/right
      box(ctx, 64, 30, 3, 56, '#ffd264');
      box(ctx, 174, 30, 3, 56, '#ffd264');
      box(ctx, 64, 28, 12, 3, '#ffd264');
      box(ctx, 165, 84, 12, 3, '#ffd264');
    } else if (wingId === 'archivo-inmortal') {
      // Three layered ghostly pixel files floating above pedestal
      var ghosts = [
        { x: 70, y: 36, body: '#28456c', rim: '#7ec0e8', lbl: '_old' },
        { x: 124, y: 34, body: '#2e5575', rim: '#99e6f0', lbl: '_v2' },
        { x: 96, y: 22, body: '#376c82', rim: '#d9fbff', lbl: 'final2' },
      ];
      ghosts.forEach(function (g) {
        box(ctx, g.x, g.y, 44, 54, g.body);
        box(ctx, g.x, g.y, 34, 2, g.rim);
        box(ctx, g.x, g.y, 2, 54, g.rim);
        box(ctx, g.x + 34, g.y, 10, 10, g.rim);
        // Ghost eyes
        box(ctx, g.x + 12, g.y + 20, 5, 6, '#091426');
        box(ctx, g.x + 26, g.y + 20, 5, 6, '#091426');
        box(ctx, g.x + 13, g.y + 21, 2, 2, '#d9fbff');
        box(ctx, g.x + 27, g.y + 21, 2, 2, '#d9fbff');
        // Ghost wavy hem
        box(ctx, g.x + 6, g.y + 52, 8, 4, '#0b1830');
        box(ctx, g.x + 24, g.y + 52, 8, 4, '#0b1830');
        ctx.fillStyle = '#ffe596';
        ctx.font = 'bold 8px Consolas, monospace';
        ctx.fillText(g.lbl, g.x + 6, g.y + 44);
      });
    } else if (wingId === 'madrugada-panico') {
      // Glowing retro digital alarm clock frozen at author's local hour + steaming coffee
      var clockLabel =
        (exhibit && exhibit.evidence && exhibit.evidence.localTime && exhibit.evidence.localTime.slice(0, 5)) ||
        '03:42';
      // Window moon on top-right
      disc(ctx, 196, 30, 10, '#ffe394');
      disc(ctx, 200, 27, 9, '#122243');
      // Alarm clock chassis
      box(ctx, 64, 42, 92, 48, '#233252');
      box(ctx, 66, 40, 88, 4, '#ffcf72');
      box(ctx, 74, 34, 20, 6, '#e04f56');
      box(ctx, 72, 50, 76, 32, '#140910');
      box(ctx, 72, 50, 76, 2, '#e04f56');
      glow(ctx, 110, 66, 34, '#ff474d55');
      ctx.fillStyle = '#ff5a5f';
      ctx.font = 'bold 22px Consolas, monospace';
      ctx.fillText(clockLabel, 78, 73);
      // Coffee mug with pixel steam
      box(ctx, 166, 68, 22, 22, '#e8dcc4');
      box(ctx, 188, 73, 5, 11, '#e8dcc4');
      box(ctx, 188, 75, 3, 7, '#0d1b36');
      box(ctx, 169, 71, 16, 4, '#5a2e1f');
      box(ctx, 173, 56, 2, 9, '#c7d9f5');
      box(ctx, 180, 52, 2, 12, '#c7d9f5');
    } else if (wingId === 'borrar-y-pegar') {
      // Pixel tombstone rising from trash bin with golden Revert <-> Re-add arrows
      box(ctx, 94, 36, 52, 58, '#4a5c7e');
      box(ctx, 98, 30, 44, 64, '#657aa1');
      box(ctx, 102, 26, 36, 6, '#8da4cc');
      box(ctx, 120, 26, 22, 68, '#435578');
      ctx.fillStyle = '#fff5d4';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText('R.I.P.', 103, 52);
      ctx.fillStyle = '#99f0da';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.fillText('REVERT', 105, 68);
      ctx.fillStyle = '#ffb3a8';
      ctx.fillText('RE-ADD', 105, 80);
      // Ping-pong pixel arrows
      box(ctx, 52, 54, 32, 4, '#ffd264');
      box(ctx, 56, 50, 4, 12, '#ffd264');
      box(ctx, 156, 68, 32, 4, '#99f0da');
      box(ctx, 180, 64, 4, 12, '#99f0da');
    } else {
      // Armored pixel vault door with spinning steel handle & hazard tape
      box(ctx, 76, 18, 88, 76, '#36222c');
      box(ctx, 80, 22, 80, 68, '#22141c');
      box(ctx, 80, 22, 80, 2, '#f0545a');
      disc(ctx, 120, 52, 20, '#4f3540');
      disc(ctx, 120, 52, 16, '#1a0f16');
      box(ctx, 118, 36, 4, 32, '#ffd068');
      box(ctx, 104, 50, 32, 4, '#ffd068');
      disc(ctx, 120, 52, 5, '#e85258');
      // Pulsing alarm beacon
      glow(ctx, 150, 30, 14, '#ff404899');
      box(ctx, 148, 28, 5, 5, '#ff595e');
      // Hazard black & yellow censorship bar
      for (var hx = 74; hx < 166; hx += 12) {
        box(ctx, hx, 76, 6, 10, '#ffd052');
        box(ctx, hx + 6, 76, 6, 10, '#160d12');
      }
      box(ctx, 90, 77, 60, 8, '#160d12');
      ctx.fillStyle = '#ff9d98';
      ctx.font = 'bold 7px Consolas, monospace';
      ctx.fillText('CENSURADO', 98, 83);
    }
  }

  function init(canvasEl, marqueeEl) {
    hallCanvas = canvasEl;
    if (hallCanvas && hallCanvas.getContext) {
      pen = hallCanvas.getContext('2d');
      paintHall();
      if (typeof global.ResizeObserver === 'function') {
        new global.ResizeObserver(paintHall).observe(hallCanvas);
      } else {
        global.addEventListener('resize', paintHall);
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
      paintHall();
    },
    setHover: function () {},
    setSweaterMode: function (enabled) {
      sweaterMode = Boolean(enabled);
      paintHall();
    },
    paintExhibitDiorama: paintExhibitDiorama,
    redraw: paintHall,
  };
})(typeof window !== 'undefined' ? window : globalThis);
