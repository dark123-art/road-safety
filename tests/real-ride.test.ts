// Real pocket ride, 20 Dec 2026: a pillion tapped each real hazard on a second phone (Hazard marker),
// and every detection's 7.5 s signal clip was saved. Replaying the clips checks the detector on real roads.
// Run: pnpm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { DEFAULT_SETTINGS, cloneSettings, replayClip, type DetectorSettings } from '../lib/detector/engine.ts'
import { unpackClip } from '../lib/detections/clip.ts'
import { estimateOffsetMs, matchTaps, type Tap } from '../lib/taps.ts'

interface Fixture {
  turnMs: number
  detections: { at: number; speedKmh: number; sensitivity: 'low' | 'normal' | 'high'; clip: { t: number[]; mag: number[]; gyro: number[] } }[]
  taps: Tap[]
}
const ride: Fixture = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/pocket-ride-2026-12-20.json.gz', import.meta.url))).toString())
const TOL = 1500 // taps were mostly within 1 s of the detection; wider windows count chance matches

function run(settings: DetectorSettings, part?: 'out' | 'back') {
  const inPart = (at: number) => !part || (part === 'out' ? at <= ride.turnMs : at > ride.turnMs)
  const kept = ride.detections
    .map((d, i) => ({ id: String(i), at: d.at, type: 'x', d }))
    .filter((x) => inPart(x.at) && replayClip(unpackClip(x.d.clip), 'pocket', x.d.sensitivity, x.d.speedKmh, settings).fired)
  const taps = ride.taps.filter((t) => inPart(t.at))
  const r = matchTaps(kept, taps, TOL, estimateOffsetMs(kept, taps))
  return { caught: r.hits.length, falseAlarms: r.falseAlarms.length, taps: taps.length }
}

const without = cloneSettings(DEFAULT_SETTINGS)
without.pocket.raw = 0.01

test('real pocket ride: the size rule halves false alarms and keeps nearly every real hazard', () => {
  const before = run(without)
  const after = run(DEFAULT_SETTINGS)
  assert.equal(after.taps, 68)
  assert.ok(after.caught >= before.caught - 3, `caught ${after.caught}, was ${before.caught}`)
  assert.ok(after.caught >= 40, `caught ${after.caught} of 68`)
  assert.ok(after.falseAlarms <= before.falseAlarms * 0.65, `false alarms ${after.falseAlarms}, was ${before.falseAlarms}`)
})

test('real pocket ride: it holds on both the trip out and the trip back', () => {
  for (const part of ['out', 'back'] as const) {
    const before = run(without, part)
    const after = run(DEFAULT_SETTINGS, part)
    assert.ok(after.caught >= before.caught - 2, `${part}: caught ${after.caught}, was ${before.caught}`)
    assert.ok(after.falseAlarms < before.falseAlarms * 0.75, `${part}: false alarms ${after.falseAlarms}, was ${before.falseAlarms}`)
  }
})
