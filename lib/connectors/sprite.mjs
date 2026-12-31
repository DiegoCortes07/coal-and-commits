import { execFileSync as nodeExecFileSync } from 'node:child_process';
import { CONNECTOR_STATUS } from '../schema.mjs';

export const CONNECTOR_TIMEOUT_MS = 5_000;
export const CONNECTOR_MAX_BUFFER = 64 * 1024;
export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export const RESPONSE_MAX_BYTES = 8 * 1024 * 1024;
export const SUPPORTED_PROVIDERS = Object.freeze(['github', 'deepgram', 'pinecone', 'box']);

const PROVIDER_RE = /^[a-z0-9_-]{1,32}$/;
const GATEWAY_PATH_PREFIX_RE = /^\/v1\/gateway\/([a-z0-9_-]{1,32})(?:\/|$)/;
const SAFE_ACCOUNT_RE = /^[A-Za-z0-9_.@+\- ]{1,100}$/;

function sanitizeAccount(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || !SAFE_ACCOUNT_RE.test(trimmed)) return null;
  if (/^(?:gh[pousr]_|sk-|xox[baprs]-|bearer\s)/i.test(trimmed)) return null;
  return trimmed;
}

/**
 * Validate a Sprites 2 gateway base URL for a specific provider.
 * Strictly requires `http://sprite.internal/v1/gateway/<provider>[/<connId>][/]`.
 * Returns a normalized URL (without trailing slash) or null if invalid.
 */
export function validateGatewayUrl(provider, target) {
  if (typeof provider !== 'string' || !PROVIDER_RE.test(provider)) return null;
  if (typeof target !== 'string') return null;

  const pattern = new RegExp(
    `^http:\\/\\/sprite\\.internal\\/v1\\/gateway\\/${provider}(?:\\/[A-Za-z0-9_-]+)?\\/?$`,
  );
  if (!pattern.test(target)) return null;

  try {
    const url = new URL(target);
    if (
      url.origin !== 'http://sprite.internal' ||
      url.username !== '' ||
      url.password !== '' ||
      url.search !== '' ||
      url.hash !== '' ||
      url.href !== target
    ) {
      return null;
    }
    url.pathname = url.pathname.replace(/\/$/, '');
    return url;
  } catch {
    return null;
  }
}

/**
 * Build a full gateway request URL while preserving any connection-id segment
 * under `/v1/gateway/<provider>/<connId>`.
 */
export function buildGatewayUrl(gateway, path = '', query = {}) {
  const base = gateway instanceof URL ? new URL(gateway.href) : new URL(String(gateway));
  base.pathname = base.pathname.replace(/\/$/, '');

  if (
    base.origin !== 'http://sprite.internal' ||
    base.username !== '' ||
    base.password !== '' ||
    !/^\/v1\/gateway\/[a-z0-9_-]{1,32}(?:\/[A-Za-z0-9_-]+)?$/.test(base.pathname)
  ) {
    throw new Error('Invalid Sprite gateway base URL.');
  }

  if (typeof path !== 'string') {
    throw new Error('Invalid gateway path.');
  }
  if (path !== '') {
    if (
      !path.startsWith('/') ||
      path.includes('\\') ||
      path.includes('..') ||
      /%(?:2e|2f|5c)/i.test(path) ||
      /[\r\n\0]/.test(path) ||
      path.startsWith('//')
    ) {
      throw new Error('Invalid gateway path or traversal attempt detected.');
    }
  }

  const url = new URL(`${base.pathname}${path}`, base.origin);
  if (
    url.origin !== 'http://sprite.internal' ||
    (url.pathname !== base.pathname && !url.pathname.startsWith(`${base.pathname}/`))
  ) {
    throw new Error('Gateway URL escaped allowed connector path.');
  }

  if (query && typeof query === 'object') {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url;
}

/**
 * Normalize raw `sprite-env connectors find <provider>` JSON into safe provenance.
 */
export function normalizeDiscoveryResult(provider, raw) {
  if (typeof provider !== 'string' || !PROVIDER_RE.test(provider)) {
    throw new Error('Invalid Sprite connector provider identifier.');
  }

  const match = typeof raw?.match === 'string' ? raw.match.toLowerCase() : null;
  if (match === 'connected') {
    const validated = validateGatewayUrl(provider, raw?.connector?.gateway_base_url);
    if (!validated) {
      return {
        provider,
        status: CONNECTOR_STATUS.ERROR,
        gatewayBaseUrl: null,
        connectionPath: null,
        account: null,
        detail: 'Reported gateway URL failed strict sprite.internal validation.',
      };
    }

    const account = sanitizeAccount(
      raw?.connector?.account ?? raw?.connector?.account_name ?? raw?.connector?.login ?? null,
    );

    return {
      provider,
      status: CONNECTOR_STATUS.CONNECTED,
      gatewayBaseUrl: validated.href,
      connectionPath: validated.pathname,
      account,
      detail: 'Sprites 2 connector active via internal gateway.',
    };
  }

  if (match === 'available') {
    return {
      provider,
      status: CONNECTOR_STATUS.AVAILABLE,
      gatewayBaseUrl: null,
      connectionPath: null,
      account: null,
      detail: 'Connector available in Sprites 2; connect it in the Fly.io dashboard.',
    };
  }

  if (match === 'restricted') {
    return {
      provider,
      status: CONNECTOR_STATUS.RESTRICTED,
      gatewayBaseUrl: null,
      connectionPath: null,
      account: null,
      detail: 'Connector restricted by Sprite access policy.',
    };
  }

  if (match === 'not_found' || match === 'none' || match === null) {
    return {
      provider,
      status: CONNECTOR_STATUS.NOT_FOUND,
      gatewayBaseUrl: null,
      connectionPath: null,
      account: null,
      detail: 'Connector not configured on this Sprite.',
    };
  }

  return {
    provider,
    status: CONNECTOR_STATUS.ERROR,
    gatewayBaseUrl: null,
    connectionPath: null,
    account: null,
    detail: 'Unrecognized connector discovery status.',
  };
}

/**
 * Discover a Sprites 2 connector by invoking `sprite-env connectors find <provider>`.
 * Never leaks raw stdout/stderr or credentials.
 */
export function discoverSpriteConnector(provider, opts = {}) {
  if (typeof provider !== 'string' || !PROVIDER_RE.test(provider)) {
    throw new Error('Invalid Sprite connector provider identifier.');
  }

  const execFn = typeof opts.execFileSync === 'function' ? opts.execFileSync : nodeExecFileSync;

  try {
    const rawOutput = execFn('sprite-env', ['connectors', 'find', provider], {
      encoding: 'utf8',
      timeout: CONNECTOR_TIMEOUT_MS,
      maxBuffer: CONNECTOR_MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const parsed = typeof rawOutput === 'string' ? JSON.parse(rawOutput) : rawOutput;
    return normalizeDiscoveryResult(provider, parsed);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return {
        provider,
        status: CONNECTOR_STATUS.OFFLINE,
        gatewayBaseUrl: null,
        connectionPath: null,
        account: null,
        detail: 'sprite-env is unavailable on this host (running outside a Fly.io Sprite).',
      };
    }
    return {
      provider,
      status: CONNECTOR_STATUS.ERROR,
      gatewayBaseUrl: null,
      connectionPath: null,
      account: null,
      detail: 'Failed to query connector via sprite-env.',
    };
  }
}

/**
 * Resolve a connector via either default `discoverSpriteConnector` or an injected
 * `discover` function (supporting both raw `sprite-env` JSON and structured provenance).
 * Always re-validates gateway URLs before returning a usable URL.
 */
export async function resolveConnector(provider, discover) {
  let raw;
  try {
    raw = typeof discover === 'function' ? await discover(provider) : discoverSpriteConnector(provider);
  } catch {
    return {
      connector: {
        provider,
        status: CONNECTOR_STATUS.ERROR,
        gatewayBaseUrl: null,
        connectionPath: null,
        account: null,
        detail: 'Failed to query connector status.',
      },
      gateway: null,
    };
  }

  let connector;
  if (raw && typeof raw.match === 'string') {
    connector = normalizeDiscoveryResult(provider, raw);
  } else if (raw && typeof raw.status === 'string') {
    if (raw.status === CONNECTOR_STATUS.CONNECTED) {
      const validated = validateGatewayUrl(provider, raw.gatewayBaseUrl);
      if (!validated) {
        connector = {
          provider,
          status: CONNECTOR_STATUS.ERROR,
          gatewayBaseUrl: null,
          connectionPath: null,
          account: null,
          detail: 'Reported gateway URL failed strict validation.',
        };
      } else {
        connector = {
          provider,
          status: CONNECTOR_STATUS.CONNECTED,
          gatewayBaseUrl: validated.href,
          connectionPath: validated.pathname,
          account: sanitizeAccount(raw.account),
          detail: typeof raw.detail === 'string' && raw.detail ? raw.detail : 'Conector conectado.',
        };
      }
    } else {
      connector = {
        provider,
        status: raw.status,
        gatewayBaseUrl: null,
        connectionPath: null,
        account: null,
        detail: typeof raw.detail === 'string' && raw.detail ? raw.detail : 'Conector no disponible.',
      };
    }
  } else {
    connector = normalizeDiscoveryResult(provider, raw);
  }

  const gateway =
    connector.status === CONNECTOR_STATUS.CONNECTED
      ? validateGatewayUrl(provider, connector.gatewayBaseUrl)
      : null;

  return { connector, gateway };
}

function normalizeAndAuditHeaders(inputHeaders) {
  const clean = {};
  if (!inputHeaders) return clean;

  const entries =
    inputHeaders instanceof Headers
      ? Array.from(inputHeaders.entries())
      : Array.isArray(inputHeaders)
        ? inputHeaders
        : Object.entries(inputHeaders);

  for (const [key, value] of entries) {
    if (/^(?:proxy-)?authorization$/i.test(key)) {
      throw new Error('Authorization headers are forbidden on Sprite gateway requests.');
    }
    if (value !== undefined && value !== null) {
      clean[key.toLowerCase()] = String(value);
    }
  }
  return clean;
}

function validateGatewayRequestTarget(target) {
  const raw = target instanceof URL ? target.href : String(target);
  const rawWithoutQuery = raw.split(/[?#]/, 1)[0];
  if (
    rawWithoutQuery.includes('..') ||
    rawWithoutQuery.includes('\\') ||
    /%(?:2e|2f|5c)/i.test(rawWithoutQuery)
  ) {
    throw new Error('Gateway request URL contains disallowed path traversal.');
  }
  let url;
  try {
    url = target instanceof URL ? new URL(target.href) : new URL(raw);
  } catch {
    throw new Error('Invalid Sprite gateway request URL.');
  }

  if (
    url.origin !== 'http://sprite.internal' ||
    url.username !== '' ||
    url.password !== '' ||
    /%(?:2e|2f|5c)/i.test(url.pathname) ||
    !GATEWAY_PATH_PREFIX_RE.test(url.pathname)
  ) {
    throw new Error('Gateway request must target http://sprite.internal/v1/gateway/<provider>.');
  }
  return url;
}

/**
 * Perform a hardened HTTP request exclusively against the local Sprites 2 gateway.
 * Enforces no Authorization headers, redirect: 'error', timeout, and response byte cap.
 */
export async function gatewayRequest(url, options = {}, requestFn = fetch) {
  const safeUrl = validateGatewayRequestTarget(url);
  const headers = normalizeAndAuditHeaders(options.headers);
  const timeoutMs =
    Number.isFinite(Number(options.timeoutMs)) && Number(options.timeoutMs) > 0
      ? Number(options.timeoutMs)
      : DEFAULT_REQUEST_TIMEOUT_MS;
  const maxBytes =
    Number.isFinite(Number(options.maxBytes)) && Number(options.maxBytes) > 0
      ? Number(options.maxBytes)
      : RESPONSE_MAX_BYTES;

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal =
    options.signal instanceof AbortSignal
      ? AbortSignal.any([options.signal, timeoutSignal])
      : timeoutSignal;

  const init = {
    method: options.method || 'GET',
    headers,
    body: options.body,
    redirect: 'error',
    signal,
  };

  const response = await requestFn(safeUrl, init);
  if (!response) {
    throw new Error('Sprite gateway returned no response.');
  }

  if (!response.ok) {
    // A 409 body names the file already holding the slot, which the caller needs to retry.
    let conflictId = null;
    try {
      if (response.status === 409 && typeof response.text === 'function') {
        const conflicts = JSON.parse((await response.text()).slice(0, 65_536))?.context_info?.conflicts;
        conflictId = (Array.isArray(conflicts) ? conflicts[0] : conflicts)?.id ?? null;
      } else {
        await response.body?.cancel?.();
      }
    } catch {
      // Unreadable error bodies carry nothing we need.
    }
    const err = new Error(`Sprite gateway request failed with HTTP ${response.status}.`);
    err.status = response.status;
    if (conflictId !== null) err.conflictId = String(conflictId);
    throw err;
  }

  const declaredHeader = response.headers?.get?.('content-length');
  if (declaredHeader !== null && declaredHeader !== undefined && declaredHeader !== '') {
    const declaredLength = Number(declaredHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      try {
        await response.body?.cancel?.();
      } catch {
        // Ignore cancel errors.
      }
      throw new Error(`Sprite gateway response exceeded maximum size limit (${maxBytes} bytes).`);
    }
  }

  let buffer;
  const reader = response.body?.getReader?.();
  if (reader) {
    const chunks = [];
    let bytesRead = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      bytesRead += chunk.byteLength;
      if (bytesRead > maxBytes) {
        await reader.cancel();
        throw new Error(`Sprite gateway response exceeded maximum size limit (${maxBytes} bytes).`);
      }
      chunks.push(chunk);
    }
    buffer = Buffer.concat(chunks, bytesRead);
  } else if (response.status === 204 || response.body === null) {
    buffer = Buffer.alloc(0);
  } else if (typeof response.arrayBuffer === 'function') {
    const rawBuf = Buffer.from(await response.arrayBuffer());
    if (rawBuf.byteLength > maxBytes) {
      throw new Error(`Sprite gateway response exceeded maximum size limit (${maxBytes} bytes).`);
    }
    buffer = rawBuf;
  } else {
    throw new Error('Sprite gateway response stream is unavailable.');
  }

  return {
    ok: true,
    status: response.status,
    headers: response.headers,
    buffer,
    text: () => buffer.toString('utf8'),
    json: () => JSON.parse(buffer.toString('utf8')),
  };
}

/**
 * Probe all four Sprites 2 connectors used by «Coal & Commits».
 */
export function probeAllConnectors(opts = {}) {
  const list = SUPPORTED_PROVIDERS.map((provider) => discoverSpriteConnector(provider, opts));
  const connectors = Object.fromEntries(list.map((entry) => [entry.provider, entry]));
  const connectedCount = list.filter((entry) => entry.status === CONNECTOR_STATUS.CONNECTED).length;
  const spriteRuntime = list.some((entry) => entry.status !== CONNECTOR_STATUS.OFFLINE);

  return {
    checkedAt: new Date().toISOString(),
    spriteRuntime,
    connectedCount,
    connectors,
    list,
  };
}
