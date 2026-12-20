# RoadSense

**Your phone feels the road. The next rider is warned before the hazard, at their own speed.**

Live app: https://roadsense-n9uw.onrender.com · Android app (free APK): https://github.com/dark123-art/road-safety/releases/latest/download/RoadSense.apk · Real ride replay: https://roadsense-n9uw.onrender.com/replay

## 1. Theme and problem

**Theme: Safer Speeds on Rural Roads and Highways.**

In 2024, rural areas had 70.8% of India's road deaths, over-speeding was linked to about 70% of crashes, and two-wheeler riders were 46.2% of those killed (hackathon theme brief, MoRTH data). Potholes alone killed 9,438 people in 2020–2024 (government data shared in Parliament). A pothole or unmarked speed breaker at 50 km/h leaves a rider under a second to react, and nothing tells the next rider that someone already hit it.

## 2. Solution overview

RoadSense turns the phones riders already carry into road sensors.

- **Feel the road.** A phone on the handlebar, in a pocket or in a bag detects potholes, speed breakers and rough roads from its motion sensor and GPS. On Android it keeps working with the screen off.
- **Confirm with the crowd.** A hazard is confirmed only when 3 different riders feel the same spot (within 15 m), so one rider's false jolt never warns anyone.
- **Slow the next rider.** A rider approaching a hazard faster than its safe speed hears a warning up to 300 m ahead, in English, Tamil or Hindi: *"Slow down! Speed breaker in 70 metres. You are at 24. Slow to 15."*
- **Choose a safer route.** Navigate compares up to 3 road routes by the hazards riders have felt on each (Safe vs Fast).
- **Guide the repairs.** Road officers get a map, a ranked fix list and a printable report.

Users: two-wheeler riders (warnings, navigation), delivery fleets (riders as sensors), and block/district road offices (fix list).

## 3. How it works

```
Phone sensors (50 Hz motion + GPS)
   → Detector (lib/detector/engine.ts): filter road noise, score each jolt, name it
      (pocket/bag: short sharp jolt = pothole, longer = speed breaker, long shaking = rough road)
   → Saved on the phone first (IndexedDB) with 7.5 s of signal; works offline
   → Uploaded (POST /api/detections) to Supabase (PostgreSQL)
   → Hazard map: 3 riders within 15 m = confirmed; type by majority vote (lib/hazard-store.ts)
   → Warnings while riding (hooks/use-ride.ts): speed-aware, spoken (lib/voice.ts), 3 languages
   → Navigate (/navigate): OSRM road routes ranked by hazards; OpenStreetMap place search
   → Fix list and report for officers (/fixes, /report)
```

Web app: Next.js 16, React 19, TypeScript, Tailwind, Leaflet + OpenStreetMap. Android: Capacitor with a native foreground sensor service (Java). Hosting: Render. Database: Supabase. Builds: GitHub Actions.

## 4. Setup and run

```bash
pnpm install
pnpm dev          # http://localhost:3000  (works without a database: data is kept in ./data)
pnpm test         # 24 tests, including a replay of a real ride
pnpm build && pnpm start
```

Phones only share motion sensors and GPS with **https** pages, so to try it on a phone use the live link above, or deploy (see *Deploy the website on Render*). To try without riding: Ride → **Demo ride** → Start ride, or open **/replay**. Android app build, Supabase and Render setup are below under *Technical details*.

## 5. Data and components

| Item | Cost |
|---|---|
| Rider's own Android or iPhone | ₹0 extra |
| Optional handlebar phone mount | about ₹300 |
| Website hosting (Render) | free tier, or about US$7 a month for always-on |
| Database (Supabase) | free tier |
| Maps, place search, routes (OpenStreetMap, Photon, Nominatim, OSRM) | free public services |
| Android app | free APK, built by GitHub Actions |

**Data:** every detection is stored with its time, position, speed, phone position and a 7.5 s signal clip. A real test ride (101 clips and 68 tapped hazards, with no positions or ids) is in `tests/fixtures/pocket-ride-2026-12-20.json.gz`.

## 6. Results

**Method.** Real rides on city roads in Chennai on 20 December 2026. Riding phones were in pockets; the pillion tapped each real hazard on a second phone with our **Hazard marker** (`/mark`). A detection counts as catching a hazard only within 1.5 s of a tap; random taps would match about 30% at that window.

| Test | Result |
|---|---|
| Ride 2: 3 phones (OPPO Reno 12, OPPO K13, iQOO), 85 tapped hazards | one phone caught 52%, 62% and 55%; **three phones together felt 67 of 85 (79%)** |
| Jolts felt by 2–3 phones at the same moment | 50 of 69 matched a tap (72%); some of the rest were real bumps that were not tapped |
| Ride 1: tuning on 68 tapped hazards (101 detections) | a minimum-shake rule cut false alarms **50 → 29 (−42%)**, hits 43 → 41; it held on the two phones it was not tuned on |
| Hazard type, pocket | old rule 30% right (57 of 189); new rule 52–64% on the ride it was not fitted to; **99 of 108 speed breakers named right** |
| Map on the test road | 57 of 59 confirmed hazards are speed breakers (before the fix, 56 of 58 showed as potholes) |

**Where it fails, honestly:** one phone in a pocket misses about 4 in 10 hazards (RoadSense relies on several riders); mild rough road is often missed; only 15 potholes have been tapped, and about half were named right; all tests were on city roads at 15–35 km/h, in the evening; the handlebar mount has not yet been tested against taps; one phone stopped saving signal clips during a ride (cause not yet found); on iPhone the screen must stay on.

Automated tests: `pnpm test` (24 tests: detector on simulated rides, the real ride replay, tap matching, route geometry, voice text).

## 7. Demo and pitch links

- Demo video (2 minutes): *add Google Drive link*
- Pitch deck: *add Google Drive link*
- Live app: https://roadsense-n9uw.onrender.com · Real ride replay: https://roadsense-n9uw.onrender.com/replay

## 8. Team

- **Sanjeev U**
- **Dominic**

## Technical details

### Run it

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # detector checks (Node 22.18 or newer)
pnpm typecheck
pnpm build && pnpm start
```

Phones only give motion sensors and GPS to **https** pages. To try on a phone, deploy it, or run `cloudflared tunnel --url http://localhost:3000` and open the https address it prints, in Chrome or Safari (not inside WhatsApp or Instagram).

### Install it as an app

RoadSense is an installable web app (PWA): one website that riders also add to their home screen.

- **Android (Chrome):** open the site and tap **Install** in the top bar (or ⋮ menu → *Install app*).
- **iPhone (Safari):** tap **Install** for the steps: Share → *Add to Home Screen*.

The installed app opens full screen, works with no signal (every screen is saved on the phone; detections upload when the signal returns), and keeps the map tiles you have already looked at. The service worker is `public/sw.js`; bump `VERSION` in it if you change what it saves.

### Android app (free, detects with the screen off)

The same app, wrapped as a native Android app (Capacitor). A native foreground service
(`android/app/src/main/java/app/roadsense/rider/RideSensorService.java`) reads the motion sensor and GPS during a
ride, so detection keeps running with the screen off and the phone in a pocket; a "RoadSense is detecting"
notification shows meanwhile, with a Stop button. Readings are handed to the same JavaScript detector as the website
(`lib/sensors/native-source.ts`), so both detect identically, and hazard warnings are spoken with Android's own voice.

**Built for free by GitHub Actions** (`.github/workflows/android.yml`) on every push to `main`:

1. Once: repository **Settings → Secrets and variables → Actions → Variables → New variable**:
   `ROADSENSE_URL` = your website address, e.g. `https://roadsense-xxxx.onrender.com`.
2. Push to `main` (or *Actions → Android app → Run workflow*). After about 5 minutes the APK is published at
   `https://github.com/<owner>/<repo>/releases/latest/download/RoadSense.apk`. The website's Ride screen links to it on Android.
3. Riders open that link on the phone, allow *Install unknown apps* once, and install. New builds install over the old one.

The app shows the live website, so screen and server changes reach riders without a new APK; rebuild only when
`android/`, `capacitor.config.ts` or `native-shell/` change. Without signal the app opens from its saved copy.

**Signing key.** Builds are signed with the test key in `android/app/roadsense-test.keystore` (in this repo, so anyone
could sign with it). Before giving the app out widely, make your own and add it as secrets; an app installed with one key
can only be updated by the same key, so riders would reinstall once when you switch:

```bash
keytool -genkeypair -keystore roadsense.keystore -alias roadsense -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 roadsense.keystore   # paste the output as the secret ANDROID_KEYSTORE_BASE64
```

Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`roadsense`), `ANDROID_KEY_PASSWORD`.
Keep `roadsense.keystore` safe and out of git.

**Phones that stop background apps** (Xiaomi, Oppo, Vivo, Realme, some Samsung): Ride settings has a
*Battery: no restrictions* button that opens the right setting.

Developing locally needs Node 24 and Android Studio: `pnpm install`, `ROADSENSE_URL=https://… npx cap sync android`,
then open the `android/` folder in Android Studio. iPhone is not included (Apple requires a Mac and a paid account).

### Deploy the website on Render (free)

1. **Supabase** (permanent storage): create a free project at supabase.com → *SQL Editor* → paste and run `supabase/migrations/0001_detections.sql`. Then *Project Settings → API*: copy the **Project URL** and the **service_role** key.
2. **Render:** *New → Blueprint* → pick this repo. It reads `render.yaml` and asks for `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: paste the two values.
3. Open the `https://….onrender.com` address on your phone and tap **Install**.

Free Render services sleep after 15 minutes without visitors; the first visit after that takes about a minute. Detections are safe meanwhile (on the phone, then in Supabase).

### Going public: sign-in, privacy, safety limits

The public site shows **real reports only**. Made-up demo hazards appear only on a phone that picks *Demo ride*, and demo reports never reach the server.

**Sign-in (email code, no password).** It turns on with `SIGN_IN=1` once Supabase is set (do the email steps below first), and it is optional: everyone's rides count, and signing in links a rider's phones into one rider. Set `REQUIRE_SIGN_IN=1` to count only signed-in riders (one person, one rider, harder to game). Set it up once in Supabase:

1. **Authentication > Sign In / Providers > Email**: on. Turn **Confirm email** on.
2. **Authentication > Emails > Templates > Magic Link**: put the code in the email, for example `Your RoadSense code is {{ .Token }}`. Do the same in **Confirm signup**. Without `{{ .Token }}` riders get a link instead of a code.
3. Supabase's built-in email sends only a few emails an hour. For real use, add free custom SMTP (for example Resend) under **Authentication > Emails > SMTP Settings**.

**Privacy.** `/privacy` says what is collected and why. The first real ride asks once for agreement. *Delete my data* removes the phone's detections, and the account's on any phone, from the server and the phone. The account itself can be deleted too. Public lists never show rider ids, accounts or emails.

**Abuse limits.** Each IP and each rider has a rate limit (reports 30 a minute a rider, sign-in codes 3 per 10 minutes an email). "Repaired" marks count only from emails listed in `OFFICER_EMAILS`.

**Your own Android signing key.** Add the 4 secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` (Settings > Secrets and variables > Actions > Secrets). Without them the app is signed with the public test key in this repo, which is fine for testing but not for the public. Keep the key file safe and out of GitHub. Phones with a test-signed app must uninstall once when you switch keys.

### Screens

| Tab | What it does |
| --- | --- |
| **Ride** | Live detection with the phone's sensors (or **Demo ride** with simulated sensors). Pauses with a clear reason when GPS is worse than 35 m or speed is under 10 km/h. Mark each detection Real or False. |
| **Overtake** | Single-overtake simulator and road audit for overtaking squeeze. |
| **Map** | Hazards confirmed by several riders, and the audited road coloured by squeeze risk. |
| **Detections** | **Every** detection from every rider on a map and in a list. Filter by rider, date, Real/False mark, phone position and hazard type. Open one to see its signal. Export CSV. |
| **Fix list / Report** | Ranked list and printable report for road officers. |
| **Tune detection** | Move the detector's thresholds and see right away what they would have done on the saved detections and recorded rides. Save to use them on the next ride. |

### How every detection is stored

```
phone sensors ─► detector ─► IndexedDB on the phone ─► POST /api/detections ─► file or Supabase
                     │            (works offline,             (retried until the
                     │             survives reloads)           server confirms)
                     └─► POST /api/reports ─► hazard list (confirmed when 3 different riders agree)
```

Each detection keeps: time, type, jolt (m/s²), score and the threshold in use, speed, position and GPS accuracy, phone position, sensitivity, source (`phone`, `test`, `demo`), the rider's Real/False mark, and **7.5 seconds of raw signal** (6 s before to 1.5 s after) so it can be replayed with new settings. About 5 KB each.

- **On the phone:** IndexedDB (`roadsense` database). Demo-ride detections stay here only.
- **On the server:** chosen by environment variables (see `.env.example`):
  - **Supabase** (recommended for any hosted deployment): set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and run `supabase/migrations/0001_detections.sql` once in the Supabase SQL editor.
  - **File** (default): `data/detections.jsonl`. Good on your own computer or a server with a persistent disk. **Render free tier and Vercel wipe it**, so use Supabase there.
- After a server restart, the hazard list is rebuilt from the stored real-phone detections (those not marked False).
- A rider can change (mark Real/False) only their own detections. Rider ids are random and anonymous.

API: `GET /api/detections?since=<ms>` (add `&clips=1` for signals, `?id=<id>` for one), `POST /api/detections` with `{ "detections": [...] }` (up to 100).

### How to tune the detector

1. Ride with **Record raw sensor data** on, phone in the position you want to tune.
2. After the ride, open **Detections** and mark your detections **Real** or **False** (or right after each one on the Ride screen).
3. Open **Tune detection**, pick the phone position and move the sliders:
   - *Saved detections* shows how many Real ones still fire (want all) and how many False ones still fire (want none), and lists every detection that changes.
   - *Recorded rides* replays whole rides: it shows what looser settings would **add**, which clips cannot.
4. **Save on this phone.** The detector uses the new settings at once, even mid-ride.
5. To make them everyone's default, **Copy** the settings and paste them into `DEFAULT_SETTINGS` in `lib/detector/engine.ts`, then run `pnpm test`.

Ride CSVs downloaded from the Ride screen use the same layout as the first RoadSense app, so the old `node legacy/replay.js ride.csv` still reads them, and **Import ride CSV** on the Tune screen reads files from either app.

### The detector

`lib/detector/engine.ts` is a line-for-line TypeScript port of the tested `core.js` detectors (high-pass + running noise score on the handlebar; two-stage dt-aware high-pass, spike-proof noise floor and minimum jolt for pocket and bag). On 90 identical noisy rides it gives exactly the same 744 detections as `core.js`. `tests/detector.test.ts` keeps the original pass marks: every planted hazard found in at least 80% of 100 synthetic rides, type right at least 80% of the time, handlebar under 0.5 false alarms per ride.

### Project layout

```
app/(app)/            ride, overtake, map, detections, fixes, report, tune pages
app/api/              detections (permanent), reports and passes (hazard list)
components/           one folder per screen; rs/ = shared UI pieces
hooks/use-ride.ts     a ride: sensors → detector → storage, warnings, clean passes
lib/detector/         engine (detector), settings store, scoring for the Tune screen, ride CSV
lib/detections/       phone database, sync store, server storage, validation
lib/sensors/          device-source (real phone) and mock-source (demo ride)
supabase/migrations/  SQL for the detections table
tests/                detector checks (pnpm test)
legacy/               the first single-file app (server.js, core.js, replay.js, t.js)
```

### What goes in GitHub

Commit: everything above, plus `package.json`, `pnpm-lock.yaml`, configs, `public/`, `.env.example`, this README.

Never commit (already in `.gitignore`): `.env.local` or any real key, `data/` (rider detections), `node_modules/`, `.next/`.

Suggested commits:

```
fix: map road colours and dots (className was ignored by react-leaflet pathOptions)
fix: Real/False buttons on the new-detection card could not be tapped
feat: real phone sensors with demo ride option; tested detector ported from core.js
feat: store every detection on the phone and the server (file or Supabase)
feat: Detections screen with map, filters, Real/False marking and CSV
feat: Tune detection screen with clip and ride replay
docs: README, .env.example, Supabase migration
```

### Honest limits

- Real-road results and their limits are in section 6. Hazard type is still the weakest part for potholes (only 15 tapped so far); handlebar thresholds have not yet been checked against taps on a real road.
- Short clips can't rebuild the long-term noise level exactly, so a few borderline detections can flip when replayed (tested: at least 95% of real hazards fire again).
- Sign-in exists but is off by default (`SIGN_IN=1`). Without it, clearing browser storage gives a phone a new rider id, so one person can count as several riders.
- On the server, hazards and clean passes are kept in memory; only detections are permanent (the hazard list is rebuilt from them after a restart). On the phone, hazard reports waiting for signal are kept in the open tab only, but the detections themselves are safe in the phone database and upload later.
- In a browser, motion sensors stop when the screen turns off: keep the screen on (Dim screen), or use the Android app.
- Verify every finding on site and compare with IRC:66 before changing markings, signs or speed limits.
