/**
 * Zero-leak secret detection and redaction engine for «Coal & Commits».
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
  if (s.includes('REDACTED') || s.includes('CENSURADO')) return true;
  if (PLACEHOLDER_RE.test(s)) return true;
  if (/^(?:true|false|null|undefined|none|process\.env\.[A-Za-z0-9_]+|\$[A-Za-z_][A-Za-z0-9_]*|\$\{[A-Za-z0-9_.:-]+\}?)$/i.test(s)) {
    return true;
  }
  if (/^(.)\1{5,}$/.test(s)) return true;
  return false;
}

export function formatRedactionMask(type, length) {
  const safeLen = Math.max(1, Number(length) || 1);
  return `[REDACTED · ${type} · ${safeLen} chars]`;
}

/**
 * Ordered high-confidence secret detection rules (most specific first).
 * Each rule specifies `captureGroup` (0 for full match, 1 for inner secret capture).
 */
export const SECRET_RULES = Object.freeze([
  Object.freeze({
    id: 'private-key-pem',
    type: 'pem-private-key',
    label: 'PEM Private Key',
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
    label: 'GitHub Token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'google-api-key',
    type: 'google-api-key',
    label: 'Google/Firebase API Key',
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'jwt-token',
    type: 'jwt-token',
    label: 'JWT Token',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'bearer-token',
    type: 'bearer-token',
    label: 'Bearer Token',
    pattern: /\bBearer\s+([A-Za-z0-9._~+/=-]{20,})/g,
    captureGroup: 1,
    ignorePlaceholders: true,
    multiline: false,
  }),
  Object.freeze({
    id: 'stripe-secret-key',
    type: 'stripe-key',
    label: 'Stripe Secret Key',
    pattern: /\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'openai-key',
    type: 'ai-api-key',
    label: 'OpenAI/Anthropic API Key',
    pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'slack-token',
    type: 'slack-token',
    label: 'Slack Token',
    pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
    captureGroup: 0,
    ignorePlaceholders: false,
    multiline: false,
  }),
  Object.freeze({
    id: 'database-url-password',
    type: 'db-password',
    label: 'Database URL Password',
    pattern: /(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s'"`]+:([^@\s'"`]{4,})@/gi,
    captureGroup: 1,
    ignorePlaceholders: true,
    multiline: false,
  }),
  Object.freeze({
    id: 'hardcoded-secret',
    type: 'hardcoded-secret',
    label: 'Hardcoded Secret',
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

// ---------------------------------------------------------------------------
// Strict mode: decides whether a match deserves a Vault exhibit.
// Redaction stays broad (masking ordinary code costs nothing), but an accusation
// needs a value that looks like a real, still usable credential.
// ---------------------------------------------------------------------------

const TEST_PATH_RE =
  /(?:^|\/)(?:tests?|__tests__|specs?|fixtures?|__fixtures__|mocks?|__mocks__|testdata|examples?|samples?|seed(?:er)?s?|e2e|cypress)\/|\.(?:test|spec|fixture|mock|stories)\.[a-z]+$|(?:^|\/)(?:test|seed)_[^/]+\.[a-z]+$|_test\.[a-z]+$|(?:^|\/)\.env\.(?:example|sample|template|dist|defaults|schema)$/i;
const CONFIG_PATH_RE =
  /(?:^|\/)(?:\.env[^/]*|dockerfile[^/]*|[^/.]+)$|\.(?:ya?ml|toml|ini|cfg|conf|properties|json|http|rest|sh|env|tfvars)$/i;
const FIXTURE_MARK_RE = /example|sample|demo|dummy|fake|mock|test|x{4,}|0{6,}|123456|abcdef/i;
const WEAK_VALUE_RE =
  /pass(?:word|wd)?|contrase|secret|token|clave|example|sample|demo|dummy|fake|mock|test|local|default|admin|change|your|placeholder|qwerty|1234|abcd|x{4,}/i;

function shannonEntropy(value) {
  const counts = new Map();
  for (const ch of value) counts.set(ch, (counts.get(ch) || 0) + 1);
  let bits = 0;
  for (const n of counts.values()) {
    const p = n / value.length;
    bits -= p * Math.log2(p);
  }
  return bits;
}

function looksLikeStrongLiteral(value) {
  return (
    value.length >= 10 &&
    !/[\s(){}<>$]/.test(value) &&
    !/^(?:https?:|\.{0,2}\/)/i.test(value) &&
    /[a-z]/i.test(value) &&
    /\d/.test(value) &&
    !WEAK_VALUE_RE.test(value) &&
    shannonEntropy(value) >= 3
  );
}

function isDeadOrSampleJwt(value) {
  try {
    const payload = JSON.parse(Buffer.from(value.split('.')[1], 'base64url').toString('utf8'));
    if (payload?.sub === '1234567890') return true;
    return Number.isFinite(payload?.exp) && payload.exp * 1000 < Date.now();
  } catch {
    return true;
  }
}

function hasPlausibleKeyBody(value) {
  const body = value
    .split(/\r?\n/)
    .map((line) => line.replace(/^\+/, '').trim())
    .filter((line) => line && !line.startsWith('-----') && !line.includes(':'))
    .join('');
  // DER sequences start with "M" in base64; OpenSSH keys start with "b3BlbnNzaC1rZXk".
  return body.length >= 60 && /^(?:M[A-Za-z0-9+/]{2}|b3BlbnNzaC1rZXk)/.test(body);
}

function isCredibleSecret(rule, span, match, text, filePath) {
  const { value } = span;
  const inTests = Boolean(filePath && TEST_PATH_RE.test(filePath));

  switch (rule.id) {
    case 'private-key-pem':
      return hasPlausibleKeyBody(value) && !(inTests && FIXTURE_MARK_RE.test(value));
    case 'jwt-token':
      return !inTests && !isDeadOrSampleJwt(value);
    case 'bearer-token':
      return !inTests && looksLikeStrongLiteral(value);
    case 'database-url-password': {
      const host = text.slice(span.end + 1, span.end + 40);
      return (
        !inTests &&
        !/^(?:localhost|127\.0\.0\.1|\[?::1|db|postgres|mysql|mongo|redis|host)\b(?!\.)/i.test(host) &&
        !/[${}<>\s]/.test(value) &&
        !WEAK_VALUE_RE.test(value)
      );
    }
    case 'hardcoded-secret': {
      if (inTests) return false;
      const quoted = match[1] !== undefined;
      // An unquoted value in source code is an expression such as generateToken(user).
      if (!quoted && filePath && !CONFIG_PATH_RE.test(filePath)) return false;
      return looksLikeStrongLiteral(value);
    }
    default: {
      // Provider formats (AWS, GitHub, Stripe, Google, OpenAI/Anthropic, Slack).
      const body = value.replace(/^(?:AKIA|AIza|gh[pousr]_|github_pat_|sk_(?:live|test)_|sk-|xox[baprs]-)/, '');
      if (/EXAMPLE(?:KEY)?$/.test(body) || shannonEntropy(body) < 2.5) return false;
      return !(inTests && FIXTURE_MARK_RE.test(body));
    }
  }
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
 * @param {{ strict?: boolean }} [options] `strict` keeps only credible credentials (Vault exhibits).
 */
export function scanSecretsInText(text, filePath = null, { strict = false } = {}) {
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
      if (strict && !isCredibleSecret(rule, span, match, text, filePath)) continue;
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
    type: 'env-file',
    label: 'Environment File',
    test: (base) => /^\.env(?:\.[^/]+)?$/i.test(base) && !SAFE_ENV_TEMPLATE_RE.test(base),
    reason: 'Environment file (.env) that may contain live secrets.',
  },
  {
    ruleId: 'ssh-private-key',
    type: 'ssh-private-key',
    label: 'SSH Private Key',
    test: (base) => /^id_(?:rsa|ed25519|dsa|ecdsa)$/i.test(base) && !PUBLIC_SSH_KEY_RE.test(base),
    reason: 'Private SSH key committed inside the repository.',
  },
  {
    ruleId: 'private-key-file',
    type: 'private-key-file',
    label: 'Private Key/Certificate File',
    test: (base) => /\.(?:pem|key|p12|pfx)$/i.test(base),
    reason: 'Cryptographic private key or certificate file.',
  },
  {
    ruleId: 'cloud-credentials-file',
    type: 'cloud-credentials-json',
    label: 'Cloud Credentials JSON',
    test: (base) => /^(?:credentials\.json|service-account[^/]*\.json)$/i.test(base),
    reason: 'Cloud credentials or service-account JSON manifest.',
  },
  {
    ruleId: 'npmrc-config',
    type: 'npmrc-file',
    label: '.npmrc Config File',
    test: (base) => /^\.npmrc$/i.test(base),
    reason: '.npmrc configuration file that frequently holds npm auth tokens.',
  },
  {
    ruleId: 'secrets-manifest',
    type: 'secrets-manifest',
    label: 'Secrets Manifest',
    test: (base) => /^secrets\.(?:ya?ml|json)$/i.test(base),
    reason: 'Explicit secrets manifest checked into the repository.',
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

const SENSITIVE_ENV_NAME_RE =
  /SECRET|TOKEN|PASS(?:WORD|WD)?|PWD|CREDENTIAL|PRIVATE|API_?KEY|ACCESS_?KEY|AUTH|DSN|(?:DATABASE|DB|MONGO\w*|REDIS|POSTGRES\w*|MYSQL)_UR[IL]/i;

/**
 * Decide whether a committed `.env` holds anything worth sealing. A file with only a port or a
 * LAN address is untidy, and calling it a leaked credential would be a false alarm. When GitHub
 * sends no patch the content is unknown, so the file stays suspicious.
 */
export function envFileHoldsSecrets(addedText) {
  if (typeof addedText !== 'string' || !addedText.trim()) return true;
  return addedText.split(/\r?\n/).some((line) => {
    const m = line.match(/^\+?\s*(?:export\s+)?([A-Za-z_][\w.]*)\s*=\s*["']?([^"'\r\n]*)/);
    if (!m) return false;
    const [, name, raw] = m;
    const value = raw.trim();
    if (!value || isPlaceholder(value)) return false;
    if (/:\/\/[^\s/@:]*:[^\s/@]+@/.test(value)) return true;
    // Bundlers ship these to every browser, so they are public by definition.
    if (/^(?:NEXT_PUBLIC|EXPO_PUBLIC|VITE|REACT_APP|PUBLIC)_/i.test(name)) return false;
    if (/^(?:https?:\/\/|\d+$|true$|false$|localhost)/i.test(value)) return false;
    return SENSITIVE_ENV_NAME_RE.test(name);
  });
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

  // Check every decoded string on its own. Scanning the serialized JSON confused a mask cut
  // short, or an escaped newline, with a live secret and blocked safe rounds.
  const remaining = [];
  const visit = (value, key) => {
    if (typeof value === 'string') {
      remaining.push(...scanSecretsInText(value, null));
      if (key && !/['"\r\n]/.test(value)) {
        remaining.push(...scanSecretsInText(`${key}="${value}"`, null));
      }
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) visit(v, Array.isArray(value) ? '' : k);
    }
  };
  let parsed = haystack;
  try {
    parsed = JSON.parse(haystack);
  } catch {
    // Not JSON: scan the raw text as a single string.
  }
  visit(parsed, '');
  if (remaining.length > 0) {
    const ruleIds = [...new Set(remaining.map((f) => f.ruleId))].join(', ');
    throw new Error(
      `SECURITY VIOLATION: ${remaining.length} unredacted secret pattern(s) detected in output (${ruleIds}).`,
    );
  }

  return true;
}
