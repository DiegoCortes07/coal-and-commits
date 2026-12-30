/**
 * Client-side hybrid BM25 + Spanish synonym search engine for «El Museo de los Horrores».
 * Mirrors lib/search.mjs for zero-dependency offline (file://) and HTTP fallback use.
 * Attaches window.MuseoSearch via classic IIFE (no ES modules required).
 */
(function (global) {
  'use strict';

  var BM25_K1 = 1.2;
  var BM25_B = 0.75;

  var SEVERITY_RANK = {
    critica: 4,
    alta: 3,
    media: 2,
    baja: 1,
  };

  var FIELD_WEIGHTS = {
    shortSha: 4.6,
    title: 4.0,
    wingTitle: 3.4,
    tags: 3.0,
    files: 2.8,
    repo: 2.6,
    subject: 2.5,
    curatorNote: 1.8,
    lesson: 1.6,
  };

  var FIELD_NAMES = Object.keys(FIELD_WEIGHTS);

  var WING_META = {
    'gran-commit-unico': {
      title: 'The Grand Monolith',
      subtitle: 'Massive multi-file dumps baptized with a three-letter message',
    },
    'fix-eterno': {
      title: 'The Eternal Fix',
      subtitle: 'Back-to-back streaks of fix, fix2, again, and pls work',
    },
    'archivo-inmortal': {
      title: 'The File That Never Sleeps',
      subtitle: 'Ghost copies: final_final_v2, _old, _backup, and _copy',
    },
    'madrugada-panico': {
      title: '3 AM Panic',
      subtitle: 'Commits authored between 01:00 and 05:30 local time',
    },
    'borrar-y-pegar': {
      title: 'Delete, Regret, Paste',
      subtitle: 'Reverts of reverts and deleted files resurrected minutes later',
    },
    'boveda-censurada': {
      title: 'The Redacted Vault',
      subtitle: 'Sensitive data caught, blacked out, and flagged without exposing its value',
    },
  };

  var SYNONYM_GROUPS = [
    {
      wing: 'boveda-censurada',
      triggers: [
        'secret', 'secrets', 'key', 'keys', 'token', 'tokens', 'vault', 'redacted',
        'credential', 'credentials', 'leak', 'leaked', 'env', 'dotenv', 'apikey', 'password',
        'secreto', 'secretos', 'clave', 'claves', 'contrasena', 'credencial', 'boveda', 'censurada', 'censurado', 'fuga',
      ],
      expansions: ['vault', 'redacted', 'secret', 'credential', 'boveda'],
    },
    {
      wing: 'madrugada-panico',
      triggers: [
        'night', 'midnight', 'late', '3am', '2am', '4am', '1am', '5am', 'panic', 'insomnia', 'hotfix',
        'noche', 'nocturno', 'madrugada', 'panico', 'desvelo',
      ],
      expansions: ['panic', '3am', 'midnight', 'madrugada', 'night'],
    },
    {
      wing: 'gran-commit-unico',
      triggers: [
        'monolith', 'giant', 'huge', 'massive', 'big', 'dump', 'mega', 'update', 'wip',
        'grande', 'gigante', 'monolito', 'masivo', 'enorme', 'unico',
      ],
      expansions: ['monolith', 'grand', 'massive', 'update', 'monolito'],
    },
    {
      wing: 'fix-eterno',
      triggers: [
        'fix', 'fixes', 'eternal', 'loop', 'retry', 'retries', 'streak', 'typo', 'again', 'patch',
        'repetido', 'bucle', 'arreglo', 'reintento', 'eterno', 'racha',
      ],
      expansions: ['fix', 'eternal', 'streak', 'retry', 'loop'],
    },
    {
      wing: 'archivo-inmortal',
      triggers: [
        'ghost', 'copy', 'copies', 'backup', 'old', 'final', 'v2', 'v3', 'duplicate', 'sleeps', 'file',
        'copia', 'respaldo', 'fantasma', 'duplicado', 'inmortal',
      ],
      expansions: ['ghost', 'final', 'backup', 'old', 'copy'],
    },
    {
      wing: 'borrar-y-pegar',
      triggers: [
        'revert', 'reverted', 'delete', 'deleted', 'paste', 'regret', 'pendulum', 'resurrected', 'readd', 'undo',
        'revertir', 'borrado', 'borrar', 'pegar', 'pendulo', 'deshacer',
      ],
      expansions: ['revert', 'delete', 'paste', 'regret', 'pendulum'],
    },
  ];

  var TRIGGER_TO_GROUPS = new Map();
  SYNONYM_GROUPS.forEach(function (group) {
    group.triggers.forEach(function (trigger) {
      if (!TRIGGER_TO_GROUPS.has(trigger)) TRIGGER_TO_GROUPS.set(trigger, []);
      TRIGGER_TO_GROUPS.get(trigger).push(group);
    });
  });

  function normalizeQueryText(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function tokenize(text) {
    var norm = normalizeQueryText(text);
    return norm ? norm.split(/\s+/).filter(Boolean) : [];
  }

  function parseLocalClock(isoWithOffset) {
    if (typeof isoWithOffset !== 'string') return null;
    var match = isoWithOffset.match(
      /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/
    );
    if (!match) return null;
    var hour = Number(match[2]);
    var minute = Number(match[3]);
    var second = Number(match[4] || '0');
    if (hour > 23 || minute > 59 || second > 59) return null;
    return {
      date: match[1],
      hour: hour,
      minute: minute,
      second: second,
      offset: match[5] || 'Z',
      hhmm: String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0'),
    };
  }

  function extractFilesText(exhibit) {
    var rawFiles = exhibit && exhibit.evidence && exhibit.evidence.files;
    if (!Array.isArray(rawFiles)) return '';
    return rawFiles
      .map(function (f) {
        return typeof f === 'string' ? f : (f && f.path) || '';
      })
      .filter(Boolean)
      .join(' ');
  }

  function extractLessonText(exhibit) {
    var lesson = exhibit && exhibit.lesson;
    if (!lesson || typeof lesson !== 'object') return '';
    var parts = [
      lesson.title,
      lesson.summary,
      lesson.whyItMatters,
      lesson.principle,
      lesson.takeaway,
      lesson.guardrail,
    ];
    if (Array.isArray(lesson.actions)) {
      lesson.actions.forEach(function (action) {
        if (typeof action === 'string') parts.push(action);
        else if (action && typeof action === 'object') {
          parts.push(action.title, action.description, action.label);
        }
      });
    }
    if (Array.isArray(lesson.checklist)) {
      lesson.checklist.forEach(function (item) {
        if (typeof item === 'string') parts.push(item);
        else if (item && typeof item === 'object') parts.push(item.label, item.text);
      });
    }
    return parts
      .filter(function (p) {
        return typeof p === 'string' && p.trim();
      })
      .join(' ');
  }

  function extractFields(exhibit, wingsMap) {
    var wingId = typeof exhibit.wing === 'string' ? exhibit.wing : '';
    var wingMeta = (wingsMap && wingsMap[wingId]) || WING_META[wingId] || {};
    var shortSha = String((exhibit.evidence && exhibit.evidence.shortSha) || '');
    var fullSha = String((exhibit.evidence && exhibit.evidence.sha) || '');
    var tags = Array.isArray(exhibit.tags)
      ? exhibit.tags
          .filter(function (t) {
            return typeof t === 'string';
          })
          .join(' ')
      : '';

    return {
      title: String(exhibit.title || '') + ' ' + String(exhibit.catalogNumber || ''),
      wingTitle: [wingMeta.title || '', wingMeta.subtitle || '', wingId].filter(Boolean).join(' '),
      repo: String((exhibit.evidence && exhibit.evidence.repo) || ''),
      files: extractFilesText(exhibit),
      subject: String((exhibit.evidence && exhibit.evidence.subject) || ''),
      curatorNote: String(exhibit.curatorNote || ''),
      lesson: extractLessonText(exhibit),
      tags: tags,
      shortSha: [shortSha, fullSha].filter(Boolean).join(' '),
    };
  }

  function buildIndex(exhibits, wings) {
    var list = Array.isArray(exhibits) ? exhibits : [];
    var wingsMap = {};
    if (Array.isArray(wings)) {
      wings.forEach(function (w) {
        if (w && w.id) wingsMap[w.id] = w;
      });
    }

    var df = new Map();
    var fieldLengths = {};
    FIELD_NAMES.forEach(function (name) {
      fieldLengths[name] = 0;
    });

    var docs = [];
    for (var i = 0; i < list.length; i++) {
      var exhibit = list[i];
      if (!exhibit || typeof exhibit.id !== 'string') continue;

      var rawFields = extractFields(exhibit, wingsMap);
      var fieldTermFreqs = {};
      var fieldLens = {};
      var fieldNormalized = {};
      var seenInDoc = new Set();

      for (var f = 0; f < FIELD_NAMES.length; f++) {
        var fieldName = FIELD_NAMES[f];
        var normalized = normalizeQueryText(rawFields[fieldName]);
        fieldNormalized[fieldName] = normalized;
        var tokens = normalized ? normalized.split(/\s+/).filter(Boolean) : [];
        fieldLens[fieldName] = tokens.length;
        fieldLengths[fieldName] += tokens.length;

        var tf = new Map();
        for (var t = 0; t < tokens.length; t++) {
          var tok = tokens[t];
          tf.set(tok, (tf.get(tok) || 0) + 1);
          seenInDoc.add(tok);
        }
        fieldTermFreqs[fieldName] = tf;
      }

      seenInDoc.forEach(function (tok) {
        df.set(tok, (df.get(tok) || 0) + 1);
      });

      var clock = parseLocalClock(exhibit.evidence && exhibit.evidence.date);
      docs.push({
        id: exhibit.id,
        exhibit: exhibit,
        wing: exhibit.wing || '',
        severity: exhibit.severity || '',
        repoLower: String((exhibit.evidence && exhibit.evidence.repo) || '').toLowerCase(),
        shortShaLower: String((exhibit.evidence && exhibit.evidence.shortSha) || '').toLowerCase(),
        fullShaLower: String((exhibit.evidence && exhibit.evidence.sha) || '').toLowerCase(),
        hour: clock ? clock.hour : null,
        fieldTermFreqs: fieldTermFreqs,
        fieldLens: fieldLens,
        fieldNormalized: fieldNormalized,
      });
    }

    var totalDocs = docs.length;
    var avgFieldLen = {};
    FIELD_NAMES.forEach(function (name) {
      avgFieldLen[name] = totalDocs > 0 ? Math.max(1, fieldLengths[name] / totalDocs) : 1;
    });

    return {
      isSearchIndex: true,
      exhibits: list,
      docs: docs,
      df: df,
      avgFieldLen: avgFieldLen,
      totalDocs: totalDocs,
    };
  }

  function ensureIndex(exhibitsOrIndex) {
    if (
      exhibitsOrIndex &&
      exhibitsOrIndex.isSearchIndex === true &&
      Array.isArray(exhibitsOrIndex.docs)
    ) {
      return exhibitsOrIndex;
    }
    return buildIndex(Array.isArray(exhibitsOrIndex) ? exhibitsOrIndex : []);
  }

  function matchesFilters(doc, filters) {
    if (filters.wing && filters.wing !== 'all' && doc.wing !== filters.wing) return false;
    if (filters.severity && filters.severity !== 'all' && doc.severity !== filters.severity) {
      return false;
    }
    if (filters.repo && filters.repo !== 'all') {
      var needle = String(filters.repo).trim().toLowerCase();
      if (needle && doc.repoLower.indexOf(needle) === -1) return false;
    }
    if (
      filters.hour !== undefined &&
      filters.hour !== null &&
      filters.hour !== '' &&
      filters.hour !== 'all'
    ) {
      var targetHour = Number(filters.hour);
      if (!Number.isInteger(targetHour) || targetHour < 0 || targetHour > 23) return false;
      if (doc.hour !== targetHour) return false;
    }
    return true;
  }

  function expandQuery(rawQuery) {
    var normalized = normalizeQueryText(rawQuery);
    var originalTerms = tokenize(normalized);
    var weightedTerms = new Map();
    var boostedWings = new Map();

    originalTerms.forEach(function (term) {
      weightedTerms.set(term, Math.max(weightedTerms.get(term) || 0, 1.0));
      var groups = TRIGGER_TO_GROUPS.get(term);
      if (groups) {
        groups.forEach(function (group) {
          boostedWings.set(group.wing, (boostedWings.get(group.wing) || 0) + 1);
          group.expansions.forEach(function (exp) {
            if (!weightedTerms.has(exp)) {
              weightedTerms.set(exp, 0.55);
            }
          });
        });
      }
    });

    return {
      normalized: normalized,
      originalTerms: originalTerms,
      weightedTerms: weightedTerms,
      boostedWings: boostedWings,
    };
  }

  function scoreDoc(doc, queryInfo, index) {
    var N = Math.max(1, index.totalDocs);
    var score = 0;
    var matchedTerms = new Set();

    queryInfo.weightedTerms.forEach(function (queryWeight, term) {
      var docFreq = index.df.get(term) || 0;
      var idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));

      for (var f = 0; f < FIELD_NAMES.length; f++) {
        var fieldName = FIELD_NAMES[f];
        var tf = doc.fieldTermFreqs[fieldName].get(term) || 0;
        if (tf === 0) continue;
        var dl = doc.fieldLens[fieldName] || 1;
        var avgdl = index.avgFieldLen[fieldName] || 1;
        var bm25 =
          (tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * (dl / avgdl)));
        score += bm25 * idf * FIELD_WEIGHTS[fieldName] * queryWeight;
        matchedTerms.add(term);
      }

      if (queryWeight >= 1.0 && term.length >= 3) {
        if (
          doc.shortShaLower.indexOf(term) === 0 ||
          doc.fullShaLower.indexOf(term) === 0
        ) {
          score += 6.0;
          matchedTerms.add(term);
        } else if (
          !matchedTerms.has(term) &&
          (doc.fieldNormalized.files.indexOf(term) !== -1 ||
            doc.fieldNormalized.title.indexOf(term) !== -1 ||
            doc.fieldNormalized.repo.indexOf(term) !== -1)
        ) {
          score += 1.25;
          matchedTerms.add(term);
        }
      }
    });

    if (queryInfo.originalTerms.length >= 2 && queryInfo.normalized) {
      if (doc.fieldNormalized.title.indexOf(queryInfo.normalized) !== -1) score += 3.5;
      if (doc.fieldNormalized.subject.indexOf(queryInfo.normalized) !== -1) score += 2.5;
      if (doc.fieldNormalized.files.indexOf(queryInfo.normalized) !== -1) score += 2.5;
    }

    if (queryInfo.boostedWings.has(doc.wing)) {
      score += 4.2 * queryInfo.boostedWings.get(doc.wing);
      matchedTerms.add(doc.wing);
    }

    return { score: score, matchedTerms: Array.from(matchedTerms) };
  }

  function search(exhibitsOrIndex, options) {
    var opts = options || {};
    var index = ensureIndex(exhibitsOrIndex);
    var maxResults = Math.max(1, Math.min(500, Math.floor(Number(opts.limit) || 100)));
    var filters = {
      wing: opts.wing || 'all',
      severity: opts.severity || 'all',
      repo: opts.repo || 'all',
      hour: opts.hour,
    };

    var queryInfo = expandQuery(opts.q || '');
    var candidates = index.docs.filter(function (doc) {
      return matchesFilters(doc, filters);
    });

    if (queryInfo.originalTerms.length === 0) {
      var ordered = candidates.slice().sort(function (a, b) {
        var catA = String((a.exhibit && a.exhibit.catalogNumber) || a.id);
        var catB = String((b.exhibit && b.exhibit.catalogNumber) || b.id);
        return catA.localeCompare(catB);
      });
      return {
        mode: 'local-hybrid',
        query: String(opts.q || ''),
        total: ordered.length,
        results: ordered.slice(0, maxResults).map(function (doc) {
          return {
            id: doc.id,
            score: 1,
            matchedTerms: [],
            exhibit: doc.exhibit,
          };
        }),
      };
    }

    var scored = [];
    for (var i = 0; i < candidates.length; i++) {
      var doc = candidates[i];
      var res = scoreDoc(doc, queryInfo, index);
      if (res.score > 0) {
        scored.push({
          id: doc.id,
          score: Number(res.score.toFixed(6)),
          matchedTerms: res.matchedTerms,
          severityRank: SEVERITY_RANK[doc.severity] || 0,
          exhibit: doc.exhibit,
        });
      }
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (b.severityRank !== a.severityRank) return b.severityRank - a.severityRank;
      return a.id.localeCompare(b.id);
    });

    return {
      mode: 'local-hybrid',
      query: String(opts.q || ''),
      total: scored.length,
      results: scored.slice(0, maxResults).map(function (entry) {
        return {
          id: entry.id,
          score: entry.score,
          matchedTerms: entry.matchedTerms,
          exhibit: entry.exhibit,
        };
      }),
    };
  }

  global.MuseoSearch = {
    normalizeQueryText: normalizeQueryText,
    parseLocalClock: parseLocalClock,
    buildIndex: buildIndex,
    search: search,
  };
})(window);
