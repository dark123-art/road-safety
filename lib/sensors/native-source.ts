'use client'

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { GpsFix, SensorHandlers, SensorSource } from './types'

/** The Android app's own plugin (android/app/src/main/java/app/roadsense/rider/RoadSenseSensorsPlugin.java). */
interface RoadSenseSensorsPlugin {
  start(): Promise<{ running: boolean }>
  stop(): Promise<void>
  status(): Promise<{ running: boolean }>
  speak(opts: { text: string; lang?: string }): Promise<{ spoken: boolean }>
  /** Added in app 1.0.6: older apps reject this call, which counts as "not available". */
  languageAvailable(opts: { lang: string }): Promise<{ available: boolean }>
  openBatterySettings(): Promise<void>
  keepScreenOn(opts: { on: boolean }): Promise<void>
  addListener(event: 'motion', fn: (d: { t: number[]; mag: number[]; gyro: number[] }) => void): Promise<PluginListenerHandle>
  addListener(
    event: 'location',
    fn: (d: { t: number; lat: number; lon: number; accuracyM: number; speedKmh: number; heading?: number }) => void,
  ): Promise<PluginListenerHandle>
  addListener(event: 'stopped', fn: () => void): Promise<PluginListenerHandle>
}

export const RoadSenseSensors = registerPlugin<RoadSenseSensorsPlugin>('RoadSenseSensors')

/** True inside the RoadSense Android app (not in a browser). */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform()

const RAD = Math.PI / 180
const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const dLat = (b.lat - a.lat) * RAD
  const dLon = (b.lon - a.lon) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/**
 * Sensors in the Android app: read by a native foreground service, so detection keeps running with the
 * screen off. Readings arrive in batches; if the app's JavaScript was paused, the batches wait and are
 * then processed in order with their original times, so nothing is lost.
 */
export function createNativeSensorSource(): SensorSource {
  let handlers: SensorHandlers | null = null
  let subs: PluginListenerHandle[] = []
  let lastFix: GpsFix | null = null
  let shake: number[] = []

  const detach = () => {
    subs.forEach((s) => void s.remove())
    subs = []
  }

  return {
    start(h) {
      handlers = h
      lastFix = null
      void (async () => {
        subs.push(
          await RoadSenseSensors.addListener('motion', (d) => {
            if (!handlers) return
            handlers.onPermission('motion', 'granted')
            for (let i = 0; i < d.t.length; i++) {
              const extra = shake.length ? (shake.shift() as number) : 0
              handlers.onMotion({ t: d.t[i], mag: d.mag[i] + extra, gyro: d.gyro[i] })
            }
          }),
          await RoadSenseSensors.addListener('location', (d) => {
            if (!handlers) return
            let speedKmh = d.speedKmh
            if (speedKmh < 0) speedKmh = lastFix ? (metres(lastFix, d) / Math.max((d.t - lastFix.t) / 1000, 0.5)) * 3.6 : 0
            const fix: GpsFix = { t: d.t, lat: d.lat, lon: d.lon, accuracyM: d.accuracyM, speedKmh, heading: d.heading ?? lastFix?.heading ?? null }
            lastFix = fix
            handlers.onGps(fix)
          }),
          await RoadSenseSensors.addListener('stopped', () => handlers?.onStopped?.()),
        )
        try {
          await RoadSenseSensors.start()
          handlers?.onPermission('location', 'granted')
        } catch {
          handlers?.onPermission('location', 'denied')
        }
      })()
    },
    stop() {
      handlers = null
      detach()
      void RoadSenseSensors.stop().catch(() => {})
    },
    setScenario() {},
    setPhonePosition() {},
    injectShake() {
      shake = [0, -6, -9, -4, 6, 11, 5, 0, -1, 0]
    },
  }
}

/** Speak text: Android's own voice in the app, the browser's voice on the website. `lang` is a BCP-47 tag like ta-IN. */
export function speakText(text: string, lang = 'en-IN') {
  if (isNativeApp()) {
    void RoadSenseSensors.speak({ text, lang }).catch(() => {})
    return
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()))
  if (voice) {
    try {
      u.voice = voice
    } catch {
      // Keep u.lang: the browser picks a matching voice itself.
    }
  }
  u.rate = 1.05
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

let screenLock: { release: () => Promise<void> } | null = null

/**
 * Keep the screen awake (handlebar mount or navigation) or let it sleep. The Android app uses the window
 * flag (needs app version with keepScreenOn; older apps ignore it); browsers use the Screen Wake Lock API.
 */
export function keepScreenOn(on: boolean) {
  if (Capacitor.isNativePlatform()) void RoadSenseSensors.keepScreenOn({ on }).catch(() => {})
  const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
  if (on && !screenLock && document.visibilityState === 'visible') {
    void nav.wakeLock
      ?.request('screen')
      .then((l) => (screenLock = l))
      .catch(() => {})
  } else if (!on && screenLock) {
    void screenLock.release().catch(() => {})
    screenLock = null
  }
}
