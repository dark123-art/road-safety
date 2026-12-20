'use client'

import { Backpack, BatteryLow, Bike, Hand, MonitorPlay, Play, Smartphone, Square, Target, TriangleAlert } from 'lucide-react'
import Image from 'next/image'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { NavStrip, WhereTo } from './where-to'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { SensorMode } from '@/hooks/use-ride'
import { useAuthEnabled } from '@/components/shell/account'
import { accountSheet, useSession } from '@/lib/auth'
import { ANDROID_APK_URL } from '@/lib/config'
import { consent } from '@/lib/consent'
import { deviceSensorsProblem } from '@/lib/sensors/device-source'
import { isNativeApp } from '@/lib/sensors/native-source'
import { useApp } from '@/components/providers/app-provider'
import { useRideContext } from '@/components/providers/ride-provider'
import { Chip, GpsChip } from '@/components/rs/chips'
import { Segmented } from '@/components/rs/segmented'
import { Card, btn } from '@/components/rs/states'
import { HAZARD_META } from '@/lib/hazard-meta'
import type { PhonePosition } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DemoTools } from './demo-tools'
import { DetectionCard, DetectionHistory } from './detection-card'
import { DimOverlay } from './dim-overlay'
import { HazardAheadBanner } from './hazard-ahead'
import { JoltMeter } from './jolt-meter'
import { RideControls } from './ride-controls'
import { SpeedSafetyCard } from './speed-card'
import { StatTile } from './stat-tile'
import { StatusBanner } from './status-banner'

const RideMap = dynamic(() => import('./ride-map').then((m) => m.RideMap), {
  ssr: false,
  loading: () => <div className="h-[46vh] min-h-72 animate-pulse rounded-2xl border bg-muted" />,
})

function formatElapsed(ms: number) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}

const HOW_TO = [
  { title: 'Place the phone', body: 'Handlebar mount works best. Pocket or bag is fine.' },
  { title: 'Tap Start and ride', body: 'Detection starts above 10 km/h with good GPS.' },
  { title: 'Mark Real or False', body: 'One tap after a stop helps the next rider.' },
]

function StartCard({ onStart, phonePosition, onPhonePosition, sensorMode, onSensorMode }: {
  onStart: () => void
  phonePosition: PhonePosition
  onPhonePosition: (p: PhonePosition) => void
  sensorMode: SensorMode
  onSensorMode: (m: SensorMode) => void
}) {
  const [problem, setProblem] = useState<string | null>(null)
  const [androidBrowser, setAndroidBrowser] = useState(false)
  const [asking, setAsking] = useState(false)
  const authOn = useAuthEnabled()
  const session = useSession()
  // Real rides share location, so ask once first. Start inside the same tap (iOS needs it for motion sensors).
  const start = () => {
    if (sensorMode !== 'demo' && !consent.given()) {
      setAsking(true)
      return
    }
    onStart()
  }
  useEffect(() => {
    setProblem(deviceSensorsProblem())
    setAndroidBrowser(/android/i.test(navigator.userAgent) && !isNativeApp())
  }, [])
  return (
    <Card className="overflow-hidden">
      <div className="relative aspect-[16/8] w-full bg-muted">
        <Image src="/images/ride-empty.png" alt="" fill priority sizes="(min-width: 768px) 640px, 100vw" className="object-cover" />
      </div>
      <div className="flex flex-col gap-5 p-5">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-balance text-xl font-semibold tracking-tight">Your phone feels the road for you</h2>
          <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
            Mount the phone and ride. Every pothole, speed breaker and rough patch you hit is reported. When 3 riders feel the same spot, everyone gets warned.
          </p>
        </div>
        <ol className="grid gap-2 sm:grid-cols-3" aria-label="How to ride">
          {HOW_TO.map((step, i) => (
            <li key={step.title} className="flex items-start gap-3 rounded-xl bg-muted/60 p-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold tabular-nums text-primary-foreground">
                {i + 1}
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-semibold">{step.title}</span>
                <span className="text-sm leading-relaxed text-muted-foreground">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <Segmented<PhonePosition>
          label="Phone position"
          value={phonePosition}
          onChange={onPhonePosition}
          size="lg"
          options={[
            { value: 'handlebar', label: 'Handlebar', icon: Bike },
            { value: 'pocket', label: 'Pocket', icon: Hand },
            { value: 'bag', label: 'Bag', icon: Backpack },
          ]}
        />
        <Segmented<SensorMode>
          label="Sensors"
          value={sensorMode}
          onChange={onSensorMode}
          options={[
            { value: 'phone', label: 'This phone', icon: Smartphone },
            { value: 'demo', label: 'Demo ride', icon: MonitorPlay },
          ]}
        />
        {sensorMode === 'phone' && problem && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-caution/35 bg-caution/12 p-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-caution" aria-hidden="true" />
            {problem}
          </p>
        )}
        {sensorMode === 'demo' && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            Demo ride plays made-up road jolts along a Chennai road. Its detections stay on this phone and are marked Demo.
          </p>
        )}
        {androidBrowser && (
          <a href={ANDROID_APK_URL} className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm">
            <Smartphone className="size-5 shrink-0 text-primary-ink" aria-hidden="true" />
            <span>
              <b>Get the Android app</b> to keep detecting with the screen off and the phone in your pocket. Free.
            </span>
          </a>
        )}
        <WhereTo here={null} />
        {asking ? (
          <div className="flex flex-col gap-3 rounded-2xl border bg-muted/50 p-4">
            <p className="text-sm font-semibold">Before your first ride</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              While you ride, RoadSense uses your location and motion sensors. Each jolt it feels is saved with where and when it
              happened and shared on the public map, without your name or email. Nothing is tracked when you are not riding.
              You can delete your data any time.{' '}
              <Link href="/privacy" className="font-medium text-foreground underline">
                Read the privacy note
              </Link>
            </p>
            <button
              type="button"
              onClick={() => {
                consent.give()
                setAsking(false)
                onStart()
              }}
              className={cn(btn.primary, 'h-14 w-full text-base')}
            >
              <Play className="size-5" fill="currentColor" aria-hidden="true" />
              I agree, start ride
            </button>
            <button type="button" onClick={() => setAsking(false)} className={btn.ghost}>
              Not now
            </button>
          </div>
        ) : (
          <button type="button" onClick={start} className={cn(btn.primary, 'h-16 w-full text-lg')}>
            <Play className="size-6" fill="currentColor" aria-hidden="true" />
            Start ride
          </button>
        )}
        {authOn && !session && sensorMode !== 'demo' && (
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            Optional: sign in to keep your rides together on any phone.{' '}
            <button type="button" onClick={() => accountSheet.open()} className="font-medium text-primary-ink underline">
              Sign in
            </button>
          </p>
        )}
        <Link href="/replay" className="self-center text-sm font-medium text-primary-ink underline">
          Watch a real test ride replay
        </Link>
        <Link href="/privacy" className="self-center text-xs text-muted-foreground underline">
          Privacy and your data
        </Link>
      </div>
    </Card>
  )
}

export function RideScreen() {
  const ride = useRideContext()
  const { batteryLow } = useApp()
  const [dimmed, setDimmed] = useState(false)

  useEffect(() => {
    if (!ride.running) setDimmed(false)
  }, [ride.running])

  const [latest, ...earlier] = ride.detections
  const showLatest = latest && Date.now() - latest.at < 60000
  const history = showLatest ? earlier : ride.detections
  const detectingActive = ride.status.kind === 'detecting' || ride.status.kind === 'test'
  const ahead = ride.hazardAhead

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <AnimatePresence>
        {ahead && (
          <div className="sticky top-[calc(4.5rem+var(--sat))] z-30">
            <HazardAheadBanner
              key={ahead.hazard.id + String(ahead.replay)}
              hazard={ahead.hazard}
              distanceM={ahead.distanceM}
              replay={ahead.replay}
              speak={ahead.replay}
              speedKmh={ahead.replay ? null : ride.fix ? ride.speedKmh : null}
            />
          </div>
        )}
      </AnimatePresence>

      {batteryLow && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-caution/35 bg-caution/12 px-4 py-3 text-sm">
          <BatteryLow className="size-5 shrink-0 text-caution" aria-hidden="true" />
          <span>
            <span className="font-semibold">Battery saver on.</span> Location updates less often to save power.
          </span>
        </div>
      )}

      {!ride.running ? (
        <StartCard
          onStart={ride.start}
          phonePosition={ride.phonePosition}
          onPhonePosition={ride.setPhonePosition}
          sensorMode={ride.sensorMode}
          onSensorMode={ride.setSensorMode}
        />
      ) : (
        <>
          <StatusBanner status={ride.status} />

          <NavStrip here={ride.fix ? [ride.fix.lat, ride.fix.lon] : null} />
          {ride.status.kind !== 'test' && <RideMap fix={ride.fix} aheadId={ahead && !ahead.replay ? ahead.hazard.id : null} />}

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <StatTile
              hero
              label="Speed"
              value={ride.fix ? Math.round(ride.speedKmh) : null}
              unit="km/h"
              chip={
                <Chip tone={ride.sensorMode === 'demo' ? 'primary' : 'neutral'}>
                  {`${{ handlebar: 'Handlebar', pocket: 'Pocket', bag: 'Bag' }[ride.phonePosition]}${ride.sensorMode === 'demo' ? ' · Demo' : ''}`}
                </Chip>
              }
              className="col-span-3"
            />
            <StatTile label="Hazards" value={ride.feltCount} pulseKey={ride.feltCount} hint="Felt this ride" />
            <StatTile
              label="GPS"
              value={ride.gpsAccuracyM === null ? null : Math.round(ride.gpsAccuracyM)}
              prefix="±"
              unit="m"
              chip={<GpsChip accuracyM={ride.gpsAccuracyM} />}
            />
            <StatTile
              label="Precision"
              value={ride.precisionPct}
              unit="%"
              hint="Mark Real/False"
              chip={
                ride.labelledCount ? (
                  <Chip icon={Target} tone={(ride.precisionPct ?? 0) >= 70 ? 'safe' : 'caution'}>{`${ride.labelledCount} marked`}</Chip>
                ) : undefined
              }
            />
          </div>

          <JoltMeter level={ride.level} threshold={ride.threshold} flashKey={ride.flashKey} active={detectingActive} />

          <AnimatePresence mode="popLayout">
            {showLatest && <DetectionCard key={latest.id} detection={latest} onLabel={ride.labelDetection} />}
          </AnimatePresence>

          <div className="sticky bottom-[calc(4.75rem+var(--sab))] z-20 flex items-center gap-3 rounded-2xl border bg-card/95 p-2 pl-4 shadow-card backdrop-blur-lg lg:bottom-4">
            <div className="flex min-w-0 flex-col">
              <span className="text-xs font-medium text-muted-foreground">Ride time</span>
              <span className="font-mono text-lg font-semibold tabular-nums" aria-live="off">
                {formatElapsed(ride.elapsedMs)}
              </span>
            </div>
            <button
              type="button"
              onClick={ride.stop}
              className={cn(btn.secondary, 'ml-auto h-12 flex-1 border-danger/40 text-danger hover:bg-danger/8 sm:max-w-60')}
            >
              <Square className="size-4" fill="currentColor" aria-hidden="true" />
              Stop ride
            </button>
          </div>

          <DetectionHistory detections={history} onLabel={ride.labelDetection} />
        </>
      )}

      <RideControls
        testMode={ride.testMode}
        onTestMode={ride.setTestMode}
        sensitivity={ride.sensitivity}
        onSensitivity={ride.setSensitivity}
        recordRaw={ride.recordRaw}
        onRecordRaw={ride.setRecordRaw}
        rawCount={ride.rawCount}
        onDim={() => setDimmed(true)}
        onDownload={ride.downloadCsv}
        onShake={ride.injectShake}
        canDownload={ride.feltCount > 0 || ride.rawCount > 0}
        running={ride.running}
      />

      <SpeedSafetyCard />

      <DemoTools />

      <AnimatePresence>
        {dimmed && (
          <DimOverlay
            onUnlock={() => setDimmed(false)}
            hazardText={ahead ? `${HAZARD_META[ahead.hazard.type].label} in ${Math.round(ahead.distanceM)} m` : null}
          />
        )}
      </AnimatePresence>
      {dimmed && ahead && (
        <motion.div className="fixed inset-x-3 top-3 z-[101]" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <HazardAheadBanner hazard={ahead.hazard} distanceM={ahead.distanceM} replay={ahead.replay} speedKmh={ahead.replay ? null : ride.fix ? ride.speedKmh : null} />
        </motion.div>
      )}
    </div>
  )
}
