import type { Metadata } from 'next'
import { MarkScreen } from '@/components/mark/mark-screen'

export const metadata: Metadata = { title: 'Hazard marker' }

export default function MarkPage() {
  return <MarkScreen />
}
