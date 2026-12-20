import type { PhonePosition, Scenario } from '../types'

/** One motion reading. */
export interface MotionSample {
  /** ms since 1970. */
  t: number
  /** Size of the acceleration with gravity removed, m/s² (can be negative). */
  mag: number
  /** Rotation rate, rad/s. */
  gyro: number
}

export interface GpsFix {
  t: number
  lat: number
  lon: number
  speedKmh: number
  accuracyM: number
  /** Direction of travel in degrees from north, when known. */
  heading?: number | null
}

export type SensorPermission = 'granted' | 'denied' | 'unavailable'

export interface SensorHandlers {
  onMotion: (sample: MotionSample) => void
  onGps: (fix: GpsFix) => void
  onPermission: (kind: 'motion' | 'location', state: SensorPermission) => void
  /** The ride was stopped outside the app (the Android notification's Stop button). */
  onStopped?: () => void
}

/**
 * Anything that can feed the detection engine: the phone's own sensors (device-source.ts)
 * or the simulated demo ride (mock-source.ts).
 */
export interface SensorSource {
  start: (handlers: SensorHandlers) => void
  stop: () => void
  setScenario: (scenario: Scenario) => void
  setPhonePosition: (position: PhonePosition) => void
  /** Test mode: simulate shaking the phone. */
  injectShake: () => void
  /** Demo ride only: the simulated rider slows to this speed for a while (as if they heard a warning). */
  slowTo?: (kmh: number, seconds: number) => void
}
