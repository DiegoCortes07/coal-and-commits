/* ==========================================================================
   Coal & Commits — Interactive Festive Pixel Gallery Controller (English)
   Warm winter twilight scene · 6 wrapped pixel gifts under the tree
   Live scene FX, confetti, animated dioramas, quick engineering dilemmas
   Zero external dependencies · Classic IIFE (works over file:// and HTTP)
   ========================================================================== */
(function (global) {
  'use strict';

  var STORAGE_ABSOLVED = 'museo-absolved-v1';
  var STORAGE_OPENED = 'museo-opened-gifts-v1';
  var STORAGE_QUIZ = 'museo-quiz-v1';

  var SEVERITY_DISPLAY = {
    critica: 'CRITICAL',
    alta: 'HIGH',
    media: 'MEDIUM',
    baja: 'LOW',
  };

  var SHORT_GIFT_LABELS = {
    'gran-commit-unico': 'MONOLITH',
    'fix-eterno': 'ETERNAL FIX',
    'archivo-inmortal': 'FINAL_V2',
    'madrugada-panico': '3 AM PANIC',
    'borrar-y-pegar': 'REVERT LOOP',
    'boveda-censurada': 'THE VAULT',
    'mensaje-criptico': 'CRYPTIC MSG',
    'fin-de-semana': 'FRIDAY PUSH',
    'gran-purga': 'GREAT PURGE',
    'avalancha-deps': 'DEPS STORM',
    'espejismo-docs': 'README TWEAK',
    'reliquia-genesis': 'GENESIS',
  };

  var GIFT_WRAP_COLORS = [
    '#e4544c',
    '#26a8c9',
    '#2da677',
    '#b774e8',
    '#e68c3a',
    '#d94f8a',
  ];

  var FALLBACK_WINGS = [
    { id: 'gran-commit-unico', roman: 'I', title: 'The Grand Monolith' },
    { id: 'fix-eterno', roman: 'II', title: 'The Eternal Fix' },
    { id: 'archivo-inmortal', roman: 'III', title: 'The File That Never Sleeps' },
    { id: 'madrugada-panico', roman: 'IV', title: '3 AM Panic' },
    { id: 'borrar-y-pegar', roman: 'V', title: 'Delete, Regret, Paste' },
    { id: 'boveda-censurada', roman: 'VI', title: 'The Redacted Vault' },
    { id: 'mensaje-criptico', roman: 'VII', title: 'The Cryptic Whisper' },
    { id: 'fin-de-semana', roman: 'VIII', title: 'Friday & Weekend Push' },
    { id: 'gran-purga', roman: 'IX', title: 'The Great Purge' },
    { id: 'avalancha-deps', roman: 'X', title: 'Dependency Avalanche' },
    { id: 'espejismo-docs', roman: 'XI', title: 'The README Mirage' },
    { id: 'reliquia-genesis', roman: 'XII', title: 'The Genesis Relic' },
  ];

  var TREE_QUIPS = [
    'Curator note: every absolved commit makes the Christmas star shine a little brighter.',
    'Legend says clicking the star three times makes your next CI pipeline pass on the first try.',
    'The Sprite patrols your public repos quietly — zero tokens or credentials ever touch disk.',
    'A commit named "update" on Christmas Eve? Santa definitely keeps git log.',
  ];

  var MOON_QUIPS = [
    'Make a holiday wish: never ship an unreviewed hotfix to production at 3:42 AM again.',
    'Shooting star spotted — a gentle reminder that Git has branches so you never need "final_v2".',
    'Beneath this moon the bravest hotfixes were born… and the finest postmortems followed.',
  ];

  var WING_DILEMMAS = {
    'gran-commit-unico': {
      question: 'You have 10 edited files across 3 unrelated modules before signing off. What do you do?',
      options: [
        { id: 'a', label: 'git add . && git commit -m "update"', correct: false, feedback: 'Straight onto the Naughty List! A giant monolith makes code review and reverts painful.' },
        { id: 'b', label: 'Split by intent with git add -p and Conventional Commits', correct: true, feedback: 'Spot on! Atomic commits keep git blame readable and pull requests effortless to review.' },
      ],
    },
    'fix-eterno': {
      question: 'Your fix just failed CI twice in a row. What is your next move?',
      options: [
        { id: 'a', label: 'Push "fix3 pls work" and cross your fingers', correct: false, feedback: 'That is how Wing II streaks are born — pure commit-history noise.' },
        { id: 'b', label: 'Reproduce locally with a failing RED→GREEN test before pushing', correct: true, feedback: 'Nice! One verified commit beats ten "trying again" pushes.' },
      ],
    },
    'archivo-inmortal': {
      question: 'You want to keep an older version of hero.css just in case you need to roll back.',
      options: [
        { id: 'a', label: 'Commit hero_old.css and hero_final_v2.css alongside it', correct: false, feedback: 'Ghost files summoned! Two weeks later nobody knows which stylesheet is actually live.' },
        { id: 'b', label: 'Use a Git branch or tag and keep a single clean hero.css', correct: true, feedback: 'Exactly right — Git already stores every historical version for free.' },
      ],
    },
    'madrugada-panico': {
      question: 'It is 3:42 AM and you spot a non-critical bug in a sensitive checkout module.',
      options: [
        { id: 'a', label: 'Push a direct hotfix to main with zero tests or review', correct: false, feedback: 'Sleep deprivation multiplies regressions. Welcome to Wing IV!' },
        { id: 'b', label: 'Mitigate via feature flag / rollback and ship the fix well-rested', correct: true, feedback: 'Great judgment! Sleep saves more deployments than 3 AM espresso.' },
      ],
    },
    'borrar-y-pegar': {
      question: 'A freshly merged change broke a page and the root cause is still unclear.',
      options: [
        { id: 'a', label: 'Revert, re-revert, and manually copy-paste files back in', correct: false, feedback: 'The Wing V pendulum confuses git history and silently reintroduces bugs.' },
        { id: 'b', label: 'Do one clean revert + git bisect on a branch before re-applying', correct: true, feedback: 'Clean! One orderly revert followed by reproducible root-cause debugging.' },
      ],
    },
    'boveda-censurada': {
      question: 'You accidentally pushed a live API key in .env.production to a public repo.',
      options: [
        { id: 'a', label: 'Delete the line in a follow-up commit and git push', correct: false, feedback: 'The key stays in Git history forever — bots scrape public pushes within seconds.' },
        { id: 'b', label: 'Rotate the key NOW + purge history + move it to a Sprite Connector', correct: true, feedback: 'Textbook! Rotate immediately, scrub history, and keep secrets in the gateway.' },
      ],
    },
    'mensaje-criptico': {
      question: 'You just fixed an edge case in auth refresh. What commit message do you write?',
      options: [
        { id: 'a', label: 'git commit -m "update"', correct: false, feedback: 'Six months later, future you will stare at git blame in total silence.' },
        { id: 'b', label: 'git commit -m "fix(auth): retry once on expired access token"', correct: true, feedback: 'Crystal clear! Future teammates and release notes will thank you.' },
      ],
    },
    'fin-de-semana': {
      question: 'It is Friday at 18:15 and your new checkout refactor is almost done. What now?',
      options: [
        { id: 'a', label: 'Force-push straight to main and close the laptop', correct: false, feedback: 'Weekend pager duty incoming! Bold move, spicy consequences.' },
        { id: 'b', label: 'Open a Draft PR with preview checks and merge fresh on Monday', correct: true, feedback: 'Smart! Enjoy the weekend while CI verifies everything safely.' },
      ],
    },
    'gran-purga': {
      question: 'You want to delete 400 lines of legacy helper code in one cleanup commit.',
      options: [
        { id: 'a', label: 'Delete everything alongside a feature commit without running grep', correct: false, feedback: 'Mixing giant deletions with features hides broken dynamic callers.' },
        { id: 'b', label: 'Audit callers, run the full test suite, and ship a dedicated cleanup PR', correct: true, feedback: 'Cathartic AND safe — the best kind of red diff!' },
      ],
    },
    'avalancha-deps': {
      question: 'You need to upgrade 12 packages while building a new endpoint.',
      options: [
        { id: 'a', label: 'Bundle the 4,000-line lockfile diff inside the feature PR', correct: false, feedback: 'Reviewers will scroll past your real code inside the lockfile snowstorm.' },
        { id: 'b', label: 'Isolate dependency bumps in their own audited PR', correct: true, feedback: 'Clean diffs and clear supply-chain visibility every time!' },
      ],
    },
    'espejismo-docs': {
      question: 'You notice three tiny typos and a crooked badge in README.md.',
      options: [
        { id: 'a', label: 'Edit directly on GitHub five times in a row ("Update README.md")', correct: false, feedback: 'Classic Wing XI mirage — five commits for one badge!' },
        { id: 'b', label: 'Preview Markdown locally and fix them all in one tidy commit', correct: true, feedback: 'Polished docs AND a clean commit log!' },
      ],
    },
    'reliquia-genesis': {
      question: 'You just finished a 7-commit sprint building a brand-new prototype.',
      options: [
        { id: 'a', label: 'Leave zero tags, zero README notes, and walk away', correct: false, feedback: 'Next month even you will wonder how to run this gem.' },
        { id: 'b', label: 'Tag the milestone (v0.1.0) and add a 3-line quickstart & smoke test', correct: true, feedback: 'Future archaeologists will celebrate your craftsmanship!' },
      ],
    },
  };

  var state = {
    report: null,
    demoReport: null,
    demoOpenedSlots: null,
    isLiveCustomReport: false,
    heroCompact: false,
    tryBusy: false,
    serverLive: false,
    activeGiftSlots: [],
    openSlotKey: null,
    openedWings: {},
    openedSlots: {},
    sweaterAutoShown: false,
    freshDropAnimation: false,
    absolvedMap: {},
    quizMap: {},
    openExhibitId: null,
    activeStep: 'audio',
    searchQuery: '',
    searchSeverity: 'all',
    searchStatus: 'all',
    searchModeLabel: 'LOCAL INDEX',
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

  function safeGitHubPrUrl(url) {
    if (typeof url !== 'string') return null;
    var trimmed = url.trim();
    if (/^https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/pull\/\d+$/.test(trimmed)) {
      return trimmed;
    }
    return null;
  }

  function isVaultSealed(ex) {
    return Boolean(ex && (ex.wing === 'boveda-censurada' || (ex.evidence && ex.evidence.vaultSealed)));
  }

  function getVaultSealCode(ex) {
    var sha = ex && ex.evidence && ex.evidence.sha ? String(ex.evidence.sha) : '';
    if (/^VAULT-SEAL-/i.test(sha)) return sha;
    return 'VAULT-SEAL-REDACTED';
  }

  function getSafeShortRef(ex) {
    var shortSha = ex && ex.evidence && ex.evidence.shortSha ? String(ex.evidence.shortSha) : '';
    if (isVaultSealed(ex)) {
      return /^SEAL-/i.test(shortSha) ? shortSha : getVaultSealCode(ex);
    }
    return shortSha;
  }

  /** Address of the museum that runs inside the Sprite, set once in index.html. */
  function getSpriteMuseumUrl() {
    var meta = document.querySelector('meta[name="sprite-museum"]');
    var href = meta ? String(meta.getAttribute('content') || '') : '';
    return /^https:\/\/[a-z0-9-]+\.sprites\.app\/?$/.test(href) ? href : null;
  }

  function isServedFromSprite() {
    return /\.sprites\.(?:app|dev)$/.test(global.location.hostname);
  }

  /** A fix proposal earns a PR badge only when a Draft PR exists or the demo previews one. */
  function hasPrBadge(ex) {
    var fp = ex && ex.fixProposal;
    return Boolean(fp && (fp.isDemoPreview || isLiveDraftPr(fp)));
  }

  function isLiveDraftPr(fp) {
    if (!fp) return false;
    var href = safeGitHubPrUrl(fp.prUrl || fp.url);
    return Boolean(
      href &&
        fp.mode !== 'demo' &&
        fp.mode !== 'preview' &&
        fp.status !== 'demo-preview' &&
        fp.demo !== true &&
        fp.isDemo !== true &&
        fp.isDemoPreview !== true,
    );
  }

  function formatDiffHtml(diffText) {
    var lines = String(diffText || '').split('\n');
    return lines
      .map(function (line) {
        var cls = 'diff-ctx';
        if (/^(diff |index |--- |\+\+\+ |@@)/.test(line)) cls = 'diff-hunk';
        else if (line.charAt(0) === '+') cls = 'diff-add';
        else if (line.charAt(0) === '-') cls = 'diff-del';
        return '<span class="' + cls + '">' + escapeHtml(line) + '</span>';
      })
      .join('\n');
  }

  function formatClockAmPm(isoString) {
    if (typeof isoString !== 'string') return '03:14 AM';
    var m = isoString.match(/T(\d{2}):(\d{2})/);
    if (!m) return '03:14 AM';
    var h = Number(m[1]);
    var min = m[2];
    if (!isFinite(h) || h < 0 || h > 23) return '03:14 AM';
    var suffix = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return (h12 < 10 ? '0' : '') + h12 + ':' + min + ' ' + suffix;
  }

  function formatRedactedExcerpt(text) {
    var escaped = escapeHtml(text || '');
    return escaped.replace(/\[(?:REDACTED|CENSURADO)[^\]]*\]/g, function (match) {
      return '<mark class="redaction-chip">' + match + '</mark>';
    });
  }

  function formatSeverity(sev) {
    return SEVERITY_DISPLAY[sev] || String(sev || '').toUpperCase();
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
    bubbleTimer = setTimeout(function () { el.hidden = true; }, 4400);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(
        function () { showToast(okMsg || 'Copied'); },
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
      showToast(okMsg || 'Copied');
    } catch (_err) {
      showToast('Could not copy automatically');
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
    var found = wings.find(function (w) { return w.id === wingId; });
    if (found) return found;
    var fb = FALLBACK_WINGS.find(function (w) { return w.id === wingId; });
    return fb || { id: wingId, roman: '?', title: wingId };
  }

  /**
   * Build up to 6 dynamic, 100%-openable gift slots under the Christmas tree.
   * Never renders empty/dead gifts! Prefers distinct categories first, then
   * fills remaining slots with additional distinct exhibits so every real GitHub
   * gets a lush row of clickable presents.
   */
  function computeDynamicGiftSlots(report) {
    var exhibits = (report && Array.isArray(report.exhibits) ? report.exhibits : []).slice();
    if (!exhibits.length) return [];

    // Group exhibits by wing
    var byWing = {};
    exhibits.forEach(function (ex) {
      if (!byWing[ex.wing]) byWing[ex.wing] = [];
      byWing[ex.wing].push(ex);
    });

    // Rank populated wings: Vault first if present, PR-ready next, then highest shameScore
    var populatedWingIds = Object.keys(byWing).sort(function (a, b) {
      if (a === 'boveda-censurada' && b !== 'boveda-censurada') return -1;
      if (b === 'boveda-censurada' && a !== 'boveda-censurada') return 1;
      var aPr = byWing[a].some(hasPrBadge) ? 1 : 0;
      var bPr = byWing[b].some(hasPrBadge) ? 1 : 0;
      if (aPr !== bPr) return bPr - aPr;
      var aTop = (byWing[a][0] && byWing[a][0].shameScore) || 0;
      var bTop = (byWing[b][0] && byWing[b][0].shameScore) || 0;
      return bTop - aTop;
    });

    var slots = [];
    var usedExhibitIds = {};

    // Pass 1: 1 gift per distinct populated wing (up to 6)
    populatedWingIds.slice(0, 6).forEach(function (wingId) {
      var list = byWing[wingId];
      var lead = list[0];
      usedExhibitIds[lead.id] = true;
      slots.push({
        key: 'wing:' + wingId,
        wingId: wingId,
        wing: getWingMeta(wingId),
        leadExhibit: lead,
        exhibits: list,
      });
    });

    // Pass 2: If fewer than 6 distinct wings matched, unwrap extra distinct exhibits as individual gifts!
    if (slots.length < 6) {
      exhibits.forEach(function (ex) {
        if (slots.length >= 6) return;
        if (usedExhibitIds[ex.id]) return;
        usedExhibitIds[ex.id] = true;
        // Narrow any wing slot that also contains this exhibit so each gift feels unique
        slots.push({
          key: 'ex:' + ex.id,
          wingId: ex.wing,
          wing: getWingMeta(ex.wing),
          leadExhibit: ex,
          exhibits: [ex],
        });
      });
    }

    return slots.map(function (slot, idx) {
      var isVault = slot.wingId === 'boveda-censurada';
      var baseLabel = SHORT_GIFT_LABELS[slot.wingId] || slot.wing.title.toUpperCase().slice(0, 12);
      var numPrefix = String(idx + 1).padStart(2, '0') + ' ';
      var hasPr = slot.exhibits.some(hasPrBadge);
      var hasNew = slot.exhibits.some(function (ex) { return Boolean(ex && ex.isNewThisRound); });
      var repoShort = ((slot.leadExhibit && slot.leadExhibit.evidence && slot.leadExhibit.evidence.repo) || '').split('/').pop() || '';
      return {
        key: slot.key,
        index: idx,
        wingId: slot.wingId,
        wing: slot.wing,
        leadExhibit: slot.leadExhibit,
        exhibits: slot.exhibits,
        isVault: isVault,
        color: isVault ? '#c93b47' : GIFT_WRAP_COLORS[idx % GIFT_WRAP_COLORS.length],
        shortTag: numPrefix + baseLabel,
        subLabel:
          slot.exhibits.length > 1
            ? slot.exhibits.length + ' EXHIBITS'
            : repoShort
              ? repoShort.slice(0, 14).toUpperCase()
              : '1 EXHIBIT',
        hasPr: hasPr,
        hasNew: hasNew,
      };
    });
  }

  function isSlotOpened(slot) {
    if (!slot) return false;
    return Boolean(state.openedSlots[slot.key]);
  }

  function areAllGiftsOpened() {
    var slots = state.activeGiftSlots || [];
    if (!slots.length) return false;
    return slots.every(isSlotOpened);
  }

  function markExhibitSlotOpened(ex, explicitSlotKey) {
    if (!ex) return;
    state.openedWings[ex.wing] = true;
    if (explicitSlotKey) {
      state.openedSlots[explicitSlotKey] = true;
    } else {
      var slots = state.activeGiftSlots || [];
      var direct = slots.find(function (slot) { return slot.leadExhibit && slot.leadExhibit.id === ex.id; });
      if (direct) {
        state.openedSlots[direct.key] = true;
      } else {
        var holder = slots.find(function (slot) {
          return slot.exhibits.some(function (item) { return item.id === ex.id; });
        });
        if (holder) state.openedSlots[holder.key] = true;
      }
    }
    if (!state.isLiveCustomReport) {
      writeStorage(STORAGE_OPENED, state.openedSlots);
    }
  }

  function maybeTriggerSweaterAutoReveal() {
    if (state.sweaterAutoShown) return;
    if (!areAllGiftsOpened()) return;
    state.sweaterAutoShown = true;
    setTimeout(function () {
      if (state.openExhibitId) return;
      if (global.MuseoScene && typeof global.MuseoScene.triggerCelebration === 'function') {
        global.MuseoScene.triggerCelebration();
      }
      if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
        global.MuseoAudio.playChime();
      }
      showCuratorBubble(
        '★ All gifts unwrapped! Santa finished knitting your Ugly Christmas Git Sweater!',
      );
      openSweaterDialog({ celebrateUnlock: true });
    }, 360);
  }

  function renderHeroBar() {
    var bar = document.getElementById('hero-github-bar');
    var exp = document.getElementById('hero-github-expanded');
    var cmp = document.getElementById('hero-github-compact');
    var sum = document.getElementById('hero-compact-summary');
    var demoBtn = document.getElementById('btn-hero-demo');
    var r = state.report;
    if (!bar || !exp || !cmp) return;

    bar.classList.toggle('is-scanning', Boolean(state.tryBusy));
    var showCompact = Boolean(state.heroCompact && !state.tryBusy);
    exp.hidden = showCompact;
    cmp.hidden = !showCompact;

    if (r && sum) {
      var giftCount = (state.activeGiftSlots || []).length;
      if (state.isLiveCustomReport) {
        sum.textContent =
          '★ AUDITING @' +
          String(r.owner || 'visitor').toUpperCase() +
          ' · ' +
          giftCount +
          (giftCount === 1 ? ' GIFT' : ' GIFTS') +
          ' UNDER THE TREE';
      } else {
        sum.textContent =
          (r.source === 'demo' ? '★ DEMO EXHIBITION · ' : '★ @' + String(r.owner || 'curator').toUpperCase() + ' MUSEUM · ') +
          giftCount +
          (giftCount === 1 ? ' GIFT' : ' GIFTS') +
          ' READY';
      }
    }
    if (demoBtn) demoBtn.hidden = !state.isLiveCustomReport;
  }

  // ---------------------------------------------------------------------------
  // Render Christmas World & Dynamic Animated Wrapped Gifts
  // ---------------------------------------------------------------------------

  function renderWorld() {
    var r = state.report;
    if (!r) return;

    state.activeGiftSlots = computeDynamicGiftSlots(r);

    var sourceNames = {
      demo: 'DEMO',
      local: 'LOCAL',
      github: isServedFromSprite() ? 'LIVE ON A SPRITE' : 'WEB COPY',
      'public-github': '@' + String(r.owner || 'visitor').toUpperCase(),
    };
    var srcEl = document.getElementById('source-label');
    if (srcEl) srcEl.textContent = sourceNames[r.source] || String(r.source || '').toUpperCase();

    var spriteLink = document.getElementById('sprite-museum-link');
    var spriteUrl = getSpriteMuseumUrl();
    if (spriteLink) {
      if (spriteUrl) spriteLink.href = spriteUrl;
      spriteLink.hidden = !spriteUrl || isServedFromSprite();
    }

    var backBtn = document.getElementById('btn-back-to-demo');
    if (backBtn) backBtn.hidden = !state.isLiveCustomReport;

    renderHeroBar();
    renderOvernightDispatch();
    updateCounters();
    renderGifts();
    resetHint();
  }

  function renderOvernightDispatch() {
    var el = document.getElementById('overnight-dispatch');
    var r = state.report;
    if (!el || !r) return;

    var od = r.overnightDispatch || null;
    var rounds = Array.isArray(r.rounds) ? r.rounds : [];
    var lastRound = rounds.length ? rounds[rounds.length - 1] : null;
    var exhibits = Array.isArray(r.exhibits) ? r.exhibits : [];

    var prExhibit = exhibits.find(hasPrBadge) || null;
    var draftPrObj = (od && od.draftPrOpened) || (prExhibit && prExhibit.fixProposal) || null;
    var reposCount =
      od && typeof od.reposAudited === 'number'
        ? od.reposAudited
        : (r.repos && r.repos.length) || (r.stats && r.stats.totalRepos) || 0;
    var newExhibitsFlagged = exhibits.filter(function (ex) { return Boolean(ex && ex.isNewThisRound); }).length;
    var newGiftsCount =
      od && typeof od.newGiftsCount === 'number'
        ? od.newGiftsCount
        : newExhibitsFlagged > 0
          ? newExhibitsFlagged
          : lastRound && typeof lastRound.newExhibits === 'number'
            ? lastRound.newExhibits
            : exhibits.length;

    // Hide overnight ribbon while hero form is expanded so the sky stays uncluttered
    if (!state.heroCompact) {
      el.hidden = true;
      return;
    }

    var isLivePreview = r.source === 'public-github' || (od && od.memorySource === 'live-preview');
    var parts = [];

    if (isLivePreview) {
      parts.push('@' + (r.owner || 'visitor'));
      parts.push(reposCount + (reposCount === 1 ? ' repo' : ' repos'));
      parts.push(exhibits.length + ' exhibits');
    } else {
      parts.push(r.source === 'github' ? 'Last Sprite round' : 'Sample round');
      parts.push(reposCount + ' repos');
      if (draftPrObj) {
        var prNum = draftPrObj.prNumber || draftPrObj.number;
        parts.push(prNum ? 'Draft PR #' + prNum : 'Draft PR preview');
      }
      if (newGiftsCount > 0) parts.push(newGiftsCount + ' new');
    }

    el.innerHTML =
      '<b aria-hidden="true">✦</b> ' +
      escapeHtml(parts.join(' · ')) +
      ' <span class="dispatch-cta">LOG ↗</span>';
    el.hidden = false;
  }

  function updateCounters() {
    var r = state.report;
    if (!r) return;
    var slots = state.activeGiftSlots || [];
    var openedCount = slots.filter(isSlotOpened).length;
    var totalSlots = slots.length;
    var totalEx = (r.exhibits || []).length;
    var absCount = countAbsolvedExhibits();

    var oEl = document.getElementById('opened-counter');
    if (oEl) oEl.textContent = openedCount + '/' + totalSlots + ' OPENED';

    var sweaterBtn = document.getElementById('btn-open-sweater');
    var sweaterLbl = document.getElementById('sweater-btn-label');
    var unlocked = totalSlots > 0 && openedCount >= totalSlots;
    if (sweaterBtn) {
      sweaterBtn.classList.toggle('is-unlocked', unlocked);
    }
    if (sweaterLbl) {
      if (unlocked) {
        sweaterLbl.textContent = 'SWEATER READY!';
      } else if (totalSlots > 0) {
        sweaterLbl.textContent = 'SWEATER (' + openedCount + '/' + totalSlots + ')';
      } else {
        sweaterLbl.textContent = 'SWEATER';
      }
    }

    if (global.MuseoScene && typeof global.MuseoScene.setAbsolvedRatio === 'function') {
      global.MuseoScene.setAbsolvedRatio(totalEx > 0 ? absCount / totalEx : 0);
    }
  }

  function showGiftPeekForSlot(slot) {
    var peek = document.getElementById('gift-peek');
    if (!peek || !slot || !slot.leadExhibit) return;
    var ex = slot.leadExhibit;
    var displayRef = ex.evidence.repo + '@' + getSafeShortRef(ex);
    peek.innerHTML =
      '<span>WING ' +
      escapeHtml(slot.wing.roman) +
      ' · ' +
      escapeHtml(slot.wing.title.toUpperCase()) +
      '</span>' +
      '<small>' +
      escapeHtml(ex.title) +
      ' · ' +
      escapeHtml(displayRef) +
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
    var slots = state.activeGiftSlots || [];
    var tourEx = state.tourActive ? state.tourOrder[state.tourIndex] : null;
    var freshDrop = Boolean(state.freshDropAnimation);
    state.freshDropAnimation = false;

    if (!slots.length) {
      container.innerHTML =
        '<div class="gifts-empty-card">' +
        '★ NICE LIST SAINT! ZERO NAUGHTY COMMITS FOUND FOR @' +
        escapeHtml(String(state.report.owner || 'user').toUpperCase()) +
        '.<br/><button type="button" id="btn-empty-knit" class="hero-compact-btn is-gold" style="margin-top:8px">✦ KNIT MY NICE LIST SWEATER</button>' +
        '</div>';
      var emptyKnit = document.getElementById('btn-empty-knit');
      if (emptyKnit) emptyKnit.addEventListener('click', function () { openSweaterDialog({ celebrateUnlock: true }); });
      return;
    }

    container.innerHTML = slots
      .map(function (slot, idx) {
        var isOpened = isSlotOpened(slot);
        var allAbsolved = slot.exhibits.length > 0 && slot.exhibits.every(isExhibitAbsolved);
        var isSpot = Boolean(tourEx && slot.exhibits.some(function (e) { return e.id === tourEx.id; }));
        var isDim = Boolean(tourEx && !isSpot);

        var cls = ['gift'];
        if (freshDrop) cls.push('is-fresh-drop');
        if (isOpened) cls.push('opened');
        if (allAbsolved) cls.push('absolved');
        if (isSpot) cls.push('is-spotlight');
        if (isDim) cls.push('is-dimmed');

        var boxSymbol = slot.isVault ? '#gift-vault' : '#gift-box';
        var ribbonHtml = '';
        if (slot.hasPr || slot.hasNew) {
          var ribbonText = slot.hasPr ? 'NEW · PR PREVIEW' : 'NEW';
          ribbonHtml =
            '<span class="gift-ribbon' +
            (slot.hasPr ? '' : ' is-new-only') +
            '">' +
            escapeHtml(ribbonText) +
            '</span>';
        }

        return (
          '<button type="button" class="' +
          cls.join(' ') +
          '" style="--i:' +
          idx +
          ';--gift-color:' +
          escapeHtml(slot.color) +
          '" data-slot-key="' +
          escapeHtml(slot.key) +
          '" data-wing="' +
          escapeHtml(slot.wingId) +
          '" data-idx="' +
          idx +
          '" aria-label="Unwrap gift ' +
          (idx + 1) +
          ': ' +
          escapeHtml(slot.wing.title) +
          ' — ' +
          escapeHtml(slot.leadExhibit.title) +
          '">' +
          ribbonHtml +
          '<svg aria-hidden="true"><use href="' +
          boxSymbol +
          '"/></svg>' +
          '<span class="gift-tag">' +
          escapeHtml(slot.shortTag) +
          '</span>' +
          '<span class="gift-count">' +
          escapeHtml(slot.subLabel) +
          '</span>' +
          '</button>'
        );
      })
      .join('');

    container.querySelectorAll('.gift').forEach(function (btn) {
      var idx = Number(btn.getAttribute('data-idx'));
      var slot = slots[idx];
      if (!slot) return;
      btn.addEventListener('mouseenter', function () {
        updateHintForSlot(slot);
        showGiftPeekForSlot(slot);
      });
      btn.addEventListener('focus', function () {
        updateHintForSlot(slot);
        showGiftPeekForSlot(slot);
      });
      btn.addEventListener('mouseleave', function () {
        resetHint();
        hideGiftPeek();
      });
      btn.addEventListener('blur', hideGiftPeek);
      btn.addEventListener('click', function (ev) {
        var rect = btn.getBoundingClientRect();
        var cx = ev.clientX || rect.left + rect.width / 2;
        var cy = ev.clientY || rect.top + rect.height / 2;
        if (global.MuseoScene) global.MuseoScene.triggerConfettiAt(cx, cy);
        if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
          global.MuseoAudio.playChime();
        }
        hideGiftPeek();
        openExhibitDialog(slot.leadExhibit.id, 'audio', slot.key);
      });
    });
  }

  function updateHintForSlot(slot) {
    var el = document.getElementById('hint');
    if (!el || !slot || !slot.leadExhibit) return;
    var ex = slot.leadExhibit;
    el.textContent =
      'UNWRAP ' +
      ex.catalogNumber +
      ' · ' +
      slot.wing.title.toUpperCase() +
      ' (' +
      ex.evidence.repo +
      '@' +
      getSafeShortRef(ex) +
      ')';
  }

  function resetHint() {
    var el = document.getElementById('hint');
    if (!el) return;
    if (state.tourActive && state.tourOrder[state.tourIndex]) {
      var cur = state.tourOrder[state.tourIndex];
      el.textContent = 'GUIDED TOUR · ' + cur.catalogNumber + ' — ' + cur.title.toUpperCase();
      return;
    }
    var slots = state.activeGiftSlots || [];
    var total = slots.length;
    var opened = slots.filter(isSlotOpened).length;
    if (total > 0 && opened >= total) {
      el.textContent = 'ALL GIFTS OPENED — YOUR UGLY SWEATER IS READY!';
    } else if (total > 0) {
      var left = total - opened;
      el.textContent =
        'UNWRAP ' +
        left +
        ' MORE ' +
        (left === 1 ? 'GIFT' : 'GIFTS') +
        ' TO UNLOCK YOUR SWEATER';
    } else {
      el.textContent = 'PASTE ANY PUBLIC GITHUB ABOVE';
    }
  }

  // ---------------------------------------------------------------------------
  // Native <dialog> Helpers (Preserves openExhibitId when stepping between pieces!)
  // ---------------------------------------------------------------------------

  function closeDialogById(id) {
    var dlg = document.getElementById(id);
    var wasExhibitOpen = id === 'exhibit-dialog' && Boolean(state.openExhibitId);
    if (dlg && dlg.open) dlg.close();
    if (id === 'exhibit-dialog' && (!dlg || !dlg.open)) {
      state.openExhibitId = null;
      if (global.MuseoScene && typeof global.MuseoScene.stopDioramaLoop === 'function') {
        global.MuseoScene.stopDioramaLoop();
      }
      if (wasExhibitOpen) {
        maybeTriggerSweaterAutoReveal();
      }
    }
  }

  function closeAllDialogs(exceptId) {
    ['exhibit-dialog', 'search-dialog', 'provenance-dialog', 'sweater-dialog', 'try-github-dialog'].forEach(function (id) {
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

  function findSlotIndexForDialog(exhibitId, explicitSlotKey) {
    var slots = state.activeGiftSlots || [];
    if (!slots.length) return -1;
    if (explicitSlotKey) {
      var byKey = slots.findIndex(function (s) { return s.key === explicitSlotKey; });
      if (byKey >= 0) return byKey;
    }
    var byLead = slots.findIndex(function (s) { return s.leadExhibit && s.leadExhibit.id === exhibitId; });
    if (byLead >= 0) return byLead;
    return slots.findIndex(function (s) {
      return s.exhibits && s.exhibits.some(function (item) { return item.id === exhibitId; });
    });
  }

  function openExhibitDialog(exhibitId, step, explicitSlotKey) {
    var ex = getExhibitById(exhibitId);
    if (!ex) return;
    var slotIdx = findSlotIndexForDialog(ex.id, explicitSlotKey);
    var resolvedSlot = slotIdx >= 0 ? state.activeGiftSlots[slotIdx] : null;
    state.openExhibitId = ex.id;
    state.openSlotKey = resolvedSlot ? resolvedSlot.key : explicitSlotKey || null;
    state.activeStep = step || 'audio';
    markExhibitSlotOpened(ex, state.openSlotKey);

    renderExhibitDialog(ex);
    openDialogById('exhibit-dialog');
    updateCounters();
    renderGifts();
    resetHint();
  }

  function renderExhibitDialog(ex) {
    var wing = getWingMeta(ex.wing);
    var wingExhibits = getExhibitsForWing(ex.wing);
    var absolved = isExhibitAbsolved(ex);
    var isVault = isVaultSealed(ex);
    var fp = ex.fixProposal || null;
    var prHref = fp ? safeGitHubPrUrl(fp.prUrl || fp.url) : null;
    var isLivePr = isLiveDraftPr(fp);

    var parcelNum = document.getElementById('dialog-parcel-num');
    if (parcelNum) parcelNum.textContent = ex.catalogNumber + ' · ' + formatSeverity(ex.severity);
    var wingTag = document.getElementById('dialog-wing-tag');
    if (wingTag) wingTag.textContent = 'WING ' + wing.roman + ' · ' + wing.title.toUpperCase();
    var prBadge = document.getElementById('dialog-pr-badge');
    if (prBadge) {
      if (fp) {
        var prNumHdr = fp.prNumber || fp.number;
        prBadge.textContent = isLivePr
          ? prNumHdr
            ? '✦ DRAFT PR #' + prNumHdr
            : '✦ DRAFT PR READY'
          : fp.isDemoPreview
            ? '✦ DRAFT PR PREVIEW'
            : '✦ SUGGESTED FIX';
        prBadge.hidden = false;
      } else {
        prBadge.textContent = '';
        prBadge.hidden = true;
      }
    }
    var srcTag = document.getElementById('dialog-source-tag');
    if (srcTag) {
      srcTag.textContent = ex.evidence.repo + '@' + getSafeShortRef(ex);
    }

    var pieceTabs = '';
    if (wingExhibits.length > 1) {
      pieceTabs =
        '<div class="piece-tabs" role="group" aria-label="Exhibits in this gift">' +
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
              escapeHtml(getSafeShortRef(item)) +
              '</button>'
            );
          })
          .join('') +
        '</div>';
    }

    var commitHref = isVault ? null : safeGitHubUrl(ex.evidence && ex.evidence.commitUrl);
    var ag = ex.audioguide || {};
    var durStr = global.MuseoAudio ? global.MuseoAudio.formatTime(ag.estimatedSeconds || 20) : '00:20';
    var audioLabel = ag.file ? 'DEEPGRAM AURA-2' : 'BROWSER VOICE';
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
      '>Auto voice (best neural)</option>' +
      '<option value="silent"' +
      (currentVoicePref === 'silent' ? ' selected' : '') +
      '>Subtitles only (no speech)</option>' +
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
    if (!isVault && ex.evidence && Array.isArray(ex.evidence.relatedCommits) && ex.evidence.relatedCommits.length) {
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
          '">COPY</button></div>'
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

    var dilemma = WING_DILEMMAS[ex.wing];
    var pickedOpt = state.quizMap[ex.wing] || null;
    var dilemmaHtml = '';
    if (dilemma) {
      var pickedObj = dilemma.options.find(function (o) { return o.id === pickedOpt; });
      dilemmaHtml =
        '<div class="quiz-box">' +
        '<div class="quiz-title">✦ Quick Curator Challenge · What would you do?</div>' +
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

    var fixProposalHtml = '';
    if (fp) {
      var fpBranch = fp.branch || fp.branchName || 'coal-commits/safe-fix';
      var fpSummary = fp.summary || fp.description || fp.title || '';
      var fpFilesRaw = Array.isArray(fp.files)
        ? fp.files
        : Array.isArray(fp.filesChanged)
          ? fp.filesChanged
          : Array.isArray(fp.changedFiles)
            ? fp.changedFiles
            : [];
      var fpFilesHtml = fpFilesRaw
        .map(function (item) {
          var fname = typeof item === 'string' ? item : (item && (item.path || item.filename)) || '';
          return fname ? '<span class="file-chip">' + escapeHtml(fname) + '</span>' : '';
        })
        .join('');
      var fpDiff = fp.diffPreview || fp.diff || fp.patch || '';
      var fpPrNumber = fp.prNumber || fp.number;
      var prActionHtml = isLivePr
        ? '<a class="pr-action-link" href="' +
          escapeHtml(prHref) +
          '" target="_blank" rel="noopener noreferrer">Review Draft PR' +
          (fpPrNumber ? ' #' + escapeHtml(fpPrNumber) : '') +
          ' ↗</a>'
        : '<span class="pr-demo-badge">' +
          (fp.isDemoPreview ? 'DEMO PREVIEW · NO PR OPENED' : 'NO PR OPENED') +
          '</span>';

      fixProposalHtml =
        '<div class="pr-card">' +
        '<div class="pr-card-head">' +
        '<span class="pr-card-title">' +
        (isLivePr
          ? '✦ Draft PR Waiting for Your Approval'
          : fp.isDemoPreview
            ? '✦ Draft PR Preview'
            : '✦ Suggested Fix') +
        '</span>' +
        prActionHtml +
        '</div>' +
        '<div class="pr-meta">' +
        '<span>Branch: <code>' +
        escapeHtml(fpBranch) +
        '</code></span>' +
        (fpDiff ? '<button type="button" id="btn-copy-diff" class="mini-btn">COPY DIFF</button>' : '') +
        '</div>' +
        (fpSummary ? '<p class="dialog-copy">' + escapeHtml(fpSummary) + '</p>' : '') +
        (fpFilesHtml ? '<div class="files-wrap">' + fpFilesHtml + '</div>' : '') +
        (fpDiff ? '<pre class="pr-diff">' + formatDiffHtml(fpDiff) + '</pre>' : '') +
        '</div>';
    }

    var originLineHtml = isVault
      ? '<div class="origin-line"><span>Vault Seal:</span><code>' +
        escapeHtml(getVaultSealCode(ex)) +
        '</code><button type="button" id="btn-copy-sha" class="mini-btn">COPY SEAL</button></div>' +
        '<div class="vault-seal-note">Commit sealed. Repository, author, date, message and files stay hidden so nobody can trace the key.</div>'
      : '<div class="origin-line"><span>Commit:</span><code>' +
        escapeHtml(ex.evidence.shortSha) +
        '</code><button type="button" id="btn-copy-sha" class="mini-btn">COPY SHA</button>' +
        (commitHref
          ? '<a href="' + escapeHtml(commitHref) + '" target="_blank" rel="noopener noreferrer">View on GitHub ↗</a>'
          : '') +
        '</div>';

    var shareSnippet = buildShareSnippet(ex);
    var postcardSvg = buildPostcardSvg(ex);

    var body = document.getElementById('dialog-body');
    if (!body) return;

    var filesCount = ((ex.evidence && ex.evidence.files) || []).length;
    // Keep curator postcard crisp (max 2 punchy sentences) to avoid walls of text
    var shortNote = String(ex.curatorNote || '')
      .split(/(?<=[.!?])\s+/)
      .slice(0, 2)
      .join(' ');
    var commitSpotlightHtml =
      '<div class="commit-spotlight">' +
      '<div class="commit-spotlight-head">' +
      '<span>' +
      escapeHtml(isVault ? 'SEALED COMMIT' : 'COMMIT MESSAGE') +
      '</span>' +
      '<span>' +
      escapeHtml(String(ex.evidence.date || '').slice(0, 10)) +
      (ex.evidence.localTime ? ' · ' + escapeHtml(ex.evidence.localTime) : '') +
      '</span>' +
      '</div>' +
      '<div class="commit-spotlight-msg">“' +
      formatRedactedExcerpt(ex.evidence.subject || '(no subject)') +
      '”</div>' +
      '<div class="commit-spotlight-meta">' +
      '<span>' +
      escapeHtml(ex.evidence.author || 'unknown') +
      '</span>' +
      (filesCount ? '<span>' + escapeHtml(filesCount) + (filesCount === 1 ? ' file' : ' files') + '</span>' : '') +
      '</div>' +
      '</div>';

    body.innerHTML =
      // LEFT COLUMN: Clean & Scannable — Repo, Title, Actual Commit, Brief Postcard, Link
      '<section class="letter">' +
      '<div class="letter-top-meta">' +
      '<div class="repo-label">' +
      escapeHtml(ex.evidence.repo) +
      '</div>' +
      '<span class="shame-pill">' +
      escapeHtml(ex.shameScore || 0) +
      '/100</span>' +
      '</div>' +
      '<h2 id="dialog-title">' +
      escapeHtml(ex.title) +
      '</h2>' +
      pieceTabs +
      commitSpotlightHtml +
      '<div class="journey-card' +
      (isVault ? ' is-vault' : '') +
      '">' +
      '<div class="postmark"><span>' +
      escapeHtml(wing.title) +
      '</span><time>' +
      escapeHtml(ex.catalogNumber) +
      '</time></div>' +
      '<blockquote>' +
      escapeHtml(shortNote) +
      '</blockquote>' +
      '</div>' +
      originLineHtml +
      (absolved
        ? '<span class="stamp-badge">✓ ABSOLVED</span>'
        : isVault
          ? '<span class="stamp-badge is-critica">REDACTED · 0 SECRETS EXPOSED</span>'
          : '') +
      '</section>' +
      // RIGHT COLUMN: Clean 3-Step Stage (Diorama + Audio, Evidence, Lesson)
      '<section class="arcade-panel" aria-label="Exhibit inspection">' +
      '<nav class="timeline" aria-label="Inspection steps">' +
      '<button type="button" data-step="audio" aria-pressed="' +
      (state.activeStep === 'audio' ? 'true' : 'false') +
      '">01 <span>Audio</span></button>' +
      '<button type="button" data-step="evidence" aria-pressed="' +
      (state.activeStep === 'evidence' ? 'true' : 'false') +
      '">02 <span>Evidence</span></button>' +
      '<button type="button" data-step="lesson" aria-pressed="' +
      (state.activeStep === 'lesson' ? 'true' : 'false') +
      '">03 <span>Fix</span></button>' +
      '</nav>' +
      // Step 1: Animated Pixel Diorama + Clean Audioguide Deck
      '<div class="step-panel" data-panel="audio"' +
      (state.activeStep !== 'audio' ? ' hidden' : '') +
      '>' +
      '<div class="diorama-frame" id="diorama-frame" title="Click to shake">' +
      '<canvas id="exhibit-canvas" width="240" height="140" aria-hidden="true"></canvas>' +
      '<span class="diorama-shake-hint">SHAKE</span>' +
      '</div>' +
      '<div class="audio-box">' +
      '<div class="audio-row">' +
      '<button type="button" id="stage-audio-play" class="audio-play">▶ PLAY AUDIOGUIDE</button>' +
      '<button type="button" id="stage-audio-speed" class="audio-speed">1.0x</button>' +
      '<span id="stage-audio-time" class="muted-mono">00:00 / ' +
      escapeHtml(durStr) +
      '</span>' +
      '</div>' +
      '<div class="audio-track"><div id="stage-audio-fill" class="audio-fill"></div></div>' +
      '<details class="share-details"><summary>Transcript &amp; voice</summary><div class="share-body">' +
      (!ag.file
        ? '<div class="voice-picker-row"><label for="stage-audio-voice" class="muted-mono">VOICE:</label>' +
          '<select id="stage-audio-voice" class="voice-select">' +
          voiceOptionsHtml +
          '</select></div>'
        : '') +
      '<p id="stage-audio-script" class="audio-script">' +
      escapeHtml(ag.script || '') +
      '</p>' +
      '</div></details>' +
      '</div>' +
      '</div>' +
      // Step 2: Verifiable Evidence (no duplicate commit subject!)
      '<div class="step-panel" data-panel="evidence"' +
      (state.activeStep !== 'evidence' ? ' hidden' : '') +
      '>' +
      (filesHtml ? '<div class="files-wrap">' + filesHtml + '</div>' : '') +
      '<pre class="code-receipt">' +
      formatRedactedExcerpt(ex.evidence.excerpt) +
      '</pre>' +
      relatedHtml +
      '</div>' +
      // Step 3: Draft PR + Crisp Lesson + Collapsible Extras
      '<div class="step-panel" data-panel="lesson"' +
      (state.activeStep !== 'lesson' ? ' hidden' : '') +
      '>' +
      fixProposalHtml +
      '<h3 class="lesson-h3">' +
      escapeHtml(lesson.title || 'Engineering lesson') +
      '</h3>' +
      '<p class="dialog-copy">' +
      escapeHtml(lesson.summary || '') +
      '</p>' +
      '<div class="abs-meter-row"><span>CHECKLIST</span><div class="abs-meter-bar"><div class="abs-meter-fill" style="width:' +
      pctDone +
      '%"></div></div><span>' +
      doneCount +
      '/' +
      checklist.length +
      '</span></div>' +
      '<div class="check-list">' +
      checksHtml +
      '</div>' +
      (dilemmaHtml
        ? '<details class="share-details"><summary>Quick Challenge</summary><div class="share-body">' +
          dilemmaHtml +
          '</div></details>'
        : '') +
      (cmdsHtml
        ? '<details class="share-details"><summary>Git commands</summary><div class="share-body">' +
          cmdsHtml +
          '</div></details>'
        : '') +
      '<details class="share-details"><summary>Share postcard (@flydotio)</summary>' +
      '<div class="share-body">' +
      postcardSvg +
      '<textarea readonly>' +
      escapeHtml(shareSnippet) +
      '</textarea>' +
      '<div class="audio-row">' +
      '<button type="button" id="btn-copy-share" class="flat-btn">COPY POST</button>' +
      '<button type="button" id="btn-download-svg" class="flat-btn">DOWNLOAD .SVG</button>' +
      '</div></div></details>' +
      '</div>' +
      (function () {
        var slots = state.activeGiftSlots || [];
        var curSlotIdx = findSlotIndexForDialog(ex.id, state.openSlotKey);
        var prevLabel = '← Previous gift';
        var nextLabel = 'Next gift →';
        if (slots.length > 1 && curSlotIdx >= 0) {
          var prevSlot = slots[(curSlotIdx - 1 + slots.length) % slots.length];
          var nextSlot = slots[(curSlotIdx + 1) % slots.length];
          prevLabel = '← ' + prevSlot.shortTag;
          nextLabel = nextSlot.shortTag + ' →';
        }
        return (
          '<div class="story-controls">' +
          '<button type="button" id="dialog-prev">' +
          escapeHtml(prevLabel) +
          '</button>' +
          (areAllGiftsOpened()
            ? '<button type="button" id="dialog-unveil-sweater" class="sweater-finale-btn">★ UNVEIL MY UGLY SWEATER</button>'
            : '') +
          '<button type="button" id="dialog-next">' +
          escapeHtml(nextLabel) +
          '</button>' +
          '</div>'
        );
      })() +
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

    var dioFrame = document.getElementById('diorama-frame');
    if (dioFrame) {
      dioFrame.addEventListener('click', function () {
        if (global.MuseoScene) global.MuseoScene.shakeDiorama();
        if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
          global.MuseoAudio.playChime();
        }
      });
    }

    document.querySelectorAll('[data-quiz-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var optId = btn.getAttribute('data-quiz-opt');
        state.quizMap[ex.wing] = optId;
        writeStorage(STORAGE_QUIZ, state.quizMap);
        var dilemma = WING_DILEMMAS[ex.wing];
        var chosen = dilemma && dilemma.options.find(function (o) { return o.id === optId; });
        if (chosen && chosen.correct) {
          if (global.MuseoAudio) global.MuseoAudio.playChime();
          showToast('✓ Nice List engineering choice!');
        }
        renderExhibitDialog(ex);
      });
    });

    var copySha = document.getElementById('btn-copy-sha');
    if (copySha) {
      copySha.addEventListener('click', function () {
        if (isVaultSealed(ex)) copyText(getVaultSealCode(ex), 'Vault seal copied');
        else copyText(ex.evidence.sha, 'Full SHA copied');
      });
    }

    var copyDiff = document.getElementById('btn-copy-diff');
    if (copyDiff && ex.fixProposal) {
      copyDiff.addEventListener('click', function () {
        var dText = ex.fixProposal.diffPreview || ex.fixProposal.diff || ex.fixProposal.patch || '';
        if (dText) copyText(dText, 'Fix diff copied');
      });
    }

    var cmds = (ex.lesson && ex.lesson.commands) || [];
    document.querySelectorAll('[data-copy-cmd]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-copy-cmd'));
        if (cmds[i]) copyText(cmds[i], 'Command copied');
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
          showToast('✓ ' + ex.catalogNumber + ' absolved — the star shines brighter');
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
            ? 'Subtitles-only mode enabled'
            : 'Audioguide voice updated',
        );
      });
    }

    var copyShare = document.getElementById('btn-copy-share');
    if (copyShare) copyShare.addEventListener('click', function () { copyText(buildShareSnippet(ex), '@flydotio post copied'); });

    var dlSvg = document.getElementById('btn-download-svg');
    if (dlSvg) {
      dlSvg.addEventListener('click', function () {
        downloadFile('postcard-' + ex.catalogNumber + '.svg', buildPostcardSvg(ex), 'image/svg+xml;charset=utf-8');
        showToast('Postcard SVG downloaded');
      });
    }

    var prevBtn = document.getElementById('dialog-prev');
    if (prevBtn) prevBtn.addEventListener('click', function () { stepDialogExhibit(-1); });
    var unveilBtn = document.getElementById('dialog-unveil-sweater');
    if (unveilBtn) {
      unveilBtn.addEventListener('click', function () {
        state.sweaterAutoShown = true;
        closeDialogById('exhibit-dialog');
        if (global.MuseoScene && typeof global.MuseoScene.triggerCelebration === 'function') {
          global.MuseoScene.triggerCelebration();
        }
        if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
          global.MuseoAudio.playChime();
        }
        openSweaterDialog({ celebrateUnlock: true });
      });
    }
    var nextBtn = document.getElementById('dialog-next');
    if (nextBtn) nextBtn.addEventListener('click', function () { stepDialogExhibit(1); });
  }

  function stepDialogExhibit(delta) {
    var slots = state.activeGiftSlots || [];
    if (slots.length > 0 && state.openExhibitId) {
      var curSlotIdx = findSlotIndexForDialog(state.openExhibitId, state.openSlotKey);
      var nextIdx =
        curSlotIdx >= 0
          ? (curSlotIdx + delta + slots.length) % slots.length
          : delta >= 0
            ? 0
            : slots.length - 1;
      var targetSlot = slots[nextIdx];
      if (targetSlot && targetSlot.leadExhibit) {
        openExhibitDialog(targetSlot.leadExhibit.id, state.activeStep, targetSlot.key);
        return;
      }
    }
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
            ? '❚❚ PAUSE AUDIOGUIDE'
            : st.status === 'paused'
              ? '▶ RESUME'
              : '▶ PLAY AUDIOGUIDE';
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
      if (tp) tp.textContent = st.status === 'paused' ? 'Resume' : 'Pause';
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
    if (lbl) lbl.textContent = 'STOP TOUR';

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
            showToast('Guided tour complete');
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
    if (lbl) lbl.textContent = 'GUIDED TOUR';
    renderGifts();
    resetHint();
  }

  // ---------------------------------------------------------------------------
  // Dialog 2: Search Archive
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
          state.searchModeLabel = data.mode === 'hybrid-pinecone' ? 'PINECONE HYBRID' : 'LOCAL API';
          renderSearchResults((data.results || []).map(function (x) { return x.exhibit || x; }));
        })
        .catch(function () { runLocalSearch(q, sev); });
      return;
    }
    runLocalSearch(q, sev);
  }

  function runLocalSearch(q, sev) {
    state.searchModeLabel = 'LOCAL INDEX';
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
    if (sum) sum.textContent = filtered.length + ' exhibit(s) found';

    var listEl = document.getElementById('search-results');
    if (!listEl) return;
    if (!filtered.length) {
      listEl.innerHTML = '<p class="muted-mono">No matches. Try "secret", "3am", "revert", "fix", or "final".</p>';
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
          escapeHtml(formatSeverity(ex.severity)) +
          (isExhibitAbsolved(ex) ? ' · ✓ ABSOLVED' : '') +
          '</div><strong style="font-size:15px">' +
          escapeHtml(ex.title) +
          '</strong><div class="muted-mono">' +
          escapeHtml(ex.evidence.repo + '@' + getSafeShortRef(ex)) +
          '</div></div><span class="muted-mono" style="color:var(--mint)">OPEN →</span></button>'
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
    var od = r.overnightDispatch || null;

    var dispatchHtml = '';
    if (od) {
      var odPr = od.draftPrOpened || null;
      var odPrHref = odPr ? safeGitHubPrUrl(odPr.prUrl || odPr.url) : null;
      var odIsLive = isLiveDraftPr(odPr);
      var stepsHtml = Array.isArray(od.steps) && od.steps.length
        ? '<ul class="dispatch-steps">' +
          od.steps
            .map(function (st) { return '<li>' + escapeHtml(st) + '</li>'; })
            .join('') +
          '</ul>'
        : '';
      dispatchHtml =
        '<div class="dispatch-card">' +
        '<div class="pr-card-head">' +
        '<span class="pr-card-title">' +
        (r.source === 'public-github' ? '✦ Scan Log' : '✦ While You Slept · Overnight Agent Dispatch') +
        '</span>' +
        (odPr
          ? odIsLive
            ? '<a class="pr-action-link" href="' +
              escapeHtml(odPrHref) +
              '" target="_blank" rel="noopener noreferrer">Review Draft PR' +
              (odPr.prNumber ? ' #' + escapeHtml(odPr.prNumber) : '') +
              ' ↗</a>'
            : '<span class="pr-demo-badge">DEMO PREVIEW · NO PR OPENED</span>'
          : '') +
        '</div>' +
        (od.headline ? '<p class="dialog-copy">' + escapeHtml(od.headline) + '</p>' : '') +
        '<div class="muted-mono">' +
        (r.source === 'public-github' ? 'Scanned: ' : 'Woke: ') +
        escapeHtml(formatClockAmPm(od.wokeAt)) +
        ' · Memory: ' +
        escapeHtml(od.memorySource || 'none') +
        ' · Repos: ' +
        escapeHtml(od.reposAudited != null ? od.reposAudited : (r.repos || []).length) +
        '</div>' +
        stepsHtml +
        '</div>';
    }

    var fromSprite = r.source === 'github';
    var servedFromSprite = isServedFromSprite();
    var spriteUrl = getSpriteMuseumUrl();
    var whereText = fromSprite
      ? servedFromSprite
        ? 'This page is served by the Fly.io Sprite that curated the museum. The connector states below come from its latest round.'
        : 'The museum was curated inside a Fly.io Sprite. This page is a copy served from another host, so the connector states below are the ones the Sprite recorded in that round.'
      : r.source === 'public-github'
        ? "This scan read GitHub's public API without credentials. It did not use a Sprite or its connectors."
        : r.source === 'local'
          ? 'This museum was curated from local Git checkouts. No connector was used.'
          : 'This is the sample exhibition, built from two reproducible demo repositories. No connector was used for it.';
    var whereHtml =
      '<h3 class="prov-h3">Where this runs</h3>' +
      '<p class="dialog-copy">' +
      escapeHtml(whereText) +
      (spriteUrl && !servedFromSprite
        ? ' <a class="pr-action-link" href="' +
          escapeHtml(spriteUrl) +
          '" target="_blank" rel="noopener noreferrer">Open the museum on its Sprite ↗</a>'
        : '') +
      '</p>';

    var linked = connectors.filter(function (c) { return c.status === 'connected'; });
    var optional = connectors.filter(function (c) { return c.status !== 'connected'; });
    var connectorsHtml = !fromSprite
      ? ''
      : '<h3 class="prov-h3">Sprites 2 Connectors</h3>' +
        '<div class="prov-grid">' +
        linked
          .map(function (c) {
            return (
              '<div class="prov-box"><strong>' +
              escapeHtml('✓ ' + String(c.provider).toUpperCase() + ' · CONNECTED') +
              '</strong><span>' +
              escapeHtml(c.gatewayBaseUrl || c.detail || '') +
              '</span></div>'
            );
          })
          .join('') +
        '</div>' +
        (optional.length
          ? '<p class="muted-mono">Optional and not connected in this round: ' +
            escapeHtml(optional.map(function (c) { return c.provider; }).join(', ')) +
            '.</p>'
          : '');
    var hoursZone = prov.commitHoursTimeZone;

    body.innerHTML =
      '<h2 id="prov-title" class="dialog-h2">Zero-Trust Provenance &amp; Nightly Rounds</h2>' +
      whereHtml +
      connectorsHtml +
      dispatchHtml +
      '<div class="prov-grid">' +
      '<div class="prov-box"><strong>✓ Zero credentials on disk</strong><span>' +
      (fromSprite
        ? 'All access tokens stay inside the external Fly.io Sprites 2 gateway.'
        : 'No credential was used to build this exhibition.') +
      '</span></div>' +
      (fromSprite
        ? '<div class="prov-box"><strong>✓ Strict internal gateway</strong><span>' +
          escapeHtml(prov.gatewayHost || 'http://sprite.internal/v1/gateway/*') +
          '</span></div>'
        : '') +
      '<div class="prov-box"><strong>✓ Zero-Link Vault sealing</strong><span>Sensitive commits are scrubbed &amp; link-sealed so public exhibits never leak secret URLs.</span></div>' +
      '<div class="prov-box"><strong>✓ Redacted before persistence</strong><span>' +
      escapeHtml(prov.secretsRedactedBeforePersist || 0) +
      ' secret(s) scrubbed before storing, speaking, or archiving.</span></div>' +
      '</div>' +
      '<div class="kv-cell"><span>Catalog Integrity Receipt (receipt.json SHA-256)</span><strong>' +
      escapeHtml(r.receiptSha256 || '—') +
      '</strong></div>' +
      (hoursZone
        ? '<p class="muted-mono">Commit hours are shown in ' + escapeHtml(hoursZone) + '.</p>'
        : '') +
      '<h3 class="prov-h3">Nightly Curatorial Rounds (' +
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
            ' new · Total: ' +
            escapeHtml(rd.totalExhibitsAfter) +
            ' · Connectors: ' +
            escapeHtml((rd.connectorsUsed || []).join(', ')) +
            '</div></div>'
          );
        })
        .join('');

    openDialogById('provenance-dialog');
  }

  // ---------------------------------------------------------------------------
  // Dialog 4: Knit My Ugly Christmas Git Sweater
  // ---------------------------------------------------------------------------

  function openSweaterDialog(opts) {
    var r = state.report;
    if (!r) return;
    var celebrate = Boolean(opts && opts.celebrateUnlock);
    openDialogById('sweater-dialog');

    var banner = document.getElementById('sweater-unlock-banner');
    if (banner) banner.hidden = !celebrate;

    var wrap = document.getElementById('sweater-canvas-wrap');
    if (wrap) {
      wrap.classList.remove('is-knitting');
      void wrap.offsetWidth;
      wrap.classList.add('is-knitting');
    }

    var canvas = document.getElementById('sweater-canvas');
    var ribbon = document.getElementById('sweater-archetype-ribbon');
    var bar = document.getElementById('sweater-archetype-bar');
    var shareBox = document.getElementById('sweater-share-preview');
    var studio = global.MuseoSweater;

    if (!studio || typeof studio.renderSweaterCanvas !== 'function') {
      if (ribbon) ribbon.textContent = 'LOADING STUDIO';
      if (bar) {
        bar.innerHTML =
          '<span class="sweater-archetype-title">Sweater Studio unavailable</span>' +
          '<span class="sweater-badge">RELOAD PAGE</span>';
      }
      if (shareBox) {
        shareBox.value =
          'My Coal & Commits holiday audit for @' +
          (r.owner || 'dev') +
          ' for @flydotio #FlyHackmas';
      }
      return;
    }

    var archetype =
      typeof studio.getArchetype === 'function'
        ? studio.getArchetype(r)
        : { title: 'HOLIDAY COMMITTER', badge: 'FLY HACK-MAS', color: '#ffda7a' };

    if (ribbon) ribbon.textContent = archetype.badge || 'UGLY GIT SWEATER';
    if (bar) {
      bar.innerHTML =
        '<div><div class="muted-mono">@' +
        escapeHtml(r.owner || 'developer') +
        ' · ARCHETYPE</div><div class="sweater-archetype-title">' +
        escapeHtml(archetype.title || 'HOLIDAY COMMITTER') +
        '</div></div><span class="sweater-badge">' +
        escapeHtml(archetype.badge || 'KNITTED LIVE') +
        '</span>';
    }

    if (canvas) {
      studio.renderSweaterCanvas(canvas, r);
    }

    if (shareBox) {
      shareBox.value =
        typeof studio.buildSweaterShareCopy === 'function'
          ? studio.buildSweaterShareCopy(r)
          : 'Just knitted my Ugly Christmas Git Sweater on Coal & Commits for @flydotio #FlyHackmas!';
    }
  }

  // ---------------------------------------------------------------------------
  // Dialog 5: Try Your GitHub (Server API + Static Browser Fallback)
  // ---------------------------------------------------------------------------

  function parseGitHubInputClient(rawInput) {
    if (typeof rawInput !== 'string') {
      throw new Error('Enter a public GitHub username, owner/repo, or github.com URL.');
    }
    var trimmed = rawInput.trim().replace(/^@+/, '');
    if (!trimmed || trimmed.length > 220) {
      throw new Error('Enter a valid public GitHub username or github.com link.');
    }
    if (/(?:\\|%2e|%2f|%5c)/i.test(trimmed) || /(?:^|\/)\.\.?(?:\/|$)/.test(trimmed)) {
      throw new Error('Invalid characters or path traversal in GitHub input.');
    }

    var segments;
    if (/^https?:\/\//i.test(trimmed) || /^(?:www\.)?github\.com\//i.test(trimmed)) {
      var normalized = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
      var parsed;
      try {
        parsed = new URL(normalized);
      } catch (_err) {
        throw new Error('Invalid GitHub URL.');
      }
      var host = parsed.hostname.toLowerCase();
      if (host !== 'github.com' && host !== 'www.github.com') {
        throw new Error('Only public github.com links are accepted.');
      }
      if (parsed.port) {
        throw new Error('Custom ports are not allowed in GitHub URLs.');
      }
      if (parsed.username || parsed.password) {
        throw new Error('GitHub URLs must not contain embedded credentials.');
      }
      segments = parsed.pathname
        .replace(/\.git$/i, '')
        .split('/')
        .filter(Boolean);
    } else {
      if (/:\/\//.test(trimmed)) {
        throw new Error('Only public github.com links are accepted.');
      }
      segments = trimmed
        .replace(/\.git$/i, '')
        .replace(/^\/+|\/+$/g, '')
        .split('/')
        .filter(Boolean);
      if (segments.length > 2) {
        throw new Error('Enter a GitHub username or owner/repo slug.');
      }
    }

    if (!segments.length) {
      throw new Error('Enter a GitHub username or repository link (e.g. github.com/octocat).');
    }

    var owner = segments[0];
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner)) {
      throw new Error('Invalid GitHub username: "' + owner.slice(0, 40) + '".');
    }

    if (segments.length === 1) {
      return { kind: 'user', owner: owner };
    }

    var repoName = segments[1];
    if (!/^[A-Za-z0-9_.-]{1,100}$/.test(repoName) || repoName === '.' || repoName === '..') {
      throw new Error('Invalid GitHub repository name: "' + repoName.slice(0, 40) + '".');
    }
    return { kind: 'repo', owner: owner, repo: repoName, fullName: owner + '/' + repoName };
  }

  var CLIENT_SECRET_PATTERNS = [
    /gh[pous]_[A-Za-z0-9]{20,}/g,
    /github_pat_[A-Za-z0-9_]{20,}/g,
    /AKIA[0-9A-Z]{16}/g,
    /sk_(?:live|test)_[A-Za-z0-9]{16,}/g,
    /sk-[A-Za-z0-9_-]{24,}/g,
    /xox[baprs]-[A-Za-z0-9-]{10,}/g,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  ];

  var CLIENT_ASSIGNMENT_SECRET_RE =
    /((?:api[_-]?key|secret|token|password|passwd|private[_-]?key)\s*[:=]\s*['"]?)([A-Za-z0-9/+=._-]{16,})(['"]?)/gi;

  function detectAndRedactClientText(text) {
    var src = String(text || '');
    var found = false;
    var out = src;
    CLIENT_SECRET_PATTERNS.forEach(function (re) {
      re.lastIndex = 0;
      if (re.test(out)) {
        found = true;
        re.lastIndex = 0;
        out = out.replace(re, '[REDACTED-SECRET]');
      }
    });
    CLIENT_ASSIGNMENT_SECRET_RE.lastIndex = 0;
    if (CLIENT_ASSIGNMENT_SECRET_RE.test(out)) {
      found = true;
      CLIENT_ASSIGNMENT_SECRET_RE.lastIndex = 0;
      out = out.replace(CLIENT_ASSIGNMENT_SECRET_RE, '$1[REDACTED-SECRET]$3');
    }
    return { text: out, found: found };
  }

  var CLIENT_TEST_PATH_RE =
    /(?:^|\/)(?:tests?|__tests__|specs?|fixtures?|mocks?|__mocks__|examples?|samples?|seed(?:er)?s?|e2e)\/|\.(?:test|spec|fixture|mock|stories)\.[a-z]+$|(?:^|\/)\.env\.(?:example|sample|template|dist)$/i;
  var CLIENT_WEAK_VALUE_RE =
    /pass(?:word|wd)?|contrase|secret|token|clave|example|sample|demo|dummy|fake|mock|test|local|default|admin|change|your|placeholder|qwerty|1234|abcd|x{4,}/i;

  function clientEntropy(value) {
    var counts = {};
    value.split('').forEach(function (ch) { counts[ch] = (counts[ch] || 0) + 1; });
    return Object.keys(counts).reduce(function (bits, ch) {
      var p = counts[ch] / value.length;
      return bits - p * Math.log2(p);
    }, 0);
  }

  /**
   * Masking is broad because it costs nothing. A Vault gift is an accusation, so it needs an added
   * line holding a provider key, a real private key, or a strong quoted literal outside test files.
   */
  function clientCommitHasCredibleSecret(commit) {
    var assignRe =
      /(?:api[_-]?key|secret|token|password|passwd|private[_-]?key)[\w-]*["']?\s*[:=]\s*(["'])([A-Za-z0-9/+=._-]{10,})\1/gi;
    function check(path, text) {
      var inTests = CLIENT_TEST_PATH_RE.test(path || '');
      var providerHit = CLIENT_SECRET_PATTERNS.some(function (re) {
        return (text.match(new RegExp(re.source, 'g')) || []).some(function (value) {
          if (/^-----BEGIN/.test(value)) {
            var keyBody = value
              .split('\n')
              .map(function (line) { return line.replace(/^\+/, '').trim(); })
              .filter(function (line) { return line && !/^-----|:/.test(line); })
              .join('');
            return !inTests && keyBody.length >= 60 && /^(?:M[A-Za-z0-9+/]{2}|b3BlbnNzaC1rZXk)/.test(keyBody);
          }
          return !inTests && !/EXAMPLE(?:KEY)?$/.test(value) && clientEntropy(value) >= 2.5;
        });
      });
      if (providerHit || inTests) return providerHit;
      var m;
      while ((m = assignRe.exec(text))) {
        var v = m[2];
        if (/[a-z]/i.test(v) && /\d/.test(v) && !CLIENT_WEAK_VALUE_RE.test(v) && clientEntropy(v) >= 3) return true;
      }
      return false;
    }
    return (
      check('', commit.message) ||
      commit.files.some(function (f) {
        var added = f.patch
          .split('\n')
          .filter(function (line) { return !/^-(?!--)/.test(line); })
          .join('\n');
        return check(f.path, added);
      })
    );
  }

  function getVisitorTimeZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch (err) {
      return 'UTC';
    }
  }

  /** GitHub reports UTC. Rewrite the same instant with the visitor's own clock and offset. */
  function toVisitorIso(iso) {
    if (typeof iso !== 'string' || !/(?:Z|\+00:?00)$/.test(iso)) return iso;
    var d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return iso;
    var off = -d.getTimezoneOffset();
    if (off === 0) return iso;
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return (
      d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) +
      (off < 0 ? '-' : '+') + pad(Math.floor(Math.abs(off) / 60)) + ':' + pad(Math.abs(off) % 60)
    );
  }

  /** Random on purpose: a seal computed from the commit could be tested against public commits. */
  function makeClientVaultSeal() {
    var bytes = new Uint8Array(4);
    global.crypto.getRandomValues(bytes);
    var hex = Array.from(bytes)
      .map(function (n) { return n.toString(16).padStart(2, '0'); })
      .join('')
      .toUpperCase();
    return {
      sha: 'VAULT-SEAL-' + hex,
      shortSha: 'SEAL-' + hex.slice(0, 4),
      hex: hex,
    };
  }

  function parseClientLocalClock(iso) {
    if (typeof iso !== 'string') return null;
    var m = iso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    if (!m) return null;
    var hour = Number(m[2]);
    var minute = Number(m[3]);
    if (hour > 23 || minute > 59) return null;
    return {
      date: m[1],
      hour: hour,
      minute: minute,
      hhmm: m[2] + ':' + m[3],
    };
  }

  function fetchPublicGitHubBrowser(path) {
    return fetch('https://api.github.com' + path, {
      method: 'GET',
      headers: { Accept: 'application/vnd.github+json' },
    }).then(function (res) {
      if (res.status === 404) {
        var e404 = new Error('GitHub user or public repository was not found.');
        e404.statusCode = 404;
        throw e404;
      }
      if (res.status === 403 || res.status === 429) {
        var e429 = new Error(
          'GitHub public API rate limit reached (60 req/hr per IP). Try a single owner/repo link or retry in a few minutes.',
        );
        e429.statusCode = 429;
        throw e429;
      }
      if (!res.ok) {
        throw new Error('GitHub returned HTTP ' + res.status + '.');
      }
      return res.json();
    });
  }

  function makeClientExhibit(opts) {
    var isVault = opts.wing === 'boveda-censurada';
    var redTitle = detectAndRedactClientText(opts.title);
    var redNote = detectAndRedactClientText(opts.curatorNote);
    var redSubj = detectAndRedactClientText(opts.subject);
    var redExcerpt = detectAndRedactClientText(opts.excerpt);
    var redLessonSummary = detectAndRedactClientText(opts.lessonSummary);
    var redScript = detectAndRedactClientText(redNote.text + ' ' + redLessonSummary.text);
    var seal = isVault ? makeClientVaultSeal() : null;
    var cleanSha = isVault ? seal.sha : opts.sha;
    var cleanShort = isVault ? seal.shortSha : String(opts.sha || '').slice(0, 7);
    var cleanUrl = isVault ? null : 'https://github.com/' + opts.repo + '/commit/' + opts.sha;
    var cleanRelated = isVault
      ? []
      : (opts.relatedCommits || []).map(function (rc) {
          return {
            shortSha: rc.shortSha,
            subject: detectAndRedactClientText(rc.subject).text,
            commitUrl: rc.commitUrl,
          };
        });

    return {
      id: isVault
        ? 'boveda-censurada--sealed--' + seal.hex.toLowerCase()
        : opts.wing + '--' + opts.repo.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '--' + cleanShort,
      catalogNumber: opts.catalogNumber,
      wing: opts.wing,
      severity: opts.severity,
      shameScore: opts.shameScore,
      title: redTitle.text,
      curatorNote: redNote.text,
      isNewThisRound: true,
      evidence: {
        repo: isVault ? 'Sealed' : opts.repo,
        sha: cleanSha,
        shortSha: cleanShort,
        commitUrl: cleanUrl,
        author: isVault ? 'Sealed' : opts.author || opts.repo.split('/')[0],
        date: isVault ? null : opts.date,
        localTime: isVault ? null : opts.localTime || String(opts.date || '').slice(0, 10),
        subject: isVault ? 'Commit details sealed' : redSubj.text,
        files: isVault ? [] : opts.files || [],
        excerpt: redExcerpt.text,
        redacted: Boolean(
          isVault ||
            redTitle.found ||
            redNote.found ||
            redSubj.found ||
            redExcerpt.found ||
            redLessonSummary.found,
        ),
        vaultSealed: isVault,
        relatedCommits: cleanRelated,
      },
      audioguide: {
        file: null,
        estimatedSeconds: 18,
        script: redScript.text,
      },
      lesson: {
        title: detectAndRedactClientText(opts.lessonTitle).text,
        summary: redLessonSummary.text,
        whyItMatters: opts.whyItMatters || '',
        guardrail: opts.guardrail || '',
        commands: opts.commands || [],
        checklist: opts.checklist || [
          { id: 'c1', text: 'Inspect the commit history and verify remediation' },
          { id: 'c2', text: 'Add a lightweight guardrail so it stays off the Naughty List' },
        ],
      },
    };
  }

  function auditPublicGitHubClient(rawInput, onStatus) {
    var target = parseGitHubInputClient(rawInput);
    var notify = typeof onStatus === 'function' ? onStatus : function () {};
    var hourlyAll = Array.from({ length: 24 }, function () { return 0; });
    var warnings = [];

    notify(
      target.kind === 'repo'
        ? 'Fetching public repository ' + target.fullName + '…'
        : 'Listing public repositories for @' + target.owner + '…',
    );

    var reposPromise =
      target.kind === 'repo'
        ? fetchPublicGitHubBrowser(
            '/repos/' + encodeURIComponent(target.owner) + '/' + encodeURIComponent(target.repo),
          ).then(function (info) {
            if (info && info.private) throw new Error('Only public GitHub repositories can be audited.');
            return [info];
          })
        : fetchPublicGitHubBrowser(
            '/users/' + encodeURIComponent(target.owner) + '/repos?type=owner&sort=pushed&direction=desc&per_page=10',
          ).then(function (list) {
            if (!Array.isArray(list)) throw new Error('Unexpected response while listing public repositories.');
            return list
              .filter(function (r) { return r && !r.private && !r.fork && !r.archived; })
              .slice(0, 4);
          });

    return reposPromise.then(function (repoList) {
      var repoRecords = [];
      var chain = Promise.resolve();

      repoList.forEach(function (repoInfo, rIdx) {
        chain = chain.then(function () {
          var fullName = repoInfo.full_name;
          var parts = fullName.split('/');
          notify('Inspecting commits in ' + fullName + ' (' + (rIdx + 1) + '/' + repoList.length + ')…', 2);
          return fetchPublicGitHubBrowser(
            '/repos/' + encodeURIComponent(parts[0]) + '/' + encodeURIComponent(parts[1]) + '/commits?per_page=16',
          )
            .then(function (summaries) {
              if (!Array.isArray(summaries) || !summaries.length) return;
              var commits = [];
              var detailChain = Promise.resolve();
              summaries.forEach(function (summary, idx) {
                detailChain = detailChain.then(function () {
                  var sha = summary && summary.sha;
                  if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/i.test(sha)) return;
                  var detailPromise =
                    idx < 5
                      ? fetchPublicGitHubBrowser(
                          '/repos/' +
                            encodeURIComponent(parts[0]) +
                            '/' +
                            encodeURIComponent(parts[1]) +
                            '/commits/' +
                            sha,
                        ).catch(function (err) {
                          if (err && err.statusCode === 429) {
                            warnings.push(fullName + ': rate limit hit during detail fetch; partial audit shown.');
                          }
                          return null;
                        })
                      : Promise.resolve(null);

                  return detailPromise.then(function (detail) {
                    var cObj = (detail && detail.commit) || summary.commit || {};
                    var date = toVisitorIso(
                      (cObj.author && cObj.author.date) ||
                        (cObj.committer && cObj.committer.date) ||
                        new Date().toISOString(),
                    );
                    var clk = parseClientLocalClock(date);
                    if (clk) hourlyAll[clk.hour] += 1;
                    var files =
                      detail && Array.isArray(detail.files)
                        ? detail.files.map(function (f) {
                            return {
                              path: String(f.filename || ''),
                              status: String(f.status || 'modified'),
                              additions: Number(f.additions) || 0,
                              deletions: Number(f.deletions) || 0,
                              patch: String(f.patch || '').slice(0, 4000),
                            };
                          })
                        : [];
                    commits.push({
                      repo: fullName,
                      sha: sha,
                      author:
                        (detail && detail.author && detail.author.login) ||
                        (summary && summary.author && summary.author.login) ||
                        (cObj.author && cObj.author.name) ||
                        parts[0],
                      date: date,
                      subject: String(cObj.message || '').split('\n')[0].trim(),
                      message: String(cObj.message || ''),
                      isMerge: Array.isArray(summary.parents) && summary.parents.length > 1,
                      files: files,
                    });
                  });
                });
              });

              return detailChain.then(function () {
                repoRecords.push({
                  repo: fullName,
                  url: 'https://github.com/' + fullName,
                  defaultBranch: repoInfo.default_branch || 'main',
                  commitsInspected: commits.length,
                  commits: commits,
                });
              });
            })
            .catch(function (err) {
              if (err && err.statusCode === 429) throw err;
              warnings.push(fullName + ': ' + (err && err.message ? err.message : 'could not read commits'));
            });
        });
      });

      return chain.then(function () {
        notify('Wrapping holiday exhibits & sealing the Vault…');
        var rawCandidates = [];
        var takenByWing = {};

        function pushCandidate(wing, exObj) {
          if ((takenByWing[wing] || 0) >= 2) return;
          takenByWing[wing] = (takenByWing[wing] || 0) + 1;
          rawCandidates.push(exObj);
        }

        repoRecords.forEach(function (rec) {
          var fixStreak = [];

          // A sealed commit shows up in the Vault and nowhere else, or its other gift would link to it.
          rec.commits = rec.commits.filter(function (c) {
            if (!clientCommitHasCredibleSecret(c)) return true;
            pushCandidate('boveda-censurada', {
              wing: 'boveda-censurada',
              severity: 'critica',
              shameScore: 98,
              title: 'Sealed Secret Pattern Caught in Public History',
              curatorNote:
                'A credential-shaped value appeared in public history and was scrubbed on contact. The label gives no repository, date, message or path, because any of them could lead a visitor to the key.',
              excerpt: '[REDACTED-SECRET]',
              lessonTitle: 'Rotate exposed credentials and keep tokens in a gateway',
              lessonSummary: 'Never commit secrets to Git history: rotate immediately and use a zero-disk secret connector.',
              guardrail: 'Enable GitHub Push Protection and a pre-commit secret scanner.',
              commands: ['gitleaks detect --source . --redact'],
            });
            return false;
          });

          rec.commits.forEach(function (c) {
            var filePaths = c.files.map(function (f) { return f.path; });
            var totalLines = c.files.reduce(function (acc, f) { return acc + f.additions + f.deletions; }, 0);

            var ghostFiles = filePaths.filter(function (p) {
              return /(?:_old|_bak|_backup|_copy|final[_-]?v?\d|new2|\.bak$|\.orig$)/i.test(p);
            });
            if (ghostFiles.length || /(?:final[_-]?v?\d|backup|copy)/i.test(c.subject)) {
              pushCandidate('archivo-inmortal', {
                wing: 'archivo-inmortal',
                severity: 'media',
                shameScore: 76,
                title: 'Ghost Copy Spotted: ' + (ghostFiles[0] || c.subject.slice(0, 36)),
                curatorNote:
                  'Versioned filename copies haunt repositories long after Git branches could have handled the experiment.',
                repo: rec.repo,
                sha: c.sha,
                author: c.author,
                date: c.date,
                localTime: (parseClientLocalClock(c.date) || {}).hhmm || '',
                subject: c.subject,
                files: (ghostFiles.length ? ghostFiles : filePaths).slice(0, 6),
                excerpt: 'Files:\n' + (ghostFiles.length ? ghostFiles : filePaths).slice(0, 8).join('\n'),
                lessonTitle: 'Let Git branches replace _old and _final_v2 copies',
                lessonSummary: 'Keep one canonical filename and use Git tags or branches for historical snapshots.',
                guardrail: 'Add a CI check rejecting *_old*, *_backup*, and *final_v2* filenames.',
                commands: ['git rm --cached ' + (ghostFiles[0] || 'legacy_copy.txt')],
              });
            }

            if (/^(?:revert|rollback|undo)\b/i.test(c.subject)) {
              pushCandidate('borrar-y-pegar', {
                wing: 'borrar-y-pegar',
                severity: 'alta',
                shameScore: 84,
                title: 'Production Pendulum: ' + c.subject.slice(0, 44),
                curatorNote:
                  'A swift revert captured in amber — proof that shipping and un-shipping is a universal rite of passage.',
                repo: rec.repo,
                sha: c.sha,
                author: c.author,
                date: c.date,
                localTime: (parseClientLocalClock(c.date) || {}).hhmm || '',
                subject: c.subject,
                files: filePaths.slice(0, 6),
                excerpt: c.message.slice(0, 420),
                lessonTitle: 'One clean revert, then isolate root cause on a branch',
                lessonSummary: 'Use git bisect and a regression test before re-applying reverted work.',
                guardrail: 'Require a regression test on any PR that re-introduces reverted code.',
                commands: ['git bisect start', 'git bisect bad HEAD'],
              });
            }

            var clk = parseClientLocalClock(c.date);
            if (clk && (clk.hour >= 1 && (clk.hour < 5 || (clk.hour === 5 && clk.minute <= 30)))) {
              pushCandidate('madrugada-panico', {
                wing: 'madrugada-panico',
                severity: 'alta',
                shameScore: 88,
                title: 'Late-Night Commit at ' + clk.hhmm + ': "' + c.subject.slice(0, 32) + '"',
                curatorNote:
                  'Authored at ' + clk.hhmm + ' when everyone else was asleep and caffeine was doing the code review.',
                repo: rec.repo,
                sha: c.sha,
                author: c.author,
                date: c.date,
                localTime: clk.hhmm,
                subject: c.subject,
                files: filePaths.slice(0, 6),
                excerpt: c.message.slice(0, 420),
                lessonTitle: 'Protect main during witching hours',
                lessonSummary: 'Route late-night fixes to draft PRs with automated CI before merging after sleep.',
                guardrail: 'Require PR review on main for non-emergency hours.',
                commands: ['git checkout -b hotfix/morning-review'],
              });
            }

            if (
              (c.files.length >= 8 || totalLines >= 250) &&
              (c.subject.length <= 24 || /^(?:update|wip|changes|misc|commit|stuff|init|refactor)$/i.test(c.subject))
            ) {
              pushCandidate('gran-commit-unico', {
                wing: 'gran-commit-unico',
                severity: 'alta',
                shameScore: 85,
                title: 'The Grand Monolith: "' + c.subject.slice(0, 30) + '"',
                curatorNote:
                  c.files.length +
                  ' files and ' +
                  totalLines +
                  ' changed lines packed under a single terse message.',
                repo: rec.repo,
                sha: c.sha,
                author: c.author,
                date: c.date,
                localTime: (parseClientLocalClock(c.date) || {}).hhmm || '',
                subject: c.subject,
                files: filePaths.slice(0, 8),
                excerpt:
                  c.subject +
                  '\n(' +
                  c.files.length +
                  ' files, ' +
                  totalLines +
                  ' lines changed)\n' +
                  filePaths.slice(0, 8).join('\n'),
                lessonTitle: 'Slice work into atomic, reviewable commits',
                lessonSummary: 'Group changes by intent with git add -p so reviewers and git bisect stay sane.',
                guardrail: 'Adopt Conventional Commits and soft PR size checks.',
                commands: ['git add -p', 'git commit -m "feat(scope): describe one focused change"'],
              });
            }

            if (/\b(?:fix|hotfix|oops|typo|again|pls|work|broken|patch)\b/i.test(c.subject)) {
              fixStreak.push(c);
            }
          });

          if (fixStreak.length >= 2) {
            var lead = fixStreak[0];
            pushCandidate('fix-eterno', {
              wing: 'fix-eterno',
              severity: 'media',
              shameScore: 79,
              title: 'The Eternal Fix Streak (' + fixStreak.length + ' commits)',
              curatorNote:
                'A flurry of ' +
                fixStreak.length +
                ' rapid-fire fix commits in ' +
                rec.repo +
                ' — classic push-and-pray holiday spirit.',
              repo: rec.repo,
              sha: lead.sha,
              author: lead.author,
              date: lead.date,
              localTime: (parseClientLocalClock(lead.date) || {}).hhmm || '',
              subject: lead.subject,
              files: lead.files.map(function (f) { return f.path; }).slice(0, 6),
              excerpt: fixStreak
                .slice(0, 5)
                .map(function (x) { return x.sha.slice(0, 7) + ' ' + x.subject; })
                .join('\n'),
              relatedCommits: fixStreak.slice(1, 4).map(function (x) {
                return {
                  shortSha: x.sha.slice(0, 7),
                  subject: x.subject,
                  commitUrl: 'https://github.com/' + rec.repo + '/commit/' + x.sha,
                };
              }),
              lessonTitle: 'Reproduce locally with a RED → GREEN test before pushing',
              lessonSummary: 'One locally verified commit replaces five "fix2 / pls work" pushes.',
              guardrail: 'Run your focused test command in a pre-push hook.',
              commands: ['git rebase -i HEAD~' + Math.min(5, fixStreak.length)],
            });
          }

          // New Wings VII–XII in browser fallback so file:// scans match rich dynamic gifts!
          var crypticRe =
            /^(?:update[sd]?|changes?|change|wip|fix|fixed|fixes|test|testing|ok|okay|done|minor|misc|stuff|things|asdf+|qwer+|lol|meh|idk|yo|hi|hey|init|commit|save|saved|push|temp|tmp|clean|cleanup|refactor|style|format|lint|small|quick|more|again|final|v\d+|[\W_]+)$/i;
          var lockRe =
            /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|Cargo\.lock|go\.sum|poetry\.lock|Gemfile\.lock|composer\.lock|requirements\.txt)$/i;
          var depSubjRe = /\b(?:bump|deps?|dependenc(?:y|ies)|upgrade|lockfile|dependabot|renovate|npm|pnpm|yarn)\b/i;
          var docsFileRe = /(?:^|\/)(?:readme[^/]*|changelog[^/]*|docs\/.+|[^/]+\.md)$/i;
          var docsSubjRe = /\b(?:readme|docs?|documentation|typo|markdown|badge)\b/i;
          var dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          var docsCommits = [];
          var byDayCount = {};

          rec.commits.forEach(function (c) {
            if (c.isMerge) return;
            var filePaths = c.files.map(function (f) { return f.path; });
            var adds = c.files.reduce(function (acc, f) { return acc + f.additions; }, 0);
            var dels = c.files.reduce(function (acc, f) { return acc + f.deletions; }, 0);
            var totalLines = adds + dels;
            var clk = parseClientLocalClock(c.date);
            var dayKey = String(c.date || '').slice(0, 10);
            if (dayKey) {
              if (!byDayCount[dayKey]) byDayCount[dayKey] = [];
              byDayCount[dayKey].push(c);
            }

            // Wing VII: mensaje-criptico
            var words = c.subject ? c.subject.split(/\s+/).filter(Boolean) : [];
            if (
              !c.subject ||
              crypticRe.test(c.subject) ||
              (words.length === 1 && c.subject.length <= 8 && !/^v?\d+\.\d+/i.test(c.subject))
            ) {
              pushCandidate('mensaje-criptico', {
                wing: 'mensaje-criptico',
                severity: 'media',
                shameScore: 70,
                title: 'Cryptic message "' + (c.subject || '(empty)').slice(0, 20) + '"',
                curatorNote:
                  'Minimalism taken to extremes: commit ' +
                  c.sha.slice(0, 7) +
                  ' whispers only "' +
                  (c.subject || '(empty)') +
                  '" and vanishes into the winter night.',
                repo: rec.repo,
                sha: c.sha,
                author: c.author,
                date: c.date,
                localTime: (clk && clk.hhmm) || '',
                subject: c.subject || '(empty)',
                files: filePaths.slice(0, 6),
                excerpt: 'Commit ' + c.sha.slice(0, 7) + ' ("' + (c.subject || '(empty)') + '")',
                lessonTitle: 'Write commit messages that explain intent, not mystery',
                lessonSummary: 'Use imperative Conventional Commits so teammates and future you know why the change happened.',
                guardrail: 'Add a commit-msg hook rejecting one-word subjects like update or wip.',
                commands: ['git show --stat ' + c.sha.slice(0, 7)],
              });
            }

            // Wing VIII: fin-de-semana (Friday >= 17:00 or Sat/Sun)
            if (clk) {
              var dow = new Date(clk.date + 'T00:00:00Z').getUTCDay();
              var isFri = dow === 5 && clk.hour >= 17;
              var isWknd = dow === 0 || dow === 6;
              if (isFri || isWknd) {
                var dayLbl = isFri ? 'Friday evening' : dayNames[dow];
                pushCandidate('fin-de-semana', {
                  wing: 'fin-de-semana',
                  severity: isFri ? 'alta' : 'media',
                  shameScore: isFri ? 74 : 66,
                  title: isFri ? 'Friday evening push at ' + clk.hhmm : dayLbl + ' code session at ' + clk.hhmm,
                  curatorNote:
                    'Bold holiday energy: commit ' +
                    c.sha.slice(0, 7) +
                    ' landed on ' +
                    dayLbl +
                    ' at ' +
                    clk.hhmm +
                    ' while sensible engineers closed their laptops.',
                  repo: rec.repo,
                  sha: c.sha,
                  author: c.author,
                  date: c.date,
                  localTime: clk.hhmm,
                  subject: c.subject,
                  files: filePaths.slice(0, 6),
                  excerpt: dayLbl + ' ' + clk.hhmm + ' · ' + c.sha.slice(0, 7) + ' ("' + c.subject + '")',
                  lessonTitle: 'Protect Fridays and weekends with preview deploys and feature flags',
                  lessonSummary: 'Stage off-hours pushes on Draft PRs with automated smoke tests before merging.',
                  guardrail: 'Use branch protection and preview environments before Friday merges.',
                  commands: ['git show --stat ' + c.sha.slice(0, 7)],
                });
              }
            }

            // Wing IX: gran-purga
            var removedFiles = c.files.filter(function (f) { return f.status === 'removed'; });
            if ((dels >= 35 && dels > adds * 1.5) || removedFiles.length >= 2) {
              pushCandidate('gran-purga', {
                wing: 'gran-purga',
                severity: 'media',
                shameScore: 72,
                title: 'The Great Purge: -' + dels + ' lines erased',
                curatorNote:
                  'Sweet catharsis in ' +
                  c.sha.slice(0, 7) +
                  ': wiped out ' +
                  dels +
                  ' lines in one bold sweep.',
                repo: rec.repo,
                sha: c.sha,
                author: c.author,
                date: c.date,
                localTime: (clk && clk.hhmm) || '',
                subject: c.subject,
                files: (removedFiles.length ? removedFiles.map(function (f) { return f.path; }) : filePaths).slice(0, 6),
                excerpt: 'Commit ' + c.sha.slice(0, 7) + ': +' + adds + '/-' + dels + ' lines.',
                lessonTitle: 'Celebrate clean deletions — with reference checks and smoke tests',
                lessonSummary: 'Audit callers and run the full test suite right after large cleanups.',
                guardrail: 'Keep dead-code purges in dedicated cleanup PRs.',
                commands: ['git show --stat ' + c.sha.slice(0, 7)],
              });
            }

            // Wing X: avalancha-deps
            var lockHits = filePaths.filter(function (p) { return lockRe.test(p); });
            if (lockHits.length || depSubjRe.test(c.subject)) {
              pushCandidate('avalancha-deps', {
                wing: 'avalancha-deps',
                severity: 'baja',
                shameScore: 62,
                title: 'Dependency avalanche in ' + ((lockHits[0] || filePaths[0] || 'dependencies').split('/').pop()),
                curatorNote:
                  'A winter snowstorm of lockfile diffs in ' +
                  c.sha.slice(0, 7) +
                  (totalLines ? ' (' + totalLines + ' lines churned).' : '.'),
                repo: rec.repo,
                sha: c.sha,
                author: c.author,
                date: c.date,
                localTime: (clk && clk.hhmm) || '',
                subject: c.subject,
                files: (lockHits.length ? lockHits : filePaths).slice(0, 6),
                excerpt: 'Commit ' + c.sha.slice(0, 7) + ' ("' + c.subject + '")',
                lessonTitle: 'Isolate dependency updates and audit lockfile diffs automatically',
                lessonSummary: 'Keep package bumps in dedicated PRs with automated vulnerability scans.',
                guardrail: 'Enable Dependabot or Renovate with grouped weekly updates.',
                commands: ['npm audit --omit=dev'],
              });
            }

            // Wing XI: espejismo-docs
            var isDocs =
              (filePaths.length > 0 && filePaths.every(function (p) { return docsFileRe.test(p); })) ||
              (filePaths.length === 0 && docsSubjRe.test(c.subject));
            if (isDocs) docsCommits.push(c);
          });

          if (docsCommits.length >= 1) {
            var docLead = docsCommits[0];
            pushCandidate('espejismo-docs', {
              wing: 'espejismo-docs',
              severity: 'baja',
              shameScore: 58,
              title:
                docsCommits.length >= 2
                  ? docsCommits.length + ' README & docs polish commits'
                  : 'README polish: "' + docLead.subject.slice(0, 30) + '"',
              curatorNote:
                'Holiday perfectionism in ' +
                rec.repo +
                ': polishing README badges and prose until every pixel aligns.',
              repo: rec.repo,
              sha: docLead.sha,
              author: docLead.author,
              date: docLead.date,
              localTime: (parseClientLocalClock(docLead.date) || {}).hhmm || '',
              subject: docLead.subject,
              files: docLead.files.map(function (f) { return f.path; }).slice(0, 6),
              excerpt: docsCommits
                .slice(0, 4)
                .map(function (x) { return x.sha.slice(0, 7) + ' ' + x.subject; })
                .join('\n'),
              lessonTitle: 'Preview Markdown locally and batch micro-documentation edits',
              lessonSummary: 'Preview README rendering locally and squash minor typo tweaks before pushing.',
              guardrail: 'Run markdownlint or link checks in CI.',
              commands: ['git commit --amend --no-edit'],
            });
          }

          // Wing XII: reliquia-genesis (top commit-sprint day or earliest inspected commit)
          var nonMerge = rec.commits.filter(function (c) { return !c.isMerge; });
          if (nonMerge.length >= 1) {
            var bestDay = '';
            var bestDayList = [];
            Object.keys(byDayCount).forEach(function (dk) {
              if (byDayCount[dk].length > bestDayList.length) {
                bestDay = dk;
                bestDayList = byDayCount[dk];
              }
            });
            var genCommit = bestDayList.length >= 4 ? bestDayList[0] : nonMerge[nonMerge.length - 1];
            pushCandidate('reliquia-genesis', {
              wing: 'reliquia-genesis',
              severity: 'baja',
              shameScore: bestDayList.length >= 4 ? 64 : 48,
              title:
                bestDayList.length >= 4
                  ? bestDayList.length + '-commit marathon on ' + bestDay
                  : 'Archive relic: "' + (genCommit.subject || 'Initial commit').slice(0, 32) + '"',
              curatorNote:
                bestDayList.length >= 4
                  ? 'Pure workshop energy: ' + bestDayList.length + ' commits landed in ' + rec.repo + ' on ' + bestDay + '!'
                  : 'Every codebase has a snow-globe origin story — earliest inspected artifact in ' + rec.repo + '.',
              repo: rec.repo,
              sha: genCommit.sha,
              author: genCommit.author,
              date: genCommit.date,
              localTime: (parseClientLocalClock(genCommit.date) || {}).hhmm || '',
              subject: genCommit.subject || 'Initial commit',
              files: genCommit.files.map(function (f) { return f.path; }).slice(0, 6),
              excerpt: genCommit.sha.slice(0, 7) + ' "' + (genCommit.subject || 'Initial commit') + '"',
              lessonTitle: 'Bookmark project milestones and pace intense commit marathons',
              lessonSummary: 'Tag key milestones and pause after high-velocity sprints to lock in smoke tests.',
              guardrail: 'Create annotated Git tags for every shipped milestone.',
              commands: ['git tag -a v0.1.0 -m "First milestone"'],
            });
          }
        });

        var exhibits = rawCandidates.map(function (item, idx) {
          item.catalogNumber = 'CAT-' + String(idx + 1).padStart(2, '0');
          return makeClientExhibit(item);
        });

        var baseWings = FALLBACK_WINGS.slice();

        var byWing = {};
        var bySeverity = { critica: 0, alta: 0, media: 0, baja: 0 };
        var byHour = Array.from({ length: 24 }, function () { return 0; });
        var redactedCount = 0;

        exhibits.forEach(function (ex) {
          byWing[ex.wing] = (byWing[ex.wing] || 0) + 1;
          if (bySeverity[ex.severity] != null) bySeverity[ex.severity] += 1;
          var clk = parseClientLocalClock(ex.evidence.date);
          if (clk) byHour[clk.hour] += 1;
          if (ex.evidence.redacted) redactedCount += 1;
        });

        var reposSummary = repoRecords.map(function (rec) {
          return {
            repo: rec.repo,
            url: rec.url,
            defaultBranch: rec.defaultBranch,
            commitsInspected: rec.commitsInspected,
            exhibitsFound: exhibits.filter(function (e) { return e.evidence.repo === rec.repo; }).length,
          };
        });

        var nowIso = new Date().toISOString();
        var totalCommits = reposSummary.reduce(function (s, r) { return s + r.commitsInspected; }, 0);

        return {
          version: 1,
          title: 'Coal & Commits',
          subtitle: "Santa's Archive of Questionable Git History",
          source: 'public-github',
          generatedAt: nowIso,
          owner: target.owner,
          receiptSha256: null,
          wings: baseWings,
          stats: {
            totalExhibits: exhibits.length,
            totalRepos: reposSummary.length,
            totalCommitsAudited: totalCommits,
            totalRounds: 1,
            redactedSecretsCount: redactedCount,
            audioGeneratedCount: 0,
            byWing: byWing,
            bySeverity: bySeverity,
            byHour: byHour,
            hourlyAllCommits: hourlyAll,
          },
          connectors: {
            github: {
              provider: 'github',
              status: 'connected',
              gatewayBaseUrl: 'https://api.github.com (client-side public preview)',
              account: target.owner,
              detail: 'Read-only scan from the browser, without credentials.',
            },
            deepgram: { provider: 'deepgram', status: 'offline', detail: 'Browser neural voice / subtitles mode.' },
            pinecone: { provider: 'pinecone', status: 'offline', detail: 'Built-in BM25 + synonym search active.' },
            box: { provider: 'box', status: 'offline', detail: 'Not used in a public scan.' },
          },
          provenance: {
            zeroTokensOnDisk: true,
            commitHoursTimeZone: getVisitorTimeZone(),
            gatewayHost: 'api.github.com (public, no gateway)',
            readOnlyGitHub: true,
            secretsRedactedBeforePersist: redactedCount,
            searchMode: 'local-hybrid',
            audioMode: 'webspeech-transcript',
            archiveMode: 'local-trail',
          },
          overnightDispatch: {
            wokeAt: nowIso,
            memorySource: 'live-preview',
            reposAudited: reposSummary.length,
            newGiftsCount: exhibits.length,
            draftPrOpened: null,
            headline:
              'Live audit for @' +
              target.owner +
              ': ' +
              exhibits.length +
              ' holiday coal exhibit(s) wrapped across ' +
              reposSummary.length +
              ' public repo(s).',
            steps: [
              'Read-only public scan of @' +
                target.owner +
                ' (' +
                reposSummary.length +
                ' repo(s), ' +
                totalCommits +
                ' commits).',
              'Wrapped ' + exhibits.length + ' exhibit(s) with automatic secret redaction and Zero-Link Vault sealing.',
              'Ready to knit your Ugly Christmas Git Sweater (.png) or deploy on a Fly.io Sprite for overnight Draft PRs.',
            ],
          },
          repos: reposSummary,
          rounds: [
            {
              roundId: 'live-preview',
              roundNumber: 1,
              timestamp: nowIso,
              source: 'public-github',
              reposInspected: reposSummary.length,
              commitsAudited: totalCommits,
              newExhibits: exhibits.length,
              totalExhibitsAfter: exhibits.length,
              connectorsUsed: ['public-github-readonly'],
              note:
                'Live public preview for @' +
                target.owner +
                ': ' +
                reposSummary.length +
                ' public repo(s) audited read-only with Zero-Link Vault sealing.',
            },
          ],
          warnings: warnings,
          exhibits: exhibits,
        };
      });
    });
  }

  function focusHeroGitHubScanner() {
    closeAllDialogs();
    state.heroCompact = false;
    renderHeroBar();
    renderOvernightDispatch();
    var inp = document.getElementById('hero-github-input');
    if (inp) {
      inp.focus();
      inp.select();
    }
  }

  function setHeroScanProgress(stepNum, pct, msg) {
    var stage = document.getElementById('hero-scan-stage');
    var fill = document.getElementById('hero-scan-fill');
    var sleigh = document.getElementById('hero-scan-sleigh');
    var status = document.getElementById('hero-scan-status');
    if (stage) stage.hidden = !msg;
    if (fill && typeof pct === 'number') fill.style.width = pct + '%';
    if (sleigh && typeof pct === 'number') sleigh.style.left = pct + '%';
    if (status && msg) status.textContent = msg;
    document.querySelectorAll('[data-scan-step]').forEach(function (el) {
      var n = Number(el.getAttribute('data-scan-step'));
      el.classList.toggle('is-active', n === stepNum);
      el.classList.toggle('is-done', n < stepNum);
    });
  }

  function openTryGitHubDialog() {
    focusHeroGitHubScanner();
  }

  function applyCustomGitHubReport(newReport) {
    if (!state.demoReport) {
      state.demoReport = state.report;
      state.demoOpenedSlots = Object.assign({}, state.openedSlots);
    }
    if (state.tourActive) stopTour();

    state.report = newReport;
    state.isLiveCustomReport = true;
    state.openedWings = {};
    state.openedSlots = {};
    state.sweaterAutoShown = false;
    state.freshDropAnimation = true;
    state.heroCompact = true;
    closeDialogById('try-github-dialog');
    renderWorld();

    if (global.MuseoScene && typeof global.MuseoScene.stopScanAnimation === 'function') {
      global.MuseoScene.stopScanAnimation(true);
    } else if (global.MuseoScene) {
      global.MuseoScene.triggerTreeBurst();
      global.MuseoScene.triggerShootingStar();
    }
    if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
      global.MuseoAudio.playChime();
    }

    var giftCount = (state.activeGiftSlots || []).length;
    if (giftCount === 0) {
      showToast('Nice List Saint! 0 naughty commits found for @' + (newReport.owner || 'user'));
      showCuratorBubble(
        'Impressive! @' +
          (newReport.owner || 'user') +
          " made Santa's Nice List (0 coal commits found). Knit your Nice List Saint sweater below!",
      );
    } else {
      showToast('Wrapped ' + giftCount + ' custom holiday gifts for @' + (newReport.owner || 'user') + '!');
      showCuratorBubble(
        giftCount +
          ' fresh gifts dropped under the tree for @' +
          (newReport.owner || 'user') +
          '! Unwrap all ' +
          giftCount +
          ' to unlock your custom Ugly Git Sweater!',
      );
    }
  }

  function restoreDemoReport() {
    if (!state.demoReport) return;
    if (state.tourActive) stopTour();
    closeAllDialogs();
    state.report = state.demoReport;
    state.openedSlots = state.demoOpenedSlots || readStorage(STORAGE_OPENED, {});
    state.openedWings = {};
    state.isLiveCustomReport = false;
    state.sweaterAutoShown = false;
    state.heroCompact = false;
    state.freshDropAnimation = true;
    renderWorld();
    showToast('Returned to the museum');
  }

  function handleTryGitHubSubmit(rawInput) {
    if (state.tryBusy) return;
    var heroErrEl = document.getElementById('hero-github-error');
    var heroSubmitBtn = document.getElementById('hero-github-submit');
    var dlgStatusEl = document.getElementById('try-github-status');
    var dlgErrorEl = document.getElementById('try-github-error');
    var dlgSubmitBtn = document.getElementById('try-github-submit');

    function setError(msg) {
      if (heroErrEl) {
        heroErrEl.textContent = msg;
        heroErrEl.hidden = !msg;
      }
      if (dlgErrorEl) {
        dlgErrorEl.textContent = msg;
        dlgErrorEl.hidden = !msg;
      }
    }

    function setStatus(msg, stepHint) {
      var step = stepHint || 2;
      var pct = step === 1 ? 18 : step === 2 ? 52 : step === 3 ? 78 : 94;
      setHeroScanProgress(step, pct, msg);
      if (dlgStatusEl) {
        dlgStatusEl.textContent = msg;
        dlgStatusEl.hidden = !msg;
      }
    }

    setError('');
    try {
      parseGitHubInputClient(rawInput);
    } catch (validationErr) {
      setHeroScanProgress(0, 0, '');
      setError(validationErr.message || 'Invalid GitHub target.');
      return;
    }

    state.tryBusy = true;
    state.heroCompact = false;
    renderHeroBar();
    if (heroSubmitBtn) {
      heroSubmitBtn.disabled = true;
      heroSubmitBtn.textContent = 'SCANNING…';
    }
    if (dlgSubmitBtn) {
      dlgSubmitBtn.disabled = true;
      dlgSubmitBtn.textContent = 'AUDITING…';
    }
    if (global.MuseoScene && typeof global.MuseoScene.startScanAnimation === 'function') {
      global.MuseoScene.startScanAnimation();
    }
    if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
      global.MuseoAudio.playChime();
    }
    setStatus('Asking public GitHub for commits…', 1);

    // Gentle animated step progression while server proxy runs
    var scanTicker = setInterval(function () {
      var fill = document.getElementById('hero-scan-fill');
      var curW = fill ? parseFloat(fill.style.width) || 18 : 18;
      if (curW < 48) {
        setHeroScanProgress(2, 48, 'Inspecting commits, local clocks & patterns…');
      } else if (curW < 76) {
        setHeroScanProgress(3, 76, 'Sealing Vault secrets & sorting categories…');
      } else if (curW < 92) {
        setHeroScanProgress(4, 92, 'Wrapping personalized gifts under the tree…');
      }
    }, 900);

    var runPromise;
    if (state.serverLive) {
      runPromise = fetch(
        '/api/try-github?input=' +
          encodeURIComponent(rawInput.trim()) +
          '&tz=' +
          encodeURIComponent(getVisitorTimeZone()),
      )
        .then(function (res) {
          return res
            .json()
            .catch(function () { return {}; })
            .then(function (payload) {
              if (res.ok && payload && Array.isArray(payload.exhibits)) {
                return payload;
              }
              // 429 means this server spent its hourly quota; the visitor's browser has its own.
              if (res.status === 400 || res.status === 404) {
                var apiErr = new Error(payload.error || 'GitHub audit failed (HTTP ' + res.status + ').');
                apiErr.noFallback = true;
                throw apiErr;
              }
              throw new Error(payload.error || 'Server proxy unavailable');
            });
        })
        .catch(function (err) {
          if (err && err.noFallback) throw err;
          setStatus('Switching to direct public GitHub browser fetch…', 2);
          return auditPublicGitHubClient(rawInput.trim(), setStatus);
        });
    } else {
      runPromise = auditPublicGitHubClient(rawInput.trim(), setStatus);
    }

    runPromise
      .then(function (report) {
        clearInterval(scanTicker);
        setHeroScanProgress(4, 100, 'Gifts wrapped! Dropping under the tree…');
        setTimeout(function () {
          setHeroScanProgress(0, 0, '');
          applyCustomGitHubReport(report);
        }, 320);
      })
      .catch(function (err) {
        clearInterval(scanTicker);
        setHeroScanProgress(0, 0, '');
        if (global.MuseoScene && typeof global.MuseoScene.stopScanAnimation === 'function') {
          global.MuseoScene.stopScanAnimation(false);
        }
        setError((err && err.message) || 'Could not audit that GitHub target right now.');
      })
      .finally(function () {
        state.tryBusy = false;
        renderHeroBar();
        if (heroSubmitBtn) {
          heroSubmitBtn.disabled = false;
          heroSubmitBtn.textContent = '✦ UNWRAP';
        }
        if (dlgSubmitBtn) {
          dlgSubmitBtn.disabled = false;
          dlgSubmitBtn.textContent = 'AUDIT & WRAP GIFTS';
        }
      });
  }

  // ---------------------------------------------------------------------------
  // Shareable Postcard & Markdown Export
  // ---------------------------------------------------------------------------

  function buildShareSnippet(ex) {
    var wing = getWingMeta(ex.wing);
    var isVault = isVaultSealed(ex);
    var title = isVault ? 'Sensitive secret caught and redacted at ingestion' : ex.title;
    var ref = isVault ? getVaultSealCode(ex) : ex.evidence.shortSha;
    return (
      'Coal & Commits · ' +
      ex.catalogNumber +
      ' (Wing ' +
      wing.roman +
      ': ' +
      wing.title +
      ')\nExhibit: "' +
      title +
      '"\nEvidence: ' +
      ex.evidence.repo +
      '@' +
      ref +
      '\nLesson: ' +
      ((ex.lesson && ex.lesson.title) || 'Git engineering hygiene') +
      (state.report && state.report.source === 'github'
        ? '\nCurated on a Fly.io Sprite (zero tokens on disk) for @flydotio #FlyHackmas'
        : '\nUnwrapped with Coal & Commits for @flydotio #FlyHackmas')
    );
  }

  function buildPostcardSvg(ex) {
    var wing = getWingMeta(ex.wing);
    var isVault = isVaultSealed(ex);
    var title = (isVault ? 'Sealed Vault: sensitive credential redacted' : ex.title || '').slice(0, 56);
    var ref = isVault ? getVaultSealCode(ex) : ex.evidence.shortSha;
    var lesson = ((ex.lesson && ex.lesson.title) || '').slice(0, 72);
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 500" role="img" aria-label="Shareable exhibit postcard">' +
      '<rect width="960" height="500" fill="#1a102b"/>' +
      '<rect x="24" y="24" width="912" height="452" fill="#fff4d2" stroke="#8a6494" stroke-width="4"/>' +
      '<rect x="24" y="24" width="912" height="14" fill="' +
      (isVault ? '#c93b47' : '#ac1641') +
      '"/>' +
      '<text x="64" y="96" fill="#8f323a" font-family="Consolas, monospace" font-size="18" font-weight="bold">COAL &amp; COMMITS · ' +
      escapeXml(ex.catalogNumber + ' · WING ' + wing.roman) +
      '</text>' +
      '<text x="64" y="142" fill="#4f3566" font-family="Consolas, monospace" font-size="20" font-weight="bold">' +
      escapeXml(wing.title) +
      '</text>' +
      '<text x="64" y="220" fill="#22172e" font-family="Georgia, serif" font-size="38" font-weight="bold">' +
      escapeXml(title) +
      '</text>' +
      '<rect x="64" y="264" width="832" height="92" fill="#1f1233"/>' +
      '<text x="88" y="302" fill="#ffda7a" font-family="Consolas, monospace" font-size="18" font-weight="bold">VERIFIABLE EVIDENCE: ' +
      escapeXml(ex.evidence.repo + '@' + ref) +
      '</text>' +
      '<text x="88" y="336" fill="#fff6ee" font-family="Consolas, monospace" font-size="16">Lesson: ' +
      escapeXml(lesson) +
      '</text>' +
      '<text x="64" y="432" fill="#5e4b6e" font-family="Consolas, monospace" font-size="16">' +
      (state.report && state.report.source === 'github' ? 'Fly.io Sprite · ' : '') +
      'Zero tokens on disk · Redacted at ingestion</text>' +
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
      '# Remediation Plan — Coal & Commits',
      '',
      '- **Source:** ' + r.source + ' (`' + r.owner + '`)',
      '- **Receipt SHA-256:** `' + (r.receiptSha256 || 'not issued for browser scans') + '`',
      '- **Absolution progress:** ' + countAbsolvedExhibits() + '/' + r.exhibits.length + ' absolved',
      '',
    ];
    r.exhibits.forEach(function (ex) {
      var wing = getWingMeta(ex.wing);
      var checks = state.absolvedMap[ex.id] || {};
      var evRef = isVaultSealed(ex) ? getVaultSealCode(ex) : ex.evidence.sha;
      lines.push(
        '## ' + ex.catalogNumber + ' · ' + ex.title + ' (' + (isExhibitAbsolved(ex) ? 'ABSOLVED' : 'Pending') + ')',
        '',
        '- **Wing:** ' + wing.roman + ' — ' + wing.title,
        '- **Evidence:** `' + ex.evidence.repo + '@' + evRef + '`' + (ex.evidence.date ? ' (' + ex.evidence.date + ')' : ''),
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
    downloadFile('remediation-plan.md', lines.join('\n'), 'text/markdown;charset=utf-8');
    showToast('Downloaded remediation-plan.md');
  }

  // ---------------------------------------------------------------------------
  // Random Surprise Gift & Interactive World Events
  // ---------------------------------------------------------------------------

  function openSurpriseGift() {
    var slots = state.activeGiftSlots || [];
    if (!slots.length) return;
    var unopened = slots.filter(function (s) { return !isSlotOpened(s); });
    var pool = unopened.length ? unopened : slots;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    var btn = document.querySelector('.gift[data-slot-key="' + pick.key + '"]');
    if (btn && global.MuseoScene) {
      var rect = btn.getBoundingClientRect();
      global.MuseoScene.triggerConfettiAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
    if (global.MuseoAudio) global.MuseoAudio.playChime();
    openExhibitDialog(pick.leadExhibit.id, 'audio', pick.key);
  }

  function bindGlobalEvents() {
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

    var overnightBtn = document.getElementById('overnight-dispatch');
    if (overnightBtn) overnightBtn.addEventListener('click', openProvenanceDialog);

    var backDemoBtn = document.getElementById('btn-back-to-demo');
    if (backDemoBtn) backDemoBtn.addEventListener('click', restoreDemoReport);

    var tryBtn = document.getElementById('btn-try-github');
    if (tryBtn) tryBtn.addEventListener('click', openTryGitHubDialog);

    var sweaterBtn = document.getElementById('btn-open-sweater');
    if (sweaterBtn) sweaterBtn.addEventListener('click', openSweaterDialog);

    var dlSweaterBtn = document.getElementById('btn-download-sweater');
    if (dlSweaterBtn) {
      dlSweaterBtn.addEventListener('click', function () {
        var canvas = document.getElementById('sweater-canvas');
        if (global.MuseoSweater && typeof global.MuseoSweater.downloadSweaterPng === 'function' && canvas) {
          global.MuseoSweater.downloadSweaterPng(canvas, state.report);
          if (global.MuseoAudio && typeof global.MuseoAudio.playChime === 'function') {
            global.MuseoAudio.playChime();
          }
          showToast('Downloaded Ugly Git Sweater (.png)');
        } else {
          showToast('Sweater Studio is still loading');
        }
      });
    }

    var copySweaterBtn = document.getElementById('btn-copy-sweater-post');
    if (copySweaterBtn) {
      copySweaterBtn.addEventListener('click', function () {
        var text =
          global.MuseoSweater && typeof global.MuseoSweater.buildSweaterShareCopy === 'function'
            ? global.MuseoSweater.buildSweaterShareCopy(state.report)
            : (document.getElementById('sweater-share-preview') || {}).value || '';
        if (text) copyText(text, '@flydotio sweater post copied');
      });
    }

    var heroForm = document.getElementById('hero-github-form');
    if (heroForm) {
      heroForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var inp = document.getElementById('hero-github-input');
        handleTryGitHubSubmit(inp ? inp.value : '');
      });
    }

    document.querySelectorAll('[data-hero-sample]').forEach(function (sampleBtn) {
      sampleBtn.addEventListener('click', function () {
        var val = sampleBtn.getAttribute('data-hero-sample') || '';
        var inp = document.getElementById('hero-github-input');
        if (inp) inp.value = val;
        if (val) handleTryGitHubSubmit(val);
      });
    });

    var heroCollapse = document.getElementById('btn-hero-collapse');
    if (heroCollapse) {
      heroCollapse.addEventListener('click', function () {
        state.heroCompact = true;
        renderHeroBar();
        renderOvernightDispatch();
      });
    }

    var heroExpand = document.getElementById('btn-hero-expand');
    if (heroExpand) heroExpand.addEventListener('click', focusHeroGitHubScanner);

    var heroDemo = document.getElementById('btn-hero-demo');
    if (heroDemo) heroDemo.addEventListener('click', restoreDemoReport);

    var tryForm = document.getElementById('try-github-form');
    if (tryForm) {
      tryForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var inp = document.getElementById('try-github-input');
        handleTryGitHubSubmit(inp ? inp.value : '');
      });
    }

    document.querySelectorAll('[data-try-sample]').forEach(function (sampleBtn) {
      sampleBtn.addEventListener('click', function () {
        var inp = document.getElementById('try-github-input');
        if (inp) {
          inp.value = sampleBtn.getAttribute('data-try-sample') || '';
          inp.focus();
        }
      });
    });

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
          var wasOpen = Boolean(state.openExhibitId);
          state.openExhibitId = null;
          if (global.MuseoScene) global.MuseoScene.stopDioramaLoop();
          if (wasOpen) maybeTriggerSweaterAutoReveal();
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
      if (/^[1-6]$/.test(ev.key) && state.activeGiftSlots && state.activeGiftSlots.length) {
        var slot = state.activeGiftSlots[Number(ev.key) - 1];
        if (slot && slot.leadExhibit) {
          if (global.MuseoScene) global.MuseoScene.triggerTreeBurst();
          openExhibitDialog(slot.leadExhibit.id, 'audio', slot.key);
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
    state.openedSlots = readStorage(STORAGE_OPENED, {});
    state.openedWings = {};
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
      state.demoReport = loaded.report;
      state.serverLive = loaded.serverLive;
      renderWorld();
    });
  }

  global.MuseoApp = {
    escapeHtml: escapeHtml,
    escapeXml: escapeXml,
    safeGitHubUrl: safeGitHubUrl,
    safeGitHubPrUrl: safeGitHubPrUrl,
    parseGitHubInputClient: parseGitHubInputClient,
    boot: boot,
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
