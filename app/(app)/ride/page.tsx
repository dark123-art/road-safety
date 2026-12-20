import type { Metadata } from 'next'
import { RideScreen } from '@/components/ride/ride-screen'

export const metadata: Metadata = { title: 'Ride' }

export default function RidePage() {
  return <RideScreen />
}
