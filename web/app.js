/**
 * Main interactive application for «El Museo de los Horrores».
 * Works seamlessly both directly via file:// (using window.__MUSEO_DATA__ + MuseoSearch)
 * and over HTTP served by `node curator.mjs serve` (/api/museum & /api/search).
 * Enforces strict XSS escaping on every dynamic field and never renders raw secrets.
 */
(function (global) {
  'use strict';

  var STORAGE_ABSOLVED_KEY = 'museo-absolved-v1';
  var STORAGE_SWEATER_KEY = 'museo-sweater-mode-v1';

  var DEFAULT_WINGS = [
    {
      id: 'gran-commit-unico',
      roman: 'I',
      title: 'El Gran Commit Único',
      subtitle: 'Monolitos de cientos de líneas bautizados con tres letras',
      tagline: '«update» — 42 archivos, 1.840 líneas, cero contexto.',
      accent: 'amber',
    },
    {
      id: 'fix-eterno',
      roman: 'II',
      title: 'El Fix Eterno',
      subtitle: 'Cadenas consecutivas de fix, fix2, ahora sí y otra vez',
      tagline: 'Cuando el historial de Git parece una súplica en tiempo real.',
      accent: 'amber',
    },
    {
      id: 'archivo-inmortal',
      roman: 'III',
      title: 'El Archivo que Nunca Duerme',
      subtitle: 'Copias fantasma: final_final_v2, _old, _backup y _copia',
      tagline: 'Git existe desde 2005, pero estos archivos nunca se enteraron.',
      accent: 'amber',
    },
    {
      id: 'madrugada-panico',
      roman: 'IV',
      title: 'Madrugada de Pánico',
      subtitle: 'Commits nacidos entre la 01:00 y las 05:30 hora local',
      tagline: 'Ningún refactor bueno comenzó a las 03:42 de la mañana.',
      accent: 'amber',
    },
    {
      id: 'borrar-y-pegar',
      roman: 'V',
      title: 'El Día que Borraste y Volviste a Pegar',
      subtitle: 'Reverts de reverts y archivos borrados que resucitan al instante',
      tagline: 'El péndulo emocional del historial de producción.',
      accent: 'amber',
    },
    {
      id: 'boveda-censurada',
      roman: 'VI',
      title: 'La Bóveda Censurada',
      subtitle: 'Datos sensibles detectados, tachados y señalados sin exhibir su valor',
      tagline: 'Censurado en origen. Nunca almacenado, nunca narrado, nunca expuesto.',
      accent: 'crimson',
    },
  ];

  var SEVERITY_LABELS = {
    critica: 'Crítica',
    alta: 'Alta',
    media: 'Media',
    baja: 'Baja',
  };

  var SOURCE_LABELS = {
    demo: 'Demo reproducible',
    local: 'Repos locales',
    github: 'Fly.io Sprite · GitHub',
  };

  var CONNECTOR_STATUS_META = {
    connected: { label: 'Conectado', cls: 'badge-connected' },
    available: { label: 'Disponible', cls: 'badge-connected' },
    restricted: { label: 'Restringido', cls: 'badge-warning' },
    not_found: { label: 'No configurado', cls: 'badge-muted' },
    offline: { label: 'Modo local', cls: 'badge-muted' },
    error: { label: 'Sin respuesta', cls: 'badge-crimson' },
  };

  var state = {
    museum: null,
    httpApiLive: false,
    searchIndex: null,
    wingsMap: {},
    exhibitsById: {},
    visibleExhibits: [],
    searchMode: 'local-hybrid',
    filters: {
      wing: 'all',
      severity: 'all',
      status: 'all',
      hour: null,
      q: '',
    },
    absolvedMap: {},
    sweaterMode: false,
    activeModalExhibitId: null,
    activeShareExhibitId: null,
    provenanceOpen: false,
    tour: {
      active: false,
      queue: [],
      index: 0,
    },
    searchDebounceTimer: null,
    searchSeq: 0,
  };

  var dom = {};

  /* ========================================================================
     Security & Escaping Utilities (CRITICAL XSS INVARIANT)
     ======================================================================== */

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeXml(value) {
    return escapeHtml(value);
  }

  function safeGitHubUrl(url) {
    if (typeof url !== 'string') return null;
    var trimmed = url.trim();
    if (/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/commit\/[a-f0-9]{7,40}$/i.test(trimmed)) {
      return trimmed;
    }
    return null;
  }

  function formatRedactedExcerpt(rawText) {
    var escaped = escapeHtml(rawText || 'Sin extracto disponible.');
    return escaped.replace(
      /(\[(?:CENSURADO|REDACTED)[^\]]*\])/g,
      '<mark class="redaction-chip">$1</mark>'
    );
  }

  /* ========================================================================
     Safe Storage & Clipboard Helpers
     ======================================================================== */

  function readStorage(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw === null ? fallback : raw;
    } catch (_err) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      global.localStorage.setItem(key, value);
    } catch (_err) {
      // Ignore storage quota or private-mode restrictions.
    }
  }

  function loadAbsolvedMap() {
    var raw = readStorage(STORAGE_ABSOLVED_KEY, '');
    if (!raw) return {};
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_err) {
      return {};
    }
  }

  function saveAbsolvedMap() {
    writeStorage(STORAGE_ABSOLVED_KEY, JSON.stringify(state.absolvedMap));
  }

  function copyToClipboard(text, successMessage) {
    var str = String(text || '');
    if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
      global.navigator.clipboard.writeText(str).then(
        function () {
          showToast(successMessage || 'Copiado al portapapeles.');
        },
        function () {
          fallbackCopy(str, successMessage);
        }
      );
    } else {
      fallbackCopy(str, successMessage);
    }
  }

  function fallbackCopy(text, successMessage) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(successMessage || 'Copiado al portapapeles.');
    } catch (_err) {
      showToast('No se pudo copiar automáticamente; selecciona el texto manualmente.');
    }
  }

  function downloadFile(filename, content, mimeType) {
    try {
      var blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      global.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (_err) {
      showToast('No se pudo iniciar la descarga en este navegador.');
    }
  }

  function showToast(message) {
    if (!dom.toastRegion) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = String(message || '');
    dom.toastRegion.appendChild(el);
    global.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3000);
  }

  /* ========================================================================
     Formatting & Absolution Domain Logic
     ======================================================================== */

  function formatDateDisplay(isoString, localTime) {
    if (!isoString) return 'Fecha no registrada';
    var clock = global.MuseoSearch ? global.MuseoSearch.parseLocalClock(isoString) : null;
    if (clock) {
      var hhmm = localTime || clock.hhmm;
      return clock.date + ' · ' + hhmm + (clock.offset && clock.offset !== 'Z' ? ' (' + clock.offset + ')' : '');
    }
    return String(isoString).slice(0, 16).replace('T', ' ');
  }

  function formatMetricLabel(key) {
    var labels = {
      filesChanged: 'Archivos',
      totalLines: 'Líneas',
      additions: 'Adiciones',
      deletions: 'Borrados',
      streakLength: 'Racha de commits',
      elapsedMinutes: 'Minutos',
      siblingClusterSize: 'Copias fantasma',
      localHour: 'Hora local',
      localTime: 'Reloj local',
      pattern: 'Patrón',
      secretFindingsCount: 'Indicios censurados',
      cycleCount: 'Ciclos',
    };
    return labels[key] || String(key);
  }

  function getChecklist(exhibit) {
    var list = exhibit && exhibit.lesson && Array.isArray(exhibit.lesson.checklist)
      ? exhibit.lesson.checklist
      : [];
    return list.map(function (item, idx) {
      if (typeof item === 'string') return { id: 'item-' + (idx + 1), text: item };
      return {
        id: String((item && item.id) || 'item-' + (idx + 1)),
        text: String((item && (item.text || item.label)) || ''),
      };
    });
  }

  function getExhibitAbsolution(exhibit) {
    var items = getChecklist(exhibit);
    var saved = state.absolvedMap[exhibit.id] || {};
    var checkedCount = 0;
    items.forEach(function (item) {
      if (saved[item.id]) checkedCount += 1;
    });
    return {
      total: items.length,
      checked: checkedCount,
      isAbsolved: items.length > 0 && checkedCount === items.length,
    };
  }

  function countTotalAbsolved() {
    var exhibits = (state.museum && state.museum.exhibits) || [];
    var count = 0;
    exhibits.forEach(function (ex) {
      if (getExhibitAbsolution(ex).isAbsolved) count += 1;
    });
    return { absolved: count, total: exhibits.length };
  }

  function toggleChecklistItem(exhibitId, checkId, checked) {
    if (!state.absolvedMap[exhibitId]) state.absolvedMap[exhibitId] = {};
    if (checked) state.absolvedMap[exhibitId][checkId] = true;
    else delete state.absolvedMap[exhibitId][checkId];
    saveAbsolvedMap();

    var ex = state.exhibitsById[exhibitId];
    if (ex) {
      var status = getExhibitAbsolution(ex);
      if (status.isAbsolved) {
        showToast('¡Pieza ' + (ex.catalogNumber || ex.id) + ' absuelta! Higiene restaurada.');
      }
    }

    updateAbsolutionHeader();
    if (state.activeModalExhibitId === exhibitId) {
      renderExhibitModal(exhibitId);
    }
    applyFiltersAndRender();
  }

  function engineLabel(engine) {
    if (engine === 'deepgram') return 'Deepgram TTS';
    if (engine === 'webspeech') return 'Narrador Web Speech';
    return 'Guion sincronizado';
  }

  /* ========================================================================
     Data Normalization & Dual-Mode Bootstrap (file:// + HTTP /api/museum)
     ======================================================================== */

  function normalizeMuseumPayload(raw) {
    var data = raw && typeof raw === 'object' ? raw : {};
    var wings = Array.isArray(data.wings) && data.wings.length ? data.wings : DEFAULT_WINGS;
    var exhibits = Array.isArray(data.exhibits) ? data.exhibits : [];
    var repos = Array.isArray(data.repos) ? data.repos : [];
    var rounds = Array.isArray(data.rounds) ? data.rounds : [];
    var warnings = Array.isArray(data.warnings) ? data.warnings : [];

    var byWing = {};
    wings.forEach(function (w) {
      byWing[w.id] = 0;
    });
    var byHour = Array.from({ length: 24 }, function () {
      return 0;
    });
    var redactedCount = 0;

    exhibits.forEach(function (ex) {
      if (byWing[ex.wing] !== undefined) byWing[ex.wing] += 1;
      var clock = global.MuseoSearch && ex.evidence ? global.MuseoSearch.parseLocalClock(ex.evidence.date) : null;
      if (clock) byHour[clock.hour] += 1;
      if (ex.wing === 'boveda-censurada') {
        redactedCount += Number((ex.metrics && ex.metrics.secretFindingsCount) || 1);
      }
    });

    var stats = Object.assign(
      {
        totalExhibits: exhibits.length,
        totalRepos: repos.length,
        totalCommitsAudited: repos.reduce(function (acc, r) {
          return acc + (Number(r.commitsInspected) || 0);
        }, 0),
        totalRounds: rounds.length,
        redactedSecretsCount: redactedCount,
        audioGeneratedCount: exhibits.filter(function (e) {
          return Boolean(e.audioguide && e.audioguide.file);
        }).length,
        byWing: byWing,
        byHour: byHour,
        hourlyAllCommits: byHour,
      },
      data.stats || {}
    );

    if (!Array.isArray(stats.byHour) || stats.byHour.length !== 24) stats.byHour = byHour;
    if (!Array.isArray(stats.hourlyAllCommits) || stats.hourlyAllCommits.length !== 24) {
      stats.hourlyAllCommits = stats.byHour;
    }

    return {
      version: data.version || 1,
      title: data.title || 'El Museo de los Horrores',
      subtitle: data.subtitle || 'Galería Personal de Arqueología Git',
      source: data.source || 'demo',
      generatedAt: data.generatedAt || new Date().toISOString(),
      owner: data.owner || '',
      receiptSha256: data.receiptSha256 || '',
      wings: wings,
      stats: stats,
      connectors: data.connectors || {},
      provenance: data.provenance || {
        zeroTokensOnDisk: true,
        gatewayHost: 'http://sprite.internal/v1/gateway/*',
        readOnlyGitHub: true,
        secretsRedactedBeforePersist: stats.redactedSecretsCount,
        searchMode: 'local-hybrid',
        audioMode: 'webspeech-transcript',
        archiveMode: 'local-trail',
        boxArchive: null,
        pineconeSync: null,
      },
      repos: repos,
      rounds: rounds,
      warnings: warnings,
      exhibits: exhibits,
    };
  }

  function loadMuseumData() {
    var isHttp = global.location && (global.location.protocol === 'http:' || global.location.protocol === 'https:');
    if (!isHttp || typeof global.fetch !== 'function') {
      return Promise.resolve({ payload: global.__MUSEO_DATA__ || null, httpLive: false });
    }

    var controller = typeof global.AbortController === 'function' ? new global.AbortController() : null;
    var timer = controller
      ? global.setTimeout(function () {
          controller.abort();
        }, 2400)
      : null;

    return global
      .fetch('/api/museum', {
        headers: { Accept: 'application/json' },
        signal: controller ? controller.signal : undefined,
      })
      .then(function (res) {
        if (timer) global.clearTimeout(timer);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (json) {
        if (json && Array.isArray(json.exhibits)) {
          return { payload: json, httpLive: true };
        }
        return { payload: global.__MUSEO_DATA__ || null, httpLive: false };
      })
      .catch(function () {
        if (timer) global.clearTimeout(timer);
        return { payload: global.__MUSEO_DATA__ || null, httpLive: false };
      });
  }

  /* ========================================================================
     Header, Hero & 24h Circadian Seismograph SVG (S9.3)
     ======================================================================== */

  function countActiveConnectors(connectors) {
    var keys = ['github', 'deepgram', 'pinecone', 'box'];
    var active = 0;
    keys.forEach(function (k) {
      var st = connectors && connectors[k] && connectors[k].status;
      if (st === 'connected' || st === 'available') active += 1;
    });
    return active + '/' + keys.length;
  }

  function renderHeaderAndHero() {
    var m = state.museum;
    dom.museumTitle.textContent = m.title;
    updateSubtitleForTheme();

    dom.sourceBadge.textContent = SOURCE_LABELS[m.source] || m.source;
    dom.ownerMeta.textContent = m.owner ? 'Colección de @' + m.owner : 'Archivo curatorial verificado';

    dom.statRepos.textContent = String(m.stats.totalRepos || 0);
    dom.statCommits.textContent = String(m.stats.totalCommitsAudited || 0);
    dom.statExhibits.textContent = String(m.stats.totalExhibits || 0);
    dom.statRedacted.textContent = String(m.stats.redactedSecretsCount || 0);
    dom.statRounds.textContent = String(m.stats.totalRounds || 0);
    dom.statConnectors.textContent = countActiveConnectors(m.connectors);

    if (m.receiptSha256) {
      dom.footerReceipt.textContent = 'Recibo SHA-256: ' + m.receiptSha256.slice(0, 16) + '…';
    } else {
      dom.footerReceipt.textContent = 'Catálogo v' + m.version;
    }

    if (m.warnings && m.warnings.length > 0) {
      dom.warningsBanner.hidden = false;
      dom.warningsBanner.innerHTML =
        '<strong>Avisos de curaduría:</strong><ul>' +
        m.warnings
          .map(function (w) {
            return '<li>' + escapeHtml(w) + '</li>';
          })
          .join('') +
        '</ul>';
    } else {
      dom.warningsBanner.hidden = true;
    }

    updateAbsolutionHeader();
    renderCircadianSeismograph();
  }

  function updateAbsolutionHeader() {
    var tally = countTotalAbsolved();
    dom.absolutionCount.textContent = tally.absolved + '/' + tally.total;
  }

  function updateSubtitleForTheme() {
    var base = (state.museum && state.museum.subtitle) || 'Galería Personal de Arqueología Git';
    dom.museumSubtitle.textContent = state.sweaterMode
      ? base + ' · Edición Gala Suéter Feo Hack-mas'
      : base;
  }

  function polarToCartesian(cx, cy, r, angleDeg) {
    var rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  }

  function describeArcSector(cx, cy, rInner, rOuter, startDeg, endDeg) {
    var p1 = polarToCartesian(cx, cy, rOuter, startDeg);
    var p2 = polarToCartesian(cx, cy, rOuter, endDeg);
    var p3 = polarToCartesian(cx, cy, rInner, endDeg);
    var p4 = polarToCartesian(cx, cy, rInner, startDeg);
    var largeArc = endDeg - startDeg > 180 ? 1 : 0;
    return (
      'M ' + p1.x.toFixed(2) + ' ' + p1.y.toFixed(2) +
      ' A ' + rOuter + ' ' + rOuter + ' 0 ' + largeArc + ' 1 ' + p2.x.toFixed(2) + ' ' + p2.y.toFixed(2) +
      ' L ' + p3.x.toFixed(2) + ' ' + p3.y.toFixed(2) +
      ' A ' + rInner + ' ' + rInner + ' 0 ' + largeArc + ' 0 ' + p4.x.toFixed(2) + ' ' + p4.y.toFixed(2) +
      ' Z'
    );
  }

  function renderCircadianSeismograph() {
    var byHour = state.museum.stats.byHour || [];
    var allCommits = state.museum.stats.hourlyAllCommits || byHour;
    var maxHorror = Math.max(1, Math.max.apply(null, byHour.concat([1])));
    var maxCommits = Math.max(1, Math.max.apply(null, allCommits.concat([1])));

    var cx = 170;
    var cy = 170;
    var rInner = 54;
    var rMax = 122;
    var rLabel = 144;

    // Cursed Madrugada zone: 01:00 to 05:30 (15deg per hour -> 15deg to 82.5deg)
    var madrugadaPath = describeArcSector(cx, cy, rInner - 4, rMax + 6, 15, 82.5);

    var peakHour = 0;
    var peakVal = -1;
    for (var h = 0; h < 24; h++) {
      if ((byHour[h] || 0) > peakVal) {
        peakVal = byHour[h] || 0;
        peakHour = h;
      }
    }

    var parts = [];
    parts.push(
      '<svg class="seismograph-svg" viewBox="0 0 340 340" role="img" aria-label="Reloj circadiano de 24 horas con distribución de horrores por hora">'
    );

    // Subtle concentric guide rings
    parts.push('<circle cx="170" cy="170" r="122" fill="none" stroke="rgba(255,255,255,0.06)" stroke-dasharray="2 4" />');
    parts.push('<circle cx="170" cy="170" r="88" fill="none" stroke="rgba(255,255,255,0.05)" />');
    parts.push('<circle cx="170" cy="170" r="54" fill="rgba(9,10,15,0.75)" stroke="rgba(255,255,255,0.1)" />');

    // Cursed Madrugada arc wash
    parts.push(
      '<path d="' + madrugadaPath + '" fill="rgba(217, 83, 79, 0.14)" stroke="rgba(217, 83, 79, 0.34)" stroke-width="1" />'
    );

    // 24 radial segments
    for (var hour = 0; hour < 24; hour++) {
      var count = Number(byHour[hour] || 0);
      var totalAtHour = Number(allCommits[hour] || 0);
      var startDeg = hour * 15 - 6.2;
      var endDeg = hour * 15 + 6.2;
      var isMadrugada = hour >= 1 && hour <= 5;
      var isSelected = state.filters.hour === hour;

      var commitLen = totalAtHour > 0 ? Math.max(8, (totalAtHour / maxCommits) * (rMax - rInner)) : 4;
      var horrorLen = count > 0 ? Math.max(14, (count / maxHorror) * (rMax - rInner)) : 0;

      var bgBarPath = describeArcSector(cx, cy, rInner, rInner + commitLen, startDeg, endDeg);
      var horrorFill = isSelected
        ? '#f3efe6'
        : isMadrugada
        ? '#d9534f'
        : '#d99b43';

      var hhLabel = String(hour).padStart(2, '0') + ':00';
      var ariaText = hhLabel + ' — ' + count + (count === 1 ? ' pieza' : ' piezas') + '. Clic para filtrar.';

      parts.push(
        '<g class="clock-hit' + (isSelected ? ' is-selected' : '') + '" data-hour="' + hour + '" role="button" tabindex="0" aria-label="' + escapeHtml(ariaText) + '">'
      );
      parts.push(
        '<path d="' + bgBarPath + '" fill="rgba(255,255,255,0.06)" />'
      );
      if (horrorLen > 0) {
        var horrorPath = describeArcSector(cx, cy, rInner, rInner + horrorLen, startDeg, endDeg);
        parts.push(
          '<path class="clock-bar" d="' + horrorPath + '" fill="' + horrorFill + '" opacity="' + (isSelected ? '1' : '0.88') + '" />'
        );
      } else {
        // Invisible hit wedge so empty hours are still clickable cleanly
        var hitPath = describeArcSector(cx, cy, rInner, rMax, startDeg, endDeg);
        parts.push('<path d="' + hitPath + '" fill="transparent" />');
      }
      parts.push('<title>' + escapeHtml(hhLabel + ': ' + count + ' pieza(s)') + '</title>');
      parts.push('</g>');

      // Hour labels every 3 hours
      if (hour % 3 === 0) {
        var lp = polarToCartesian(cx, cy, rLabel, hour * 15);
        parts.push(
          '<text x="' + lp.x.toFixed(1) + '" y="' + (lp.y + 4).toFixed(1) + '" text-anchor="middle" fill="' +
            (isSelected ? '#f3efe6' : isMadrugada ? '#f39592' : '#767f91') +
            '" font-family="ui-monospace, Consolas, monospace" font-size="10.5">' +
            String(hour).padStart(2, '0') +
            'h</text>'
        );
      }
    }

    // Center readout
    var centerTop = state.filters.hour !== null
      ? String(state.filters.hour).padStart(2, '0') + ':00'
      : String(peakHour).padStart(2, '0') + ':00';
    var centerBottom = state.filters.hour !== null
      ? (byHour[state.filters.hour] || 0) + ' pieza(s)'
      : 'Pico · ' + peakVal;

    parts.push(
      '<text x="170" y="165" text-anchor="middle" fill="#f3efe6" font-family="ui-monospace, Consolas, monospace" font-size="18" font-weight="600">' +
        escapeHtml(centerTop) +
        '</text>'
    );
    parts.push(
      '<text x="170" y="185" text-anchor="middle" fill="#a4acb9" font-family="-apple-system, Segoe UI, sans-serif" font-size="10.5">' +
        escapeHtml(centerBottom) +
        '</text>'
    );
    parts.push('</svg>');

    dom.seismographMount.innerHTML = parts.join('');
    dom.btnClearHour.hidden = state.filters.hour === null;
    dom.seismographReadout.textContent =
      state.filters.hour !== null
        ? 'Filtro ' + String(state.filters.hour).padStart(2, '0') + ':00–' + String(state.filters.hour).padStart(2, '0') + ':59'
        : 'Todas las horas';
  }

  /* ========================================================================
     6-Wing Gallery Map & Filter Controls
     ======================================================================== */

  function renderWingTabs() {
    var wings = state.museum.wings;
    var byWing = state.museum.stats.byWing || {};
    var total = state.museum.exhibits.length;

    var html = [];
    html.push(
      '<button type="button" role="tab" class="wing-tab' +
        (state.filters.wing === 'all' ? ' is-active' : '') +
        '" aria-selected="' + (state.filters.wing === 'all' ? 'true' : 'false') +
        '" data-wing="all">' +
        '<span class="wing-roman">I–VI</span>' +
        '<span>Todas las salas</span>' +
        '<span class="wing-count mono">' + total + '</span>' +
        '</button>'
    );

    wings.forEach(function (w) {
      var isActive = state.filters.wing === w.id;
      var isVault = w.id === 'boveda-censurada';
      var count = Number(byWing[w.id] || 0);
      html.push(
        '<button type="button" role="tab" class="wing-tab' +
          (isActive ? ' is-active' : '') +
          (isVault ? ' is-vault' : '') +
          '" aria-selected="' + (isActive ? 'true' : 'false') +
          '" data-wing="' + escapeHtml(w.id) + '">' +
          '<span class="wing-roman">' + escapeHtml(w.roman || '') + '</span>' +
          '<span>' + escapeHtml(w.title) + '</span>' +
          '<span class="wing-count mono">' + count + '</span>' +
          '</button>'
      );
    });

    dom.wingsTabs.innerHTML = html.join('');
    renderWingBanner();
  }

  function renderWingBanner() {
    if (state.filters.wing === 'all') {
      dom.wingBanner.hidden = true;
      return;
    }
    var wing = state.wingsMap[state.filters.wing];
    if (!wing) {
      dom.wingBanner.hidden = true;
      return;
    }
    var isVault = wing.id === 'boveda-censurada';
    dom.wingBanner.hidden = false;
    dom.wingBanner.innerHTML =
      '<div class="wing-banner-card' + (isVault ? ' is-vault' : '') + '">' +
      '<div>' +
      '<div class="wing-banner-roman">Sala ' + escapeHtml(wing.roman || '') + (isVault ? ' · Acceso Restringido' : '') + '</div>' +
      '<h3 class="wing-banner-title">' + escapeHtml(wing.title) + '</h3>' +
      '<p class="wing-banner-tagline">' + escapeHtml(wing.subtitle || '') + ' — ' + escapeHtml(wing.tagline || '') + '</p>' +
      '</div>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="clear-wing">Ver todas</button>' +
      '</div>';
  }

  function renderActiveChips() {
    var chips = [];
    if (state.filters.hour !== null) {
      var hStr = String(state.filters.hour).padStart(2, '0') + ':00';
      chips.push(
        '<span class="active-chip">Hora ' +
          escapeHtml(hStr) +
          ' <button type="button" data-action="clear-hour" aria-label="Quitar filtro de hora">×</button></span>'
      );
    }
    if (state.filters.q.trim()) {
      chips.push(
        '<span class="active-chip">«' +
          escapeHtml(state.filters.q.trim().slice(0, 28)) +
          '» <button type="button" data-action="clear-search" aria-label="Quitar búsqueda">×</button></span>'
      );
    }
    dom.activeChips.innerHTML = chips.join('');
  }

  /* ========================================================================
     Hybrid Search Pipeline (HTTP /api/search with local MuseoSearch fallback)
     ======================================================================== */

  function filterByAbsolutionStatus(exhibits) {
    if (state.filters.status === 'all') return exhibits;
    return exhibits.filter(function (ex) {
      var abs = getExhibitAbsolution(ex).isAbsolved;
      return state.filters.status === 'absolved' ? abs : !abs;
    });
  }

  function runLocalSearch() {
    if (!global.MuseoSearch) return state.museum.exhibits.slice();
    var res = global.MuseoSearch.search(state.searchIndex || state.museum.exhibits, {
      q: state.filters.q,
      wing: state.filters.wing,
      severity: state.filters.severity,
      hour: state.filters.hour !== null ? state.filters.hour : undefined,
      limit: 200,
    });
    state.searchMode = 'local-hybrid';
    return res.results.map(function (r) {
      return r.exhibit;
    });
  }

  function applyFiltersAndRender() {
    renderActiveChips();
    renderWingTabs();
    renderCircadianSeismograph();

    var hasQuery = Boolean(state.filters.q.trim());
    var seq = ++state.searchSeq;

    if (state.httpApiLive && (hasQuery || state.filters.hour !== null)) {
      var params = new URLSearchParams();
      if (hasQuery) params.set('q', state.filters.q.trim());
      if (state.filters.wing !== 'all') params.set('wing', state.filters.wing);
      if (state.filters.severity !== 'all') params.set('severity', state.filters.severity);
      if (state.filters.hour !== null) params.set('hour', String(state.filters.hour));

      global
        .fetch('/api/search?' + params.toString(), { headers: { Accept: 'application/json' } })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (json) {
          if (seq !== state.searchSeq) return;
          var list = Array.isArray(json.results)
            ? json.results
                .map(function (r) {
                  return r && r.exhibit ? r.exhibit : state.exhibitsById[r && r.id];
                })
                .filter(Boolean)
            : [];
          state.searchMode = json.mode === 'hybrid-pinecone' || json.mode === 'pinecone-hybrid'
            ? 'pinecone-hybrid'
            : 'local-hybrid';
          state.visibleExhibits = filterByAbsolutionStatus(list);
          renderGalleryGrid();
        })
        .catch(function () {
          if (seq !== state.searchSeq) return;
          state.visibleExhibits = filterByAbsolutionStatus(runLocalSearch());
          renderGalleryGrid();
        });
      return;
    }

    state.visibleExhibits = filterByAbsolutionStatus(runLocalSearch());
    renderGalleryGrid();
  }

  /* ========================================================================
     Vitrine Gallery Cards Rendering
     ======================================================================== */

  function renderGalleryGrid() {
    var list = state.visibleExhibits;
    var isPinecone = state.searchMode === 'pinecone-hybrid';
    dom.searchModeBadge.textContent = isPinecone ? 'Pinecone Híbrido' : 'Índice Local';
    dom.searchModeBadge.classList.toggle('is-pinecone', isPinecone);
    dom.resultsCount.textContent = list.length + (list.length === 1 ? ' pieza' : ' piezas');

    if (list.length === 0) {
      dom.exhibitGrid.innerHTML = '';
      dom.emptyState.hidden = false;
      return;
    }

    dom.emptyState.hidden = true;
    var audioState = global.MuseoAudio ? global.MuseoAudio.getState() : { status: 'idle', exhibitId: null };
    var activeTourId =
      state.tour.active && state.tour.queue[state.tour.index]
        ? state.tour.queue[state.tour.index].id
        : null;

    var cardsHtml = list.map(function (ex) {
      var wing = state.wingsMap[ex.wing] || { roman: '·', title: ex.wing };
      var isVault = ex.wing === 'boveda-censurada';
      var abs = getExhibitAbsolution(ex);
      var isPlaying = audioState.status === 'playing' && audioState.exhibitId === ex.id;
      var isPaused = audioState.status === 'paused' && audioState.exhibitId === ex.id;
      var isTourSpotlight = activeTourId === ex.id;

      var ev = ex.evidence || {};
      var keyFile = Array.isArray(ev.files) && ev.files.length > 0 ? ev.files[0] : '—';
      var extraFiles = Array.isArray(ev.files) && ev.files.length > 1 ? ' (+' + (ev.files.length - 1) + ')' : '';
      var estSec = (ex.audioguide && ex.audioguide.estimatedSeconds) || 20;

      var statusBadge = abs.isAbsolved
        ? '<span class="absolved-seal">✓ ABSUELTA</span>'
        : '<span class="severity-pill severity-' + escapeHtml(ex.severity || 'media') + '">' +
          escapeHtml(SEVERITY_LABELS[ex.severity] || ex.severity || 'Media') +
          '</span>';

      var vaultTape = isVault
        ? '<div class="vault-tape"><span>CENSURADO EN ORIGEN · BÓVEDA VI</span><span>SIN SECRETOS</span></div>'
        : '';

      var audioBtnInner = isPlaying
        ? '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span><span>Pausar guía</span>'
        : isPaused
        ? '<span>▶ Reanudar (~' + escapeHtml(estSec) + ' s)</span>'
        : '<span>▶ Audioguía (~' + escapeHtml(estSec) + ' s)</span>';

      return (
        '<article class="exhibit-card' +
        (isVault ? ' is-vault' : '') +
        (abs.isAbsolved ? ' is-absolved' : '') +
        (isTourSpotlight ? ' tour-spotlight' : '') +
        '" data-exhibit-id="' + escapeHtml(ex.id) + '">' +
        vaultTape +
        '<div class="card-body">' +
        '<div class="card-header-row">' +
        '<div class="card-id-group">' +
        '<span class="catalog-stamp">' + escapeHtml(ex.catalogNumber || 'CAT') + '</span>' +
        '<span class="wing-pill">Sala ' + escapeHtml(wing.roman || '') + ' · ' + escapeHtml(wing.title) + '</span>' +
        '</div>' +
        statusBadge +
        '</div>' +
        '<h3 class="card-title">' + escapeHtml(ex.title) + '</h3>' +
        '<p class="card-curator-note">' + escapeHtml(ex.curatorNote || ex.subtitle || '') + '</p>' +
        '<div class="evidence-strip">' +
        '<div class="ev-item"><span class="ev-label">Repositorio</span><span class="ev-val mono">' + escapeHtml(ev.repo || '—') + '</span></div>' +
        '<div class="ev-item"><span class="ev-label">Commit · Hora</span><span class="ev-val mono"><span class="ev-sha">' + escapeHtml(ev.shortSha || '—') + '</span> · ' + escapeHtml(ev.localTime || formatDateDisplay(ev.date).slice(0, 10)) + '</span></div>' +
        '<div class="ev-item ev-item-wide"><span class="ev-label">Archivo principal</span><span class="ev-val mono">' + escapeHtml(keyFile + extraFiles) + '</span></div>' +
        '</div>' +
        '</div>' +
        '<div class="card-footer">' +
        '<button type="button" class="btn-audio-inline' + (isPlaying ? ' is-playing' : '') + '" data-action="play-audio" data-id="' + escapeHtml(ex.id) + '">' +
        audioBtnInner +
        '</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="inspect" data-id="' + escapeHtml(ex.id) + '">Inspeccionar pieza</button>' +
        '</div>' +
        '</article>'
      );
    });

    dom.exhibitGrid.innerHTML = cardsHtml.join('');
  }

  /* ========================================================================
     Deep Curatorial Inspection Modal (S2, S3, S4, S9.4, S9.6)
     ======================================================================== */

  function openExhibitModal(exhibitId) {
    var ex = state.exhibitsById[exhibitId];
    if (!ex) return;
    state.activeModalExhibitId = exhibitId;
    renderExhibitModal(exhibitId);
    dom.exhibitModal.hidden = false;
    document.body.classList.add('modal-open');
    var sheet = dom.exhibitModal.querySelector('.modal-sheet');
    if (sheet) sheet.focus();
  }

  function closeExhibitModal() {
    state.activeModalExhibitId = null;
    dom.exhibitModal.hidden = true;
    syncModalBodyLock();
  }

  function navigateModal(delta) {
    if (!state.activeModalExhibitId) return;
    var pool = state.visibleExhibits.length ? state.visibleExhibits : state.museum.exhibits;
    var idx = pool.findIndex(function (e) {
      return e.id === state.activeModalExhibitId;
    });
    if (idx === -1) return;
    var nextIdx = (idx + delta + pool.length) % pool.length;
    openExhibitModal(pool[nextIdx].id);
  }

  function renderExhibitModal(exhibitId) {
    var ex = state.exhibitsById[exhibitId];
    if (!ex) return;

    var wing = state.wingsMap[ex.wing] || { roman: '·', title: ex.wing };
    var isVault = ex.wing === 'boveda-censurada';
    var abs = getExhibitAbsolution(ex);
    var ev = ex.evidence || {};
    var ag = ex.audioguide || ex.audio || {};
    var lesson = ex.lesson || {};
    var checklist = getChecklist(ex);
    var savedChecks = state.absolvedMap[ex.id] || {};
    var audioSnap = global.MuseoAudio ? global.MuseoAudio.getState() : { status: 'idle', exhibitId: null, rate: 1.0, elapsed: 0, duration: 20, progress: 0, engine: 'webspeech' };
    var isCurrentAudio = audioSnap.exhibitId === ex.id;
    var isPlaying = isCurrentAudio && audioSnap.status === 'playing';
    var isPaused = isCurrentAudio && audioSnap.status === 'paused';

    var verifiedUrl = safeGitHubUrl(ev.commitUrl);
    var commitLinkHtml = verifiedUrl
      ? '<a class="ext-link" href="' + escapeHtml(verifiedUrl) + '" target="_blank" rel="noopener noreferrer">Ver en GitHub ↗</a>'
      : '';

    dom.modalExhibitMeta.innerHTML =
      '<span class="catalog-stamp">' + escapeHtml(ex.catalogNumber || 'CAT') + '</span>' +
      '<span class="badge badge-muted">Sala ' + escapeHtml(wing.roman || '') + ' · ' + escapeHtml(wing.title) + '</span>' +
      (abs.isAbsolved
        ? '<span class="absolved-seal">✓ PIEZA ABSUELTA</span>'
        : '<span class="severity-pill severity-' + escapeHtml(ex.severity || 'media') + '">Severidad ' + escapeHtml(SEVERITY_LABELS[ex.severity] || ex.severity || 'Media') + '</span>');

    var pool = state.visibleExhibits.length ? state.visibleExhibits : state.museum.exhibits;
    dom.btnModalPrev.disabled = pool.length <= 1;
    dom.btnModalNext.disabled = pool.length <= 1;

    // Build transcript sentences
    var rawScript = String(ag.script || ex.curatorNote || '');
    var sentences = rawScript.match(/[^.!?]+[.!?…]*/g) || [rawScript];
    var transcriptHtml = sentences
      .map(function (sentence, idx) {
        var isCur = isCurrentAudio && audioSnap.status !== 'idle' && audioSnap.activeSentenceIndex === idx;
        return '<span class="transcript-sentence' + (isCur ? ' is-current' : '') + '">' + escapeHtml(sentence.trim()) + '</span> ';
      })
      .join('');

    // Build metrics chips
    var metricKeys = ex.metrics ? Object.keys(ex.metrics) : [];
    var metricsHtml = metricKeys
      .map(function (k) {
        return '<span class="file-chip">' + escapeHtml(formatMetricLabel(k)) + ': ' + escapeHtml(ex.metrics[k]) + '</span>';
      })
      .join('');

    // Build files list
    var filesHtml = (Array.isArray(ev.files) ? ev.files : [])
      .map(function (f) {
        return '<span class="file-chip">' + escapeHtml(f) + '</span>';
      })
      .join('');

    // Related commits timeline
    var related = Array.isArray(ev.relatedCommits) ? ev.relatedCommits : [];
    var relatedHtml = '';
    if (related.length > 0) {
      relatedHtml =
        '<div style="margin-top:16px">' +
        '<span class="ev-label">Cronología de commits relacionados (' + related.length + ')</span>' +
        '<div class="related-timeline">' +
        related
          .map(function (rc) {
            var rcUrl = safeGitHubUrl(rc.commitUrl);
            var rcSha = escapeHtml(rc.shortSha || String(rc.sha || '').slice(0, 7));
            var rcLink = rcUrl
              ? '<a class="ext-link mono" href="' + escapeHtml(rcUrl) + '" target="_blank" rel="noopener noreferrer">' + rcSha + ' ↗</a>'
              : '<span class="mono ev-sha">' + rcSha + '</span>';
            return (
              '<div class="timeline-item">' +
              rcLink +
              ' · <span class="mono" style="color:var(--text-muted)">' + escapeHtml(formatDateDisplay(rc.date)) + '</span>' +
              '<div>' + escapeHtml(rc.subject || '') + '</div>' +
              '</div>'
            );
          })
          .join('') +
        '</div></div>';
    }

    // Remediation commands
    var commands = Array.isArray(lesson.commands) ? lesson.commands : [];
    var commandsHtml = commands
      .map(function (cmd, idx) {
        return (
          '<div class="command-row">' +
          '<code>' + escapeHtml(cmd) + '</code>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-cmd" data-cmd-index="' + idx + '">Copiar</button>' +
          '</div>'
        );
      })
      .join('');

    // Interactive Absolution Checklist
    var checklistHtml = checklist
      .map(function (item) {
        var isChecked = Boolean(savedChecks[item.id]);
        return (
          '<li><label class="checklist-item' + (isChecked ? ' is-checked' : '') + '">' +
          '<input type="checkbox" data-action="toggle-check" data-exhibit-id="' + escapeHtml(ex.id) + '" data-check-id="' + escapeHtml(item.id) + '"' + (isChecked ? ' checked' : '') + ' />' +
          '<span>' + escapeHtml(item.text) + '</span>' +
          '</label></li>'
        );
      })
      .join('');

    var audioDuration = isCurrentAudio ? audioSnap.duration : Number(ag.estimatedSeconds) || 20;
    var audioElapsed = isCurrentAudio ? audioSnap.elapsed : 0;
    var audioPct = isCurrentAudio ? Math.round((audioSnap.progress || 0) * 100) : 0;
    var audioEngineText = isCurrentAudio
      ? engineLabel(audioSnap.engine)
      : ag.file
      ? 'Deepgram TTS'
      : 'Narrador Web Speech';

    var bodyHtml = [];

    if (isVault) {
      bodyHtml.push(
        '<div class="vault-tape" style="border-radius:var(--radius-sm);border:1px solid var(--crimson-border)">' +
          '<span>LA BÓVEDA CENSURADA · PROTECCIÓN ACTIVA</span>' +
          '<span>' + escapeHtml(ev.redactionSummary || 'Credenciales enmascaradas en origen') + '</span>' +
          '</div>'
      );
    }

    // Header Title + Curator Note
    bodyHtml.push(
      '<div>' +
        '<h2 id="modal-exhibit-title" class="modal-title">' + escapeHtml(ex.title) + '</h2>' +
        '<p class="modal-subtitle">' + escapeHtml(ex.subtitle || '') + '</p>' +
        '<blockquote class="modal-curator-quote">' + escapeHtml(ex.curatorNote || '') + '</blockquote>' +
        '</div>'
    );

    // 1. Audioguide Deck
    bodyHtml.push(
      '<section class="panel-block" aria-label="Audioguía curatorial">' +
        '<div class="panel-heading-row">' +
        '<h3 class="panel-heading">Audioguía Curatorial</h3>' +
        '<span id="modal-audio-engine" class="badge badge-muted mono">' + escapeHtml(audioEngineText) + '</span>' +
        '</div>' +
        '<div class="audio-controls-row">' +
        '<button type="button" class="btn btn-primary btn-sm" id="btn-modal-audio-toggle" data-action="modal-audio-toggle" data-id="' + escapeHtml(ex.id) + '">' +
        (isPlaying ? 'Pausar' : isPaused ? 'Reanudar' : '▶ Reproducir guía') +
        '</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="modal-audio-stop">Detener</button>' +
        '<div id="modal-audio-track" class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + audioPct + '" title="Clic para avanzar">' +
        '<div id="modal-audio-fill" class="progress-fill" style="width:' + audioPct + '%"></div>' +
        '</div>' +
        '<span id="modal-audio-timer" class="mono" style="font-size:0.78rem;color:var(--text-secondary)">' +
        escapeHtml(global.MuseoAudio.formatTime(audioElapsed) + ' / ' + global.MuseoAudio.formatTime(audioDuration)) +
        '</span>' +
        '<button type="button" class="btn btn-ghost btn-sm mono" data-action="modal-audio-rate">' +
        (audioSnap.rate === 1.25 ? '1.25x' : '1.0x') +
        '</button>' +
        '</div>' +
        '<div id="modal-audio-transcript" class="audio-transcript">' + transcriptHtml + '</div>' +
        '</section>'
    );

    // 2. Verifiable Evidence Panel
    bodyHtml.push(
      '<section class="panel-block' + (isVault ? ' panel-block-vault' : '') + '" aria-label="Evidencia verificable">' +
        '<div class="panel-heading-row">' +
        '<h3 class="panel-heading">Evidencia Verificable</h3>' +
        '<span class="mono" style="font-size:0.76rem;color:var(--text-muted)">Índice de vergüenza: ' + escapeHtml(ex.shameScore || '—') + '/100</span>' +
        '</div>' +
        '<div class="evidence-grid">' +
        '<div class="evidence-cell"><span class="ev-label">Repositorio</span><div class="mono" style="margin-top:4px;word-break:break-all">' + escapeHtml(ev.repo || '—') + '</div></div>' +
        '<div class="evidence-cell"><span class="ev-label">Autor</span><div style="margin-top:4px">' + escapeHtml(ev.author || '—') + '</div></div>' +
        '<div class="evidence-cell"><span class="ev-label">Fecha y reloj local</span><div class="mono" style="margin-top:4px;font-size:0.82rem">' + escapeHtml(formatDateDisplay(ev.date, ev.localTime)) + '</div></div>' +
        '<div class="evidence-cell evidence-cell-wide"><span class="ev-label">Commit SHA completo</span>' +
        '<div class="sha-row">' +
        '<code class="sha-code mono">' + escapeHtml(ev.sha || ev.shortSha || '—') + '</code>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-sha" data-sha="' + escapeHtml(ev.sha || ev.shortSha || '') + '">Copiar SHA</button>' +
        commitLinkHtml +
        '</div></div>' +
        '<div class="evidence-cell evidence-cell-wide"><span class="ev-label">Mensaje original del commit</span><div class="mono" style="margin-top:4px;font-size:0.84rem">' + escapeHtml(ev.subject || '—') + '</div></div>' +
        '</div>' +
        (metricsHtml ? '<div class="files-list" style="margin-bottom:12px">' + metricsHtml + '</div>' : '') +
        (filesHtml ? '<div><span class="ev-label">Archivos afectados</span><div class="files-list">' + filesHtml + '</div></div>' : '') +
        '<div style="margin-top:14px"><span class="ev-label">Extracto sanitizado de evidencia</span>' +
        '<pre class="excerpt-pre">' + formatRedactedExcerpt(ev.excerpt) + '</pre></div>' +
        relatedHtml +
        '</section>'
    );

    // 3. Engineering Lesson & Interactive Absolution Checklist
    bodyHtml.push(
      '<section class="panel-block" aria-label="Lección de ingeniería y remediación">' +
        '<div class="panel-heading-row">' +
        '<h3 class="panel-heading">Lección de Ingeniería &amp; Absolución</h3>' +
        '<span class="mono ' + (abs.isAbsolved ? 'badge badge-connected' : 'badge badge-muted') + '">' +
        abs.checked + '/' + abs.total + ' pasos completados' +
        '</span>' +
        '</div>' +
        '<strong style="display:block;font-size:0.98rem;margin-bottom:6px">' + escapeHtml(lesson.title || 'Higiene de repositorio') + '</strong>' +
        '<p style="margin:0;font-size:0.9rem;color:var(--text-primary)">' + escapeHtml(lesson.summary || '') + '</p>' +
        (lesson.whyItMatters ? '<p class="lesson-why"><strong>Por qué importa:</strong> ' + escapeHtml(lesson.whyItMatters) + '</p>' : '') +
        (commandsHtml ? '<div><span class="ev-label">Comandos sugeridos</span><div class="commands-list">' + commandsHtml + '</div></div>' : '') +
        (lesson.guardrail ? '<div class="guardrail-box"><strong>Guardrail preventivo:</strong> ' + escapeHtml(lesson.guardrail) + '</div>' : '') +
        '<div><span class="ev-label" style="margin-bottom:8px">Lista interactiva de absolución (se guarda en este navegador)</span>' +
        '<ul class="checklist-list">' + checklistHtml + '</ul></div>' +
        '</section>'
    );

    // Footer Actions
    bodyHtml.push(
      '<div class="modal-footer-actions">' +
        '<button type="button" class="btn btn-primary" data-action="open-share" data-id="' + escapeHtml(ex.id) + '">Placa para @flydotio</button>' +
        '<button type="button" class="btn btn-ghost" data-action="export-plan">Exportar Plan Completo (.md)</button>' +
        '</div>'
    );

    dom.modalExhibitBody.innerHTML = bodyHtml.join('');
  }

  /* ========================================================================
     Sala de Trazabilidad del Sprite & Rondas Nocturnas (S6, S9.5)
     ======================================================================== */

  function openProvenanceModal() {
    state.provenanceOpen = true;
    renderProvenanceModal();
    dom.provenanceModal.hidden = false;
    document.body.classList.add('modal-open');
    var sheet = dom.provenanceModal.querySelector('.modal-sheet');
    if (sheet) sheet.focus();
  }

  function closeProvenanceModal() {
    state.provenanceOpen = false;
    dom.provenanceModal.hidden = true;
    syncModalBodyLock();
  }

  function renderProvenanceModal() {
    var m = state.museum;
    var prov = m.provenance || {};
    var connectors = m.connectors || {};
    var connectorOrder = ['github', 'deepgram', 'pinecone', 'box'];

    var connectorsHtml = connectorOrder
      .map(function (key) {
        var c = connectors[key] || {
          provider: key,
          status: 'offline',
          gatewayBaseUrl: 'http://sprite.internal/v1/gateway/' + key,
          detail: 'Ejecutando con fallback local determinista.',
        };
        var meta = CONNECTOR_STATUS_META[c.status] || { label: c.status || 'Offline', cls: 'badge-muted' };
        return (
          '<div class="connector-card">' +
          '<div class="connector-head">' +
          '<span class="connector-name">' + escapeHtml(c.provider || key) + '</span>' +
          '<span class="badge ' + meta.cls + '">' + escapeHtml(meta.label) + '</span>' +
          '</div>' +
          '<div class="connector-path mono">' + escapeHtml(c.gatewayBaseUrl || ('http://sprite.internal/v1/gateway/' + key)) + '</div>' +
          (c.account ? '<div class="mono" style="font-size:0.74rem;color:var(--text-primary)">Cuenta: ' + escapeHtml(c.account) + '</div>' : '') +
          '<div class="connector-detail">' + escapeHtml(c.detail || 'Conector listo para Sprite.') + '</div>' +
          '</div>'
        );
      })
      .join('');

    var rounds = Array.isArray(m.rounds) ? m.rounds.slice().reverse() : [];
    var roundsHtml = rounds.length
      ? rounds
          .map(function (r) {
            var used = Array.isArray(r.connectorsUsed) && r.connectorsUsed.length
              ? r.connectorsUsed.join(', ')
              : 'fallback local';
            return (
              '<div class="round-item">' +
              '<div class="round-top">' +
              '<span class="catalog-stamp">Ronda #' + escapeHtml(r.roundNumber || '—') + ' · ' + escapeHtml(r.roundId || '') + '</span>' +
              '<span class="mono" style="font-size:0.76rem;color:var(--text-muted)">' + escapeHtml(formatDateDisplay(r.timestamp)) + '</span>' +
              '</div>' +
              '<div class="round-metrics mono">' +
              '<span>Fuente: ' + escapeHtml(r.source || m.source) + '</span>' +
              '<span>Repos: ' + escapeHtml(r.reposInspected || 0) + '</span>' +
              '<span>Commits: ' + escapeHtml(r.commitsAudited || 0) + '</span>' +
              '<span>Nuevas: +' + escapeHtml(r.newExhibits || 0) + '</span>' +
              '<span>Deduplicadas: ' + escapeHtml(r.alreadyCatalogued || 0) + '</span>' +
              '<span>Total: ' + escapeHtml(r.totalExhibitsAfter || 0) + '</span>' +
              '</div>' +
              '<div style="margin-top:6px;font-size:0.76rem;color:var(--text-muted)">Conectores: <span class="mono">' + escapeHtml(used) + '</span></div>' +
              (r.note ? '<p class="round-note">' + escapeHtml(r.note) + '</p>' : '') +
              '</div>'
            );
          })
          .join('')
      : '<p style="color:var(--text-secondary);margin:0">Aún no hay rondas nocturnas registradas en este catálogo.</p>';

    var reposHtml = (m.repos || [])
      .map(function (r) {
        return (
          '<span class="file-chip">' +
          escapeHtml(r.repo) +
          ' · ' + escapeHtml(r.commitsInspected || 0) + ' commits · ' +
          escapeHtml(r.exhibitsFound || 0) + ' piezas</span>'
        );
      })
      .join('');

    var boxMeta = prov.boxArchive
      ? escapeHtml((prov.boxArchive.filename || 'dossier') + ' · SHA-256 ' + String(prov.boxArchive.sha256 || '').slice(0, 14) + '…')
      : 'Archivo local determinista (sin Box conectado)';

    var pineconeMeta = prov.pineconeSync
      ? escapeHtml('Namespace ' + (prov.pineconeSync.namespace || 'museo') + ' (' + (prov.pineconeSync.mode || 'synced') + ')')
      : 'Índice híbrido local BM25 + sinónimos';

    dom.provenanceModalBody.innerHTML =
      '<div>' +
      '<h2 id="provenance-modal-title" class="modal-title">Trazabilidad Zero-Trust del Sprite</h2>' +
      '<p class="modal-subtitle">Arquitectura de seguridad, conectores Sprites 2 descubiertos y bitácora incremental de rondas nocturnas.</p>' +
      '</div>' +
      '<section class="guarantees-grid" aria-label="Garantías de seguridad">' +
      '<div class="guarantee-card"><h3 class="guarantee-title">0 tokens en disco</h3><p class="guarantee-desc">Las credenciales viven fuera del Sprite. Ningún PAT ni API key se guarda en el entorno ni en el catálogo.</p></div>' +
      '<div class="guarantee-card"><h3 class="guarantee-title">Gateway exclusivo</h3><p class="guarantee-desc mono">' + escapeHtml(prov.gatewayHost || 'http://sprite.internal/v1/gateway/*') + '</p></div>' +
      '<div class="guarantee-card"><h3 class="guarantee-title">GitHub solo lectura</h3><p class="guarantee-desc">Solo peticiones GET sobre repositorios públicos propios no-fork y no archivados.</p></div>' +
      '<div class="guarantee-card"><h3 class="guarantee-title">Censura en origen</h3><p class="guarantee-desc">' + escapeHtml(prov.secretsRedactedBeforePersist || m.stats.redactedSecretsCount || 0) + ' indicio(s) enmascarados antes de persistir, indexar o narrar.</p></div>' +
      '</section>' +
      '<section class="panel-block">' +
      '<div class="panel-heading-row"><h3 class="panel-heading">Conectores Sprites 2</h3><span class="mono" style="font-size:0.76rem;color:var(--text-muted)">Búsqueda: ' + escapeHtml(prov.searchMode || 'local-hybrid') + ' · Audio: ' + escapeHtml(prov.audioMode || 'webspeech-transcript') + '</span></div>' +
      '<div class="connectors-grid">' + connectorsHtml + '</div>' +
      '</section>' +
      '<section class="panel-block">' +
      '<div class="panel-heading-row"><h3 class="panel-heading">Recibo Criptográfico &amp; Archivo</h3></div>' +
      '<div class="evidence-grid">' +
      '<div class="evidence-cell evidence-cell-wide"><span class="ev-label">Recibo SHA-256 de la exhibición</span><div class="sha-row"><code class="sha-code mono">' + escapeHtml(m.receiptSha256 || 'No emitido') + '</code>' +
      (m.receiptSha256 ? '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-sha" data-sha="' + escapeHtml(m.receiptSha256) + '">Copiar SHA-256</button>' : '') +
      '</div></div>' +
      '<div class="evidence-cell"><span class="ev-label">Archivo Box / Trail</span><div class="mono" style="margin-top:4px;font-size:0.78rem">' + boxMeta + '</div></div>' +
      '<div class="evidence-cell"><span class="ev-label">Índice Pinecone</span><div class="mono" style="margin-top:4px;font-size:0.78rem">' + pineconeMeta + '</div></div>' +
      '<div class="evidence-cell"><span class="ev-label">Generado</span><div class="mono" style="margin-top:4px;font-size:0.78rem">' + escapeHtml(formatDateDisplay(m.generatedAt)) + '</div></div>' +
      '</div>' +
      (reposHtml ? '<div><span class="ev-label">Repositorios inspeccionados (' + m.repos.length + ')</span><div class="files-list">' + reposHtml + '</div></div>' : '') +
      '</section>' +
      '<section class="panel-block">' +
      '<div class="panel-heading-row"><h3 class="panel-heading">Bitácora de Rondas Nocturnas</h3><span class="mono" style="font-size:0.76rem;color:var(--text-muted)">' + rounds.length + ' ronda(s)</span></div>' +
      '<div class="rounds-list">' + roundsHtml + '</div>' +
      '</section>';
  }

  /* ========================================================================
     Shareable Postcard for @flydotio (S9.6 — 100% Secret-Free)
     ======================================================================== */

  function buildShareText(ex) {
    var wing = state.wingsMap[ex.wing] || { roman: '', title: ex.wing };
    var ev = ex.evidence || {};
    var isVault = ex.wing === 'boveda-censurada';
    var safeSummary = isVault
      ? 'Indicio sensible detectado y censurado en origen (cero secretos expuestos).'
      : String(ex.curatorNote || ex.subtitle || '').slice(0, 150);

    return (
      '🏛️ Mi curador en un Fly.io Sprite acaba de catalogar la pieza ' +
      (ex.catalogNumber || 'CAT') +
      ' en «El Museo de los Horrores»:\n\n' +
      '«' + ex.title + '» (Sala ' + (wing.roman || '') + ' · ' + wing.title + ')\n' +
      safeSummary + '\n' +
      'Repo: ' + (ev.repo || 'local') + ' · Commit: ' + (ev.shortSha || '—') + '\n' +
      'Lección: ' + ((ex.lesson && ex.lesson.title) || 'Higiene Git') + '\n\n' +
      '@flydotio #FlyHackmas #Sprites'
    );
  }

  function buildPostcardSvg(ex) {
    var wing = state.wingsMap[ex.wing] || { roman: '', title: ex.wing };
    var ev = ex.evidence || {};
    var isVault = ex.wing === 'boveda-censurada';
    var accent = isVault ? '#d9534f' : '#d99b43';
    var safeNote = isVault
      ? 'Pieza de La Bóveda Censurada: evidencia sanitizada en origen sin exponer secretos.'
      : String(ex.curatorNote || ex.subtitle || '').slice(0, 130);
    var lessonTitle = String((ex.lesson && ex.lesson.title) || 'Higiene continua en Git').slice(0, 80);

    return [
      '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">',
      '<defs><radialGradient id="spot" cx="20%" cy="0%" r="85%"><stop offset="0%" stop-color="' + accent + '" stop-opacity="0.22"/><stop offset="100%" stop-color="#090a0f" stop-opacity="0"/></radialGradient></defs>',
      '<rect width="960" height="540" fill="#090a0f"/>',
      '<rect width="960" height="540" fill="url(#spot)"/>',
      '<rect x="32" y="32" width="896" height="476" rx="18" fill="#11131b" stroke="' + accent + '" stroke-opacity="0.5" stroke-width="1.5"/>',
      '<text x="72" y="92" fill="' + accent + '" font-family="ui-monospace, Consolas, monospace" font-size="16" letter-spacing="3">EL MUSEO DE LOS HORRORES · ' + escapeXml(ex.catalogNumber || 'CAT') + '</text>',
      '<text x="888" y="92" text-anchor="end" fill="#a4acb9" font-family="ui-monospace, Consolas, monospace" font-size="15">SALA ' + escapeXml(wing.roman || '') + ' · ' + escapeXml(wing.title) + '</text>',
      '<text x="72" y="170" fill="#f3efe6" font-family="Georgia, Times New Roman, serif" font-size="38" font-weight="600">' + escapeXml(String(ex.title || '').slice(0, 48)) + '</text>',
      '<text x="72" y="226" fill="#a4acb9" font-family="Segoe UI, Arial, sans-serif" font-size="20">' + escapeXml(safeNote.slice(0, 68)) + '</text>',
      '<text x="72" y="258" fill="#a4acb9" font-family="Segoe UI, Arial, sans-serif" font-size="20">' + escapeXml(safeNote.slice(68, 136)) + '</text>',
      '<rect x="72" y="302" width="816" height="86" rx="10" fill="#0d0f16" stroke="rgba(255,255,255,0.1)"/>',
      '<text x="96" y="336" fill="#767f91" font-family="ui-monospace, Consolas, monospace" font-size="13">EVIDENCIA VERIFICABLE (100% LIBRE DE SECRETOS)</text>',
      '<text x="96" y="366" fill="#f3efe6" font-family="ui-monospace, Consolas, monospace" font-size="18">' + escapeXml((ev.repo || 'local') + '  ·  ' + (ev.shortSha || '—') + '  ·  ' + formatDateDisplay(ev.date, ev.localTime)) + '</text>',
      '<text x="72" y="438" fill="#7ee3af" font-family="Segoe UI, Arial, sans-serif" font-size="17">Lección: ' + escapeXml(lessonTitle) + '</text>',
      '<text x="72" y="476" fill="#767f91" font-family="ui-monospace, Consolas, monospace" font-size="14">Curaduría Zero-Trust en Fly.io Sprite · Cero tokens en disco</text>',
      '<text x="888" y="476" text-anchor="end" fill="' + accent + '" font-family="ui-monospace, Consolas, monospace" font-size="15">@flydotio #FlyHackmas</text>',
      '</svg>',
    ].join('');
  }

  function openShareModal(exhibitId) {
    var ex = state.exhibitsById[exhibitId];
    if (!ex) return;
    state.activeShareExhibitId = exhibitId;
    var wing = state.wingsMap[ex.wing] || { roman: '', title: ex.wing };
    var ev = ex.evidence || {};
    var isVault = ex.wing === 'boveda-censurada';
    var shareText = buildShareText(ex);

    dom.shareModalBody.innerHTML =
      '<div>' +
      '<h2 id="share-modal-title" class="modal-title">Placa Compartible para @flydotio</h2>' +
      '<p class="modal-subtitle">Resumen limpio y verificable listo para compartir en #FlyHackmas sin exponer credenciales.</p>' +
      '</div>' +
      '<div class="postcard-preview">' +
      '<div class="postcard-top mono"><span>EL MUSEO DE LOS HORRORES · ' + escapeHtml(ex.catalogNumber || 'CAT') + '</span><span>Sala ' + escapeHtml(wing.roman || '') + '</span></div>' +
      '<h3 class="postcard-title">' + escapeHtml(ex.title) + '</h3>' +
      '<p class="postcard-note">' + escapeHtml(isVault ? 'Indicio sensible detectado y censurado en origen (cero secretos expuestos).' : (ex.curatorNote || ex.subtitle || '')) + '</p>' +
      '<div class="postcard-meta mono"><span>' + escapeHtml(ev.repo || '—') + ' · ' + escapeHtml(ev.shortSha || '—') + '</span><span>@flydotio #FlyHackmas</span></div>' +
      '</div>' +
      '<div>' +
      '<label class="ev-label" for="share-snippet-text" style="margin-bottom:6px">Texto listo para publicar</label>' +
      '<textarea id="share-snippet-text" class="share-textarea" readonly>' + escapeHtml(shareText) + '</textarea>' +
      '</div>' +
      '<div class="modal-footer-actions">' +
      '<button type="button" class="btn btn-primary" data-action="copy-share-text">Copiar texto para @flydotio</button>' +
      '<button type="button" class="btn btn-ghost" data-action="download-postcard-svg">Descargar placa (.svg)</button>' +
      '</div>';

    dom.shareModal.hidden = false;
    document.body.classList.add('modal-open');
    var sheet = dom.shareModal.querySelector('.modal-sheet');
    if (sheet) sheet.focus();
  }

  function closeShareModal() {
    state.activeShareExhibitId = null;
    dom.shareModal.hidden = true;
    syncModalBodyLock();
  }

  function syncModalBodyLock() {
    var anyOpen = !dom.exhibitModal.hidden || !dom.provenanceModal.hidden || !dom.shareModal.hidden;
    document.body.classList.toggle('modal-open', anyOpen);
  }

  /* ========================================================================
     Export Markdown Remediation Plan (S4, S9.4)
     ======================================================================== */

  function exportRemediationPlan() {
    var m = state.museum;
    var tally = countTotalAbsolved();
    var lines = [];

    lines.push('# Plan de Remediación — ' + m.title);
    lines.push('');
    lines.push('- **Fuente:** ' + (SOURCE_LABELS[m.source] || m.source));
    lines.push('- **Progreso de absolución:** ' + tally.absolved + '/' + tally.total + ' piezas absueltas');
    lines.push('- **Generado:** ' + new Date().toISOString());
    if (m.receiptSha256) lines.push('- **Recibo SHA-256:** `' + m.receiptSha256 + '`');
    lines.push('- **Garantía:** Documento 100% libre de secretos en claro (censura en origen).');
    lines.push('');

    m.exhibits.forEach(function (ex) {
      var wing = state.wingsMap[ex.wing] || { roman: '', title: ex.wing };
      var abs = getExhibitAbsolution(ex);
      var ev = ex.evidence || {};
      var lesson = ex.lesson || {};
      var savedChecks = state.absolvedMap[ex.id] || {};
      var checklist = getChecklist(ex);

      lines.push('---');
      lines.push('');
      lines.push('## ' + (ex.catalogNumber || ex.id) + ' · ' + ex.title + (abs.isAbsolved ? ' [ABSUELTA]' : ' [EN EXHIBICIÓN]'));
      lines.push('');
      lines.push('- **Sala:** ' + (wing.roman || '') + ' — ' + wing.title);
      lines.push('- **Severidad:** ' + (SEVERITY_LABELS[ex.severity] || ex.severity));
      lines.push('- **Repositorio:** `' + (ev.repo || '—') + '`');
      lines.push('- **Commit:** `' + (ev.sha || ev.shortSha || '—') + '` (' + formatDateDisplay(ev.date, ev.localTime) + ')');
      if (Array.isArray(ev.files) && ev.files.length) {
        lines.push('- **Archivos:** ' + ev.files.map(function (f) { return '`' + f + '`'; }).join(', '));
      }
      lines.push('');
      lines.push('### Lección: ' + (lesson.title || 'Higiene Git'));
      lines.push(lesson.summary || '');
      if (lesson.whyItMatters) {
        lines.push('');
        lines.push('> **Por qué importa:** ' + lesson.whyItMatters);
      }
      if (Array.isArray(lesson.commands) && lesson.commands.length) {
        lines.push('');
        lines.push('```bash');
        lesson.commands.forEach(function (cmd) {
          lines.push(cmd);
        });
        lines.push('```');
      }
      if (lesson.guardrail) {
        lines.push('');
        lines.push('**Guardrail preventivo:** ' + lesson.guardrail);
      }
      if (checklist.length) {
        lines.push('');
        lines.push('### Checklist de Absolución');
        checklist.forEach(function (item) {
          lines.push('- [' + (savedChecks[item.id] ? 'x' : ' ') + '] ' + item.text);
        });
      }
      lines.push('');
    });

    downloadFile('plan-de-remediacion.md', lines.join('\n'), 'text/markdown;charset=utf-8');
    showToast('Descargado plan-de-remediacion.md (' + tally.absolved + '/' + tally.total + ' absueltas).');
  }

  /* ========================================================================
     Autopilot Night Tour (S9.1)
     ======================================================================== */

  function startTour() {
    var queue = state.visibleExhibits.length ? state.visibleExhibits.slice() : state.museum.exhibits.slice();
    if (!queue.length) {
      showToast('No hay piezas disponibles para iniciar la visita guiada.');
      return;
    }
    state.tour.active = true;
    state.tour.queue = queue;
    state.tour.index = 0;

    document.body.classList.add('tour-active');
    dom.tourDock.hidden = false;
    dom.btnTourToggle.setAttribute('aria-pressed', 'true');
    dom.btnTourToggle.querySelector('span').textContent = 'En Visita';

    playTourStop(0);
  }

  function stopTour() {
    state.tour.active = false;
    state.tour.queue = [];
    state.tour.index = 0;

    if (global.MuseoAudio) global.MuseoAudio.stop();
    document.body.classList.remove('tour-active');
    dom.tourDock.hidden = true;
    dom.btnTourToggle.setAttribute('aria-pressed', 'false');
    dom.btnTourToggle.querySelector('span').textContent = 'Visita Guiada';
    renderGalleryGrid();
  }

  function playTourStop(index) {
    if (!state.tour.active || !state.tour.queue.length) return;
    if (index < 0) index = 0;
    if (index >= state.tour.queue.length) {
      showToast('Visita guiada finalizada. ¡Gracias por recorrer el museo!');
      stopTour();
      return;
    }

    state.tour.index = index;
    var ex = state.tour.queue[index];
    renderGalleryGrid();

    // Smoothly scroll spotlighted card into view
    var escapedId = (global.CSS && typeof global.CSS.escape === 'function')
      ? global.CSS.escape(ex.id)
      : String(ex.id).replace(/["\\]/g, '\\$&');
    var cardEl = dom.exhibitGrid.querySelector('[data-exhibit-id="' + escapedId + '"]');
    if (cardEl && typeof cardEl.scrollIntoView === 'function') {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    if (state.activeModalExhibitId) {
      openExhibitModal(ex.id);
    }

    dom.tourCounter.textContent = 'Pieza ' + (index + 1) + ' de ' + state.tour.queue.length;
    dom.tourTitle.textContent = (ex.catalogNumber ? ex.catalogNumber + ' · ' : '') + ex.title;
    dom.tourSubtitle.textContent = (ex.audioguide && ex.audioguide.script) || ex.curatorNote || '';

    if (global.MuseoAudio) {
      global.MuseoAudio.play(ex, {
        chime: true,
        onEnd: function () {
          if (state.tour.active && state.tour.index === index) {
            global.setTimeout(function () {
              if (state.tour.active && state.tour.index === index) {
                playTourStop(index + 1);
              }
            }, 650);
          }
        },
      });
    }
  }

  function syncAudioUI(snap) {
    // Update inline card play buttons cleanly
    var btns = dom.exhibitGrid.querySelectorAll('[data-action="play-audio"]');
    btns.forEach(function (btn) {
      var id = btn.getAttribute('data-id');
      var ex = state.exhibitsById[id];
      var estSec = (ex && ex.audioguide && ex.audioguide.estimatedSeconds) || 20;
      var isThis = snap.exhibitId === id;
      var isPlaying = isThis && snap.status === 'playing';
      var isPaused = isThis && snap.status === 'paused';
      btn.classList.toggle('is-playing', isPlaying);
      if (isPlaying) {
        btn.innerHTML = '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span><span>Pausar guía</span>';
      } else if (isPaused) {
        btn.innerHTML = '<span>▶ Reanudar (~' + escapeHtml(estSec) + ' s)</span>';
      } else {
        btn.innerHTML = '<span>▶ Audioguía (~' + escapeHtml(estSec) + ' s)</span>';
      }
    });

    // Update Modal audio deck if open for active exhibit
    if (state.activeModalExhibitId && snap.exhibitId === state.activeModalExhibitId) {
      var toggleBtn = document.getElementById('btn-modal-audio-toggle');
      var fill = document.getElementById('modal-audio-fill');
      var track = document.getElementById('modal-audio-track');
      var timer = document.getElementById('modal-audio-timer');
      var engineBadge = document.getElementById('modal-audio-engine');
      var transcript = document.getElementById('modal-audio-transcript');
      var pct = Math.round((snap.progress || 0) * 100);

      if (toggleBtn) {
        toggleBtn.textContent = snap.status === 'playing' ? 'Pausar' : snap.status === 'paused' ? 'Reanudar' : '▶ Reproducir guía';
      }
      if (fill) fill.style.width = pct + '%';
      if (track) track.setAttribute('aria-valuenow', String(pct));
      if (timer) {
        timer.textContent =
          global.MuseoAudio.formatTime(snap.elapsed) + ' / ' + global.MuseoAudio.formatTime(snap.duration);
      }
      if (engineBadge) engineBadge.textContent = engineLabel(snap.engine);
      if (transcript) {
        var spans = transcript.querySelectorAll('.transcript-sentence');
        spans.forEach(function (sp, idx) {
          sp.classList.toggle('is-current', snap.status !== 'idle' && idx === snap.activeSentenceIndex);
        });
      }
    }

    // Update Autopilot Tour Dock if active
    if (state.tour.active) {
      var pctTour = Math.round((snap.progress || 0) * 100);
      dom.tourProgressFill.style.width = pctTour + '%';
      dom.tourProgressTrack.setAttribute('aria-valuenow', String(pctTour));
      dom.tourTimer.textContent =
        global.MuseoAudio.formatTime(snap.elapsed) + ' / ' + global.MuseoAudio.formatTime(snap.duration);
      dom.tourEnginePill.textContent = engineLabel(snap.engine);
      dom.btnTourPlayPause.textContent = snap.status === 'playing' ? 'Pausar' : 'Reanudar';
      if (snap.activeSentence) {
        dom.tourSubtitle.textContent = snap.activeSentence;
      }
    }
  }

  /* ========================================================================
     Modo Suéter Feo (S9.2)
     ======================================================================== */

  function setSweaterMode(enabled) {
    state.sweaterMode = Boolean(enabled);
    document.body.classList.toggle('sweater-mode', state.sweaterMode);
    dom.btnSweaterToggle.setAttribute('aria-pressed', state.sweaterMode ? 'true' : 'false');
    writeStorage(STORAGE_SWEATER_KEY, state.sweaterMode ? '1' : '0');
    updateSubtitleForTheme();
  }

  /* ========================================================================
     Event Binding & Initialization
     ======================================================================== */

  function bindEvents() {
    // Header buttons
    dom.btnTourToggle.addEventListener('click', function () {
      if (state.tour.active) stopTour();
      else startTour();
    });

    dom.btnProvenance.addEventListener('click', openProvenanceModal);
    dom.btnExportPlan.addEventListener('click', exportRemediationPlan);
    dom.btnSweaterToggle.addEventListener('click', function () {
      setSweaterMode(!state.sweaterMode);
      showToast(state.sweaterMode ? '¡Modo Suéter Feo Hack-mas activado!' : 'Modo galería nocturna restaurado.');
    });

    // Seismograph click & keyboard interaction
    dom.seismographMount.addEventListener('click', function (e) {
      var hit = e.target.closest('[data-hour]');
      if (!hit) return;
      var h = Number(hit.getAttribute('data-hour'));
      state.filters.hour = state.filters.hour === h ? null : h;
      applyFiltersAndRender();
    });

    dom.seismographMount.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var hit = e.target.closest('[data-hour]');
      if (!hit) return;
      e.preventDefault();
      var h = Number(hit.getAttribute('data-hour'));
      state.filters.hour = state.filters.hour === h ? null : h;
      applyFiltersAndRender();
    });

    dom.btnClearHour.addEventListener('click', function () {
      state.filters.hour = null;
      applyFiltersAndRender();
    });

    // Wing tabs
    dom.wingsTabs.addEventListener('click', function (e) {
      var tab = e.target.closest('[data-wing]');
      if (!tab) return;
      state.filters.wing = tab.getAttribute('data-wing') || 'all';
      applyFiltersAndRender();
    });

    dom.wingBanner.addEventListener('click', function (e) {
      if (e.target.closest('[data-action="clear-wing"]')) {
        state.filters.wing = 'all';
        applyFiltersAndRender();
      }
    });

    // Search input
    dom.searchInput.addEventListener('input', function () {
      state.filters.q = dom.searchInput.value;
      dom.btnClearSearch.hidden = !state.filters.q;
      if (state.searchDebounceTimer) global.clearTimeout(state.searchDebounceTimer);
      state.searchDebounceTimer = global.setTimeout(applyFiltersAndRender, 130);
    });

    dom.btnClearSearch.addEventListener('click', function () {
      dom.searchInput.value = '';
      state.filters.q = '';
      dom.btnClearSearch.hidden = true;
      applyFiltersAndRender();
      dom.searchInput.focus();
    });

    // Severity & Status filter pills
    document.querySelectorAll('[data-severity]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.filters.severity = btn.getAttribute('data-severity') || 'all';
        document.querySelectorAll('[data-severity]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        applyFiltersAndRender();
      });
    });

    document.querySelectorAll('[data-status]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.filters.status = btn.getAttribute('data-status') || 'all';
        document.querySelectorAll('[data-status]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        applyFiltersAndRender();
      });
    });

    dom.activeChips.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var act = btn.getAttribute('data-action');
      if (act === 'clear-hour') state.filters.hour = null;
      if (act === 'clear-search') {
        dom.searchInput.value = '';
        state.filters.q = '';
        dom.btnClearSearch.hidden = true;
      }
      applyFiltersAndRender();
    });

    dom.btnResetFilters.addEventListener('click', function () {
      state.filters.wing = 'all';
      state.filters.severity = 'all';
      state.filters.status = 'all';
      state.filters.hour = null;
      state.filters.q = '';
      dom.searchInput.value = '';
      dom.btnClearSearch.hidden = true;
      document.querySelectorAll('[data-severity]').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-severity') === 'all');
      });
      document.querySelectorAll('[data-status]').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-status') === 'all');
      });
      applyFiltersAndRender();
    });

    // Gallery Grid card delegation
    dom.exhibitGrid.addEventListener('click', function (e) {
      var playBtn = e.target.closest('[data-action="play-audio"]');
      if (playBtn) {
        var id = playBtn.getAttribute('data-id');
        var ex = state.exhibitsById[id];
        if (ex && global.MuseoAudio) {
          global.MuseoAudio.toggle(ex);
        }
        return;
      }
      var inspectBtn = e.target.closest('[data-action="inspect"]');
      if (inspectBtn) {
        openExhibitModal(inspectBtn.getAttribute('data-id'));
      }
    });

    // Exhibit Modal delegation
    dom.btnModalClose.addEventListener('click', closeExhibitModal);
    dom.btnModalPrev.addEventListener('click', function () {
      navigateModal(-1);
    });
    dom.btnModalNext.addEventListener('click', function () {
      navigateModal(1);
    });
    dom.exhibitModal.addEventListener('click', function (e) {
      if (e.target === dom.exhibitModal) closeExhibitModal();
    });

    dom.modalExhibitBody.addEventListener('click', function (e) {
      var track = e.target.closest('#modal-audio-track');
      if (track && global.MuseoAudio) {
        var rect = track.getBoundingClientRect();
        var frac = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0;
        global.MuseoAudio.seek(frac);
        return;
      }

      var actEl = e.target.closest('[data-action]');
      if (!actEl) return;
      var action = actEl.getAttribute('data-action');
      var ex = state.exhibitsById[state.activeModalExhibitId];

      if (action === 'modal-audio-toggle' && ex && global.MuseoAudio) {
        global.MuseoAudio.toggle(ex);
      } else if (action === 'modal-audio-stop' && global.MuseoAudio) {
        global.MuseoAudio.stop();
      } else if (action === 'modal-audio-rate' && global.MuseoAudio) {
        var cur = global.MuseoAudio.getState().rate;
        var next = cur === 1.25 ? 1.0 : 1.25;
        global.MuseoAudio.setRate(next);
        actEl.textContent = next === 1.25 ? '1.25x' : '1.0x';
      } else if (action === 'copy-sha') {
        copyToClipboard(actEl.getAttribute('data-sha'), 'SHA copiado al portapapeles.');
      } else if (action === 'copy-cmd' && ex && ex.lesson && Array.isArray(ex.lesson.commands)) {
        var idx = Number(actEl.getAttribute('data-cmd-index'));
        var cmd = ex.lesson.commands[idx];
        if (cmd) copyToClipboard(cmd, 'Comando copiado.');
      } else if (action === 'open-share') {
        openShareModal(actEl.getAttribute('data-id'));
      } else if (action === 'export-plan') {
        exportRemediationPlan();
      }
    });

    dom.modalExhibitBody.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-action="toggle-check"]');
      if (!cb) return;
      toggleChecklistItem(
        cb.getAttribute('data-exhibit-id'),
        cb.getAttribute('data-check-id'),
        cb.checked
      );
    });

    // Provenance Modal
    dom.btnProvenanceClose.addEventListener('click', closeProvenanceModal);
    dom.provenanceModal.addEventListener('click', function (e) {
      if (e.target === dom.provenanceModal) closeProvenanceModal();
      var copyBtn = e.target.closest('[data-action="copy-sha"]');
      if (copyBtn) {
        copyToClipboard(copyBtn.getAttribute('data-sha'), 'Recibo SHA-256 copiado.');
      }
    });

    // Share Modal
    dom.btnShareClose.addEventListener('click', closeShareModal);
    dom.shareModal.addEventListener('click', function (e) {
      if (e.target === dom.shareModal) closeShareModal();
      var actEl = e.target.closest('[data-action]');
      if (!actEl) return;
      var action = actEl.getAttribute('data-action');
      var ex = state.exhibitsById[state.activeShareExhibitId];
      if (!ex) return;
      if (action === 'copy-share-text') {
        copyToClipboard(buildShareText(ex), 'Texto para @flydotio copiado.');
      } else if (action === 'download-postcard-svg') {
        var slug = String(ex.catalogNumber || ex.id || 'pieza').replace(/[^A-Za-z0-9_-]+/g, '-');
        downloadFile('placa-' + slug + '.svg', buildPostcardSvg(ex), 'image/svg+xml;charset=utf-8');
        showToast('Placa SVG descargada.');
      }
    });

    // Tour Dock Controls
    dom.btnTourPrev.addEventListener('click', function () {
      playTourStop(Math.max(0, state.tour.index - 1));
    });
    dom.btnTourNext.addEventListener('click', function () {
      playTourStop(state.tour.index + 1);
    });
    dom.btnTourPlayPause.addEventListener('click', function () {
      if (!global.MuseoAudio) return;
      var snap = global.MuseoAudio.getState();
      if (snap.status === 'playing') global.MuseoAudio.pause();
      else if (snap.status === 'paused') global.MuseoAudio.resume();
      else playTourStop(state.tour.index);
    });
    dom.btnTourInspect.addEventListener('click', function () {
      var cur = state.tour.queue[state.tour.index];
      if (cur) openExhibitModal(cur.id);
    });
    dom.btnTourStop.addEventListener('click', stopTour);

    dom.tourProgressTrack.addEventListener('click', function (e) {
      if (!global.MuseoAudio) return;
      var rect = dom.tourProgressTrack.getBoundingClientRect();
      var frac = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0;
      global.MuseoAudio.seek(frac);
    });

    // Keyboard Shortcuts: '/' search, 'Escape' close modal, ArrowLeft/Right modal nav
    document.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      var inField = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (e.key === '/' && !inField && dom.exhibitModal.hidden && dom.provenanceModal.hidden && dom.shareModal.hidden) {
        e.preventDefault();
        dom.searchInput.focus();
        return;
      }

      if (e.key === 'Escape') {
        if (!dom.shareModal.hidden) {
          closeShareModal();
        } else if (!dom.provenanceModal.hidden) {
          closeProvenanceModal();
        } else if (!dom.exhibitModal.hidden) {
          closeExhibitModal();
        } else if (document.activeElement === dom.searchInput) {
          dom.searchInput.blur();
        }
        return;
      }

      if (!dom.exhibitModal.hidden && dom.shareModal.hidden && !inField) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          navigateModal(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          navigateModal(1);
        }
      }
    });

    // Subscribe to Audio Engine updates
    if (global.MuseoAudio) {
      global.MuseoAudio.subscribe(syncAudioUI);
    }
  }

  function cacheDom() {
    dom.museumTitle = document.getElementById('museum-title');
    dom.museumSubtitle = document.getElementById('museum-subtitle');
    dom.sourceBadge = document.getElementById('source-badge');
    dom.absolutionCount = document.getElementById('absolution-count');
    dom.ownerMeta = document.getElementById('owner-meta');
    dom.warningsBanner = document.getElementById('warnings-banner');

    dom.statRepos = document.getElementById('stat-repos');
    dom.statCommits = document.getElementById('stat-commits');
    dom.statExhibits = document.getElementById('stat-exhibits');
    dom.statRedacted = document.getElementById('stat-redacted');
    dom.statRounds = document.getElementById('stat-rounds');
    dom.statConnectors = document.getElementById('stat-connectors');

    dom.seismographMount = document.getElementById('seismograph-mount');
    dom.seismographReadout = document.getElementById('seismograph-readout');
    dom.btnClearHour = document.getElementById('btn-clear-hour');

    dom.wingsTabs = document.getElementById('wings-tabs');
    dom.wingBanner = document.getElementById('wing-banner');
    dom.searchInput = document.getElementById('search-input');
    dom.btnClearSearch = document.getElementById('btn-clear-search');
    dom.activeChips = document.getElementById('active-chips');
    dom.searchModeBadge = document.getElementById('search-mode-badge');
    dom.resultsCount = document.getElementById('results-count');

    dom.exhibitGrid = document.getElementById('exhibit-grid');
    dom.emptyState = document.getElementById('empty-state');
    dom.btnResetFilters = document.getElementById('btn-reset-filters');
    dom.footerReceipt = document.getElementById('footer-receipt');

    dom.btnTourToggle = document.getElementById('btn-tour-toggle');
    dom.btnProvenance = document.getElementById('btn-provenance');
    dom.btnExportPlan = document.getElementById('btn-export-plan');
    dom.btnSweaterToggle = document.getElementById('btn-sweater-toggle');

    dom.exhibitModal = document.getElementById('exhibit-modal');
    dom.modalExhibitMeta = document.getElementById('modal-exhibit-meta');
    dom.modalExhibitBody = document.getElementById('modal-exhibit-body');
    dom.btnModalPrev = document.getElementById('btn-modal-prev');
    dom.btnModalNext = document.getElementById('btn-modal-next');
    dom.btnModalClose = document.getElementById('btn-modal-close');

    dom.provenanceModal = document.getElementById('provenance-modal');
    dom.provenanceModalBody = document.getElementById('provenance-modal-body');
    dom.btnProvenanceClose = document.getElementById('btn-provenance-close');

    dom.shareModal = document.getElementById('share-modal');
    dom.shareModalBody = document.getElementById('share-modal-body');
    dom.btnShareClose = document.getElementById('btn-share-close');

    dom.tourDock = document.getElementById('tour-dock');
    dom.tourCounter = document.getElementById('tour-counter');
    dom.tourTitle = document.getElementById('tour-title');
    dom.tourEnginePill = document.getElementById('tour-engine-pill');
    dom.tourSubtitle = document.getElementById('tour-subtitle');
    dom.tourProgressTrack = document.getElementById('tour-progress-track');
    dom.tourProgressFill = document.getElementById('tour-progress-fill');
    dom.tourTimer = document.getElementById('tour-timer');
    dom.btnTourPrev = document.getElementById('btn-tour-prev');
    dom.btnTourPlayPause = document.getElementById('btn-tour-playpause');
    dom.btnTourNext = document.getElementById('btn-tour-next');
    dom.btnTourInspect = document.getElementById('btn-tour-inspect');
    dom.btnTourStop = document.getElementById('btn-tour-stop');

    dom.toastRegion = document.getElementById('toast-region');
  }

  function init() {
    cacheDom();
    state.absolvedMap = loadAbsolvedMap();
    setSweaterMode(readStorage(STORAGE_SWEATER_KEY, '0') === '1');
    bindEvents();

    loadMuseumData().then(function (result) {
      state.httpApiLive = Boolean(result.httpLive);
      if (!result.payload) {
        dom.exhibitGrid.innerHTML =
          '<div class="empty-state" style="grid-column:1/-1">' +
          '<p class="empty-title">No se encontró el catálogo del museo.</p>' +
          '<p class="empty-sub">Ejecuta <code class="mono">node curator.mjs demo</code> o inicia <code class="mono">node curator.mjs serve</code> para generar <code class="mono">museum-data.js</code>.</p>' +
          '</div>';
        dom.sourceBadge.textContent = 'Sin datos';
        return;
      }

      state.museum = normalizeMuseumPayload(result.payload);
      state.wingsMap = {};
      state.museum.wings.forEach(function (w) {
        state.wingsMap[w.id] = w;
      });
      state.exhibitsById = {};
      state.museum.exhibits.forEach(function (ex) {
        state.exhibitsById[ex.id] = ex;
      });
      if (global.MuseoSearch) {
        state.searchIndex = global.MuseoSearch.buildIndex(state.museum.exhibits, state.museum.wings);
      }

      renderHeaderAndHero();
      applyFiltersAndRender();
    });
  }

  global.MuseoApp = {
    init: init,
    escapeHtml: escapeHtml,
    safeGitHubUrl: safeGitHubUrl,
    getState: function () {
      return state;
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
