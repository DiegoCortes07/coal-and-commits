# Curatorship, Forensic Detectors & Zero-Leak Redaction

How `lib/detectors.mjs`, `lib/redact.mjs`, `lib/audioguide.mjs`, and `lib/lessons.mjs` turn real Git commit history into verifiable holiday exhibits.

---

## Wings I to VI in Detail

The README lists all 12 wings.

### Wing I · The Grand Monolith (`gran-commit-unico`)
- **Signals**: Non-merge commit with large blast radius (`>= 8` files or `>= 350` lines changed, or `>= 5` files & `>= 150` lines with an egregiously poor subject) paired with a vague message (`update`, `wip`, `changes`, `final`, `stuff`, `.`, or `<= 12` chars without Conventional Commit structure).
- **Evidence**: Full SHA, file count, `+additions / -deletions`, top affected files, redacted subject.
- **Lesson**: Atomic commits, `git add -p`, Conventional Commits, and PR slicing.

### Wing II · The Eternal Fix (`fix-eterno`)
- **Signals**: Streak of `>= 3` consecutive retry commits (within a 30-day gap) matching fix/retry patterns (`fix`, `fix2`, `again`, `pls work`, `typo`, `oops`, `hotfix`, `debug`, plus multilingual variants).
- **Evidence**: Complete SHA trail in `relatedCommits`, elapsed minutes, and repeatedly thrashed files.
- **Lesson**: Local reproduction, RED→GREEN regression tests, and pre-push checks.

### Wing III · The File That Never Sleeps (`archivo-inmortal`)
- **Signals**: Committed paths with manual versioning/backup suffixes (`final_final`, `_v2`, `_v3`, `_old`, `_bak`, `_backup`, `_copy`, `_temp`, `.orig`) and duplicate sibling clusters.
- **Evidence**: Exact file paths, introducing commit SHA, and detected sibling copies.
- **Lesson**: Use Git branches/tags instead of filename suffixes; exact `git rm` commands and `.gitignore` rules.

### Wing IV · 3 AM Panic (`madrugada-panico`)
- **Signals**: Commits whose author local clock (`parseLocalClock`; local Git keeps the author's own offset, and GitHub's UTC dates are moved to `--timezone`) falls between `01:00` and `05:30` inclusive. Higher severity between `02:30`–`04:45` or with panic keywords (`urgent`, `prod`, `crash`, `help`, `hotfix`, `deploy`).
- **Evidence**: Exact author local clock with offset, files touched, and subject.
- **Lesson**: Fatigue-induced regression rates, feature flags, staging gates, and automated rollback runbooks.

### Wing V · Delete, Regret, Paste (`borrar-y-pegar`)
- **Signals**: `Revert "..."` followed by `Revert "Revert ..."` / reapply, a file deleted (`removed`) and re-added (`added`) in a later commit, or consecutive mass deletion (`>= 120` lines) followed by mass re-addition on overlapping files.
- **Evidence**: Paired commit SHAs in `relatedCommits`, elapsed time, and affected files.
- **Lesson**: `git bisect`, feature flags, and canary deploys instead of ping-ponging `main`.

### Wing VI · The Redacted Vault (`boveda-censurada`)
- **Signals**: High-confidence secrets in added (`+`) diff lines or commit messages (AWS keys, `AWS_SECRET_ACCESS_KEY`, GitHub `gh[pousr]_`/`github_pat_`, Stripe, OpenAI/Anthropic, Slack, Google/Firebase `AIza...`, JWTs, Bearer tokens, PEM private keys, DB URLs with passwords, quoted/unquoted `.env` & JSON secret assignments excluding placeholders and `$VAR`/`${VAR}`/`process.env.*`) plus sensitive committed filenames (`.env*`, `credentials.json`, `*.pem`, `*.key`, `id_rsa`, excluding `.env.example`/`.sample`/`.template` and `*.pub`).
- **What does not count**: code expressions such as `generateToken(user)`, placeholders, weak sample passwords, expired JWTs, local database URLs, test, fixture and seed files, and `.env` or `.npmrc` files with only harmless settings. These are still masked everywhere, they just do not earn a Vault exhibit.
- **No trace**: the exhibit shows the kind of secret and a seal made with a private key. Repository, author, date, message, and path stay in `vault-private.json`. The sealed commit is left out of every other wing.
- **Share of the display**: at most 4 Vault exhibits, 2 per repository. The rest of the room is split between wings, and between repositories inside each wing.
- **Zero-leak invariant**:
  - Always `critical` severity.
  - Raw secret values are **never** stored in JSON, audioguide scripts, Pinecone vectors, Box dossiers, or HTML — every match is replaced immediately with `[REDACTED · <type> · <n> chars]`.
  - Diff removal lines (`-`) are excluded from accusation so cleanup commits aren't penalized, while `redactText` still scrubs every output field universally.
- **Lesson**: Immediate credential rotation, `git filter-repo` history purge, GitHub Push Protection, and moving credentials into **Fly.io Sprites Connectors**.
