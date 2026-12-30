/**
 * Zero-leak secret detection and redaction engine for «El Museo de los Horrores».
 *
 * CRITICAL SECURITY INVARIANT:
 * Raw secret values are NEVER returned in findings, excerpts, error messages,
 * audioguide scripts, search indexes, or serialized museum catalogs.
 */

const PLACEHOLDER_RE =
  /^(?:changeme|change[_-]?me|example(?:[_-].*)?|your[_-]?.*|placeholder(?:[_-].*)?|dummy(?:[_-].*)?|sample(?:[_-].*)?|replace[_-]?me|insert[_-]?.*|todo(?:[_-].*)?|fake[_-]?.*|mock[_-]?.*|<[^>]+>|\$\{[^}]+\}|x{4,}|\*{4,}|\.{4,}|_{4,})$/i;

function isPlaceholder(value) {
  const s = String(value || '').trim();
  if (!s) return true;
  if (s.includes('CENSURADO')) return true;
  if (PLACEHOLDER_RE.test(s)) return true;
  if (/^(?:true|false|null|undefined|none|process\.env\.[A-Za-z0-9_]+|\$[A-Za-z_][A-Za-z0-9_]*|\$\{[A-Za-z0-9_.:-]+\}?)$/i.test(s)) {
    return true;
  }
  if (/^(.)\1{5,}$/.test(s)) return true;
  return false;
}

export function formatRedactionMask(type, length) {
  const safeLen = Math.max(1, Number(length) || 1);
  return `[CENSURADO · ${type} · ${safeLen} caracteres]`;
}

/**
 * Ordered high-confidence secret detection rules (most specific first).
 * Each rule specifies `captureGroup` (0 for full match, 1 for inner secret capture).
 */
export const SECRET_RULES = Object.freeze([
  Object.freeze({
    id: 'private-key-pem',
    type: 'clave-privada-pem',
    label: 'Clave privada PEM',
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: true,
  }),
  Object.freeze({
    id: 'aws-access-key',
    type: 'aws-access-key',
    label: 'AWS Access Key',
    pattern: /\bAKIA[0-9A-Z]{16}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'github-token',
    type: 'github-token',
    label: 'Token de GitHub',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'google-api-key',
    type: 'google-api-key',
    label: 'Clave API de Google/Firebase',
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'jwt-token',
    type: 'token-jwt',
    label: 'Token JWT',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'bearer-token',
    type: 'bearer-token',
    label: 'Token Bearer',
    pattern: /\bBearer\s+([A-Za-z0-9._~+/=-]{20,})/g,
    captureGroup: 1,
    ignorePlaceholders: true,
    multiline: false,
  }),
  Object.freeze({
    id: 'stripe-secret-key',
    type: 'stripe-key',
    label: 'Clave secreta Stripe',
    pattern: /\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'openai-key',
    type: 'api-key-ia',
    label: 'Clave API OpenAI/Anthropic',
    pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'slack-token',
    type: 'slack-token',
    label: 'Token de Slack',
    pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'database-url-password',
    type: 'password-bd',
    label: 'Contraseña en URL de BD',
    pattern: /(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s'"`]+:([^@\s'"`]{4,})@/gi,
    captureGroup: 1,
    ignorePlaceholders: true,
    multiline: false,
  }),
  Object.freeze({
    id: 'hardcoded-secret',
    type: 'secreto-embebido',
    label: 'Secreto embebido',
    pattern:
      /(?:['"])?\b(?:[a-z0-9]+[_-])?(?:api[_-]?key|secret(?:[_-]?access)?(?:[_-]?key)?|access[_-]?token|auth[_-]?token|refresh[_-]?token|client[_-]?secret|token|password|passwd|private[_-]?key)(?:['"])?\s*[:=]\s*(?:['"]([^'"\r\n]{8,})['"]|([^\s'"`,;)}\]#]{8,}))/gi,
    captureGroup: 1,
    ignorePlaceholders: true,
    multiline: false,
  }),
]);

function locateSecretSpan(rule, match) {
  const full = match[0];
  const fullStart = match.index;
  if (rule.captureGroup === 0) {
    return { start: fullStart, end: fullStart + full.length, length: full.length, value: full };
  }
  const secretVal = match[1] ?? match[2];
  if (typeof secretVal !== 'string' || !secretVal.length) return null;

  let innerOffset = -1;
  if (rule.id === 'database-url-password') {
    const marker = `:${secretVal}@`;
    const pos = full.lastIndexOf(marker);
    if (pos >= 0) innerOffset = pos + 1;
  } else if (rule.id === 'hardcoded-secret') {
    const quoteAdjusted = match[1] !== undefined ? full.length - secretVal.length - 1 : full.length - secretVal.length;
    innerOffset = quoteAdjusted >= 0 && full.slice(quoteAdjusted, quoteAdjusted + secretVal.length) === secretVal
      ? quoteAdjusted
      : full.lastIndexOf(secretVal);
  } else {
    innerOffset = full.lastIndexOf(secretVal);
  }
  if (innerOffset < 0) return null;
  const start = fullStart + innerOffset;
  return { start, end: start + secretVal.length, length: secretVal.length, value: secretVal };
}

function overlapsAny(start, end, ranges) {
  for (const [rStart, rEnd] of ranges) {
    if (start < rEnd && end > rStart) return true;
  }
  return false;
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/**
 * Redact all detected high-confidence secrets in arbitrary text in-place.
 * Always safe to apply to commit subjects, patches, excerpts, audioguide scripts, and lessons.
 * @param {string} text
 * @returns {string}
 */
export function redactText(text) {
  if (typeof text !== 'string' || text.length === 0) return '';
  let current = text;

  for (const rule of SECRET_RULES) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    current = current.replace(re, (...args) => {
      const full = args[0];
      const matchIndex = args[args.length - 2];
      const mockMatch = [full, args[1], args[2]];
      mockMatch.index = matchIndex;

      const span = locateSecretSpan(rule, mockMatch);
      if (!span) return full;
      if (rule.ignorePlaceholders && isPlaceholder(span.value)) return full;

      const mask = formatRedactionMask(rule.type, span.length);
      if (rule.captureGroup === 0) return mask;

      const relStart = span.start - matchIndex;
      const relEnd = relStart + span.length;
      return `${full.slice(0, relStart)}${mask}${full.slice(relEnd)}`;
    });
  }

  return current;
}

/**
 * Scan arbitrary text (diff patch, commit message, config snippet) for secrets.
 * Returned findings NEVER contain raw secret values or substrings.
 * @param {string} text
 * @param {string | null} [filePath]
 */
export function scanSecretsInText(text, filePath = null) {
  if (typeof text !== 'string' || text.length === 0) return [];

  const originalLines = text.split(/\r?\n/);
  const coveredRanges = [];
  const findings = [];

  for (const rule of SECRET_RULES) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match;
    while ((match = re.exec(text)) !== null) {
      const span = locateSecretSpan(rule, match);
      if (!span) continue;
      if (rule.ignorePlaceholders && isPlaceholder(span.value)) continue;
      if (overlapsAny(span.start, span.end, coveredRanges)) continue;

      coveredRanges.push([span.start, span.end]);
      const line = lineNumberAt(text, span.start);
      const mask = formatRedactionMask(rule.type, span.length);
      const rawLine = originalLines[line - 1] ?? '';
      const safeLine = rule.multiline
        ? mask
        : (redactText(rawLine).trim() || mask).slice(0, 160);

      findings.push({
        ruleId: rule.id,
        type: rule.type,
        label: rule.label,
        filePath: filePath || null,
        line,
        length: span.length,
        mask,
        redactedLine: safeLine,
      });
    }
  }

  findings.sort((a, b) => a.line - b.line || a.ruleId.localeCompare(b.ruleId));
  return findings;
}

const SAFE_ENV_TEMPLATE_RE = /^\.env\.(?:example|sample|template|dist|defaults|schema)$/i;
const PUBLIC_SSH_KEY_RE = /^id_(?:rsa|ed25519|dsa|ecdsa)\.pub$/i;

const SENSITIVE_FILE_RULES = Object.freeze([
  {
    ruleId: 'sensitive-env-file',
    type: 'archivo-env',
    label: 'Archivo de entorno (.env)',
    test: (base) => /^\.env(?:\.[^/]+)?$/i.test(base) && !SAFE_ENV_TEMPLATE_RE.test(base),
    reason: 'Archivo .env con variables de entorno potencialmente secretas.',
  },
  {
    ruleId: 'ssh-private-key',
    type: 'clave-ssh',
    label: 'Clave privada SSH',
    test: (base) => /^id_(?:rsa|ed25519|dsa|ecdsa)$/i.test(base) && !PUBLIC_SSH_KEY_RE.test(base),
    reason: 'Clave privada SSH versionada dentro del repositorio.',
  },
  {
    ruleId: 'private-key-file',
    type: 'clave-privada',
    label: 'Archivo de clave/certificado privado',
    test: (base) => /\.(?:pem|key|p12|pfx)$/i.test(base),
    reason: 'Archivo de clave criptográfica o certificado privado.',
  },
  {
    ruleId: 'cloud-credentials-file',
    type: 'credenciales-json',
    label: 'Credenciales de nube JSON',
    test: (base) => /^(?:credentials\.json|service-account[^/]*\.json)$/i.test(base),
    reason: 'Archivo de credenciales o cuenta de servicio en formato JSON.',
  },
  {
    ruleId: 'npmrc-config',
    type: 'archivo-npmrc',
    label: 'Configuración .npmrc',
    test: (base) => /^\.npmrc$/i.test(base),
    reason: 'Archivo .npmrc que suele contener tokens de autenticación de npm.',
  },
  {
    ruleId: 'secrets-manifest',
    type: 'archivo-secretos',
    label: 'Archivo de secretos',
    test: (base) => /^secrets\.(?:ya?ml|json)$/i.test(base),
    reason: 'Manifiesto explícito de secretos guardado en el repositorio.',
  },
]);

/**
 * Inspect a committed file path for sensitive filename patterns.
 * Excludes safe templates like .env.example, .env.sample, .env.template, .env.dist and *.pub keys.
 * @param {string} filePath
 */
export function scanSensitiveFilename(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) return null;
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  const base = normalized.split('/').pop() || '';
  if (!base) return null;

  for (const rule of SENSITIVE_FILE_RULES) {
    if (rule.test(base)) {
      return {
        ruleId: rule.ruleId,
        type: rule.type,
        label: rule.label,
        filePath: normalized,
        reason: rule.reason,
      };
    }
  }
  return null;
}

/**
 * Hard security assertion: throws if any known secret or detectable secret pattern
 * survived serialization. Error messages NEVER include the raw secret value.
 * @param {string} serializedText
 * @param {string[]} [knownSecrets]
 * @returns {true}
 */
export function assertNoRawSecrets(serializedText, knownSecrets = []) {
  const haystack = typeof serializedText === 'string' ? serializedText : JSON.stringify(serializedText ?? '');

  if (Array.isArray(knownSecrets)) {
    for (let i = 0; i < knownSecrets.length; i += 1) {
      const secret = knownSecrets[i];
      if (typeof secret === 'string' && secret.length >= 4 && haystack.includes(secret)) {
        throw new Error(
          `SECURITY VIOLATION: Raw secret #${i + 1} (${secret.length} chars) leaked into serialized output.`,
        );
      }
    }
  }

  const remaining = scanSecretsInText(haystack, null);
  if (remaining.length > 0) {
    const ruleIds = [...new Set(remaining.map((f) => f.ruleId))].join(', ');
    throw new Error(
      `SECURITY VIOLATION: ${remaining.length} unredacted secret pattern(s) detected in output (${ruleIds}).`,
    );
  }

  return true;
}
