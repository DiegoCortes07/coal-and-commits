# Coal & Commits

**Santa's Archive of Questionable Git History — built for Fly.io Hack-mas.**

What if a personal holiday curator lived inside a **Fly.io Sprite**, quietly audited your public GitHub repositories through Sprites 2 connectors (with **zero tokens on disk**), and wrapped your naughtiest commits into interactive holiday gifts under a pixel-art Christmas tree — each with verifiable Git evidence, a ~20-second voice audioguide, hybrid search, and an actionable engineering lesson?

> **Zero external runtime dependencies. Zero build step.** Runs directly on Node.js 22+, deploys to a Fly.io Sprite with a single `git archive`, and opens immediately in any browser (`index.html` offline or live via `node curator.mjs serve`).

[Fly.io Sprite Runbook](docs/sprite.md) · [Sprites 2 Connector Contract](docs/connectors.md) · [The 6 Naughty Wings & Redaction](docs/curatorship.md) · [Hack-mas Submission Checklist](docs/submission.md)

---

## Unwrap the Demo in 10 Seconds

Clone or download this repository and open [index.html](index.html) directly in your browser (or run `node curator.mjs serve`). No `npm install`, build step, or account required.

What you can try right away:

1. **Unwrap the 6 Holiday Gifts** under the lit Christmas tree (or press keys `1`–`6`, or click **Surprise Me**). Every exhibit displays real Git evidence: repository, full 40-char SHA, local author timestamp, affected files, and a live animated 240×140 pixel diorama.
2. **Play the Curatorial Audioguide (~20 s)** or start the **Guided Tour** to walk automatically from gift to gift with synchronized subtitles, neural browser voice ranking, or Deepgram Aura-2 MP3 audio on a Sprite.
3. **Inspect The Redacted Vault (`06 THE VAULT`)** to see how secrets and `.env` files are detected and scrubbed at ingestion (`[REDACTED · ...]`) without ever being stored, spoken, indexed, or archived.
4. **Take the Quick Curator Challenge & Absolve Exhibits**: answer each wing's engineering dilemma, check off the remediation checklist to make the Christmas star shine brighter, download `remediation-plan.md`, or export a secret-free `@flydotio` SVG postcard.
5. **Explore the Interactive Winter Scene**: click the tree star, click the moon for shooting stars, search exhibits with `/`, and open **Sprite & Rounds** to inspect Zero-Trust provenance and the Nightly Curatorial Rounds log.

---

## The 6 Curated Wings

| Wing | Gift | What it detects with real Git evidence | Actionable engineering output |
| --- | --- | --- | --- |
| **I** | **The Grand Monolith** | Huge multi-file commits with vague subjects (`update`, `wip`, `changes`) | Atomic commits, `git add -p`, Conventional Commits, area slicing |
| **II** | **The Eternal Fix** | Streaks of `fix`, `fix2`, `again`, `pls work`, `typo` thrashing the same files | Local reproduction, RED→GREEN regression test, pre-push hooks |
| **III** | **The File That Never Sleeps** | Haunted backup filenames (`final_final_v2`, `_old`, `_backup`, `_copy`) | Exact `git rm` cleanup commands + `.gitignore` rules |
| **IV** | **3 AM Panic** | Commits authored between `01:00` and `05:30` local time (preserving ISO-8601 offset) | Feature flags, staging gates, automated rollback runbooks |
| **V** | **Delete, Regret, Paste** | `Revert` → `Revert "Revert ..."` cycles or deleted files resurrected minutes later | `git bisect`, branch protection, canary deploys |
| **VI** | **The Redacted Vault** | AWS, GitHub, Stripe, OpenAI/Anthropic, Slack, Google, JWT, Bearer, PEM keys, DB URLs, or `.env` files | **Zero-leak redaction at ingestion**, immediate rotation, `git filter-repo`, push protection, and **Fly.io Sprites Connectors** |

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
node curator.mjs scan --max-repos 8 --max-commits 40

# 6. Run an incremental Nightly Round (deduplicates exhibits, preserves audio, logs trail)
node curator.mjs round --mode scan --state .museo/state --out .museo/live
```

---

## Zero-Trust Sprites 2 Architecture

Designed from day one for **Fly.io Sprites 2** with **zero credentials inside the Sprite**:

- **GitHub (required for `scan`)**: discovered strictly via `sprite-env connectors find github`, validated against `http://sprite.internal/v1/gateway/github[/<connId>]`, **GET-only**, owned public non-fork non-archived repositories only, no `Authorization` header, no fallback to `api.github.com`.
- **Deepgram (optional — ~20 s voice audioguides)**: when connected in the Sprite, synthesizes studio MP3 clips (`audio/<id>.mp3`) via `aura-2-thalia-en` (configurable with `--model`). Degrades cleanly offline to ranked neural browser voices or subtitles-only mode.
- **Pinecone (optional — semantic piece search)**: when connected, indexes secret-free exhibit metadata and fuses vector hits via **Reciprocal Rank Fusion (RRF)** with the built-in BM25 + synonym engine (`lib/search.mjs`).
- **Box (optional — curatorial trail archive)**: when connected, uploads the canonical secret-free round dossier (with SHA-256 integrity hash) to Box; degrades cleanly offline to `archive/trail.json`.

> **Verification transparency:** All detectors, zero-leak redaction invariants, real disposable Git repo scans, nightly rounds, CLI commands, HTTP server defenses, and mocked Sprites 2 gateway flows are verified locally via `node --test`. Live Fly.io connector verification (`github`, `deepgram`, `pinecone`, `box`) runs inside the owner's Sprite per [docs/sprite.md](docs/sprite.md).

---

## Local Verification

```sh
node --test
```

Covers all 6 detectors, zero-leak secret redaction (including unquoted `.env`, JSON keys, `AWS_SECRET_ACCESS_KEY`, `gh[pousr]_`, Google/JWT/Bearer, and post-PEM line mapping), Sprites 2 gateway URL/header/stream guards, mocked GitHub/Deepgram/Pinecone/Box flows, real local Git checkouts, incremental nightly rounds, CLI subprocesses, and live HTTP server security.
