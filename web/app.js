/* ==========================================================================
   El Museo de los Horrores — Spatial Gallery Controller (v2)
   Physical 6-Vitrine Nocturnal Hall · Bespoke SVG Horror Art · 3-Chapter Stage
   Autopilot Spotlight Tour · 24h Circadian Clock · Zero-Trust Sprite Provenance
   Zero dependencies · Classic IIFE · Works over file:// and HTTP
   ========================================================================== */
(function (global) {
  'use strict';

  var STORAGE_ABSOLVED = 'museo-absolved-v1';
  var STORAGE_VISITED = 'museo-visited-v1';
  var STORAGE_SWEATER = 'museo-sweater-mode-v1';

  var state = {
    report: null,
    serverLive: false,
    visitedWings: {},
    absolvedMap: {}, // { [exhibitId]: { [checkId]: true } }
    sweaterMode: false,
    selectedHour: null,
    openExhibitId: null,
    activeChapter: 'evidence', // 'evidence' | 'lesson' | 'share'
    searchQuery: '',
    searchSeverity: 'all',
    searchStatus: 'all',
    searchModeLabel: 'ÍNDICE LOCAL',
    tourActive: false,
    tourOrder: [],
    tourIndex: 0,
    audioState: null,
  };

  var toastTimer = null;

  // ---------------------------------------------------------------------------
  // Strict Security Helpers (XSS & URL validation)
  // ---------------------------------------------------------------------------

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeXml(value) {
    return escapeHtml(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  }

  function safeGitHubUrl(url) {
    if (typeof url !== 'string') return null;
    var trimmed = url.trim();
    if (/^https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/commit\/[a-f0-9]{7,40}$/i.test(trimmed)) {
      return trimmed;
    }
    return null;
  }

  function formatRedactedExcerpt(text) {
    var escaped = escapeHtml(text || '');
    return escaped.replace(/\[CENSURADO[^\]]*\]/g, function (match) {
      return '<mark class="redaction-chip">' + match + '</mark>';
    });
  }

  // ---------------------------------------------------------------------------
  // Persistence Helpers (safe under locked-down file:// origins)
  // ---------------------------------------------------------------------------

  function readStorage(key, fallback) {
    try {
      var raw = global.localStorage && global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, JSON.stringify(value));
      }
    } catch (_err) {
      // Non-fatal in private / file:// modes
    }
  }

  function showToast(message) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2600);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(
        function () { showToast(okMsg || 'Copiado al portapapeles'); },
        function () { fallbackCopy(text, okMsg); },
      );
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(okMsg || 'Copiado al portapapeles');
    } catch (_err) {
      showToast('No se pudo copiar automáticamente');
    }
  }

  // ---------------------------------------------------------------------------
  // Bespoke Illustrated SVG Horror Artifacts (one iconic sculpture per wing)
  // ---------------------------------------------------------------------------

  function getWingArtifactSvg(wingId) {
    switch (wingId) {
      case 'gran-commit-unico':
        // Cracked Obsidian Code Monolith with tiny yellow sticky note "update"
        return (
          '<svg viewBox="0 0 120 120" fill="none" aria-hidden="true">' +
          '<ellipse cx="60" cy="108" rx="34" ry="6" fill="rgba(0,0,0,0.55)"/>' +
          '<g class="anim-float">' +
          '<path d="M34 102L38 18L60 12L82 18L86 102Z" fill="#181c2b" stroke="#e1a852" stroke-width="1.8"/>' +
          '<path d="M60 12L82 18L86 102H60Z" fill="#101320"/>' +
          '<path d="M46 30L56 44L50 58L64 74L58 92" stroke="#f4ca7e" stroke-width="2" stroke-linecap="round" class="anim-pulse"/>' +
          '<path d="M72 34L65 49L74 62" stroke="#e1a852" stroke-width="1.4" opacity="0.7"/>' +
          '<rect x="40" y="24" width="16" height="2.5" rx="1" fill="#6f7b96"/>' +
          '<rect x="40" y="31" width="12" height="2.5" rx="1" fill="#4f5870"/>' +
          '<rect x="65" y="70" width="14" height="2.5" rx="1" fill="#44c485"/>' +
          '<rect x="65" y="77" width="10" height="2.5" rx="1" fill="#e4524e"/>' +
          '<g transform="rotate(-7 64 56)">' +
          '<rect x="47" y="45" width="32" height="22" rx="2" fill="#f7d66d" stroke="#8f6818" stroke-width="1.2"/>' +
          '<text x="63" y="59" text-anchor="middle" fill="#1c1406" font-family="monospace" font-size="8.5" font-weight="800">update</text>' +
          '</g>' +
          '</g></svg>'
        );

      case 'fix-eterno':
        // Sisyphus Ouroboros Retry Wheel with orbiting fix tags
        return (
          '<svg viewBox="0 0 120 120" fill="none" aria-hidden="true">' +
          '<ellipse cx="60" cy="108" rx="32" ry="6" fill="rgba(0,0,0,0.55)"/>' +
          '<g class="anim-spin-slow">' +
          '<circle cx="60" cy="58" r="34" stroke="#e1a852" stroke-width="2.2" stroke-dasharray="16 8"/>' +
          '<circle cx="60" cy="58" r="22" stroke="#f4ca7e" stroke-width="1.8" opacity="0.7"/>' +
          '<path d="M88 38L94 52L80 48Z" fill="#f4ca7e"/>' +
          '<path d="M32 78L26 64L40 68Z" fill="#e1a852"/>' +
          '</g>' +
          '<g class="anim-float">' +
          '<rect x="38" y="37" width="44" height="13" rx="6.5" fill="#181c2b" stroke="#e1a852" stroke-width="1.4"/>' +
          '<text x="60" y="46.5" text-anchor="middle" fill="#f4ca7e" font-family="monospace" font-size="8" font-weight="700">fix2</text>' +
          '<rect x="32" y="53" width="56" height="14" rx="7" fill="#23191a" stroke="#e4524e" stroke-width="1.5"/>' +
          '<text x="60" y="63" text-anchor="middle" fill="#ffb0ac" font-family="monospace" font-size="8" font-weight="700">ahora si</text>' +
          '<rect x="40" y="70" width="40" height="12" rx="6" fill="#181c2b" stroke="#7ce3f0" stroke-width="1.2"/>' +
          '<text x="60" y="79" text-anchor="middle" fill="#9beaf4" font-family="monospace" font-size="7.5" font-weight="700">typo</text>' +
          '</g></svg>'
        );

      case 'archivo-inmortal':
        // Spectral Ghost File Stack (_old, _v2, final_final)
        return (
          '<svg viewBox="0 0 120 120" fill="none" aria-hidden="true">' +
          '<ellipse cx="60" cy="108" rx="34" ry="6" fill="rgba(0,0,0,0.55)"/>' +
          '<g class="anim-float">' +
          '<g opacity="0.34" transform="translate(-14,-8)">' +
          '<path d="M40 24H68L80 36V88C75 84 71 90 66 86C61 82 57 90 52 86C47 82 43 88 40 86Z" fill="#7ce3f0" stroke="#9beaf4" stroke-width="1.2"/>' +
          '</g>' +
          '<g opacity="0.58" transform="translate(12,-4)">' +
          '<path d="M40 24H68L80 36V88C75 84 71 90 66 86C61 82 57 90 52 86C47 82 43 88 40 86Z" fill="#23344a" stroke="#7ce3f0" stroke-width="1.4"/>' +
          '</g>' +
          '<path d="M36 22H68L82 36V94C76 89 71 96 65 91C59 86 54 96 48 91C43 87 39 93 36 91Z" fill="#182234" stroke="#9beaf4" stroke-width="1.8"/>' +
          '<path d="M68 22V36H82" fill="#263b54" stroke="#9beaf4" stroke-width="1.4"/>' +
          '<circle cx="51" cy="52" r="3.4" fill="#9beaf4"/>' +
          '<circle cx="66" cy="52" r="3.4" fill="#9beaf4"/>' +
          '<ellipse cx="58.5" cy="63" rx="4.5" ry="5.5" fill="#0b101d" stroke="#7ce3f0" stroke-width="1.2"/>' +
          '<rect x="39" y="73" width="40" height="11" rx="3" fill="#0e1422" stroke="#e1a852" stroke-width="1"/>' +
          '<text x="59" y="81" text-anchor="middle" fill="#f4ca7e" font-family="monospace" font-size="6.8" font-weight="700">final_v2</text>' +
          '</g></svg>'
        );

      case 'madrugada-panico':
        // Glowing Blood-Red 03:42 Alarm Clock + Crescent Moon + Spilled Coffee
        return (
          '<svg viewBox="0 0 120 120" fill="none" aria-hidden="true">' +
          '<ellipse cx="60" cy="108" rx="38" ry="6" fill="rgba(0,0,0,0.55)"/>' +
          '<path d="M90 18A13 13 0 1 0 102 33A10 10 0 1 1 90 18Z" fill="#f4ca7e" opacity="0.85"/>' +
          '<g class="anim-float">' +
          '<rect x="18" y="46" width="84" height="44" rx="10" fill="#171926" stroke="#e1a852" stroke-width="1.8"/>' +
          '<rect x="25" y="53" width="70" height="30" rx="5" fill="#14090c" stroke="#e4524e" stroke-width="1.4"/>' +
          '<text x="60" y="74" text-anchor="middle" fill="#ff5a56" font-family="monospace" font-size="19" font-weight="800" class="anim-flicker">03:42</text>' +
          '<rect x="36" y="40" width="18" height="6" rx="2" fill="#e4524e"/>' +
          '<rect x="66" y="40" width="18" height="6" rx="2" fill="#2c3348"/>' +
          '<path d="M30 90L26 98M90 90L94 98" stroke="#e1a852" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="94" cy="95" r="7" fill="#2b1e1b" stroke="#e1a852" stroke-width="1.3"/>' +
          '<path d="M92 84C91 79 96 78 95 73" stroke="#d8cfc0" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>' +
          '</g></svg>'
        );

      case 'borrar-y-pegar':
        // Swinging Pendulum Tombstone with Revert <-> Re-Revert arrows
        return (
          '<svg viewBox="0 0 120 120" fill="none" aria-hidden="true">' +
          '<ellipse cx="60" cy="108" rx="34" ry="6" fill="rgba(0,0,0,0.55)"/>' +
          '<line x1="28" y1="22" x2="92" y2="22" stroke="#e1a852" stroke-width="2.4" stroke-linecap="round"/>' +
          '<g class="anim-swing">' +
          '<line x1="60" y1="22" x2="60" y2="44" stroke="#f4ca7e" stroke-width="1.8"/>' +
          '<path d="M38 96V56C38 44 48 36 60 36C72 36 82 44 82 56V96Z" fill="#1b1f30" stroke="#e1a852" stroke-width="1.8"/>' +
          '<text x="60" y="60" text-anchor="middle" fill="#f4ca7e" font-family="serif" font-size="11" font-weight="700">R.I.P.</text>' +
          '<text x="60" y="74" text-anchor="middle" fill="#7ce3f0" font-family="monospace" font-size="7.5" font-weight="700">REVERT</text>' +
          '<text x="60" y="85" text-anchor="middle" fill="#ff9c98" font-family="monospace" font-size="7" font-weight="700">⇄ RE-ADD</text>' +
          '</g></svg>'
        );

      case 'boveda-censurada':
      default:
        // Armored Steel Vault Door + Biometric Padlock + Crimson Laser + [████] Redaction
        return (
          '<svg viewBox="0 0 120 120" fill="none" aria-hidden="true">' +
          '<ellipse cx="60" cy="108" rx="36" ry="6" fill="rgba(0,0,0,0.65)"/>' +
          '<rect x="20" y="18" width="80" height="82" rx="12" fill="#181218" stroke="#e4524e" stroke-width="2.2"/>' +
          '<rect x="27" y="25" width="66" height="68" rx="8" fill="#100b0f" stroke="#53272b" stroke-width="1.5"/>' +
          '<circle cx="60" cy="56" r="22" fill="#1e1419" stroke="#e1a852" stroke-width="2.2"/>' +
          '<g class="anim-spin-slow">' +
          '<line x1="60" y1="36" x2="60" y2="76" stroke="#e1a852" stroke-width="2.4" stroke-linecap="round"/>' +
          '<line x1="40" y1="56" x2="80" y2="56" stroke="#e1a852" stroke-width="2.4" stroke-linecap="round"/>' +
          '<circle cx="60" cy="56" r="7" fill="#2c1418" stroke="#f4ca7e" stroke-width="1.8"/>' +
          '</g>' +
          '<circle cx="88" cy="31" r="4" fill="#ff4742" class="anim-pulse"/>' +
          '<rect x="30" y="79" width="60" height="10" rx="2" fill="#070507" stroke="#e4524e" stroke-width="1.2"/>' +
          '<text x="60" y="86.5" text-anchor="middle" fill="#ff9c98" font-family="monospace" font-size="6.8" font-weight="800">█████████</text>' +
          '</svg>'
        );
    }
  }

  // ---------------------------------------------------------------------------
  // Absolution & Wing Aggregation Helpers
  // ---------------------------------------------------------------------------

  function isExhibitAbsolved(exhibit) {
    var list = (exhibit && exhibit.lesson && exhibit.lesson.checklist) || [];
    if (!list.length) return false;
    var saved = state.absolvedMap[exhibit.id] || {};
    return list.every(function (item) {
      return Boolean(saved[item.id]);
    });
  }

  function countAbsolvedExhibits() {
    var exhibits = (state.report && state.report.exhibits) || [];
    return exhibits.filter(isExhibitAbsolved).length;
  }

  function getExhibitsForWing(wingId) {
    var exhibits = (state.report && state.report.exhibits) || [];
    return exhibits.filter(function (ex) {
      if (ex.wing !== wingId) return false;
      if (state.selectedHour !== null) {
        var h = extractHour(ex.evidence && ex.evidence.date);
        if (h !== state.selectedHour) return false;
      }
      return true;
    });
  }

  function extractHour(iso) {
    if (typeof iso !== 'string') return null;
    var m = iso.match(/T(\d{2}):/);
    return m ? Number(m[1]) : null;
  }

  function getExhibitById(id) {
    var exhibits = (state.report && state.report.exhibits) || [];
    return exhibits.find(function (e) { return e.id === id; }) || null;
  }

  function getWingMeta(wingId) {
    var wings = (state.report && state.report.wings) || [];
    return wings.find(function (w) { return w.id === wingId; }) || { id: wingId, roman: '?', title: wingId };
  }

  // ---------------------------------------------------------------------------
  // Render Spatial Hall (Skyline, 6 Illuminated Vitrines, Counters)
  // ---------------------------------------------------------------------------

  function renderHall() {
    var report = state.report;
    if (!report) return;

    // Skyline source label
    var sourceLabels = {
      demo: 'DEMO REPRODUCIBLE · ' + report.stats.totalCommitsAudited + ' COMMITS',
      local: 'REPOS LOCALES · ' + report.stats.totalRepos + ' REPO(S)',
      github: 'FLY.IO SPRITE · GITHUB ZERO-TRUST',
    };
    var sourcePill = document.getElementById('source-pill');
    if (sourcePill) sourcePill.textContent = sourceLabels[report.source] || String(report.source || '').toUpperCase();

    var eyebrow = document.getElementById('hall-eyebrow');
    if (eyebrow) {
      eyebrow.textContent = state.sweaterMode
        ? 'EDICIÓN GALA NAVIDEÑA · SUÉTER FEO · @' + (report.owner || 'curador').toUpperCase()
        : 'SALA NOCTURNA · CURADURÍA DE @' + (report.owner || 'curador').toUpperCase() + ' · ' + report.stats.totalRounds + ' RONDA(S)';
    }

    var subtitle = document.getElementById('museum-subtitle');
    if (subtitle) {
      subtitle.textContent = state.sweaterMode
        ? 'Edición tejida a punto de cruz: abre una vitrina, escucha al curador y absuelve tus commits antes de Navidad.'
        : 'Camina entre las vitrinas iluminadas. Abre una pieza con evidencia Git real y escucha al curador.';
    }

    updateCounters();
    renderFilterBanner();
    renderVitrines();
  }

  function updateCounters() {
    var report = state.report;
    if (!report) return;
    var wings = report.wings || [];
    var visitedCount = wings.filter(function (w) { return Boolean(state.visitedWings[w.id]); }).length;
    var totalEx = (report.exhibits || []).length;
    var absolvedCount = countAbsolvedExhibits();

    var vEl = document.getElementById('visited-counter');
    if (vEl) vEl.textContent = visitedCount + '/' + wings.length + ' VITRINAS';

    var aEl = document.getElementById('absolution-counter');
    if (aEl) aEl.textContent = absolvedCount + '/' + totalEx + ' ABSUELTAS';
  }

  function renderFilterBanner() {
    var banner = document.getElementById('active-filter-banner');
    if (!banner) return;
    if (state.selectedHour === null) {
      banner.hidden = true;
      banner.innerHTML = '';
      return;
    }
    var hh = String(state.selectedHour).padStart(2, '0') + ':00';
    banner.hidden = false;
    banner.innerHTML =
      '<span>FILTRO ACTIVO: FRANJA ' +
      escapeHtml(hh) +
      '</span><button type="button" id="banner-clear-hour">Ver todas</button>';
    var clearBtn = document.getElementById('banner-clear-hour');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        setHourFilter(null);
      });
    }
  }

  function renderVitrines() {
    var stage = document.getElementById('vitrine-stage');
    if (!stage || !state.report) return;
    var wings = state.report.wings || [];
    var tourActiveEx = state.tourActive ? state.tourOrder[state.tourIndex] : null;
    var tourWingId = tourActiveEx ? tourActiveEx.wing : null;

    var html = wings
      .map(function (wing, idx) {
        var wingExhibits = getExhibitsForWing(wing.id);
        var count = wingExhibits.length;
        var primary = wingExhibits[0] || null;
        var allAbsolved = count > 0 && wingExhibits.every(isExhibitAbsolved);
        var isVisited = Boolean(state.visitedWings[wing.id]);
        var isSpotlight = tourWingId === wing.id;
        var isDimmed = (tourWingId && !isSpotlight) || (state.selectedHour !== null && count === 0);

        var classes = ['vitrine'];
        if (count === 0) classes.push('is-empty');
        if (isSpotlight) classes.push('is-spotlight');
        if (isDimmed) classes.push('is-dimmed');

        var metaLine = primary
          ? primary.evidence.shortSha + ' · ' + (primary.evidence.repo || '').split('/').pop()
          : 'Sin hallazgos';

        var topLeft = allAbsolved
          ? '<span class="vitrine-stamp">✓ ABSUELTA</span>'
          : isVisited
            ? '<span class="vitrine-visited-dot" title="Visitada"></span>'
            : '';

        var vaultTape =
          wing.id === 'boveda-censurada'
            ? '<div class="vault-tape" aria-hidden="true"><span>CENSURADO</span></div>'
            : '';

        return (
          '<button type="button" role="listitem" class="' +
          classes.join(' ') +
          '" data-wing="' +
          escapeHtml(wing.id) +
          '" data-wing-index="' +
          idx +
          '" aria-label="Vitrina ' +
          escapeHtml(wing.roman) +
          ': ' +
          escapeHtml(wing.title) +
          ' (' +
          count +
          ' piezas)">' +
          '<div class="vitrine-lamp" aria-hidden="true"></div>' +
          '<div class="vitrine-glass">' +
          topLeft +
          '<span class="vitrine-chip">' +
          (count === 1 ? '1 PIEZA' : count + ' PIEZAS') +
          '</span>' +
          '<div class="artifact-wrap">' +
          getWingArtifactSvg(wing.id) +
          '</div>' +
          vaultTape +
          '</div>' +
          '<div class="vitrine-pedestal">' +
          '<span class="plaque-roman">SALA ' +
          escapeHtml(wing.roman) +
          '</span>' +
          '<h2 class="plaque-title">' +
          escapeHtml(wing.title) +
          '</h2>' +
          '<p class="plaque-meta">' +
          escapeHtml(metaLine) +
          '</p>' +
          '</div>' +
          '</button>'
        );
      })
      .join('');

    stage.innerHTML = html;

    // Bind hover spotlight & click-to-open vitrine
    var buttons = stage.querySelectorAll('.vitrine');
    buttons.forEach(function (btn) {
      var wingId = btn.getAttribute('data-wing');
      var wingIdx = Number(btn.getAttribute('data-wing-index'));

      btn.addEventListener('mouseenter', function () {
        if (global.MuseoScene) global.MuseoScene.setHover(wingIdx);
        updateWhisperForWing(wingId);
      });
      btn.addEventListener('focus', function () {
        if (global.MuseoScene) global.MuseoScene.setHover(wingIdx);
        updateWhisperForWing(wingId);
      });
      btn.addEventListener('mouseleave', function () {
        if (global.MuseoScene) global.MuseoScene.setHover(-1);
        resetWhisper();
      });
      btn.addEventListener('click', function () {
        var list = getExhibitsForWing(wingId);
        if (!list.length) {
          showToast('Esta vitrina no tiene piezas para el filtro horario actual.');
          return;
        }
        openExhibitModal(list[0].id, 'evidence');
      });
    });
  }

  function updateWhisperForWing(wingId) {
    var el = document.getElementById('whisper-text');
    if (!el) return;
    var wing = getWingMeta(wingId);
    var list = getExhibitsForWing(wingId);
    if (!list.length) {
      el.textContent = 'SALA ' + wing.roman + ' · ' + wing.title.toUpperCase() + ' — SIN PIEZAS EN ESTE FILTRO';
      return;
    }
    var ex = list[0];
    el.textContent =
      ex.catalogNumber +
      ' · ' +
      wing.title.toUpperCase() +
      ' · ' +
      ex.evidence.repo +
      '@' +
      ex.evidence.shortSha +
      ' — CLIC PARA ABRIR VITRINA';
  }

  function resetWhisper() {
    var el = document.getElementById('whisper-text');
    if (!el) return;
    if (state.tourActive && state.tourOrder[state.tourIndex]) {
      var cur = state.tourOrder[state.tourIndex];
      el.textContent = 'VISITA GUIADA EN CURSO · ' + cur.catalogNumber + ' — ' + cur.title.toUpperCase();
      return;
    }
    el.textContent = 'ELIGE UNA VITRINA PARA INSPECCIONAR O INICIA LA VISITA GUIADA';
  }

  // ---------------------------------------------------------------------------
  // Modal Lifecycle
  // ---------------------------------------------------------------------------

  function closeAllModals() {
    ['exhibit-modal', 'search-modal', 'clock-modal', 'provenance-modal'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = true;
    });
    state.openExhibitId = null;
    document.body.classList.remove('modal-open');
  }

  function openModal(id) {
    closeAllModals();
    var el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    document.body.classList.add('modal-open');
  }

  // ---------------------------------------------------------------------------
  // Modal 1: Theatrical 3-Chapter Vitrine Stage
  // ---------------------------------------------------------------------------

  function openExhibitModal(exhibitId, chapter) {
    var ex = getExhibitById(exhibitId);
    if (!ex) return;
    state.openExhibitId = ex.id;
    state.activeChapter = chapter || 'evidence';
    state.visitedWings[ex.wing] = true;
    writeStorage(STORAGE_VISITED, state.visitedWings);

    renderExhibitStage(ex);
    openModal('exhibit-modal');
    updateCounters();
    renderVitrines();
  }

  function renderExhibitStage(ex) {
    var wing = getWingMeta(ex.wing);
    var wingExhibits = getExhibitsForWing(ex.wing);
    var absolved = isExhibitAbsolved(ex);
    var isVault = ex.wing === 'boveda-censurada';

    // Header meta badges
    var headerMeta = document.getElementById('stage-header-meta');
    if (headerMeta) {
      headerMeta.innerHTML =
        '<span class="pill pill-brass">' +
        escapeHtml(ex.catalogNumber) +
        '</span>' +
        '<span class="pill">SALA ' +
        escapeHtml(wing.roman) +
        ' · ' +
        escapeHtml(wing.title) +
        '</span>' +
        '<span class="pill pill-' +
        escapeHtml(ex.severity) +
        '">' +
        escapeHtml(ex.severity) +
        '</span>' +
        (absolved ? '<span class="pill pill-absolved">✓ ABSUELTA</span>' : '');
    }

    // Piece switcher if wing holds > 1 exhibit
    var switcherHtml = '';
    if (wingExhibits.length > 1) {
      switcherHtml =
        '<div class="wing-piece-switcher" role="group" aria-label="Piezas en esta vitrina">' +
        wingExhibits
          .map(function (item) {
            return (
              '<button type="button" class="piece-pill' +
              (item.id === ex.id ? ' is-active' : '') +
              '" data-switch-exhibit="' +
              escapeHtml(item.id) +
              '">' +
              escapeHtml(item.catalogNumber) +
              ' · ' +
              escapeHtml(item.evidence.shortSha) +
              '</button>'
            );
          })
          .join('') +
        '</div>';
    }

    // Audio deck state
    var ag = ex.audioguide || {};
    var isPlayingThis =
      state.audioState &&
      state.audioState.exhibitId === ex.id &&
      state.audioState.status === 'playing';
    var audioModeLabel = ag.file ? 'DEEPGRAM TTS' : 'NARRADOR WEB';
    var durationStr = global.MuseoAudio
      ? global.MuseoAudio.formatTime(ag.estimatedSeconds || 20)
      : '00:20';

    // Evidence chapter
    var commitHref = safeGitHubUrl(ex.evidence && ex.evidence.commitUrl);
    var filesHtml = ((ex.evidence && ex.evidence.files) || [])
      .map(function (f) { return '<span class="file-tag">' + escapeHtml(f) + '</span>'; })
      .join('');

    var relatedHtml = '';
    if (ex.evidence && Array.isArray(ex.evidence.relatedCommits) && ex.evidence.relatedCommits.length > 0) {
      relatedHtml =
        '<div><span class="ev-label">Rastro de commits relacionados</span><ul class="related-list">' +
        ex.evidence.relatedCommits
          .map(function (rc) {
            var rcHref = safeGitHubUrl(rc.commitUrl);
            return (
              '<li class="related-item">' +
              '<code class="mono" style="color:var(--brass-bright)">' +
              escapeHtml(rc.shortSha) +
              '</code>' +
              '<span>' +
              escapeHtml(rc.subject) +
              '</span>' +
              (rcHref
                ? '<a class="ev-link" href="' + escapeHtml(rcHref) + '" target="_blank" rel="noopener noreferrer">GitHub ↗</a>'
                : '') +
              '</li>'
            );
          })
          .join('') +
        '</ul></div>';
    }

    // Lesson chapter
    var lesson = ex.lesson || {};
    var savedChecks = state.absolvedMap[ex.id] || {};
    var commandsHtml = (lesson.commands || [])
      .map(function (cmd, i) {
        return (
          '<div class="cmd-row"><code>' +
          escapeHtml(cmd) +
          '</code><button type="button" class="mini-copy-btn" data-copy-cmd="' +
          i +
          '">Copiar</button></div>'
        );
      })
      .join('');

    var checklistHtml = (lesson.checklist || [])
      .map(function (item) {
        var checked = Boolean(savedChecks[item.id]);
        return (
          '<label class="check-item' +
          (checked ? ' is-checked' : '') +
          '">' +
          '<input type="checkbox" data-check-id="' +
          escapeHtml(item.id) +
          '"' +
          (checked ? ' checked' : '') +
          ' />' +
          '<span>' +
          escapeHtml(item.text) +
          '</span></label>'
        );
      })
      .join('');

    // Share chapter (@flydotio Postcard)
    var shareSnippet = buildShareSnippet(ex);
    var postcardSvg = buildPostcardSvg(ex);

    var body = document.getElementById('stage-body');
    if (!body) return;

    body.innerHTML =
      '<section class="stage-showcase' +
      (isVault ? ' is-vault' : '') +
      '">' +
      '<div class="showcase-frame">' +
      getWingArtifactSvg(ex.wing) +
      (isVault ? '<div class="vault-tape" aria-hidden="true"><span>CENSURADO EN ORIGEN</span></div>' : '') +
      '</div>' +
      switcherHtml +
      '<div>' +
      '<h2 id="stage-title" class="showcase-title">' +
      escapeHtml(ex.title) +
      '</h2>' +
      '<p class="showcase-subtitle">' +
      escapeHtml(ex.subtitle) +
      '</p>' +
      '</div>' +
      '<blockquote class="showcase-curator-note">' +
      escapeHtml(ex.curatorNote) +
      '</blockquote>' +
      '<div id="stage-audio-deck" class="audio-deck' +
      (isPlayingThis ? ' is-playing' : '') +
      '">' +
      '<div class="audio-deck-top">' +
      '<button type="button" id="stage-audio-play" class="audio-play-btn">' +
      (isPlayingThis ? '❚❚ Pausar' : '▶ Escuchar audioguía') +
      '</button>' +
      '<button type="button" id="stage-audio-speed" class="audio-speed-btn mono">1.0x</button>' +
      '<span class="audio-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
      '<span class="audio-mode-tag">' +
      escapeHtml(audioModeLabel) +
      '</span>' +
      '</div>' +
      '<div class="audio-progress-row">' +
      '<div class="audio-bar"><div id="stage-audio-fill" class="audio-bar-fill"></div></div>' +
      '<span id="stage-audio-time" class="mono" style="font-size:11px;color:var(--text-dim)">00:00 / ' +
      escapeHtml(durationStr) +
      '</span>' +
      '</div>' +
      '<p id="stage-audio-script" class="audio-script-box">' +
      escapeHtml(ag.script || '') +
      '</p>' +
      '</div>' +
      '</section>' +
      '<section class="stage-dossier">' +
      '<nav class="chapter-tabs" role="tablist" aria-label="Capítulos de la vitrina">' +
      '<button type="button" role="tab" class="chapter-tab' +
      (state.activeChapter === 'evidence' ? ' is-active' : '') +
      '" data-chapter="evidence">01 · Evidencia Real</button>' +
      '<button type="button" role="tab" class="chapter-tab' +
      (state.activeChapter === 'lesson' ? ' is-active' : '') +
      '" data-chapter="lesson">02 · Lección y Absolución</button>' +
      '<button type="button" role="tab" class="chapter-tab' +
      (state.activeChapter === 'share' ? ' is-active' : '') +
      '" data-chapter="share">03 · Placa @flydotio</button>' +
      '</nav>' +
      // Chapter 1: Evidence
      '<div class="chapter-panel" data-panel="evidence"' +
      (state.activeChapter !== 'evidence' ? ' hidden' : '') +
      '>' +
      '<div class="evidence-grid">' +
      '<div class="ev-box"><span class="ev-label">Repositorio</span><div class="ev-value mono">' +
      escapeHtml(ex.evidence.repo) +
      '</div></div>' +
      '<div class="ev-box"><span class="ev-label">Commit SHA verificable</span><div class="ev-value mono">' +
      escapeHtml(ex.evidence.shortSha) +
      '<button type="button" id="btn-copy-sha" class="mini-copy-btn">Copiar SHA</button>' +
      (commitHref
        ? '<a class="ev-link" href="' + escapeHtml(commitHref) + '" target="_blank" rel="noopener noreferrer">Ver en GitHub ↗</a>'
        : '') +
      '</div></div>' +
      '<div class="ev-box"><span class="ev-label">Fecha y reloj local del autor</span><div class="ev-value mono">' +
      escapeHtml(ex.evidence.localTime || ex.evidence.date) +
      ' · ' +
      escapeHtml(String(ex.evidence.date || '').slice(0, 10)) +
      '</div></div>' +
      '<div class="ev-box"><span class="ev-label">Autor / Índice de vergüenza</span><div class="ev-value mono">' +
      escapeHtml(ex.evidence.author) +
      ' · ' +
      escapeHtml(ex.shameScore) +
      '/100</div></div>' +
      '</div>' +
      '<div class="ev-box"><span class="ev-label">Mensaje del commit</span><div class="ev-value mono">' +
      formatRedactedExcerpt(ex.evidence.subject) +
      '</div></div>' +
      (filesHtml
        ? '<div><span class="ev-label">Archivos afectados</span><div class="file-pill-row">' + filesHtml + '</div></div>'
        : '') +
      '<div><span class="ev-label">' +
      (isVault ? 'Extracto censurado en origen (cero secretos expuestos)' : 'Extracto forense') +
      '</span><pre class="code-block">' +
      formatRedactedExcerpt(ex.evidence.excerpt) +
      '</pre></div>' +
      relatedHtml +
      '</div>' +
      // Chapter 2: Lesson & Interactive Absolution
      '<div class="chapter-panel" data-panel="lesson"' +
      (state.activeChapter !== 'lesson' ? ' hidden' : '') +
      '>' +
      '<h3 class="lesson-title">' +
      escapeHtml(lesson.title || 'Lección de ingeniería') +
      '</h3>' +
      '<p class="lesson-copy">' +
      escapeHtml(lesson.summary || '') +
      '</p>' +
      '<p class="lesson-copy">' +
      escapeHtml(lesson.whyItMatters || '') +
      '</p>' +
      (lesson.guardrail
        ? '<div class="guardrail-box"><strong>Guardrail preventivo:</strong> ' +
          escapeHtml(lesson.guardrail) +
          '</div>'
        : '') +
      (commandsHtml
        ? '<div><span class="ev-label">Comandos sugeridos</span><div style="display:flex;flex-direction:column;gap:6px">' +
          commandsHtml +
          '</div></div>'
        : '') +
      '<div><span class="ev-label">Checklist de absolución (marca todo para absolver esta vitrina)</span>' +
      '<div class="checklist-stack">' +
      checklistHtml +
      '</div></div>' +
      '<div class="action-row">' +
      '<button type="button" id="stage-download-plan" class="dock-btn dock-btn-primary">↓ Descargar plan-de-remediacion.md</button>' +
      '</div>' +
      '</div>' +
      // Chapter 3: Shareable @flydotio Postcard
      '<div class="chapter-panel" data-panel="share"' +
      (state.activeChapter !== 'share' ? ' hidden' : '') +
      '>' +
      '<div class="postcard-preview">' +
      postcardSvg +
      '</div>' +
      '<label class="ev-label" for="share-text-box">Texto listo para publicar (100% libre de secretos)</label>' +
      '<textarea id="share-text-box" class="share-textarea" readonly>' +
      escapeHtml(shareSnippet) +
      '</textarea>' +
      '<div class="action-row">' +
      '<button type="button" id="btn-copy-share" class="dock-btn dock-btn-primary">Copiar texto @flydotio</button>' +
      '<button type="button" id="btn-download-svg" class="dock-btn">↓ Descargar placa-' +
      escapeHtml(ex.catalogNumber) +
      '.svg</button>' +
      '</div>' +
      '</div>' +
      '</section>';

    bindStageEvents(ex);
    syncAudioDeckUI();
  }

  function bindStageEvents(ex) {
    // Wing piece switcher
    document.querySelectorAll('[data-switch-exhibit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openExhibitModal(btn.getAttribute('data-switch-exhibit'), state.activeChapter);
      });
    });

    // Chapter tabs
    document.querySelectorAll('.chapter-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var ch = tab.getAttribute('data-chapter');
        state.activeChapter = ch;
        document.querySelectorAll('.chapter-tab').forEach(function (t) {
          t.classList.toggle('is-active', t.getAttribute('data-chapter') === ch);
        });
        document.querySelectorAll('.chapter-panel').forEach(function (p) {
          p.hidden = p.getAttribute('data-panel') !== ch;
        });
      });
    });

    // Copy SHA
    var copyShaBtn = document.getElementById('btn-copy-sha');
    if (copyShaBtn) {
      copyShaBtn.addEventListener('click', function () {
        copyText(ex.evidence.sha, 'SHA completo copiado');
      });
    }

    // Copy remediation commands
    var cmds = (ex.lesson && ex.lesson.commands) || [];
    document.querySelectorAll('[data-copy-cmd]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-copy-cmd'));
        if (cmds[idx]) copyText(cmds[idx], 'Comando copiado');
      });
    });

    // Interactive Absolution checklist
    document.querySelectorAll('[data-check-id]').forEach(function (box) {
      box.addEventListener('change', function () {
        var checkId = box.getAttribute('data-check-id');
        if (!state.absolvedMap[ex.id]) state.absolvedMap[ex.id] = {};
        state.absolvedMap[ex.id][checkId] = Boolean(box.checked);
        writeStorage(STORAGE_ABSOLVED, state.absolvedMap);
        box.closest('.check-item').classList.toggle('is-checked', Boolean(box.checked));
        var nowAbsolved = isExhibitAbsolved(ex);
        if (nowAbsolved) {
          showToast('✓ Pieza ' + ex.catalogNumber + ' absuelta y sellada en la galería');
        }
        renderExhibitStage(ex);
        updateCounters();
        renderVitrines();
      });
    });

    // Download Markdown plan
    var dlPlan = document.getElementById('stage-download-plan');
    if (dlPlan) dlPlan.addEventListener('click', exportRemediationMarkdown);

    // Share snippet & SVG postcard
    var copyShareBtn = document.getElementById('btn-copy-share');
    if (copyShareBtn) {
      copyShareBtn.addEventListener('click', function () {
        copyText(buildShareSnippet(ex), 'Texto para @flydotio copiado');
      });
    }

    var dlSvgBtn = document.getElementById('btn-download-svg');
    if (dlSvgBtn) {
      dlSvgBtn.addEventListener('click', function () {
        downloadFile(
          'placa-' + ex.catalogNumber + '.svg',
          buildPostcardSvg(ex),
          'image/svg+xml;charset=utf-8',
        );
        showToast('Placa SVG descargada');
      });
    }

    // Audio deck play/pause & speed
    var playBtn = document.getElementById('stage-audio-play');
    if (playBtn && global.MuseoAudio) {
      playBtn.addEventListener('click', function () {
        var cur = state.audioState;
        if (cur && cur.exhibitId === ex.id && cur.status === 'playing') {
          global.MuseoAudio.pause();
        } else if (cur && cur.exhibitId === ex.id && cur.status === 'paused') {
          global.MuseoAudio.resume();
        } else {
          global.MuseoAudio.play(ex, { chime: true });
        }
      });
    }

    var speedBtn = document.getElementById('stage-audio-speed');
    if (speedBtn && global.MuseoAudio) {
      speedBtn.addEventListener('click', function () {
        var curRate = (state.audioState && state.audioState.rate) || 1;
        var nextRate = curRate >= 1.2 ? 1.0 : 1.25;
        global.MuseoAudio.setRate(nextRate);
        speedBtn.textContent = nextRate.toFixed(nextRate === 1 ? 1 : 2) + 'x';
      });
    }
  }

  function stepModalExhibit(delta) {
    var exhibits = (state.report && state.report.exhibits) || [];
    if (!exhibits.length || !state.openExhibitId) return;
    var idx = exhibits.findIndex(function (e) { return e.id === state.openExhibitId; });
    if (idx < 0) return;
    var nextIdx = (idx + delta + exhibits.length) % exhibits.length;
    openExhibitModal(exhibits[nextIdx].id, state.activeChapter);
  }

  // ---------------------------------------------------------------------------
  // Audio Deck & Autopilot Night Tour Synchronization (S3, S9.1)
  // ---------------------------------------------------------------------------

  function syncAudioDeckUI() {
    var st = state.audioState;
    var deck = document.getElementById('stage-audio-deck');
    if (deck && state.openExhibitId && st && st.exhibitId === state.openExhibitId) {
      var playing = st.status === 'playing';
      deck.classList.toggle('is-playing', playing);
      var playBtn = document.getElementById('stage-audio-play');
      if (playBtn) {
        playBtn.textContent = playing ? '❚❚ Pausar' : st.status === 'paused' ? '▶ Reanudar' : '▶ Escuchar audioguía';
      }
      var fill = document.getElementById('stage-audio-fill');
      if (fill) fill.style.width = Math.round((st.progress || 0) * 100) + '%';
      var timeEl = document.getElementById('stage-audio-time');
      if (timeEl && global.MuseoAudio) {
        timeEl.textContent =
          global.MuseoAudio.formatTime(st.elapsed || 0) +
          ' / ' +
          global.MuseoAudio.formatTime(st.duration || 20);
      }
      var scriptBox = document.getElementById('stage-audio-script');
      if (scriptBox && Array.isArray(st.sentences) && st.sentences.length) {
        scriptBox.innerHTML = st.sentences
          .map(function (sentence, i) {
            return i === st.activeSentenceIndex && (playing || st.status === 'paused')
              ? '<span class="sentence-active">' + escapeHtml(sentence) + '</span>'
              : escapeHtml(sentence);
          })
          .join(' ');
      }
    }

    // Sync Autopilot Tour Floating Bar
    if (state.tourActive && st) {
      var tFill = document.getElementById('tour-progress-fill');
      if (tFill) tFill.style.width = Math.round((st.progress || 0) * 100) + '%';
      var tTime = document.getElementById('tour-time');
      if (tTime && global.MuseoAudio) {
        tTime.textContent =
          global.MuseoAudio.formatTime(st.elapsed || 0) +
          ' / ' +
          global.MuseoAudio.formatTime(st.duration || 20);
      }
      var tSub = document.getElementById('tour-subtitle');
      if (tSub && Array.isArray(st.sentences) && st.sentences.length) {
        tSub.textContent = st.sentences[st.activeSentenceIndex] || st.script || '';
      }
      var tPause = document.getElementById('tour-pause');
      if (tPause) {
        tPause.textContent = st.status === 'paused' ? 'Reanudar' : 'Pausar';
      }
    }
  }

  function startAutopilotTour() {
    var exhibits = (state.report && state.report.exhibits) || [];
    if (!exhibits.length) return;
    closeAllModals();
    state.tourActive = true;
    state.tourOrder = exhibits.slice();
    state.tourIndex = 0;

    var bar = document.getElementById('tour-bar');
    if (bar) bar.hidden = false;
    var btn = document.getElementById('btn-tour-toggle');
    if (btn) btn.setAttribute('aria-pressed', 'true');
    var lbl = document.getElementById('tour-btn-label');
    if (lbl) lbl.textContent = 'DETENER VISITA';

    playTourStep(0);
  }

  function playTourStep(index) {
    if (!state.tourActive || !state.tourOrder.length) return;
    state.tourIndex = (index + state.tourOrder.length) % state.tourOrder.length;
    var ex = state.tourOrder[state.tourIndex];
    var wings = (state.report && state.report.wings) || [];
    var wingIdx = wings.findIndex(function (w) { return w.id === ex.wing; });

    state.visitedWings[ex.wing] = true;
    writeStorage(STORAGE_VISITED, state.visitedWings);

    if (global.MuseoScene) global.MuseoScene.setSpotlight(wingIdx);
    updateCounters();
    renderVitrines();
    resetWhisper();

    var stepEl = document.getElementById('tour-step-count');
    if (stepEl) stepEl.textContent = state.tourIndex + 1 + ' / ' + state.tourOrder.length;
    var titleEl = document.getElementById('tour-piece-title');
    if (titleEl) titleEl.textContent = ex.catalogNumber + ' · ' + ex.title;
    var subEl = document.getElementById('tour-subtitle');
    if (subEl) subEl.textContent = (ex.audioguide && ex.audioguide.script) || ex.curatorNote || '';

    if (global.MuseoAudio) {
      global.MuseoAudio.play(ex, {
        chime: true,
        onEnd: function () {
          if (!state.tourActive) return;
          if (state.tourIndex + 1 < state.tourOrder.length) {
            playTourStep(state.tourIndex + 1);
          } else {
            stopAutopilotTour();
            showToast('Visita Guiada completada · Gracias por recorrer el Museo');
          }
        },
      });
    }
  }

  function stopAutopilotTour() {
    state.tourActive = false;
    if (global.MuseoAudio) global.MuseoAudio.stop();
    if (global.MuseoScene) global.MuseoScene.setSpotlight(-1);
    var bar = document.getElementById('tour-bar');
    if (bar) bar.hidden = true;
    var btn = document.getElementById('btn-tour-toggle');
    if (btn) btn.setAttribute('aria-pressed', 'false');
    var lbl = document.getElementById('tour-btn-label');
    if (lbl) lbl.textContent = 'VISITA GUIADA';
    renderVitrines();
    resetWhisper();
  }

  // ---------------------------------------------------------------------------
  // Modal 2: Spotlight Hybrid Search (S5)
  // ---------------------------------------------------------------------------

  function openSearchModal() {
    openModal('search-modal');
    runSearch();
    var input = document.getElementById('search-input');
    if (input) {
      input.focus();
      input.select();
    }
  }

  function runSearch() {
    if (!state.report) return;
    var q = state.searchQuery.trim();
    var sev = state.searchSeverity !== 'all' ? state.searchSeverity : undefined;

    if (state.serverLive && (q || sev)) {
      var params = new URLSearchParams();
      if (q) params.set('q', q);
      if (sev) params.set('severity', sev);
      if (state.selectedHour !== null) params.set('hour', String(state.selectedHour));
      fetch('/api/search?' + params.toString())
        .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
        .then(function (data) {
          state.searchModeLabel = data.mode === 'hybrid-pinecone' ? 'PINECONE HÍBRIDO' : 'API LOCAL';
          renderSearchResults((data.results || []).map(function (item) { return item.exhibit || item; }));
        })
        .catch(function () {
          runLocalSearch(q, sev);
        });
      return;
    }
    runLocalSearch(q, sev);
  }

  function runLocalSearch(q, sev) {
    state.searchModeLabel = 'ÍNDICE LOCAL';
    var exhibits = (state.report && state.report.exhibits) || [];
    var items;
    if (global.MuseoSearch && typeof global.MuseoSearch.search === 'function') {
      var res = global.MuseoSearch.search(exhibits, {
        q: q,
        severity: sev,
        hour: state.selectedHour !== null ? state.selectedHour : undefined,
      });
      items = (res.results || []).map(function (r) { return r.exhibit; });
    } else {
      items = exhibits;
    }
    renderSearchResults(items);
  }

  function renderSearchResults(items) {
    var filtered = items.filter(function (ex) {
      if (state.searchStatus === 'absolved') return isExhibitAbsolved(ex);
      if (state.searchStatus === 'pending') return !isExhibitAbsolved(ex);
      return true;
    });

    var badge = document.getElementById('search-engine-badge');
    if (badge) badge.textContent = state.searchModeLabel;

    var summary = document.getElementById('search-summary');
    if (summary) {
      summary.textContent =
        filtered.length + ' pieza(s) encontrada(s)' + (state.searchQuery ? ' para «' + state.searchQuery + '»' : '');
    }

    var list = document.getElementById('search-results');
    if (!list) return;
    if (!filtered.length) {
      list.innerHTML =
        '<p class="search-summary">Sin coincidencias. Prueba palabras como «secreto», «3am», «revert», «fix» o «final».</p>';
      return;
    }

    list.innerHTML = filtered
      .map(function (ex) {
        var wing = getWingMeta(ex.wing);
        var abs = isExhibitAbsolved(ex);
        return (
          '<button type="button" class="search-result-btn" data-open-exhibit="' +
          escapeHtml(ex.id) +
          '">' +
          '<div>' +
          '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
          '<span class="pill pill-brass">' +
          escapeHtml(ex.catalogNumber) +
          '</span>' +
          '<span class="pill pill-' +
          escapeHtml(ex.severity) +
          '">' +
          escapeHtml(ex.severity) +
          '</span>' +
          (abs ? '<span class="pill pill-absolved">✓ Absuelta</span>' : '') +
          '</div>' +
          '<h3 class="search-result-title">' +
          escapeHtml(ex.title) +
          '</h3>' +
          '<p class="search-result-sub">Sala ' +
          escapeHtml(wing.roman) +
          ' · ' +
          escapeHtml(ex.evidence.repo) +
          '@' +
          escapeHtml(ex.evidence.shortSha) +
          '</p>' +
          '</div>' +
          '<span class="mono" style="color:var(--brass-bright);font-size:12px">Abrir →</span>' +
          '</button>'
        );
      })
      .join('');

    list.querySelectorAll('[data-open-exhibit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openExhibitModal(btn.getAttribute('data-open-exhibit'), 'evidence');
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Modal 3: 24h Circadian Seismograph SVG (S9.3)
  // ---------------------------------------------------------------------------

  function openClockModal() {
    renderSeismograph();
    openModal('clock-modal');
  }

  function setHourFilter(hour) {
    state.selectedHour = hour;
    renderFilterBanner();
    renderVitrines();
    renderSeismograph();
    if (hour !== null) {
      showToast('Filtrando vitrinas por franja ' + String(hour).padStart(2, '0') + ':00');
    }
  }

  function renderSeismograph() {
    var mount = document.getElementById('seismograph-mount');
    if (!mount || !state.report) return;
    var stats = state.report.stats || {};
    var allHours = Array.isArray(stats.hourlyAllCommits) && stats.hourlyAllCommits.length === 24
      ? stats.hourlyAllCommits
      : stats.byHour || Array.from({ length: 24 }, function () { return 0; });
    var maxVal = Math.max(1, Math.max.apply(null, allHours));

    var cx = 180;
    var cy = 180;
    var innerR = 54;
    var maxBar = 78;
    var labelR = 152;

    var parts = [
      '<svg viewBox="0 0 360 360" role="img" aria-label="Sismógrafo circadiano de 24 horas">',
      '<circle cx="180" cy="180" r="144" fill="#0b0d16" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>',
      '<circle cx="180" cy="180" r="102" fill="none" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 4"/>',
      '<circle cx="180" cy="180" r="54" fill="#111422" stroke="rgba(225,168,82,0.34)" stroke-width="1.2"/>',
    ];

    // Highlight cursed Madrugada wedge (01:00 to 05:30)
    var a1 = ((1 / 24) * 360 - 90) * (Math.PI / 180);
    var a2 = ((5.7 / 24) * 360 - 90) * (Math.PI / 180);
    var wx1 = (cx + Math.cos(a1) * 142).toFixed(1);
    var wy1 = (cy + Math.sin(a1) * 142).toFixed(1);
    var wx2 = (cx + Math.cos(a2) * 142).toFixed(1);
    var wy2 = (cy + Math.sin(a2) * 142).toFixed(1);
    parts.push(
      '<path d="M180 180 L' +
        wx1 +
        ' ' +
        wy1 +
        ' A142 142 0 0 1 ' +
        wx2 +
        ' ' +
        wy2 +
        ' Z" fill="rgba(228,82,78,0.12)" stroke="rgba(228,82,78,0.28)" stroke-width="1"/>',
    );

    for (var h = 0; h < 24; h += 1) {
      var angle = ((h / 24) * 360 - 90) * (Math.PI / 180);
      var count = allHours[h] || 0;
      var barLen = count > 0 ? 14 + (count / maxVal) * (maxBar - 14) : 6;
      var isNight = h >= 1 && h <= 5;
      var isSelected = state.selectedHour === h;

      var x1 = (cx + Math.cos(angle) * (innerR + 4)).toFixed(1);
      var y1 = (cy + Math.sin(angle) * (innerR + 4)).toFixed(1);
      var x2 = (cx + Math.cos(angle) * (innerR + 4 + barLen)).toFixed(1);
      var y2 = (cy + Math.sin(angle) * (innerR + 4 + barLen)).toFixed(1);
      var lx = (cx + Math.cos(angle) * labelR).toFixed(1);
      var ly = (cy + Math.sin(angle) * labelR + 3.5).toFixed(1);

      var strokeColor = isSelected
        ? '#44c485'
        : isNight
          ? count > 0 ? '#e4524e' : 'rgba(228,82,78,0.34)'
          : count > 0 ? '#e1a852' : 'rgba(255,255,255,0.16)';

      parts.push(
        '<g class="seismo-hour-hit" data-hour="' +
          h +
          '" tabindex="0" role="button" aria-label="Hora ' +
          String(h).padStart(2, '0') +
          ':00, ' +
          count +
          ' commit(s)">' +
          '<line class="seismo-bar" x1="' +
          x1 +
          '" y1="' +
          y1 +
          '" x2="' +
          x2 +
          '" y2="' +
          y2 +
          '" stroke="' +
          strokeColor +
          '" stroke-width="' +
          (count > 0 ? '7.5' : '3') +
          '" stroke-linecap="round"/>' +
          (h % 2 === 0 || isSelected
            ? '<text x="' +
              lx +
              '" y="' +
              ly +
              '" text-anchor="middle" fill="' +
              (isSelected ? '#44c485' : isNight ? '#ff9c98' : '#96a0b4') +
              '" font-family="monospace" font-size="10" font-weight="700">' +
              String(h).padStart(2, '0') +
              '</text>'
            : '') +
          '</g>',
      );
    }

    parts.push(
      '<text x="180" y="176" text-anchor="middle" fill="#f4efe4" font-family="monospace" font-size="15" font-weight="800">' +
        (state.selectedHour !== null ? String(state.selectedHour).padStart(2, '0') + ':00' : '24H') +
        '</text>',
      '<text x="180" y="194" text-anchor="middle" fill="#9ca5b8" font-family="monospace" font-size="9.5">' +
        escapeXml((stats.totalCommitsAudited || 0) + ' COMMITS') +
        '</text>',
      '</svg>',
    );

    mount.innerHTML = parts.join('');
    mount.querySelectorAll('[data-hour]').forEach(function (node) {
      var hVal = Number(node.getAttribute('data-hour'));
      node.addEventListener('click', function () {
        setHourFilter(state.selectedHour === hVal ? null : hVal);
        closeAllModals();
      });
    });

    var clearBtn = document.getElementById('btn-clear-hour');
    if (clearBtn) clearBtn.hidden = state.selectedHour === null;
  }

  // ---------------------------------------------------------------------------
  // Modal 4: Zero-Trust Sprite Provenance & Nightly Rounds (S6, S9.5)
  // ---------------------------------------------------------------------------

  function openProvenanceModal() {
    var body = document.getElementById('provenance-body');
    var r = state.report;
    if (!body || !r) return;

    var prov = r.provenance || {};
    var connectors = Object.values(r.connectors || {});
    var rounds = r.rounds || [];

    var connHtml = connectors
      .map(function (c) {
        var isConn = c.status === 'connected';
        return (
          '<div class="connector-card">' +
          '<div class="connector-head">' +
          '<span class="connector-name">' +
          escapeHtml(c.provider) +
          '</span>' +
          '<span class="pill ' +
          (isConn ? 'pill-absolved' : '') +
          '">' +
          escapeHtml(c.status) +
          '</span>' +
          '</div>' +
          '<div class="mono" style="font-size:11px;color:var(--brass-bright);margin-bottom:4px">' +
          escapeHtml(c.gatewayBaseUrl || 'Sin gateway activo (degradación local)') +
          '</div>' +
          '<div style="font-size:12px;color:var(--text-dim)">' +
          escapeHtml(c.detail || '') +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    var roundsHtml = rounds
      .slice()
      .reverse()
      .map(function (rd) {
        return (
          '<div class="round-card">' +
          '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
          '<strong class="mono" style="color:var(--brass-bright)">' +
          escapeHtml(rd.roundId) +
          ' · ' +
          escapeHtml(String(rd.timestamp || '').slice(0, 19).replace('T', ' ')) +
          '</strong>' +
          '<span class="mono" style="font-size:11px;color:var(--text-dim)">+' +
          escapeHtml(rd.newExhibits) +
          ' nueva(s) · ' +
          escapeHtml(rd.totalExhibitsAfter) +
          ' en catálogo</span>' +
          '</div>' +
          '<p style="margin:6px 0 4px;font-size:13px;color:var(--text)">' +
          escapeHtml(rd.note || '') +
          '</p>' +
          '<div class="mono" style="font-size:11px;color:var(--text-muted)">Conectores: ' +
          escapeHtml((rd.connectorsUsed || []).join(', ') || 'local') +
          (rd.boxArchive && rd.boxArchive.sha256
            ? ' · SHA-256 archivo: ' + escapeHtml(rd.boxArchive.sha256.slice(0, 16)) + '…'
            : '') +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    body.innerHTML =
      '<div class="prov-guarantees">' +
      '<div class="prov-card"><strong>✓ Cero credenciales en disco</strong><span>Las llaves viven exclusivamente en el gateway externo de Fly.io Sprites.</span></div>' +
      '<div class="prov-card"><strong>✓ Gateway exclusivo</strong><span class="mono">' +
      escapeHtml(prov.gatewayHost || 'http://sprite.internal/v1/gateway/*') +
      '</span></div>' +
      '<div class="prov-card"><strong>✓ GitHub solo lectura (GET)</strong><span>Nunca modifica, clona ni hace push a tus repositorios.</span></div>' +
      '<div class="prov-card"><strong>✓ Censura previa al guardado</strong><span>' +
      escapeHtml(prov.secretsRedactedBeforePersist || 0) +
      ' secreto(s) redactado(s) antes de persistir, narrar o archivar.</span></div>' +
      '</div>' +
      '<div class="ev-box"><span class="ev-label">Recibo criptográfico del catálogo (receipt.json SHA-256)</span>' +
      '<div class="ev-value mono">' +
      escapeHtml(r.receiptSha256 || '—') +
      '</div></div>' +
      '<h3 class="prov-section-title">Conectores de Sprites 2</h3>' +
      '<div class="connector-grid">' +
      connHtml +
      '</div>' +
      '<h3 class="prov-section-title">Bitácora de Rondas Nocturnas (' +
      rounds.length +
      ')</h3>' +
      '<div class="round-timeline">' +
      roundsHtml +
      '</div>';

    openModal('provenance-modal');
  }

  // ---------------------------------------------------------------------------
  // Shareable @flydotio Postcard & Markdown Remediation Export (S9.4, S9.6)
  // ---------------------------------------------------------------------------

  function buildShareSnippet(ex) {
    var wing = getWingMeta(ex.wing);
    var safeTitle = ex.wing === 'boveda-censurada' ? 'Secreto detectado y censurado en origen' : ex.title;
    return (
      '🏛️ El Museo de los Horrores · ' +
      ex.catalogNumber +
      ' (Sala ' +
      wing.roman +
      ': ' +
      wing.title +
      ')\n' +
      'Pieza: «' +
      safeTitle +
      '»\n' +
      'Evidencia: ' +
      ex.evidence.repo +
      '@' +
      ex.evidence.shortSha +
      '\n' +
      'Lección: ' +
      ((ex.lesson && ex.lesson.title) || 'Buenas prácticas Git') +
      '\n' +
      'Curado por mi agente personal en un Fly.io Sprite (cero tokens en disco) para @flydotio #FlyHackmas'
    );
  }

  function buildPostcardSvg(ex) {
    var wing = getWingMeta(ex.wing);
    var isVault = ex.wing === 'boveda-censurada';
    var title = (isVault ? 'Bóveda sellada: dato sensible censurado' : ex.title || '').slice(0, 56);
    var lesson = ((ex.lesson && ex.lesson.title) || '').slice(0, 72);
    var accent = isVault ? '#e4524e' : '#e1a852';

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 520" role="img" aria-label="Placa compartible del museo">' +
      '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#0a0c16"/><stop offset="100%" stop-color="#151828"/>' +
      '</linearGradient></defs>' +
      '<rect width="960" height="520" fill="url(#bg)"/>' +
      '<rect x="28" y="28" width="904" height="464" rx="18" fill="none" stroke="' +
      accent +
      '" stroke-width="2.5" opacity="0.72"/>' +
      '<text x="64" y="88" fill="' +
      accent +
      '" font-family="monospace" font-size="18" font-weight="700" letter-spacing="3">EL MUSEO DE LOS HORRORES · ' +
      escapeXml(ex.catalogNumber) +
      ' · SALA ' +
      escapeXml(wing.roman) +
      '</text>' +
      '<text x="64" y="138" fill="#a8b0bf" font-family="monospace" font-size="20">' +
      escapeXml(wing.title) +
      '</text>' +
      '<text x="64" y="218" fill="#f4efe4" font-family="Georgia, serif" font-size="38" font-weight="700">' +
      escapeXml(title) +
      '</text>' +
      '<rect x="64" y="264" width="832" height="84" rx="12" fill="#090b12" stroke="rgba(255,255,255,0.12)"/>' +
      '<text x="88" y="300" fill="' +
      accent +
      '" font-family="monospace" font-size="18" font-weight="700">EVIDENCIA VERIFICABLE: ' +
      escapeXml(ex.evidence.repo + '@' + ex.evidence.shortSha) +
      '</text>' +
      '<text x="88" y="330" fill="#d4d9e4" font-family="monospace" font-size="16">Lección: ' +
      escapeXml(lesson) +
      '</text>' +
      '<text x="64" y="444" fill="#9ca5b8" font-family="monospace" font-size="16">Fly.io Sprite · Cero tokens en disco · Censurado en origen</text>' +
      '<text x="896" y="444" text-anchor="end" fill="' +
      accent +
      '" font-family="monospace" font-size="18" font-weight="700">@flydotio · #FlyHackmas</text>' +
      '</svg>'
    );
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportRemediationMarkdown() {
    var r = state.report;
    if (!r) return;
    var lines = [
      '# Plan de Remediación — El Museo de los Horrores',
      '',
      '- **Origen:** ' + r.source + ' (`' + r.owner + '`)',
      '- **Recibo SHA-256:** `' + r.receiptSha256 + '`',
      '- **Progreso de absolución:** ' + countAbsolvedExhibits() + '/' + r.exhibits.length + ' piezas',
      '',
    ];

    r.exhibits.forEach(function (ex) {
      var wing = getWingMeta(ex.wing);
      var abs = isExhibitAbsolved(ex);
      var checks = state.absolvedMap[ex.id] || {};
      lines.push(
        '## ' + ex.catalogNumber + ' · ' + ex.title + ' (' + (abs ? 'ABSUELTA' : 'En exhibición') + ')',
        '',
        '- **Vitrina:** Sala ' + wing.roman + ' — ' + wing.title,
        '- **Evidencia:** `' + ex.evidence.repo + '@' + ex.evidence.sha + '` (' + ex.evidence.date + ')',
        '- **Lección:** ' + ((ex.lesson && ex.lesson.title) || ''),
        '',
      );
      if (ex.lesson && ex.lesson.commands && ex.lesson.commands.length) {
        lines.push('```sh');
        ex.lesson.commands.forEach(function (cmd) { lines.push(cmd); });
        lines.push('```', '');
      }
      if (ex.lesson && ex.lesson.checklist) {
        ex.lesson.checklist.forEach(function (item) {
          lines.push('- [' + (checks[item.id] ? 'x' : ' ') + '] ' + item.text);
        });
        lines.push('');
      }
    });

    downloadFile('plan-de-remediacion.md', lines.join('\n'), 'text/markdown;charset=utf-8');
    showToast('Descargado plan-de-remediacion.md');
  }

  // ---------------------------------------------------------------------------
  // Sweater Mode Toggle (S9.2)
  // ---------------------------------------------------------------------------

  function applySweaterMode(enabled) {
    state.sweaterMode = Boolean(enabled);
    document.body.classList.toggle('sweater-mode', state.sweaterMode);
    var btn = document.getElementById('btn-sweater-toggle');
    if (btn) btn.setAttribute('aria-pressed', state.sweaterMode ? 'true' : 'false');
    if (global.MuseoScene) global.MuseoScene.setSweaterMode(state.sweaterMode);
    writeStorage(STORAGE_SWEATER, state.sweaterMode);
    renderHall();
  }

  // ---------------------------------------------------------------------------
  // Global Event Wiring & Initialization
  // ---------------------------------------------------------------------------

  function bindGlobalEvents() {
    var tourBtn = document.getElementById('btn-tour-toggle');
    if (tourBtn) {
      tourBtn.addEventListener('click', function () {
        if (state.tourActive) stopAutopilotTour();
        else startAutopilotTour();
      });
    }

    var searchBtn = document.getElementById('btn-open-search');
    if (searchBtn) searchBtn.addEventListener('click', openSearchModal);

    var clockBtn = document.getElementById('btn-open-clock');
    if (clockBtn) clockBtn.addEventListener('click', openClockModal);

    var provBtn = document.getElementById('btn-open-provenance');
    if (provBtn) provBtn.addEventListener('click', openProvenanceModal);

    var exportBtn = document.getElementById('btn-export-plan');
    if (exportBtn) exportBtn.addEventListener('click', exportRemediationMarkdown);

    var sweaterBtn = document.getElementById('btn-sweater-toggle');
    if (sweaterBtn) {
      sweaterBtn.addEventListener('click', function () {
        applySweaterMode(!state.sweaterMode);
        showToast(state.sweaterMode ? '🧶 Modo Suéter Feo activado' : 'Modo Galería Nocturna restaurado');
      });
    }

    var clearHourBtn = document.getElementById('btn-clear-hour');
    if (clearHourBtn) {
      clearHourBtn.addEventListener('click', function () {
        setHourFilter(null);
      });
    }

    // Modal close buttons & backdrop click
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', closeAllModals);
    });
    document.querySelectorAll('.modal-backdrop').forEach(function (backdrop) {
      backdrop.addEventListener('click', function (ev) {
        if (ev.target === backdrop) closeAllModals();
      });
    });

    // Stage prev/next
    var prevBtn = document.getElementById('stage-prev');
    if (prevBtn) prevBtn.addEventListener('click', function () { stepModalExhibit(-1); });
    var nextBtn = document.getElementById('stage-next');
    if (nextBtn) nextBtn.addEventListener('click', function () { stepModalExhibit(1); });

    // Tour controls
    var tPrev = document.getElementById('tour-prev');
    if (tPrev) tPrev.addEventListener('click', function () { playTourStep(state.tourIndex - 1); });
    var tNext = document.getElementById('tour-next');
    if (tNext) tNext.addEventListener('click', function () { playTourStep(state.tourIndex + 1); });
    var tStop = document.getElementById('tour-stop');
    if (tStop) tStop.addEventListener('click', stopAutopilotTour);
    var tOpen = document.getElementById('tour-open-current');
    if (tOpen) {
      tOpen.addEventListener('click', function () {
        var cur = state.tourOrder[state.tourIndex];
        if (cur) openExhibitModal(cur.id, 'evidence');
      });
    }
    var tPause = document.getElementById('tour-pause');
    if (tPause && global.MuseoAudio) {
      tPause.addEventListener('click', function () {
        if (state.audioState && state.audioState.status === 'paused') global.MuseoAudio.resume();
        else global.MuseoAudio.pause();
      });
    }

    // Search input & filter pills
    var searchInput = document.getElementById('search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.searchQuery = searchInput.value;
        runSearch();
      });
    }
    document.querySelectorAll('[data-severity]').forEach(function (pill) {
      pill.addEventListener('click', function () {
        state.searchSeverity = pill.getAttribute('data-severity');
        document.querySelectorAll('[data-severity]').forEach(function (p) {
          p.classList.toggle('is-active', p === pill);
        });
        runSearch();
      });
    });
    document.querySelectorAll('[data-status]').forEach(function (pill) {
      pill.addEventListener('click', function () {
        state.searchStatus = pill.getAttribute('data-status');
        document.querySelectorAll('[data-status]').forEach(function (p) {
          p.classList.toggle('is-active', p === pill);
        });
        runSearch();
      });
    });

    // Keyboard shortcuts: / for search, Esc to close modals, Left/Right inside stage
    document.addEventListener('keydown', function (ev) {
      var tag = (ev.target && ev.target.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA';

      if (ev.key === 'Escape') {
        closeAllModals();
        return;
      }
      if (ev.key === '/' && !typing) {
        ev.preventDefault();
        openSearchModal();
        return;
      }
      if (state.openExhibitId && !typing) {
        if (ev.key === 'ArrowLeft') stepModalExhibit(-1);
        else if (ev.key === 'ArrowRight') stepModalExhibit(1);
      }
    });
  }

  function loadMuseumData() {
    var fallback = global.__MUSEO_DATA__ || null;
    var isHttp = global.location && (global.location.protocol === 'http:' || global.location.protocol === 'https:');
    if (!isHttp) {
      return Promise.resolve({ report: fallback, serverLive: false });
    }
    return fetch('/api/museum')
      .then(function (res) { return res.ok ? res.json() : Promise.reject(); })
      .then(function (data) { return { report: data, serverLive: true }; })
      .catch(function () { return { report: fallback, serverLive: false }; });
  }

  function boot() {
    state.absolvedMap = readStorage(STORAGE_ABSOLVED, {});
    state.visitedWings = readStorage(STORAGE_VISITED, {});
    state.sweaterMode = Boolean(readStorage(STORAGE_SWEATER, false));

    var canvasEl = document.getElementById('hall-canvas');
    if (canvasEl && global.MuseoScene) {
      global.MuseoScene.init(canvasEl);
    }

    if (global.MuseoAudio && typeof global.MuseoAudio.subscribe === 'function') {
      global.MuseoAudio.subscribe(function (audioSt) {
        state.audioState = audioSt;
        syncAudioDeckUI();
      });
    }

    bindGlobalEvents();

    loadMuseumData().then(function (loaded) {
      state.report = loaded.report;
      state.serverLive = loaded.serverLive;
      applySweaterMode(state.sweaterMode);
      renderHall();
    });
  }

  global.MuseoApp = {
    escapeHtml: escapeHtml,
    escapeXml: escapeXml,
    safeGitHubUrl: safeGitHubUrl,
    boot: boot,
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
