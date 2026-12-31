import { createHash, randomBytes } from 'node:crypto';
import { CONNECTOR_STATUS } from '../schema.mjs';
import { buildGatewayUrl, gatewayRequest, resolveConnector } from './sprite.mjs';

const UPLOAD_TIMEOUT_MS = 20_000;
const FOLDER_ID_RE = /^\d{1,32}$/;
const BOX_FILE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DEFAULT_MEMORY_FILENAME = 'coal-commits-memory.json';
const FORBIDDEN_SECRET_KEYS = new Set([
  'rawsecret',
  'secretvalue',
  'authorization',
  'accesstoken',
  'refreshtoken',
  'privatekey',
  'apikey',
  'password',
  'clientsecret',
]);

function sanitizeCanonicalValue(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeCanonicalValue(item));
  }
  const sorted = {};
  const keys = Object.keys(value).sort();
  for (const key of keys) {
    if (FORBIDDEN_SECRET_KEYS.has(key.toLowerCase())) continue;
    const item = value[key];
    if (item === undefined) continue;
    sorted[key] = sanitizeCanonicalValue(item);
  }
  return sorted;
}

function serializeCanonicalDossier(dossier) {
  const safe = sanitizeCanonicalValue(dossier ?? {});
  return JSON.stringify(safe);
}

function sanitizeFilename(filename, archivedAt, sha256) {
  const fallback = `museo-dossier-${archivedAt.slice(0, 10)}-${sha256.slice(0, 8)}.json`;
  if (typeof filename !== 'string' || !filename.trim()) return fallback;
  const cleaned = filename
    .replace(/[\r\n\0"\\/:*?<>|]+/g, '-')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 140);
  return cleaned || fallback;
}

function buildBoxMultipartBody({ boundary, attributesJson, filename, fileBuffer }) {
  const parts = [
    Buffer.from(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="attributes"\r\n` +
        `Content-Type: application/json\r\n\r\n` +
        `${attributesJson}\r\n`,
      'utf8',
    ),
    Buffer.from(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
        `Content-Type: application/json\r\n\r\n`,
      'utf8',
    ),
    fileBuffer,
    Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'),
  ];
  return Buffer.concat(parts);
}

async function findBoxFileId(gateway, folderId, filename, request) {
  const url = buildGatewayUrl(gateway, `/2.0/folders/${folderId}/items`, {
    fields: 'id,name,type,modified_at',
    limit: 1000,
  });
  const res = await gatewayRequest(
    url,
    { method: 'GET', headers: { accept: 'application/json' } },
    request,
  );
  const payload = res.json();
  const entries = Array.isArray(payload?.entries) ? payload.entries : [];
  const match = entries.find((e) => e && e.type === 'file' && e.name === filename);
  const id = match?.id !== undefined && match?.id !== null ? String(match.id) : null;
  return id && BOX_FILE_ID_RE.test(id) ? id : null;
}

/**
 * Upload through the gateway's `/upload/files/...` route: a new version when `fileId` is known,
 * a new file otherwise. Box answers 409 when the name is taken, for example after the local state
 * was reset and round 1 runs again, so that case becomes a new version of the existing file.
 */
async function uploadJsonToBox({ gateway, folderId, fileId = null, filename, fileBuffer, request }) {
  const send = async (targetId) => {
    const boundary = `----CoalCommitsBox${randomBytes(12).toString('hex')}`;
    const attributesJson = JSON.stringify(
      targetId ? { name: filename } : { name: filename, parent: { id: folderId } },
    );
    const url = buildGatewayUrl(
      gateway,
      targetId ? `/upload/files/${targetId}/content` : '/upload/files/content',
    );
    const res = await gatewayRequest(
      url,
      {
        method: 'POST',
        headers: {
          'content-type': `multipart/form-data; boundary=${boundary}`,
          accept: 'application/json',
        },
        body: buildBoxMultipartBody({ boundary, attributesJson, filename, fileBuffer }),
        timeoutMs: UPLOAD_TIMEOUT_MS,
      },
      request,
    );
    const payload = res.json();
    const entry = Array.isArray(payload?.entries) ? payload.entries[0] : payload;
    const id = entry?.id !== undefined && entry?.id !== null ? String(entry.id) : targetId;
    return { fileId: id, versioned: Boolean(targetId) };
  };

  try {
    return await send(fileId);
  } catch (err) {
    if (err?.status !== 409 || fileId) throw err;
    const reported =
      typeof err.conflictId === 'string' && BOX_FILE_ID_RE.test(err.conflictId)
        ? err.conflictId
        : null;
    const existingId = reported ?? (await findBoxFileId(gateway, folderId, filename, request));
    if (!existingId) throw err;
    return send(existingId);
  }
}

/**
 * Archive a canonical secret-free curatorial dossier to Box via the Sprites 2 gateway.
 * Always computes and returns the SHA-256 trail, falling back gracefully when offline.
 */
export async function archiveDossierToBox(
  dossier,
  { folderId = '0', filename, discover, request = fetch } = {},
) {
  const archivedAt = new Date().toISOString();
  const canonicalJson = serializeCanonicalDossier(dossier);
  const fileBuffer = Buffer.from(canonicalJson, 'utf8');
  const sha256 = createHash('sha256').update(fileBuffer).digest('hex');
  const safeFilename = sanitizeFilename(filename, archivedAt, sha256);
  const safeFolderId =
    typeof folderId === 'string' && FOLDER_ID_RE.test(folderId) ? folderId : '0';

  const { connector, gateway } = await resolveConnector('box', discover);

  if (connector.status !== CONNECTOR_STATUS.CONNECTED || !gateway) {
    return {
      connector,
      archived: false,
      mode: 'local-trail',
      filename: safeFilename,
      sha256,
      archivedAt,
    };
  }

  try {
    const { fileId, versioned } = await uploadJsonToBox({
      gateway,
      folderId: safeFolderId,
      filename: safeFilename,
      fileBuffer,
      request,
    });

    return {
      connector,
      archived: true,
      mode: 'box',
      fileId,
      versioned,
      filename: safeFilename,
      sha256,
      archivedAt,
    };
  } catch {
    return {
      connector,
      archived: false,
      mode: 'local-trail',
      fileId: null,
      filename: safeFilename,
      sha256,
      archivedAt,
      warnings: ['Could not upload the round dossier to Box; the local SHA-256 trail was kept.'],
    };
  }
}

/**
 * Load persistent Coal & Commits cross-night curator memory from Box via Sprites 2 gateway.
 */
export async function loadMemoryFromBox({
  folderId = '0',
  filename = DEFAULT_MEMORY_FILENAME,
  discover,
  request = fetch,
} = {}) {
  const safeFolderId =
    typeof folderId === 'string' && FOLDER_ID_RE.test(folderId) ? folderId : '0';
  const safeFilename = sanitizeFilename(filename, new Date().toISOString(), '00000000');

  const { connector, gateway } = await resolveConnector('box', discover);
  if (connector.status !== CONNECTOR_STATUS.CONNECTED || !gateway) {
    return {
      connector,
      loaded: false,
      mode: 'local-fallback',
      fileId: null,
      memory: null,
    };
  }

  try {
    const fileId = await findBoxFileId(gateway, safeFolderId, safeFilename, request);
    if (!fileId) {
      return {
        connector,
        loaded: false,
        mode: 'box-empty',
        fileId: null,
        memory: null,
      };
    }

    const contentUrl = buildGatewayUrl(gateway, `/2.0/files/${fileId}/content`);
    const contentRes = await gatewayRequest(
      contentUrl,
      {
        method: 'GET',
        headers: { accept: 'application/json' },
      },
      request,
    );
    const parsed = contentRes.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        connector,
        loaded: false,
        mode: 'local-fallback',
        fileId,
        memory: null,
      };
    }

    return {
      connector,
      loaded: true,
      mode: 'box',
      fileId,
      memory: parsed,
    };
  } catch {
    return {
      connector,
      loaded: false,
      mode: 'local-fallback',
      fileId: null,
      memory: null,
    };
  }
}

/**
 * Save a canonical, secret-free cross-night curator memory snapshot to Box.
 * When `existingFileId` is valid, uploads a new file version to `/upload/files/{existingFileId}/content`.
 */
export async function saveMemoryToBox(
  memory,
  {
    folderId = '0',
    existingFileId = null,
    filename = DEFAULT_MEMORY_FILENAME,
    discover,
    request = fetch,
  } = {},
) {
  const archivedAt = new Date().toISOString();
  const canonicalJson = serializeCanonicalDossier(memory);
  const fileBuffer = Buffer.from(canonicalJson, 'utf8');
  const sha256 = createHash('sha256').update(fileBuffer).digest('hex');
  const safeFilename = sanitizeFilename(filename, archivedAt, sha256);
  const safeFolderId =
    typeof folderId === 'string' && FOLDER_ID_RE.test(folderId) ? folderId : '0';

  const { connector, gateway } = await resolveConnector('box', discover);
  if (connector.status !== CONNECTOR_STATUS.CONNECTED || !gateway) {
    return {
      connector,
      archived: false,
      mode: 'local-trail',
      fileId: null,
      versioned: false,
      filename: safeFilename,
      sha256,
      archivedAt,
    };
  }

  const candidateId =
    existingFileId !== null && existingFileId !== undefined ? String(existingFileId).trim() : '';
  const hasValidExistingId = Boolean(candidateId && BOX_FILE_ID_RE.test(candidateId));

  try {
    const { fileId, versioned } = await uploadJsonToBox({
      gateway,
      folderId: safeFolderId,
      fileId: hasValidExistingId ? candidateId : null,
      filename: safeFilename,
      fileBuffer,
      request,
    });

    return {
      connector,
      archived: true,
      mode: 'box',
      fileId,
      versioned,
      filename: safeFilename,
      sha256,
      archivedAt,
    };
  } catch {
    return {
      connector,
      archived: false,
      mode: 'local-trail',
      fileId: null,
      versioned: false,
      filename: safeFilename,
      sha256,
      archivedAt,
      warnings: ['Could not persist cross-night memory to Box; local state snapshot retained.'],
    };
  }
}
