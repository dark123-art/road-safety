# RoadSense

**Theme:** Safer Speeds on Rural Roads and Highways

RoadSense merges **HazardMesh** (crowd-sourced surface hazard detection) and **LoomGuard** (kinematic overtaking-squeeze audit) into one app, one zero-dependency Node.js server, one combined map, one priority fix list, and one printable authority report.

## Modules
1. **Surface hazards (`core.js`):** Riders' phones detect potholes, speed breakers, and rough patches from motion sensors + GPS. A hazard is confirmed only when several different riders report the same spot (within 15 m). Riders ahead get a spoken warning with a simple safe speed. When riders later pass without a jolt, it is marked "likely fixed".
2. **Overtaking squeeze (`lg-engine.js`):** A kinematic model tests whether an overtake can finish before an oncoming vehicle, first visible at the sight distance the road allows, closes within 30 m. A CSV (`lat,lon`) or GPX trace is split into 10 m steps, curve radius gives sight distance, and 800 simulated overtakes per step give a "squeeze chance". Worst stretches are ranked (`S1`, `S2`, ...) with suggested low-cost fixes.

## How to run
- Requires **Node 18+** (no external packages to install).
- Start the server: `node server.js`
- Open `http://localhost:3000` (API-compatible with HazardMesh Render deployment; `npm start` runs `node server.js`).
- Phones require **HTTPS** for GPS and motion sensors (e.g. Render HTTPS URL or `cloudflared tunnel --url http://localhost:3000`).
- Syntax & unit checks:
  - `node --check core.js && node --check lg-engine.js && node --check server.js && node --check t.js && node --check lg-test.js`
  - `node t.js` (hazard detection & clustering)
  - `node lg-test.js` (overtaking model & trace parsing)

## Tabs
- **Ride:** Live hazard detection with clear pause reasons (GPS accuracy > 25 m, speed < 10 km/h, no motion permission/sensor), **Test mode** (shake phone at any speed without sending data), sensitivity selector, **Dim screen** (keeps screen on, black, ignores single touches; 1 s hold or triple-tap to unlock), **Real / False** precision buttons, 3-rider simulator, alert replay, and "Simulate a repair".
- **Overtake:** Interactive single-overtake simulator (verdict + canvas animation) and road audit (CSV/GPX upload, paste, or synthetic sample road) with editable model assumptions.
- **Map:** Single canvas map showing the road coloured green to red by squeeze risk, surface hazards drawn on top, and worst curves labelled `S1`, `S2`, ...
- **Fix list:** One combined priority list mixing surface hazards and overtaking stretches (High first, each rated on its own scale), followed by separate detail tables, Day/Night view (`1.3×` night weight), and CSV export.
- **Report:** Printable authority report listing both sets of assumptions and all honest limits.

## Live ride tips
- Tick **Test mode** and shake the phone to verify motion sensors indoors at any speed (nothing is sent to the server).
- Live detection requires GPS accuracy `<= 25 m` and speed `>= 10 km/h`; the status box explains whenever detection is paused.
- Web pages cannot read motion sensors with the screen off — use **Dim screen** during a ride.

## Honest limits
- The built-in sample road and simulated riders are **synthetic** demo data, not field evidence.
- **Squeeze chance** is a kinematic model, **not a crash rate**, and is **not validated against crash data**. Hills and crests are not modelled, GPS noise can exaggerate curves, and real sight distance depends on roadside trees, walls, and traffic.
- Surface-hazard classification (**pothole vs speed breaker**) comes from a single jolt waveform and is the weakest part of the detector; locations carry GPS error.
- Night weighting (`1.3×`) and safe speeds are simple assumptions, not engineering standards.
- Always **verify on site and compare with IRC:66** before changing road markings, signs, or speed limits.
- Reports are stored unauthenticated in `reports.json` / `passes.json` on the server and are wiped when a free-tier host restarts — **export CSV after every session**.
