import { NextResponse } from 'next/server'
import { authEnabled, userFrom } from '@/lib/auth-server'
import { publicDetection } from '@/lib/detections/public'
import { getDetectionDb } from '@/lib/detections/server-db'
import { clientIp, limited } from '@/lib/rate-limit'
import { parseStoredDetection } from '@/lib/detections/validate'

export const dynamic = 'force-dynamic'

const MAX_BODY = 2_000_000
const MAX_BATCH = 100

/** GET /api/detections?since=<ms>&clips=1  Every stored detection the server received after `since`. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams
  const one = q.get('id')
  if (one) {
    if (!/^[\w-]{1,80}$/.test(one)) return NextResponse.json({ error: 'Bad id' }, { status: 400 })
    const d = await getDetectionDb().get(one).catch(() => null)
    return d ? NextResponse.json({ detection: publicDetection(d) }) : NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const since = Number(q.get('since')) || 0
  const clips = q.get('clips') === '1'
  const limit = Number(q.get('limit')) || undefined
  try {
    const db = getDetectionDb()
    const detections = await db.list({ since, clips, limit })
    const next = detections.reduce((m, d) => Math.max(m, d.receivedAt ?? 0), since)
    return NextResponse.json({ detections: detections.map(publicDetection), next, storage: db.kind })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Storage error' }, { status: 503 })
  }
}

/** POST /api/detections  Body: { detections: StoredDetection[] }. Saves new rows and updates the sender's own rows. */
export async function POST(request: Request) {
  if (limited(`det-ip:${clientIp(request)}`, 120, 60_000)) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  const text = await request.text()
  if (text.length > MAX_BODY) return NextResponse.json({ error: 'Too large' }, { status: 413 })
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return NextResponse.json({ error: 'Bad JSON' }, { status: 400 })
  }
  const list = Array.isArray((body as { detections?: unknown })?.detections) ? (body as { detections: unknown[] }).detections : [body]
  if (list.length > MAX_BATCH) return NextResponse.json({ error: `At most ${MAX_BATCH} per request` }, { status: 413 })
  const good = list.map(parseStoredDetection)
  const user = authEnabled() ? await userFrom(request) : null
  // The account comes from the sign-in, never from the phone's own data.
  const valid = good.filter((d): d is NonNullable<typeof d> => d !== null).map((d) => ({ ...d, userId: user?.id ?? null }))
  try {
    const db = getDetectionDb()
    const res = await db.upsert(valid)
    return NextResponse.json({ saved: res.saved, refused: res.refused, invalid: list.length - valid.length, storage: db.kind })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Storage error' }, { status: 503 })
  }
}
