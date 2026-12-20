import type { Metadata } from 'next'
import { NavigateScreen } from '@/components/navigate/navigate-screen'

export const metadata: Metadata = { title: 'Navigate' }

export default function NavigatePage() {
  return <NavigateScreen />
}
