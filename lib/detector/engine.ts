/**
 * RoadSense hazard detector.
 *
 * A TypeScript port of the tested core.js detectors (LegacyDetector for the handlebar,
 * BodyDetector for pocket and bag). Every number that used to be hard-coded is in
 * DetectorSettings, so the Tune screen can change it and replay saved data.
 *
 * Keep this file free of imports and non-erasable TypeScript (no enums), so
 * `node --test tests/` can run it directly.
 */

export type Mount = 'handlebar' | 'pocket' | 'bag'
export type HazardKind = 'pothole' | 'speed_breaker' | 'rough_patch' | 'bump'
export type SensitivityLevel = 'low' | 'normal' | 'high'

export interface HandlebarSettings {
  /** Trigger score (jolt divided by recent road noise). */
  thr: number
  /** High-pass filter coefficient (closer to 1 keeps slower movement). */
  hp: number
  /** Seconds of signal classified after the trigger. */
  win: number
  /** Seconds before the trigger used to find the first swing. */
  pre: number
  /** Seconds to wait after one detection before the next can start. */
  refractory: number
}

export interface BodySettings {
  /** High-pass cut-off in Hz: removes leg swing and slow tilt. */
  hp: number
  /** Number of high-pass stages. */
  n: number
  /** Cut-off in Hz of the filter used to read the first swing direction. */
  zf: number
  /** Share of the biggest swing that counts as the first swing. */
  zt: number
  /** Seconds over which jolt energy is averaged. */
  ew: number
  /** Trigger score (jolt energy divided by the noise floor). */
  thr: number
  /** The jolt must also be this many times the noise floor. */
  pk: number
  /** Smallest jolt that can trigger, in m/s². */
  abs: number
  /** Seconds of signal classified after the trigger. */
  win: number
  /** Rotation (rad/s) above which a jolt is ignored as the phone moving in the pocket. */
  gyro: number
  /**
   * The raw shake (|acceleration| without gravity) must reach this many m/s² around the jolt.
   * Leg and body movement makes small filtered jolts; real hazards also shake the phone hard.
   * Set from real pocket rides checked against a pillion's taps.
   */
  raw: number
  /** Seconds to wait after one detection before the next can start. */
  refractory: number
}

export interface ClassifySettings {
  /** A jolt busy for at least this many seconds is a rough patch. */
  roughWidth: number
  /** A rise-first jolt at least this wide (s) is a speed breaker, narrower is a bump. */
  breakerWidth: number
  /** Pocket and bag: a jolt narrower than this (s)... */
  bodyPotholeWidth: number
  /** ...and at least this strong (m/s²) is a pothole; other short jolts are speed breakers. */
  bodyPotholeJolt: number
}

export interface DetectorSettings {
  version: 1
  handlebar: HandlebarSettings
  pocket: BodySettings
  bag: BodySettings
  classify: ClassifySettings
  /** Multiplies the trigger threshold. High sensitivity = smaller number. */
  sensitivity: Record<SensitivityLevel, number>
  /** Detection only runs above this speed. */
  minSpeedKmh: number
}

/** Smallest raw shake (m/s²) a pocket jolt needs. From the 20 Dec 2026 ride, 68 taps: see tests/real-ride.test.ts. */
export const RAW_POCKET = 5
/** Not yet checked on a real bag ride, so it only drops the very smallest shakes. */
export const RAW_BAG = 0.01

export const DEFAULT_SETTINGS: DetectorSettings = {
  version: 1,
  handlebar: { thr: 5, hp: 0.9, win: 0.7, pre: 0.15, refractory: 0.4 },
  pocket: { hp: 4, n: 2, zf: 4, zt: 0.3, ew: 0.04, thr: 2.2, pk: 3.2, abs: 1.1, win: 0.9, gyro: 9, refractory: 0.5, raw: RAW_POCKET },
  bag: { hp: 4, n: 2, zf: 4, zt: 0.3, ew: 0.04, thr: 2.4, pk: 3.2, abs: 1.2, win: 0.9, gyro: 9, refractory: 0.5, raw: RAW_BAG },
  classify: { roughWidth: 0.45, breakerWidth: 0.12, bodyPotholeWidth: 0.12, bodyPotholeJolt: 4 },
  sensitivity: { high: 0.7, normal: 1, low: 1.4 },
  minSpeedKmh: 10,
}

export function cloneSettings(s: DetectorSettings): DetectorSettings {
  return JSON.parse(JSON.stringify(s)) as DetectorSettings
}

/** Fill any missing or invalid field from the defaults (for settings saved by an older version). */
export function normaliseSettings(raw: unknown): DetectorSettings {
  const out = cloneSettings(DEFAULT_SETTINGS)
  if (!raw || typeof raw !== 'object') return out
  const r = raw as Record<string, unknown>
  for (const group of ['handlebar', 'pocket', 'bag', 'classify', 'sensitivity'] as const) {
    const src = r[group]
    if (!src || typeof src !== 'object') continue
    const dst = out[group] as unknown as Record<string, number>
    for (const key of Object.keys(dst)) {
      const v = (src as Record<string, unknown>)[key]
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) dst[key] = v
    }
  }
  if (typeof r.minSpeedKmh === 'number' && Number.isFinite(r.minSpeedKmh) && r.minSpeedKmh >= 0) out.minSpeedKmh = r.minSpeedKmh
  return out
}

export interface DetectorPos {
  lat: number
  lon: number
}

export interface DetectorEvent {
  type: HazardKind
  /** Seconds the jolt stayed busy. */
  width: number
  /** First big swing: -1 down (dip), 1 up (rise), 0 unknown. */
  dir: number
  /** Trigger time, seconds (same clock as push). */
  t: number
  pos: DetectorPos | null
  spdKmh: number
  /** Peak score (jolt divided by noise). */
  score: number
  /** Peak filtered jolt, m/s². */
  jolt: number
  mount: Mount
}

export interface Detector {
  /** t seconds, mag = |acceleration| with gravity removed (m/s²), gyro rad/s, spd km/h. */
  push(t: number, mag: number, gyro: number, spdKmh: number, pos: DetectorPos | null): void
  readonly score: number
  readonly thr: number
}

function classify(a: number[], dur: number, roughWidth: number): { type: HazardKind; width: number } {
  const n = a.length
  const pk = Math.max(...a)
  const w = (a.filter((x) => x > 0.4 * pk).length / n) * dur
  const idx: number[] = []
  for (let i = 1; i < n - 1; i++) {
    if (a[i] > 0.5 * pk && a[i] >= a[i - 1] && a[i] >= a[i + 1] && (!idx.length || ((i - idx[idx.length - 1]) / n) * dur > 0.05)) idx.push(i)
  }
  const gap = idx.length > 1 ? ((idx[1] - idx[0]) / n) * dur : 0
  const type: HazardKind =
    w >= roughWidth ? 'rough_patch' : w >= 0.22 && idx.length <= 2 ? 'speed_breaker' : idx.length >= 2 && gap < 0.4 ? 'pothole' : 'bump'
  return { type, width: +w.toFixed(2) }
}

function firstSwing(y: number[], share: number): number {
  const zm = Math.max(...y.map(Math.abs))
  const i0 = y.findIndex((q) => Math.abs(q) >= share * zm)
  return i0 < 0 ? 0 : Math.sign(y[i0])
}

/**
 * Hazard type for a phone in a pocket or bag. The body hides which way the jolt went first, so the
 * handlebar dip/rise rule is no better than a guess there (30% right on 189 tapped hazards, 20 Dec 2026).
 * Potholes are short, sharp jolts and speed breakers longer, softer ones: this rule was right 52-64%
 * on the ride it was not fitted to, with 99 of 108 speed breakers named correctly.
 */
export function bodyType(width: number, jolt: number, c: ClassifySettings): HazardKind {
  if (width >= c.roughWidth) return 'rough_patch'
  return width < c.bodyPotholeWidth && jolt >= c.bodyPotholeJolt ? 'pothole' : 'speed_breaker'
}

function refine(cl: { type: HazardKind; width: number }, dir: number, breakerWidth: number): HazardKind {
  if (cl.type === 'rough_patch' || !dir) return cl.type
  return dir < 0 ? 'pothole' : cl.width >= breakerWidth ? 'speed_breaker' : 'bump'
}

interface Win {
  t0: number
  /** Biggest raw |acceleration| from just before the trigger to the end of the window. */
  raw: number
  a: number[]
  y: number[]
  pos: DetectorPos | null
  spd: number
  sev: number
  pk: number
}

/** Handlebar: the phone is bolted to the bike, so a single high-pass and a running noise estimate are enough. */
function handlebarDetector(s: DetectorSettings, k: number, cb: (e: DetectorEvent) => void): Detector {
  const c = s.handlebar
  const thr = c.thr * k
  const minSpd = s.minSpeedKmh
  let px = 0
  let y = 0
  let v = 0.36
  let win: Win | null = null
  let last = -9
  let score = 0
  const ring: [number, number][] = []
  return {
    get score() {
      return score
    },
    get thr() {
      return thr
    },
    push(t, mag, _gyro, spd, pos) {
      y = c.hp * (y + mag - px)
      px = mag
      v = 0.998 * v + 0.002 * y * y
      ring.push([t, y])
      while (ring.length && t - ring[0][0] > c.pre) ring.shift()
      const sc = Math.abs(y) / (Math.sqrt(v) + 0.3)
      score = sc
      if (win) {
        win.a.push(Math.abs(y))
        win.y.push(y)
        win.sev = Math.max(win.sev, sc)
        win.pk = Math.max(win.pk, Math.abs(y))
        if (t - win.t0 >= c.win) {
          const cl = classify(win.a, c.win, s.classify.roughWidth)
          const dir = firstSwing(win.y, 0.3)
          cb({
            type: refine(cl, dir, s.classify.breakerWidth),
            width: cl.width,
            dir,
            t: win.t0,
            pos: win.pos,
            spdKmh: win.spd,
            mount: 'handlebar',
            score: +win.sev.toFixed(1),
            jolt: +win.pk.toFixed(1),
          })
          win = null
          last = t
        }
        return
      }
      if (sc > thr && spd >= minSpd && t - last > c.refractory) {
        win = { t0: t, raw: 0, a: [Math.abs(y)], y: ring.map((r) => r[1]), pos, spd, sev: sc, pk: Math.abs(y) }
      }
    },
  }
}

/**
 * Pocket / bag: the phone is on the rider's body, so the signal is smaller and rides on top of leg movement.
 * Two-stage dt-aware high-pass, a noise floor that ignores big spikes, and a trigger that needs both a high
 * ratio to the floor and a minimum size in m/s².
 */
function bodyDetector(mount: 'pocket' | 'bag', s: DetectorSettings, k: number, cb: (e: DetectorEvent) => void): Detector {
  const c = s[mount]
  const thr = c.thr * k
  const absMin = c.abs * Math.max(0.8, k)
  const tau = 1 / (2 * Math.PI * c.hp)
  const n = Math.max(1, Math.round(c.n))
  const minSpd = s.minSpeedKmh
  let pt: number | null = null
  let zy = 0
  let zx = 0
  let hx = new Array<number>(n).fill(0)
  let hy = new Array<number>(n).fill(0)
  let fp = 0.5
  let en = 0
  let warm = 0
  let settle = 1.5
  let win: Win | null = null
  let last = -9
  let score = 0
  const ring: [number, number][] = []
  const rawRing: [number, number][] = []
  const rawMin = c.raw * k
  return {
    get score() {
      return score
    },
    get thr() {
      return thr
    },
    push(t, mag, gyro, spd, pos) {
      if (pt === null) {
        pt = t
        return
      }
      const dt = t - pt
      if (!(dt > 0)) return
      pt = t
      rawRing.push([t, Math.abs(mag)])
      while (rawRing.length && t - rawRing[0][0] > 0.5) rawRing.shift()
      if (dt > 0.5) {
        hx = new Array<number>(n).fill(0)
        hy = new Array<number>(n).fill(0)
        win = null
        settle = 1.5
        return
      }
      const al = tau / (tau + dt)
      const azc = Math.exp(-dt * 2 * Math.PI * c.zf)
      const zo = azc * (zy + mag - zx)
      zx = mag
      zy = zo
      ring.push([t, zo])
      while (ring.length && t - ring[0][0] > 0.25) ring.shift()
      let val = mag
      for (let i = 0; i < n; i++) {
        const o = al * (hy[i] + val - hx[i])
        hx[i] = val
        hy[i] = o
        val = o
      }
      const yv = val
      const ay = Math.abs(yv)
      warm += dt
      settle -= dt
      const r = Math.min(1, dt / (warm < 3 ? 0.5 : 3))
      en += Math.min(1, dt / c.ew) * (yv * yv - en)
      fp += r * (Math.min(yv * yv, 9 * fp) - fp)
      fp = Math.max(fp, 0.06)
      const floor = Math.sqrt(fp)
      const sc = Math.sqrt(en / fp)
      score = sc
      if (win) {
        win.a.push(ay)
        win.y.push(zy)
        win.sev = Math.max(win.sev, sc)
        win.pk = Math.max(win.pk, ay)
        win.raw = Math.max(win.raw, Math.abs(mag))
        if (t - win.t0 >= c.win) {
          if (win.raw < rawMin) {
            // Too small a shake for a real hazard: body or leg movement. Ignore it.
            win = null
            return
          }
          const cl = classify(win.a, t - win.t0, s.classify.roughWidth)
          const dir = firstSwing(win.y, c.zt)
          cb({
            type: bodyType(cl.width, win.pk, s.classify),
            width: cl.width,
            dir,
            t: win.t0,
            pos: win.pos,
            spdKmh: win.spd,
            mount,
            score: +win.sev.toFixed(1),
            jolt: +win.pk.toFixed(1),
          })
          win = null
          last = t
        }
        return
      }
      if (settle <= 0 && sc > thr && ay > absMin && ay > c.pk * floor && spd >= minSpd && t - last > c.refractory && gyro <= c.gyro) {
        win = { t0: t, raw: Math.max(...rawRing.map((q) => q[1])), a: [ay], y: ring.map((q) => q[1]), pos, spd, sev: sc, pk: ay }
      }
    },
  }
}

export function createDetector(
  mount: Mount,
  settings: DetectorSettings,
  sensitivity: SensitivityLevel,
  cb: (e: DetectorEvent) => void,
): Detector {
  const k = settings.sensitivity[sensitivity] ?? 1
  return mount === 'handlebar' ? handlebarDetector(settings, k, cb) : bodyDetector(mount, settings, k, cb)
}

/** Trigger threshold for the live meter. */
export function thresholdFor(mount: Mount, settings: DetectorSettings, sensitivity: SensitivityLevel): number {
  return (mount === 'handlebar' ? settings.handlebar.thr : settings[mount].thr) * (settings.sensitivity[sensitivity] ?? 1)
}

// ---------------------------------------------------------------------------
// Signal clips and replay (used by the Tune screen and the tests)

/** A few seconds of raw signal around one detection, stored with it so it can be replayed with new settings. */
export interface SignalClip {
  /** Seconds from the trigger, per sample. */
  t: number[]
  /** |acceleration| with gravity removed, m/s². */
  mag: number[]
  /** Rotation rate, rad/s. */
  gyro: number[]
}

export const CLIP_BEFORE_S = 6
export const CLIP_AFTER_S = 1.5

export interface ClipReplay {
  /** The detector still fires within ±1 s of the original trigger (inside a long rough patch the trigger can shift). */
  fired: boolean
  type: HazardKind | null
  score: number | null
}

export function replayClip(
  clip: SignalClip,
  mount: Mount,
  sensitivity: SensitivityLevel,
  speedKmh: number,
  settings: DetectorSettings,
): ClipReplay {
  const hits: DetectorEvent[] = []
  const det = createDetector(mount, settings, sensitivity, (e) => hits.push(e))
  // Speed is kept above the gate: the clip was only stored because the bike was moving.
  const spd = Math.max(speedKmh, settings.minSpeedKmh)
  for (let i = 0; i < clip.t.length; i++) det.push(clip.t[i], clip.mag[i], clip.gyro[i] ?? 0, spd, null)
  let hit: DetectorEvent | undefined
  for (const e of hits) if (Math.abs(e.t) <= 1 && (!hit || Math.abs(e.t) < Math.abs(hit.t))) hit = e
  return hit ? { fired: true, type: hit.type, score: hit.score } : { fired: false, type: null, score: null }
}

/** A whole recorded ride: one entry per motion sample. */
export interface RawRide {
  t: number[]
  mag: number[]
  gyro: number[]
  kmh: number[]
  lat: (number | null)[]
  lon: (number | null)[]
}

export function replayRide(ride: RawRide, mount: Mount, sensitivity: SensitivityLevel, settings: DetectorSettings): DetectorEvent[] {
  const out: DetectorEvent[] = []
  const det = createDetector(mount, settings, sensitivity, (e) => out.push(e))
  for (let i = 0; i < ride.t.length; i++) {
    const lat = ride.lat[i]
    const lon = ride.lon[i]
    const has = lat !== null && lon !== null && Number.isFinite(lat) && Number.isFinite(lon)
    det.push(ride.t[i], ride.mag[i], ride.gyro[i] ?? 0, has ? ride.kmh[i] : 0, has ? { lat: lat as number, lon: lon as number } : null)
  }
  return out
}
