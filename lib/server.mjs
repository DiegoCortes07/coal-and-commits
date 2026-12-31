import { createServer } from 'node:http';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { hybridSearchExhibits } from './search.mjs';
import { auditPublicGitHubTarget, parseGitHubInput } from './public-github.mjs';
import { normalizeTimeZone } from './schema.mjs';

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
});

const SECURITY_HEADERS = Object.freeze({
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://api.github.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
});

const ALLOWED_ROOT_FILES = new Set(['index.html', 'museum-data.js', 'receipt.json']);
const ALLOWED_PREFIXES = ['web/', 'audio/', 'archive/'];

const TRY_CACHE_TTL_MS = 60 * 60 * 1000;
const TRY_CACHE_MAX = 60;

/**
 * GitHub allows 60 anonymous requests per hour for the whole server and one profile can use 29,
 * so repeated scans of the same target share one report for an hour, including while it is running.
 */
function createPublicAuditCache(transport) {
  const entries = new Map();
  return (input, timeZone) => {
    const target = parseGitHubInput(input);
    const key = `${(target.fullName || target.owner).toLowerCase()}|${timeZone || ''}`;
    const hit = entries.get(key);
    if (hit && Date.now() - hit.at < TRY_CACHE_TTL_MS) return hit.report;
    entries.delete(key);

    const report = auditPublicGitHubTarget(input, { ...transport, timeZone });
    entries.set(key, { at: Date.now(), report });
    while (entries.size > TRY_CACHE_MAX) entries.delete(entries.keys().next().value);
    const forget = () => {
      if (entries.get(key)?.report === report) entries.delete(key);
    };
    report.then((done) => {
      if (done.warnings.some((w) => /rate limit/i.test(w))) forget();
    }, forget);
    return report;
  };
}

function sendJson(req, res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload, null, 2) + '\n', 'utf8');
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.byteLength),
    'cache-control': 'no-store',
  });
  if (req?.method === 'HEAD') {
    res.end();
  } else {
    res.end(body);
  }
}

function sendError(req, res, status, message) {
  sendJson(req, res, status, { error: message, status });
}

function loadMuseumReport(dir) {
  const receiptPath = join(dir, 'receipt.json');
  if (!existsSync(receiptPath)) return null;
  try {
    return JSON.parse(readFileSync(receiptPath, 'utf8'));
  } catch {
    return null;
  }
}

function resolveSafeStaticPath(rootDir, rawPathname) {
  if (typeof rawPathname !== 'string' || rawPathname.includes('\0')) return null;
  if (/%2e|%2f|%5c/i.test(rawPathname)) return null;

  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null;

  const cleanRel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..') || cleanRel.startsWith('.')) return null;

  const segments = cleanRel.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..' || seg.startsWith('.'))) {
    return null;
  }

  // Defense-in-depth: never expose private Vault manifests or Sprite state files
  const lowerSegments = segments.map((seg) => seg.toLowerCase());
  if (lowerSegments[0] === 'state' || lowerSegments.includes('vault-private.json')) {
    return null;
  }

  const allowed =
    ALLOWED_ROOT_FILES.has(cleanRel) ||
    ALLOWED_PREFIXES.some((prefix) => cleanRel.startsWith(prefix));
  if (!allowed) return null;

  const resolvedRoot = resolve(rootDir);
  const fullPath = resolve(resolvedRoot, cleanRel);
  if (fullPath !== resolvedRoot && !fullPath.startsWith(resolvedRoot + sep)) return null;
  if (!existsSync(fullPath)) return null;

  // Enforce canonical realpath containment so symlinks inside static dirs cannot escape rootDir
  let realRoot;
  let realFile;
  try {
    realRoot = realpathSync(resolvedRoot);
    realFile = realpathSync(fullPath);
  } catch {
    return null;
  }
  if (realFile !== realRoot && !realFile.startsWith(realRoot + sep)) return null;

  const stat = statSync(realFile);
  if (!stat.isFile()) return null;
  return realFile;
}

/**
 * Create a zero-dependency Node.js HTTP server for «Coal & Commits».
 * Serves static museum assets securely AND exposes live JSON APIs:
 * - GET /api/health
 * - GET /api/museum
 * - GET /api/search?q=...&wing=...&severity=...&repo=...&hour=...&limit=...
 * - GET /api/exhibits/:id
 * - GET /api/rounds
 * - GET /api/try-github?input=<github-url-or-user>&tz=<IANA time zone>
 */
export function createMuseumServer({
  dir = process.cwd(),
  pineconeTransport = {},
  publicGitHubTransport = {},
} = {}) {
  const rootDir = resolve(dir);
  const auditPublicTarget = createPublicAuditCache(publicGitHubTransport);

  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendError(req, res, 405, 'Method not allowed. Museum server is strictly read-only.');
        return;
      }

      const rawUrl = req.url || '/';
      const parsed = new URL(rawUrl, 'http://127.0.0.1');
      const pathname = parsed.pathname;

      if (pathname === '/api/health') {
        const report = loadMuseumReport(rootDir);
        sendJson(req, res, 200, {
          ok: true,
          ready: Boolean(report),
          museum: report?.title || 'Coal & Commits',
          source: report?.source || null,
          exhibits: report?.exhibits?.length ?? 0,
          rounds: report?.rounds?.length ?? 0,
          receiptSha256: report?.receiptSha256 || null,
          connectors: report?.connectors || null,
        });
        return;
      }

      if (pathname === '/api/museum') {
        const report = loadMuseumReport(rootDir);
        if (!report) {
          sendError(req, res, 404, 'Museum exhibition not generated yet. Run `node curator.mjs demo` first.');
          return;
        }
        sendJson(req, res, 200, report);
        return;
      }

      if (pathname === '/api/rounds') {
        const report = loadMuseumReport(rootDir);
        if (!report) {
          sendError(req, res, 404, 'Museum exhibition not found.');
          return;
        }
        sendJson(req, res, 200, {
          source: report.source,
          receiptSha256: report.receiptSha256,
          boxArchive: report.provenance?.boxArchive ?? null,
          rounds: report.rounds || [],
        });
        return;
      }

      if (pathname === '/api/search') {
        const report = loadMuseumReport(rootDir);
        if (!report) {
          sendError(req, res, 404, 'Museum exhibition not found.');
          return;
        }
        const q = parsed.searchParams.get('q') || '';
        const wing = parsed.searchParams.get('wing') || undefined;
        const severity = parsed.searchParams.get('severity') || undefined;
        const repo = parsed.searchParams.get('repo') || undefined;
        const hourParam = parsed.searchParams.get('hour');
        const hour =
          hourParam !== null && hourParam !== '' && /^\d{1,2}$/.test(hourParam)
            ? Number(hourParam)
            : undefined;
        const limitParam = parsed.searchParams.get('limit');
        const limit =
          limitParam && /^\d+$/.test(limitParam) ? Math.min(100, Math.max(1, Number(limitParam))) : 48;

        const searchResult = await hybridSearchExhibits(
          report.exhibits || [],
          { q, wing, severity, repo, hour, limit },
          pineconeTransport,
        );
        sendJson(req, res, 200, {
          query: q,
          filters: { wing: wing || null, severity: severity || null, repo: repo || null, hour: hour ?? null },
          mode: searchResult.mode || 'local',
          total: searchResult.results.length,
          results: searchResult.results,
        });
        return;
      }

      if (pathname.startsWith('/api/exhibits/')) {
        const report = loadMuseumReport(rootDir);
        if (!report) {
          sendError(req, res, 404, 'Museum exhibition not found.');
          return;
        }
        const rawId = pathname.slice('/api/exhibits/'.length);
        let exhibitId;
        try {
          exhibitId = decodeURIComponent(rawId);
        } catch {
          sendError(req, res, 400, 'Invalid exhibit ID.');
          return;
        }
        const found = (report.exhibits || []).find(
          (e) => e.id === exhibitId || e.catalogNumber?.toLowerCase() === exhibitId.toLowerCase(),
        );
        if (!found) {
          sendError(req, res, 404, `Exhibit not found: ${exhibitId}`);
          return;
        }
        sendJson(req, res, 200, found);
        return;
      }

      if (pathname === '/api/try-github') {
        const input = (parsed.searchParams.get('input') || '').trim();
        if (!input) {
          sendError(
            req,
            res,
            400,
            'Missing `input` query parameter. Enter a public GitHub username, owner/repo, or github.com URL.',
          );
          return;
        }
        try {
          const report = await auditPublicTarget(
            input,
            normalizeTimeZone(parsed.searchParams.get('tz')),
          );
          sendJson(req, res, 200, report);
        } catch (err) {
          const status =
            err?.statusCode === 400 ||
            err?.statusCode === 404 ||
            err?.statusCode === 429 ||
            err?.statusCode === 502
              ? err.statusCode
              : 500;
          const message =
            status === 500
              ? 'Failed to audit public GitHub target.'
              : String(err?.message || 'Unable to audit public GitHub target.');
          sendError(req, res, status, message);
        }
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendError(req, res, 404, `Unknown API endpoint: ${pathname}`);
        return;
      }

      // Static museum file serving (strict allowlist + root containment)
      const filePath = resolveSafeStaticPath(rootDir, pathname);
      if (!filePath) {
        sendError(req, res, 404, 'Resource not found.');
        return;
      }
      const ext = extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const data = readFileSync(filePath);
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'content-type': contentType,
        'content-length': String(data.byteLength),
        'cache-control': ext === '.html' || ext === '.js' || ext === '.json' ? 'no-cache' : 'public, max-age=300',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(data);
      }
    } catch {
      sendError(req, res, 500, 'Internal museum server error.');
    }
  });

  return server;
}

/**
 * Start listening and resolve with `{ server, host, port, url }`.
 */
export function startMuseumServer({
  dir = process.cwd(),
  host = '127.0.0.1',
  port = 8080,
  pineconeTransport,
  publicGitHubTransport,
} = {}) {
  const server = createMuseumServer({ dir, pineconeTransport, publicGitHubTransport });
  return new Promise((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise);
    server.listen(port, host, () => {
      server.off('error', rejectPromise);
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolvePromise({
        server,
        host,
        port: actualPort,
        url: `http://${host}:${actualPort}`,
      });
    });
  });
}
