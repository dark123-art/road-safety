import type { HazardType, PhonePosition, Sensitivity } from '../types'

/** Where a detection came from. Demo detections (simulated sensors) never leave the phone. */
export type DetectionSource = 'phone' | 'test' | 'demo'
export type StoredLabel = 'real' | 'false' | null

/**
 * A signal clip packed small for storage: whole milliseconds from the trigger,
 * and acceleration / rotation in hundredths. About 5 KB per detection at 60 Hz.
 */
export interface PackedClip {
  t: number[]
  mag: number[]
  gyro: number[]
}

/** One detection exactly as it is stored on the phone and on the server. */
export interface StoredDetection {
  id: string
  rideId: string
  riderId: string
  /** When it happened, ms since 1970 (phone clock). */
  at: number
  type: HazardType
  /** Peak filtered jolt, m/s². */
  jolt: number
  /** Peak score: jolt divided by road noise. Compare with the threshold. */
  score: number
  /** Trigger threshold in use at the time (after sensitivity). */
  thr: number
  width: number
  dir: number
  speedKmh: number
  lat: number | null
  lon: number | null
  gpsAccM: number | null
  mount: PhonePosition
  sensitivity: Sensitivity
  source: DetectionSource
  label: StoredLabel
  labelAt: number | null
  clip: PackedClip | null
  /** Last change on the phone, ms. */
  updatedAt: number
  /** Set by the server when it receives the row; used for ?since= sync. */
  receivedAt?: number
  /** Set by the server: the signed-in account that sent it (never taken from the phone). */
  userId?: string | null
}

/** Local bookkeeping kept only in the phone's database. */
export interface LocalDetection extends StoredDetection {
  synced: 0 | 1
}
