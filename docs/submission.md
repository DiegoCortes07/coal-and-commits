# Fly.io Hack-mas Submission — Coal & Commits

**Deadline:** January 1, 2027, 23:59 Pacific Time.

## Project Highlights

- **Personal holiday curator on a Fly.io Sprite** (`curator.mjs`, zero-dependency Node.js 22+, deploys via `git archive` or `Dockerfile` / `fly.toml`).
- **Sprites 2 connector integration**:
  - **GitHub**: strict `http://sprite.internal/v1/gateway/github` validation, zero tokens on disk, read-only `scan` by default, and allowlist-gated Draft PR proposals (`--allow-pr-repo`, `coal-commits/*` branches only, `main`/`master` hard-blocked).
  - **Box**: bidirectional cross-night memory (`loadMemoryFromBox` + versioned `saveMemoryToBox`) plus curatorial dossier archival.
  - **Deepgram & Pinecone**: optional ~20 s `aura-2-thalia-en` MP3 audioguides and hybrid RRF vector search, degrading cleanly offline.
- **Zero-Link Vault Sealing**: leaked credentials are redacted at ingestion, the exhibit shows no repository, author, date, message, or path, the sealed commit appears in no other wing, and the private mapping stays local-only (`0o600`, blocked over HTTP).
- **Interactive Holiday Museum**:
  - **North Pole Git Scanner** centerpiece with live animated sleigh & snowfall scan for any public GitHub profile or repo (`/api/try-github` + static browser fallback).
  - **12 dynamic curated categories** wrapping 100%-openable pixel-art gifts under the tree with animated 240×140 dioramas, voice audioguides, engineering dilemmas, and Draft PR previews.
  - **Generative Pixel-Art Ugly Christmas Git Sweater** auto-unlocked once every gift under the tree is unwrapped, ready to export as `.png` and share with `@flydotio`.

## Short Description

> **Coal & Commits** is an autonomous holiday curator that lives on a Fly.io Sprite. Overnight, it wakes up using Box cross-night memory, audits your public GitHub repos through the Sprites 2 gateway (zero tokens on disk), seals any leaked secrets without exposing commit links, and proposes a safe Draft PR on an authorized branch. In the morning, unwrap dynamic pixel-art gifts under the tree — or paste any public GitHub link live — and unlock a procedurally knitted Ugly Christmas Git Sweater woven from your real Git history.

## Social Post Draft (`@flydotio`)

> Built **Coal & Commits** for #FlyHackmas: an autonomous holiday curator on a Fly.io Sprite using GitHub + Box connectors (zero tokens on disk). Paste any public GitHub link to unwrap your naughtiest commits under a pixel Christmas tree — and unlock your custom Ugly Christmas Git Sweater (.png) once every gift is opened!
>
> Code: https://github.com/DiegoCortes07/coal-and-commits · Live demo: https://coal-and-commits-camlp.sprites.app/ · @flydotio
