/* ==========================================================================
   El Museo de los Horrores — Handcrafted Christmas Gifts Gallery Controller
   6 Pixel-Art Wrapped Gifts Under the Tree · Cream Holiday Postcard Dialog
   240x140 Pixel Dioramas · Audioguide + Autopilot Tour · 24h Clock · Zero-Trust
   Zero external dependencies · Classic IIFE (works over file:// and HTTP)
   ========================================================================== */
(function (global) {
  'use strict';

  var STORAGE_ABSOLVED = 'museo-absolved-v1';
  var STORAGE_OPENED = 'museo-opened-gifts-v1';
  var STORAGE_SWEATER = 'museo-sweater-mode-v1';

  var SHORT_GIFT_LABELS = {
    'gran-commit-unico': '01 MONOLITO',
    'fix-eterno': '02 FIX ETERNO',
    'archivo-inmortal': '03 FINAL_V2',
    'madrugada-panico': '04 03:42 AM',
    'borrar-y-pegar': '05 REVERT',
    'boveda-censurada': '06 BÓVEDA',
  };

  var state = {
    report: null,
    serverLive: false,
    openedWings: {},
    absolvedMap: {},
    sweaterMode: false,
    selectedHour: null,
    openExhibitId: null,
    activeStep: 'audio', // 'audio' | 'evidence' | 'lesson'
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
  // Strict XSS & URL Safety Helpers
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
  // Safe Persistence & Clipboard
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
      if (global.localStorage) global.localStorage.setItem(key, JSON.stringify(value));
    } catch (_err) {}
  }

  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.hidden = true;
    }, 2600);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(
        function () { showToast(okMsg || 'Copiado'); },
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
      showToast(okMsg || 'Copiado');
    } catch (_err) {
      showToast('No se pudo copiar automáticamente');
    }
  }

  // ---------------------------------------------------------------------------
  // Data Helpers
  // ---------------------------------------------------------------------------

  function extractHour(iso) {
    if (typeof iso !== 'string') return null;
    var m = iso.match(/T(\d{2}):/);
    return m ? Number(m[1]) : null;
  }

  function isExhibitAbsolved(exhibit) {
    var list = (exhibit && exhibit.lesson && exhibit.lesson.checklist) || [];
    if (!list.length) return false;
    var saved = state.absolvedMap[exhibit.id] || {};
    return list.every(function (item) { return Boolean(saved[item.id]); });
  }

  function countAbsolvedExhibits() {
    var list = (state.report && state.report.exhibits) || [];
    return list.filter(isExhibitAbsolved).length;
  }

  function getExhibitsForWing(wingId) {
    var list = (state.report && state.report.exhibits) || [];
    return list.filter(function (ex) {
      if (ex.wing !== wingId) return false;
      if (state.selectedHour !== null) {
        return extractHour(ex.evidence && ex.evidence.date) === state.selectedHour;
      }
      return true;
    });
  }

  function getExhibitById(id) {
    var list = (state.report && state.report.exhibits) || [];
    return list.find(function (e) { return e.id === id; }) || null;
  }

  function getWingMeta(wingId) {
    var wings = (state.report && state.report.wings) || [];
    return wings.find(function (w) { return w.id === wingId; }) || { id: wingId, roman: '?', title: wingId };
  }

  // ---------------------------------------------------------------------------
  // Render Main Christmas Scene & 6 Pixel Wrapped Gifts
  // ---------------------------------------------------------------------------

  function renderWorld() {
    var r = state.report;
    if (!r) return;

    var sourceNames = {
      demo: 'DEMO REPRODUCIBLE',
      local: 'REPOS LOCALES',
      github: 'FLY.IO SPRITE · GITHUB',
    };
    var srcEl = document.getElementById('source-label');
    if (srcEl) srcEl.textContent = sourceNames[r.source] || String(r.source || '').toUpperCase();

    var introEl = document.getElementById('intro-line');
    if (introEl) {
      introEl.textContent = state.sweaterMode
        ? 'Edición Suéter Feo: abre un suéter tejido y absuelve tus peores commits.'
        : 'Desenvuelve tus commits más vergonzosos de GitHub bajo el árbol.';
    }

    updateCounters();
    renderFilterBanner();
    renderGifts();
  }

  function updateCounters() {
    var r = state.report;
    if (!r) return;
    var wings = r.wings || [];
    var openedCount = wings.filter(function (w) { return Boolean(state.openedWings[w.id]); }).length;
    var totalEx = (r.exhibits || []).length;
    var absCount = countAbsolvedExhibits();

    var oEl = document.getElementById('opened-counter');
    if (oEl) {
      oEl.textContent =
        openedCount + '/' + wings.length + (state.sweaterMode ? ' SUÉTERES ABIERTOS' : ' REGALOS ABIERTOS');
    }
    var aEl = document.getElementById('absolved-counter');
    if (aEl) aEl.textContent = absCount + '/' + totalEx + ' ABSUELTAS';
  }

  function renderFilterBanner() {
    var el = document.getElementById('active-filter-banner');
    if (!el) return;
    if (state.selectedHour === null) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    el.innerHTML =
      '<span>FILTRO HORARIO: ' +
      escapeHtml(String(state.selectedHour).padStart(2, '0') + ':00') +
      '</span><button type="button" id="banner-clear-hour">VER TODOS</button>';
    var btn = document.getElementById('banner-clear-hour');
    if (btn) btn.addEventListener('click', function () { setHourFilter(null); });
  }

  function renderGifts() {
    var container = document.getElementById('gifts');
    if (!container || !state.report) return;
    var wings = state.report.wings || [];
    var tourEx = state.tourActive ? state.tourOrder[state.tourIndex] : null;
    var tourWingId = tourEx ? tourEx.wing : null;

    container.innerHTML = wings
      .map(function (wing, idx) {
        var list = getExhibitsForWing(wing.id);
        var count = list.length;
        var isOpened = Boolean(state.openedWings[wing.id]);
        var allAbsolved = count > 0 && list.every(isExhibitAbsolved);
        var isSpot = tourWingId === wing.id;
        var isDim = (tourWingId && !isSpot) || (state.selectedHour !== null && count === 0);

        var cls = ['gift'];
        if (isOpened) cls.push('opened');
        if (allAbsolved) cls.push('absolved');
        if (isSpot) cls.push('is-spotlight');
        if (isDim) cls.push('is-dimmed');

        var boxSymbol = wing.id === 'boveda-censurada' ? '#gift-vault' : '#gift-box';
        var shortTag = SHORT_GIFT_LABELS[wing.id] || wing.title.toUpperCase().slice(0, 12);

        return (
          '<button type="button" class="' +
          cls.join(' ') +
          '" data-wing="' +
          escapeHtml(wing.id) +
          '" data-idx="' +
          idx +
          '" aria-label="Abrir regalo: ' +
          escapeHtml(wing.title) +
          ' (' +
          count +
          ' pieza' +
          (count === 1 ? '' : 's') +
          ')">' +
          '<svg class="box" aria-hidden="true"><use href="' +
          boxSymbol +
          '"/></svg>' +
          '<svg class="knit" aria-hidden="true"><use href="#jumper"/></svg>' +
          '<span class="gift-tag">' +
          escapeHtml(shortTag) +
          '</span>' +
          '<span class="gift-count">' +
          (count === 1 ? '1 PIEZA' : count + ' PIEZAS') +
          '</span>' +
          '</button>'
        );
      })
      .join('');

    container.querySelectorAll('.gift').forEach(function (btn) {
      var wingId = btn.getAttribute('data-wing');
      btn.addEventListener('mouseenter', function () { updateHintForWing(wingId); });
      btn.addEventListener('focus', function () { updateHintForWing(wingId); });
      btn.addEventListener('mouseleave', resetHint);
      btn.addEventListener('click', function () {
        var list = getExhibitsForWing(wingId);
        if (!list.length) {
          showToast('Sin piezas en este regalo para la hora seleccionada.');
          return;
        }
        openExhibitDialog(list[0].id, 'audio');
      });
    });
  }

  function updateHintForWing(wingId) {
    var el = document.getElementById('hint');
    if (!el) return;
    var wing = getWingMeta(wingId);
    var list = getExhibitsForWing(wingId);
    if (!list.length) {
      el.textContent = wing.title.toUpperCase() + ' — SIN HALLAZGOS EN ESTA HORA';
      return;
    }
    var ex = list[0];
    el.textContent =
      'DESENVOLVER ' +
      ex.catalogNumber +
      ' · ' +
      wing.title.toUpperCase() +
      ' (' +
      ex.evidence.repo +
      '@' +
      ex.evidence.shortSha +
      ')';
  }

  function resetHint() {
    var el = document.getElementById('hint');
    if (!el) return;
    if (state.tourActive && state.tourOrder[state.tourIndex]) {
      var cur = state.tourOrder[state.tourIndex];
      el.textContent = 'VISITA GUIADA · ' + cur.catalogNumber + ' — ' + cur.title.toUpperCase();
      return;
    }
    el.textContent = state.sweaterMode
      ? 'ELIGE UN SUÉTER PARA ABRIR SU VITRINA'
      : 'ELIGE UN REGALO PARA ABRIR SU VITRINA';
  }

  // ---------------------------------------------------------------------------
  // Native <dialog> Helpers
  // ---------------------------------------------------------------------------

  function closeDialogById(id) {
    var dlg = document.getElementById(id);
    if (dlg && dlg.open) dlg.close();
    if (id === 'exhibit-dialog') state.openExhibitId = null;
  }

  function closeAllDialogs() {
    ['exhibit-dialog', 'search-dialog', 'clock-dialog', 'provenance-dialog'].forEach(closeDialogById);
  }

  function openDialogById(id) {
    closeAllDialogs();
    var dlg = document.getElementById(id);
    if (!dlg) return;
    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  // ---------------------------------------------------------------------------
  // Dialog 1: Unwrapped Gift Storybook (Cream Postcard + 3-Step Pixel Stage)
  // ---------------------------------------------------------------------------

  function openExhibitDialog(exhibitId, step) {
    var ex = getExhibitById(exhibitId);
    if (!ex) return;
    state.openExhibitId = ex.id;
    state.activeStep = step || 'audio';
    state.openedWings[ex.wing] = true;
    writeStorage(STORAGE_OPENED, state.openedWings);

    renderExhibitDialog(ex);
    openDialogById('exhibit-dialog');
    updateCounters();
    renderGifts();
  }

  function renderExhibitDialog(ex) {
    var wing = getWingMeta(ex.wing);
    var wingExhibits = getExhibitsForWing(ex.wing);
    var absolved = isExhibitAbsolved(ex);
    var isVault = ex.wing === 'boveda-censurada';

    var parcelNum = document.getElementById('dialog-parcel-num');
    if (parcelNum) parcelNum.textContent = ex.catalogNumber + ' · ' + String(ex.severity || '').toUpperCase();
    var wingTag = document.getElementById('dialog-wing-tag');
    if (wingTag) wingTag.textContent = 'SALA ' + wing.roman + ' · ' + wing.title.toUpperCase();
    var srcTag = document.getElementById('dialog-source-tag');
    if (srcTag) srcTag.textContent = ex.evidence.repo + '@' + ex.evidence.shortSha;

    // Wing multi-piece tabs (if wing has > 1 exhibit)
    var pieceTabs = '';
    if (wingExhibits.length > 1) {
      pieceTabs =
        '<div class="piece-tabs" role="group" aria-label="Piezas en este regalo">' +
        wingExhibits
          .map(function (item) {
            return (
              '<button type="button" class="piece-tab' +
              (item.id === ex.id ? ' is-active' : '') +
              '" data-switch-ex="' +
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

    var commitHref = safeGitHubUrl(ex.evidence && ex.evidence.commitUrl);
    var ag = ex.audioguide || {};
    var durStr = global.MuseoAudio ? global.MuseoAudio.formatTime(ag.estimatedSeconds || 20) : '00:20';
    var audioLabel = ag.file ? 'DEEPGRAM AURA-2' : 'VOZ NAVEGADOR';
    var voices = global.MuseoAudio && typeof global.MuseoAudio.getVoices === 'function' ? global.MuseoAudio.getVoices() : [];
    var currentVoicePref = (state.audioState && state.audioState.selectedVoice) || (global.MuseoAudio && global.MuseoAudio.getState().selectedVoice) || 'auto';
    var voiceOptionsHtml =
      '<option value="auto"' +
      (currentVoicePref === 'auto' ? ' selected' : '') +
      '>Voz automática (mejor neural)</option>' +
      '<option value="silent"' +
      (currentVoicePref === 'silent' ? ' selected' : '') +
      '>Solo subtítulos (sin voz robótica)</option>' +
      voices
        .map(function (v) {
          var badge = v.natural ? '★ ' : '';
          return (
            '<option value="' +
            escapeHtml(v.id) +
            '"' +
            (currentVoicePref === v.id ? ' selected' : '') +
            '>' +
            escapeHtml(badge + v.name + ' (' + v.lang + ')') +
            '</option>'
          );
        })
        .join('');

    var filesHtml = ((ex.evidence && ex.evidence.files) || [])
      .map(function (f) { return '<span class="file-chip">' + escapeHtml(f) + '</span>'; })
      .join('');

    var relatedHtml = '';
    if (ex.evidence && Array.isArray(ex.evidence.relatedCommits) && ex.evidence.relatedCommits.length) {
      relatedHtml =
        '<ul class="related-list">' +
        ex.evidence.relatedCommits
          .map(function (rc) {
            var rcHref = safeGitHubUrl(rc.commitUrl);
            return (
              '<li><strong style="color:var(--gold)">' +
              escapeHtml(rc.shortSha) +
              '</strong><span>' +
              escapeHtml(rc.subject) +
              '</span>' +
              (rcHref
                ? '<a href="' + escapeHtml(rcHref) + '" target="_blank" rel="noopener noreferrer" style="color:var(--mint)">GitHub ↗</a>'
                : '') +
              '</li>'
            );
          })
          .join('') +
        '</ul>';
    }

    var lesson = ex.lesson || {};
    var savedChecks = state.absolvedMap[ex.id] || {};
    var cmdsHtml = (lesson.commands || [])
      .map(function (cmd, i) {
        return (
          '<div class="cmd-line"><code>' +
          escapeHtml(cmd) +
          '</code><button type="button" class="mini-btn" data-copy-cmd="' +
          i +
          '">COPIAR</button></div>'
        );
      })
      .join('');

    var checksHtml = (lesson.checklist || [])
      .map(function (item) {
        var done = Boolean(savedChecks[item.id]);
        return (
          '<label class="check-row' +
          (done ? ' is-done' : '') +
          '"><input type="checkbox" data-check-id="' +
          escapeHtml(item.id) +
          '"' +
          (done ? ' checked' : '') +
          '/><span>' +
          escapeHtml(item.text) +
          '</span></label>'
        );
      })
      .join('');

    var shareSnippet = buildShareSnippet(ex);
    var postcardSvg = buildPostcardSvg(ex);

    var body = document.getElementById('dialog-body');
    if (!body) return;

    body.innerHTML =
      // LEFT COLUMN: Cream Holiday Postcard & Origin
      '<section class="letter">' +
      '<div class="repo-label">' +
      escapeHtml(ex.evidence.repo) +
      '</div>' +
      '<h2 id="dialog-title">' +
      escapeHtml(ex.title) +
      '</h2>' +
      pieceTabs +
      '<div class="journey-card' +
      (isVault ? ' is-vault' : '') +
      '">' +
      '<div class="postmark"><span>' +
      escapeHtml(isVault ? 'BÓVEDA CENSURADA' : 'NOTA DEL CURADOR') +
      '</span><time>' +
      escapeHtml(ex.evidence.localTime || String(ex.evidence.date || '').slice(0, 10)) +
      '</time></div>' +
      '<blockquote>' +
      escapeHtml(ex.curatorNote) +
      '</blockquote>' +
      '<div class="signature"><span>— ' +
      escapeHtml(ex.evidence.author) +
      '</span><code>' +
      escapeHtml(String(ex.evidence.date || '').slice(0, 10)) +
      '</code></div>' +
      '</div>' +
      '<div class="origin-line"><span>Commit:</span><code>' +
      escapeHtml(ex.evidence.shortSha) +
      '</code><button type="button" id="btn-copy-sha" class="mini-btn">COPIAR SHA</button>' +
      (commitHref
        ? '<a href="' + escapeHtml(commitHref) + '" target="_blank" rel="noopener noreferrer">Ver en GitHub ↗</a>'
        : '') +
      '</div>' +
      (absolved
        ? '<span class="stamp-badge">✓ PIEZA ABSUELTA</span>'
        : isVault
          ? '<span class="stamp-badge is-critica">CENSURADO EN ORIGEN · 0 SECRETOS EXPUESTOS</span>'
          : '') +
      '</section>' +
      // RIGHT COLUMN: Tactile 3-Step Exhibit Stage
      '<section class="arcade-panel" aria-label="Inspección del regalo">' +
      '<nav class="timeline" aria-label="Pasos de inspección">' +
      '<button type="button" data-step="audio" aria-pressed="' +
      (state.activeStep === 'audio' ? 'true' : 'false') +
      '">01 <span>Audioguía</span></button>' +
      '<button type="button" data-step="evidence" aria-pressed="' +
      (state.activeStep === 'evidence' ? 'true' : 'false') +
      '">02 <span>Evidencia</span></button>' +
      '<button type="button" data-step="lesson" aria-pressed="' +
      (state.activeStep === 'lesson' ? 'true' : 'false') +
      '">03 <span>Lección</span></button>' +
      '</nav>' +
      // Step 1: Pixel Diorama + Audioguide
      '<div class="step-panel" data-panel="audio"' +
      (state.activeStep !== 'audio' ? ' hidden' : '') +
      '>' +
      '<div class="diorama-frame"><canvas id="exhibit-canvas" width="240" height="140" aria-hidden="true"></canvas></div>' +
      '<div class="audio-box">' +
      '<div class="audio-row">' +
      '<button type="button" id="stage-audio-play" class="audio-play">▶ ESCUCHAR AUDIOGUÍA</button>' +
      '<button type="button" id="stage-audio-speed" class="audio-speed">1.0x</button>' +
      '<span id="stage-audio-time" class="muted-mono">00:00 / ' +
      escapeHtml(durStr) +
      '</span>' +
      '<span class="audio-tag">' +
      escapeHtml(audioLabel) +
      '</span>' +
      '</div>' +
      '<div class="audio-track"><div id="stage-audio-fill" class="audio-fill"></div></div>' +
      (!ag.file
        ? '<div class="voice-picker-row"><label for="stage-audio-voice" class="muted-mono">VOZ:</label>' +
          '<select id="stage-audio-voice" class="voice-select">' +
          voiceOptionsHtml +
          '</select></div>' +
          '<p class="voice-hint">En modo offline escuchas la voz local del navegador (en Edge/Chrome busca voces ★ Natural/Google, o elige «Solo subtítulos»). En Fly.io Sprite usa Deepgram Aura-2 en MP3.</p>'
        : '') +
      '<p id="stage-audio-script" class="audio-script">' +
      escapeHtml(ag.script || '') +
      '</p>' +
      '</div>' +
      '</div>' +
      // Step 2: Verifiable Evidence
      '<div class="step-panel" data-panel="evidence"' +
      (state.activeStep !== 'evidence' ? ' hidden' : '') +
      '>' +
      '<div class="kv-grid">' +
      '<div class="kv-cell"><span>Mensaje del commit</span><strong>' +
      formatRedactedExcerpt(ex.evidence.subject) +
      '</strong></div>' +
      '<div class="kv-cell"><span>Reloj local / Vergüenza</span><strong>' +
      escapeHtml(ex.evidence.localTime || ex.evidence.date) +
      ' · ' +
      escapeHtml(ex.shameScore) +
      '/100</strong></div>' +
      '</div>' +
      (filesHtml ? '<div class="files-wrap">' + filesHtml + '</div>' : '') +
      '<pre class="code-receipt">' +
      formatRedactedExcerpt(ex.evidence.excerpt) +
      '</pre>' +
      relatedHtml +
      '</div>' +
      // Step 3: Engineering Lesson + Absolution + @flydotio Postcard
      '<div class="step-panel" data-panel="lesson"' +
      (state.activeStep !== 'lesson' ? ' hidden' : '') +
      '>' +
      '<h3 class="lesson-h3">' +
      escapeHtml(lesson.title || 'Lección de ingeniería') +
      '</h3>' +
      '<p class="dialog-copy">' +
      escapeHtml(lesson.summary || '') +
      ' ' +
      escapeHtml(lesson.whyItMatters || '') +
      '</p>' +
      (lesson.guardrail
        ? '<div class="guardrail-note"><strong>Guardrail:</strong> ' +
          escapeHtml(lesson.guardrail) +
          '</div>'
        : '') +
      cmdsHtml +
      '<div class="check-list">' +
      checksHtml +
      '</div>' +
      '<details class="share-details"><summary>Placa compartible para @flydotio (SVG + texto)</summary>' +
      '<div class="share-body">' +
      postcardSvg +
      '<textarea readonly>' +
      escapeHtml(shareSnippet) +
      '</textarea>' +
      '<div class="audio-row">' +
      '<button type="button" id="btn-copy-share" class="flat-btn">COPIAR TEXTO @FLYDOTIO</button>' +
      '<button type="button" id="btn-download-svg" class="flat-btn">DESCARGAR PLACA .SVG</button>' +
      '</div></div></details>' +
      '</div>' +
      // Footer Walk Controls
      '<div class="story-controls">' +
      '<button type="button" id="dialog-prev">← Pieza anterior</button>' +
      '<button type="button" id="dialog-next">Siguiente pieza →</button>' +
      '</div>' +
      '</section>';

    // Paint the bespoke 240x140 pixel-art diorama right onto #exhibit-canvas
    var dioCanvas = document.getElementById('exhibit-canvas');
    if (dioCanvas && global.MuseoScene && typeof global.MuseoScene.paintExhibitDiorama === 'function') {
      global.MuseoScene.paintExhibitDiorama(dioCanvas, ex.wing, ex);
    }

    bindExhibitDialogEvents(ex);
    syncAudioUI();
  }

  function bindExhibitDialogEvents(ex) {
    document.querySelectorAll('[data-switch-ex]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openExhibitDialog(btn.getAttribute('data-switch-ex'), state.activeStep);
      });
    });

    document.querySelectorAll('[data-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var step = btn.getAttribute('data-step');
        state.activeStep = step;
        document.querySelectorAll('[data-step]').forEach(function (b) {
          b.setAttribute('aria-pressed', b.getAttribute('data-step') === step ? 'true' : 'false');
        });
        document.querySelectorAll('[data-panel]').forEach(function (p) {
          p.hidden = p.getAttribute('data-panel') !== step;
        });
      });
    });

    var copySha = document.getElementById('btn-copy-sha');
    if (copySha) copySha.addEventListener('click', function () { copyText(ex.evidence.sha, 'SHA completo copiado'); });

    var cmds = (ex.lesson && ex.lesson.commands) || [];
    document.querySelectorAll('[data-copy-cmd]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-copy-cmd'));
        if (cmds[i]) copyText(cmds[i], 'Comando copiado');
      });
    });

    document.querySelectorAll('[data-check-id]').forEach(function (box) {
      box.addEventListener('change', function () {
        var cid = box.getAttribute('data-check-id');
        if (!state.absolvedMap[ex.id]) state.absolvedMap[ex.id] = {};
        state.absolvedMap[ex.id][cid] = Boolean(box.checked);
        writeStorage(STORAGE_ABSOLVED, state.absolvedMap);
        if (isExhibitAbsolved(ex)) {
          showToast('✓ Pieza ' + ex.catalogNumber + ' absuelta bajo el árbol');
        }
        renderExhibitDialog(ex);
        updateCounters();
        renderGifts();
      });
    });

    var playBtn = document.getElementById('stage-audio-play');
    if (playBtn && global.MuseoAudio) {
      playBtn.addEventListener('click', function () {
        var cur = state.audioState;
        if (cur && cur.exhibitId === ex.id && cur.status === 'playing') global.MuseoAudio.pause();
        else if (cur && cur.exhibitId === ex.id && cur.status === 'paused') global.MuseoAudio.resume();
        else global.MuseoAudio.play(ex, { chime: true });
      });
    }

    var speedBtn = document.getElementById('stage-audio-speed');
    if (speedBtn && global.MuseoAudio) {
      speedBtn.addEventListener('click', function () {
        var curRate = (state.audioState && state.audioState.rate) || 1;
        var next = curRate >= 1.2 ? 1.0 : 1.25;
        global.MuseoAudio.setRate(next);
        speedBtn.textContent = next.toFixed(next === 1 ? 1 : 2) + 'x';
      });
    }

    var voiceSelect = document.getElementById('stage-audio-voice');
    if (voiceSelect && global.MuseoAudio && typeof global.MuseoAudio.setVoice === 'function') {
      voiceSelect.addEventListener('change', function () {
        global.MuseoAudio.setVoice(voiceSelect.value);
        showToast(
          voiceSelect.value === 'silent'
            ? 'Modo solo subtítulos activado'
            : 'Voz de audioguía actualizada',
        );
      });
    }

    var copyShare = document.getElementById('btn-copy-share');
    if (copyShare) copyShare.addEventListener('click', function () { copyText(buildShareSnippet(ex), 'Texto @flydotio copiado'); });

    var dlSvg = document.getElementById('btn-download-svg');
    if (dlSvg) {
      dlSvg.addEventListener('click', function () {
        downloadFile('placa-' + ex.catalogNumber + '.svg', buildPostcardSvg(ex), 'image/svg+xml;charset=utf-8');
        showToast('Placa SVG descargada');
      });
    }

    var prevBtn = document.getElementById('dialog-prev');
    if (prevBtn) prevBtn.addEventListener('click', function () { stepDialogExhibit(-1); });
    var nextBtn = document.getElementById('dialog-next');
    if (nextBtn) nextBtn.addEventListener('click', function () { stepDialogExhibit(1); });
  }

  function stepDialogExhibit(delta) {
    var list = (state.report && state.report.exhibits) || [];
    if (!list.length || !state.openExhibitId) return;
    var idx = list.findIndex(function (e) { return e.id === state.openExhibitId; });
    if (idx < 0) return;
    openExhibitDialog(list[(idx + delta + list.length) % list.length].id, state.activeStep);
  }

  // ---------------------------------------------------------------------------
  // Audioguide Sync & Autopilot Night Tour (S3, S9.1)
  // ---------------------------------------------------------------------------

  function syncAudioUI() {
    var st = state.audioState;
    if (!st) return;

    if (state.openExhibitId && st.exhibitId === state.openExhibitId) {
      var playBtn = document.getElementById('stage-audio-play');
      if (playBtn) {
        playBtn.textContent =
          st.status === 'playing'
            ? '❚❚ PAUSAR AUDIOGUÍA'
            : st.status === 'paused'
              ? '▶ REANUDAR'
              : '▶ ESCUCHAR AUDIOGUÍA';
      }
      var fill = document.getElementById('stage-audio-fill');
      if (fill) fill.style.width = Math.round((st.progress || 0) * 100) + '%';
      var tEl = document.getElementById('stage-audio-time');
      if (tEl && global.MuseoAudio) {
        tEl.textContent =
          global.MuseoAudio.formatTime(st.elapsed || 0) + ' / ' + global.MuseoAudio.formatTime(st.duration || 20);
      }
      var scriptEl = document.getElementById('stage-audio-script');
      if (scriptEl && Array.isArray(st.sentences) && st.sentences.length) {
        scriptEl.innerHTML = st.sentences
          .map(function (sentence, i) {
            return i === st.activeSentenceIndex && (st.status === 'playing' || st.status === 'paused')
              ? '<span class="sentence-active">' + escapeHtml(sentence) + '</span>'
              : escapeHtml(sentence);
          })
          .join(' ');
      }
    }

    if (state.tourActive) {
      var tf = document.getElementById('tour-progress-fill');
      if (tf) tf.style.width = Math.round((st.progress || 0) * 100) + '%';
      var tt = document.getElementById('tour-time');
      if (tt && global.MuseoAudio) {
        tt.textContent =
          global.MuseoAudio.formatTime(st.elapsed || 0) + ' / ' + global.MuseoAudio.formatTime(st.duration || 20);
      }
      var ts = document.getElementById('tour-subtitle');
      if (ts && Array.isArray(st.sentences) && st.sentences.length) {
        ts.textContent = st.sentences[st.activeSentenceIndex] || st.script || '';
      }
      var tp = document.getElementById('tour-pause');
      if (tp) tp.textContent = st.status === 'paused' ? 'Reanudar' : 'Pausar';
    }
  }

  function startTour() {
    var list = (state.report && state.report.exhibits) || [];
    if (!list.length) return;
    closeAllDialogs();
    state.tourActive = true;
    state.tourOrder = list.slice();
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

    state.openedWings[ex.wing] = true;
    writeStorage(STORAGE_OPENED, state.openedWings);
    if (global.MuseoScene) global.MuseoScene.setSpotlight(wingIdx);

    updateCounters();
    renderGifts();
    resetHint();

    var sc = document.getElementById('tour-step-count');
    if (sc) sc.textContent = state.tourIndex + 1 + ' / ' + state.tourOrder.length;
    var pt = document.getElementById('tour-piece-title');
    if (pt) pt.textContent = ex.catalogNumber + ' · ' + ex.title;
    var sub = document.getElementById('tour-subtitle');
    if (sub) sub.textContent = (ex.audioguide && ex.audioguide.script) || ex.curatorNote || '';

    if (global.MuseoAudio) {
      global.MuseoAudio.play(ex, {
        chime: true,
        onEnd: function () {
          if (!state.tourActive) return;
          if (state.tourIndex + 1 < state.tourOrder.length) playTourStep(state.tourIndex + 1);
          else {
            stopTour();
            showToast('Visita guiada finalizada');
          }
        },
      });
    }
  }

  function stopTour() {
    state.tourActive = false;
    if (global.MuseoAudio) global.MuseoAudio.stop();
    if (global.MuseoScene) global.MuseoScene.setSpotlight(-1);
    var bar = document.getElementById('tour-bar');
    if (bar) bar.hidden = true;
    var btn = document.getElementById('btn-tour-toggle');
    if (btn) btn.setAttribute('aria-pressed', 'false');
    var lbl = document.getElementById('tour-btn-label');
    if (lbl) lbl.textContent = 'VISITA GUIADA';
    renderGifts();
    resetHint();
  }

  // ---------------------------------------------------------------------------
  // Dialog 2: Search Archive (S5)
  // ---------------------------------------------------------------------------

  function openSearchDialog() {
    openDialogById('search-dialog');
    runSearch();
    var inp = document.getElementById('search-input');
    if (inp) { inp.focus(); inp.select(); }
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
          renderSearchResults((data.results || []).map(function (x) { return x.exhibit || x; }));
        })
        .catch(function () { runLocalSearch(q, sev); });
      return;
    }
    runLocalSearch(q, sev);
  }

  function runLocalSearch(q, sev) {
    state.searchModeLabel = 'ÍNDICE LOCAL';
    var list = (state.report && state.report.exhibits) || [];
    var items =
      global.MuseoSearch && typeof global.MuseoSearch.search === 'function'
        ? (global.MuseoSearch.search(list, {
            q: q,
            severity: sev,
            hour: state.selectedHour !== null ? state.selectedHour : undefined,
          }).results || []).map(function (r) { return r.exhibit; })
        : list;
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
    var sum = document.getElementById('search-summary');
    if (sum) sum.textContent = filtered.length + ' pieza(s) encontrada(s)';

    var listEl = document.getElementById('search-results');
    if (!listEl) return;
    if (!filtered.length) {
      listEl.innerHTML = '<p class="muted-mono">Sin resultados. Prueba «secreto», «3am», «revert», «fix» o «final».</p>';
      return;
    }

    listEl.innerHTML = filtered
      .map(function (ex) {
        var wing = getWingMeta(ex.wing);
        return (
          '<button type="button" class="search-hit" data-open-ex="' +
          escapeHtml(ex.id) +
          '"><div><div class="muted-mono" style="color:var(--gold)">' +
          escapeHtml(ex.catalogNumber) +
          ' · ' +
          escapeHtml(wing.title) +
          ' · ' +
          escapeHtml(String(ex.severity).toUpperCase()) +
          (isExhibitAbsolved(ex) ? ' · ✓ ABSUELTA' : '') +
          '</div><strong style="font-size:15px">' +
          escapeHtml(ex.title) +
          '</strong><div class="muted-mono">' +
          escapeHtml(ex.evidence.repo + '@' + ex.evidence.shortSha) +
          '</div></div><span class="muted-mono" style="color:var(--mint)">ABRIR →</span></button>'
        );
      })
      .join('');

    listEl.querySelectorAll('[data-open-ex]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openExhibitDialog(btn.getAttribute('data-open-ex'), 'audio');
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Dialog 3: 24h Circadian Clock (S9.3)
  // ---------------------------------------------------------------------------

  function setHourFilter(hour) {
    state.selectedHour = hour;
    renderFilterBanner();
    renderGifts();
    renderClock();
    if (hour !== null) showToast('Filtrando regalos por hora ' + String(hour).padStart(2, '0') + ':00');
  }

  function renderClock() {
    var mount = document.getElementById('seismograph-mount');
    if (!mount || !state.report) return;
    var stats = state.report.stats || {};
    var hours =
      Array.isArray(stats.hourlyAllCommits) && stats.hourlyAllCommits.length === 24
        ? stats.hourlyAllCommits
        : stats.byHour || Array.from({ length: 24 }, function () { return 0; });
    var maxV = Math.max(1, Math.max.apply(null, hours));
    var cx = 170;
    var cy = 170;
    var innerR = 48;
    var maxBar = 74;
    var lblR = 142;

    var parts = [
      '<svg viewBox="0 0 340 340" role="img" aria-label="Reloj circadiano 24 horas">',
      '<circle cx="170" cy="170" r="136" fill="#091328" stroke="#476088" stroke-width="2"/>',
      '<circle cx="170" cy="170" r="48" fill="#122242" stroke="#ffda82" stroke-width="1.5"/>',
    ];

    var a1 = ((1 / 24) * 360 - 90) * (Math.PI / 180);
    var a2 = ((5.7 / 24) * 360 - 90) * (Math.PI / 180);
    parts.push(
      '<path d="M170 170 L' +
        (cx + Math.cos(a1) * 134).toFixed(1) +
        ' ' +
        (cy + Math.sin(a1) * 134).toFixed(1) +
        ' A134 134 0 0 1 ' +
        (cx + Math.cos(a2) * 134).toFixed(1) +
        ' ' +
        (cy + Math.sin(a2) * 134).toFixed(1) +
        ' Z" fill="#c93b4730" stroke="#ff7c7655"/>',
    );

    for (var h = 0; h < 24; h += 1) {
      var ang = ((h / 24) * 360 - 90) * (Math.PI / 180);
      var cnt = hours[h] || 0;
      var len = cnt > 0 ? 14 + (cnt / maxV) * (maxBar - 14) : 6;
      var night = h >= 1 && h <= 5;
      var sel = state.selectedHour === h;
      var stroke = sel ? '#96edd4' : night ? (cnt > 0 ? '#ff6961' : '#7b3944') : cnt > 0 ? '#ffda82' : '#354d75';
      parts.push(
        '<g class="seismo-hour-hit" data-hour="' +
          h +
          '" role="button" tabindex="0">' +
          '<line x1="' +
          (cx + Math.cos(ang) * (innerR + 4)).toFixed(1) +
          '" y1="' +
          (cy + Math.sin(ang) * (innerR + 4)).toFixed(1) +
          '" x2="' +
          (cx + Math.cos(ang) * (innerR + 4 + len)).toFixed(1) +
          '" y2="' +
          (cy + Math.sin(ang) * (innerR + 4 + len)).toFixed(1) +
          '" stroke="' +
          stroke +
          '" stroke-width="' +
          (cnt > 0 ? '7' : '3') +
          '"/>' +
          (h % 2 === 0 || sel
            ? '<text x="' +
              (cx + Math.cos(ang) * lblR).toFixed(1) +
              '" y="' +
              (cy + Math.sin(ang) * lblR + 3.5).toFixed(1) +
              '" text-anchor="middle" fill="' +
              (sel ? '#96edd4' : night ? '#ff9e90' : '#bdd0ec') +
              '" font-family="Consolas, monospace" font-size="10" font-weight="bold">' +
              String(h).padStart(2, '0') +
              '</text>'
            : '') +
          '</g>',
      );
    }

    parts.push(
      '<text x="170" y="168" text-anchor="middle" fill="#fff0d4" font-family="Consolas, monospace" font-size="14" font-weight="bold">' +
        (state.selectedHour !== null ? String(state.selectedHour).padStart(2, '0') + ':00' : '24H') +
        '</text>',
      '<text x="170" y="184" text-anchor="middle" fill="#bdd0ec" font-family="Consolas, monospace" font-size="9">' +
        escapeXml((stats.totalCommitsAudited || 0) + ' COMMITS') +
        '</text></svg>',
    );

    mount.innerHTML = parts.join('');
    mount.querySelectorAll('[data-hour]').forEach(function (node) {
      node.addEventListener('click', function () {
        var h = Number(node.getAttribute('data-hour'));
        setHourFilter(state.selectedHour === h ? null : h);
        closeDialogById('clock-dialog');
      });
    });

    var clr = document.getElementById('btn-clear-hour');
    if (clr) clr.hidden = state.selectedHour === null;
  }

  // ---------------------------------------------------------------------------
  // Dialog 4: Zero-Trust Sprite Provenance & Nightly Rounds (S6, S9.5)
  // ---------------------------------------------------------------------------

  function openProvenanceDialog() {
    var body = document.getElementById('provenance-body');
    var r = state.report;
    if (!body || !r) return;
    var prov = r.provenance || {};
    var connectors = Object.values(r.connectors || {});
    var rounds = r.rounds || [];

    body.innerHTML =
      '<h2 id="prov-title" class="dialog-h2">Trazabilidad Zero-Trust y Rondas Nocturnas</h2>' +
      '<div class="prov-grid">' +
      '<div class="prov-box"><strong>✓ Cero credenciales en el Sprite</strong><span>Los tokens viven exclusivamente en el gateway externo de Fly.io Sprites 2.</span></div>' +
      '<div class="prov-box"><strong>✓ Gateway estricto</strong><span>' +
      escapeHtml(prov.gatewayHost || 'http://sprite.internal/v1/gateway/*') +
      '</span></div>' +
      '<div class="prov-box"><strong>✓ GitHub solo lectura (GET)</strong><span>Nunca modifica, clona ni hace push a tus repositorios.</span></div>' +
      '<div class="prov-box"><strong>✓ Censura previa al guardado</strong><span>' +
      escapeHtml(prov.secretsRedactedBeforePersist || 0) +
      ' secreto(s) redactado(s) antes de persistir o narrar.</span></div>' +
      '</div>' +
      '<div class="kv-cell"><span>Recibo criptográfico (receipt.json SHA-256)</span><strong>' +
      escapeHtml(r.receiptSha256 || '—') +
      '</strong></div>' +
      '<h3 class="prov-h3">Conectores de Sprites 2</h3>' +
      '<div class="prov-grid">' +
      connectors
        .map(function (c) {
          return (
            '<div class="prov-box"><strong>' +
            escapeHtml(String(c.provider).toUpperCase() + ' · ' + c.status) +
            '</strong><span>' +
            escapeHtml(c.gatewayBaseUrl || c.detail || 'Offline / degradación local') +
            '</span></div>'
          );
        })
        .join('') +
      '</div>' +
      '<h3 class="prov-h3">Bitácora de Rondas Nocturnas (' +
      rounds.length +
      ')</h3>' +
      rounds
        .slice()
        .reverse()
        .map(function (rd) {
          return (
            '<div class="round-item"><strong style="color:var(--gold)">' +
            escapeHtml(rd.roundId + ' · ' + String(rd.timestamp || '').slice(0, 19).replace('T', ' ')) +
            '</strong><p class="dialog-copy" style="margin-top:4px">' +
            escapeHtml(rd.note || '') +
            '</p><div class="muted-mono" style="margin-top:4px">+' +
            escapeHtml(rd.newExhibits) +
            ' nueva(s) · Total: ' +
            escapeHtml(rd.totalExhibitsAfter) +
            ' · Conectores: ' +
            escapeHtml((rd.connectorsUsed || []).join(', ')) +
            '</div></div>'
          );
        })
        .join('');

    openDialogById('provenance-dialog');
  }

  // ---------------------------------------------------------------------------
  // Postcard & Remediation Export (S9.4, S9.6)
  // ---------------------------------------------------------------------------

  function buildShareSnippet(ex) {
    var wing = getWingMeta(ex.wing);
    var title = ex.wing === 'boveda-censurada' ? 'Secreto detectado y censurado en origen' : ex.title;
    return (
      'El Museo de los Horrores · ' +
      ex.catalogNumber +
      ' (Sala ' +
      wing.roman +
      ': ' +
      wing.title +
      ')\nPieza: «' +
      title +
      '»\nEvidencia: ' +
      ex.evidence.repo +
      '@' +
      ex.evidence.shortSha +
      '\nLección: ' +
      ((ex.lesson && ex.lesson.title) || 'Buenas prácticas Git') +
      '\nCurado en un Fly.io Sprite (cero tokens en disco) para @flydotio #FlyHackmas'
    );
  }

  function buildPostcardSvg(ex) {
    var wing = getWingMeta(ex.wing);
    var isVault = ex.wing === 'boveda-censurada';
    var title = (isVault ? 'Bóveda sellada: dato sensible censurado' : ex.title || '').slice(0, 56);
    var lesson = ((ex.lesson && ex.lesson.title) || '').slice(0, 72);
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 500" role="img" aria-label="Placa compartible">' +
      '<rect width="960" height="500" fill="#0d1a34"/>' +
      '<rect x="24" y="24" width="912" height="452" fill="#fff4d2" stroke="#536c94" stroke-width="4"/>' +
      '<rect x="24" y="24" width="912" height="14" fill="' +
      (isVault ? '#c93b47' : '#b04c42') +
      '"/>' +
      '<text x="64" y="96" fill="#8f3d31" font-family="Consolas, monospace" font-size="18" font-weight="bold">EL MUSEO DE LOS HORRORES · ' +
      escapeXml(ex.catalogNumber + ' · SALA ' + wing.roman) +
      '</text>' +
      '<text x="64" y="142" fill="#385879" font-family="Consolas, monospace" font-size="20" font-weight="bold">' +
      escapeXml(wing.title) +
      '</text>' +
      '<text x="64" y="220" fill="#1e2738" font-family="Georgia, serif" font-size="38" font-weight="bold">' +
      escapeXml(title) +
      '</text>' +
      '<rect x="64" y="264" width="832" height="92" fill="#10203d"/>' +
      '<text x="88" y="302" fill="#ffda82" font-family="Consolas, monospace" font-size="18" font-weight="bold">EVIDENCIA: ' +
      escapeXml(ex.evidence.repo + '@' + ex.evidence.shortSha) +
      '</text>' +
      '<text x="88" y="336" fill="#eff6ff" font-family="Consolas, monospace" font-size="16">Lección: ' +
      escapeXml(lesson) +
      '</text>' +
      '<text x="64" y="432" fill="#52627a" font-family="Consolas, monospace" font-size="16">Fly.io Sprite · Cero tokens en disco · Censurado en origen</text>' +
      '<text x="896" y="432" text-anchor="end" fill="#8f3d31" font-family="Consolas, monospace" font-size="18" font-weight="bold">@flydotio · #FlyHackmas</text>' +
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
      '- **Progreso:** ' + countAbsolvedExhibits() + '/' + r.exhibits.length + ' absueltas',
      '',
    ];
    r.exhibits.forEach(function (ex) {
      var wing = getWingMeta(ex.wing);
      var checks = state.absolvedMap[ex.id] || {};
      lines.push(
        '## ' + ex.catalogNumber + ' · ' + ex.title + ' (' + (isExhibitAbsolved(ex) ? 'ABSUELTA' : 'Pendiente') + ')',
        '',
        '- **Sala:** ' + wing.roman + ' — ' + wing.title,
        '- **Evidencia:** `' + ex.evidence.repo + '@' + ex.evidence.sha + '` (' + ex.evidence.date + ')',
        '',
      );
      if (ex.lesson && ex.lesson.commands && ex.lesson.commands.length) {
        lines.push('```sh');
        ex.lesson.commands.forEach(function (c) { lines.push(c); });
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
  // Sweater Mode & Global Wiring
  // ---------------------------------------------------------------------------

  function applySweaterMode(enabled) {
    state.sweaterMode = Boolean(enabled);
    document.body.classList.toggle('sweater-on', state.sweaterMode);
    var btn = document.getElementById('btn-sweater-toggle');
    if (btn) btn.setAttribute('aria-pressed', state.sweaterMode ? 'true' : 'false');
    if (global.MuseoScene) global.MuseoScene.setSweaterMode(state.sweaterMode);
    writeStorage(STORAGE_SWEATER, state.sweaterMode);
    renderWorld();
    resetHint();
  }

  function bindGlobalEvents() {
    var tourBtn = document.getElementById('btn-tour-toggle');
    if (tourBtn) {
      tourBtn.addEventListener('click', function () {
        if (state.tourActive) stopTour();
        else startTour();
      });
    }
    var sBtn = document.getElementById('btn-open-search');
    if (sBtn) sBtn.addEventListener('click', openSearchDialog);
    var cBtn = document.getElementById('btn-open-clock');
    if (cBtn) cBtn.addEventListener('click', function () { renderClock(); openDialogById('clock-dialog'); });
    var pBtn = document.getElementById('btn-open-provenance');
    if (pBtn) pBtn.addEventListener('click', openProvenanceDialog);
    var eBtn = document.getElementById('btn-export-plan');
    if (eBtn) eBtn.addEventListener('click', exportRemediationMarkdown);
    var swBtn = document.getElementById('btn-sweater-toggle');
    if (swBtn) {
      swBtn.addEventListener('click', function () {
        applySweaterMode(!state.sweaterMode);
        showToast(state.sweaterMode ? 'Modo Suéter Feo activado' : 'Modo Regalos bajo el árbol restaurado');
      });
    }

    var clrH = document.getElementById('btn-clear-hour');
    if (clrH) clrH.addEventListener('click', function () { setHourFilter(null); });

    document.querySelectorAll('[data-close-dialog]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeDialogById(btn.getAttribute('data-close-dialog'));
      });
    });

    // Backdrop click on native <dialog>
    document.querySelectorAll('dialog').forEach(function (dlg) {
      dlg.addEventListener('click', function (ev) {
        if (ev.target === dlg) dlg.close();
      });
    });

    // Tour buttons
    var tPrev = document.getElementById('tour-prev');
    if (tPrev) tPrev.addEventListener('click', function () { playTourStep(state.tourIndex - 1); });
    var tNext = document.getElementById('tour-next');
    if (tNext) tNext.addEventListener('click', function () { playTourStep(state.tourIndex + 1); });
    var tStop = document.getElementById('tour-stop');
    if (tStop) tStop.addEventListener('click', stopTour);
    var tOpen = document.getElementById('tour-open-current');
    if (tOpen) {
      tOpen.addEventListener('click', function () {
        var cur = state.tourOrder[state.tourIndex];
        if (cur) openExhibitDialog(cur.id, 'audio');
      });
    }
    var tPause = document.getElementById('tour-pause');
    if (tPause && global.MuseoAudio) {
      tPause.addEventListener('click', function () {
        if (state.audioState && state.audioState.status === 'paused') global.MuseoAudio.resume();
        else global.MuseoAudio.pause();
      });
    }

    // Search filters
    var sInp = document.getElementById('search-input');
    if (sInp) {
      sInp.addEventListener('input', function () {
        state.searchQuery = sInp.value;
        runSearch();
      });
    }
    document.querySelectorAll('[data-severity]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.searchSeverity = b.getAttribute('data-severity');
        document.querySelectorAll('[data-severity]').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        runSearch();
      });
    });
    document.querySelectorAll('[data-status]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.searchStatus = b.getAttribute('data-status');
        document.querySelectorAll('[data-status]').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        runSearch();
      });
    });

    document.addEventListener('keydown', function (ev) {
      var tag = (ev.target && ev.target.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA';
      if (ev.key === '/' && !typing) {
        ev.preventDefault();
        openSearchDialog();
      } else if (state.openExhibitId && !typing) {
        if (ev.key === 'ArrowLeft') stepDialogExhibit(-1);
        else if (ev.key === 'ArrowRight') stepDialogExhibit(1);
      }
    });
  }

  function loadMuseumData() {
    var fallback = global.__MUSEO_DATA__ || null;
    var isHttp = global.location && (global.location.protocol === 'http:' || global.location.protocol === 'https:');
    if (!isHttp) return Promise.resolve({ report: fallback, serverLive: false });
    return fetch('/api/museum')
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
      .then(function (d) { return { report: d, serverLive: true }; })
      .catch(function () { return { report: fallback, serverLive: false }; });
  }

  function boot() {
    state.absolvedMap = readStorage(STORAGE_ABSOLVED, {});
    state.openedWings = readStorage(STORAGE_OPENED, {});
    state.sweaterMode = Boolean(readStorage(STORAGE_SWEATER, false));

    var canvasEl = document.getElementById('hall-canvas');
    var marqueeEl = document.getElementById('marquee');
    if (global.MuseoScene) {
      global.MuseoScene.init(canvasEl, marqueeEl);
    }

    if (global.MuseoAudio && typeof global.MuseoAudio.subscribe === 'function') {
      global.MuseoAudio.subscribe(function (audioSt) {
        state.audioState = audioSt;
        syncAudioUI();
      });
    }

    bindGlobalEvents();

    loadMuseumData().then(function (loaded) {
      state.report = loaded.report;
      state.serverLive = loaded.serverLive;
      applySweaterMode(state.sweaterMode);
      renderWorld();
    });
  }

  global.MuseoApp = {
    escapeHtml: escapeHtml,
    escapeXml: escapeXml,
    safeGitHubUrl: safeGitHubUrl,
    boot: boot,
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
