# RoadSense

Safer speeds for two-wheeler riders on rural roads and highways. A phone on the bike feels potholes, speed breakers and rough patches; riders ahead get a spoken warning; road officers get one ranked fix list. A kinematic model also finds stretches where overtaking gets squeezed.

Next.js 16, React 19, TypeScript, Tailwind 4, Leaflet.

## Run it

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # detector checks (Node 22.18 or newer)
pnpm typecheck
pnpm build && pnpm start
```

Phones only give motion sensors and GPS to **https** pages. To try on a phone, deploy it, or run `cloudflared tunnel --url http://localhost:3000` and open the https address it prints, in Chrome or Safari (not inside WhatsApp or Instagram).

## Install it as an app

RoadSense is an installable web app (PWA): one website that riders also add to their home screen.

- **Android (Chrome):** open the site and tap **Install** in the top bar (or ⋮ menu → *Install app*).
- **iPhone (Safari):** tap **Install** for the steps: Share → *Add to Home Screen*.

The installed app opens full screen, works with no signal (every screen is saved on the phone; detections upload when the signal returns), and keeps the map tiles you have already looked at. The service worker is `public/sw.js`; bump `VERSION` in it if you change what it saves.

## Android app (free, detects with the screen off)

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

## Deploy the website on Render (free)

1. **Supabase** (permanent storage): create a free project at supabase.com → *SQL Editor* → paste and run `supabase/migrations/0001_detections.sql`. Then *Project Settings → API*: copy the **Project URL** and the **service_role** key.
2. **Render:** *New → Blueprint* → pick this repo. It reads `render.yaml` and asks for `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: paste the two values.
3. Open the `https://….onrender.com` address on your phone and tap **Install**.

Free Render services sleep after 15 minutes without visitors; the first visit after that takes about a minute. Detections are safe meanwhile (on the phone, then in Supabase).

## Screens

| Tab | What it does |
| --- | --- |
| **Ride** | Live detection with the phone's sensors (or **Demo ride** with simulated sensors). Pauses with a clear reason when GPS is worse than 35 m or speed is under 10 km/h. Mark each detection Real or False. |
| **Overtake** | Single-overtake simulator and road audit for overtaking squeeze. |
| **Map** | Hazards confirmed by several riders, and the audited road coloured by squeeze risk. |
| **Detections** | **Every** detection from every rider on a map and in a list. Filter by rider, date, Real/False mark, phone position and hazard type. Open one to see its signal. Export CSV. |
| **Fix list / Report** | Ranked list and printable report for road officers. |
| **Tune detection** | Move the detector's thresholds and see right away what they would have done on the saved detections and recorded rides. Save to use them on the next ride. |

## How every detection is stored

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

## How to tune the detector

1. Ride with **Record raw sensor data** on, phone in the position you want to tune.
2. After the ride, open **Detections** and mark your detections **Real** or **False** (or right after each one on the Ride screen).
3. Open **Tune detection**, pick the phone position and move the sliders:
   - *Saved detections* shows how many Real ones still fire (want all) and how many False ones still fire (want none), and lists every detection that changes.
   - *Recorded rides* replays whole rides: it shows what looser settings would **add**, which clips cannot.
4. **Save on this phone.** The detector uses the new settings at once, even mid-ride.
5. To make them everyone's default, **Copy** the settings and paste them into `DEFAULT_SETTINGS` in `lib/detector/engine.ts`, then run `pnpm test`.

Ride CSVs downloaded from the Ride screen use the same layout as the first RoadSense app, so the old `node legacy/replay.js ride.csv` still reads them, and **Import ride CSV** on the Tune screen reads files from either app.

## The detector

`lib/detector/engine.ts` is a line-for-line TypeScript port of the tested `core.js` detectors (high-pass + running noise score on the handlebar; two-stage dt-aware high-pass, spike-proof noise floor and minimum jolt for pocket and bag). On 90 identical noisy rides it gives exactly the same 744 detections as `core.js`. `tests/detector.test.ts` keeps the original pass marks: every planted hazard found in at least 80% of 100 synthetic rides, type right at least 80% of the time, handlebar under 0.5 false alarms per ride.

## Project layout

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

## What goes in GitHub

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

## Honest limits

- Hazard type (pothole vs speed breaker) comes from one jolt's shape and is the weakest part of the detector. Thresholds were tested on synthetic signals; tune them on real rides.
- Short clips can't rebuild the long-term noise level exactly, so a few borderline detections can flip when replayed (tested: at least 95% of real hazards fire again).
- Reports are unauthenticated. Clearing browser storage gives a phone a new rider id, so one person can count as several riders until sign-in exists.
- On the server, hazards and clean passes are kept in memory; only detections are permanent (the hazard list is rebuilt from them after a restart). On the phone, hazard reports waiting for signal are kept in the open tab only, but the detections themselves are safe in the phone database and upload later.
- In a browser, motion sensors stop when the screen turns off: keep the screen on (Dim screen), or use the Android app.
- Verify every finding on site and compare with IRC:66 before changing markings, signs or speed limits.
