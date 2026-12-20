/**
 * Tunable numbers for the overtaking model, crowd confirmation and the UI.
 */

/**
 * Detector thresholds live in lib/detector/engine.ts (DEFAULT_SETTINGS) and can be changed on the Tune screen.
 * These are display and demo-ride values only.
 */
export const DETECTION = {
  /** Demo ride only: how much of the road jolt reaches the phone in each position. */
  positionGain: { handlebar: 1, pocket: 0.7, bag: 0.65 },
  /** Detections shown on the Ride screen. Every detection is still saved. */
  historyLimit: 10,
  meterMaxRatio: 1.8,
} as const

export const GATES = {
  maxGpsAccuracyM: 35,
  gpsGoodM: 12,
} as const

export const CROWD = {
  clusterRadiusM: 15,
  ridersNeeded: 3,
  cleanPassesToFix: 5,
  passRadiusM: 20,
  passJoltWindowMs: 3000,
} as const

export const WARNING = {
  lookAheadM: 300,
  replayStepM: 15,
  replayTickMs: 1000,
} as const

export const SAFE_SPEED_KMH = {
  pothole: 20,
  speed_breaker: 15,
  rough_patch: 30,
  bump: 25,
  severeJoltMs2: 10,
  severeReductionKmh: 5,
  minimumKmh: 10,
} as const

export const OVERTAKE = {
  stepM: 10,
  riderLengthM: 2,
  vehicleLengthM: { scooter: 2, car: 4.5, bus: 12 },
  samples: 240,
  seed: 20261219,
  sightCapM: 600,
  lateralClearM: 5,
  stretchThresholdPct: 50,
  mergeGapM: 30,
  minStretchM: 40,
  defaults: {
    riderKmh: 60,
    aheadKmh: 40,
    oncomingKmh: 60,
    gapBeforeM: 15,
    gapAfterM: 15,
    vehicle: 'bus',
    speedSpreadPct: 10,
    oncomingSpreadPct: 20,
    gapSpreadPct: 25,
    safetyBufferM: 0,
  },
  single: { sightM: 300 },
  ranges: {
    riderKmh: [20, 100],
    aheadKmh: [10, 80],
    oncomingKmh: [20, 100],
    sightM: [50, 600],
    gapBeforeM: [5, 40],
    gapAfterM: [5, 40],
  },
} as const

export const RISK_BANDS = {
  cautionPct: 25,
  dangerPct: 55,
} as const

export const PRIORITY = {
  nightWeight: 1.3,
  highScore: 65,
  mediumScore: 40,
  pendingFactor: 0.6,
  maxJoltMs2: 14,
  reportsForFullWeight: 8,
  stretchReferenceSightM: 400,
  topForReport: 10,
} as const

export const NETWORK = {
  timeoutMs: 3500,
} as const

export const RIDE_SIM = {
  /** Demo ride motion readings every 20 ms (50 per second), like a real phone. */
  tickMs: 20,
  gpsTickMs: 1000,
  gpsWarmupMs: 2200,
  baseSpeedKmh: 44,
  speedSwingKmh: 9,
  noiseMs2: 0.5,
  firstEventMs: 6000,
  eventGapMs: [9000, 15000],
  goodAccuracyM: [4, 9],
  lowGpsAccuracyM: 48,
  slowSpeedKmh: 6,
} as const

export const DIM = {
  holdToUnlockMs: 1000,
  tripleTapWindowMs: 600,
} as const

export const BATTERY = {
  lowLevel: 0.2,
} as const

export const NIGHT_HOURS = { start: 19, end: 6 } as const

/** Where Android riders download the app (built by .github/workflows/android.yml). */
export const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL || 'https://github.com/dark123-art/road-safety/releases/latest/download/RoadSense.apk'
