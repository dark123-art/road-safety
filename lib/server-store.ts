import { applyReport } from './hazard-store'
import { getDetectionDb } from './detections/server-db'
import { isNight } from './hazard-meta'
import { SEED_HAZARDS } from './mock-data'
import type { Hazard, PassReport } from './types'

interface Store {
  hazards: Hazard[]
  passes: PassReport[]
}

const globalStore = globalThis as unknown as { __roadsense?: Store; __roadsenseReady?: Promise<Store> }

/**
 * Hazards and passes live in memory. Set SEED_DEMO_HAZARDS=0 to start without the Chennai demo hazards.
 * Detections are stored permanently (lib/detections/server-db.ts), so after a restart the hazard list
 * is rebuilt from them: see getStoreReady().
 */
export function getStore(): Store {
  if (!globalStore.__roadsense) {
    const seed = process.env.SEED_DEMO_HAZARDS === '0' ? [] : structuredClone(SEED_HAZARDS)
    globalStore.__roadsense = { hazards: seed, passes: [] }
  }
  return globalStore.__roadsense
}

/** The store, with every stored real-phone detection (not marked False) merged in once after a restart. */
export function getStoreReady(): Promise<Store> {
  globalStore.__roadsenseReady ??= (async () => {
    const store = getStore()
    try {
      const db = getDetectionDb()
      let since = 0
      for (;;) {
        const page = await db.list({ since, clips: false })
        if (!page.length) break
        for (const d of page.sort((a, b) => a.at - b.at)) {
          if (d.source !== 'phone' || d.label === 'false' || d.lat === null || d.lon === null) continue
          const r = applyReport(store.hazards, {
            lat: d.lat,
            lon: d.lon,
            type: d.type,
            jolt: d.jolt,
            speedKmh: d.speedKmh,
            riderId: d.riderId,
            at: new Date(d.at).toISOString(),
            night: isNight(new Date(d.at)),
          })
          store.hazards = r.hazards
        }
        since = Math.max(...page.map((d) => d.receivedAt ?? 0))
        if (page.length < 5000) break
      }
    } catch (err) {
      console.error('Could not rebuild hazards from stored detections:', err)
    }
    return store
  })()
  return globalStore.__roadsenseReady
}
