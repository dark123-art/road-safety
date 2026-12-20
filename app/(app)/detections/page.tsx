import type { Metadata } from 'next'
import { DetectionsScreen } from '@/components/detections/detections-screen'

export const metadata: Metadata = { title: 'Detections' }

export default function DetectionsPage() {
  return <DetectionsScreen />
}
