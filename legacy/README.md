# RoadSense

**Theme:** Safer Speeds on Rural Roads and Highways

RoadSense is for **two-wheeler riders on rural roads**. It merges **HazardMesh** (crowd-sourced surface hazard detection) and **LoomGuard** (kinematic overtaking-squeeze audit) into one app, one zero-dependency Node.js server, one combined map, one priority fix list, and one printable authority report.

## Modules
1. **Surface hazards (`core.js`):** Riders' phones detect potholes, speed breakers, and rough patches from motion sensors + GPS. A hazard is confirmed only when several different riders report the same spot (within 15 m). Riders ahead get a spoken warning with a suggested speed. When riders later pass without a jolt, it is marked "likely fixed".
2. **Overtaking squeeze (`lg-engine.js`):** A kinematic model tests whether a **two-wheeler** (modelled as 2.2 m long, up to 100 km/h) can finish an overtake before an oncoming vehicle, first visible at the sight distance the road allows, closes within 30 m. The vehicle ahead can be a scooter/bike (2 m), car (4.5 m) or bus/truck (12 m). A trace (CSV of `lat,lon`, GPX track or route, KML, or GeoJSON line) is split into 10 m steps, curve radius gives sight distance, and 800 simulated overtakes per step give a "squeeze chance". Worst stretches are ranked (`S1`, `S2`, ...) with suggested low-cost fixes.

## How to run
- Requires **Node 18+** (no external packages to install).
- Start the server: `node server.js`
- Open `http://localhost:3000` (API-compatible with HazardMesh Render deployment; `npm start` runs `node server.js`).
- The map tiles come from OpenStreetMap, so the phone needs internet to show streets (a plain canvas map is the offline fallback).
- Phones require **HTTPS** for GPS and motion sensors (e.g. Render HTTPS URL or `cloudflared tunnel --url http://localhost:3000`).
- Tests: `npm test` (runs both files below; exits with an error if any check fails)
  - `node t.js` (hazard detection rate, type accuracy and false alarms per mount; crowd confirmation; "likely fixed" logic)
  - `node lg-test.js` (overtaking model, trace parsing, audit robustness to 2-3 m GPS noise)
- Tuning on real rides: download a ride with **Download ride data (CSV)**, then `node replay.js roadsense_pocket_....csv` (options: `--mount`, `--sens`, `--out found.csv`). It runs the current detector over the recording and compares it with what the live ride found.

## Tabs
- **Ride:** Live hazard detection with clear pause reasons (GPS accuracy > 35 m, speed < 10 km/h, no motion permission/sensor), **Test mode** (shake phone at any speed without sending data), sensitivity selector, **Dim screen** (keeps screen on, black, ignores single touches; 1 s hold or triple-tap to unlock), **Real / False** precision buttons, 3-rider simulator, alert replay, and "Simulate a repair". Reports are saved on the phone first and sent when there is signal (an outbox), so weak signal does not lose them; a banner at the top shows how many are waiting.
- **Overtake:** Interactive single-overtake simulator (verdict + canvas animation) and road audit (CSV, GPX, KML or GeoJSON upload, paste, or synthetic sample road; lon,lat files are detected and flagged) with editable model assumptions.
- **Map:** Street map (Leaflet + OpenStreetMap) showing the road coloured green to red by squeeze risk, surface hazards drawn on top with letters (`P` pothole, `SB` speed breaker, `R` rough patch, `J` other bump, tick = likely fixed; dashed = pending, not enough riders yet), worst curves labelled `S1`, `S2`, ..., your position, and a "hazard ahead" banner while riding.
- **Fix list:** One combined priority list mixing surface hazards and overtaking stretches (High first, each rated on its own scale), followed by separate detail tables, Day/Night view (`1.3×` night weight), and CSV export.
- **Report:** Printable authority report listing both sets of assumptions and all honest limits.

## Live ride tips
- Tick **Test mode** and shake the phone to verify motion sensors indoors at any speed (nothing is sent to the server).
- Live detection requires GPS accuracy `<= 35 m` and speed `>= 10 km/h`; the status box explains whenever detection is paused.
- Web pages cannot read motion sensors with the screen off — use **Dim screen** during a ride.

## Honest limits
- The built-in sample road and simulated riders are **synthetic** demo data, not field evidence.
- **Squeeze chance** is a kinematic model, **not a crash rate**, and is **not validated against crash data**. Hills and crests are not modelled, GPS noise can exaggerate curves, and real sight distance depends on roadside trees, walls, and traffic.
- Surface-hazard classification (**pothole vs speed breaker**) comes from a single jolt waveform and is the weakest part of the detector; locations carry GPS error.
- Night weighting (`1.3×`) and suggested speeds are simple assumptions, not engineering standards.
- The overtaking model assumes a 2.2 m two-wheeler, a rider speed cap of 100 km/h and a vehicle-ahead cap of 85 km/h; these are modelling assumptions, not measurements, and "Margin in model" is not a clearance to overtake.
- Rider IDs are random and anonymous (no name, phone number or login). Clearing browser storage creates a new ID, so "confirmed by N riders" can be inflated by one person until sign-in exists.
- Always **verify on site and compare with IRC:66** before changing road markings, signs, or speed limits.
- Reports are stored unauthenticated in `reports.json` / `passes.json` on the server and are wiped when a free-tier host restarts — **export CSV after every session**. Files are saved safely (temp file, then rename); a damaged file is kept as `*.bad-<time>` instead of being overwritten. Each address may send 120 reports per minute.
- Pocket mode gives about 3 false alarms per km on the simulator's noise. Multi-rider confirmation keeps them off the fix list, but tune `MOUNT_CFG.pocket` with `replay.js` on real rides.
