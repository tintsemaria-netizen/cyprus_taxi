# Answers from the cloud session (2026-12-01) — Part B

Source: memory of the chats (this session's own summaries) + docs/HANDOFF.md + git. «не знаю» where unknown.

## 1. In progress at the stop

- Server move (this chat): new server 2.31.15.101 set up (Docker, nginx, fail2ban, swap), bundle 7616d94 cloned,
  export via superadmin done by the server Claude. Open: fresh secrets vs. old ones (no access to 92.39.53.229),
  Cloudflare record `new` → 2.31.15.101 (operator), Google keys (operator types them on the server), passwords /
  push subscriptions cannot be carried (temporary passwords, re-allow notifications).
- Waiting for the operator's answer (proposals shown as mockups, not built):
  - 6-item proposal list of 2026-11-30 night (HANDOFF): demand map, trip wishes (child seat/pet…; extra charge?),
    driver rest, hotel/company ordering (monthly invoice?), favourite driver, «Мои оценки».
  - Pair-order mockup «5 or 7 min» — superseded: deployed 2026-12-01 with default 15 min (operator).
  - «Когда готовы выехать» instead of «крюк», contact phone for guest orders — waiting.
  - Word «автопарк» in the dispatcher search hint — asked 2026-11-29, no answer.
- Promised / to do when outside things exist: Resend key (e-mail receipts; clear SKIPPED/ waiting queue), Twilio
  (SMS login codes, invitation SMS, then turn `PASSENGER_GUEST` and passenger SMS codes back on), ClamAV
  (needs RAM — now possible on 8 GB), staff 2FA enforcement, backup restore check on the new server.
- Operator's own checks on the phone, not reported back yet: offer melodies (xylophone / bells / trill), the silent
  GPS-off sheet for drivers, airport meeting point for pre-booked pairs.
- Lawyer review of the passenger-route privacy paragraph (src/lib/legal.ts en/ru/el) — operator to send.
- Branches not merged: `briefing-docs` (lawyer/accountant briefing PDFs, images in images/briefing), `free-map`
  (waiting for the Google bill decision, docs/todo/FREE-MAP-AND-PLACES.md); `offer-tones` obsolete (replaced by
  offer-melodies); `android-driver` dropped by the operator for now.

## 2. Chat agreements not written in CLAUDE.md / HANDOFF

- Words: «покажи» = build on a branch and show screenshots, NO deploy; «заливай» = merge to main + deploy + verify
  live; «дальше» = next item of the list.
- The operator writes in Russian (often voice / phone); answer in Russian, short, step by step, with screenshots.
- Never take keys, passwords, SSH keys, GitHub / Claude login codes in chat — the operator was told so (he once
  pasted a GitHub device code; it was refused).
- GPS rules agreed in chat (all deployed and in HANDOFF): before pickup a lost GPS cancels nothing; during the trip
  10 s without GPS = gap, no sound, no admin notification (only the record), passenger phone point every 2 min with
  consent on by default, top of the estimate without waiting when uncovered ≥ 60 s; «silent» counted in reliability
  from 3 min.
- Offer sound: a melodic repeating tune like Yandex Go («как будильник, сразу сигнал»), operator chose 3 melodies.
- Demo mode: off for clients; Claude may still use demo data only locally.
- Military no-go zones: all added switched OFF; grouped UK / CY / TR / airports+ports / other.
- Airport: one pickup point per airport for now; ask again only if he sets a second one.

## 3. External accounts and services

- Google Cloud: browser key + Map ID (vector, dark) and a server key (`GOOGLE_MAPS_SERVER_API_KEY`), Google sign-in
  OAuth client (`GOOGLE_OAUTH_CLIENT_ID/SECRET`, redirect URIs il-y.taxi + cyprustaxi). Used APIs: Maps JS,
  Geocoding, Routes; Places (New) and Cloud Translation were OPEN (enabled? не знаю). Browser key was to be
  restricted to cyprustaxi.ackedberryes.store; il-y.taxi added? не знаю. Server key IP restriction — не знаю.
  Project owner account — не знаю (probably the account the repo/old server belongs to — Maria's?).
  Values: есть, в deploy/.env.production и docs/GoogleMaps на старом сервере.
- Cloudflare: fronts il-y.taxi and cyprustaxi.ackedberryes.store, SSL «Full» with a self-signed origin cert
  (/etc/nginx/taxicy-ssl on the old server). http→https by the app (301 checked 2026-12-01). Owner account, WAF,
  page rules — не знаю. www.il-y.taxi did not answer from the sandbox on 2026-12-01 — check the DNS record.
- MapTiler: earlier map provider (streets-v2-dark), replaced by Google; account / key restrictions — не знаю.
- Hetzner: operator's account, server «ily-prod» nbg1, 8 GB, daily backups ON, Cloud Firewall advised (22/80/443+ICMP).
- Old server 92.39.53.229: provider and owner — не знаю; the operator has no access (needs the hosting panel).
- Twilio: credentials file `Twilio` (root-owned) in the project root on the old server, gitignored; not wired into
  the app (SMS codes off). Account owner — не знаю.
- Resend: not set up (operator was given steps: add domain il-y.taxi + Cloudflare Domain Connect, RESEND_API_KEY,
  EMAIL_FROM).
- Telegram watchdog: script + cron exist; bot token/chat id were «waiting on owner» — set or not, не знаю.
- Domains il-y.taxi and ackedberryes.store: registrar / owner — не знаю.
- App Store / Google Play: not published; «store-ready» work done in code; accounts — не знаю / none.
- Mail, bank: no bank connection (fleet payouts are manual marks + hook for later); company mail — не знаю.
- GitHub: old repo tintsemaria-netizen/cyprus_taxi (operator cannot log in), new main repo zimonidis-star/cyprus_taxi.
- Claude: operator's account (Max), Claude Code on the new server with Remote Control.

## 4. Old server, outside Git (all «есть, где лежит», values not known here)

- `deploy/.env.production` (all keys: Google, VAPID, SESSION_SECRET, TRACKING_RECEIPT_SECRET, DB, ClickHouse…).
- `docs/GoogleMaps` (keys notes), `Twilio` file in the repo root, `deploy/secrets/telegram.env` (if filled).
- nginx: /etc/nginx/sites-available/il-y-taxi.conf + cyprustaxi.conf, /etc/nginx/taxicy-ssl/.
- systemd taxicy-autodeploy.* + /usr/local/sbin/taxicy-autodeploy.
- root cron: watchdog every minute (`# taxi-watchdog`), `deploy/backup.sh` daily 03:30 UTC (encrypted PG + uploads),
  old crontab copy deploy/watchdog-state/cron.bak.
- docker-compose.override.yml or local edits — не знаю.

## 5. Earlier Claude sessions

- This cloud session (since 2026-11-25 in this sandbox; earlier cloud sessions before it, same workflow) — everything
  it knew is in HANDOFF + this folder.
- Older sessions on the old server under `claudeuser` built the beta (Tasks 001–012, 2026-09…10, cyprustaxi beta).
  What they left outside Git — не знаю (see item 4 for what HANDOFF names).
- There is no reachable Claude on the old server now.
- Claude memory files: none (~/.claude/projects/*/memory did not exist in this sandbox).

## 6. Test phones and people

- Accounts known: drivers petros, andreas, maria (originally demo seed names, kept for the operator's tests), Alex,
  Ilias (operator); 2 staff (operator superadmin + one more — не знаю who); 12 passengers (mostly tests).
- Who holds which phone — не знаю. App = installed PWA (iPhone Safari «На экран Домой», Android Chrome).
- After the move: open the new site, log in with the temporary password, set an own one, allow notifications and
  location again; drivers re-allow location «Always/while using» and test one offer sound.

## 7. Trip chat content

Не знаю — the cloud session never read the live database. As far as known all trips were tests.

## 8. IL-Y elsewhere

- This Claude.ai Project «https://il-y.taxi/» (no docs in it), pinned chats «saiti dlya taksi v google»,
  «Sozdanie sayta v Google» (operator's claude.ai) — content не знаю.
- Briefing PDFs for lawyer/accountant (EN/EL/RU) sent to the operator, also in images/briefing here.
- Files sent to the operator's phone: cyprus_taxi.bundle, ily-live-settings JSON.

## 9. To continue exactly from here

- Read HANDOFF top entries (2026-12-01 move + pair order), PARKED LIST, docs/todo/*.md.
- `docs/migration/ily-live-settings-2026-12-01.json` = public admin snapshot (zones with points).
- Use ENVIRONMENT.md for the test routine; keep the «покажи / заливай» convention and the CLAUDE.md UI rules.
- First tasks after the switch: Cloudflare A il-y.taxi → 2.31.15.101 (with the operator's yes), autodeploy from
  zimonidis-star, backups + restore check, watchdog Telegram, then the waiting list above.
