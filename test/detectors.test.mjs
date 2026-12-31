import test from 'node:test';
import assert from 'node:assert/strict';

import { VALID_WING_IDS, SEVERITY_RANK } from '../lib/schema.mjs';
import {
  SECRET_RULES,
  scanSecretsInText,
  scanSensitiveFilename,
  redactText,
  assertNoRawSecrets,
} from '../lib/redact.mjs';
import { buildLesson } from '../lib/lessons.mjs';
import { composeAudioguide } from '../lib/audioguide.mjs';
import {
  detectExhibitsForRepo,
  curateMuseumExhibits,
  createVaultSeal,
  extractPrivateVaultRecords,
} from '../lib/detectors.mjs';

// Construct synthetic test secrets via concatenation so no literal scanner misreads fixtures
const FAKE_AWS_KEY = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');
const FAKE_GH_TOKEN = ['ghp_', 'AbCdEf1234567890GhIjKlMnOpQr'].join('');
const FAKE_GH_PAT = ['github_pat_', '11ABCDEFG0123456789_zyxwvutsrqponmlkj'].join('');
const FAKE_GHO_TOKEN = ['gho_', 'ZzYyXx9876543210WwVvUuTtSsRr'].join('');
const FAKE_STRIPE_KEY = ['sk_live_', '51H8x9AbCdEfGhIjKlMnOpQr'].join('');
const FAKE_OPENAI_KEY = ['sk-', 'proj_9a8b7c6d5e4f3a2b1c0d9e8f7a6b'].join('');
const FAKE_SLACK_TOKEN = ['xoxb-', '123456789012-987654321098-AbCdEfGhIj'].join('');
const FAKE_PEM_BODY = 'MIIEowIBAAKCAQEAv8SyntheticKeyPayload000000000000000000000000';
const FAKE_PEM = [
  '-----BEGIN RSA PRIVATE KEY-----',
  FAKE_PEM_BODY,
  '-----END RSA PRIVATE KEY-----',
].join('\n');
const FAKE_DB_PASS = 'Sup3rS3cr3tDbP4ss!';
const FAKE_DB_URL = `postgres://prod_admin:${FAKE_DB_PASS}@db.prod.internal:5432/payments`;
const FAKE_HARDCODED = 'ultra_secret_signing_987654321';

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function assertValidExhibitContract(exhibit) {
  assert.equal(typeof exhibit.id, 'string');
  assert.ok(exhibit.id.length > 5);
  assert.match(exhibit.catalogNumber, /^CAT-\d{2,}$/);
  assert.ok(VALID_WING_IDS.includes(exhibit.wing), `Invalid wing: ${exhibit.wing}`);
  assert.equal(typeof exhibit.title, 'string');
  assert.ok(exhibit.title.length >= 6);
  assert.equal(typeof exhibit.subtitle, 'string');
  assert.ok(['critica', 'alta', 'media', 'baja'].includes(exhibit.severity));
  assert.equal(typeof exhibit.shameScore, 'number');
  assert.ok(exhibit.shameScore >= 1 && exhibit.shameScore <= 100);
  assert.equal(typeof exhibit.curatorNote, 'string');
  assert.ok(exhibit.curatorNote.length >= 40);

  // Evidence contract
  assert.ok(exhibit.evidence && typeof exhibit.evidence === 'object');
  assert.equal(typeof exhibit.evidence.repo, 'string');
  assert.equal(typeof exhibit.evidence.sha, 'string');
  assert.equal(typeof exhibit.evidence.shortSha, 'string');
  assert.equal(typeof exhibit.evidence.author, 'string');
  if (exhibit.wing === 'boveda-censurada') {
    // Nothing on a Vault label may lead to the commit
    assert.equal(exhibit.evidence.repo, 'Sealed');
    assert.equal(exhibit.evidence.author, 'Sealed');
    assert.equal(exhibit.evidence.date, null);
    assert.equal(exhibit.evidence.localTime, null);
    assert.deepEqual(exhibit.evidence.files, []);
  } else {
    assert.equal(typeof exhibit.evidence.date, 'string');
  }
  assert.equal(typeof exhibit.evidence.subject, 'string');
  assert.ok(Array.isArray(exhibit.evidence.files));
  assert.equal(typeof exhibit.evidence.excerpt, 'string');
  assert.ok(Array.isArray(exhibit.evidence.relatedCommits));
  assert.equal(typeof exhibit.evidence.redacted, 'boolean');

  // Metrics contract
  assert.ok(exhibit.metrics && typeof exhibit.metrics === 'object');

  // Audioguide contract
  assert.ok(exhibit.audioguide && typeof exhibit.audioguide === 'object');
  assert.equal(exhibit.audioguide.language, 'en');
  assert.equal(exhibit.audioguide.voiceHint, 'aura-2-thalia-en');
  assert.equal(exhibit.audioguide.file, null);
  assert.equal(exhibit.audioguide.mode, 'transcript-webspeech');
  assert.ok(!exhibit.audioguide.script.includes('[REDACTED'), 'Audioguide script must never speak raw [REDACTED] tags');
  assert.ok(!exhibit.audioguide.script.includes('[CENSURADO'), 'Audioguide script must never speak raw [CENSURADO] tags');
  assert.ok(
    exhibit.audioguide.estimatedSeconds >= 17 && exhibit.audioguide.estimatedSeconds <= 24,
    `Expected estimatedSeconds in 17..24, got ${exhibit.audioguide.estimatedSeconds} for ${exhibit.wing}`,
  );
  const words = countWords(exhibit.audioguide.script);
  assert.ok(
    words >= 45 && words <= 68,
    `Expected audioguide word count in 45..68, got ${words} for ${exhibit.wing}: "${exhibit.audioguide.script}"`,
  );

  // Lesson contract
  assert.ok(exhibit.lesson && typeof exhibit.lesson === 'object');
  assert.ok(exhibit.lesson.title.length >= 8);
  assert.ok(exhibit.lesson.summary.length >= 20);
  assert.ok(exhibit.lesson.whyItMatters.length >= 20);
  assert.ok(Array.isArray(exhibit.lesson.targets) && exhibit.lesson.targets.length >= 1);
  assert.ok(Array.isArray(exhibit.lesson.commands) && exhibit.lesson.commands.length >= 1);
  assert.ok(Array.isArray(exhibit.lesson.checklist) && exhibit.lesson.checklist.length >= 3);
  for (const item of exhibit.lesson.checklist) {
    assert.equal(typeof item.id, 'string');
    assert.equal(typeof item.text, 'string');
    assert.ok(item.text.length >= 10);
  }
  assert.ok(exhibit.lesson.guardrail.length >= 15);

  // Tags
  assert.ok(Array.isArray(exhibit.tags) && exhibit.tags.length >= 2);
}

// ---------------------------------------------------------------------------
// 1. Secret redaction & zero-leak invariants (lib/redact.mjs)
// ---------------------------------------------------------------------------

test('redact: detects and masks all high-confidence secret types without leaking raw values', () => {
  assert.ok(Array.isArray(SECRET_RULES) && SECRET_RULES.length >= 8);

  const sample = [
    `AWS_ACCESS_KEY_ID=${FAKE_AWS_KEY}`,
    `GITHUB_TOKEN=${FAKE_GH_TOKEN}`,
    `GH_PAT=${FAKE_GH_PAT}`,
    `GH_OAUTH=${FAKE_GHO_TOKEN}`,
    `STRIPE_KEY=${FAKE_STRIPE_KEY}`,
    `OPENAI_API_KEY=${FAKE_OPENAI_KEY}`,
    `SLACK_BOT_TOKEN=${FAKE_SLACK_TOKEN}`,
    FAKE_PEM,
    `DATABASE_URL="${FAKE_DB_URL}"`,
    `const api_key = "${FAKE_HARDCODED}";`,
  ].join('\n');

  const knownSecrets = [
    FAKE_AWS_KEY,
    FAKE_GH_TOKEN,
    FAKE_GH_PAT,
    FAKE_GHO_TOKEN,
    FAKE_STRIPE_KEY,
    FAKE_OPENAI_KEY,
    FAKE_SLACK_TOKEN,
    FAKE_PEM_BODY,
    FAKE_DB_PASS,
    FAKE_HARDCODED,
  ];

  const findings = scanSecretsInText(sample, 'config/prod.env');
  assert.ok(findings.length >= 10, `Expected >= 10 findings, got ${findings.length}`);

  // Findings themselves must NEVER contain any raw secret
  const serializedFindings = JSON.stringify(findings);
  assertNoRawSecrets(serializedFindings, knownSecrets);
  for (const f of findings) {
    assert.match(f.mask, /^\[REDACTED · .+ · \d+ chars\]$/);
    assert.equal(f.filePath, 'config/prod.env');
  }

  // redactText must scrub every single secret
  const redacted = redactText(sample);
  assertNoRawSecrets(redacted, knownSecrets);
  assert.match(redacted, /\[REDACTED · /);
  assert.ok(redacted.includes('postgres://prod_admin:[REDACTED · '));
});

test('redact: ignores obvious placeholders and safe filenames', () => {
  const safeText = [
    'const api_key = "changeme";',
    'const password = "your_api_key";',
    'const secret = "placeholder_value";',
    'const token = "example_token_here";',
    'const passwd = "xxxxxxxxxxxx";',
    'const api_key2 = "************";',
    'const cached = "[REDACTED · github-token · 32 chars]";',
    'const cachedEs = "[CENSURADO · github-token · 32 caracteres]";',
  ].join('\n');

  const findings = scanSecretsInText(safeText, 'src/config.mjs');
  assert.equal(findings.length, 0);
  assert.equal(redactText(safeText), safeText);

  // Sensitive filenames positive
  const badFiles = [
    '.env',
    '.env.local',
    '.env.production',
    '.env.prod',
    'ssh/id_rsa',
    'keys/id_ed25519',
    'certs/server.pem',
    'tls/private.key',
    'credentials.json',
    'gcp/service-account-prod.json',
    '.npmrc',
    'config/secrets.yml',
    'secrets.json',
  ];
  for (const filePath of badFiles) {
    const res = scanSensitiveFilename(filePath);
    assert.ok(res, `Expected ${filePath} to be flagged as sensitive`);
  }

  // Safe filenames negative
  const safeFiles = [
    '.env.example',
    '.env.sample',
    '.env.template',
    '.env.dist',
    'ssh/id_rsa.pub',
    'ssh/id_ed25519.pub',
    'src/index.mjs',
    'README.md',
  ];
  for (const filePath of safeFiles) {
    const res = scanSensitiveFilename(filePath);
    assert.equal(res, null, `Expected ${filePath} to be safe`);
  }
});

test('redact: assertNoRawSecrets throws without exposing the raw secret in the error message', () => {
  let caught = null;
  try {
    assertNoRawSecrets(`leaked=${FAKE_GH_TOKEN}`, [FAKE_GH_TOKEN]);
  } catch (err) {
    caught = err;
  }
  assert.ok(caught instanceof Error);
  assert.ok(!caught.message.includes(FAKE_GH_TOKEN), 'Error message must never echo raw secret');

  // Also catches pattern leaks even when knownSecrets is omitted
  assert.throws(() => assertNoRawSecrets(`key=${FAKE_AWS_KEY}`));
});

// ---------------------------------------------------------------------------
// 2. Wing I: gran-commit-unico
// ---------------------------------------------------------------------------

test('detector gran-commit-unico: catches massive vague commits and ignores merges or clear Conventional Commits', () => {
  const repoRecord = {
    repo: 'acme/storefront',
    commits: [
      {
        sha: '1111111111111111111111111111111111111111',
        author: 'ana',
        date: '2026-10-10T14:20:00-03:00',
        message: 'update',
        additions: 480,
        deletions: 190,
        files: Array.from({ length: 12 }, (_, i) => ({
          path: `src/module-${i}.mjs`,
          status: 'modified',
          additions: 40,
          deletions: 15,
        })),
      },
      {
        sha: '2222222222222222222222222222222222222222',
        author: 'ana',
        date: '2026-10-11T15:00:00-03:00',
        message: 'wip',
        additions: 140,
        deletions: 40,
        files: Array.from({ length: 5 }, (_, i) => ({
          path: `src/cart-${i}.mjs`,
          status: 'modified',
          additions: 28,
          deletions: 8,
        })),
      },
      // Negative 1: Merge commit
      {
        sha: '3333333333333333333333333333333333333333',
        author: 'ana',
        date: '2026-10-12T16:00:00-03:00',
        message: 'Merge branch "main" into feature/checkout',
        isMerge: true,
        additions: 900,
        deletions: 400,
        files: Array.from({ length: 20 }, (_, i) => ({
          path: `src/merged-${i}.mjs`,
          status: 'modified',
          additions: 45,
          deletions: 20,
        })),
      },
      // Negative 2: Big commit with clear Conventional Commit message
      {
        sha: '4444444444444444444444444444444444444444',
        author: 'ana',
        date: '2026-10-13T11:00:00-03:00',
        message: 'feat(checkout): migrate invoice pipeline to idempotent ledger entries',
        additions: 600,
        deletions: 200,
        files: Array.from({ length: 10 }, (_, i) => ({
          path: `src/ledger-${i}.mjs`,
          status: 'modified',
          additions: 60,
          deletions: 20,
        })),
      },
      // Negative 3: Tiny vague commit
      {
        sha: '5555555555555555555555555555555555555555',
        author: 'ana',
        date: '2026-10-14T11:00:00-03:00',
        message: 'wip',
        additions: 12,
        deletions: 3,
        files: [{ path: 'src/small.mjs', status: 'modified', additions: 12, deletions: 3 }],
      },
    ],
  };

  const exhibits = detectExhibitsForRepo(repoRecord).filter((e) => e.wing === 'gran-commit-unico');
  assert.equal(exhibits.length, 2);
  const shas = exhibits.map((e) => e.evidence.sha);
  assert.ok(shas.includes('1111111111111111111111111111111111111111'));
  assert.ok(shas.includes('2222222222222222222222222222222222222222'));
  assert.ok(!shas.includes('3333333333333333333333333333333333333333'));
  assert.ok(!shas.includes('4444444444444444444444444444444444444444'));
  assert.ok(!shas.includes('5555555555555555555555555555555555555555'));

  for (const ex of exhibits) {
    assertValidExhibitContract(ex);
    assert.ok(ex.metrics.filesChanged >= 5);
    assert.ok(ex.metrics.totalLines >= 180);
  }
});

// ---------------------------------------------------------------------------
// 3. Wing II: fix-eterno
// ---------------------------------------------------------------------------

test('detector fix-eterno: detects streaks >= 3 with full SHA trail, elapsed minutes, and thrashed files', () => {
  const repoRecord = {
    repo: 'acme/checkout',
    commits: [
      {
        sha: 'a000001000000000000000000000000000000001',
        author: 'northpole',
        date: '2026-10-15T14:00:00-03:00',
        message: 'fix',
        files: [{ path: 'src/pay.mjs', status: 'modified', additions: 4, deletions: 2 }],
      },
      {
        sha: 'a000002000000000000000000000000000000002',
        author: 'northpole',
        date: '2026-10-15T14:12:00-03:00',
        message: 'fix2 typo',
        files: [{ path: 'src/pay.mjs', status: 'modified', additions: 1, deletions: 1 }],
      },
      {
        sha: 'a000003000000000000000000000000000000003',
        author: 'northpole',
        date: '2026-10-15T14:27:00-03:00',
        message: 'ahora sí pls',
        files: [{ path: 'src/pay.mjs', status: 'modified', additions: 3, deletions: 3 }],
      },
      {
        sha: 'a000004000000000000000000000000000000004',
        author: 'northpole',
        date: '2026-10-15T14:45:00-03:00',
        message: 'ups remove console.log',
        files: [
          { path: 'src/pay.mjs', status: 'modified', additions: 0, deletions: 2 },
          { path: 'src/utils.mjs', status: 'modified', additions: 1, deletions: 1 },
        ],
      },
      // Break streak with normal commit
      {
        sha: 'a000005000000000000000000000000000000005',
        author: 'northpole',
        date: '2026-10-16T10:00:00-03:00',
        message: 'feat(receipts): generate structured PDF receipts for completed orders',
        files: [{ path: 'src/receipt.mjs', status: 'added', additions: 60, deletions: 0 }],
      },
      // Negative: only 2 fix commits
      {
        sha: 'a000006000000000000000000000000000000006',
        author: 'northpole',
        date: '2026-10-17T10:00:00-03:00',
        message: 'fix typo',
        files: [{ path: 'README.md', status: 'modified', additions: 1, deletions: 1 }],
      },
      {
        sha: 'a000007000000000000000000000000000000007',
        author: 'northpole',
        date: '2026-10-17T10:05:00-03:00',
        message: 'fix again',
        files: [{ path: 'README.md', status: 'modified', additions: 1, deletions: 1 }],
      },
    ],
  };

  const exhibits = detectExhibitsForRepo(repoRecord).filter((e) => e.wing === 'fix-eterno');
  assert.equal(exhibits.length, 1);
  const ex = exhibits[0];
  assertValidExhibitContract(ex);
  assert.equal(ex.metrics.streakLength, 4);
  assert.equal(ex.metrics.elapsedMinutes, 45);
  assert.equal(ex.evidence.relatedCommits.length, 4);
  assert.ok(ex.evidence.files.includes('src/pay.mjs'));

  // Also verify identical detection when commits arrive newest-first (as returned by GitHub API / git log)
  const reversed = detectExhibitsForRepo({
    ...repoRecord,
    commits: [...repoRecord.commits].reverse(),
  }).filter((e) => e.wing === 'fix-eterno');
  assert.equal(reversed.length, 1);
  assert.equal(reversed[0].metrics.streakLength, 4);
  assert.equal(reversed[0].metrics.elapsedMinutes, 45);
});

// ---------------------------------------------------------------------------
// 4. Wing III: archivo-inmortal
// ---------------------------------------------------------------------------

test('detector archivo-inmortal: detects haunted filenames and sibling clusters while ignoring safe paths', () => {
  const repoRecord = {
    repo: 'acme/legacy-erp',
    commits: [
      {
        sha: 'b000001000000000000000000000000000000001',
        author: 'luis',
        date: '2026-09-01T12:00:00-03:00',
        message: 'feat(billing): add initial invoice calculator',
        files: [
          { path: 'src/billing/invoice.js', status: 'added', additions: 40, deletions: 0 },
          { path: 'src/api/v2/users.js', status: 'added', additions: 20, deletions: 0 },
        ],
      },
      {
        sha: 'b000002000000000000000000000000000000002',
        author: 'luis',
        date: '2026-09-02T15:00:00-03:00',
        message: 'chore: keep previous billing copies',
        files: [
          { path: 'src/billing/invoice_old.js', status: 'added', additions: 40, deletions: 0 },
          { path: 'src/billing/invoice_final_final_v2.js', status: 'added', additions: 42, deletions: 0 },
          { path: 'docs/report_copia.sql', status: 'added', additions: 10, deletions: 0 },
        ],
      },
      // Negative: deleted haunted file should not accuse cleanup commit
      {
        sha: 'b000003000000000000000000000000000000003',
        author: 'luis',
        date: '2026-09-03T15:00:00-03:00',
        message: 'chore: remove temporary backup',
        files: [
          { path: 'old/unused_backup.txt', status: 'removed', additions: 0, deletions: 5 },
        ],
      },
    ],
  };

  const exhibits = detectExhibitsForRepo(repoRecord).filter((e) => e.wing === 'archivo-inmortal');
  assert.ok(exhibits.length >= 1);
  const allFiles = exhibits.flatMap((e) => e.evidence.files);
  assert.ok(allFiles.includes('src/billing/invoice_final_final_v2.js'));
  assert.ok(allFiles.includes('src/billing/invoice_old.js'));
  assert.ok(!allFiles.includes('src/api/v2/users.js'));
  assert.ok(!allFiles.includes('old/unused_backup.txt'));

  const billingExhibit = exhibits.find((e) =>
    e.evidence.files.includes('src/billing/invoice_final_final_v2.js'),
  );
  assertValidExhibitContract(billingExhibit);
  assert.ok(billingExhibit.metrics.siblingClusterSize >= 3);
});

// ---------------------------------------------------------------------------
// 5. Wing IV: madrugada-panico (timezone-preserving)
// ---------------------------------------------------------------------------

test('detector madrugada-panico: preserves author local clock across timezones and exact 01:00-05:30 bounds', () => {
  const repoRecord = {
    repo: 'acme/oncall',
    commits: [
      // Positive 1: 03:42 local (-03:00) -> 06:42 UTC (MUST match!)
      {
        sha: 'c000001000000000000000000000000000000001',
        author: 'sara',
        date: '2026-11-14T03:42:18-03:00',
        message: 'urgente prod se rompió por dios ayuda',
        files: [{ path: 'src/worker.mjs', status: 'modified', additions: 25, deletions: 10 }],
      },
      // Positive 2: exact lower boundary 01:00
      {
        sha: 'c000002000000000000000000000000000000002',
        author: 'sara',
        date: '2026-11-15T01:00:00+02:00',
        message: 'hotfix cache timeout',
        files: [{ path: 'src/cache.mjs', status: 'modified', additions: 8, deletions: 2 }],
      },
      // Positive 3: exact upper boundary 05:30
      {
        sha: 'c000003000000000000000000000000000000003',
        author: 'sara',
        date: '2026-11-16T05:30:00-05:00',
        message: 'deploy before sunrise',
        files: [{ path: 'src/boot.mjs', status: 'modified', additions: 5, deletions: 1 }],
      },
      // Negative 1: 22:42 local (-05:00) -> 03:42 UTC (MUST NOT match!)
      {
        sha: 'c000004000000000000000000000000000000004',
        author: 'sara',
        date: '2026-11-14T22:42:18-05:00',
        message: 'urgente prod hotfix',
        files: [{ path: 'src/night.mjs', status: 'modified', additions: 10, deletions: 4 }],
      },
      // Negative 2: 00:59 local
      {
        sha: 'c000005000000000000000000000000000000005',
        author: 'sara',
        date: '2026-11-15T00:59:59-03:00',
        message: 'still technically before 1am',
        files: [{ path: 'src/early.mjs', status: 'modified', additions: 3, deletions: 1 }],
      },
      // Negative 3: 05:31 local
      {
        sha: 'c000006000000000000000000000000000000006',
        author: 'sara',
        date: '2026-11-16T05:31:00-03:00',
        message: 'early bird commit',
        files: [{ path: 'src/morning.mjs', status: 'modified', additions: 3, deletions: 1 }],
      },
    ],
  };

  const exhibits = detectExhibitsForRepo(repoRecord).filter((e) => e.wing === 'madrugada-panico');
  assert.equal(exhibits.length, 3);
  const bySha = Object.fromEntries(exhibits.map((e) => [e.evidence.sha, e]));
  assert.ok(bySha['c000001000000000000000000000000000000001']);
  assert.equal(bySha['c000001000000000000000000000000000000001'].evidence.localTime, '03:42');
  assert.ok(bySha['c000002000000000000000000000000000000002']);
  assert.ok(bySha['c000003000000000000000000000000000000003']);
  assert.equal(bySha['c000004000000000000000000000000000000004'], undefined);
  assert.equal(bySha['c000005000000000000000000000000000000005'], undefined);
  assert.equal(bySha['c000006000000000000000000000000000000006'], undefined);

  // Peak + panic keywords should outrank non-peak commit
  assert.ok(
    bySha['c000001000000000000000000000000000000001'].shameScore >
      bySha['c000003000000000000000000000000000000003'].shameScore,
  );
  for (const ex of exhibits) {
    assertValidExhibitContract(ex);
  }
});

// ---------------------------------------------------------------------------
// 6. Wing V: borrar-y-pegar (Patterns A, B, and C)
// ---------------------------------------------------------------------------

test('detector borrar-y-pegar: detects revert-of-revert (A), delete+re-add file (B), and mass delete+re-add (C)', () => {
  const repoRecord = {
    repo: 'acme/pendulum',
    commits: [
      // Pattern A: Revert then Revert of Revert (including escaped inner quotes)
      {
        sha: 'd000001000000000000000000000000000000001',
        author: 'nico',
        date: '2026-10-01T11:00:00-03:00',
        message: 'Revert "feat: switch search engine"',
        files: [{ path: 'src/search.mjs', status: 'modified', additions: 10, deletions: 40 }],
      },
      {
        sha: 'd000002000000000000000000000000000000002',
        author: 'nico',
        date: '2026-10-01T11:35:00-03:00',
        message: 'Revert "Revert \\"feat: switch search engine\\""',
        files: [{ path: 'src/search.mjs', status: 'modified', additions: 40, deletions: 10 }],
      },
      // Pattern B: Delete file then re-add file
      {
        sha: 'd000003000000000000000000000000000000003',
        author: 'nico',
        date: '2026-10-02T14:00:00-03:00',
        message: 'chore: delete deprecated pricing rules',
        files: [{ path: 'src/pricing.mjs', status: 'removed', additions: 0, deletions: 80 }],
      },
      {
        sha: 'd000004000000000000000000000000000000004',
        author: 'nico',
        date: '2026-10-02T14:50:00-03:00',
        message: 'chore: restore pricing rules needed by checkout',
        files: [{ path: 'src/pricing.mjs', status: 'added', additions: 80, deletions: 0 }],
      },
      // Pattern C: Massive deletion then massive re-addition within 3 commits on overlapping files
      {
        sha: 'd000005000000000000000000000000000000005',
        author: 'nico',
        date: '2026-10-03T16:00:00-03:00',
        message: 'refactor: strip old templating layer',
        additions: 10,
        deletions: 220,
        files: [{ path: 'src/render.mjs', status: 'modified', additions: 10, deletions: 220 }],
      },
      {
        sha: 'd000006000000000000000000000000000000006',
        author: 'nico',
        date: '2026-10-03T16:15:00-03:00',
        message: 'docs: tweak readme header',
        additions: 2,
        deletions: 1,
        files: [{ path: 'README.md', status: 'modified', additions: 2, deletions: 1 }],
      },
      {
        sha: 'd000007000000000000000000000000000000007',
        author: 'nico',
        date: '2026-10-03T16:40:00-03:00',
        message: 'refactor: bring back templating layer for compatibility',
        additions: 215,
        deletions: 8,
        files: [{ path: 'src/render.mjs', status: 'modified', additions: 215, deletions: 8 }],
      },
      // Negative: normal deletion never restored, plus massive deletion followed by non-overlapping addition
      {
        sha: 'd000008000000000000000000000000000000008',
        author: 'nico',
        date: '2026-10-04T12:00:00-03:00',
        message: 'chore: remove obsolete migration script',
        additions: 0,
        deletions: 180,
        files: [{ path: 'scripts/old-migration.mjs', status: 'removed', additions: 0, deletions: 180 }],
      },
      {
        sha: 'd000009000000000000000000000000000000009',
        author: 'nico',
        date: '2026-10-04T12:20:00-03:00',
        message: 'feat(analytics): add independent event exporter',
        additions: 190,
        deletions: 0,
        files: [{ path: 'src/analytics.mjs', status: 'added', additions: 190, deletions: 0 }],
      },
    ],
  };

  const exhibits = detectExhibitsForRepo(repoRecord).filter((e) => e.wing === 'borrar-y-pegar');
  assert.equal(exhibits.length, 3);
  const patterns = new Set(exhibits.map((e) => e.metrics.pattern));
  assert.ok(patterns.has('revert-de-revert'));
  assert.ok(patterns.has('archivo-resucitado'));
  assert.ok(patterns.has('borrado-y-reagregado-masivo'));

  for (const ex of exhibits) {
    assertValidExhibitContract(ex);
    assert.equal(ex.evidence.relatedCommits.length, 2);
    assert.notEqual(ex.evidence.relatedCommits[0].sha, ex.evidence.relatedCommits[1].sha);
    assert.ok(ex.metrics.elapsedMinutes > 0);
  }
});

// ---------------------------------------------------------------------------
// 7. Wing VI: boveda-censurada & strict zero-leak guarantee across ALL wings
// ---------------------------------------------------------------------------

test('detector boveda-censurada: always critica severity, zero raw secret chars anywhere in JSON output', () => {
  const knownSecrets = [FAKE_AWS_KEY, FAKE_GH_TOKEN, FAKE_STRIPE_KEY, FAKE_DB_PASS, FAKE_PEM_BODY];
  const repoRecord = {
    repo: 'acme/secrets-oops',
    commits: [
      {
        sha: 'e000001000000000000000000000000000000001',
        author: 'carlos',
        date: '2026-11-05T03:15:00-03:00', // Also triggers madrugada-panico!
        message: `hotfix prod deploy using ${FAKE_GH_TOKEN}`,
        files: [
          {
            path: '.env.production',
            status: 'added',
            additions: 4,
            deletions: 0,
            patch: [
              '@@ -0,0 +1,4 @@',
              `+AWS_ACCESS_KEY_ID=${FAKE_AWS_KEY}`,
              `+STRIPE_SECRET=${FAKE_STRIPE_KEY}`,
              `+DATABASE_URL=${FAKE_DB_URL}`,
            ].join('\n'),
          },
          {
            path: 'keys/server.pem',
            status: 'added',
            additions: 3,
            deletions: 0,
            patch: `@@ -0,0 +1,3 @@\n+${FAKE_PEM.split('\n').join('\n+')}`,
          },
        ],
      },
      // Negative 1: safe .env.example with placeholders only
      {
        sha: 'e000002000000000000000000000000000000002',
        author: 'carlos',
        date: '2026-11-06T12:00:00-03:00',
        message: 'docs: add environment variable template',
        files: [
          {
            path: '.env.example',
            status: 'added',
            additions: 2,
            deletions: 0,
            patch: '@@ -0,0 +1,2 @@\n+API_KEY="changeme"\n+DB_PASSWORD="your_api_key"',
          },
        ],
      },
      // Negative 2: cleanup commit that only removes .env.production and deletes a secret line
      {
        sha: 'e000003000000000000000000000000000000003',
        author: 'carlos',
        date: '2026-11-07T12:00:00-03:00',
        message: 'security: remove accidentally committed env file',
        files: [
          {
            path: '.env.production',
            status: 'removed',
            additions: 0,
            deletions: 1,
            patch: `@@ -1,1 +0,0 @@\n-AWS_ACCESS_KEY_ID=${FAKE_AWS_KEY}`,
          },
        ],
      },
    ],
  };

  const allExhibits = detectExhibitsForRepo(repoRecord);
  const vaultExhibits = allExhibits.filter((e) => e.wing === 'boveda-censurada');
  assert.equal(vaultExhibits.length, 1);

  const vault = vaultExhibits[0];
  assertValidExhibitContract(vault);
  assert.equal(vault.severity, 'critica');
  assert.equal(vault.evidence.redacted, true);
  assert.ok(typeof vault.evidence.redactionSummary === 'string' && vault.evidence.redactionSummary.length > 10);
  assert.ok(vault.metrics.secretFindingsCount >= 4);
  assert.ok(vault.metrics.sensitiveFilesCount >= 2);

  // CRITICAL: Every single exhibit (Vault AND non-Vault madrugada-panico!) must have ZERO raw secrets
  // AND Zero-Link Vault Seal invariant: commitUrl === null, opaque VAULT-SEAL-..., zero real 40-char SHA!
  const realVaultSha = 'e000001000000000000000000000000000000001';
  const expectedSeal = createVaultSeal('acme/secrets-oops', realVaultSha);
  assert.match(expectedSeal, /^VAULT-SEAL-[A-F0-9]{8}$/);
  assert.equal(vault.evidence.commitUrl, null, 'Vault exhibit commitUrl MUST ALWAYS be null');
  assert.equal(vault.evidence.sha, expectedSeal);
  assert.equal(vault.evidence.shortSha, `SEAL-${expectedSeal.slice('VAULT-SEAL-'.length, 'VAULT-SEAL-'.length + 4)}`);
  assert.deepEqual(vault.evidence.relatedCommits, []);
  assert.equal(vault.evidence.vaultSealed, true);
  assert.ok(!vault.id.includes(realVaultSha.slice(0, 7)), 'Vault exhibit.id must NEVER contain real SHA prefix');
  assert.ok(!JSON.stringify(vault).includes(realVaultSha), 'Real 40-char SHA must NEVER appear in Vault exhibit');
  assert.ok(!JSON.stringify(vault).includes(realVaultSha.slice(0, 7)), 'Real short SHA must NEVER appear in Vault exhibit');

  // Private vault records extraction returns the remediation mapping locally only
  const privateRecords = extractPrivateVaultRecords([repoRecord]);
  assert.equal(privateRecords.length, 1);
  assert.equal(privateRecords[0].seal, expectedSeal);
  assert.equal(privateRecords[0].repo, 'acme/secrets-oops');
  assert.equal(privateRecords[0].realSha, realVaultSha);
  assert.ok(privateRecords[0].files.includes('.env.production'));
  assertNoRawSecrets(JSON.stringify(privateRecords), knownSecrets);

  assert.ok(allExhibits.length >= 2, 'Expected both vault and madrugada-panico exhibits');
  for (const ex of allExhibits) {
    assertValidExhibitContract(ex);
    const serialized = JSON.stringify(ex);
    assertNoRawSecrets(serialized, knownSecrets);
    assert.ok(!serialized.includes(realVaultSha), 'Real Vault 40-char SHA must NEVER leak into any exhibit');
  }
});

// ---------------------------------------------------------------------------
// 8. Audioguide & Lessons standalone unit tests across all 6 wings
// ---------------------------------------------------------------------------

test('audioguide & lessons: produce compliant English scripts (~20s, 45-68 words) and actionable lessons for all 6 wings', () => {
  const sampleEvidence = {
    repo: 'northpole/museo-demo',
    sha: 'f1234567890abcdef1234567890abcdef1234567',
    shortSha: 'f123456',
    commitUrl: 'https://github.com/northpole/museo-demo/commit/f1234567890abcdef1234567890abcdef1234567',
    author: 'northpole',
    date: '2026-11-14T03:42:18-03:00',
    localTime: '03:42',
    subject: `urgent ${FAKE_GH_TOKEN}`,
    files: ['src/checkout_final_final_v2.js', '.env.production'],
    excerpt: `leaked ${FAKE_AWS_KEY}`,
    relatedCommits: [
      {
        sha: 'f1234567890abcdef1234567890abcdef1234567',
        shortSha: 'f123456',
        subject: 'fix',
        date: '2026-11-14T03:42:18-03:00',
        commitUrl: null,
      },
    ],
    redacted: true,
    redactionSummary: '2 secrets redacted',
  };

  const sampleMetrics = {
    filesChanged: 14,
    additions: 520,
    deletions: 180,
    totalLines: 700,
    streakLength: 5,
    elapsedMinutes: 42,
    hauntedFilesCount: 3,
    siblingClusterSize: 3,
    localTime: '03:42',
    timezoneOffset: '-03:00',
    pattern: 'revert-de-revert',
    secretFindingsCount: 2,
    sensitiveFilesCount: 1,
  };

  for (const wingId of VALID_WING_IDS) {
    const lesson = buildLesson(wingId, sampleEvidence, sampleMetrics);
    assert.ok(lesson.title.length >= 8);
    assert.ok(lesson.commands.length >= 2);
    assert.ok(lesson.checklist.length >= 3);
    assertNoRawSecrets(JSON.stringify(lesson), [FAKE_GH_TOKEN, FAKE_AWS_KEY]);

    const guide = composeAudioguide(wingId, {
      title: `Exhibit ${wingId}`,
      evidence: sampleEvidence,
      metrics: sampleMetrics,
      lesson,
    });
    assert.equal(guide.language, 'en');
    assert.equal(guide.voiceHint, 'aura-2-thalia-en');
    assert.equal(guide.file, null);
    assert.equal(guide.mode, 'transcript-webspeech');
    assert.ok(!guide.script.includes('[REDACTED'), `Raw redaction tag leaked into spoken script for ${wingId}`);
    const words = countWords(guide.script);
    assert.ok(
      words >= 45 && words <= 68,
      `Wing ${wingId} audioguide words=${words} out of [45, 68]: ${guide.script}`,
    );
    assert.ok(
      guide.estimatedSeconds >= 17 && guide.estimatedSeconds <= 24,
      `Wing ${wingId} estimatedSeconds=${guide.estimatedSeconds} out of [17, 24]`,
    );
    assertNoRawSecrets(guide.script, [FAKE_GH_TOKEN, FAKE_AWS_KEY]);
  }
});

// ---------------------------------------------------------------------------
// 9. curateMuseumExhibits: multi-repo ranking, deduplication & catalog numbering
// ---------------------------------------------------------------------------

test('curateMuseumExhibits: ranks by severity then shameScore, deduplicates, and assigns sequential CAT-XX numbers', () => {
  const repoA = {
    repo: 'acme/alpha',
    commits: [
      {
        sha: '1111111aaaaaaaa1111111111111111111111111',
        author: 'ana',
        date: '2026-10-10T15:00:00-03:00',
        message: 'update',
        additions: 450,
        deletions: 100,
        files: Array.from({ length: 10 }, (_, i) => ({
          path: `src/a${i}.mjs`,
          status: 'modified',
          additions: 45,
          deletions: 10,
        })),
      },
      {
        sha: '2222222bbbbbbbb2222222222222222222222222',
        author: 'ana',
        date: '2026-10-11T12:00:00-03:00',
        message: 'chore: add backup file',
        files: [{ path: 'src/form_final_v2.js', status: 'added', additions: 20, deletions: 0 }],
      },
    ],
  };

  const repoB = {
    repo: 'acme/beta',
    commits: [
      {
        sha: '3333333cccccccc3333333333333333333333333',
        author: 'leo',
        date: '2026-11-01T14:00:00-03:00',
        message: 'chore: push env config',
        files: [
          {
            path: '.env.prod',
            status: 'added',
            additions: 1,
            deletions: 0,
            patch: `+AWS_ACCESS_KEY_ID=${FAKE_AWS_KEY}`,
          },
        ],
      },
    ],
  };

  // Pass repoA twice to verify deduplication
  const curated = curateMuseumExhibits([repoA, repoB, repoA]);
  assert.ok(curated.length >= 3);

  // First item must be the critical Vault exhibit
  assert.equal(curated[0].wing, 'boveda-censurada');
  assert.equal(curated[0].severity, 'critica');

  // Verify unique IDs, sequential catalog numbers, and monotonic severity/score ranking
  const seenIds = new Set();
  for (let i = 0; i < curated.length; i += 1) {
    const ex = curated[i];
    assertValidExhibitContract(ex);
    assert.equal(ex.catalogNumber, `CAT-${String(i + 1).padStart(2, '0')}`);
    assert.ok(!seenIds.has(ex.id), `Duplicate exhibit id: ${ex.id}`);
    seenIds.add(ex.id);

    if (i > 0) {
      const prev = curated[i - 1];
      const rankDiff = SEVERITY_RANK[prev.severity] - SEVERITY_RANK[ex.severity];
      assert.ok(
        rankDiff > 0 || (rankDiff === 0 && prev.shameScore >= ex.shameScore),
        `Ranking violated at index ${i}: ${prev.severity}/${prev.shameScore} before ${ex.severity}/${ex.shameScore}`,
      );
    }
  }

  assertNoRawSecrets(JSON.stringify(curated), [FAKE_AWS_KEY]);
});

test('redact hardening: catches unquoted .env, JSON keys, AWS_SECRET_ACCESS_KEY, ghs_/Google/JWT/Bearer, and preserves post-PEM line mapping', () => {
  const unquotedDbPass = 'Sup3rS3cr3tDbPass99!';
  const jsonApiKey = 'RealVendorKey987654321';
  const awsSecretAccess = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYSecret999';
  const ghsToken = ['ghs_', 'AppInstallToken9988776655443322'].join('');
  const googleKey = ['AIza', 'SyFakeGoogleKey0123456789abcdefghij'].join('');
  const fakeJwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiJ1c2VyMTIzIn0', 'SflKxwRJSMeKKF2QT4fwpMeJf36POk6y'].join('.');
  const bearerVal = 'LiveBearerSecretTokenValue123456789';
  const pemBlock = [
    '-----BEGIN RSA PRIVATE KEY-----',
    'MIIEowIBAAKCAQEAnotRealKeyBodyLine01',
    'MIIEowIBAAKCAQEAnotRealKeyBodyLine02',
    '-----END RSA PRIVATE KEY-----',
  ].join('\n');

  const sample = [
    pemBlock,
    `DB_PASSWORD=${unquotedDbPass}`,
    `{"api_key": "${jsonApiKey}"}`,
    `AWS_SECRET_ACCESS_KEY="${awsSecretAccess}"`,
    `GH_APP=${ghsToken}`,
    `FIREBASE=${googleKey}`,
    `TOKEN=${fakeJwt}`,
    `Authorization: Bearer ${bearerVal}`,
    'DB_PASSWORD=$MY_SECRET_VAR',
    'API_KEY=${API_KEY}',
    'JWT_SECRET=process.env.JWT_SECRET',
  ].join('\n');

  const findings = scanSecretsInText(sample, '.env.production');
  const redacted = redactText(sample);

  assertNoRawSecrets(redacted, [
    unquotedDbPass,
    jsonApiKey,
    awsSecretAccess,
    ghsToken,
    googleKey,
    fakeJwt,
    bearerVal,
    'MIIEowIBAAKCAQEAnotRealKeyBodyLine01',
  ]);
  assertNoRawSecrets(JSON.stringify(findings), [
    unquotedDbPass,
    jsonApiKey,
    awsSecretAccess,
    ghsToken,
    googleKey,
    fakeJwt,
    bearerVal,
  ]);

  // Line 5 (immediately after the 4-line PEM block) must map to DB_PASSWORD without line-index shift!
  const dbFinding = findings.find((f) => f.line === 5);
  assert.ok(dbFinding, 'expected finding on line 5 right after 4-line PEM block');
  assert.ok(dbFinding.redactedLine.startsWith('DB_PASSWORD=[REDACTED'), `unexpected shifted line: ${dbFinding.redactedLine}`);

  // Safe env variable references on secret-named keys must NOT be flagged
  assert.ok(redacted.includes('DB_PASSWORD=$MY_SECRET_VAR'));
  assert.ok(redacted.includes('API_KEY=${API_KEY}'));
  assert.ok(redacted.includes('JWT_SECRET=process.env.JWT_SECRET'));
});

test('detectors VII-XII: catch cryptic whispers, Friday/weekend pushes, great purges, dependency avalanches, README mirages, and genesis relics', () => {
  const repo = 'northpole/real-profile';
  const commits = [
    {
      sha: 'a111111111111111111111111111111111111111',
      date: '2026-12-10T14:15:00-03:00',
      subject: 'Initial commit',
      files: [{ path: 'index.js', status: 'added', additions: 20, deletions: 0 }],
    },
    {
      sha: 'a222222222222222222222222222222222222222',
      date: '2026-12-11T18:45:00-03:00', // Friday 18:45 local
      subject: 'ship checkout v2 before weekend',
      files: [{ path: 'src/checkout.js', status: 'modified', additions: 30, deletions: 5 }],
    },
    {
      sha: 'a333333333333333333333333333333333333333',
      date: '2026-12-12T15:00:00-03:00',
      subject: 'wip',
      files: [{ path: 'src/app.js', status: 'modified', additions: 12, deletions: 3 }],
    },
    {
      sha: 'a444444444444444444444444444444444444444',
      date: '2026-12-14T11:20:00-03:00',
      subject: 'remove legacy billing engine',
      files: [
        { path: 'src/legacy-a.js', status: 'removed', additions: 0, deletions: 120 },
        { path: 'src/legacy-b.js', status: 'removed', additions: 0, deletions: 95 },
      ],
    },
    {
      sha: 'a555555555555555555555555555555555555555',
      date: '2026-12-15T10:10:00-03:00',
      subject: 'chore(deps): bump dependencies',
      files: [
        { path: 'package.json', status: 'modified', additions: 2, deletions: 2 },
        { path: 'package-lock.json', status: 'modified', additions: 1450, deletions: 980 },
      ],
    },
    {
      sha: 'a666666666666666666666666666666666666666',
      date: '2026-12-16T12:00:00-03:00',
      subject: 'Update README.md',
      files: [{ path: 'README.md', status: 'modified', additions: 4, deletions: 1 }],
    },
    {
      sha: 'a777777777777777777777777777777777777777',
      date: '2026-12-16T12:06:00-03:00',
      subject: 'Fix badge typo in README.md',
      files: [{ path: 'README.md', status: 'modified', additions: 1, deletions: 1 }],
    },
  ];

  const exhibits = detectExhibitsForRepo({ repo, commits });
  const wings = new Set(exhibits.map((e) => e.wing));

  for (const expected of [
    'mensaje-criptico',
    'fin-de-semana',
    'gran-purga',
    'avalancha-deps',
    'espejismo-docs',
    'reliquia-genesis',
  ]) {
    assert.ok(wings.has(expected), `Expected new wing ${expected} to be detected`);
  }

  for (const ex of exhibits) {
    assert.ok(ex.audioguide.script.length >= 120, `Audioguide missing for ${ex.wing}`);
    assert.ok(ex.lesson.checklist.length >= 3, `Lesson checklist missing for ${ex.wing}`);
  }
});
