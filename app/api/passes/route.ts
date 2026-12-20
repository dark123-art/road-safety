import { NextResponse } from 'next/server'
import { applyPass } from '@/lib/hazard-store'
import { getStoreReady } from '@/lib/server-store'
import { parsePassReport } from '@/lib/validate'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ passes: (await getStoreReady()).passes.slice(-200) })
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const pass = parsePassReport(body)
  if (!pass) return NextResponse.json({ error: 'Invalid pass' }, { status: 400 })
  const store = await getStoreReady()
  const result = applyPass(store.hazards, pass)
  if (!result.hazard) return NextResponse.json({ error: 'Hazard not found' }, { status: 404 })
  store.hazards = result.hazards
  store.passes.push(pass)
  return NextResponse.json({ hazard: result.hazard }, { status: 201 })
}
