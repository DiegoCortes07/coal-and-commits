# ODD Feature: El Museo de los Horrores

Objective: Build the complete, submission-ready Fly.io Hack-mas personal agent «El Museo de los Horrores» (curator living on a Fly.io Sprite with Sprites 2 connectors, 6 curated git-horror vitrinas with real verifiable evidence and strict secret redaction, ~20s audioguides, piece search, nightly curatorial rounds, actionable engineering lessons, and a polished museum web experience).
Branch: `aether/museo-de-los-horrores-b3ff57` | Delivery: `exception-ok` (work-unit Conventional Commits on Aether branch; user handles integration/publishing) | Test runner: `node --test` (Node.js 22+ zero-dependency ESM, no build step required)

## Specs

- **S1 — Personal Curator Agent on Fly.io Sprite + GitHub Connector**: Personal agent (`curator.mjs`) designed to run inside a Fly.io Sprites 2 Sprite using `sprite-env connectors find github` and strict `http://sprite.internal/v1/gateway/github` validation (GET-only, no tokens inside Sprite, no fallback to direct `api.github.com`, public non-fork non-archived owned repos only). Also supports `local` (real local Git checkouts), `demo` (reproducible bundled exhibition), `round` (nightly curatorial rounds), `probe` (Sprite connector inspection), and `serve` (live museum web server).
- **S2 — Six Curated Vitrinas with Real Verifiable Evidence**:
  1. «El Gran Commit Único» (massive commit with poor message)
  2. «El Fix Eterno» (streaks of `fix` / retry commits)
  3. «El Archivo que Nunca Duerme» (`final_final_v2`, `_old`, `_backup`, `_copia`, etc.)
  4. «Madrugada de Pánico» (late-night commits preserving author timezone offset)
  5. «El Día que Borraste y Volviste a Pegar» (revert + re-revert or delete + re-add cycles)
  6. «La Bóveda Censurada» (sensitive data / secrets detected, strictly redacted/masked in place and pointed out WITHOUT ever storing, rendering, narrating, indexing, or archiving the raw secret value)
  Every piece includes real verifiable evidence: repository, full commit SHA, file path(s), exact date/time, metrics, and sanitized excerpt.
- **S3 — ~20s Audioguide (Deepgram + Offline Narrator)**: Each vitrina piece includes a ~20s Spanish curatorial audioguide script, synthesized via Sprites 2 Deepgram connector when connected (`audio/<id>.mp3`), with automatic graceful fallback to interactive Web Speech API narration + synced transcript so audioguides work in any browser offline or online.
- **S4 — Actionable Engineering Lessons**: Each piece pairs humor with a concrete engineering lesson and actionable output (exact files/patterns to clean up, copyable commands, guardrails, interactive remediation checklist, and downloadable Markdown remediation plan).
- **S5 — Piece Search (Pinecone + Local Hybrid Index) & Archival Trail (Box)**: Supports Sprites 2 Pinecone connector for indexing/searching pieces and Box connector for archiving curatorial dossiers/trails, with full local hybrid BM25/synonym search and local trail fallback plus `curator.mjs probe` to verify connector availability inside the Sprite.
- **S6 — Nightly Curatorial Rounds**: Museum can grow incrementally across nightly rounds (`round` command), persisting catalogued pieces without duplicates, recording a timestamped curatorial night log, and archiving each round's trail.
- **S7 — Polished Web Museum Experience (Not an MVP)**: Museum-grade dark architectural gallery UI (works both statically via `index.html` and live via `curator.mjs serve`), 6-wing navigation, instant search & filters, classified-tape Vault styling, interactive audioguide player, evidence & remediation modal, nightly rounds & connector provenance drawer, and «Modo Suéter Feo» (Ugliest Sweater Mode) toggle.
- **S8 — Complete Documentation, Tests & Delivery Readiness**: Honest Sprite setup/verification runbooks (`docs/sprite.md`, `docs/connectors.md`, `docs/curatorship.md`, `docs/submission.md`), `README.md`, automated `node --test` suite covering all detectors, redaction invariants, connector mocks, real local git repos, nightly rounds, CLI, and HTTP server, plus independent security/verification audit.

## Tasks

- [ ] **T1** (S1, S8) · route: inline · Scaffold ODD tracker, `package.json`, `.gitignore`, shared data contract (`lib/schema.mjs`) · commit: pending
- [ ] **T2** (S2, S3, S4) · route: delegated (`worker`, parallel with T3) · Secret redaction, 6 vitrina detectors, audioguide script composer, engineering lessons & `test/detectors.test.mjs` · commit: pending
- [ ] **T3** (S1, S3, S5) · route: delegated (`worker`, parallel with T2) · Sprites 2 connector gateway adapters (GitHub, Deepgram, Pinecone, Box, probe) + local hybrid search engine & `test/connectors.test.mjs` · commit: pending
- [ ] **T4** (S1, S2, S6) · route: inline · Local Git forensics (`lib/git-local.mjs`), reproducible demo repo generator (`lib/demo.mjs`), nightly round state & curator orchestrator (`lib/rounds.mjs`, `lib/curator.mjs`, `lib/bundle.mjs`) & `test/git-local.test.mjs`, `test/curator-rounds.test.mjs` · commit: pending
- [ ] **T5** (S3, S4, S5, S7) · route: delegated (`ui-craftsman`) · Complete Museum Web App (`web/styles.css`, `web/app.js`, `web/audio.js`, `web/search-client.js`, `index.html`) following `impeccable-taste` · commit: pending
- [ ] **T6** (S1, S5, S7) · route: inline · CLI entrypoint (`curator.mjs`), live HTTP server (`lib/server.mjs`), generated root demo museum, and `test/cli-server.test.mjs` · commit: pending
- [ ] **T7** (S8) · route: inline + independent `security-auditor`/`verifier` · Complete README & docs (`docs/sprite.md`, `docs/connectors.md`, `docs/curatorship.md`, `docs/submission.md`), full verification & final check · commit: pending

## Log

- **L1 (2026-12-30)** — User request verbatim:
  > dale, implementemos el museo de los errores, no sera un mvp, sera el proyecto completo, envia un agente a encargarse
  Handoff objective: Construir el proyecto completo «El Museo de los Horrores» para el hackathon Fly.io Hack-mas (entrega antes del 1 de enero de 2027, 23:59 hora del Pacífico = 2 de enero 04:59 en Santiago): un agente personal —el curador— que vive en un Fly.io Sprite, usa conectores de Sprites, recorre los repositorios públicos de GitHub del dueño y monta un museo web con los commits más vergonzosos o cómicos, cada uno con evidencia real (commit, archivo, fecha), audioguía de voz, búsqueda de piezas y la lección de ingeniería correspondiente. No es un MVP: debe quedar terminado, pulido y listo para entregar.
- **L2 (2026-12-30)** — Architectural choice: Zero-dependency Node.js 22+ ESM + vanilla modern HTML/CSS/ESM JS (matching the proven `hackathon-hackmas` Sprite runtime pattern; zero `npm install`, zero build step, instant `git archive` deploy to Fly.io Sprite, works both statically via `index.html` and live via `curator.mjs serve`).
