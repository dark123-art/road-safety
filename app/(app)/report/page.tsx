import type { Metadata } from 'next'
import { ReportScreen } from '@/components/report/report-screen'

export const metadata: Metadata = { title: 'Report' }

export default function ReportPage() {
  return <ReportScreen />
}
