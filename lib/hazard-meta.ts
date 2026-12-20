import { NIGHT_HOURS, SAFE_SPEED_KMH } from './config'
import type { HazardType } from './types'

export const HAZARD_META: Record<HazardType, { label: string; letter: string; fix: string; spoken: string }> = {
  pothole: {
    label: 'Pothole',
    letter: 'P',
    fix: 'Fill and compact the pothole, then seal the edges before the rains.',
    spoken: 'Pothole',
  },
  speed_breaker: {
    label: 'Speed breaker',
    letter: 'SB',
    fix: 'Paint white stripes on the breaker and add a warning sign 40 m before.',
    spoken: 'Speed breaker',
  },
  rough_patch: {
    label: 'Rough patch',
    letter: 'R',
    fix: 'Resurface the broken stretch and level it with the road on both sides.',
    spoken: 'Rough road',
  },
  bump: {
    label: 'Bump',
    letter: 'J',
    fix: 'Level the joint or manhole cover with the road surface.',
    spoken: 'Bump',
  },
}

export const HAZARD_TYPES: HazardType[] = ['pothole', 'speed_breaker', 'rough_patch', 'bump']

export function safeSpeedFor(type: HazardType, jolt: number): number {
  const base = SAFE_SPEED_KMH[type]
  const reduced = jolt >= SAFE_SPEED_KMH.severeJoltMs2 ? base - SAFE_SPEED_KMH.severeReductionKmh : base
  return Math.max(SAFE_SPEED_KMH.minimumKmh, reduced)
}

export function isNight(date: Date): boolean {
  const h = date.getHours()
  return h >= NIGHT_HOURS.start || h < NIGHT_HOURS.end
}
