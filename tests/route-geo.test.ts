// Navigation geometry. Run: pnpm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cumulative, metresBetween, onRoute, progress, type LatLon } from '../lib/route-geo.ts'

// An L-shaped route in Chennai: 1 km north, then 1 km east.
const A: LatLon = [13.0, 80.25]
const B: LatLon = [13.0 + 1000 / 111195, 80.25]
const C: LatLon = [B[0], 80.25 + 1000 / (111195 * Math.cos((13.009 * Math.PI) / 180))]
const path = [A, B, C]
const cum = cumulative(path)

test('route length and distances are right to a few metres', () => {
  assert.ok(Math.abs(metresBetween(A, B) - 1000) < 3)
  assert.ok(Math.abs(cum[2] - 2000) < 6)
})

test('progress: along, off the route, and left to go', () => {
  const mid: LatLon = [A[0] + 500 / 111195, 80.25 + 20 / 108000] // 500 m up the first leg, 20 m to the side
  const p = progress(path, cum, mid)
  assert.ok(Math.abs(p.alongM - 500) < 5, `along ${p.alongM}`)
  assert.ok(Math.abs(p.offM - 20) < 3, `off ${p.offM}`)
  assert.ok(Math.abs(p.leftM - 1500) < 8, `left ${p.leftM}`)
})

test('only hazards near the route count, in route order', () => {
  const hz = [
    { id: 'east', lat: B[0] + 8 / 111195, lon: 80.25 + 600 / 108300 }, // on the second leg
    { id: 'north', lat: A[0] + 300 / 111195, lon: 80.25 }, // on the first leg
    { id: 'far', lat: A[0] + 300 / 111195, lon: 80.25 + 200 / 108300 }, // 200 m away
  ]
  const r = onRoute(path, cum, hz)
  assert.deepEqual(r.map((x) => x.hazard.id), ['north', 'east'])
  assert.ok(Math.abs(r[1].alongM - 1600) < 10)
})
