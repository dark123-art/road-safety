'use client'

import { auth } from '../auth'
import { getRiderId } from '../rider-id'
import { localDb } from './local-db'
import type { LocalDetection, PackedClip, StoredDetection, StoredLabel } from './types'

/** What the screens need (the signal clip stays in the database until the Tune screen asks for it). */
export interface DetectionSummary extends Omit<StoredDetection, 'clip'> {
  hasClip: boolean
  mine: boolean
  synced: boolean
}

export interface DetectionsState {
  loaded: boolean
  items: DetectionSummary[]
  /** Detections on this phone that the server has not confirmed yet. */
  pending: number
  syncing: boolean
  lastSync: number | null
  error: string | null
  storage: 'file' | 'supabase' | null
  /** False if the browser blocked the phone database (detections then last only until the tab closes). */
  persistent: boolean
}

const BATCH = 25
const listeners = new Set<() => void>()
let state: DetectionsState = {
  loaded: false,
  items: [],
  pending: 0,
  syncing: false,
  lastSync: null,
  error: null,
  storage: null,
  persistent: true,
}
const byId = new Map<string, DetectionSummary>()

function emit(patch: Partial<DetectionsState> = {}) {
  state = { ...state, ...patch, items: [...byId.values()].sort((a, b) => b.at - a.at) }
  state.pending = state.items.filter((d) => d.mine && !d.synced && d.source !== 'demo').length
  listeners.forEach((l) => l())
}

function summary(d: StoredDetection, synced: boolean): DetectionSummary {
  const { clip, ...rest } = d
  return { ...rest, hasClip: Boolean(clip && clip.t.length), mine: d.riderId === getRiderId(), synced }
}

let initPromise: Promise<void> | null = null
let pushTimer: ReturnType<typeof setTimeout> | null = null
let syncing = false

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 15000)
  try {
    const authHeader = await auth.header()
    const res = await fetch(url, { ...init, signal: ctrl.signal, headers: { 'Content-Type': 'application/json', ...authHeader, ...init?.headers } })
    const body = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (!res.ok) throw new Error(body.error || `Server error ${res.status}`)
    return body
  } finally {
    clearTimeout(timer)
  }
}

async function push(): Promise<void> {
  for (;;) {
    const batch = (await localDb.unsynced(BATCH)).filter((d) => d.source !== 'demo')
    if (!batch.length) return
    const res = await request<{ saved: number; refused: number; invalid: number; storage: DetectionsState['storage'] }>('/api/detections', {
      method: 'POST',
      body: JSON.stringify({ detections: batch.map(({ synced, ...d }) => d) }),
    })
    // Rows the server refused as invalid are marked sent too, so one bad row cannot block the queue forever.
    // A row changed while it was uploading (a new Real/False mark, its clip) stays queued for the next round.
    const done: LocalDetection[] = []
    for (const sent of batch) {
      const now = await localDb.getDetection(sent.id)
      if (now && now.updatedAt === sent.updatedAt) done.push({ ...now, synced: 1 })
    }
    await localDb.putDetections(done)
    done.forEach((d) => byId.set(d.id, summary(d, true)))
    emit({ storage: res.storage })
    if (batch.length < BATCH) return
  }
}

async function pull(): Promise<void> {
  let since = (await localDb.getMeta<number>('lastPull')) ?? 0
  for (;;) {
    const res = await request<{ detections: StoredDetection[]; next: number; storage: DetectionsState['storage'] }>(
      `/api/detections?since=${since}`,
    )
    const fresh: LocalDetection[] = []
    for (const d of res.detections) {
      const local = byId.get(d.id)
      // This phone's own copy is the master: it holds the clip and the latest Real/False mark.
      if (local?.mine) continue
      fresh.push({ ...d, synced: 1 })
    }
    if (fresh.length) {
      await localDb.putDetections(fresh)
      fresh.forEach((d) => byId.set(d.id, summary(d, true)))
    }
    since = res.next
    await localDb.setMeta('lastPull', since)
    emit({ storage: res.storage })
    if (res.detections.length < 5000) return
  }
}

export const detectionsStore = {
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
  getSnapshot: () => state,

  init(): Promise<void> {
    initPromise ??= (async () => {
      const [rows, persistent] = await Promise.all([localDb.allDetections(), localDb.persistent()])
      rows.forEach((d) => byId.set(d.id, summary(d, d.synced === 1)))
      emit({ loaded: true, persistent })
    })()
    return initPromise
  },

  /** Upload what is waiting, then download what other riders found. Safe to call often. */
  async sync(): Promise<void> {
    await detectionsStore.init()
    if (syncing) return
    syncing = true
    emit({ syncing: true })
    try {
      await push()
      await pull()
      emit({ syncing: false, lastSync: Date.now(), error: null })
    } catch (err) {
      emit({ syncing: false, error: err instanceof Error && err.name !== 'AbortError' ? err.message : 'Server not reachable' })
    } finally {
      syncing = false
    }
  },

  schedulePush(delayMs = 3000) {
    if (pushTimer) clearTimeout(pushTimer)
    pushTimer = setTimeout(() => void detectionsStore.sync(), delayMs)
  },

  /** Save a new detection on the phone. It is uploaded a few seconds later, once its signal clip is attached. */
  async add(d: StoredDetection) {
    await detectionsStore.init()
    const row: LocalDetection = { ...d, synced: d.source === 'demo' ? 1 : 0 }
    byId.set(row.id, summary(row, row.synced === 1))
    emit()
    await localDb.putDetections([row])
    if (d.source !== 'demo') detectionsStore.schedulePush()
  },

  async attachClip(id: string, clip: PackedClip) {
    const row = await localDb.getDetection(id)
    if (!row) return
    const next: LocalDetection = { ...row, clip, updatedAt: Date.now(), synced: row.source === 'demo' ? 1 : 0 }
    await localDb.putDetections([next])
    byId.set(id, summary(next, next.synced === 1))
    emit()
    if (row.source !== 'demo') detectionsStore.schedulePush()
  },

  /** Mark one of this phone's detections Real or False (or clear the mark). */
  async label(id: string, label: StoredLabel) {
    const row = await localDb.getDetection(id)
    if (!row || row.riderId !== getRiderId()) return
    const now = Date.now()
    const next: LocalDetection = { ...row, label, labelAt: label ? now : null, updatedAt: now, synced: row.source === 'demo' ? 1 : 0 }
    await localDb.putDetections([next])
    byId.set(id, summary(next, next.synced === 1))
    emit()
    if (row.source !== 'demo') detectionsStore.schedulePush(1500)
  },

  /** The signal clip of one detection: from this phone's database, or from the server. */
  async clipFor(id: string): Promise<PackedClip | null> {
    const local = await localDb.getDetection(id)
    if (local?.clip) return local.clip
    try {
      const res = await request<{ detection: StoredDetection }>(`/api/detections?id=${encodeURIComponent(id)}`)
      return res.detection.clip
    } catch {
      return null
    }
  },

  /** Forget every detection on this phone (after Delete my data). */
  async resetLocal() {
    await localDb.clearAll()
    byId.clear()
    emit({ lastSync: null, error: null })
  },

  /** Remove demo (simulated) detections from this phone. They were never uploaded. */
  async clearDemo() {
    const ids = [...byId.values()].filter((d) => d.source === 'demo').map((d) => d.id)
    await localDb.deleteDetections(ids)
    ids.forEach((id) => byId.delete(id))
    emit()
    return ids.length
  },

  /**
   * Every detection that has a signal clip, with the clip, for the Tune screen:
   * this phone's own from its database, other riders' fetched from the server.
   */
  async withClips(includeServer: boolean): Promise<StoredDetection[]> {
    await detectionsStore.init()
    const local = (await localDb.allDetections()).filter((d) => d.clip && d.clip.t.length)
    const out = new Map<string, StoredDetection>(local.map(({ synced, ...d }) => [d.id, d]))
    if (includeServer) {
      let since = 0
      for (;;) {
        const res = await request<{ detections: StoredDetection[] }>(`/api/detections?clips=1&since=${since}`)
        for (const d of res.detections) if (d.clip && d.clip.t.length && !out.has(d.id)) out.set(d.id, d)
        if (res.detections.length < 5000) break
        since = Math.max(...res.detections.map((d) => d.receivedAt ?? 0))
      }
    }
    return [...out.values()]
  },
}
