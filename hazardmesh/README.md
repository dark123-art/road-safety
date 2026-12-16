# HazardMesh

Crowd-sourced road hazard alerts for two-wheeler riders. Phones detect potholes, speed breakers and rough patches from motion sensors. Reports from different riders are clustered and confirmed, nearby riders get a voice alert, and authorities get a ranked repair list.

**Theme:** Protecting Two-Wheeler Riders and Pedestrians (also relevant to Safer Speeds on Rural Roads and Highways).

## Files
- `index.html` - rider app, map and repair dashboard (no build step)
- `core.js` - detector, simulator and clustering (also inlined in index.html); `t.js` tests it: `node t.js`
- `server.js` - tiny Node server (no npm packages) that serves the page and stores reports

## Run it
1. Install Node 18 or newer.
2. `node server.js`, then open http://localhost:3000. Press "Simulate 3 riders" to see the demo without any hardware.

## Test on phones with friends
Phones need HTTPS for GPS and motion sensors. Easiest options:
- **Temporary link from your laptop:** keep `node server.js` running, then run `cloudflared tunnel --url http://localhost:3000` (free, from cloudflare.com) and share the https link it prints.
- **Permanent link:** push this folder to GitHub and deploy it as a Node web service on Render, Railway or similar (start command `node server.js`).

On iPhone, tap "Start ride" and allow Motion and Location. On Android, allow Location.

## How detection works
Magnitude of acceleration minus gravity, high-pass filtered, compared to a rolling baseline (so it adapts to bike and mount). Events above a per-mount threshold (handlebar 5, pocket 4, bag 3.5) at speed over 10 km/h are logged. In pocket mode, events with large gyroscope rotation are dropped as phone shifting. Each event is classified by the width and peak pattern of the jolt. Reports within 15 m are grouped, and a hazard is confirmed only when enough different riders report it (2, 3 or 5).

## Honest limits
- Thresholds are starting values and must be tuned on real rides.
- Hazard type (pothole vs speed breaker) is the weakest part: it was often wrong on synthetic data. Detection and crowd confirmation are more reliable.
- The simulation is synthetic and is not accuracy evidence. Report real-ride precision using the Real/False buttons.
- Phone position changes accuracy a lot; pocket is the hardest.
- No ride was tested at night or in rain.
- Reports are stored unauthenticated in a JSON file; this is a prototype, not production.

## Safety
Alerts are voice only. Start the app before riding and do not handle the phone while moving. Ride normally; never ride over hazards on purpose.
