import { DETECTION, OVERTAKE, RIDE_SIM } from '../config'
import type { HazardType, PhonePosition, RoadPoint, Scenario } from '../types'
import type { SensorHandlers, SensorSource } from './types'

const SHAPES: Record<HazardType, () => number[]> = {
  pothole: () => {
    const peak = 10 + Math.random() * 4
    return [0.5, 3, peak, -peak * 0.62, 2.5, -1, 0.4]
  },
  speed_breaker: () => {
    const hump = [1.5, 4.5, 6, 3.5, 1]
    return [...hump, ...Array.from({ length: 12 }, () => (Math.random() - 0.5) * 0.8), ...hump]
  },
  rough_patch: () =>
    Array.from({ length: 40 }, () => (Math.random() < 0.5 ? -1 : 1) * (2.6 + Math.random() * 2.8)),
  bump: () => {
    const peak = 5 + Math.random() * 1.2
    return [0.4, 2, peak, -peak * 0.5, 1, 0]
  },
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
    handlers.onMotion({ t: now, az: shaped * gain + gaussianNoise(RIDE_SIM.noiseMs2) })
  }

  const gpsTick = () => {
    if (!handlers || scenario === 'location_denied') return
    const now = Date.now()
    if (now - startedAt < RIDE_SIM.gpsWarmupMs) return
    const elapsedS = (now - startedAt) / 1000
    const speedKmh =
      scenario === 'slow'
        ? RIDE_SIM.slowSpeedKmh + Math.random() * 2
        : RIDE_SIM.baseSpeedKmh + RIDE_SIM.speedSwingKmh * Math.sin(elapsedS / 11) + (Math.random() - 0.5) * 2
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
  }
}
