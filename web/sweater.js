/* ==========================================================================
   Coal & Commits — Ugly Christmas Git Sweater Studio
   Procedurally knits a 480x420 pixel-art Fair-Isle Ugly Christmas Git Sweater
   directly from a MuseumReport (report.exhibits, report.stats, report.owner).
   - Zero external dependencies · Classic IIFE (works over file:// and HTTP)
   - Strict zero-leak guarantee: never reads or renders raw secrets, diffs,
     commit messages, file paths, or Vault SHAs/URLs.
   ========================================================================== */
(function (global) {
  'use strict';

  var CANVAS_W = 480;
  var CANVAS_H = 420;
  var GRID_W = 160;
  var GRID_H = 140;
  var CELL = 3; // 160 * 3 = 480, 140 * 3 = 420

  var WING_PRIORITY = [
    'madrugada-panico',
    'gran-commit-unico',
    'fix-eterno',
    'archivo-inmortal',
    'borrar-y-pegar',
    'boveda-censurada',
    'mensaje-criptico',
    'fin-de-semana',
    'gran-purga',
    'avalancha-deps',
    'espejismo-docs',
    'reliquia-genesis',
  ];

  var ARCHETYPES = {
    'madrugada-panico': {
      title: '3 AM HOTFIX GOBLIN',
      badge: 'NOCTURNAL DEPLOYER',
      color: '#ff6a64',
    },
    'gran-commit-unico': {
      title: 'MONOLITH ARCHITECT',
      badge: 'ONE COMMIT TO RULE ALL',
      color: '#ffd262',
    },
    'fix-eterno': {
      title: 'ETERNAL FIXER',
      badge: 'PLS WORK CHAMPION',
      color: '#6fd8f0',
    },
    'archivo-inmortal': {
      title: 'GHOST FILE HOARDER',
      badge: 'FINAL_V2 COLLECTOR',
      color: '#8ef0cf',
    },
    'borrar-y-pegar': {
      title: 'REVERT ACROBAT',
      badge: 'UNDO / REDO LEGEND',
      color: '#e6a0ff',
    },
    'boveda-censurada': {
      title: 'VAULT KEEPER',
      badge: 'ZERO-LEAK SEALED',
      color: '#ff7b72',
    },
    'mensaje-criptico': {
      title: 'CRYPTIC WHISPERER',
      badge: 'ONE-WORD COMMIT SAGE',
      color: '#ffd262',
    },
    'fin-de-semana': {
      title: 'FRIDAY DEPLOY REBEL',
      badge: 'WEEKEND SHIPPER',
      color: '#ff8a65',
    },
    'gran-purga': {
      title: 'THE GREAT PURGER',
      badge: 'NEGATIVE LOC HERO',
      color: '#ff7b72',
    },
    'avalancha-deps': {
      title: 'LOCKFILE ALCHEMIST',
      badge: 'NPM BUMP WIZARD',
      color: '#6fd8f0',
    },
    'espejismo-docs': {
      title: 'README PERFECTIONIST',
      badge: 'BADGE POLISH ROYALTY',
      color: '#8ef0cf',
    },
    'reliquia-genesis': {
      title: 'GIT ARCHAEOLOGIST',
      badge: 'WORKSHOP TRAILBLAZER',
      color: '#ffe082',
    },
    'nice-list': {
      title: 'NICE LIST SAINT',
      badge: 'CLEAN GIT HISTORY',
      color: '#8ef0cf',
    },
  };

  var YARN_PALETTES = {
    'madrugada-panico': {
      body: '#a61f34',
      bodyDark: '#721223',
      yoke: '#1d5c3f',
      yokeDark: '#123d2a',
      rib: '#1a4f38',
      ribbon: '#241033',
      cream: '#fff2d4',
      gold: '#ffd262',
      accent: '#ff6a64',
      bgTop: '#130924',
      bgMid: '#24113b',
      bgBot: '#150b29',
    },
    'gran-commit-unico': {
      body: '#1c5d40',
      bodyDark: '#113e2a',
      yoke: '#9c1f38',
      yokeDark: '#691224',
      rib: '#8a1b32',
      ribbon: '#231032',
      cream: '#fff3d6',
      gold: '#ffd262',
      accent: '#ff8a65',
      bgTop: '#120a24',
      bgMid: '#26143b',
      bgBot: '#140b27',
    },
    'fix-eterno': {
      body: '#21366b',
      bodyDark: '#132247',
      yoke: '#ab233b',
      yokeDark: '#731426',
      rib: '#961e34',
      ribbon: '#17102e',
      cream: '#f4f8ff',
      gold: '#ffd262',
      accent: '#6fd8f0',
      bgTop: '#100a24',
      bgMid: '#1f1540',
      bgBot: '#120a26',
    },
    'archivo-inmortal': {
      body: '#5a2263',
      bodyDark: '#391342',
      yoke: '#1f6148',
      yokeDark: '#123f2e',
      rib: '#1c543f',
      ribbon: '#210e2e',
      cream: '#fff3de',
      gold: '#ffd262',
      accent: '#8ef0cf',
      bgTop: '#140924',
      bgMid: '#2a1342',
      bgBot: '#160b29',
    },
    'borrar-y-pegar': {
      body: '#7e1e4c',
      bodyDark: '#521132',
      yoke: '#215c42',
      yokeDark: '#133d2b',
      rib: '#1d4f39',
      ribbon: '#220f33',
      cream: '#fff1db',
      gold: '#ffd262',
      accent: '#e6a0ff',
      bgTop: '#150924',
      bgMid: '#2b133e',
      bgBot: '#160b29',
    },
    'boveda-censurada': {
      body: '#8c192a',
      bodyDark: '#5c0e1a',
      yoke: '#31233f',
      yokeDark: '#1e1429',
      rib: '#2a1d36',
      ribbon: '#1c0b1d',
      cream: '#fff1d6',
      gold: '#ffd262',
      accent: '#ff7b72',
      bgTop: '#14081e',
      bgMid: '#29102e',
      bgBot: '#14081c',
    },
    'mensaje-criptico': {
      body: '#4a236b',
      bodyDark: '#2f1447',
      yoke: '#a62639',
      yokeDark: '#6e1624',
      rib: '#8f1f31',
      ribbon: '#1e0e2e',
      cream: '#fff3d6',
      gold: '#ffd262',
      accent: '#ffe082',
      bgTop: '#140924',
      bgMid: '#291340',
      bgBot: '#150b29',
    },
    'fin-de-semana': {
      body: '#9c2c38',
      bodyDark: '#691a24',
      yoke: '#1d5b54',
      yokeDark: '#113b36',
      rib: '#194e48',
      ribbon: '#241033',
      cream: '#fff2d6',
      gold: '#ffd262',
      accent: '#ff8a65',
      bgTop: '#140924',
      bgMid: '#2c133b',
      bgBot: '#150b29',
    },
    'gran-purga': {
      body: '#7d1e32',
      bodyDark: '#521120',
      yoke: '#283d6e',
      yokeDark: '#19274a',
      rib: '#22355e',
      ribbon: '#210e2e',
      cream: '#fff1db',
      gold: '#ffd262',
      accent: '#ff7b72',
      bgTop: '#140924',
      bgMid: '#29123b',
      bgBot: '#150b29',
    },
    'avalancha-deps': {
      body: '#1e4a6b',
      bodyDark: '#122f47',
      yoke: '#9c2338',
      yokeDark: '#691423',
      rib: '#871d30',
      ribbon: '#181030',
      cream: '#f4f8ff',
      gold: '#ffd262',
      accent: '#6fd8f0',
      bgTop: '#100a24',
      bgMid: '#1f1842',
      bgBot: '#120a26',
    },
    'espejismo-docs': {
      body: '#1e6352',
      bodyDark: '#124035',
      yoke: '#8f2447',
      yokeDark: '#5e152e',
      rib: '#7a1d3c',
      ribbon: '#1f0e30',
      cream: '#fff6e0',
      gold: '#ffd262',
      accent: '#8ef0cf',
      bgTop: '#120a24',
      bgMid: '#231640',
      bgBot: '#140b29',
    },
    'reliquia-genesis': {
      body: '#1f5c43',
      bodyDark: '#123d2b',
      yoke: '#a82a3b',
      yokeDark: '#701925',
      rib: '#912232',
      ribbon: '#231032',
      cream: '#fff7e2',
      gold: '#ffd262',
      accent: '#ffe082',
      bgTop: '#120a24',
      bgMid: '#26153d',
      bgBot: '#150b29',
    },
    'nice-list': {
      body: '#1e6645',
      bodyDark: '#12422c',
      yoke: '#b0243d',
      yokeDark: '#781527',
      rib: '#9c1f36',
      ribbon: '#231032',
      cream: '#fff7e2',
      gold: '#ffd262',
      accent: '#8ef0cf',
      bgTop: '#120a24',
      bgMid: '#26143d',
      bgBot: '#150b29',
    },
  };

  // ---------------------------------------------------------------------------
  // Crisp Proportional 4x5 Pixel-Bitmap Font (zero anti-aliasing!)
  // ---------------------------------------------------------------------------
  var FONT = {
    A: ['.##.', '#..#', '####', '#..#', '#..#'],
    B: ['###.', '#..#', '###.', '#..#', '###.'],
    C: ['.###', '#...', '#...', '#...', '.###'],
    D: ['###.', '#..#', '#..#', '#..#', '###.'],
    E: ['####', '#...', '###.', '#...', '####'],
    F: ['####', '#...', '###.', '#...', '#...'],
    G: ['.###', '#...', '#.##', '#..#', '.###'],
    H: ['#..#', '#..#', '####', '#..#', '#..#'],
    I: ['###', '.#.', '.#.', '.#.', '###'],
    J: ['..##', '...#', '...#', '#..#', '.##.'],
    K: ['#..#', '#.#.', '##..', '#.#.', '#..#'],
    L: ['#...', '#...', '#...', '#...', '####'],
    M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
    N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
    O: ['.##.', '#..#', '#..#', '#..#', '.##.'],
    P: ['###.', '#..#', '###.', '#...', '#...'],
    Q: ['.##.', '#..#', '#..#', '#.##', '.###'],
    R: ['###.', '#..#', '###.', '#.#.', '#..#'],
    S: ['.###', '#...', '.##.', '...#', '###.'],
    T: ['####', '.##.', '.##.', '.##.', '.##.'],
    U: ['#..#', '#..#', '#..#', '#..#', '.##.'],
    V: ['#..#', '#..#', '#..#', '.##.', '.##.'],
    W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
    X: ['#..#', '.##.', '.##.', '.##.', '#..#'],
    Y: ['#..#', '#..#', '.##.', '.##.', '.##.'],
    Z: ['####', '..#.', '.#..', '#...', '####'],
    '0': ['.##.', '#.##', '##.#', '#..#', '.##.'],
    '1': ['.#.', '##.', '.#.', '.#.', '###'],
    '2': ['###.', '...#', '.##.', '#...', '####'],
    '3': ['###.', '...#', '.##.', '...#', '###.'],
    '4': ['#..#', '#..#', '####', '...#', '...#'],
    '5': ['####', '#...', '###.', '...#', '###.'],
    '6': ['.###', '#...', '###.', '#..#', '.##.'],
    '7': ['####', '...#', '..#.', '.#..', '.#..'],
    '8': ['.##.', '#..#', '.##.', '#..#', '.##.'],
    '9': ['.##.', '#..#', '.###', '...#', '###.'],
    '@': ['.###.', '#...#', '#.###', '#....', '.###.'],
    '&': ['.##.', '#.#.', '.##.', '#.#.', '.###'],
    '#': ['.#.#.', '#####', '.#.#.', '#####', '.#.#.'],
    '-': ['...', '...', '###', '...', '...'],
    '_': ['....', '....', '....', '....', '####'],
    '.': ['.', '.', '.', '.', '#'],
    '·': ['.', '.', '#', '.', '.'],
    ':': ['.', '#', '.', '#', '.'],
    '/': ['...#', '..#.', '.#..', '#...', '...'],
    '!': ['#', '#', '#', '.', '#'],
    '?': ['###.', '...#', '.##.', '....', '.#..'],
    '+': ['...', '.#.', '###', '.#.', '...'],
    '*': ['...', '#.#', '.#.', '#.#', '...'],
    "'": ['#', '#', '.', '.', '.'],
    '(': ['.#', '#.', '#.', '#.', '.#'],
    ')': ['#.', '.#', '.#', '.#', '#.'],
    ' ': ['..', '..', '..', '..', '..'],
  };

  // Compact 3x5 LED digits for the red 03:42 alarm clock icon
  var LED_DIGITS = {
    '0': ['###', '#.#', '#.#', '#.#', '###'],
    '1': ['.#.', '##.', '.#.', '.#.', '###'],
    '2': ['###', '..#', '###', '#..', '###'],
    '3': ['###', '..#', '###', '..#', '###'],
    '4': ['#.#', '#.#', '###', '..#', '..#'],
    '5': ['###', '#..', '###', '..#', '###'],
    '6': ['###', '#..', '###', '#.#', '###'],
    '7': ['###', '..#', '..#', '.#.', '.#.'],
    '8': ['###', '#.#', '###', '#.#', '###'],
    '9': ['###', '#.#', '###', '..#', '###'],
    ':': ['.', '#', '.', '#', '.'],
  };

  // ---------------------------------------------------------------------------
  // Fair-Isle Pixel Sprites
  // ---------------------------------------------------------------------------
  var SPRITE_REINDEER = [
    '......G.G.',
    '.......G..',
    '......WWWR',
    '.....WW...',
    'W.WWWWWW..',
    '.WWWWWWW..',
    '.WW...WW..',
    'W.....W.W.',
    '........W.',
  ];

  var SPRITE_TREE = [
    '....G....',
    '...TTT...',
    '..TTRTT..',
    '...TTT...',
    '..TTTTT..',
    '.TTGTTWT.',
    '.TTTTTTT.',
    'TTTTTTTTT',
    '....B....',
  ];

  var SPRITE_SNOWFLAKE = [
    '...W...',
    '.W.W.W.',
    '..WWW..',
    'WWWWWWW',
    '..WWW..',
    '.W.W.W.',
    '...W...',
  ];

  var WING_SPRITES = {
    'gran-commit-unico': [
      '....GGG....',
      '...GYYYG...',
      '..GYYYYYG..',
      '..GYDDDYG..',
      '..GYG.GYG..',
      '..GYDDDYG..',
      '..GYYYYYG..',
      '..GYDDDYG..',
      '.GYYYYYYYG.',
      '.GDDDDDDDG.',
      'GGGGGGGGGGG',
    ],
    'fix-eterno': [
      '...CCCCC...',
      '.CC.....C..',
      'C......CCC.',
      'C....G..C..',
      'C...GGG....',
      '.....G.....',
      '....GGG...C',
      '..C..G....C',
      '.CCC......C',
      '..C.....CC.',
      '...CCCCC...',
    ],
    'archivo-inmortal': [
      '..MMMMM....',
      '.MMMMMMM...',
      '.MMMMMMWW..',
      '.MMKMMKMM..',
      '.MMKMMKMM..',
      '.MMMMMMMM..',
      '.MMWWWWMM..',
      '.MMMMMMMM..',
      '.MMMMMMMM..',
      '.MM.MM.MM..',
      '.M..MM..M..',
    ],
    'borrar-y-pegar': [
      '...L.......',
      '..LL.......',
      '.LLLLLLLL..',
      '..LL....LL.',
      '...L....LL.',
      '...........',
      '.GG....G...',
      '.GG....GG..',
      '..GGGGGGGG.',
      '.......GG..',
      '.......G...',
    ],
    'boveda-censurada': [
      '...GGGGG...',
      '..GG...GG..',
      '..GG...GG..',
      '..GG...GG..',
      '.RRRRRRRRR.',
      '.RGGGGGGGR.',
      '.RRRRKRRRR.',
      '.RRRKKKRRR.',
      '.RRRRKRRRR.',
      '.RRRRRRRRR.',
      '.DDDDDDDDD.',
    ],
    'mensaje-criptico': [
      '.GGGGGGGGG.',
      'GWWWWWWWWWG',
      'GW..GGG..WG',
      'GW.G...G.WG',
      'GW....GG.WG',
      'GW...GG..WG',
      'GW.......WG',
      'GW...GG..WG',
      '.GGGG.GGGG.',
      '.....GG....',
      '....G......',
    ],
    'fin-de-semana': [
      '..G.....G..',
      '.RRRRRRRRR.',
      '.RRRRRRRRR.',
      '.WWWWWWWWW.',
      '.W.RR.RR.W.',
      '.WWWWWWWWW.',
      '.W.GG.GG.W.',
      '.WWWWWWWWW.',
      '.W.RR.GG.W.',
      '.WWWWWWWWW.',
      '.DDDDDDDDD.',
    ],
    'gran-purga': [
      '..RRRRRRR..',
      '.RRRRRRRRR.',
      '.WWWWWWWWW.',
      '..R..R..R..',
      '.GGGGGGGGG.',
      '.GDDDDDDDG.',
      '.GDDRRRDDG.',
      '.GDDDDDDDG.',
      '.GDDRRRDDG.',
      '.GDDDDDDDG.',
      '.GGGGGGGGG.',
    ],
    'avalancha-deps': [
      '..GGGGGGG..',
      '.GYYYYYYYG.',
      '.GYDDDDDYG.',
      '.GYW.W.WYG.',
      '.GYDDDDDYG.',
      '.GYYYYYYYG.',
      '..GGGGGGG..',
      '.CCCC.RRRR.',
      '.CWWC.RWWR.',
      '.CCCC.RRRR.',
      'DDDDDDDDDDD',
    ],
    'espejismo-docs': [
      '.WWWWWWW...',
      '.WGGGGGW...',
      '.WWWWWWWG..',
      '.WCCCCWWGG.',
      '.WWWWWWWG..',
      '.WDDDDWW...',
      '.WWWWWWW...',
      '.WDDDDWW...',
      '.WWWWWWW...',
      '.WGGGGGW...',
      '.DDDDDDD...',
    ],
    'reliquia-genesis': [
      '....GGG....',
      '..GGWWWG...',
      '.GWWGWWWG..',
      '.GWGYYGWG..',
      '.GWYYYYWG..',
      '.GWGYYGWG..',
      '.GWWGWWWG..',
      '..GGWWWG...',
      '..GGGGGGG..',
      '.GDDDDDDDG.',
      '.GGGGGGGGG.',
    ],
    'nice-list': [
      '.....G.....',
      '....GGG....',
      '...GYYYG...',
      'GGGYYYYYGGG',
      '.GYYYYYYYG.',
      '..GYYYYYG..',
      '..GYYMYYG..',
      '.GYYMMMYYG.',
      '.GYM...MYG.',
      'G.........G',
      '...........',
    ],
  };

  // ---------------------------------------------------------------------------
  // Safe Data Extraction & Zero-Leak Helpers
  // ---------------------------------------------------------------------------
  function sanitizeOwner(raw) {
    if (typeof raw !== 'string') return 'git-elf';
    var cleaned = raw
      .trim()
      .replace(/^@+/, '')
      .replace(/[^A-Za-z0-9._-]/g, '')
      .slice(0, 20);
    return cleaned || 'git-elf';
  }

  function sanitizeFilenameOwner(raw) {
    var cleaned = sanitizeOwner(raw)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    return cleaned || 'git-elf';
  }

  function compactNum(n) {
    var v = Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : 0;
    if (v >= 10000) return Math.floor(v / 1000) + 'K';
    if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(v);
  }

  function countWings(report) {
    var counts = {};
    var i;
    for (i = 0; i < WING_PRIORITY.length; i += 1) {
      counts[WING_PRIORITY[i]] = 0;
    }

    var exhibits = report && Array.isArray(report.exhibits) ? report.exhibits : null;
    if (exhibits && exhibits.length > 0) {
      for (i = 0; i < exhibits.length; i += 1) {
        var ex = exhibits[i];
        var wingId = ex && typeof ex.wing === 'string' ? ex.wing : '';
        if (Object.prototype.hasOwnProperty.call(counts, wingId)) {
          counts[wingId] += 1;
        }
      }
    } else if (report && report.stats && report.stats.byWing && typeof report.stats.byWing === 'object') {
      for (i = 0; i < WING_PRIORITY.length; i += 1) {
        var w = WING_PRIORITY[i];
        var c = Number(report.stats.byWing[w]);
        if (Number.isFinite(c) && c > 0) {
          counts[w] = Math.floor(c);
        }
      }
    }
    return counts;
  }

  function extractSafeStats(report) {
    var counts = countWings(report);
    var totalFromWings = 0;
    var detectedWings = [];
    var i;
    for (i = 0; i < WING_PRIORITY.length; i += 1) {
      var w = WING_PRIORITY[i];
      if (counts[w] > 0) {
        totalFromWings += counts[w];
        detectedWings.push(w);
      }
    }
    // Sort detected wings by count descending, then canonical priority
    detectedWings.sort(function (a, b) {
      if (counts[b] !== counts[a]) return counts[b] - counts[a];
      return WING_PRIORITY.indexOf(a) - WING_PRIORITY.indexOf(b);
    });

    var statsObj = (report && report.stats && typeof report.stats === 'object') ? report.stats : {};
    var exhibitsArr = report && Array.isArray(report.exhibits) ? report.exhibits : [];
    var reposArr = report && Array.isArray(report.repos) ? report.repos : [];
    var roundsArr = report && Array.isArray(report.rounds) ? report.rounds : [];

    var commits = Number(statsObj.totalCommitsAudited);
    if (!Number.isFinite(commits) || commits < 0) {
      commits = 0;
      for (i = 0; i < reposArr.length; i += 1) {
        var ci = Number(reposArr[i] && reposArr[i].commitsInspected);
        if (Number.isFinite(ci) && ci > 0) commits += Math.floor(ci);
      }
    } else {
      commits = Math.floor(commits);
    }

    var totalExhibits = Number(statsObj.totalExhibits);
    if (!Number.isFinite(totalExhibits) || totalExhibits < 0) {
      totalExhibits = exhibitsArr.length > 0 ? exhibitsArr.length : totalFromWings;
    } else {
      totalExhibits = Math.floor(totalExhibits);
    }
    if (totalExhibits === 0 && totalFromWings > 0) {
      totalExhibits = totalFromWings;
    }

    var rounds = Number(statsObj.totalRounds);
    if (!Number.isFinite(rounds) || rounds < 0) {
      rounds = roundsArr.length > 0 ? roundsArr.length : (commits > 0 || totalExhibits > 0 ? 1 : 0);
    } else {
      rounds = Math.floor(rounds);
    }

    var vaultSealed = Number(statsObj.redactedSecretsCount);
    if (!Number.isFinite(vaultSealed) || vaultSealed < 0) {
      vaultSealed = counts['boveda-censurada'] || 0;
    } else {
      vaultSealed = Math.floor(vaultSealed);
    }

    // Safe HH:MM clock ONLY from madrugada-panico exhibits (never Vault!)
    var panicClock = '03:42';
    for (i = 0; i < exhibitsArr.length; i += 1) {
      var ex = exhibitsArr[i];
      if (ex && ex.wing === 'madrugada-panico' && ex.evidence && typeof ex.evidence.localTime === 'string') {
        if (/^[0-2]\d:[0-5]\d$/.test(ex.evidence.localTime)) {
          panicClock = ex.evidence.localTime;
          break;
        }
      }
    }

    return {
      owner: sanitizeOwner(report && report.owner),
      counts: counts,
      detectedWings: detectedWings,
      commits: commits,
      exhibits: totalExhibits,
      rounds: rounds,
      vaultSealed: vaultSealed,
      panicClock: panicClock,
    };
  }

  function hashSeed(text) {
    var h = 2166136261;
    var s = String(text || 'coal-commits');
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) : (h * 16777619) | 0;
    }
    return (h >>> 0) || 251226;
  }

  // ---------------------------------------------------------------------------
  // 1. getArchetype(report)
  // ---------------------------------------------------------------------------
  function getArchetype(report) {
    var counts = countWings(report);
    var bestWing = null;
    var bestCount = 0;

    for (var i = 0; i < WING_PRIORITY.length; i += 1) {
      var wingId = WING_PRIORITY[i];
      var count = counts[wingId] || 0;
      if (count > bestCount) {
        bestCount = count;
        bestWing = wingId;
      }
    }

    var base = bestWing ? ARCHETYPES[bestWing] : ARCHETYPES['nice-list'];
    return {
      wing: bestWing,
      title: base.title,
      badge: base.badge,
      color: base.color,
    };
  }

  // ---------------------------------------------------------------------------
  // Color & Authentic Knit-Stitch Shader Helpers
  // ---------------------------------------------------------------------------
  function parseHex(hex) {
    var clean = String(hex || '#ffffff').replace('#', '');
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var n = parseInt(clean, 16);
    if (!Number.isFinite(n)) return [255, 255, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  }

  function shadeHex(hex, delta) {
    var rgb = parseHex(hex);
    return (
      'rgb(' +
      clampByte(rgb[0] + delta) +
      ',' +
      clampByte(rgb[1] + delta) +
      ',' +
      clampByte(rgb[2] + delta) +
      ')'
    );
  }

  // Cylindrical lighting across torso / sleeves so the sweater feels plush & 3D
  function clothShadeDelta(gx, gy, region) {
    var delta = 0;
    if (region === 'torso' || region === 'hem') {
      var dist = Math.abs(gx - 79.5) / 48; // 0 center .. 1 edge
      delta = Math.round(12 - dist * dist * 34);
      if (gy >= 48 && gy <= 56 && (gx <= 35 || gx >= 124)) {
        delta -= 14; // subtle underarm fold shadow
      }
    } else if (region === 'sleeve-l') {
      delta = gx < 18 ? -10 : 4;
    } else if (region === 'sleeve-r') {
      delta = gx > 141 ? -10 : 4;
    } else if (region === 'collar-inner') {
      delta = -32;
    }
    return delta;
  }

  // Renders one 3x3 real-pixel authentic V-shaped diagonal knit stitch!
  function drawKnitStitch(ctx, gx, gy, hexColor, shadeDelta, isRib) {
    var px = gx * CELL;
    var py = gy * CELL;
    var d = shadeDelta || 0;

    if (isRib) {
      // Chunky vertical ribbing: alternating raised knit columns and recessed grooves
      var raised = gx % 2 === 0;
      var ribBase = shadeHex(hexColor, d + (raised ? 14 : -22));
      var ribHi = shadeHex(hexColor, d + (raised ? 26 : -14));
      var ribLo = shadeHex(hexColor, d + (raised ? -4 : -34));
      ctx.fillStyle = ribBase;
      ctx.fillRect(px, py, 3, 3);
      ctx.fillStyle = ribHi;
      ctx.fillRect(px + (raised ? 0 : 1), py, 1, 2);
      ctx.fillStyle = ribLo;
      ctx.fillRect(px + 2, py, 1, 3);
      ctx.fillRect(px, py + 2, 3, 1);
      return;
    }

    // Authentic stockinette V-stitch in 3x3 real pixels:
    //  [hi]  [groove] [mid]
    //  [mid] [base]   [lo]
    //  [groove] [mid] [groove]
    var hi = shadeHex(hexColor, d + 18);
    var mid = shadeHex(hexColor, d + 4);
    var base = shadeHex(hexColor, d - 6);
    var lo = shadeHex(hexColor, d - 16);
    var groove = shadeHex(hexColor, d - 30);

    ctx.fillStyle = base;
    ctx.fillRect(px, py, 3, 3);

    // Top-left & top-right diagonal V arms
    ctx.fillStyle = hi;
    ctx.fillRect(px, py, 1, 1);
    ctx.fillStyle = mid;
    ctx.fillRect(px, py + 1, 1, 1);
    ctx.fillRect(px + 2, py, 1, 1);
    ctx.fillRect(px + 1, py + 2, 1, 1);

    // Right arm subtle shadow
    ctx.fillStyle = lo;
    ctx.fillRect(px + 2, py + 1, 1, 1);

    // Inter-stitch tuck grooves (creates diagonal knitted texture!)
    ctx.fillStyle = groove;
    ctx.fillRect(px + 1, py, 1, 1);
    ctx.fillRect(px, py + 2, 1, 1);
    ctx.fillRect(px + 2, py + 2, 1, 1);
  }

  // ---------------------------------------------------------------------------
  // Sweater Silhouette Geometry (160 x 140 virtual knit grid)
  // ---------------------------------------------------------------------------
  function classifyCell(gx, gy) {
    if (gx < 4 || gx > 155 || gy < 12 || gy > 122) return null;

    var dx = gx - 79.5;
    var adx = Math.abs(dx);

    // Crew-neck opening & collar
    if (gy >= 13 && gy <= 23) {
      var innerEll = (dx * dx) / (15.5 * 15.5) + ((gy - 13.5) * (gy - 13.5)) / (6.8 * 6.8);
      if (gy >= 14 && innerEll <= 1) {
        // Show dark inside back-collar wall at top of neck opening
        if (gy <= 17 && innerEll > 0.35) return 'collar-inner';
        return null;
      }
      var outerEll = (dx * dx) / (21.5 * 21.5) + ((gy - 13.5) * (gy - 13.5)) / (10.2 * 10.2);
      if (gy >= 14 && outerEll <= 1) {
        return 'collar';
      }
    }

    // Shoulders curving smoothly from collar to sleeve tops (y = 18..27)
    if (gy >= 18 && gy <= 27) {
      var st = (gy - 18) / 9; // 0 .. 1
      var halfSpan = 22 + st * 34; // 22 -> 56 (x = 24..135)
      if (adx <= halfSpan) {
        if (adx <= 47.5) return 'torso';
        return dx < 0 ? 'sleeve-l' : 'sleeve-r';
      }
    }

    // Main Torso (y = 28..112, x = 32..127 -> width 96!)
    if (gy >= 28 && gy <= 112 && gx >= 32 && gx <= 127) {
      return 'torso';
    }

    // Ribbed Hem (y = 113..120, x = 33..126)
    if (gy >= 113 && gy <= 120 && gx >= 33 && gx <= 126) {
      return 'hem';
    }

    // Left & Right Sleeves (y = 28..88) + Ribbed Cuffs (y = 89..95)
    if (gy >= 28 && gy <= 95) {
      var isLeft = gx < 80;
      var sx = isLeft ? gx : 159 - gx; // mirror into left-sleeve coordinates

      if (gy <= 88) {
        var tOut = (gy - 28) / 60;
        var outerX = Math.round(24 - tOut * 17); // 24 -> 7
        var innerX;
        if (gy <= 49) {
          innerX = 31; // joins cleanly into torso x=32
        } else {
          var tIn = (gy - 49) / 39;
          innerX = Math.round(31 - tIn * 8); // 31 -> 23
        }
        if (sx >= outerX && sx <= innerX) {
          return isLeft ? 'sleeve-l' : 'sleeve-r';
        }
      } else {
        // Ribbed Cuffs (y = 89..95), slightly cinched
        if (sx >= 8 && sx <= 22) {
          return isLeft ? 'cuff-l' : 'cuff-r';
        }
      }
    }

    return null;
  }

  // ---------------------------------------------------------------------------
  // Pixel Font Measurement & Drawing (integer-scaled, razor sharp!)
  // ---------------------------------------------------------------------------
  function measurePixelText(text, scale) {
    var s = String(text || '').toUpperCase();
    var sc = scale || 2;
    var w = 0;
    for (var i = 0; i < s.length; i += 1) {
      var glyph = FONT[s[i]] || FONT[' '];
      w += glyph[0].length * sc;
      if (i < s.length - 1) w += sc;
    }
    return w;
  }

  function drawPixelText(ctx, text, rx, ry, scale, color, shadowColor) {
    var s = String(text || '').toUpperCase();
    var sc = scale || 2;
    var curX = Math.round(rx);
    var baseY = Math.round(ry);

    for (var i = 0; i < s.length; i += 1) {
      var glyph = FONT[s[i]] || FONT[' '];
      var gw = glyph[0].length;
      for (var row = 0; row < glyph.length; row += 1) {
        var line = glyph[row];
        for (var col = 0; col < gw; col += 1) {
          if (line[col] === '#') {
            if (shadowColor) {
              ctx.fillStyle = shadowColor;
              ctx.fillRect(curX + col * sc + sc, baseY + row * sc + sc, sc, sc);
            }
            ctx.fillStyle = color;
            ctx.fillRect(curX + col * sc, baseY + row * sc, sc, sc);
          }
        }
      }
      curX += (gw + 1) * sc;
    }
  }

  function drawCenteredPixelText(ctx, text, centerRealX, realY, maxRealW, preferredScale, color, shadowColor) {
    var sc = preferredScale || 2;
    while (sc > 1 && measurePixelText(text, sc) > maxRealW) {
      sc -= 1;
    }
    var w = measurePixelText(text, sc);
    drawPixelText(ctx, text, Math.round(centerRealX - w / 2), realY, sc, color, shadowColor);
  }

  // ---------------------------------------------------------------------------
  // Knit-Grid Plotting Helpers
  // ---------------------------------------------------------------------------
  function buildSweaterGrid(palette) {
    var regionGrid = new Array(GRID_H);
    var colorGrid = new Array(GRID_H);
    var y, x;
    for (y = 0; y < GRID_H; y += 1) {
      regionGrid[y] = new Array(GRID_W);
      colorGrid[y] = new Array(GRID_W);
      for (x = 0; x < GRID_W; x += 1) {
        var r = classifyCell(x, y);
        regionGrid[y][x] = r;
        if (!r) {
          colorGrid[y][x] = null;
        } else if (r === 'collar' || r === 'hem' || r === 'cuff-l' || r === 'cuff-r') {
          colorGrid[y][x] = palette.rib;
        } else if (r === 'collar-inner') {
          colorGrid[y][x] = palette.bodyDark;
        } else {
          colorGrid[y][x] = palette.body;
        }
      }
    }
    return { region: regionGrid, color: colorGrid };
  }

  function setYarn(grid, gx, gy, hex, allowedRegions) {
    if (gx < 0 || gx >= GRID_W || gy < 0 || gy >= GRID_H) return;
    var r = grid.region[gy][gx];
    if (!r) return;
    if (allowedRegions && allowedRegions.indexOf(r) === -1) return;
    grid.color[gy][gx] = hex;
  }

  function knitSprite(grid, startX, startY, rows, colorMap, flipX, allowedRegions) {
    for (var ry = 0; ry < rows.length; ry += 1) {
      var line = rows[ry];
      var w = line.length;
      for (var rx = 0; rx < w; rx += 1) {
        var ch = line[flipX ? w - 1 - rx : rx];
        if (ch !== '.' && colorMap[ch]) {
          setYarn(grid, startX + rx, startY + ry, colorMap[ch], allowedRegions);
        }
      }
    }
  }

  function knitPanicClock(grid, startX, startY, hhmm, palette) {
    var cols = 19;
    var rows = 11;
    var bezel = '#2d1c38';
    var screen = '#16091b';
    var bell = palette.gold;
    var led = '#ff4d57';
    var ledHi = '#ff8a80';

    // Twin bells on top + little feet on bottom
    setYarn(grid, startX + 2, startY, bell, ['torso']);
    setYarn(grid, startX + 3, startY, bell, ['torso']);
    setYarn(grid, startX + cols - 4, startY, bell, ['torso']);
    setYarn(grid, startX + cols - 3, startY, bell, ['torso']);
    setYarn(grid, startX + 2, startY + rows - 1, bezel, ['torso']);
    setYarn(grid, startX + 3, startY + rows - 1, bezel, ['torso']);
    setYarn(grid, startX + cols - 4, startY + rows - 1, bezel, ['torso']);
    setYarn(grid, startX + cols - 3, startY + rows - 1, bezel, ['torso']);

    var x, y;
    for (y = 1; y <= 9; y += 1) {
      for (x = 0; x < cols; x += 1) {
        var isBorder = y === 1 || y === 9 || x === 0 || x === cols - 1;
        setYarn(grid, startX + x, startY + y, isBorder ? bezel : screen, ['torso']);
      }
    }

    // Crisp red 3x5 LED digits (e.g. 03:42)
    var clockStr = /^[0-2]\d:[0-5]\d$/.test(hhmm) ? hhmm : '03:42';
    var cx = startX + 1;
    for (var i = 0; i < clockStr.length; i += 1) {
      var glyph = LED_DIGITS[clockStr[i]] || LED_DIGITS['0'];
      var gw = glyph[0].length;
      for (var gr = 0; gr < glyph.length; gr += 1) {
        for (var gc = 0; gc < gw; gc += 1) {
          if (glyph[gr][gc] === '#') {
            setYarn(grid, cx + gc, startY + 3 + gr, gr === 0 ? ledHi : led, ['torso']);
          }
        }
      }
      cx += gw + 1;
    }
  }

  // ---------------------------------------------------------------------------
  // Fair-Isle Weaving Pass (Yoke, Ribbons, Wing Motifs, Git Garland, Sleeves)
  // ---------------------------------------------------------------------------
  function weaveFairIsle(grid, palette, stats) {
    var x, y;
    var torsoOnly = ['torso'];
    var clothAll = ['torso', 'sleeve-l', 'sleeve-r'];

    // 1. Ribbed Collar, Cuffs & Hem contrast stripes
    for (x = 0; x < GRID_W; x += 1) {
      // Gold accent row near bottom of hem & cuffs
      setYarn(grid, x, 114, palette.gold, ['hem']);
      setYarn(grid, x, 115, palette.cream, ['hem']);
      setYarn(grid, x, 90, palette.gold, ['cuff-l', 'cuff-r']);
      setYarn(grid, x, 91, palette.cream, ['cuff-l', 'cuff-r']);
    }

    // 2. Top Fair-Isle Yoke Band (y = 22..37) across upper chest & upper sleeves
    for (y = 22; y <= 37; y += 1) {
      for (x = 16; x <= 143; x += 1) {
        setYarn(grid, x, y, palette.yoke, clothAll);
      }
    }

    // Nordic dot & chevron trims above and below yoke
    for (x = 16; x <= 143; x += 1) {
      if (x % 2 === 0) setYarn(grid, x, 22, palette.gold, clothAll);
      else setYarn(grid, x, 22, palette.cream, clothAll);
      setYarn(grid, x, 23, palette.yokeDark, clothAll);

      // Sawtooth chevron border under yoke (y = 37..39)
      var mod = x % 4;
      setYarn(grid, x, 37, mod === 0 ? palette.cream : palette.yokeDark, clothAll);
      setYarn(grid, x, 38, mod === 1 || mod === 3 ? palette.gold : palette.bodyDark, clothAll);
      setYarn(grid, x, 39, mod === 2 ? palette.cream : palette.body, clothAll);
    }

    // Knit pixel reindeer, pine trees & snowflakes into the Top Chest Yoke (y = 25..35)
    var yokeMap = {
      W: palette.cream,
      G: palette.gold,
      R: '#ff5258',
      T: palette.yoke === '#1d5c3f' || palette.yoke === '#1f6148' || palette.yoke === '#215c42'
        ? '#8ef0cf'
        : '#32b876',
      B: '#d99a5b',
    };

    // Center pine tree flanked by symmetric leaping reindeer + outer pine trees & snowflakes!
    knitSprite(grid, 75, 26, SPRITE_TREE, yokeMap, false, clothAll);
    knitSprite(grid, 61, 26, SPRITE_REINDEER, yokeMap, false, clothAll); // facing right toward center
    knitSprite(grid, 88, 26, SPRITE_REINDEER, yokeMap, true, clothAll);  // facing left toward center
    knitSprite(grid, 48, 26, SPRITE_TREE, yokeMap, false, clothAll);
    knitSprite(grid, 102, 26, SPRITE_TREE, yokeMap, false, clothAll);
    knitSprite(grid, 37, 27, SPRITE_SNOWFLAKE, yokeMap, false, clothAll);
    knitSprite(grid, 115, 27, SPRITE_SNOWFLAKE, yokeMap, false, clothAll);
    // Tiny sleeve-shoulder snowflakes
    knitSprite(grid, 24, 29, SPRITE_SNOWFLAKE, yokeMap, false, clothAll);
    knitSprite(grid, 128, 29, SPRITE_SNOWFLAKE, yokeMap, false, clothAll);

    // 3. Center Embroidered Archetype Ribbon (y = 41..58)
    for (x = 32; x <= 127; x += 1) {
      setYarn(grid, x, 41, x % 2 === 0 ? palette.gold : palette.cream, torsoOnly);
      setYarn(grid, x, 58, x % 2 === 0 ? palette.gold : palette.cream, torsoOnly);
      for (y = 42; y <= 57; y += 1) {
        setYarn(grid, x, y, palette.ribbon, torsoOnly);
      }
      // Subtle stitched horizontal divider inside ribbon
      if (x >= 38 && x <= 121 && x % 3 !== 0) {
        setYarn(grid, x, 50, palette.yokeDark, torsoOnly);
      }
    }

    // Diamond Fair-Isle divider (y = 59..61)
    for (x = 32; x <= 127; x += 1) {
      var dm = x % 6;
      setYarn(grid, x, 59, palette.bodyDark, torsoOnly);
      setYarn(grid, x, 60, dm === 0 ? palette.gold : dm === 3 ? palette.cream : palette.bodyDark, torsoOnly);
      setYarn(grid, x, 61, dm === 1 || dm === 5 ? palette.cream : palette.body, torsoOnly);
    }

    // 4. Wing Motif Band (y = 62..80) — Real Detected Wings from report.exhibits!
    for (y = 62; y <= 80; y += 1) {
      for (x = 32; x <= 127; x += 1) {
        setYarn(grid, x, y, palette.bodyDark, torsoOnly);
      }
    }
    for (x = 32; x <= 127; x += 1) {
      setYarn(grid, x, 62, x % 4 === 0 ? palette.gold : palette.body, torsoOnly);
      setYarn(grid, x, 80, x % 4 === 2 ? palette.gold : palette.body, torsoOnly);
    }

    // Build list of motif items to weave across the 94-cell chest
    var wings = stats.detectedWings.slice();
    var motifList = [];
    if (wings.length === 0) {
      motifList = ['nice-list', 'nice-list', 'nice-list', 'nice-list', 'nice-list'];
    } else if (wings.length === 1) {
      motifList = [wings[0], 'snowflake', wings[0], 'snowflake', wings[0]];
    } else if (wings.length === 2) {
      motifList = [wings[0], wings[1], wings[0], wings[1]];
    } else if (wings.length === 3) {
      motifList = [wings[0], wings[1], wings[2], wings[0]];
    } else {
      motifList = wings.slice(0, 6);
    }

    var motifPalette = {
      G: '#ffd262',
      Y: '#fff2b8',
      D: '#4a2638',
      C: '#6fd8f0',
      M: '#8ef0cf',
      W: '#ffffff',
      K: '#14081c',
      L: '#e6a0ff',
      R: '#ff5258',
    };

    // Measure total width of motifs to center them evenly
    var totalW = 0;
    var widths = [];
    var m;
    for (m = 0; m < motifList.length; m += 1) {
      var mw = motifList[m] === 'madrugada-panico' ? 19 : motifList[m] === 'snowflake' ? 7 : 11;
      widths.push(mw);
      totalW += mw;
    }

    var availableW = 90; // x = 35..124
    var gap = motifList.length > 1
      ? Math.max(2, Math.floor((availableW - totalW) / (motifList.length - 1)))
      : 0;
    // Cap gap so small sets stay balanced
    if (gap > 8) gap = 8;
    var spanW = totalW + gap * Math.max(0, motifList.length - 1);
    var curX = Math.round(80 - spanW / 2);

    for (m = 0; m < motifList.length; m += 1) {
      var id = motifList[m];
      var wItem = widths[m];
      if (id === 'madrugada-panico') {
        knitPanicClock(grid, curX, 65, stats.panicClock, palette);
      } else if (id === 'snowflake') {
        knitSprite(grid, curX, 67, SPRITE_SNOWFLAKE, { W: palette.cream }, false, torsoOnly);
      } else {
        var spr = WING_SPRITES[id] || WING_SPRITES['nice-list'];
        knitSprite(grid, curX, 65, spr, motifPalette, false, torsoOnly);
      }

      // Knit tiny golden count pips right beneath each real wing icon (max 5 pips)
      var count = stats.counts[id] || 0;
      if (count > 0) {
        var pips = Math.min(5, count);
        var pipSpan = pips * 2 - 1;
        var pipStart = Math.round(curX + wItem / 2 - pipSpan / 2);
        for (var p = 0; p < pips; p += 1) {
          setYarn(grid, pipStart + p * 2, 78, palette.gold, torsoOnly);
        }
      }

      // Tiny cream diamond separator in the gap between motifs
      if (m < motifList.length - 1 && gap >= 3) {
        var sepX = curX + wItem + Math.floor(gap / 2);
        setYarn(grid, sepX, 70, palette.cream, torsoOnly);
        setYarn(grid, sepX, 72, palette.gold, torsoOnly);
      }

      curX += wItem + gap;
    }

    // 5. Git-Branch Christmas Fairy-Light Garland (y = 83..95)
    for (x = 32; x <= 127; x += 1) {
      // Main branch wire across y = 89
      setYarn(grid, x, 89, palette.cream, torsoOnly);
      // Feature branch arc dipping up to y = 85 & down to y = 93
      var phase = (x - 32) % 24;
      if (phase >= 4 && phase <= 12) {
        var dy = phase === 4 || phase === 12 ? 87 : 85;
        setYarn(grid, x, dy, palette.gold, torsoOnly);
        if (phase === 4 || phase === 12) setYarn(grid, x, 88, palette.gold, torsoOnly);
      }
      if (phase >= 14 && phase <= 22) {
        var dy2 = phase === 14 || phase === 22 ? 91 : 93;
        setYarn(grid, x, dy2, palette.accent, torsoOnly);
        if (phase === 14 || phase === 22) setYarn(grid, x, 90, palette.accent, torsoOnly);
      }
    }
    // Glowing commit ornament nodes along the Git garland!
    var nodeColors = ['#ff5a5f', '#ffd262', '#8ef0cf', '#6fd8f0', '#e6a0ff'];
    var nIdx = 0;
    for (x = 36; x <= 123; x += 8) {
      var nc = nodeColors[nIdx % nodeColors.length];
      var ny = nIdx % 3 === 1 ? 85 : nIdx % 3 === 2 ? 93 : 89;
      setYarn(grid, x, ny, '#ffffff', torsoOnly);
      setYarn(grid, x - 1, ny, nc, torsoOnly);
      setYarn(grid, x + 1, ny, nc, torsoOnly);
      setYarn(grid, x, ny - 1, nc, torsoOnly);
      setYarn(grid, x, ny + 1, nc, torsoOnly);
      nIdx += 1;
    }

    // 6. Lower Hem Stats Banner (y = 98..111)
    for (x = 32; x <= 127; x += 1) {
      setYarn(grid, x, 98, x % 2 === 0 ? palette.gold : palette.cream, torsoOnly);
      setYarn(grid, x, 111, x % 2 === 0 ? palette.gold : palette.cream, torsoOnly);
      for (y = 99; y <= 110; y += 1) {
        setYarn(grid, x, y, palette.ribbon, torsoOnly);
      }
    }

    // 7. Sleeve Fair-Isle Stripes & Diamonds (y = 50..56 and y = 70..77)
    var sleeves = ['sleeve-l', 'sleeve-r'];
    for (x = 4; x <= 155; x += 1) {
      // Mid-sleeve band 1
      setYarn(grid, x, 50, palette.gold, sleeves);
      for (y = 51; y <= 55; y += 1) {
        setYarn(grid, x, y, palette.yoke, sleeves);
      }
      if (x % 4 === 0) setYarn(grid, x, 53, palette.cream, sleeves);
      if (x % 4 === 2) {
        setYarn(grid, x, 52, palette.gold, sleeves);
        setYarn(grid, x, 54, palette.gold, sleeves);
      }
      setYarn(grid, x, 56, palette.gold, sleeves);

      // Lower-sleeve band 2
      setYarn(grid, x, 70, palette.cream, sleeves);
      for (y = 71; y <= 76; y += 1) {
        setYarn(grid, x, y, palette.bodyDark, sleeves);
      }
      var sm = x % 6;
      if (sm === 0) {
        setYarn(grid, x, 73, palette.accent, sleeves);
        setYarn(grid, x, 74, palette.accent, sleeves);
      } else if (sm === 3) {
        setYarn(grid, x, 72, palette.cream, sleeves);
        setYarn(grid, x, 73, palette.gold, sleeves);
        setYarn(grid, x, 74, palette.cream, sleeves);
      }
      setYarn(grid, x, 77, palette.cream, sleeves);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. renderSweaterCanvas(canvasEl, report)
  // ---------------------------------------------------------------------------
  function renderSweaterCanvas(canvasEl, report) {
    if (!canvasEl || typeof canvasEl.getContext !== 'function') return null;

    canvasEl.width = CANVAS_W;
    canvasEl.height = CANVAS_H;
    if (canvasEl.style) {
      canvasEl.style.imageRendering = 'pixelated';
    }

    var ctx = canvasEl.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;

    var archetype = getArchetype(report);
    var stats = extractSafeStats(report);
    var paletteKey = archetype.wing || 'nice-list';
    var palette = YARN_PALETTES[paletteKey] || YARN_PALETTES['nice-list'];

    // --- Layer 1: Cozy Dark Winter Card Backdrop ---
    var grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, palette.bgTop);
    grad.addColorStop(0.55, palette.bgMid);
    grad.addColorStop(1, palette.bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Warm candlelight glow behind sweater silhouette
    if (typeof ctx.createRadialGradient === 'function') {
      var glow = ctx.createRadialGradient(240, 200, 18, 240, 200, 220);
      glow.addColorStop(0, '#ffd26228');
      glow.addColorStop(0.55, '#a8475a16');
      glow.addColorStop(1, '#14092400');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    // Seeded pixel snowflakes drifting across winter card backdrop
    var rng = hashSeed(stats.owner + ':' + stats.commits + ':' + stats.exhibits);
    function nextRand() {
      rng = (rng * 16807) % 2147483647;
      return rng / 2147483647;
    }

    var i;
    for (i = 0; i < 64; i += 1) {
      var sx = Math.floor(nextRand() * (GRID_W - 8)) + 4;
      var sy = Math.floor(nextRand() * (GRID_H - 10)) + 5;
      if (i % 5 === 0) {
        // 3x3 cross pixel snowflake
        ctx.fillStyle = '#fff5d844';
        ctx.fillRect(sx * CELL, (sy - 1) * CELL, CELL, CELL * 3);
        ctx.fillRect((sx - 1) * CELL, sy * CELL, CELL * 3, CELL);
        ctx.fillStyle = '#fff9ea88';
        ctx.fillRect(sx * CELL, sy * CELL, CELL, CELL);
      } else {
        ctx.fillStyle = i % 2 === 0 ? '#ffdce844' : '#ffffff33';
        ctx.fillRect(sx * CELL, sy * CELL, CELL, CELL);
      }
    }

    // Festive stitched pixel card frame
    ctx.fillStyle = '#ffd26255';
    ctx.fillRect(6, 6, CANVAS_W - 12, 3);
    ctx.fillRect(6, CANVAS_H - 9, CANVAS_W - 12, 3);
    ctx.fillRect(6, 6, 3, CANVAS_H - 12);
    ctx.fillRect(CANVAS_W - 9, 6, 3, CANVAS_H - 12);

    // Corner holly pixel ornaments
    var corners = [
      [12, 12],
      [CANVAS_W - 21, 12],
      [12, CANVAS_H - 21],
      [CANVAS_W - 21, CANVAS_H - 21],
    ];
    for (i = 0; i < corners.length; i += 1) {
      var cx = corners[i][0];
      var cy = corners[i][1];
      ctx.fillStyle = '#2fa86f';
      ctx.fillRect(cx, cy + 3, 9, 3);
      ctx.fillRect(cx + 3, cy, 3, 9);
      ctx.fillStyle = '#ff5a5f';
      ctx.fillRect(cx + 3, cy + 3, 3, 3);
    }

    // Top Card Header Badge (* NOCTURNAL DEPLOYER *)
    drawCenteredPixelText(
      ctx,
      '* ' + archetype.badge + ' *',
      CANVAS_W / 2,
      16,
      CANVAS_W - 60,
      2,
      archetype.color,
      '#0c0518',
    );

    // --- Layer 2: Build & Weave Sweater Knit Grid ---
    var grid = buildSweaterGrid(palette);
    weaveFairIsle(grid, palette, stats);

    // Soft pixel drop shadow under sweater silhouette
    var x, y;
    ctx.fillStyle = '#090414aa';
    for (y = 0; y < GRID_H; y += 1) {
      for (x = 0; x < GRID_W; x += 1) {
        if (grid.region[y][x]) {
          ctx.fillRect((x + 2) * CELL, (y + 2) * CELL, CELL, CELL);
        }
      }
    }

    // Crisp 1-cell dark outline around entire sweater silhouette
    ctx.fillStyle = '#0c0517';
    for (y = 1; y < GRID_H - 1; y += 1) {
      for (x = 1; x < GRID_W - 1; x += 1) {
        if (grid.region[y][x]) continue;
        if (
          grid.region[y - 1][x] ||
          grid.region[y + 1][x] ||
          grid.region[y][x - 1] ||
          grid.region[y][x + 1]
        ) {
          ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        }
      }
    }

    // Paint every knit stitch with authentic 3x3 V-stitch diagonal texture!
    for (y = 0; y < GRID_H; y += 1) {
      for (x = 0; x < GRID_W; x += 1) {
        var r = grid.region[y][x];
        if (!r) continue;
        var col = grid.color[y][x] || palette.body;
        var isRib = r === 'collar' || r === 'hem' || r === 'cuff-l' || r === 'cuff-r';
        var delta = clothShadeDelta(x, y, r);
        drawKnitStitch(ctx, x, y, col, delta, isRib);
      }
    }

    // Subtle sleeve-to-torso seam stitch line for tactile tailoring
    for (y = 28; y <= 49; y += 2) {
      ctx.fillStyle = '#0c051766';
      ctx.fillRect(32 * CELL, y * CELL, 2, CELL);
      ctx.fillRect(127 * CELL + 1, y * CELL, 2, CELL);
    }

    // --- Layer 3: Crisp Embroidered Pixel Typography on Sweater Ribbons ---
    // Center Ribbon Line 1: Archetype Title (e.g. "3 AM HOTFIX GOBLIN")
    drawCenteredPixelText(
      ctx,
      archetype.title,
      CANVAS_W / 2,
      43 * CELL + 2,
      272,
      3,
      palette.cream,
      '#0e0619',
    );

    // Center Ribbon Line 2: @owner
    drawCenteredPixelText(
      ctx,
      '* @' + stats.owner + ' *',
      CANVAS_W / 2,
      52 * CELL + 1,
      268,
      2,
      archetype.color,
      '#0e0619',
    );

    // Lower Hem Stats Banner: "<commits> COMMITS · <exhibits> COAL · <rounds> NIGHTS"
    var nightWord = stats.rounds === 1 ? 'NIGHT' : 'NIGHTS';
    var statsLine =
      compactNum(stats.commits) +
      ' COMMITS · ' +
      compactNum(stats.exhibits) +
      ' COAL · ' +
      compactNum(stats.rounds) +
      ' ' +
      nightWord;

    drawCenteredPixelText(
      ctx,
      statsLine,
      CANVAS_W / 2,
      102 * CELL + 1,
      276,
      2,
      palette.cream,
      '#0e0619',
    );

    // Subtle secondary line inside hem banner if Vault secrets were safely sealed
    var subHem =
      stats.vaultSealed > 0
        ? 'ZERO-LEAK VAULT SEALED'
        : stats.exhibits === 0
          ? 'CERTIFIED NICE LIST'
          : '100% PURE GIT WOOL';
    drawCenteredPixelText(
      ctx,
      subHem,
      CANVAS_W / 2,
      107 * CELL + 2,
      268,
      1,
      palette.gold,
      null,
    );

    // --- Layer 4: Bottom Border Knit Signature ---
    // Subtle stitched divider under hem
    ctx.fillStyle = '#ffd26238';
    for (x = 36; x < CANVAS_W - 36; x += 9) {
      ctx.fillRect(x, 381, 5, 2);
    }

    drawCenteredPixelText(
      ctx,
      'COAL & COMMITS · @FLYDOTIO',
      CANVAS_W / 2,
      392,
      CANVAS_W - 48,
      2,
      '#ffd262',
      '#0c0518',
    );

    return {
      archetype: archetype,
      width: CANVAS_W,
      height: CANVAS_H,
      wings: stats.detectedWings,
      stats: {
        owner: stats.owner,
        commits: stats.commits,
        exhibits: stats.exhibits,
        rounds: stats.rounds,
        vaultSealed: stats.vaultSealed,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 3. downloadSweaterPng(canvasEl, report)
  // ---------------------------------------------------------------------------
  function downloadSweaterPng(canvasEl, report) {
    if (!canvasEl) return null;

    if (
      typeof canvasEl.getContext === 'function' &&
      (canvasEl.width !== CANVAS_W || canvasEl.height !== CANVAS_H)
    ) {
      renderSweaterCanvas(canvasEl, report);
    }

    var safeOwner = sanitizeFilenameOwner(report && report.owner);
    var filename = 'ugly-git-sweater-' + safeOwner + '.png';
    var dataUrl = null;

    // Export at crisp 2x (960x840) nearest-neighbor scale when DOM canvas supports it
    try {
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        var hi = document.createElement('canvas');
        hi.width = CANVAS_W * 2;
        hi.height = CANVAS_H * 2;
        var hctx = hi.getContext && hi.getContext('2d');
        if (hctx && typeof hctx.drawImage === 'function') {
          hctx.imageSmoothingEnabled = false;
          hctx.drawImage(canvasEl, 0, 0, hi.width, hi.height);
          dataUrl = hi.toDataURL('image/png');
        }
      }
    } catch (_) {
      dataUrl = null;
    }

    if (!dataUrl && typeof canvasEl.toDataURL === 'function') {
      dataUrl = canvasEl.toDataURL('image/png');
    }
    if (!dataUrl) return null;

    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      var link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      link.rel = 'noopener';
      if (document.body && typeof document.body.appendChild === 'function') {
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else if (typeof link.click === 'function') {
        link.click();
      }
    }

    return { filename: filename, dataUrl: dataUrl };
  }

  // ---------------------------------------------------------------------------
  // 4. buildSweaterShareCopy(report)
  // ---------------------------------------------------------------------------
  function buildSweaterShareCopy(report) {
    var archetype = getArchetype(report);
    var stats = extractSafeStats(report);
    var ownerTag = '@' + stats.owner;

    if (stats.exhibits === 0) {
      return (
        'Miracle on Git Street: my Ugly Christmas Git Sweater is ' +
        archetype.title +
        ' (' +
        ownerTag +
        ') — ' +
        stats.commits +
        ' commits audited, 0 lumps of coal, spotless history! Knit yours with Coal & Commits @flydotio #FlyHackmas'
      );
    }

    var nightWord = stats.rounds === 1 ? 'night' : 'nights';
    var coalWord = stats.exhibits === 1 ? 'lump of coal' : 'lumps of coal';
    var vaultWord = stats.vaultSealed === 1 ? 'vault secret' : 'vault secrets';
    var vaultNote =
      stats.vaultSealed > 0
        ? ' (' + stats.vaultSealed + ' ' + vaultWord + ' sealed, zero leaks!)'
        : '';

    return (
      'My Ugly Christmas Git Sweater just dropped: ' +
      archetype.title +
      ' [' +
      archetype.badge +
      '] for ' +
      ownerTag +
      ' — knitted from ' +
      stats.commits +
      ' commits, ' +
      stats.exhibits +
      ' ' +
      coalWord +
      ' & ' +
      stats.rounds +
      (report && report.source === 'github' ? ' Sprite ' : ' ') +
      nightWord +
      vaultNote +
      '. Knit yours with Coal & Commits @flydotio #FlyHackmas'
    );
  }

  global.MuseoSweater = {
    WIDTH: CANVAS_W,
    HEIGHT: CANVAS_H,
    ARCHETYPES: ARCHETYPES,
    getArchetype: getArchetype,
    renderSweaterCanvas: renderSweaterCanvas,
    downloadSweaterPng: downloadSweaterPng,
    buildSweaterShareCopy: buildSweaterShareCopy,
  };
})(typeof window !== 'undefined' ? window : globalThis);
