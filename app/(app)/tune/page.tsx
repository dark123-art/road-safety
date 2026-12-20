import type { Metadata } from 'next'
import { TuneScreen } from '@/components/tune/tune-screen'

export const metadata: Metadata = { title: 'Tune detection' }

export default function TunePage() {
  return <TuneScreen />
}
