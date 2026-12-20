import type { HazardType } from '@/lib/types'

/** Map pin letter and colour for each hazard type (no map library here, so screens can import it on the server). */
export const PIN: Record<HazardType, { label: string; color: string }> = {
  pothole: { label: 'P', color: '#CF3A2C' },
  speed_breaker: { label: 'SB', color: '#B9770E' },
  rough_patch: { label: 'R', color: '#C94A0C' },
  bump: { label: 'B', color: '#6B645D' },
}
