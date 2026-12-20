'use client'

import type { LocalDetection } from './types'

/**
 * The phone's own database (IndexedDB). Every detection is written here first, so nothing is lost
 * when there is no signal, the tab is closed, or the server restarts. Recorded raw rides live here too.
 * Falls back to memory if the browser blocks IndexedDB (some private modes).
 */

const DB_NAME = 'roadsense'
const VERSION = 1

export interface StoredRide {
  id: string
  startedAt: number
  endedAt: number
  mount: LocalDetection['mount']
  sensitivity: LocalDetection['sensitivity']
  source: 'phone' | 'demo'
  /** Seconds since the start of the ride, one entry per motion sample. */
  t: number[]
  mag: number[]
  gyro: number[]
  kmh: number[]
  lat: (number | null)[]
  lon: (number | null)[]
  detections: number
}

let dbPromise: Promise<IDBDatabase | null> | null = null
const memory = { detections: new Map<string, LocalDetection>(), rides: new Map<string, StoredRide>() }

function open(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    let req: IDBOpenDBRequest
    try {
      req = indexedDB.open(DB_NAME, VERSION)
    } catch {
      return resolve(null)
    }
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('detections')) {
        const s = db.createObjectStore('detections', { keyPath: 'id' })
        s.createIndex('synced', 'synced')
        s.createIndex('at', 'at')
      }
      if (!db.objectStoreNames.contains('rides')) db.createObjectStore('rides', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
    req.onblocked = () => resolve(null)
  })
  return dbPromise
}

const wrap = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })

export const localDb = {
  async putDetections(rows: LocalDetection[]) {
    const db = await open()
    if (!db) {
      rows.forEach((r) => memory.detections.set(r.id, r))
      return
    }
    const tx = db.transaction('detections', 'readwrite')
    const s = tx.objectStore('detections')
    rows.forEach((r) => s.put(r))
    await done(tx)
  },

  async getDetection(id: string): Promise<LocalDetection | undefined> {
    const db = await open()
    if (!db) return memory.detections.get(id)
    return wrap(db.transaction('detections').objectStore('detections').get(id) as IDBRequest<LocalDetection | undefined>)
  },

  async allDetections(): Promise<LocalDetection[]> {
    const db = await open()
    if (!db) return [...memory.detections.values()]
    return wrap(db.transaction('detections').objectStore('detections').getAll() as IDBRequest<LocalDetection[]>)
  },

  async unsynced(limit: number): Promise<LocalDetection[]> {
    const db = await open()
    if (!db) return [...memory.detections.values()].filter((d) => !d.synced).slice(0, limit)
    const idx = db.transaction('detections').objectStore('detections').index('synced')
    return wrap(idx.getAll(IDBKeyRange.only(0), limit) as IDBRequest<LocalDetection[]>)
  },

  async deleteDetections(ids: string[]) {
    const db = await open()
    if (!db) {
      ids.forEach((id) => memory.detections.delete(id))
      return
    }
    const tx = db.transaction('detections', 'readwrite')
    ids.forEach((id) => tx.objectStore('detections').delete(id))
    await done(tx)
  },

  async putRide(ride: StoredRide) {
    const db = await open()
    if (!db) {
      memory.rides.set(ride.id, ride)
      return
    }
    const tx = db.transaction('rides', 'readwrite')
    tx.objectStore('rides').put(ride)
    await done(tx)
  },

  async allRides(): Promise<StoredRide[]> {
    const db = await open()
    if (!db) return [...memory.rides.values()]
    return wrap(db.transaction('rides').objectStore('rides').getAll() as IDBRequest<StoredRide[]>)
  },

  async deleteRide(id: string) {
    const db = await open()
    if (!db) {
      memory.rides.delete(id)
      return
    }
    const tx = db.transaction('rides', 'readwrite')
    tx.objectStore('rides').delete(id)
    await done(tx)
  },

  async getMeta<T>(key: string): Promise<T | undefined> {
    const db = await open()
    if (!db) return undefined
    return wrap(db.transaction('meta').objectStore('meta').get(key) as IDBRequest<T | undefined>)
  },

  async setMeta(key: string, value: unknown) {
    const db = await open()
    if (!db) return
    const tx = db.transaction('meta', 'readwrite')
    tx.objectStore('meta').put(value, key)
    await done(tx)
  },

  persistent: async () => (await open()) !== null,

  /** Remove every detection, recorded ride and sync marker from this phone. */
  async clearAll() {
    memory.detections.clear()
    memory.rides.clear()
    const db = await open()
    if (!db) return
    const tx = db.transaction(['detections', 'rides', 'meta'], 'readwrite')
    tx.objectStore('detections').clear()
    tx.objectStore('rides').clear()
    tx.objectStore('meta').clear()
    await done(tx)
  },
}
