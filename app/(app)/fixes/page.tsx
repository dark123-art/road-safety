import type { Metadata } from 'next'
import { FixesScreen } from '@/components/fixes/fixes-screen'

export const metadata: Metadata = { title: 'Fix list' }

export default function FixesPage() {
  return <FixesScreen />
}
