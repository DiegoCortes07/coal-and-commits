import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { envFileHoldsSecrets, redactText, scanSecretsInText } from '../lib/redact.mjs';
import {
  createVaultSeal,
  curateMuseumExhibits,
  detectExhibitsForRepo,
  extractPrivateVaultRecords,
  selectBalancedExhibits,
} from '../lib/detectors.mjs';
import {
  bindVaultKey,
  loadVaultKey,
  normalizeCuratorState,
  savePrivateVaultRecords,
} from '../lib/rounds.mjs';
import { normalizeTimeZone, parseLocalClock, toZonedIso } from '../lib/schema.mjs';
import { startMuseumServer } from '../lib/server.mjs';
import { parseCliArgs } from '../curator.mjs';

// Built from pieces so this file never holds a string that looks like a live credential.
const AWS_KEY = ['AKIA', 'Q7ZLM2XW', '9RTB4KJC'].join('');
const GH_TOKEN = ['ghp', '_', 'q8Zt3LmV7xKc', 'R2wYb9NnH5sDf', 'J4gPu6Ea1T'].join('');
const STRONG_VALUE = ['v9Kq', '2xLt', '7RmZ', '4bWc'].join('');
const PEM_BODY = `MIIEvQ${'aB3dE5gH7jK9mN1p'.repeat(6)}`;
const jwt = (payload) =>
  [
    Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
    Buffer.from(JSON.stringify(payload)).toString('base64url'),
    'c2lnbmF0dXJlLXZhbHVlLWZvci10ZXN0cw',
  ].join('.');

const strict = (text, path) => scanSecretsInText(text, path, { strict: true });
const commitWith = (sha, path, patch, extra = {}) => ({
  sha: sha.repeat(40),
  author: 'elf',
  date: '2026-12-10T03:15:00-03:00',
  message: 'chore: adjust settings',
  files: [{ path, status: 'modified', additions: 1, deletions: 0, patch }],
  ...extra,
});

test('strict detection ignores code expressions, placeholders, weak samples, and test fixtures', () => {
  const harmless = [
    ['src/auth.ts', '+const token = generateToken(user.id, expiresAt);'],
    ['src/auth.ts', '+  password: hashedPasswordValue,'],
    ['src/auth.ts', '+  refreshToken = await storage.getItem(REFRESH_TOKEN_KEY)'],
    ['src/login.tsx', '+const [password, setPassword] = useState("");'],
    ['config/app.js', '+const apiKey = "your_api_key_here";'],
    ['config/app.js', '+const secret = "${process.env.SESSION_SECRET}";'],
    ['database/seeders/users.js', `+  password: "${STRONG_VALUE}",`],
    ['test/login.test.js', `+const secret = "${STRONG_VALUE}";`],
    ['requests/auth.http', '+"password": "password123"'],
    ['requests/auth.http', `+Authorization: Bearer ${jwt({ sub: '7', exp: 1_700_000_000 })}`],
    ['docs/aws.md', `+aws_access_key_id = ${['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('')}`],
    ['lib/pem.js', '+const marker = "-----BEGIN PRIVATE KEY-----";'],
    ['docker/dev.yml', '+DATABASE_URL=postgres://app:hunter2xyz@localhost:5432/app'],
  ];
  for (const [path, line] of harmless) {
    assert.deepEqual(strict(line, path), [], `False alarm in ${path}: ${line.slice(0, 40)}`);
  }
});

test('strict detection still catches credentials that could work', () => {
  const pem = `+-----BEGIN PRIVATE KEY-----\n+${PEM_BODY}\n+-----END PRIVATE KEY-----`;
  const live = [
    ['src/s3.js', `+const id = "${AWS_KEY}";`],
    ['test/deploy.test.js', `+const id = "${AWS_KEY}";`],
    ['scripts/release.sh', `+export GH=${GH_TOKEN}`],
    ['config/app.js', `+const apiKey = "${STRONG_VALUE}";`],
    ['config/app.yml', `+api_key: ${STRONG_VALUE}`],
    ['certs/app.js', pem],
    ['requests/auth.http', `+Authorization: Bearer ${jwt({ sub: '7', exp: 4_000_000_000 })}`],
    ['src/db.js', `+const url = "postgres://app:${STRONG_VALUE}@db.acme.io:5432/app";`],
  ];
  for (const [path, line] of live) {
    const hits = strict(line, path);
    assert.ok(hits.length >= 1, `Missed credential in ${path}`);
    assert.equal(JSON.stringify(hits).includes(STRONG_VALUE), false);
  }
});

test('redaction stays broad even where strict detection stays quiet', () => {
  const line = `const secret = "${STRONG_VALUE}";`;
  assert.deepEqual(strict(line, 'test/login.test.js'), []);
  assert.equal(redactText(line).includes(STRONG_VALUE), false);
});

test('a committed .env counts only when it holds something secret', () => {
  assert.equal(envFileHoldsSecrets('+API_URL = http://192.168.1.20:8080/api\n+PORT=3000'), false);
  assert.equal(envFileHoldsSecrets('+EXPO_PUBLIC_API_KEY=abc123def456'), false);
  assert.equal(envFileHoldsSecrets('+JWT_SECRET='), false);
  assert.equal(envFileHoldsSecrets('+DB_PASSWORD=hunter2'), true);
  assert.equal(envFileHoldsSecrets('+MONGO=mongodb+srv://u:p4ss@cluster.acme.io/db'), true);
  assert.equal(envFileHoldsSecrets(''), true, 'unknown contents stay suspicious');

  const wings = (patch) =>
    detectExhibitsForRepo({ repo: 'elf/app', commits: [commitWith('a', '.env', patch)] }).map((e) => e.wing);
  assert.equal(wings('+API_URL=http://192.168.1.20:8080').includes('boveda-censurada'), false);
  assert.equal(wings('+DB_PASSWORD=hunter2').includes('boveda-censurada'), true);
});

test('a Vault exhibit gives no clue to its commit, and no other wing mentions that commit', () => {
  const leak = commitWith('b', 'src/payments/client.js', `+const id = "${AWS_KEY}";`, {
    author: 'mrs-claus',
    message: 'urgent hotfix for reindeer billing',
  });
  const exhibits = curateMuseumExhibits([{ repo: 'northpole/sleigh-billing', commits: [leak] }], {
    vaultKey: 'k1',
  });
  assert.deepEqual([...new Set(exhibits.map((e) => e.wing))], ['boveda-censurada']);

  const serialized = JSON.stringify(exhibits);
  for (const clue of [
    'northpole', 'sleigh-billing', 'mrs-claus', '2026-12-10', '03:15',
    'reindeer', 'payments', 'client.js', leak.sha.slice(0, 7), AWS_KEY,
  ]) {
    assert.equal(serialized.includes(clue), false, `Vault exhibit reveals "${clue}"`);
  }

  // The owner still gets the way back, only in the private records
  const [record] = extractPrivateVaultRecords([{ repo: 'northpole/sleigh-billing', commits: [leak] }], {
    vaultKey: 'k1',
  });
  assert.equal(record.seal, exhibits[0].evidence.sha);
  assert.equal(record.realSha, leak.sha);
  assert.equal(record.repo, 'northpole/sleigh-billing');
});

test('seals depend on a private key, so public commits cannot be tested against them', () => {
  const sha = 'c'.repeat(40);
  assert.equal(createVaultSeal('elf/app', sha, 'key-1'), createVaultSeal('elf/app', sha, 'key-1'));
  assert.notEqual(createVaultSeal('elf/app', sha, 'key-1'), createVaultSeal('elf/app', sha, 'key-2'));

  const dir = mkdtempSync(join(tmpdir(), 'coal-key-'));
  try {
    const key = loadVaultKey(dir);
    assert.match(key, /^[a-f0-9]{64}$/);
    assert.equal(loadVaultKey(dir), key, 'the key survives between rounds');
    if (process.platform !== 'win32') {
      assert.equal(statSync(join(dir, 'vault-key')).mode & 0o777, 0o600);
    }
    // Records sealed with another key are dropped from the private map
    savePrivateVaultRecords(dir, [{ seal: 'VAULT-SEAL-OLD00001' }], undefined, { vaultKeyId: 'a' });
    savePrivateVaultRecords(dir, [{ seal: 'VAULT-SEAL-NEW00001' }], undefined, { vaultKeyId: 'b' });
    const saved = JSON.parse(readFileSync(join(dir, 'vault-private.json'), 'utf8'));
    assert.deepEqual(saved.records.map((r) => r.seal), ['VAULT-SEAL-NEW00001']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the display is shared between wings and repositories, with a small Vault', () => {
  const piece = (wing, repo, n, severity = 'media', score = 50) => ({
    id: `${wing}-${repo}-${n}`, wing, severity, shameScore: score, evidence: { repo },
  });
  const catalog = [
    ...Array.from({ length: 60 }, (_, i) => piece('boveda-censurada', 'Sealed', i, 'critica', 99)),
    ...Array.from({ length: 40 }, (_, i) => piece('madrugada-panico', 'elf/loud', i, 'alta', 90)),
    ...Array.from({ length: 5 }, (_, i) => piece('madrugada-panico', 'elf/quiet', i, 'baja', 10)),
    ...Array.from({ length: 5 }, (_, i) => piece('gran-purga', 'elf/loud', i, 'baja', 10)),
  ];
  const shown = selectBalancedExhibits(catalog, 16);
  const count = (key, value) => shown.filter((e) => (key === 'wing' ? e.wing : e.evidence.repo) === value).length;
  assert.equal(shown.length, 16);
  assert.equal(count('wing', 'boveda-censurada'), 4);
  assert.equal(count('wing', 'gran-purga'), 5);
  assert.equal(count('wing', 'madrugada-panico'), 7);
  assert.ok(count('repo', 'elf/quiet') >= 3, 'quiet repositories get their turn');
  assert.deepEqual(shown.map((e) => e.catalogNumber).slice(0, 2), ['CAT-01', 'CAT-02']);
});

test('upgrading an older state or Box memory never brings old Vault exhibits back', () => {
  const old = {
    version: 1,
    owner: 'elf',
    exhibitsById: {
      vault: { id: 'vault', wing: 'boveda-censurada', evidence: { repo: 'elf/app', sha: 'VAULT-SEAL-1A2B3C4D' } },
      crossed: { id: 'crossed', wing: 'gran-purga', evidence: { repo: 'elf/app', sha: 'VAULT-SEAL-1A2B3C4D' } },
      utc: { id: 'utc', wing: 'madrugada-panico', evidence: { repo: 'elf/app', sha: 'd'.repeat(40) } },
      keep: { id: 'keep', wing: 'fix-eterno', evidence: { repo: 'elf/app', sha: 'e'.repeat(40) } },
    },
    reposByName: { 'elf/app': { repo: 'elf/app' } },
    hourlyAllCommits: Array.from({ length: 24 }, () => 3),
    rounds: [{ roundId: 'round-001', roundNumber: 1 }],
  };
  const upgraded = normalizeCuratorState(old);
  assert.deepEqual(Object.keys(upgraded.exhibitsById), ['keep']);
  assert.equal(upgraded.rounds.length, 1, 'the round log is kept');
  assert.equal(upgraded.hourlyAllCommits.reduce((a, b) => a + b, 0), 0);
  assert.deepEqual(normalizeCuratorState(upgraded), upgraded, 'upgrading twice changes nothing');

  const bound = bindVaultKey(
    { ...upgraded, exhibitsById: { ...upgraded.exhibitsById, v2: { id: 'v2', wing: 'boveda-censurada' } } },
    'another-key',
  );
  assert.deepEqual(Object.keys(bound.exhibitsById), ['keep']);
});

test('GitHub UTC timestamps move to the chosen time zone, offsets included', () => {
  const at = (iso, zone) => parseLocalClock(toZonedIso(iso, zone));
  assert.equal(toZonedIso('2026-12-30T04:20:00Z', 'America/Santiago'), '2026-12-30T01:20:00-03:00');
  assert.equal(toZonedIso('2026-07-01T04:20:00Z', 'America/Santiago'), '2026-07-01T00:20:00-04:00');
  assert.equal(toZonedIso('2026-07-01T04:20:00Z', 'Asia/Kolkata'), '2026-07-01T09:50:00+05:30');
  assert.equal(at('2026-12-31T01:00:00Z', 'America/Santiago').hhmm, '22:00');
  assert.equal(toZonedIso('2026-12-30T04:20:00-05:00', 'America/Santiago'), '2026-12-30T04:20:00-05:00');
  assert.equal(toZonedIso('2026-12-30T04:20:00Z', null), '2026-12-30T04:20:00Z');
  assert.equal(normalizeTimeZone('Mars/Olympus'), null);
  assert.equal(normalizeTimeZone('../../etc/passwd'), null);
  assert.equal(parseCliArgs(['scan', '--timezone', 'America/Santiago']).timeZone, 'America/Santiago');
  assert.throws(() => parseCliArgs(['scan', '--timezone', 'Mars/Olympus']), /Unknown time zone/);
});

test('/api/try-github reuses a report for repeated scans and uses the visitor time zone', async () => {
  let calls = 0;
  const sha = 'f'.repeat(40);
  const commit = { message: 'urgent prod fix', author: { name: 'Elf', date: '2026-12-22T06:22:00Z' } };
  const request = async (url) => {
    calls += 1;
    const { pathname } = new URL(url);
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status });
    if (pathname === '/repos/elf/app') return reply({ full_name: 'elf/app', default_branch: 'main' });
    if (pathname === '/repos/elf/app/commits') return reply([{ sha, commit, parents: [{}] }]);
    if (pathname === `/repos/elf/app/commits/${sha}`) return reply({ sha, commit, files: [] });
    return reply({}, 404);
  };
  const handle = await startMuseumServer({ port: 0, publicGitHubTransport: { request } });
  try {
    const scan = (query) => fetch(`${handle.url}/api/try-github?${query}`);
    const [first, second] = await Promise.all([
      scan('input=elf/app&tz=America/Santiago'),
      scan('input=https://github.com/Elf/App&tz=America/Santiago'),
    ]);
    const report = await first.json();
    assert.equal((await second.json()).receiptSha256, report.receiptSha256);
    assert.equal(calls, 3, 'two simultaneous scans spend the quota of one');
    assert.equal(report.provenance.commitHoursTimeZone, 'America/Santiago');
    assert.equal(report.exhibits.find((e) => e.wing === 'madrugada-panico').evidence.localTime, '03:22');

    const utc = await (await scan('input=elf/app&tz=nonsense')).json();
    assert.equal(calls, 6);
    assert.equal(utc.provenance.commitHoursTimeZone, 'UTC');

    // Failures are never remembered
    assert.equal((await scan('input=elf/gone')).status, 404);
    assert.equal((await scan('input=elf/gone')).status, 404);
    assert.equal(calls, 8);
  } finally {
    await new Promise((done) => handle.server.close(done));
  }
});
