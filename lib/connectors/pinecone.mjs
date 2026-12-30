import { CONNECTOR_STATUS, VALID_WING_IDS, WING_MAP } from '../schema.mjs';
import { buildGatewayUrl, gatewayRequest, resolveConnector } from './sprite.mjs';

const DEFAULT_DIM = 64;
const UPSERT_BATCH_SIZE = 50;
const NAMESPACE_RE = /^[A-Za-z0-9._-]{1,64}$/;

function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function fnv1a32(str, seed = 2166136261) {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Compute a deterministic L2-normalized feature-hashed vector of length `dim`.
 * Never returns an all-zero vector (Pinecone rejects zero-norm dense vectors).
 */
export function computeDeterministicVector(text, dim = DEFAULT_DIM) {
  const size = Math.max(8, Math.min(2048, Math.floor(Number(dim) || DEFAULT_DIM)));
  const vec = new Float64Array(size);
  const normalized = normalizeText(text);

  if (!normalized) {
    vec[0] = 1;
    return Array.from(vec);
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);

  const addFeature = (feature, weight) => {
    const h1 = fnv1a32(feature, 2166136261);
    const h2 = fnv1a32(feature, 16777619);
    const idx = h1 % size;
    const sign = (h2 & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    addFeature(`w:${tok}`, 1.5);
    if (i + 1 < tokens.length) {
      addFeature(`b:${tok}_${tokens[i + 1]}`, 1.0);
    }
    if (tok.length >= 3) {
      for (let j = 0; j <= tok.length - 3; j += 1) {
        addFeature(`c:${tok.slice(j, j + 3)}`, 0.35);
      }
    }
  }

  let sumSq = 0;
  for (let i = 0; i < size; i += 1) {
    sumSq += vec[i] * vec[i];
  }

  if (sumSq === 0) {
    vec[0] = 1;
    return Array.from(vec);
  }

  const invNorm = 1 / Math.sqrt(sumSq);
  const out = new Array(size);
  for (let i = 0; i < size; i += 1) {
    out[i] = Number((vec[i] * invNorm).toFixed(6));
  }
  return out;
}

function buildSafeExhibitMetadata(exhibit) {
  const wing = typeof exhibit?.wing === 'string' ? exhibit.wing : '';
  const wingTitle = WING_MAP[wing]?.title || '';
  const tags = Array.isArray(exhibit?.tags)
    ? exhibit.tags.filter((t) => typeof t === 'string').slice(0, 12)
    : [];
  const files = Array.isArray(exhibit?.evidence?.files)
    ? exhibit.evidence.files
        .map((f) => (typeof f === 'string' ? f : f?.path))
        .filter((p) => typeof p === 'string' && p.trim())
        .slice(0, 12)
    : [];

  return {
    wing,
    wingTitle,
    title: String(exhibit?.title || '').slice(0, 180),
    severity: String(exhibit?.severity || ''),
    repo: String(exhibit?.evidence?.repo || '').slice(0, 120),
    shortSha: String(exhibit?.evidence?.shortSha || '').slice(0, 12),
    date: String(exhibit?.evidence?.date || '').slice(0, 40),
    subject: String(exhibit?.evidence?.subject || '').slice(0, 180),
    lessonTitle: String(exhibit?.lesson?.title || '').slice(0, 160),
    tags,
    files,
  };
}

function buildSafeSearchableText(exhibit, metadata) {
  return [
    metadata.title,
    metadata.wing,
    metadata.wingTitle,
    metadata.repo,
    metadata.shortSha,
    metadata.subject,
    String(exhibit?.curatorNote || '').slice(0, 300),
    metadata.lessonTitle,
    String(exhibit?.lesson?.summary || '').slice(0, 240),
    metadata.tags.join(' '),
    metadata.files.join(' '),
  ]
    .filter(Boolean)
    .join(' ');
}

function sanitizeNamespace(namespace) {
  return typeof namespace === 'string' && NAMESPACE_RE.test(namespace)
    ? namespace
    : 'museo-horrores';
}

/**
 * Upsert secret-free exhibit vectors and metadata to Pinecone through the Sprites 2 gateway.
 * Gracefully falls back to local indexing when offline.
 */
export async function indexExhibitsInPinecone(
  exhibits = [],
  { namespace = 'museo-horrores', dim = DEFAULT_DIM, discover, request = fetch } = {},
) {
  const list = Array.isArray(exhibits) ? exhibits : [];
  const safeNamespace = sanitizeNamespace(namespace);
  const { connector, gateway } = await resolveConnector('pinecone', discover);

  if (connector.status !== CONNECTOR_STATUS.CONNECTED || !gateway) {
    return {
      connector,
      mode: 'local-fallback',
      indexed: 0,
      namespace: safeNamespace,
      warnings: [
        `Conector Pinecone no conectado (${connector.status}); se utilizará el índice híbrido local.`,
      ],
    };
  }

  const vectors = list
    .filter((ex) => ex && typeof ex.id === 'string' && ex.id.trim())
    .map((exhibit) => {
      const metadata = buildSafeExhibitMetadata(exhibit);
      const text = buildSafeSearchableText(exhibit, metadata);
      return {
        id: exhibit.id,
        values: computeDeterministicVector(text, dim),
        metadata,
      };
    });

  let indexed = 0;
  const warnings = [];
  const url = buildGatewayUrl(gateway, '/vectors/upsert');

  for (let i = 0; i < vectors.length; i += UPSERT_BATCH_SIZE) {
    const batch = vectors.slice(i, i + UPSERT_BATCH_SIZE);
    try {
      const res = await gatewayRequest(
        url,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify({
            namespace: safeNamespace,
            vectors: batch,
          }),
        },
        request,
      );
      const data = res.json();
      indexed += Number.isFinite(Number(data?.upsertedCount))
        ? Number(data.upsertedCount)
        : batch.length;
    } catch {
      warnings.push(
        `No se pudo indexar un lote en Pinecone (offset ${i}); el índice local permanece activo.`,
      );
      return {
        connector,
        mode: indexed > 0 ? 'pinecone' : 'local-fallback',
        indexed,
        namespace: safeNamespace,
        warnings,
      };
    }
  }

  return {
    connector,
    mode: 'pinecone',
    indexed,
    namespace: safeNamespace,
    warnings,
  };
}

/**
 * Query Pinecone through the Sprites 2 gateway using deterministic vectors.
 * Degrades cleanly to `mode: 'local-fallback'` when offline or unavailable.
 */
export async function searchPinecone(
  query,
  { topK = 10, wing, namespace = 'museo-horrores', dim = DEFAULT_DIM, discover, request = fetch } = {},
) {
  const safeNamespace = sanitizeNamespace(namespace);
  const { connector, gateway } = await resolveConnector('pinecone', discover);

  if (connector.status !== CONNECTOR_STATUS.CONNECTED || !gateway) {
    return {
      connector,
      mode: 'local-fallback',
      matches: [],
      namespace: safeNamespace,
      warnings: [
        `Conector Pinecone no conectado (${connector.status}); búsqueda atendida por el motor local.`,
      ],
    };
  }

  const limit = Math.max(1, Math.min(100, Math.floor(Number(topK) || 10)));
  const body = {
    namespace: safeNamespace,
    vector: computeDeterministicVector(query, dim),
    topK: limit,
    includeMetadata: true,
  };

  if (typeof wing === 'string' && VALID_WING_IDS.includes(wing)) {
    body.filter = { wing: { $eq: wing } };
  }

  try {
    const url = buildGatewayUrl(gateway, '/query');
    const res = await gatewayRequest(
      url,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(body),
      },
      request,
    );
    const data = res.json();
    const matches = Array.isArray(data?.matches)
      ? data.matches
          .filter((m) => m && typeof m.id === 'string')
          .map((m) => ({
            id: m.id,
            score: Number.isFinite(Number(m.score)) ? Number(m.score) : 0,
            metadata: m.metadata && typeof m.metadata === 'object' ? m.metadata : {},
          }))
      : [];

    return {
      connector,
      mode: 'pinecone',
      matches,
      namespace: safeNamespace,
      warnings: [],
    };
  } catch {
    return {
      connector,
      mode: 'local-fallback',
      matches: [],
      namespace: safeNamespace,
      warnings: ['Error consultando Pinecone; se usará el índice híbrido local.'],
    };
  }
}
