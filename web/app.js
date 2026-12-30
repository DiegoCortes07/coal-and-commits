/* ==========================================================================
   El Museo de los Horrores — Interactive Festive Pixel Museum Controller
   Permanent warm holiday aesthetic with 6 wrapped gifts (no sweaters, no clock)
   Interactive sky/tree/moon FX, confetti, animated dioramas, quick dilemma quiz
   Zero external dependencies · Classic IIFE (works over file:// and HTTP)
   ========================================================================== */
(function (global) {
  'use strict';

  var STORAGE_ABSOLVED = 'museo-absolved-v1';
  var STORAGE_OPENED = 'museo-opened-gifts-v1';
  var STORAGE_QUIZ = 'museo-quiz-v1';

  var SHORT_GIFT_LABELS = {
    'gran-commit-unico': '01 MONOLITO',
    'fix-eterno': '02 FIX ETERNO',
    'archivo-inmortal': '03 FINAL_V2',
    'madrugada-panico': '04 03:42 AM',
    'borrar-y-pegar': '05 REVERT',
    'boveda-censurada': '06 BÓVEDA',
  };

  var TREE_QUIPS = [
    'El curador dice: cada commit absuelto hace brillar más la estrella del árbol.',
    'Dicen que si tocas la estrella 3 veces, tus próximos PRs pasan CI al primer intento.',
    'El Sprite patrulla tus repos en silencio, sin guardar ni una sola contraseña en disco.',
    '¿Un commit llamado "update" en Nochebuena? El museo nunca olvida.',
  ];

  var MOON_QUIPS = [
    'Pide un deseo: que nunca más despliegues a producción a las 03:42 AM.',
    'Estrella fugaz detectada: ideal para recordar que Git tiene ramas y no hace falta "final_v2".',
    'Bajo esta luna nacieron los mejores hotfixes… y las peores resacas de ingeniería.',
  ];

  var WING_DILEMMAS = {
    'gran-commit-unico': {
      question: 'Tienes 10 archivos modificados en 3 módulos distintos antes de cerrar el día. ¿Qué haces?',
      options: [
        { id: 'a', label: 'git add . && git commit -m "update"', correct: false, feedback: '¡Directo a la Sala I! Un monolito sin contexto hace imposible revisar o revertir.' },
        { id: 'b', label: 'Separar por intención con git add -p y Conventional Commits', correct: true, feedback: '¡Exacto! Commits atómicos hacen que git blame y los code reviews sean una delicia.' },
      ],
    },
    'fix-eterno': {
      question: 'Tu arreglo en producción falló dos veces seguidas en CI. ¿Cuál es el siguiente paso?',
      options: [
        { id: 'a', label: 'Empujar "fix3 ahora si" esperando que esta vez pase', correct: false, feedback: 'Así nacen las rachas eternas de la Sala II. El historial se vuelve ruido.' },
        { id: 'b', label: 'Reproducir local con un test RED→GREEN antes de hacer push', correct: true, feedback: '¡Bien! Un solo commit verificado vale por diez "otra vez".' },
      ],
    },
    'archivo-inmortal': {
      question: 'Necesitas guardar una versión anterior de hero.css por si hay que volver atrás.',
      options: [
        { id: 'a', label: 'Crear hero_old.css y hero_final_v2.css en el repo', correct: false, feedback: '¡Fantasma invocado! En 2 semanas nadie sabrá qué archivo importa la app.' },
        { id: 'b', label: 'Usar una rama o tag en Git y dejar un único hero.css', correct: true, feedback: '¡Correcto! Git ya guarda cada versión sin duplicar archivos muertos.' },
      ],
    },
    'madrugada-panico': {
      question: 'Son las 03:42 AM y detectas un bug no crítico en un módulo sensible.',
      options: [
        { id: 'a', label: 'Hotfix directo a main sin pruebas ni revisión', correct: false, feedback: 'La fatiga de madrugada multiplica regresiones. ¡Hola, Sala IV!' },
        { id: 'b', label: 'Mitigar con feature flag / rollback y corregir en horario despierto', correct: true, feedback: '¡Excelente criterio! Dormir salva más despliegues que el café de las 3 AM.' },
      ],
    },
    'borrar-y-pegar': {
      question: 'Un cambio recién integrado rompió una vista y no está clara la causa raíz.',
      options: [
        { id: 'a', label: 'Revertir, re-revertir y volver a pegar archivos a mano', correct: false, feedback: 'El péndulo de la Sala V confunde el historial y reintroduce bugs.' },
        { id: 'b', label: 'Un revert limpio + git bisect en rama aparte antes de re-aplicar', correct: true, feedback: '¡Impecable! Una sola reversión ordenada y diagnóstico reproducible.' },
      ],
    },
    'boveda-censurada': {
      question: 'Acabas de subir una clave real en .env.production a un repositorio público.',
      options: [
        { id: 'a', label: 'Borrar la línea en otro commit y hacer git push', correct: false, feedback: 'La clave sigue viva en el historial de Git para siempre. Nunca basta con borrarla.' },
        { id: 'b', label: 'Rotar la clave YA + purgar historial + moverla al gateway del Sprite', correct: true, feedback: '¡Perfecto! Rotación inmediata primero; y con Sprites Connectors nunca toca el repo.' },
      ],
    },
  };

  var state = {
    report: null,
    serverLive: false,
    openedWings: {},
    absolvedMap: {},
    quizMap: {}, // { [wingId]: optionId }
    openExhibitId: null,
    activeStep: 'audio',
    searchQuery: '',
    searchSeverity: 'all',
    searchStatus: 'all',
    searchModeLabel: 'ÍNDICE LOCAL',
    tourActive: false,
    tourOrder: [],
    tourIndex: 0,
    audioState: null,
    quipIdx: 0,
  };

  var toastTimer = null;
  var bubbleTimer = null;
  var lastSparkleTs = 0;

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
  // Persistence, Toasts & Curator Speech Bubble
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
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  function showCuratorBubble(text) {
    var el = document.getElementById('curator-bubble');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    if (bubbleTimer) clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () { el.hidden = true; }, 4200);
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
    return list.filter(function (ex) { return ex.wing === wingId; });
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
  // Render Christmas World & 6 Animated Wrapped Gifts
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

    updateCounters();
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
    if (oEl) oEl.textContent = openedCount + '/' + wings.length + ' REGALOS ABIERTOS';
    var aEl = document.getElementById('absolved-counter');
    if (aEl) aEl.textContent = absCount + '/' + totalEx + ' ABSUELTAS';

    if (global.MuseoScene && typeof global.MuseoScene.setAbsolvedRatio === 'function') {
      global.MuseoScene.setAbsolvedRatio(totalEx > 0 ? absCount / totalEx : 0);
    }
  }

  function showGiftPeek(wingId) {
    var peek = document.getElementById('gift-peek');
    if (!peek) return;
    var wing = getWingMeta(wingId);
    var list = getExhibitsForWing(wingId);
    if (!list.length) {
      peek.hidden = true;
      return;
    }
    var ex = list[0];
    peek.innerHTML =
      '<span>SALA ' +
      escapeHtml(wing.roman) +
      ' · ' +
      escapeHtml(wing.title.toUpperCase()) +
      '</span>' +
      '<small>' +
      escapeHtml(ex.title) +
      ' · ' +
      escapeHtml(ex.evidence.repo + '@' + ex.evidence.shortSha) +
      '</small>';
    peek.hidden = false;
  }

  function hideGiftPeek() {
    var peek = document.getElementById('gift-peek');
    if (peek) peek.hidden = true;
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
        var isDim = Boolean(tourWingId && !isSpot);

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
          '" style="--i:' +
          idx +
          '" data-wing="' +
          escapeHtml(wing.id) +
          '" data-idx="' +
          idx +
          '" aria-label="Abrir regalo ' +
          (idx + 1) +
          ': ' +
          escapeHtml(wing.title) +
          '">' +
          '<svg aria-hidden="true"><use href="' +
          boxSymbol +
          '"/></svg>' +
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
      btn.addEventListener('mouseenter', function () {
        updateHintForWing(wingId);
        showGiftPeek(wingId);
      });
      btn.addEventListener('focus', function () {
        updateHintForWing(wingId);
        showGiftPeek(wingId);
      });
      btn.addEventListener('mouseleave', function () {
        resetHint();
        hideGiftPeek();
      });
      btn.addEventListener('blur', hideGiftPeek);
      btn.addEventListener('click', function (ev) {
        var list = getExhibitsForWing(wingId);
        if (!list.length) {
          showToast('Este regalo aún no tiene piezas catalogadas.');
          return;
        }
        var rect = btn.getBoundingClientRect();
        var cx = ev.clientX || rect.left + rect.width / 2;
        var cy = ev.clientY || rect.top + rect.height / 2;
        if (global.MuseoScene) global.MuseoScene.triggerConfettiAt(cx, cy);
        if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
          global.MuseoAudio.playChime();
        }
        hideGiftPeek();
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
      el.textContent = wing.title.toUpperCase() + ' — SIN HALLAZGOS';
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
    el.textContent = 'ELIGE UN REGALO (1–6) O TOCA LA ESTRELLA Y LA LUNA';
  }

  // ---------------------------------------------------------------------------
  // Native <dialog> Helpers
  // ---------------------------------------------------------------------------

  function closeDialogById(id) {
    var dlg = document.getElementById(id);
    if (dlg && dlg.open) {
      dlg.close();
    }
    if (id === 'exhibit-dialog' && (!dlg || !dlg.open)) {
      state.openExhibitId = null;
      if (global.MuseoScene && typeof global.MuseoScene.stopDioramaLoop === 'function') {
        global.MuseoScene.stopDioramaLoop();
      }
    }
  }

  function closeAllDialogs(exceptId) {
    ['exhibit-dialog', 'search-dialog', 'provenance-dialog'].forEach(function (id) {
      if (id !== exceptId) closeDialogById(id);
    });
  }

  function openDialogById(id) {
    closeAllDialogs(id);
    var dlg = document.getElementById(id);
    if (!dlg || dlg.open) return;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  // ---------------------------------------------------------------------------
  // Dialog 1: Unwrapped Gift Storybook (Postcard + Animated Diorama + Dilemma)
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
    var voices =
      global.MuseoAudio && typeof global.MuseoAudio.getVoices === 'function'
        ? global.MuseoAudio.getVoices()
        : [];
    var currentVoicePref =
      (state.audioState && state.audioState.selectedVoice) ||
      (global.MuseoAudio && global.MuseoAudio.getState().selectedVoice) ||
      'auto';
    var voiceOptionsHtml =
      '<option value="auto"' +
      (currentVoicePref === 'auto' ? ' selected' : '') +
      '>Voz automática (mejor neural)</option>' +
      '<option value="silent"' +
      (currentVoicePref === 'silent' ? ' selected' : '') +
      '>Solo subtítulos (sin voz robótica)</option>' +
      voices
        .map(function (v) {
          return (
            '<option value="' +
            escapeHtml(v.id) +
            '"' +
            (currentVoicePref === v.id ? ' selected' : '') +
            '>' +
            escapeHtml((v.natural ? '★ ' : '') + v.name + ' (' + v.lang + ')') +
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
    var checklist = lesson.checklist || [];
    var savedChecks = state.absolvedMap[ex.id] || {};
    var doneCount = checklist.filter(function (c) { return Boolean(savedChecks[c.id]); }).length;
    var pctDone = checklist.length ? Math.round((doneCount / checklist.length) * 100) : 0;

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

    var checksHtml = checklist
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

    // Interactive mini-dilemma ("¿Qué harías tú?")
    var dilemma = WING_DILEMMAS[ex.wing];
    var pickedOpt = state.quizMap[ex.wing] || null;
    var dilemmaHtml = '';
    if (dilemma) {
      var pickedObj = dilemma.options.find(function (o) { return o.id === pickedOpt; });
      dilemmaHtml =
        '<div class="quiz-box">' +
        '<div class="quiz-title">✦ Reto rápido del curador · ¿Qué harías tú?</div>' +
        '<p class="dialog-copy">' +
        escapeHtml(dilemma.question) +
        '</p>' +
        '<div class="quiz-options">' +
        dilemma.options
          .map(function (opt) {
            var cls = 'quiz-opt';
            if (pickedOpt === opt.id) cls += opt.correct ? ' is-correct' : ' is-wrong';
            return (
              '<button type="button" class="' +
              cls +
              '" data-quiz-opt="' +
              escapeHtml(opt.id) +
              '">' +
              escapeHtml(opt.label) +
              '</button>'
            );
          })
          .join('') +
        '</div>' +
        (pickedObj
          ? '<p class="quiz-feedback">' +
            (pickedObj.correct ? '✓ ' : '✗ ') +
            escapeHtml(pickedObj.feedback) +
            '</p>'
          : '') +
        '</div>';
    }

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
      // RIGHT COLUMN: 3-Step Animated Diorama & Interactive Stage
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
      // Step 1: Live Animated Pixel Diorama + Audioguide
      '<div class="step-panel" data-panel="audio"' +
      (state.activeStep !== 'audio' ? ' hidden' : '') +
      '>' +
      '<div class="diorama-frame" id="diorama-frame" title="Haz clic para agitar el diorama">' +
      '<canvas id="exhibit-canvas" width="240" height="140" aria-hidden="true"></canvas>' +
      '<span class="diorama-shake-hint">CLIC PARA AGITAR</span>' +
      '</div>' +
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
          '<p class="voice-hint">Modo offline: elige una voz ★ Natural/Google o «Solo subtítulos». En Fly.io Sprite usa Deepgram Aura-2 en MP3.</p>'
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
      // Step 3: Interactive Dilemma + Lesson + Absolution + @flydotio Postcard
      '<div class="step-panel" data-panel="lesson"' +
      (state.activeStep !== 'lesson' ? ' hidden' : '') +
      '>' +
      dilemmaHtml +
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
      '<div class="abs-meter-row"><span>PROGRESO DE ABSOLUCIÓN</span><div class="abs-meter-bar"><div class="abs-meter-fill" style="width:' +
      pctDone +
      '%"></div></div><span>' +
      doneCount +
      '/' +
      checklist.length +
      '</span></div>' +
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
      '<div class="story-controls">' +
      '<button type="button" id="dialog-prev">← Pieza anterior</button>' +
      '<button type="button" id="dialog-next">Siguiente pieza →</button>' +
      '</div>' +
      '</section>';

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

    // Click diorama to shake it interactively!
    var dioFrame = document.getElementById('diorama-frame');
    if (dioFrame) {
      dioFrame.addEventListener('click', function () {
        if (global.MuseoScene) global.MuseoScene.shakeDiorama();
        if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
          global.MuseoAudio.playChime();
        }
      });
    }

    // Quick dilemma quiz interaction
    document.querySelectorAll('[data-quiz-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var optId = btn.getAttribute('data-quiz-opt');
        state.quizMap[ex.wing] = optId;
        writeStorage(STORAGE_QUIZ, state.quizMap);
        var dilemma = WING_DILEMMAS[ex.wing];
        var chosen = dilemma && dilemma.options.find(function (o) { return o.id === optId; });
        if (chosen && chosen.correct) {
          if (global.MuseoAudio) global.MuseoAudio.playChime();
          showToast('✓ ¡Respuesta de ingeniería impecable!');
        }
        renderExhibitDialog(ex);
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
          if (global.MuseoScene) global.MuseoScene.triggerTreeBurst();
          if (global.MuseoAudio) global.MuseoAudio.playChime();
          showToast('✓ Pieza ' + ex.catalogNumber + ' absuelta — la estrella brilla más');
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
  // Audioguide Sync & Autopilot Night Tour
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
            if (global.MuseoScene) global.MuseoScene.triggerTreeBurst();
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
        ? (global.MuseoSearch.search(list, { q: q, severity: sev }).results || []).map(function (r) { return r.exhibit; })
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
  // Dialog 3: Zero-Trust Sprite Provenance & Nightly Rounds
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
  // Shareable Postcard & Markdown Export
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
      '<rect width="960" height="500" fill="#1a102b"/>' +
      '<rect x="24" y="24" width="912" height="452" fill="#fff4d2" stroke="#8a6494" stroke-width="4"/>' +
      '<rect x="24" y="24" width="912" height="14" fill="' +
      (isVault ? '#c93b47' : '#ac1641') +
      '"/>' +
      '<text x="64" y="96" fill="#8f323a" font-family="Consolas, monospace" font-size="18" font-weight="bold">EL MUSEO DE LOS HORRORES · ' +
      escapeXml(ex.catalogNumber + ' · SALA ' + wing.roman) +
      '</text>' +
      '<text x="64" y="142" fill="#4f3566" font-family="Consolas, monospace" font-size="20" font-weight="bold">' +
      escapeXml(wing.title) +
      '</text>' +
      '<text x="64" y="220" fill="#22172e" font-family="Georgia, serif" font-size="38" font-weight="bold">' +
      escapeXml(title) +
      '</text>' +
      '<rect x="64" y="264" width="832" height="92" fill="#1f1233"/>' +
      '<text x="88" y="302" fill="#ffda7a" font-family="Consolas, monospace" font-size="18" font-weight="bold">EVIDENCIA: ' +
      escapeXml(ex.evidence.repo + '@' + ex.evidence.shortSha) +
      '</text>' +
      '<text x="88" y="336" fill="#fff6ee" font-family="Consolas, monospace" font-size="16">Lección: ' +
      escapeXml(lesson) +
      '</text>' +
      '<text x="64" y="432" fill="#5e4b6e" font-family="Consolas, monospace" font-size="16">Fly.io Sprite · Cero tokens en disco · Censurado en origen</text>' +
      '<text x="896" y="432" text-anchor="end" fill="#8f323a" font-family="Consolas, monospace" font-size="18" font-weight="bold">@flydotio · #FlyHackmas</text>' +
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
  // Random Surprise Gift & Interactive World Events
  // ---------------------------------------------------------------------------

  function openSurpriseGift() {
    var r = state.report;
    if (!r || !r.exhibits || !r.exhibits.length) return;
    var wings = (r.wings || []).filter(function (w) { return getExhibitsForWing(w.id).length > 0; });
    var unopened = wings.filter(function (w) { return !state.openedWings[w.id]; });
    var pool = unopened.length ? unopened : wings;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    var btn = document.querySelector('.gift[data-wing="' + pick.id + '"]');
    if (btn && global.MuseoScene) {
      var rect = btn.getBoundingClientRect();
      global.MuseoScene.triggerConfettiAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
    if (global.MuseoAudio) global.MuseoAudio.playChime();
    var ex = getExhibitsForWing(pick.id)[0];
    if (ex) openExhibitDialog(ex.id, 'audio');
  }

  function bindGlobalEvents() {
    // Interactive scenic hotspots: Tree Star & Moon!
    var treeSpot = document.getElementById('hotspot-tree');
    if (treeSpot) {
      treeSpot.addEventListener('click', function () {
        if (global.MuseoScene) global.MuseoScene.triggerTreeBurst();
        if (global.MuseoAudio) global.MuseoAudio.playChime();
        showCuratorBubble(TREE_QUIPS[state.quipIdx % TREE_QUIPS.length]);
        state.quipIdx += 1;
      });
    }

    var moonSpot = document.getElementById('hotspot-moon');
    if (moonSpot) {
      moonSpot.addEventListener('click', function () {
        if (global.MuseoScene) global.MuseoScene.triggerShootingStar();
        if (global.MuseoAudio) global.MuseoAudio.playChime();
        showCuratorBubble(MOON_QUIPS[state.quipIdx % MOON_QUIPS.length]);
        state.quipIdx += 1;
      });
    }

    // Soft pointer snow-sparkles & click sparkles on the open winter background
    var world = document.getElementById('world');
    if (world) {
      world.addEventListener('pointermove', function (ev) {
        var now = Date.now();
        if (now - lastSparkleTs < 55) return;
        lastSparkleTs = now;
        if (global.MuseoScene) global.MuseoScene.spawnPointerSparkle(ev.clientX, ev.clientY);
      });
      world.addEventListener('click', function (ev) {
        if (ev.target === world && global.MuseoScene) {
          global.MuseoScene.triggerConfettiAt(ev.clientX, ev.clientY);
        }
      });
    }

    var tourBtn = document.getElementById('btn-tour-toggle');
    if (tourBtn) {
      tourBtn.addEventListener('click', function () {
        if (state.tourActive) stopTour();
        else startTour();
      });
    }
    var randBtn = document.getElementById('btn-random-gift');
    if (randBtn) randBtn.addEventListener('click', openSurpriseGift);
    var sBtn = document.getElementById('btn-open-search');
    if (sBtn) sBtn.addEventListener('click', openSearchDialog);
    var pBtn = document.getElementById('btn-open-provenance');
    if (pBtn) pBtn.addEventListener('click', openProvenanceDialog);
    var eBtn = document.getElementById('btn-export-plan');
    if (eBtn) eBtn.addEventListener('click', exportRemediationMarkdown);

    document.querySelectorAll('[data-close-dialog]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeDialogById(btn.getAttribute('data-close-dialog'));
      });
    });

    document.querySelectorAll('dialog').forEach(function (dlg) {
      dlg.addEventListener('click', function (ev) {
        if (ev.target === dlg) closeDialogById(dlg.id);
      });
      dlg.addEventListener('close', function () {
        if (dlg.id === 'exhibit-dialog' && !dlg.open) {
          state.openExhibitId = null;
          if (global.MuseoScene) global.MuseoScene.stopDioramaLoop();
        }
      });
    });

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

    // Keyboard shortcuts: / search, 1..6 unwrap gifts, arrows inside dialog
    document.addEventListener('keydown', function (ev) {
      var tag = (ev.target && ev.target.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (typing) return;

      if (ev.key === '/') {
        ev.preventDefault();
        openSearchDialog();
        return;
      }
      if (state.openExhibitId) {
        if (ev.key === 'ArrowLeft') stepDialogExhibit(-1);
        else if (ev.key === 'ArrowRight') stepDialogExhibit(1);
        return;
      }
      if (/^[1-6]$/.test(ev.key) && state.report && state.report.wings) {
        var wing = state.report.wings[Number(ev.key) - 1];
        if (wing) {
          var list = getExhibitsForWing(wing.id);
          if (list.length) {
            if (global.MuseoScene) global.MuseoScene.triggerTreeBurst();
            openExhibitDialog(list[0].id, 'audio');
          }
        }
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
    state.quizMap = readStorage(STORAGE_QUIZ, {});

    var canvasEl = document.getElementById('hall-canvas');
    var fxEl = document.getElementById('fx-canvas');
    var marqueeEl = document.getElementById('marquee');
    if (global.MuseoScene) {
      global.MuseoScene.init(canvasEl, fxEl, marqueeEl);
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
