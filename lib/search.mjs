import { SEVERITY_RANK, WING_MAP, parseLocalClock } from './schema.mjs';
import { searchPinecone } from './connectors/pinecone.mjs';

const BM25_K1 = 1.2;
const BM25_B = 0.75;
const RRF_K = 60;

const FIELD_WEIGHTS = Object.freeze({
  shortSha: 4.6,
  title: 4.0,
  wingTitle: 3.4,
  tags: 3.0,
  files: 2.8,
  repo: 2.6,
  subject: 2.5,
  curatorNote: 1.8,
  lesson: 1.6,
});

const FIELD_NAMES = Object.freeze(Object.keys(FIELD_WEIGHTS));

const SYNONYM_GROUPS = Object.freeze([
  {
    wing: 'boveda-censurada',
    triggers: [
      // Spanish
      'secreto',
      'secretos',
      'clave',
      'claves',
      'token',
      'tokens',
      'env',
      'dotenv',
      'apikey',
      'password',
      'contrasena',
      'credencial',
      'credenciales',
      'boveda',
      'censurada',
      'censurado',
      'fuga',
      'leak',
      // English
      'secret',
      'secrets',
      'key',
      'keys',
      'vault',
      'redacted',
      'credential',
      'credentials',
      'exposed',
      'pem',
      'stripe',
      'aws',
    ],
    expansions: ['vault', 'redacted', 'secret', 'credential', 'boveda', 'censurada', 'credencial', 'secreto'],
  },
  {
    wing: 'madrugada-panico',
    triggers: [
      // Spanish
      'noche',
      'nocturno',
      'nocturna',
      '3am',
      '2am',
      '4am',
      '1am',
      '5am',
      'insomnio',
      'madrugada',
      'panico',
      'desvelo',
      'trasnoche',
      // English
      'midnight',
      'night',
      'panic',
      'insomnia',
      'overnight',
      'nocturnal',
      'late',
    ],
    expansions: ['panic', 'night', 'midnight', '3am', 'madrugada', 'panico', 'nocturno'],
  },
  {
    wing: 'gran-commit-unico',
    triggers: [
      // Spanish
      'grande',
      'gigante',
      'monolito',
      'masivo',
      'enorme',
      'mega',
      'unico',
      'titanic',
      'update',
      // English
      'monolith',
      'huge',
      'massive',
      'giant',
      'grand',
      'big',
      'enormous',
      'dump',
      'vague',
    ],
    expansions: ['grand', 'monolith', 'massive', 'commit', 'gran', 'unico', 'monolito'],
  },
  {
    wing: 'fix-eterno',
    triggers: [
      // Spanish
      'repetido',
      'bucle',
      'fix',
      'arreglo',
      'arreglos',
      'reintento',
      'reintentos',
      'eterno',
      'racha',
      'loop',
      'parche',
      // English
      'eternal',
      'retry',
      'retries',
      'streak',
      'fixes',
      'again',
      'typo',
      'pls',
      'consecutive',
    ],
    expansions: ['eternal', 'fix', 'streak', 'retry', 'eterno', 'racha', 'bucle'],
  },
  {
    wing: 'archivo-inmortal',
    triggers: [
      // Spanish
      'copia',
      'copias',
      'backup',
      'respaldo',
      'final',
      'old',
      'v2',
      'v3',
      'fantasma',
      'duplicado',
      'inmortal',
      // English
      'ghost',
      'copy',
      'copies',
      'sleeps',
      'duplicate',
      'duplicates',
      'bak',
      'stale',
      'sibling',
    ],
    expansions: ['ghost', 'copy', 'backup', 'old', 'final', 'archivo', 'inmortal'],
  },
  {
    wing: 'borrar-y-pegar',
    triggers: [
      // Spanish
      'revert',
      'revertir',
      'borrado',
      'borrar',
      'pegar',
      'pendulo',
      'resucita',
      'eliminado',
      'readd',
      'deshacer',
      // English
      'delete',
      'deleted',
      'regret',
      'paste',
      'resurrected',
      'resurrect',
      'pendulum',
      'undo',
      'reapply',
      'restore',
      'restored',
    ],
    expansions: ['delete', 'regret', 'paste', 'revert', 'resurrected', 'pendulum', 'borrar', 'pegar', 'pendulo'],
  },
]);

const TRIGGER_TO_GROUPS = (() => {
  const map = new Map();
  for (const group of SYNONYM_GROUPS) {
    for (const trigger of group.triggers) {
      if (!map.has(trigger)) map.set(trigger, []);
      map.get(trigger).push(group);
    }
  }
  return map;
})();

/**
 * Accent-insensitive query and field normalization (English + Spanish).
 */
export function normalizeQueryText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenize(text) {
  const norm = normalizeQueryText(text);
  return norm ? norm.split(/\s+/).filter(Boolean) : [];
}

function extractFilesText(exhibit) {
  const rawFiles = exhibit?.evidence?.files;
  if (!Array.isArray(rawFiles)) return '';
  return rawFiles
    .map((f) => (typeof f === 'string' ? f : f?.path || ''))
    .filter(Boolean)
    .join(' ');
}

function extractLessonText(exhibit) {
  const lesson = exhibit?.lesson;
  if (!lesson || typeof lesson !== 'object') return '';
  const parts = [
    lesson.title,
    lesson.summary,
    lesson.principle,
    lesson.takeaway,
    lesson.guardrail,
  ];
  if (Array.isArray(lesson.actions)) {
    for (const action of lesson.actions) {
      if (typeof action === 'string') parts.push(action);
      else if (action && typeof action === 'object') {
        parts.push(action.title, action.description, action.label);
      }
    }
  }
  if (Array.isArray(lesson.checklist)) {
    for (const item of lesson.checklist) {
      if (typeof item === 'string') parts.push(item);
      else if (item && typeof item === 'object') parts.push(item.label, item.text);
    }
  }
  return parts.filter((p) => typeof p === 'string' && p.trim()).join(' ');
}

function extractFields(exhibit) {
  const wingId = typeof exhibit?.wing === 'string' ? exhibit.wing : '';
  const wingMeta = WING_MAP[wingId];
  const shortSha = String(exhibit?.evidence?.shortSha || '');
  const fullSha = String(exhibit?.evidence?.sha || '');
  const tags = Array.isArray(exhibit?.tags) ? exhibit.tags.filter((t) => typeof t === 'string').join(' ') : '';

  return {
    title: String(exhibit?.title || ''),
    wingTitle: [wingMeta?.title || '', wingMeta?.subtitle || '', wingId].filter(Boolean).join(' '),
    repo: String(exhibit?.evidence?.repo || ''),
    files: extractFilesText(exhibit),
    subject: String(exhibit?.evidence?.subject || ''),
    curatorNote: String(exhibit?.curatorNote || ''),
    lesson: extractLessonText(exhibit),
    tags,
    shortSha: [shortSha, fullSha].filter(Boolean).join(' '),
  };
}

/**
 * Precompute a weighted BM25-inspired local search index over museum exhibits.
 * Never indexes raw patches or secrets.
 */
export function buildSearchIndex(exhibits = []) {
  const list = Array.isArray(exhibits) ? exhibits : [];
  const df = new Map();
  const fieldLengths = Object.fromEntries(FIELD_NAMES.map((name) => [name, 0]));
  const docs = [];

  for (const exhibit of list) {
    if (!exhibit || typeof exhibit.id !== 'string') continue;
    const rawFields = extractFields(exhibit);
    const fieldTermFreqs = {};
    const fieldLens = {};
    const fieldNormalized = {};
    const seenInDoc = new Set();

    for (const fieldName of FIELD_NAMES) {
      const normalized = normalizeQueryText(rawFields[fieldName]);
      fieldNormalized[fieldName] = normalized;
      const tokens = normalized ? normalized.split(/\s+/).filter(Boolean) : [];
      fieldLens[fieldName] = tokens.length;
      fieldLengths[fieldName] += tokens.length;

      const tf = new Map();
      for (const tok of tokens) {
        tf.set(tok, (tf.get(tok) || 0) + 1);
        seenInDoc.add(tok);
      }
      fieldTermFreqs[fieldName] = tf;
    }

    for (const tok of seenInDoc) {
      df.set(tok, (df.get(tok) || 0) + 1);
    }

    const clock = parseLocalClock(exhibit?.evidence?.date);
    docs.push({
      id: exhibit.id,
      exhibit,
      wing: exhibit.wing || '',
      severity: exhibit.severity || '',
      repoLower: String(exhibit?.evidence?.repo || '').toLowerCase(),
      shortShaLower: String(exhibit?.evidence?.shortSha || '').toLowerCase(),
      fullShaLower: String(exhibit?.evidence?.sha || '').toLowerCase(),
      hour: clock ? clock.hour : null,
      fieldTermFreqs,
      fieldLens,
      fieldNormalized,
    });
  }

  const totalDocs = docs.length;
  const avgFieldLen = Object.fromEntries(
    FIELD_NAMES.map((name) => [name, totalDocs > 0 ? Math.max(1, fieldLengths[name] / totalDocs) : 1]),
  );

  return {
    isSearchIndex: true,
    exhibits: list,
    docs,
    docById: new Map(docs.map((d) => [d.id, d])),
    df,
    avgFieldLen,
    totalDocs,
  };
}

function ensureIndex(exhibitsOrIndex) {
  if (exhibitsOrIndex && exhibitsOrIndex.isSearchIndex === true && Array.isArray(exhibitsOrIndex.docs)) {
    return exhibitsOrIndex;
  }
  return buildSearchIndex(Array.isArray(exhibitsOrIndex) ? exhibitsOrIndex : []);
}

function matchesFilters(doc, { wing, severity, repo, hour }) {
  if (wing && wing !== 'all' && doc.wing !== wing) return false;
  if (severity && severity !== 'all' && doc.severity !== severity) return false;
  if (repo && repo !== 'all') {
    const needle = String(repo).trim().toLowerCase();
    if (needle && !doc.repoLower.includes(needle)) return false;
  }
  if (hour !== undefined && hour !== null && hour !== '' && hour !== 'all') {
    const targetHour = Number(hour);
    if (!Number.isInteger(targetHour) || targetHour < 0 || targetHour > 23) return false;
    if (doc.hour !== targetHour) return false;
  }
  return true;
}

function expandQuery(rawQuery) {
  const normalized = normalizeQueryText(rawQuery);
  const originalTerms = tokenize(normalized);
  const weightedTerms = new Map();
  const boostedWings = new Map();

  for (const term of originalTerms) {
    weightedTerms.set(term, Math.max(weightedTerms.get(term) || 0, 1.0));
    const groups = TRIGGER_TO_GROUPS.get(term);
    if (groups) {
      for (const group of groups) {
        boostedWings.set(group.wing, (boostedWings.get(group.wing) || 0) + 1);
        for (const expansion of group.expansions) {
          if (!weightedTerms.has(expansion)) {
            weightedTerms.set(expansion, 0.55);
          }
        }
      }
    }
  }

  return { normalized, originalTerms, weightedTerms, boostedWings };
}

function scoreDoc(doc, queryInfo, index) {
  const { normalized, originalTerms, weightedTerms, boostedWings } = queryInfo;
  const N = Math.max(1, index.totalDocs);
  let score = 0;
  const matchedTerms = new Set();

  for (const [term, queryWeight] of weightedTerms.entries()) {
    const docFreq = index.df.get(term) || 0;
    const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));

    for (const fieldName of FIELD_NAMES) {
      const tf = doc.fieldTermFreqs[fieldName].get(term) || 0;
      if (tf === 0) continue;
      const dl = doc.fieldLens[fieldName] || 1;
      const avgdl = index.avgFieldLen[fieldName] || 1;
      const bm25 = (tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * (dl / avgdl)));
      score += bm25 * idf * FIELD_WEIGHTS[fieldName] * queryWeight;
      matchedTerms.add(term);
    }

    // Prefix matching for SHAs and filenames/tokens (only for original user terms >= 3 chars)
    if (queryWeight >= 1.0 && term.length >= 3) {
      if (doc.shortShaLower.startsWith(term) || doc.fullShaLower.startsWith(term)) {
        score += 6.0;
        matchedTerms.add(term);
      } else if (
        !matchedTerms.has(term) &&
        (doc.fieldNormalized.files.includes(term) ||
          doc.fieldNormalized.title.includes(term) ||
          doc.fieldNormalized.repo.includes(term))
      ) {
        score += 1.25;
        matchedTerms.add(term);
      }
    }
  }

  // Exact normalized phrase bonus in high-signal fields
  if (originalTerms.length >= 2 && normalized) {
    if (doc.fieldNormalized.title.includes(normalized)) score += 3.5;
    if (doc.fieldNormalized.subject.includes(normalized)) score += 2.5;
    if (doc.fieldNormalized.files.includes(normalized)) score += 2.5;
  }

  // Bilingual engineering synonym wing affinity boost
  if (boostedWings.has(doc.wing)) {
    const hits = boostedWings.get(doc.wing);
    score += 4.2 * hits;
    matchedTerms.add(doc.wing);
  }

  return { score, matchedTerms: Array.from(matchedTerms) };
}

/**
 * Search museum exhibits locally with accent-insensitive normalization,
 * bilingual engineering synonym expansion, weighted BM25 scoring, and structured filters.
 */
export function searchLocalExhibits(
  exhibitsOrIndex,
  { q = '', wing, severity, repo, hour, limit = 50 } = {},
) {
  const index = ensureIndex(exhibitsOrIndex);
  const maxResults = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  const filters = { wing, severity, repo, hour };
  const queryInfo = expandQuery(q);

  const candidates = index.docs.filter((doc) => matchesFilters(doc, filters));

  if (queryInfo.originalTerms.length === 0) {
    const ordered = [...candidates].sort((a, b) => {
      const sevDiff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
      if (sevDiff !== 0) return sevDiff;
      return a.id.localeCompare(b.id);
    });

    const sliced = ordered.slice(0, maxResults);
    return {
      mode: 'local',
      query: String(q || ''),
      total: ordered.length,
      results: sliced.map((doc) => ({
        id: doc.id,
        score: 1,
        matchedTerms: [],
        exhibit: doc.exhibit,
      })),
    };
  }

  const scored = [];
  for (const doc of candidates) {
    const { score, matchedTerms } = scoreDoc(doc, queryInfo, index);
    if (score > 0) {
      scored.push({
        id: doc.id,
        score: Number(score.toFixed(6)),
        matchedTerms,
        severityRank: SEVERITY_RANK[doc.severity] || 0,
        exhibit: doc.exhibit,
      });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.severityRank !== a.severityRank) return b.severityRank - a.severityRank;
    return a.id.localeCompare(b.id);
  });

  return {
    mode: 'local',
    query: String(q || ''),
    total: scored.length,
    results: scored.slice(0, maxResults).map(({ id, score, matchedTerms, exhibit }) => ({
      id,
      score,
      matchedTerms,
      exhibit,
    })),
  };
}

/**
 * Hybrid piece search combining local weighted BM25 + bilingual synonym expansion
 * with Sprites 2 Pinecone vector retrieval via Reciprocal Rank Fusion (RRF).
 */
export async function hybridSearchExhibits(
  exhibitsOrIndex,
  params = {},
  pineconeTransport = {},
) {
  const index = ensureIndex(exhibitsOrIndex);
  const { q = '', wing, severity, repo, hour, limit = 50 } = params || {};
  const maxResults = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  const poolLimit = Math.max(maxResults, 50);

  const localResult = searchLocalExhibits(index, {
    q,
    wing,
    severity,
    repo,
    hour,
    limit: poolLimit,
  });

  const normalizedQuery = normalizeQueryText(q);
  if (!normalizedQuery || pineconeTransport?.disabled === true) {
    return {
      mode: 'local-fallback',
      query: String(q || ''),
      total: localResult.total,
      connector: null,
      results: localResult.results.slice(0, maxResults),
    };
  }

  const pineconeResult = await searchPinecone(q, {
    topK: Math.max(maxResults, 20),
    wing,
    namespace: pineconeTransport?.namespace,
    dim: pineconeTransport?.dim,
    discover: pineconeTransport?.discover,
    request: pineconeTransport?.request,
  });

  if (pineconeResult.mode !== 'pinecone' || pineconeResult.matches.length === 0) {
    return {
      mode: 'local-fallback',
      query: String(q || ''),
      total: localResult.total,
      connector: pineconeResult.connector,
      results: localResult.results.slice(0, maxResults),
    };
  }

  const filters = { wing, severity, repo, hour };
  const fused = new Map();

  localResult.results.forEach((item, idx) => {
    const rank = idx + 1;
    fused.set(item.id, {
      id: item.id,
      exhibit: item.exhibit,
      localScore: item.score,
      pineconeScore: 0,
      rrfScore: 1 / (RRF_K + rank),
      matchedTerms: item.matchedTerms,
    });
  });

  let pineconeRank = 0;
  for (const match of pineconeResult.matches) {
    const doc = index.docById.get(match.id);
    if (!doc || !matchesFilters(doc, filters)) continue;
    pineconeRank += 1;
    const contribution = 1 / (RRF_K + pineconeRank);
    const existing = fused.get(match.id);
    if (existing) {
      existing.pineconeScore = match.score;
      existing.rrfScore += contribution;
    } else {
      fused.set(match.id, {
        id: doc.id,
        exhibit: doc.exhibit,
        localScore: 0,
        pineconeScore: match.score,
        rrfScore: contribution,
        matchedTerms: ['pinecone'],
      });
    }
  }

  const ranked = Array.from(fused.values()).sort((a, b) => {
    if (b.rrfScore !== a.rrfScore) return b.rrfScore - a.rrfScore;
    if (b.localScore !== a.localScore) return b.localScore - a.localScore;
    const sevDiff =
      (SEVERITY_RANK[b.exhibit.severity] || 0) - (SEVERITY_RANK[a.exhibit.severity] || 0);
    if (sevDiff !== 0) return sevDiff;
    return a.id.localeCompare(b.id);
  });

  return {
    mode: 'hybrid-pinecone',
    query: String(q || ''),
    total: ranked.length,
    connector: pineconeResult.connector,
    results: ranked.slice(0, maxResults).map((entry) => ({
      id: entry.id,
      score: Number(entry.rrfScore.toFixed(6)),
      localScore: entry.localScore,
      pineconeScore: entry.pineconeScore,
      matchedTerms: entry.matchedTerms,
      exhibit: entry.exhibit,
    })),
  };
}
