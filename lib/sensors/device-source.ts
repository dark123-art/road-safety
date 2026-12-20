'use client'

import type { GpsFix, SensorHandlers, SensorSource } from './types'

const RAD = Math.PI / 180
/** If no motion reading arrives this long after start, the browser is not giving motion data. */
const MOTION_WATCHDOG_MS = 3000

type PermissionFn = () => Promise<'granted' | 'denied'>

export function deviceSensorsAvailable(): boolean {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window && 'geolocation' in navigator && window.isSecureContext
}

/** Why the phone's sensors cannot be used here, or null if they can. */
export function deviceSensorsProblem(): string | null {
  if (typeof window === 'undefined') return null
  if (!window.isSecureContext) return 'Phone sensors need a secure page (https). Open RoadSense from its https address.'
  if (!('DeviceMotionEvent' in window)) return 'This browser has no motion sensor access.'
  if (!('geolocation' in navigator)) return 'This browser has no location access.'
  return null
}

function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dLat = (b.lat - a.lat) * RAD
  const dLon = (b.lon - a.lon) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

function bearing(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const y = Math.sin((b.lon - a.lon) * RAD) * Math.cos(b.lat * RAD)
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lon - a.lon) * RAD)
  return (Math.atan2(y, x) / RAD + 360) % 360
}

/**
 * The phone's real motion sensor and GPS.
 * Must be started from a tap (iPhone asks for motion permission then).
 * Web pages cannot read motion with the screen off, so a screen wake lock is requested.
 */
export function createDeviceSensorSource(): SensorSource {
  let handlers: SensorHandlers | null = null
  let watchId: number | null = null
  let watchdog: ReturnType<typeof setTimeout> | null = null
  let gotMotion = false
  let lastFix: GpsFix | null = null
  let wakeLock: { release: () => Promise<void> } | null = null
  let shakeTimer: ReturnType<typeof setInterval> | null = null
  let shakeQueue: number[] = []

  const now = () => performance.timeOrigin + performance.now()

  const onMotion = (e: DeviceMotionEvent) => {
    let a = e.accelerationIncludingGravity
    let withGravity = true
    if (!a || a.x === null) {
      a = e.acceleration
      withGravity = false
    }
    if (!a || a.x === null || a.y === null || a.z === null || !handlers) return
    if (!gotMotion) {
      gotMotion = true
      handlers.onPermission('motion', 'granted')
    }
    const r = e.rotationRate
    const gyro = r ? Math.hypot(r.alpha ?? 0, r.beta ?? 0, r.gamma ?? 0) * RAD : 0
    const extra = shakeQueue.length ? (shakeQueue.shift() as number) : 0
    handlers.onMotion({ t: now(), mag: Math.hypot(a.x, a.y, a.z) - (withGravity ? 9.81 : 0) + extra, gyro })
  }

  const onPosition = (p: GeolocationPosition) => {
    if (!handlers) return
    const here = { lat: p.coords.latitude, lon: p.coords.longitude }
    let speedMs = p.coords.speed
    if (speedMs === null || Number.isNaN(speedMs)) {
      speedMs = lastFix ? haversine(lastFix, here) / Math.max((p.timestamp - lastFix.t) / 1000, 0.5) : 0
    }
    let heading = p.coords.heading
    if ((heading === null || Number.isNaN(heading)) && lastFix && haversine(lastFix, here) > 3) heading = bearing(lastFix, here)
    const fix: GpsFix = {
      t: p.timestamp,
      lat: here.lat,
      lon: here.lon,
      speedKmh: Math.max(0, speedMs * 3.6),
      accuracyM: p.coords.accuracy || 99,
      heading: heading ?? lastFix?.heading ?? null,
    }
    lastFix = fix
    handlers.onGps(fix)
  }

  const requestWakeLock = async () => {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
      wakeLock = (await nav.wakeLock?.request('screen')) ?? null
    } catch {
      wakeLock = null
    }
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible' && handlers) void requestWakeLock()
  }

  const begin = () => {
    if (!handlers) return
    window.addEventListener('devicemotion', onMotion)
    document.addEventListener('visibilitychange', onVisible)
    void requestWakeLock()
    watchdog = setTimeout(() => {
      if (!gotMotion) handlers?.onPermission('motion', 'unavailable')
    }, MOTION_WATCHDOG_MS)
    watchId = navigator.geolocation.watchPosition(
      onPosition,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) handlers?.onPermission('location', 'denied')
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    )
    handlers.onPermission('location', 'granted')
  }

  return {
    start(h) {
      handlers = h
      gotMotion = false
      lastFix = null
      const request = (DeviceMotionEvent as unknown as { requestPermission?: PermissionFn }).requestPermission
      if (typeof request === 'function') {
        // iPhone: must be called straight from the tap.
        request()
          .then((r) => {
            if (r === 'granted') begin()
            else handlers?.onPermission('motion', 'denied')
          })
          .catch(() => handlers?.onPermission('motion', 'denied'))
      } else {
        begin()
      }
    },
    stop() {
      window.removeEventListener('devicemotion', onMotion)
      document.removeEventListener('visibilitychange', onVisible)
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      if (watchdog) clearTimeout(watchdog)
      if (shakeTimer) clearInterval(shakeTimer)
      void wakeLock?.release().catch(() => {})
      watchId = null
      watchdog = null
      shakeTimer = null
      wakeLock = null
      handlers = null
    },
    setScenario() {},
    setPhonePosition() {},
    /** Test mode helper: add a synthetic pothole to the next readings (a real shake works too). */
    injectShake() {
      const shape = [0, -6, -9, -4, 6, 11, 5, 0, -1, 0]
      if (gotMotion) {
        shakeQueue = shape.slice()
        return
      }
      // No motion readings at all (a laptop): play the shape on its own.
      let i = 0
      if (shakeTimer) clearInterval(shakeTimer)
      shakeTimer = setInterval(() => {
        if (!handlers || i >= shape.length) {
          if (shakeTimer) clearInterval(shakeTimer)
          shakeTimer = null
          return
        }
        handlers.onMotion({ t: now(), mag: shape[i++], gyro: 0.3 })
      }, 20)
    },
  }
}
