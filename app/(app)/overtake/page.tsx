import type { Metadata } from 'next'
import { OvertakeScreen } from '@/components/overtake/overtake-screen'

export const metadata: Metadata = { title: 'Overtake' }

export default function OvertakePage() {
  return <OvertakeScreen />
}
