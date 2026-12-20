import { DETECTION } from './config'
import type { HazardType, PhonePosition, Sensitivity } from './types'

export function joltThreshold(sensitivity: Sensitivity, position: PhonePosition): number {
  return DETECTION.baseThresholdMs2 * DETECTION.sensitivityMultiplier[sensitivity] * DETECTION.positionGain[position]
}

function countPeaks(values: number[], minValue: number): number {
  let peaks = 0
  let lastPeak = -Infinity
  for (let i = 1; i < values.length - 1; i++) {
    const v = values[i]
    if (v >= minValue && v >= values[i - 1] && v >= values[i + 1] && i - lastPeak >= DETECTION.breakerMinPeakGapSamples) {
      peaks++
      lastPeak = i
    }
  }
  return peaks
}

/** Classify a 2 s window of absolute vertical jolt. Pure, so the real engine can replace it. */
export function classifyWindow(window: number[], threshold: number): { type: HazardType; jolt: number } {
  const peak = Math.max(...window)
  const busy = window.filter((v) => v >= threshold * DETECTION.roughSampleRatio).length
  let type: HazardType
  if (busy >= DETECTION.roughMinSamples) type = 'rough_patch'
  else if (countPeaks(window, peak * DETECTION.breakerPeakRatio) >= 2) type = 'speed_breaker'
  else if (peak >= threshold * DETECTION.potholePeakRatio) type = 'pothole'
  else type = 'bump'
  return { type, jolt: Math.round(peak * 10) / 10 }
}

export interface DetectorStep {
  level: number
  detection: { type: HazardType; jolt: number } | null
}

export function createDetector() {
  const buffer: number[] = []
  let pendingSince = 0
  let lastTriggerAt = -Infinity

  return {
    push(az: number, now: number, threshold: number): DetectorStep {
      buffer.push(Math.abs(az))
      if (buffer.length > DETECTION.windowSamples) buffer.shift()
      const level = Math.max(...buffer.slice(-DETECTION.levelSamples))

      if (!pendingSince && level >= threshold && now - lastTriggerAt >= DETECTION.cooldownMs) {
        pendingSince = now
        lastTriggerAt = now
      }
      if (pendingSince && now - pendingSince >= DETECTION.classifyDelayMs) {
        pendingSince = 0
        return { level, detection: classifyWindow(buffer, threshold) }
      }
      return { level, detection: null }
    },
    reset() {
      buffer.length = 0
      pendingSince = 0
      lastTriggerAt = -Infinity
    },
  }
}
