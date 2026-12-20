import type { Metadata } from 'next'
import { ReplayScreen } from '@/components/replay/replay-screen'

export const metadata: Metadata = { title: 'Real ride replay' }

export default function ReplayPage() {
  return <ReplayScreen />
}
