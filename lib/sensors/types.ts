import type { PhonePosition, Scenario } from '../types'

/** Vertical acceleration with gravity removed, in m/s². */
export interface MotionSample {
  t: number
  az: number
}

export interface GpsFix {
  t: number
  lat: number
  lon: number
  speedKmh: number
  accuracyM: number
}

export type SensorPermission = 'granted' | 'denied'

export interface SensorHandlers {
  onMotion: (sample: MotionSample) => void
  onGps: (fix: GpsFix) => void
  onPermission: (kind: 'motion' | 'location', state: SensorPermission) => void
}

/**
 * Anything that can feed the detection engine: the mocked source below,
 * or a real DeviceMotion + Geolocation source added later.
 */
export interface SensorSource {
  start: (handlers: SensorHandlers) => void
  stop: () => void
  setScenario: (scenario: Scenario) => void
  setPhonePosition: (position: PhonePosition) => void
  /** Test mode: simulate shaking the phone. */
  injectShake: () => void
}
