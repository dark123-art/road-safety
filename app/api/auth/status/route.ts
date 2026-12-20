import { NextResponse } from 'next/server'
import { authEnabled } from '@/lib/auth-server'

export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({ enabled: authEnabled() })
}
