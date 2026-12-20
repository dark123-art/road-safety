export type HazardType = 'pothole' | 'speed_breaker' | 'rough_patch' | 'bump'

export interface Hazard {
  id: string
  type: HazardType
  lat: number
  lon: number
  /** Average vertical jolt in m/s². */
  jolt: number
  speedKmh: number
  riders: number
  ridersNeeded: number
  confirmed: boolean
  cleanPasses: number
  fixed: boolean
  firstSeen: string
  nightCount: number
  safeSpeedKmh: number
  place: string
  riderIds?: string[]
  /** How many reports called it each type; the map shows the most common one. */
  votes?: Partial<Record<HazardType, number>>
}

export interface Stretch {
  id: string
  lengthM: number
  meanSqueezePct: number
  minSightM: number
  startLat: number
  startLon: number
  endLat: number
  endLon: number
  fix: string
  place: string
  startM: number
  endM: number
}

export interface HazardReport {
  lat: number
  lon: number
  type: HazardType
  jolt: number
  speedKmh: number
  riderId: string
  at: string
  night: boolean
}

export interface PassReport {
  hazardId: string
  riderId: string
  jolted: boolean
  at: string
  officerRepair?: boolean
}

export type PhonePosition = 'pocket' | 'handlebar' | 'bag'
export type Sensitivity = 'low' | 'normal' | 'high'

export type RideStatus =
  | { kind: 'idle' }
  | { kind: 'waiting_gps' }
  | { kind: 'detecting' }
  | { kind: 'test' }
  | { kind: 'paused_gps'; accuracyM: number }
  | { kind: 'paused_speed'; speedKmh: number }
  | { kind: 'paused_motion'; unavailable?: boolean }
  | { kind: 'paused_location' }

export type DetectionLabel = 'real' | 'false' | null

export interface Detection {
  id: string
  type: HazardType
  jolt: number
  speedKmh: number
  lat: number
  lon: number
  at: number
  label: DetectionLabel
  test: boolean
}

export interface RoadPoint {
  lat: number
  lon: number
  sightM?: number
}

export type VehicleType = 'scooter' | 'car' | 'bus'

export interface OvertakeAssumptions {
  riderKmh: number
  aheadKmh: number
  oncomingKmh: number
  gapBeforeM: number
  gapAfterM: number
  vehicle: VehicleType
  speedSpreadPct: number
  oncomingSpreadPct: number
  gapSpreadPct: number
  safetyBufferM: number
}

export interface OvertakeInputs {
  riderKmh: number
  aheadKmh: number
  oncomingKmh: number
  sightM: number
  gapBeforeM: number
  gapAfterM: number
  vehicle: VehicleType
}

export interface OvertakeVerdict {
  squeezePct: number
  needsM: number
  marginM: number
  passTimeS: number
  riderTravelM: number
  oncomingTravelM: number
  feasible: boolean
}

export interface AuditStep {
  index: number
  distM: number
  lat: number
  lon: number
  sightM: number
  squeezePct: number
}

export interface AuditResult {
  name: string
  steps: AuditStep[]
  stretches: Stretch[]
  totalM: number
  assumptions: OvertakeAssumptions
  sightSource: 'data' | 'estimated'
}

export type Scenario =
  | 'normal'
  | 'low_gps'
  | 'slow'
  | 'motion_denied'
  | 'location_denied'
  | 'battery_saver'
  | 'offline'

export type Rating = 'high' | 'medium' | 'low'
