import { createHash } from 'node:crypto'
import type { StoredDetection } from './types'

/**
 * What anyone may read about a detection: the rider id is replaced by a scrambled stand-in, and the
 * account id is left out, so one rider's id cannot be used to change or delete their data.
 * The phone that made a detection still knows its own copy.
 */
export function publicDetection(d: StoredDetection): StoredDetection {
  const { userId, ...rest } = d
  void userId
  return { ...rest, riderId: `p-${createHash('sha256').update(`roadsense:${d.riderId}`).digest('hex').slice(0, 16)}` }
}
