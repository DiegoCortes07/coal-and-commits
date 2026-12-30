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
- **S9 — Approved Hackathon Showcase Features** (user-approved 2026-12-30):
  1. **Visita Guiada Automática (*Autopilot Night Tour*)**: continuous guided tour spotlighting each exhibit in order, auto-playing ~20s audioguides with synced subtitles and auto-advancing.
  2. **«Modo Suéter Feo» (*Ugliest Sweater Gala*)**: toggleable knitted festive gala styling (pure CSS cross-stitch borders, wool badges, curatorial holiday humor) preserving readability and evidence integrity.
  3. **Sismógrafo Circadiano de Horrores (24h SVG Clock)**: interactive zero-dependency SVG clock plotting commit horror frequency across 24 hours with late-night zone highlighted and click-to-filter by hour.
  4. **Absolución Interactiva + Plan de Remediación (`.md`)**: persistent per-exhibit remediation checkboxes transitioning pieces from *«En exhibición»* to *«Absuelta»*, plus one-click download of `plan-de-remediacion.md`.
  5. **Sala de Trazabilidad del Sprite (*Zero-Trust Provenance*)**: dedicated provenance view showing discovered connectors (`github`, `deepgram`, `pinecone`, `box`), `http://sprite.internal/v1/gateway/...` paths, 0-tokens-on-disk proof, redacted secret count, nightly rounds log, and `receipt.json` SHA-256 hash.
  6. **Placa Compartible de Pieza (*Postcard para `@flydotio`*)**: clean, 100% secret-free exhibit summary card copyable/exportable for the Hack-mas submission post tagging `@flydotio`.

## Tasks

- [x] **T1** (S1, S8) · route: inline · Scaffold ODD tracker, `package.json`, `.gitignore`, shared data contract (`lib/schema.mjs`) · commit: `7b291f9`
- [x] **T2** (S2, S3, S4) · route: delegated (`museo-writer`, parallel with T3) · Secret redaction, 6 vitrina detectors, audioguide script composer, engineering lessons & `test/detectors.test.mjs` · commit: `d1cf8f6` (hardened in `ea964a5`)
- [x] **T3** (S1, S3, S5) · route: delegated (`museo-writer`, parallel with T2) · Sprites 2 connector gateway adapters (GitHub, Deepgram, Pinecone, Box, probe) + local hybrid search engine & `test/connectors.test.mjs` · commit: `945e236`
- [x] **T4** (S1, S2, S6) · route: inline · Local Git forensics (`lib/git-local.mjs`), reproducible demo repo generator (`lib/demo.mjs`), nightly round state & curator orchestrator (`lib/rounds.mjs`, `lib/curator.mjs`, `lib/bundle.mjs`) & `test/git-local.test.mjs`, `test/curator-rounds.test.mjs` · commit: `e22ccdc` (hardened in `ea964a5`)
- [x] **T5** (S3, S4, S5, S7, S9) · route: delegated (`museo-ui-craftsman`) · Complete Museum Web App (`web/styles.css`, `web/app.js`, `web/audio.js`, `web/search-client.js`, `index.html`) following `impeccable-taste` · commit: `aa819e5` (demo bundle `02709db`)
- [x] **T6** (S1, S5, S7) · route: inline · CLI entrypoint (`curator.mjs`), live HTTP server (`lib/server.mjs`), generated root demo museum, and `test/cli-server.test.mjs` · commit: `9312d30`
- [x] **T7** (S8, S9) · route: inline + independent `verifier` (`Gemini Carbon (High)`) · Complete README & docs (`docs/sprite.md`, `docs/connectors.md`, `docs/curatorship.md`, `docs/submission.md`), full verification (`node --test`: 31/31 passing) & independent security blocker recheck (3/3 PASS) · commit: `d461238`, `ea964a5`

## Log

- **L1 (2026-12-30)** — User request verbatim:
  > dale, implementemos el museo de los errores, no sera un mvp, sera el proyecto completo, envia un agente a encargarse
  Handoff objective: Construir el proyecto completo «El Museo de los Horrores» para el hackathon Fly.io Hack-mas (entrega antes del 1 de enero de 2027, 23:59 hora del Pacífico = 2 de enero 04:59 en Santiago): un agente personal —el curador— que vive en un Fly.io Sprite, usa conectores de Sprites, recorre los repositorios públicos de GitHub del dueño y monta un museo web con los commits más vergonzosos o cómicos, cada uno con evidencia real (commit, archivo, fecha), audioguía de voz, búsqueda de piezas y la lección de ingeniería correspondiente. No es un MVP: debe quedar terminado, pulido y listo para entregar.
- **L2 (2026-12-30)** — Architectural choice: Zero-dependency Node.js 22+ ESM + vanilla modern HTML/CSS/ESM JS (matching the proven `hackathon-hackmas` Sprite runtime pattern; zero `npm install`, zero build step, instant `git archive` deploy to Fly.io Sprite, works both statically via `index.html` and live via `curator.mjs serve`).
- **L3 (2026-12-30)** — User approved all 6 showcase features (`S9`) verbatim:
  > me gustan tus ideas! aplicalas
- **L4 (2026-12-30)** — Verification & Security Closeout:
  - Independent read-only verifier (`Gemini Carbon (High)`) flagged 3 blockers on `02709db`: (1) unquoted `.env`/JSON/`AWS_SECRET_ACCESS_KEY`/`ghs_`/Google/JWT/Bearer blind spots in `lib/redact.mjs`, (2) multi-line PEM line-index shift in `scanSecretsInText`, (3) `pcRes.synced` vs `pcRes.indexed` in `lib/curator.mjs`.
  - All 3 blockers plus high-value advisories (`assertNoRawSecrets` in all modes, `realpathSync` + `HEAD` in `lib/server.mjs`, strict `audio/` path validation in `web/audio.js`, `fileURLToPath` in `curator.mjs`, `${VAR}` unquoted placeholder guard) fixed in `ea964a5` + final closeout commit.
  - Targeted blocker recheck (`Gemini Carbon (High)`): 3/3 PASS.
  - Local verification observed: `node --test` (31/31 passing), `node --check` on all web JS, root demo regeneration + live HTTP server `HEAD`/`GET` smoke probe (`FINAL_ROOT_SMOKE_OK`).
  - Pending owner steps (not runnable offline): live Fly.io Sprite connector verification (`node curator.mjs probe`, `scan`, nightly `round`), public GitHub push/PR/merge, public demo deploy, and `@flydotio` Hack-mas submission form.
  - Engram mirror status: pending (`museo-de-los-horrores` not yet registered in Engram store; local `odd/tasks/museo-de-los-horrores.md` is authoritative).
- **L5 (2026-12-30)** — User UI feedback verbatim:
  > la verdad es que no me convence para nada
  Clarification answers: too corporate/dashboard-like with cards and upfront overload; user selected **Galería espacial inmersiva: pasillo/salas visuales con vitrinas de cristal iluminadas, focos, arte SVG/escena física por cada horror y recorrido tipo museo real (al estilo de la escena de Midnight Arcade)**. Reopening T5 to replace the dashboard layout with a full-viewport painted Canvas 2D nocturnal museum hall (`web/scene.js`), 6 physical illuminated glass vitrines with bespoke SVG horror artifacts on pedestals, focused 3-chapter curatorial modal, spotlight Autopilot Tour, and knitted holiday museum hall in Sweater Mode.
- **L6 (2026-12-30)** — User visual craft direction verbatim:
  > podrias dejarme un prototipo que no parezca tanto con ia, algo mas estetica navidad, con regalitos, intenta hacerlo lo mas profesional posible
  Rebuilding frontend (`index.html`, `web/scene.js`, `web/styles.css`, `web/app.js`) with authentic handcrafted low-res pixel-art aesthetic (`image-rendering: pixelated`, zero AI glassmorphism/neon-pills): warm Christmas Eve Museum Parlor with snow-lit arched windows, glowing pixel Christmas tree with ornaments & fairy lights, bitmap pixel marquee, 6 tactile wrapped pixel-art gifts (`regalitos`) under the tree (transforming into pixel knit sweaters in Sweater Mode), cream airmail exhibit postcards inside native `<dialog>` modals, and bespoke 240×140 pixel-art exhibit diorama paintings for every wing.
- **L7 (2026-12-30)** — User UI refinement verbatim:
  > me gustaria quitar lo del reloj, dejar en vista la estetica que se muestra con lo de "sueter feo" el fondo se ve bonito, quiero que sea el por defecto, pero sin los sueteres, quiero los regalos. por otro lado, me gustaria que mejoraras con animaciones suaves y cosas mas interactivas para el usuario, actualmente es simplemente dar click a regalos en el centro, no hay mucha interaccion
  Removed the 24h clock modal/filter, promoted the warm festive plum-and-gold Fair-Isle aesthetic to permanent default while keeping the 6 wrapped gifts (no sweaters), added smooth 60fps animated pixel scene (twinkling tree lights, chimney smoke, clickable moon shooting stars, clickable tree star sparkle bursts + curator quips, soft cursor snow sparkles, pixel confetti on unwrap/absolution), animated 240×140 exhibit dioramas, keyboard shortcuts 1–6, and interactive «¿Qué harías tú?» mini-dilemma per exhibit.
- **L8 (2026-12-30)** — User final visual & localization direction verbatim:
  > hermano, todos los proyectos que veo son feisimos; quisiera darle una repasada visual un segundito, le quitaria la parte de arriba con colores rojo verde amarillo y blanco, lo quitaria. por ultimo, dejaria todo en ingles (asi se debe entregar)
  > por cierto, cambiale el nombre, suena muy "peligroso" para algo de navidad
  Removed the top red/yellow/green/white striped banner (`.world::after`), refined visual spacing/buttons/typography, renamed the exhibition to **Coal & Commits** (*Santa's Archive of Questionable Git History*), migrated 100% of user-facing web UI, audioguides (`aura-2-thalia-en` + neural English voice ranking), lessons, redaction masks (`[REDACTED · ...]`), demo repos, CLI, and docs to English, while keeping bilingual search & commit detection intact.
