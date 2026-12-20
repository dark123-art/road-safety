'use client'

import { Database, Download, FlaskConical, History, MoonStar, SlidersHorizontal, Vibrate } from 'lucide-react'
import Link from 'next/link'
import { Segmented } from '@/components/rs/segmented'
import { Card, btn } from '@/components/rs/states'
import { ToggleRow } from '@/components/rs/toggle-row'
import type { Sensitivity } from '@/lib/types'
import { cn } from '@/lib/utils'

interface RideControlsProps {
  testMode: boolean
  onTestMode: (v: boolean) => void
  sensitivity: Sensitivity
  onSensitivity: (s: Sensitivity) => void
  recordRaw: boolean
  onRecordRaw: (v: boolean) => void
  rawCount: number
  onDim: () => void
  onDownload: () => void
  onShake?: () => void
  canDownload: boolean
  running: boolean
}

export function RideControls(p: RideControlsProps) {
  return (
    <Card className="flex flex-col gap-4 p-4">
      <h2 className="text-sm font-semibold text-muted-foreground">Ride settings</h2>
      <ToggleRow
        icon={FlaskConical}
        label="Test mode"
        description="Shake the phone at any speed to try detection. Saved as Test; never added to the hazard map."
        checked={p.testMode}
        onChange={p.onTestMode}
      />
      {p.testMode && p.running && p.onShake && (
        <button type="button" onClick={p.onShake} className={cn(btn.secondary, 'w-full')}>
          <Vibrate className="size-4" aria-hidden="true" />
          Simulate a shake
        </button>
      )}
      <Segmented<Sensitivity>
        label="Sensitivity"
        value={p.sensitivity}
        onChange={p.onSensitivity}
        options={[
          { value: 'low', label: 'Low' },
          { value: 'normal', label: 'Normal' },
          { value: 'high', label: 'High' },
        ]}
      />
      <ToggleRow
        icon={Database}
        label="Record raw sensor data"
        description={
          p.recordRaw
            ? `${p.rawCount.toLocaleString()} readings so far. Saved on this phone when you stop, for the Tune screen.`
            : 'Keeps the whole ride so the Tune screen can test new settings on it. Uses more battery.'
        }
        checked={p.recordRaw}
        onChange={p.onRecordRaw}
      />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={p.onDim} className={btn.secondary}>
          <MoonStar className="size-4" aria-hidden="true" />
          Dim screen
        </button>
        <button type="button" onClick={p.onDownload} disabled={!p.canDownload} className={btn.secondary}>
          <Download className="size-4" aria-hidden="true" />
          Ride data (CSV)
        </button>
        <Link href="/detections" className={btn.secondary}>
          <History className="size-4" aria-hidden="true" />
          All detections
        </Link>
        <Link href="/tune" className={btn.secondary}>
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Tune detection
        </Link>
      </div>
    </Card>
  )
}
