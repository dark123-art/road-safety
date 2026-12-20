import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { StoredDetection } from './types'

/**
 * Permanent storage for every detection.
 *
 * - If SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set, rows go to the `detections` table
 *   (create it with supabase/migrations/0001_detections.sql). Use this on Render, Vercel or any
 *   host whose disk is wiped on restart.
 * - Otherwise rows go to data/detections.jsonl (or $DATA_DIR/detections.jsonl): fine on your own
 *   computer or a server with a persistent disk.
 */

export interface ListOptions {
  /** Only rows the server received after this time (ms). */
  since?: number
  /** Include the signal clips (needed for tuning, large). */
  clips?: boolean
  limit?: number
}

export interface DetectionDb {
  kind: 'file' | 'supabase'
  upsert(rows: StoredDetection[]): Promise<{ saved: number; refused: number }>
  list(opts: ListOptions): Promise<StoredDetection[]>
  /** One detection with its clip. */
  get(id: string): Promise<StoredDetection | null>
  /** Delete every detection of this phone (riderId) and, if given, of this account (userId). Returns how many. */
  deleteFor(riderId: string, userId: string | null): Promise<number>
}

const MAX_LIST = 5000

/** A rider may only change their own detections (for example to mark them Real or False). */
function allowed(existing: StoredDetection | undefined, next: StoredDetection) {
  return !existing || existing.riderId === next.riderId
}

// ---------------------------------------------------------------- file backend

function fileDb(): DetectionDb {
  const dir = process.env.DATA_DIR || path.join(process.cwd(), 'data')
  const file = path.join(dir, 'detections.jsonl')
  const rows = new Map<string, StoredDetection>()
  let lines = 0
  let loaded: Promise<void> | null = null
  let chain: Promise<unknown> = Promise.resolve()

  const load = () =>
    (loaded ??= (async () => {
      let txt = ''
      try {
        txt = await fs.readFile(file, 'utf8')
      } catch {
        return
      }
      for (const line of txt.split('\n')) {
        if (!line.trim()) continue
        lines++
        try {
          const r = JSON.parse(line) as StoredDetection
          if (r && typeof r.id === 'string') rows.set(r.id, r)
        } catch {
          // A half-written last line after a crash is skipped; every earlier line is kept.
        }
      }
    })())

  // Writes are queued so they never overlap. The file is append-only; it is rewritten
  // (temp file, then rename) only when old versions of rows take up most of it.
  const write = (fn: () => Promise<void>) => {
    const next = chain.then(fn)
    chain = next.catch(() => {})
    return next
  }

  return {
    kind: 'file',
    async upsert(input) {
      await load()
      const now = Date.now()
      const accepted: StoredDetection[] = []
      let refused = 0
      for (const r of input) {
        if (!allowed(rows.get(r.id), r)) {
          refused++
          continue
        }
        // A later update sent while signed out keeps the account the row was first sent with.
        const row = { ...r, userId: r.userId ?? rows.get(r.id)?.userId ?? null, receivedAt: now }
        rows.set(r.id, row)
        accepted.push(row)
      }
      if (accepted.length) {
        await write(async () => {
          await fs.mkdir(dir, { recursive: true })
          await fs.appendFile(file, accepted.map((r) => JSON.stringify(r)).join('\n') + '\n')
          lines += accepted.length
          if (lines > 2 * rows.size + 1000) {
            const tmp = `${file}.tmp`
            await fs.writeFile(tmp, [...rows.values()].map((r) => JSON.stringify(r)).join('\n') + '\n')
            await fs.rename(tmp, file)
            lines = rows.size
          }
        })
      }
      return { saved: accepted.length, refused }
    },
    async list({ since = 0, clips = false, limit = MAX_LIST }) {
      await load()
      const out: StoredDetection[] = []
      for (const r of rows.values()) if ((r.receivedAt ?? 0) > since) out.push(clips ? r : { ...r, clip: null })
      out.sort((a, b) => (a.receivedAt ?? 0) - (b.receivedAt ?? 0))
      return out.slice(0, Math.min(limit, MAX_LIST))
    },
    async get(id) {
      await load()
      return rows.get(id) ?? null
    },
    async deleteFor(riderId, userId) {
      await load()
      const gone = [...rows.values()].filter((r) => r.riderId === riderId || (userId && r.userId === userId)).map((r) => r.id)
      gone.forEach((id) => rows.delete(id))
      if (gone.length) {
        await write(async () => {
          await fs.mkdir(dir, { recursive: true })
          const tmp = `${file}.tmp`
          await fs.writeFile(tmp, [...rows.values()].map((r) => JSON.stringify(r)).join('\n') + (rows.size ? '\n' : ''))
          await fs.rename(tmp, file)
          lines = rows.size
        })
      }
      return gone.length
    },
  }
}

// ------------------------------------------------------------ supabase backend

interface Row {
  id: string
  rider_id: string
  ride_id: string
  at: number
  received_at: number
  type: string
  source: string
  label: string | null
  lat: number | null
  lon: number | null
  data: Omit<StoredDetection, 'clip'>
  clip: StoredDetection['clip']
}

function supabaseDb(url: string, key: string): DetectionDb {
  const base = `${url.replace(/\/$/, '')}/rest/v1/detections`
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  const call = async (q: string, init?: RequestInit) => {
    const res = await fetch(`${base}${q}`, { ...init, headers: { ...headers, ...init?.headers }, cache: 'no-store' })
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`)
    return res
  }
  return {
    kind: 'supabase',
    async upsert(input) {
      if (!input.length) return { saved: 0, refused: 0 }
      const ids = input.map((r) => `"${r.id}"`).join(',')
      const existing = (await (await call(`?select=id,rider_id,uid:data->>userId&id=in.(${ids})`)).json()) as { id: string; rider_id: string; uid: string | null }[]
      const owner = new Map(existing.map((e) => [e.id, e.rider_id]))
      const account = new Map(existing.map((e) => [e.id, e.uid]))
      const now = Date.now()
      const ok = input.filter((r) => !owner.has(r.id) || owner.get(r.id) === r.riderId)
      if (ok.length) {
        const rows: Row[] = ok.map(({ clip, ...d }) => {
          const data = { ...d, userId: d.userId ?? account.get(d.id) ?? null }
          return {
          id: data.id,
          rider_id: data.riderId,
          ride_id: data.rideId,
          at: data.at,
          received_at: now,
          type: data.type,
          source: data.source,
          label: data.label,
          lat: data.lat,
          lon: data.lon,
          data: { ...data, receivedAt: now },
          clip,
          }
        })
        await call('?on_conflict=id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(rows),
        })
      }
      return { saved: ok.length, refused: input.length - ok.length }
    },
    async list({ since = 0, clips = false, limit = MAX_LIST }) {
      const sel = clips ? 'data,clip' : 'data'
      const res = await call(`?select=${sel}&received_at=gt.${Math.floor(since)}&order=received_at.asc&limit=${Math.min(limit, MAX_LIST)}`)
      const rows = (await res.json()) as { data: StoredDetection; clip?: StoredDetection['clip'] }[]
      return rows.map((r) => ({ ...r.data, clip: clips ? (r.clip ?? null) : null }))
    },
    async deleteFor(riderId, userId) {
      const filter = userId ? `or=(rider_id.eq.${encodeURIComponent(riderId)},data->>userId.eq.${encodeURIComponent(userId)})` : `rider_id=eq.${encodeURIComponent(riderId)}`
      const res = await call(`?${filter}`, { method: 'DELETE', headers: { Prefer: 'return=representation' } })
      return ((await res.json()) as unknown[]).length
    },
    async get(id) {
      const res = await call(`?select=data,clip&id=eq.${encodeURIComponent(id)}`)
      const rows = (await res.json()) as { data: StoredDetection; clip: StoredDetection['clip'] }[]
      return rows[0] ? { ...rows[0].data, clip: rows[0].clip ?? null } : null
    },
  }
}

const g = globalThis as unknown as { __rsDetectionDb?: DetectionDb }

export function getDetectionDb(): DetectionDb {
  if (!g.__rsDetectionDb) {
    const url = process.env.SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    g.__rsDetectionDb = url && key ? supabaseDb(url, key) : fileDb()
  }
  return g.__rsDetectionDb
}
