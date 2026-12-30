# Fly.io Hack-mas Submission Checklist — Coal & Commits

**Deadline:** January 1, 2027, 23:59 Pacific Time (January 2, 2027, 04:59 Santiago).

## Hackathon Requirements

- [x] **Personal agent built for a Fly.io Sprite** (`curator.mjs`, zero-dependency Node.js 22+, deploys via `git archive`).
- [x] **Sprites 2 connector integration** (`lib/connectors/github.mjs` with strict `http://sprite.internal/v1/gateway/github` validation and zero tokens on disk) plus optional adapters for **Deepgram**, **Pinecone**, and **Box** with `node curator.mjs probe`.
- [x] **Finished, polished interactive web experience**: handcrafted pixel-art winter scene with animated tree lights, chimney smoke, shooting stars, 6 wrapped gifts, cream holiday postcards, live animated 240×140 exhibit dioramas, voice audioguides + Guided Tour, quick engineering dilemmas, interactive absolution + `remediation-plan.md`, Zero-Trust provenance drawer, and `@flydotio` SVG postcards.
- [ ] **Owner live Sprite run**: follow [docs/sprite.md](sprite.md) (`probe` + `scan` + `round`) inside your Sprite.
- [ ] **Public GitHub repository**: merge branch and push publicly (test link while signed out).
- [ ] **Public live demo**: host via `node curator.mjs serve` on Fly.io or publish the generated static bundle (opens with no sign-in).
- [ ] **Social post tagging `@flydotio` + official Hack-mas entry form**: submit public repo URL, demo URL, and short description.

## Form Description (Ready to Copy)

> **Coal & Commits** is a personal holiday curator living on a Fly.io Sprite. Using the read-only Sprites 2 GitHub connector (zero tokens on disk), it audits your public repos and wraps your naughtiest commits — giant "update" dumps, eternal fix streaks, `final_v2` ghost files, 3 AM hotfixes, revert ping-pong, and secrets redacted at ingestion — into interactive pixel-art gifts under a Christmas tree, complete with real Git evidence, ~20 s audioguides (Deepgram), hybrid search (Pinecone), nightly rounds (Box), and actionable remediation checklists.

## Social Post Draft (`@flydotio`)

> Built **Coal & Commits** for #FlyHackmas: a personal curator on a Fly.io Sprite that scans my public GitHub repos through the Sprites gateway (zero tokens on disk) and wraps my naughtiest commits under a pixel Christmas tree — with real Git evidence, 20 s audioguides, zero-leak secret redaction, and remediation checklists.
>
> Code: `<REPO-URL>` · Live Demo: `<DEMO-URL>` · @flydotio
