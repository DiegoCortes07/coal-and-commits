# Running Coal & Commits on a Fly.io Sprite

**Owner runbook.** Automated tests (`node --test`) and `demo` mode run 100% offline and do not prove a live Fly.io Sprite connection. Follow these steps inside a **Sprites 2** Sprite you control to audit your own public GitHub repositories and verify optional partner connectors (`deepgram`, `pinecone`, `box`).

---

## 1. Create or Select a Sprite

Use your Fly.io account and the organization that owns your Sprites 2 connectors. Replace `YOUR-ORG` consistently:

```sh
fly sprites create -o YOUR-ORG coal-and-commits --skip-console
ssh coal-and-commits--default--YOUR-ORG@sprites.dev
```

Inside the Sprite, verify Node.js 22+, Git, and `tar`:

```sh
node --version
git --version
tar --version
```

---

## 2. Check Available Sprites 2 Connectors

Inspect the connectors configured for your organization:

```sh
sprite-env connectors find github
sprite-env connectors find deepgram
sprite-env connectors find pinecone
sprite-env connectors find box
```

- **GitHub (required for `scan`)**: authenticate your personal GitHub account in Fly's dashboard and restrict access to this Sprite with read-only **GET** routes:
  - `/user`
  - `/user/repos`
  - `/repos/{owner}/{repo}`
  - `/repos/{owner}/{repo}/commits`
  - `/repos/{owner}/{repo}/commits/{sha}`
- **Deepgram, Pinecone, and Box (optional partner connectors)**: if connected (`match: "connected"`), the curator activates them automatically with zero credentials on disk. If unavailable or restricted, the museum runs cleanly with local fallbacks (browser voice/subtitles, local BM25 search, and `archive/trail.json`).

Exit the remote shell (`exit`) before sending the archive.

---

## 3. Transfer Only the Application Archive

From your committed local checkout (excluding `.git`, local runs, and secrets):

```sh
git archive --format=tar --prefix=coal-and-commits/ -o ../coal-and-commits.tar HEAD -- curator.mjs package.json index.html lib web docs README.md
tar -tf ../coal-and-commits.tar
scp ../coal-and-commits.tar coal-and-commits--default--YOUR-ORG@sprites.dev:/home/sprite/coal-and-commits.tar
ssh coal-and-commits--default--YOUR-ORG@sprites.dev
```

Inside the Sprite, extract and run the zero-secret connector diagnostic:

```sh
cd /home/sprite
test ! -e coal-and-commits && tar -xf coal-and-commits.tar
cd coal-and-commits
node curator.mjs probe
```

Confirm `github` shows `connected` with `http://sprite.internal/v1/gateway/github...`. Never paste raw discovery output into public issues or recordings.

---

## 4. Run Your First GitHub Scan

Start with one small owned public repository, then run a broader scan:

```sh
node curator.mjs scan --repo OWNER/REPO --out .museo/first-scan
node curator.mjs scan --max-repos 8 --max-commits 40 --timezone America/Santiago --out .museo/github-gallery
```

Inspect `.museo/github-gallery/receipt.json` privately:
- Verify `source: "github"`, `provenance.zeroTokensOnDisk: true`, and compare a reported commit SHA against GitHub.
- GitHub's API reports commit dates in UTC, and a Sprite's clock is in UTC too. Pass `--timezone` with your own zone or the late-night and weekend wings will read the wrong hours.
- If **The Redacted Vault** flags any commit, confirm the value is replaced with `[REDACTED · ...]` and rotate that credential immediately. The museum hides where it came from; the real commit is in `vault-private.json` inside your state folder.

---

## 5. Nightly Curatorial Rounds

Run incremental rounds that keep existing exhibits, preserve generated Deepgram MP3s, append `state/rounds.jsonl`, and archive the SHA-256 trail:

```sh
node curator.mjs round --mode scan --timezone America/Santiago --state /home/sprite/museo-state --out /home/sprite/museo-live
```

Sprites sleep when idle, so a `crontab` inside one may not fire. From your own computer, create an automation that wakes it at 3:33 AM:

```sh
fly sprites automations create -o YOUR-ORG coal-and-commits nightly-round --cron '33 3 * * *' --timezone America/Santiago --exec --after sleep_if_woken --timeout 10m -- /bin/sh -c 'cd /home/sprite/coal-and-commits && node curator.mjs round --mode scan --timezone America/Santiago --state /home/sprite/museo-state --out /home/sprite/museo-live'
fly sprites automations run -o YOUR-ORG coal-and-commits nightly-round
```

The state folder also holds `vault-key`, the private key behind the Vault seals. Keep the folder between upgrades and never publish it.

---

## 6. Serve the Live Museum (or Copy Static Bundle)

From your own computer, register the server on port 8080 and open the Sprite's URL to the public:

```sh
fly sprites services register -o YOUR-ORG -s coal-and-commits http --port 8080 -- node /home/sprite/coal-and-commits/curator.mjs serve --dir /home/sprite/museo-live --host 0.0.0.0 --port 8080
fly sprites config update -o YOUR-ORG coal-and-commits --url-auth public
```

Or copy a generated exhibition locally to open offline via `index.html`:

```sh
scp -r coal-and-commits--default--YOUR-ORG@sprites.dev:/home/sprite/museo-live ./.museo/sprite-snapshot
```
