'use client'

import { Bike, Bus, Car, RotateCcw } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Chip, riskTone, riskWord } from '@/components/rs/chips'
import { Segmented } from '@/components/rs/segmented'
import { SliderField } from '@/components/rs/slider-field'
import { SqueezeGauge } from '@/components/rs/squeeze-gauge'
import { Card, btn } from '@/components/rs/states'
import { OVERTAKE } from '@/lib/config'
import { DEFAULT_ASSUMPTIONS, evaluateOvertake } from '@/lib/overtake-model'
import type { OvertakeInputs, VehicleType } from '@/lib/types'
import { OvertakeScene } from './overtake-scene'

const DEFAULT_INPUTS: OvertakeInputs = {
  riderKmh: OVERTAKE.defaults.riderKmh,
  aheadKmh: OVERTAKE.defaults.aheadKmh,
  oncomingKmh: OVERTAKE.defaults.oncomingKmh,
  sightM: OVERTAKE.single.sightM,
  gapBeforeM: OVERTAKE.defaults.gapBeforeM,
  gapAfterM: OVERTAKE.defaults.gapAfterM,
  vehicle: OVERTAKE.defaults.vehicle,
}

const VEHICLES: { value: VehicleType; label: string; icon: typeof Bus }[] = [
  { value: 'scooter', label: 'Scooter', icon: Bike },
  { value: 'car', label: 'Car', icon: Car },
  { value: 'bus', label: 'Bus/truck', icon: Bus },
]

const SLIDERS: { key: keyof typeof OVERTAKE.ranges; label: string; unit: string; step: number }[] = [
  { key: 'riderKmh', label: 'Your speed', unit: 'km/h', step: 1 },
  { key: 'aheadKmh', label: 'Vehicle ahead', unit: 'km/h', step: 1 },
  { key: 'oncomingKmh', label: 'Oncoming speed', unit: 'km/h', step: 1 },
  { key: 'sightM', label: 'Clear road you can see', unit: 'm', step: 10 },
  { key: 'gapBeforeM', label: 'Gap before passing', unit: 'm', step: 1 },
  { key: 'gapAfterM', label: 'Gap after passing', unit: 'm', step: 1 },
]

export function SingleOvertake() {
  const [inputs, setInputs] = useState<OvertakeInputs>(DEFAULT_INPUTS)
  const deferred = useDeferredValue(inputs)
  const verdict = useMemo(() => evaluateOvertake(deferred, DEFAULT_ASSUMPTIONS), [deferred])
  const set = <K extends keyof OvertakeInputs>(key: K, value: OvertakeInputs[K]) => setInputs((p) => ({ ...p, [key]: value }))

  const tone = riskTone(verdict.squeezePct)
  const short = verdict.marginM < 0

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-6">
      <Card className="flex flex-col gap-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">The situation</h2>
          <button type="button" className={btn.ghost} onClick={() => setInputs(DEFAULT_INPUTS)}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Reset
          </button>
        </div>
        <Segmented label="What you are passing" value={inputs.vehicle} options={VEHICLES} onChange={(v) => set('vehicle', v)} />
        {SLIDERS.map((s) => (
          <SliderField
            key={s.key}
            label={s.label}
            unit={s.unit}
            step={s.step}
            min={OVERTAKE.ranges[s.key][0]}
            max={OVERTAKE.ranges[s.key][1]}
            value={inputs[s.key]}
            onChange={(v) => set(s.key, v)}
          />
        ))}
      </Card>

      <div className="flex flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
        <Card className="flex flex-col items-center gap-5 p-5 sm:flex-row sm:items-center">
          <SqueezeGauge pct={verdict.squeezePct} size={200} />
          <div className="flex w-full flex-col gap-3">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={tone}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <Chip tone={tone} className="h-8 px-3 text-sm">
                  {riskWord(verdict.squeezePct)}
                </Chip>
              </motion.div>
            </AnimatePresence>
            {verdict.feasible ? (
              <p className="text-pretty text-base leading-relaxed">
                This pass needs about <strong className="font-semibold">{Math.round(verdict.needsM)} m</strong> of clear road. You
                can see <strong className="font-semibold">{inputs.sightM} m</strong>, so you are{' '}
                <strong className={short ? 'font-semibold text-danger' : 'font-semibold text-safe'}>
                  {Math.abs(Math.round(verdict.marginM))} m {short ? 'short' : 'clear'}
                </strong>
                .
              </p>
            ) : (
              <p className="text-pretty text-base leading-relaxed">
                You are not going faster than the vehicle ahead, so this pass never finishes. Hold back.
              </p>
            )}
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <Fact label="Pass time" value={verdict.feasible ? `${verdict.passTimeS.toFixed(1)} s` : '–'} />
              <Fact label="You travel" value={verdict.feasible ? `${Math.round(verdict.riderTravelM)} m` : '–'} />
              <Fact label="Oncoming" value={verdict.feasible ? `${Math.round(verdict.oncomingTravelM)} m` : '–'} />
            </dl>
          </div>
        </Card>

        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between gap-3 px-5 pt-4">
            <h2 className="text-base font-semibold">The pass, replayed</h2>
            <span className="text-xs text-muted-foreground">Tap to replay</span>
          </div>
          <div className="px-3 pb-3">
            <OvertakeScene inputs={deferred} verdict={verdict} />
          </div>
        </Card>

        <p className="text-pretty text-xs leading-relaxed text-muted-foreground">
          {`A model, not a promise. It runs ${OVERTAKE.samples} variations of speed and gaps around your numbers and counts how often the oncoming vehicle arrives before you are back in your lane. Real roads have blind bends, potholes and people. If in doubt, don't pass.`}
        </p>
      </div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-muted px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
