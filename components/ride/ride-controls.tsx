'use client'

import { BatteryCharging, Database, Download, FlaskConical, History, MoonStar, SlidersHorizontal, Vibrate, Volume2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { RoadSenseSensors, isNativeApp, speakText } from '@/lib/sensors/native-source'
import { useVoiceLang, voiceAvailable, voiceSettings } from '@/lib/voice'
import { VOICE_LABEL, VOICE_LOCALE, sampleText, type VoiceLang } from '@/lib/voice-text'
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
  const [native, setNative] = useState(false)
  useEffect(() => setNative(isNativeApp()), [])
  const lang = useVoiceLang()
  const [voiceOk, setVoiceOk] = useState(true)
  useEffect(() => {
    let live = true
    void voiceAvailable(lang).then((ok) => live && setVoiceOk(ok))
    return () => {
      live = false
    }
  }, [lang])
  const testVoice = () => {
    const use: VoiceLang = voiceOk ? lang : 'en'
    speakText(sampleText(use), VOICE_LOCALE[use])
  }
  return (
    <Card className="flex flex-col gap-4 p-4">
      <h2 className="text-sm font-semibold text-muted-foreground">Ride settings</h2>
      {native ? (
        <div className="flex flex-col gap-2 rounded-xl bg-safe/10 p-3 text-sm">
          <p>
            <b>Detection keeps running with the screen off</b> and the phone in a pocket. A “RoadSense is detecting” notification stays while you ride.
          </p>
          <p className="text-muted-foreground">If rides stop by themselves, allow RoadSense to run in the background:</p>
          <button type="button" onClick={() => void RoadSenseSensors.openBatterySettings()} className={cn(btn.secondary, 'w-full')}>
            <BatteryCharging className="size-4" aria-hidden="true" />
            Battery: no restrictions
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          In a browser, detection pauses when the screen turns off. Keep RoadSense open (Dim screen saves battery), or use the Android app to ride with the screen off.
        </p>
      )}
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
      <div className="flex flex-col gap-2">
        <Segmented<VoiceLang>
          label="Warning voice"
          value={lang}
          onChange={(l) => voiceSettings.set(l)}
          options={(['en', 'ta', 'hi'] as const).map((l) => ({ value: l, label: VOICE_LABEL[l] }))}
        />
        {!voiceOk && (
          <p className="text-sm text-caution">
            {`This phone has no ${lang === 'ta' ? 'Tamil' : 'Hindi'} voice yet, so warnings are spoken in English. Add it in the phone's Settings → Text-to-speech (Google Speech Services → Install voice data).`}
          </p>
        )}
        <button type="button" onClick={testVoice} className={cn(btn.secondary, 'w-full')}>
          <Volume2 className="size-4" aria-hidden="true" />
          Test voice
        </button>
      </div>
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
        <button type="button" onClick={p.onDim} className={cn(btn.secondary, native && 'hidden')}>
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
