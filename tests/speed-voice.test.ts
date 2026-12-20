// Spoken warnings in three languages, and the "did the rider slow down" numbers. Run: pnpm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { speedStats, type SpeedEvent } from '../lib/speed-stats.ts'
import { sampleText, warningText } from '../lib/voice-text.ts'

const w = { kind: 'pothole' as const, distanceM: 243, safeKmh: 20, speedKmh: 47.6, urgent: true }

test('urgent warning says the speed, the distance and the safe speed, in each language', () => {
  const en = warningText('en', w)
  assert.match(en, /Slow down/)
  assert.match(en, /240 metres/)
  assert.match(en, /You are at 48/)
  assert.match(en, /Slow to 20/)
  const ta = warningText('ta', w)
  assert.match(ta, /பள்ளம்/)
  assert.ok(ta.includes('240') && ta.includes('48') && ta.includes('20'))
  const hi = warningText('hi', w)
  assert.match(hi, /गड्ढा/)
  assert.ok(hi.includes('240') && hi.includes('48') && hi.includes('20'))
})

test('calm warning when already at a safe speed does not tell the rider to slow down', () => {
  const calm = { ...w, speedKmh: 18, urgent: false }
  assert.doesNotMatch(warningText('en', calm), /Slow down|You are at/)
  assert.match(warningText('en', calm), /Pothole ahead, 240 metres/)
  assert.ok(!warningText('ta', calm).includes('18'))
  assert.ok(!warningText('hi', calm).includes('18'))
})

test('every hazard type has a name in every language, and the sample is the urgent pothole warning', () => {
  for (const lang of ['en', 'ta', 'hi'] as const)
    for (const kind of ['pothole', 'speed_breaker', 'rough_patch', 'bump'] as const)
      assert.doesNotMatch(warningText(lang, { ...w, kind }), /undefined/)
  assert.equal(sampleText('en'), 'Slow down! Pothole in 200 metres. You are at 45. Slow to 20.')
})

test('slowed-in-time counts only warnings given while too fast, with a 5 km/h allowance', () => {
  const e = (warnedAtKmh: number, atHazardKmh: number, urgent: boolean): SpeedEvent => ({
    at: 0, hazardType: 'pothole', safeKmh: 20, warnedAtKmh, atHazardKmh, urgent, source: 'phone',
  })
  const s = speedStats([e(50, 22, true), e(45, 25, true), e(48, 40, true), e(18, 15, false)])
  assert.equal(s.warnings, 4)
  assert.equal(s.tooFast, 3)
  assert.equal(s.slowedInTime, 2)
  assert.equal(s.slowedPct, 67)
  assert.equal(s.avgWarnedKmh, 48)
  assert.equal(s.avgAtHazardKmh, 29)
  assert.equal(speedStats([]).slowedPct, null)
})
