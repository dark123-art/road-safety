import { DETECTION, OVERTAKE, RIDE_SIM } from '../config'
import type { HazardType, PhonePosition, RoadPoint, Scenario } from '../types'
import type { SensorHandlers, SensorSource } from './types'

/** Hazard signals from the tested simulator (core.js / tests/detector.test.ts), tau in seconds from the hazard. */
function hazSignal(k: HazardType, tau: number, A: number): number {
  if (k === 'pothole') return -A * 7 * Math.exp(-((tau / 0.03) ** 2)) + A * 10 * Math.exp(-(((tau - 0.11) / 0.03) ** 2))
  if (k === 'speed_breaker')
    return tau >= 0 && tau < 0.25 ? A * 12 * Math.sin((Math.PI * tau) / 0.25) : tau >= 0.25 && tau < 0.5 ? -A * 5 * Math.sin((Math.PI * (tau - 0.25)) / 0.25) : 0
  if (k === 'rough_patch') return tau >= 0 && tau < 1.2 ? A * 9 * Math.sin(2 * Math.PI * 14 * tau) : 0
  return A * 9 * Math.exp(-((tau / 0.03) ** 2))
}

const DT_S = RIDE_SIM.tickMs / 1000
const shape = (k: HazardType) => {
  const A = 0.75 + Math.random() * 0.5
  return Array.from({ length: Math.round(1.4 / DT_S) }, (_, i) => hazSignal(k, i * DT_S - 0.1, A))
}
const SHAPES: Record<HazardType, () => number[]> = {
  pothole: () => shape('pothole'),
  speed_breaker: () => shape('speed_breaker'),
  rough_patch: () => shape('rough_patch'),
  bump: () => shape('bump'),
}

const EVENT_ORDER: HazardType[] = ['bump', 'pothole', 'speed_breaker', 'rough_patch', 'pothole', 'bump']

const gaussianNoise = (sd: number) => {
  const u = Math.max(Math.random(), 1e-9)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()) * sd
}

const between = ([lo, hi]: readonly [number, number]) => lo + Math.random() * (hi - lo)

export function createMockSensorSource(road: RoadPoint[]): SensorSource {
  let scenario: Scenario = 'normal'
  let gain: number = DETECTION.positionGain.handlebar
  let handlers: SensorHandlers | null = null
  let motionTimer: ReturnType<typeof setInterval> | null = null
  let gpsTimer: ReturnType<typeof setInterval> | null = null
  let queue: number[] = []
  let startedAt = 0
  let nextEventAt = 0
  let eventIndex = 0
  let distM = 0
  let lastGpsAt = 0
  let slowUntil = 0
  let slowKmh = 0

  const announcePermissions = () => {
    handlers?.onPermission('motion', scenario === 'motion_denied' ? 'denied' : 'granted')
    handlers?.onPermission('location', scenario === 'location_denied' ? 'denied' : 'granted')
  }

  const motionTick = () => {
    if (!handlers || scenario === 'motion_denied') return
    const now = Date.now()
    if (now >= nextEventAt && queue.length === 0 && scenario !== 'slow') {
      queue = SHAPES[EVENT_ORDER[eventIndex % EVENT_ORDER.length]]()
      eventIndex++
      nextEventAt = now + between(RIDE_SIM.eventGapMs)
    }
    const shaped = queue.length ? (queue.shift() as number) : 0
    handlers.onMotion({ t: now, mag: shaped * gain + gaussianNoise(RIDE_SIM.noiseMs2), gyro: 0.3 })
  }

  const gpsTick = () => {
    if (!handlers || scenario === 'location_denied') return
    const now = Date.now()
    if (now - startedAt < RIDE_SIM.gpsWarmupMs) return
    const elapsedS = (now - startedAt) / 1000
    const cruising =
      scenario === 'slow'
        ? RIDE_SIM.slowSpeedKmh + Math.random() * 2
        : RIDE_SIM.baseSpeedKmh + RIDE_SIM.speedSwingKmh * Math.sin(elapsedS / 11) + (Math.random() - 0.5) * 2
    // After a warning the simulated rider eases down to the safe speed, then speeds up again.
    const speedKmh = now < slowUntil ? Math.min(cruising, slowKmh + Math.random() * 3) : cruising
    const dtS = lastGpsAt ? (now - lastGpsAt) / 1000 : 1
    lastGpsAt = now
    distM = (distM + (speedKmh / 3.6) * dtS) % ((road.length - 1) * OVERTAKE.stepM)
    const idx = Math.floor(distM / OVERTAKE.stepM)
    const t = (distM % OVERTAKE.stepM) / OVERTAKE.stepM
    const a = road[idx]
    const b = road[Math.min(road.length - 1, idx + 1)]
    handlers.onGps({
      t: now,
      lat: a.lat + (b.lat - a.lat) * t,
      lon: a.lon + (b.lon - a.lon) * t,
      speedKmh: Math.max(0, speedKmh),
      accuracyM: scenario === 'low_gps' ? RIDE_SIM.lowGpsAccuracyM + Math.random() * 6 : between(RIDE_SIM.goodAccuracyM),
    })
  }

  return {
    start(h) {
      handlers = h
      startedAt = Date.now()
      lastGpsAt = 0
      nextEventAt = startedAt + RIDE_SIM.firstEventMs
      queue = []
      announcePermissions()
      motionTimer = setInterval(motionTick, RIDE_SIM.tickMs)
      gpsTimer = setInterval(gpsTick, RIDE_SIM.gpsTickMs)
    },
    stop() {
      if (motionTimer) clearInterval(motionTimer)
      if (gpsTimer) clearInterval(gpsTimer)
      motionTimer = null
      gpsTimer = null
      handlers = null
    },
    setScenario(next) {
      scenario = next
      announcePermissions()
    },
    setPhonePosition(position: PhonePosition) {
      gain = DETECTION.positionGain[position]
    },
    injectShake() {
      queue = SHAPES.pothole()
    },
    slowTo(kmh, seconds) {
      slowKmh = kmh
      slowUntil = Date.now() + seconds * 1000
    },
  }
}
