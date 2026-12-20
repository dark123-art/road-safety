'use client'

import { Bike, Bus, Car, ChevronDown, SlidersHorizontal } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useState } from 'react'
import { Segmented } from '@/components/rs/segmented'
import { SliderField } from '@/components/rs/slider-field'
import { OVERTAKE } from '@/lib/config'
import type { OvertakeAssumptions, VehicleType } from '@/lib/types'
import { cn } from '@/lib/utils'

const VEHICLES: { value: VehicleType; label: string; icon: typeof Bus }[] = [
  { value: 'scooter', label: 'Scooter', icon: Bike },
  { value: 'car', label: 'Car', icon: Car },
  { value: 'bus', label: 'Bus', icon: Bus },
]

type NumKey = Exclude<keyof OvertakeAssumptions, 'vehicle'>

const FIELDS: { key: NumKey; label: string; unit: string; min: number; max: number; step: number; hint?: string }[] = [
  { key: 'riderKmh', label: 'Rider speed', unit: 'km/h', min: OVERTAKE.ranges.riderKmh[0], max: OVERTAKE.ranges.riderKmh[1], step: 1 },
  { key: 'aheadKmh', label: 'Vehicle ahead', unit: 'km/h', min: OVERTAKE.ranges.aheadKmh[0], max: OVERTAKE.ranges.aheadKmh[1], step: 1 },
  { key: 'oncomingKmh', label: 'Oncoming speed', unit: 'km/h', min: OVERTAKE.ranges.oncomingKmh[0], max: OVERTAKE.ranges.oncomingKmh[1], step: 1 },
  { key: 'gapBeforeM', label: 'Gap before', unit: 'm', min: OVERTAKE.ranges.gapBeforeM[0], max: OVERTAKE.ranges.gapBeforeM[1], step: 1 },
  { key: 'gapAfterM', label: 'Gap after', unit: 'm', min: OVERTAKE.ranges.gapAfterM[0], max: OVERTAKE.ranges.gapAfterM[1], step: 1 },
  { key: 'speedSpreadPct', label: 'Speed spread', unit: '%', min: 0, max: 40, step: 1, hint: 'How much rider and vehicle speeds vary.' },
  { key: 'oncomingSpreadPct', label: 'Oncoming spread', unit: '%', min: 0, max: 50, step: 1 },
  { key: 'gapSpreadPct', label: 'Gap spread', unit: '%', min: 0, max: 50, step: 1 },
  { key: 'safetyBufferM', label: 'Extra safety buffer', unit: 'm', min: 0, max: 100, step: 5, hint: 'Added to every pass, for a cautious audit.' },
]

export function AssumptionsPanel({
  value,
  onChange,
  dirty,
}: {
  value: OvertakeAssumptions
  onChange: (a: OvertakeAssumptions) => void
  dirty: boolean
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="rounded-2xl border bg-card shadow-card">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-5 text-left"
      >
        <SlidersHorizontal className="size-5 text-muted-foreground" aria-hidden="true" />
        <span className="flex-1 text-base font-semibold">Assumptions</span>
        {dirty && <span className="rounded-full bg-primary/18 px-2 py-0.5 text-xs font-semibold text-primary-ink">Changed</span>}
        <ChevronDown className={cn('size-5 text-muted-foreground transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="grid gap-5 border-t px-5 py-5 sm:grid-cols-2">
              <Segmented
                className="sm:col-span-2"
                label="Typical vehicle being passed"
                value={value.vehicle}
                options={VEHICLES}
                onChange={(v) => onChange({ ...value, vehicle: v })}
              />
              {FIELDS.map((f) => (
                <SliderField
                  key={f.key}
                  label={f.label}
                  unit={f.unit}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  hint={f.hint}
                  value={value[f.key]}
                  onChange={(v) => onChange({ ...value, [f.key]: v })}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
