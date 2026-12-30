import { createHash, randomBytes } from 'node:crypto';
import { CONNECTOR_STATUS } from '../schema.mjs';
import { buildGatewayUrl, gatewayRequest, resolveConnector } from './sprite.mjs';

const UPLOAD_TIMEOUT_MS = 20_000;
const FOLDER_ID_RE = /^\d{1,32}$/;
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

  const boundary = `----MuseoHorroresBox${randomBytes(12).toString('hex')}`;
  const attributesJson = JSON.stringify({
    name: safeFilename,
    parent: { id: safeFolderId },
  });
  const body = buildBoxMultipartBody({
    boundary,
    attributesJson,
    filename: safeFilename,
    fileBuffer,
  });

  try {
    const url = buildGatewayUrl(gateway, '/2.0/files/content');
    const res = await gatewayRequest(
      url,
      {
        method: 'POST',
        headers: {
          'content-type': `multipart/form-data; boundary=${boundary}`,
          accept: 'application/json',
        },
        body,
        timeoutMs: UPLOAD_TIMEOUT_MS,
      },
      request,
    );

    const payload = res.json();
    const entry = Array.isArray(payload?.entries) ? payload.entries[0] : payload;
    const fileId = entry?.id !== undefined && entry?.id !== null ? String(entry.id) : null;

    return {
      connector,
      archived: true,
      mode: 'box',
      fileId,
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
      warnings: ['No se pudo subir el dossier a Box; se conservó el rastro SHA-256 local.'],
    };
  }
}
