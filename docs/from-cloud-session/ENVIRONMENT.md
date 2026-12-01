# How the cloud session worked (2026-11 … 2026-12-01)

The cloud session ran in an Anthropic cloud sandbox (Linux, root, hostname `vm`, outbound only through a proxy; SSH out was
blocked, so it never touched 92.39.53.229 directly). Deploys went through GitHub: push to `main` of
tintsemaria-netizen/cyprus_taxi → the old server's systemd autodeploy timer pulled and ran `scripts/deploy.sh`
(health gate + rollback). No secrets were ever in this sandbox except the local test values below.

## Local stack

- Project: `/home/claude/cyprus_taxi` (git clone, `main` tracked origin/main).
- Postgres 16 started by hand, data dir `/tmp/pg/data`, port 5432, socket `/tmp`:
  `scripts/loose/up.sh` (starts Postgres if needed, then `next dev -p 3000` if `/api/v1/health/ready` is not 200).
  Postgres died often in the sandbox → just run `up.sh` again.
- Databases: dev DB from `DATABASE_URL` in `/tmp/dev.env`; tests use the same server, DB `taxi_cyprus_test`
  (`scripts/loose/test-env.sh` rewrites the DB name).
- `/tmp/dev.env` keys (values local/fake, not copied): `DATABASE_URL`, `APP_BASE_URL=http://localhost:3000`,
  `SESSION_SECRET` / `TRACKING_RECEIPT_SECRET` (random local), `DEMO_MODE`, `NEXT_PUBLIC_MAP_STYLE`,
  `NEXT_PUBLIC_MAP_STYLE_URL`, `NEXT_PUBLIC_MAP_STYLE_URL_LIGHT` (MapLibre/OSM style, because there was no Google key
  locally — `up.sh` unsets `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`). Local test password: env `LOCAL_TEST_PASSWORD`
  (was a plain dev value; replaced in the copied scripts).
- Optional for applicant screens: `SMS_ALLOW_DEV_OTP=true SMS_DEV_OTP_ALLOWLIST=+35799777321`.
- Fake Google for OAuth tests: `scripts/loose/fake-google.mjs` + `GOOGLE_OAUTH_TOKEN_URL_DEV` (ignored in production).

## Routine before every deploy («заливай»)

```
git fetch; git checkout main; git reset --hard origin/main     # another session pushed to main often
git merge --no-ff <branch>
bash /tmp/up.sh                                               # Postgres up
. /tmp/test-env.sh
npx prisma generate && npx prisma migrate deploy
rm -rf .next/types .next/dev/types && npx tsc --noEmit
npx vitest run                                                # ~590 tests; known flaky in parallel: cars, applications,
                                                              # reliability, driver-phone-login, privacy (pass alone)
git checkout -- CLAUDE.md                                     # next dev re-adds its block
git push origin main
sleep 240; curl https://il-y.taxi/api/v1/health/ready
# then crawl JS chunks for a data-testid marker of the change (passenger pages need cookie ily_welcome_seen=1)
# then append to docs/HANDOFF.md, commit, push
```

Lint: 8 react-hooks errors existed before and were left alone.

## Screenshots / mockups

- Playwright scripts in `scripts/pw/*.mjs` (Chromium headless, sizes 390×844 and 320×480 «fits the screen» rule).
  `node_modules` of that folder not copied (`npm i playwright`).
- Mockups were static HTML (`scripts/mock`, `scripts/notif` for push texts) rendered with `shot.mjs`.
- Seeds for local scenarios: `scripts/pairseed/*.ts` (ride-share pairs), `scripts/loose/mkride.ts`.

## Local-only test data (never on the live site)

- Logins from `prisma/seed.ts` (needs `DEMO_MODE=true` + `DEMO_PASSWORD`): admin / dispatcher / andreas / maria / petros.
- `buh` — ACCOUNTANT role, made locally for /books screenshots.
- Demo fleet data on «Limassol Cabs» — local only.

## Installed by hand in the sandbox

Postgres 16, ffmpeg, Python Pillow, fluidsynth/tinysoundfont + GeneralUser GS SoundFont (`/tmp/sf`, 129 MB, not copied —
free download) for the offer melodies (`scripts/ringtones/offer_melodies.py` in the repo makes the mp3s).

## Not copied on purpose

`/tmp/pg` (local test DB), `/tmp/sf` (SoundFont), `/tmp/ne` (Natural Earth geojson), `/tmp/ovt` (Overture parquet),
`/tmp/osm` downloads, `/tmp/bt` (copy of the original «Taxi-Cyprus-Claude-Repo-Package», already in Git history —
only its images were kept), downloaded live JS bundles (contain the public browser key), browser caches,
android-driver build output, __pycache__, AGENTS.md.
