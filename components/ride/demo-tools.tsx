'use client'

import { ChevronDown, Hammer, Repeat, Users } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '@/components/providers/app-provider'
import { useRideContext } from '@/components/providers/ride-provider'
import { btn } from '@/components/rs/states'
import { useHazards } from '@/hooks/use-hazards'
import { CROWD } from '@/lib/config'
import { useDemoOn } from '@/lib/demo-data'
import { HAZARD_META } from '@/lib/hazard-meta'
import { SAMPLE_ROAD } from '@/lib/sample-road'
import type { Scenario } from '@/lib/types'
import { cn } from '@/lib/utils'

const SCENARIOS: { value: Scenario; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'low_gps', label: 'Low GPS' },
  { value: 'slow', label: 'Slow traffic' },
  { value: 'motion_denied', label: 'Motion blocked' },
  { value: 'location_denied', label: 'Location blocked' },
  { value: 'battery_saver', label: 'Battery saver' },
  { value: 'offline', label: 'Offline' },
]

export function DemoTools() {
  const demoOn = useDemoOn()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const { scenario, setScenario, sendReport, sendPass } = useApp()
  const { hazards } = useHazards()
  const ride = useRideContext()

  const simulateRiders = async () => {
    setBusy(true)
    const base = ride.fix ?? SAMPLE_ROAD[Math.floor(SAMPLE_ROAD.length * 0.42)]
    const at = new Date().toISOString()
    for (let i = 0; i < CROWD.ridersNeeded; i++) {
      await sendReport(
        {
          lat: base.lat + (i - 1) * 0.00003,
          lon: base.lon + (i - 1) * 0.00002,
          type: 'pothole',
          jolt: 8.4 + i * 0.6,
          speedKmh: 38 + i * 4,
          riderId: `demo-rider-${Date.now().toString(36)}-${i}`,
          at,
          night: false,
        },
        { silent: i < CROWD.ridersNeeded - 1 },
      )
    }
    setBusy(false)
  }

  const simulateRepair = async () => {
    const target = hazards.find((h) => h.confirmed && !h.fixed)
    if (!target) {
      toast('No confirmed hazards left to repair')
      return
    }
    setBusy(true)
    for (let i = 0; i < CROWD.cleanPassesToFix; i++) {
      await sendPass(
        { hazardId: target.id, riderId: `demo-pass-${Date.now().toString(36)}-${i}`, jolted: false, at: new Date().toISOString() },
        { silent: i < CROWD.cleanPassesToFix - 1 },
      )
    }
    setBusy(false)
  }

  const replay = () => {
    const h = ride.replayLastAlert()
    if (!h) toast('No confirmed hazard to replay yet')
  }

  // Demo tools change demo data only, so they appear only while Demo ride is chosen.
  if (!demoOn) return null

  return (
    <section className="rounded-2xl border border-dashed">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="demo-tools"
        className="flex h-14 w-full items-center justify-between px-4 text-sm font-semibold"
      >
        Demo tools (this phone only)
        <ChevronDown className={cn('size-5 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="demo-tools"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-4 px-4 pb-4">
              <div className="grid gap-2 sm:grid-cols-3">
                <button type="button" disabled={busy} onClick={simulateRiders} className={btn.secondary}>
                  <Users className="size-4" aria-hidden="true" />
                  {`${CROWD.ridersNeeded}-rider simulator`}
                </button>
                <button type="button" onClick={replay} className={btn.secondary}>
                  <Repeat className="size-4" aria-hidden="true" />
                  Replay last alert
                </button>
                <button type="button" disabled={busy} onClick={simulateRepair} className={btn.secondary}>
                  <Hammer className="size-4" aria-hidden="true" />
                  Simulate a repair
                </button>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {`The simulator sends ${CROWD.ridersNeeded} ${HAZARD_META.pothole.label.toLowerCase()} reports from different riders at your spot, which confirms it. A repair sends ${CROWD.cleanPassesToFix} clean passes.`}
              </p>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium text-muted-foreground">Try a situation</legend>
                <div className="flex flex-wrap gap-2">
                  {SCENARIOS.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      aria-pressed={scenario === s.value}
                      onClick={() => setScenario(s.value)}
                      className={cn(
                        'h-10 rounded-full border px-4 text-sm font-medium transition-colors',
                        scenario === s.value ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent',
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
