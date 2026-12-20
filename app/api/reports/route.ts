import { NextResponse } from 'next/server'
import { applyReport } from '@/lib/hazard-store'
import { getStoreReady } from '@/lib/server-store'
import { parseHazardReport } from '@/lib/validate'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ hazards: (await getStoreReady()).hazards })
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const report = parseHazardReport(body)
  if (!report) return NextResponse.json({ error: 'Invalid report' }, { status: 400 })
  const store = await getStoreReady()
  const result = applyReport(store.hazards, report)
  store.hazards = result.hazards
  return NextResponse.json({ hazard: result.hazard }, { status: 201 })
}
