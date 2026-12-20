// Matching second-phone taps to detections by time. Run: pnpm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { estimateOffsetMs, inTapWindow, matchTaps, parseTapsCsv, tapsToCsv, type Tap } from '../lib/taps.ts'

const T0 = Date.UTC(2026, 11, 20, 10, 0, 0)
const det = (s: number, id = `d${s}`) => ({ id, at: T0 + s * 1000, type: 'pothole' })
const tap = (s: number, kind: Tap['kind'] = 'pothole'): Tap => ({ at: T0 + s * 1000, kind })

test('taps near a detection are hits, lone detections are false alarms, lone taps are misses', () => {
  const r = matchTaps([det(10), det(50), det(90)], [tap(11.5), tap(52), tap(130)], 4000)
  assert.deepEqual(r.hits.map((h) => h.detection.id), ['d10', 'd50'])
  assert.deepEqual(r.falseAlarms.map((d) => d.id), ['d90'])
  assert.equal(r.missed.length, 1)
  assert.equal(r.caught, 2 / 3)
  assert.equal(r.falseShare, 1 / 3)
})

test('one tap matches one detection only, the closest', () => {
  const r = matchTaps([det(10), det(11)], [tap(11.2)], 4000)
  assert.equal(r.hits.length, 1)
  assert.equal(r.hits[0].detection.id, 'd11')
  assert.equal(r.falseAlarms[0].id, 'd10')
})

test('a clock difference between the phones is found and removed', () => {
  const dets = [det(10), det(50), det(90), det(140)]
  const taps = [tap(17), tap(57.5), tap(96.8), tap(147)] // marker phone ~7 s ahead
  assert.equal(matchTaps(dets, taps, 3000).hits.length, 0)
  const off = estimateOffsetMs(dets, taps)
  assert.ok(Math.abs(off - 7000) < 600, `offset ${off}`)
  assert.equal(matchTaps(dets, taps, 3000, off).hits.length, 4)
})

test('the CSV round-trips, and a plain list of times also reads', () => {
  const taps = [tap(5, 'speed_breaker'), tap(9, 'rough_patch')]
  assert.deepEqual(parseTapsCsv(tapsToCsv(taps)), taps)
  const plain = parseTapsCsv('time\n2026-12-20T10:00:05.000Z\n2026-12-20T10:00:09.000Z\n')
  assert.deepEqual(plain.map((t) => t.at), [T0 + 5000, T0 + 9000])
  assert.equal(plain[0].kind, 'hazard')
})

test('only detections around the tapped stretch are judged', () => {
  const inside = inTapWindow([det(-200), det(0), det(300), det(500)], [tap(30), tap(280)])
  assert.deepEqual(inside.map((d) => d.id), ['d0', 'd300'])
})
