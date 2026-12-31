# Coal & Commits

**Santa's Archive of Questionable Git History — built for Fly.io Hack-mas.**

**Museum on its Sprite:** https://coal-and-commits-camlp.sprites.app/ | **Web copy:** https://coal-and-commits.fly.dev/ | **Video:** https://x.com/Diego12175983/status/2138471293448335589

What if a personal holiday curator lived inside a **Fly.io Sprite**, quietly audited your public GitHub repositories through Sprites 2 connectors (with **zero tokens on disk**), and wrapped your naughtiest commits into interactive holiday gifts under a pixel-art Christmas tree — each with verifiable Git evidence, a ~20-second voice audioguide, hybrid search, and an actionable engineering lesson?

> **Zero external runtime dependencies. Zero build step.** Runs directly on Node.js 22+, deploys to a Fly.io Sprite with a single `git archive`, and opens immediately in any browser (`index.html` offline or live via `node curator.mjs serve`).

[Fly.io Sprite Runbook](docs/sprite.md) · [Sprites 2 Connector Contract](docs/connectors.md) · [The 12 Naughty Wings & Redaction](docs/curatorship.md) · [Hack-mas Submission](docs/submission.md)

---

## Unwrap the Demo in 10 Seconds

Clone or download this repository and open [index.html](index.html) directly in your browser (or run `node curator.mjs serve`). No `npm install`, build step, or account required.

What you can try right away:

1. **Paste Any Public GitHub Link**: use the **North Pole Git Scanner** right above the Christmas tree to audit any public GitHub profile or `owner/repo` live — watch Santa's sleigh fly across the twilight sky as personalized gifts drop under the tree.
2. **Unwrap Dynamic Holiday Gifts** across **12 curated Git categories** (keys `1`–`6`, or click **Surprise Me**). Every gift is 100% openable and includes verifiable Git evidence, a live animated 240×140 pixel diorama, ~20 s audioguide, engineering dilemma, and Draft PR preview.
3. **Unlock Your Ugly Christmas Git Sweater**: unwrap every gift under the tree to automatically unlock and download a procedurally knitted pixel-art **Ugly Christmas Git Sweater (`.png`)** woven from your real Git history, ready to share with `@flydotio`.
4. **Inspect Zero-Link Vault Sealing**: any detected secret or `.env` finding is scrubbed at ingestion, receives an opaque `VAULT-SEAL-*` ID made with a private key, and shows no repository, author, date, message, or path. No other gift mentions that commit, so visitors have nothing to follow to an exposed credential.
5. **Explore & Remediate**: start the **Guided Tour**, search exhibits with `/`, check off remediation steps to make the Christmas star shine brighter, download `remediation-plan.md`, or inspect **Sprite & Rounds** for Zero-Trust provenance and Box memory logs.

---

## The 12 Curated Wings

| Wing | Gift | What it detects with real Git evidence | Actionable engineering output |
| --- | --- | --- | --- |
| **I** | **The Grand Monolith** | Huge multi-file commits with vague subjects (`update`, `wip`, `changes`) | Atomic commits, `git add -p`, Conventional Commits |
| **II** | **The Eternal Fix** | Streaks of `fix`, `fix2`, `again`, `pls work`, `typo` thrashing the same files | Local RED→GREEN regression tests, pre-push hooks |
| **III** | **The File That Never Sleeps** | Haunted backup filenames (`final_final_v2`, `_old`, `_backup`, `_copy`) | Safe `git rm` cleanup + Draft PR proposal |
| **IV** | **3 AM Panic** | Commits authored between `01:00` and `05:30` local time (preserving ISO-8601 offset) | Feature flags, staging gates, rollback runbooks |
| **V** | **Delete, Regret, Paste** | `Revert` → `Revert "Revert ..."` cycles or deleted files resurrected minutes later | `git bisect`, branch protection, smoke tests |
| **VI** | **The Redacted Vault** | AWS, GitHub, Stripe, OpenAI/Anthropic, Slack, Google, JWT, Bearer, PEM keys, DB URLs, `.env` | **Zero-Link Vault Sealing**, rotation, `git filter-repo`, Sprites Connectors |
| **VII** | **The Cryptic Whisper** | One-word, ultra-short, or emoji-only commit messages (`wip`, `ok`, `.`) | Commit templates & `commit-msg` hooks |
| **VIII** | **Friday & Weekend Push** | Friday evening (17:00+) and Saturday/Sunday code pushes | Preview environments & Monday-ready Draft PRs |
| **IX** | **The Great Purge** | Commits deleting significantly more code/files than added | Caller audits & dedicated cleanup PRs |
| **X** | **Dependency Avalanche** | Lockfile storms (`package-lock.json`, `pnpm-lock.yaml`, `Cargo.lock`, `go.sum`) | Isolated dependency PRs & `npm audit` |
| **XI** | **The README Mirage** | Back-to-back README / Markdown badge and typo tweaks | Local Markdown preview & squashing doc tweaks |
| **XII** | **The Genesis Relic** | High-velocity single-day commit marathons or archaeological origin commits | Release tags & milestone documentation |

---

## Curator CLI (`curator.mjs`)

Requires **Node.js 22+** and **Git**. Zero runtime `npm` packages.

```sh
# 1. Regenerate the reproducible offline demo (2 real temp Git repos + 2 night rounds)
node curator.mjs demo --out . --in-place

# 2. Audit your own local Git repositories (strictly read-only)
node curator.mjs local ../my-project ../another-repo

# 3. Start the live museum HTTP server + REST API (/api/museum, /api/search, /api/rounds, /api/health)
node curator.mjs serve --port 8080

# 4. Inside a Fly.io Sprite: inspect available Sprites 2 connectors safely
node curator.mjs probe

# 5. Inside a Fly.io Sprite: scan your own public GitHub repos through the gateway
node curator.mjs scan --max-repos 8 --max-commits 40 --timezone America/Santiago

# 6. Run an incremental Nightly Round (deduplicates exhibits, preserves audio, logs trail)
node curator.mjs round --mode scan --timezone America/Santiago --state .museo/state --out .museo/live
```

---

## Zero-Trust Sprites 2 Architecture

Designed from day one for **Fly.io Sprites 2** with **zero credentials inside the Sprite**:

- **GitHub (required for `scan`)**: discovered strictly via `sprite-env connectors find github`, validated against `http://sprite.internal/v1/gateway/github[/<connId>]`, **GET-only**, owned public non-fork non-archived repositories only, no `Authorization` header, no fallback to `api.github.com`.
- **Deepgram (optional — ~20 s voice audioguides)**: when connected in the Sprite, synthesizes studio MP3 clips (`audio/<id>.mp3`) via `aura-2-thalia-en` (configurable with `--model`). Degrades cleanly offline to ranked neural browser voices or subtitles-only mode.
- **Pinecone (optional — semantic piece search)**: when connected, indexes secret-free exhibit metadata and fuses vector hits via **Reciprocal Rank Fusion (RRF)** with the built-in BM25 + synonym engine (`lib/search.mjs`).
- **Box (optional — curatorial trail archive)**: when connected, uploads the canonical secret-free round dossier (with SHA-256 integrity hash) to Box; degrades cleanly offline to `archive/trail.json`.

**Verified on a real Sprite (December 31, 2026):** GitHub and Box were connected through the gateway. Two real rounds audited 8 repositories and 232 commits and archived their dossiers in Box. The second one started from an empty state folder and recovered the museum's memory from Box. Deepgram and Pinecone are optional: they were not connected in those rounds and are covered by mocked tests.

**What runs where:** the agent runs in the Sprite. The fly.dev page is a web copy of the museum on a regular Fly Machine. The "Paste any public GitHub" scanner uses GitHub's public API without credentials, from the server or from the visitor's browser when the server has used its hourly quota.

---

## Local Verification

```sh
node --test
```

Covers the 12 detectors, Vault rules (false alarms, real keys, no trace to the commit), state upgrades, time zones, zero-leak secret redaction (including unquoted `.env`, JSON keys, `AWS_SECRET_ACCESS_KEY`, `gh[pousr]_`, Google/JWT/Bearer, and post-PEM line mapping), Sprites 2 gateway URL/header/stream guards, mocked GitHub/Deepgram/Pinecone/Box flows, real local Git checkouts, incremental nightly rounds, CLI subprocesses, and live HTTP server security.

## License

[MIT](LICENSE)
