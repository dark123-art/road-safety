// Detector checks. Run: pnpm test   (or: node --test tests/)
// Same synthetic road and pass marks as the original t.js, run against lib/detector/engine.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CLIP_AFTER_S,
  CLIP_BEFORE_S,
  DEFAULT_SETTINGS,
  cloneSettings,
  createDetector,
  normaliseSettings,
  replayClip,
  replayRide,
  type DetectorEvent,
  type Mount,
  type RawRide,
  type SignalClip,
} from '../lib/detector/engine.ts'

// Seeded random numbers so every run gives the same result.
let seed = 12345
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand())

const ORIGIN = { lat: 12.8723, lon: 80.2185 }
const HAZ = [
  { d: 200, k: 'pothole' },
  { d: 450, k: 'speed_breaker' },
  { d: 700, k: 'pothole' },
  { d: 950, k: 'rough_patch' },
]

function hazSignal(k: string, tau: number, A: number): number {
  if (k === 'pothole') return -A * 7 * Math.exp(-((tau / 0.03) ** 2)) + A * 10 * Math.exp(-(((tau - 0.11) / 0.03) ** 2))
  if (k === 'speed_breaker')
    return tau >= 0 && tau < 0.25 ? A * 12 * Math.sin((Math.PI * tau) / 0.25) : tau >= 0.25 && tau < 0.5 ? -A * 5 * Math.sin((Math.PI * (tau - 0.25)) / 0.25) : 0
  if (k === 'rough_patch') return tau >= 0 && tau < 1.2 ? A * 9 * Math.sin(2 * Math.PI * 14 * tau) : 0
  return 0
}

/** One synthetic 1.1 km ride at 50 Hz. Returns the raw signal and what the detector found. */
function simulateRide(mount: Mount, spdMs: number) {
  // Pocket hazards are damped by the body. 0.85 matches the real pocket ride of 20 Dec 2026, where tapped
  // hazards shook the phone 5.3 to 9.6 m/s² (10th to 75th percentile, median 8).
  const hz = HAZ.map((h) => ({ ...h, A: (0.75 + rand() * 0.5) * (mount === 'pocket' ? 0.85 : 1), miss: rand() < 0.1 }))
  const events: DetectorEvent[] = []
  const det = createDetector(mount, DEFAULT_SETTINGS, 'normal', (e) => events.push(e))
  const ride: RawRide = { t: [], mag: [], gyro: [], kmh: [], lat: [], lon: [] }
  for (let i = 0; i < (1100 / spdMs) * 50; i++) {
    const t = i / 50
    const d = t * spdMs
    let m = 0.6 * gauss()
    for (const h of hz) if (!h.miss) m += hazSignal(h.k, t - h.d / spdMs, h.A)
    const pos = { lat: ORIGIN.lat + (d + gauss() * 3) / 111320, lon: ORIGIN.lon + (gauss() * 3) / 108500 }
    det.push(t, m, 0.3, spdMs * 3.6, pos)
    ride.t.push(t)
    ride.mag.push(m)
    ride.gyro.push(0.3)
    ride.kmh.push(spdMs * 3.6)
    ride.lat.push(pos.lat)
    ride.lon.push(pos.lon)
  }
  return { events, ride }
}

const along = (e: DetectorEvent) => ((e.pos?.lat ?? 0) - ORIGIN.lat) * 111320
const which = (e: DetectorEvent) => HAZ.find((h) => along(e) > h.d - 15 && along(e) < h.d + 30)

for (const mount of ['handlebar', 'pocket'] as const) {
  test(`${mount}: detection rate and type accuracy on 100 synthetic rides`, () => {
    const hit = new Map(HAZ.map((h) => [h.d, 0]))
    let n = 0
    let typeOk = 0
    let fp = 0
    for (let i = 0; i < 100; i++) {
      const seen = new Set<number>()
      for (const e of simulateRide(mount, 9).events) {
        const h = which(e)
        if (!h) {
          fp++
          continue
        }
        n++
        if (h.k === e.type) typeOk++
        if (!seen.has(h.d)) {
          seen.add(h.d)
          hit.set(h.d, (hit.get(h.d) ?? 0) + 1)
        }
      }
    }
    const worst = Math.min(...hit.values()) / 100
    // 10% of hazards are left out of each ride on purpose, so 90% is the most any hazard can reach.
    // Pocket keeps a slightly lower bar: the size rule from the real pocket ride drops a few of these
    // very sharp made-up potholes. Pocket accuracy is now checked mainly on real data: tests/real-ride.test.ts.
    const bar = mount === 'pocket' ? 0.75 : 0.8
    assert.ok(worst >= bar, `every planted hazard found in at least ${bar * 100}% of rides (worst ${Math.round(worst * 100)}%)`)
    // Pocket hazard type is checked on a real ride instead (tests/real-ride.test.ts): these made-up
    // pocket potholes come out wider and softer than real ones did (0.16 s and 2.9 against 0.10 s and 5.2).
    if (mount === 'handlebar') assert.ok(typeOk / n >= 0.8, `type right at least 80% of the time (${Math.round((100 * typeOk) / n)}%)`)
    if (mount === 'handlebar') assert.ok(fp / 100 < 0.5, `under 0.5 false alarms per ride (${fp / 100})`)
  })
}

test('no detection below the minimum speed', () => {
  const events: DetectorEvent[] = []
  const det = createDetector('handlebar', DEFAULT_SETTINGS, 'normal', (e) => events.push(e))
  for (let i = 0; i < 500; i++) det.push(i / 50, hazSignal('pothole', i / 50 - 5, 1.2), 0, 6, null)
  assert.equal(events.length, 0)
})

function clipAround(ride: RawRide, t0: number): SignalClip {
  const clip: SignalClip = { t: [], mag: [], gyro: [] }
  for (let i = 0; i < ride.t.length; i++) {
    const rel = ride.t[i] - t0
    if (rel < -CLIP_BEFORE_S || rel > CLIP_AFTER_S) continue
    clip.t.push(rel)
    clip.mag.push(ride.mag[i])
    clip.gyro.push(ride.gyro[i])
  }
  return clip
}

for (const mount of ['handlebar', 'pocket'] as const) {
  test(`${mount}: a saved signal clip replays to the same detection`, () => {
    let same = 0
    let fired = 0
    let total = 0
    for (let i = 0; i < 20; i++) {
      const { events, ride } = simulateRide(mount, 9)
      for (const e of events) {
        // Borderline noise false alarms (score right at the trigger) may or may not fire again; judge real hazards.
        if (!which(e)) continue
        total++
        const r = replayClip(clipAround(ride, e.t), mount, 'normal', e.spdKmh, DEFAULT_SETTINGS)
        if (r.fired) fired++
        if (r.fired && r.type === e.type) same++
      }
    }
    assert.ok(total > 40, `enough detections to compare (${total})`)
    // The pocket noise floor adapts over the whole ride, so a 7.5 s clip cannot reproduce it exactly.
    // This is the accuracy the Tune screen works with.
    assert.ok(fired / total >= 0.95, `at least 95% of clips fire again (${fired}/${total})`)
    assert.ok(same / total >= 0.9, `at least 90% of clips give the same type (${same}/${total})`)
  })
}

test('raising the threshold drops clips, lowering it keeps them', () => {
  const { events, ride } = simulateRide('handlebar', 9)
  assert.ok(events.length > 0)
  const strict = cloneSettings(DEFAULT_SETTINGS)
  strict.handlebar.thr = 500
  for (const e of events) {
    const clip = clipAround(ride, e.t)
    assert.equal(replayClip(clip, 'handlebar', 'normal', e.spdKmh, strict).fired, false)
    const loose = cloneSettings(DEFAULT_SETTINGS)
    loose.handlebar.thr = 3
    assert.equal(replayClip(clip, 'handlebar', 'normal', e.spdKmh, loose).fired, true)
  }
})

test('replaying a whole recorded ride gives the same detections as the live run', () => {
  const { events, ride } = simulateRide('pocket', 9)
  const again = replayRide(ride, 'pocket', 'normal', DEFAULT_SETTINGS)
  assert.deepEqual(
    again.map((e) => [e.t, e.type]),
    events.map((e) => [e.t, e.type]),
  )
})

test('settings saved by an older version are filled in from the defaults', () => {
  const s = normaliseSettings({ handlebar: { thr: 6 }, pocket: { abs: -1 }, minSpeedKmh: 12 })
  assert.equal(s.handlebar.thr, 6)
  assert.equal(s.handlebar.hp, DEFAULT_SETTINGS.handlebar.hp)
  assert.equal(s.pocket.abs, DEFAULT_SETTINGS.pocket.abs)
  assert.equal(s.minSpeedKmh, 12)
  assert.deepEqual(normaliseSettings(null), DEFAULT_SETTINGS)
})

test('raw ride CSV round trip (same layout replay.js reads)', async () => {
  const { rawRideToCsv, parseRawRideCsv } = await import('../lib/detector/raw-csv.ts')
  const { ride } = simulateRide('handlebar', 9)
  const back = parseRawRideCsv(rawRideToCsv(ride))
  assert.ok(!('error' in back))
  if ('error' in back) return
  assert.equal(back.t.length, ride.t.length)
  for (let i = 0; i < ride.t.length; i += 97) assert.ok(Math.abs(back.mag[i] - ride.mag[i]) < 0.002)
  assert.deepEqual(
    replayRide(back, 'handlebar', 'normal', DEFAULT_SETTINGS).map((e) => e.type),
    replayRide(ride, 'handlebar', 'normal', DEFAULT_SETTINGS).map((e) => e.type),
  )
  assert.ok('error' in parseRawRideCsv('a,b\n1,2'))
})
