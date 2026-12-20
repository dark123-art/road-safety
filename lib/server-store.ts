import { SEED_HAZARDS } from './mock-data'
import type { Hazard, PassReport } from './types'

interface Store {
  hazards: Hazard[]
  passes: PassReport[]
}

const globalStore = globalThis as unknown as { __roadsense?: Store }

/** Demo in-memory store. Swap for a database when the backend is ready. */
export function getStore(): Store {
  if (!globalStore.__roadsense) {
    globalStore.__roadsense = { hazards: structuredClone(SEED_HAZARDS), passes: [] }
  }
  return globalStore.__roadsense
}
