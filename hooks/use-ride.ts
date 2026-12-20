'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CROWD, DETECTION, GATES, WARNING } from '@/lib/config'
import { downloadText, toCsv } from '@/lib/csv'
import { CLIP_AFTER_S, CLIP_BEFORE_S, createDetector, thresholdFor, type Detector, type DetectorEvent } from '@/lib/detector/engine'
import { rawRideToCsv } from '@/lib/detector/raw-csv'
import { detectorSettings } from '@/lib/detector/settings-store'
import { packClip } from '@/lib/detections/clip'
import { localDb, type StoredRide } from '@/lib/detections/local-db'
import { detectionsStore } from '@/lib/detections/store'
import type { DetectionSource, StoredDetection } from '@/lib/detections/types'
import { haversineM } from '@/lib/geo'
import { isNight } from '@/lib/hazard-meta'
import { demoData } from '@/lib/demo-data'
import { useNav } from '@/lib/nav'
import { getRiderId } from '@/lib/rider-id'
import { speedLog } from '@/lib/speed-log'
import { SPEED_TOLERANCE_KMH } from '@/lib/speed-stats'
import { speakWarning } from '@/lib/voice'
import { SAMPLE_ROAD } from '@/lib/sample-road'
import { createDeviceSensorSource, deviceSensorsAvailable } from '@/lib/sensors/device-source'
import { createMockSensorSource } from '@/lib/sensors/mock-source'
import { createNativeSensorSource, isNativeApp, keepScreenOn } from '@/lib/sensors/native-source'
import type { GpsFix, SensorPermission, SensorSource } from '@/lib/sensors/types'
import type {
  Detection,
  DetectionLabel,
  Hazard,
  HazardReport,
  PassReport,
  PhonePosition,
  RideStatus,
  Scenario,
  Sensitivity,
} from '@/lib/types'

/** About 55 minutes at 60 readings a second. */
const RAW_SAMPLE_LIMIT = 200_000
/** A GPS fix older than this is not used for detection. */
const FIX_STALE_MS = 3000
const SENSOR_MODE_KEY = 'rs_sensor_mode'

export type SensorMode = 'phone' | 'demo'

export interface HazardAhead {
  hazard: Hazard
  distanceM: number
  replay: boolean
}

interface UseRideOptions {
  hazards: Hazard[]
  scenario: Scenario
  onReport: (report: HazardReport) => void
  onPass: (pass: PassReport) => void
}

type Perm = { motion: SensorPermission; location: SensorPermission }

function deriveStatus(running: boolean, testMode: boolean, perm: Perm, fix: GpsFix | null, now: number): RideStatus {
  if (!running) return { kind: 'idle' }
  if (perm.motion === 'denied') return { kind: 'paused_motion' }
  if (perm.motion === 'unavailable' && !testMode) return { kind: 'paused_motion', unavailable: true }
  if (testMode) return { kind: 'test' }
  if (perm.location === 'denied') return { kind: 'paused_location' }
  if (!fix || now - fix.t > FIX_STALE_MS + 1000) return { kind: 'waiting_gps' }
  if (fix.accuracyM > GATES.maxGpsAccuracyM) return { kind: 'paused_gps', accuracyM: fix.accuracyM }
  if (fix.speedKmh < detectorSettings.get().minSpeedKmh) return { kind: 'paused_speed', speedKmh: fix.speedKmh }
  return { kind: 'detecting' }
}

/** Where the bike is now: the last GPS fix moved forward along the heading (GPS arrives about once a second). */
function projected(fix: GpsFix, t: number): { lat: number; lon: number } {
  const dt = Math.min(Math.max((t - fix.t) / 1000, 0), 2)
  const v = fix.speedKmh / 3.6
  if (v < 2 || fix.heading === null || fix.heading === undefined || !dt) return { lat: fix.lat, lon: fix.lon }
  const d = (v * dt) / 6371000
  const h = (fix.heading * Math.PI) / 180
  return {
    lat: fix.lat + (d * Math.cos(h) * 180) / Math.PI,
    lon: fix.lon + (d * Math.sin(h) * 180) / Math.PI / Math.cos((fix.lat * Math.PI) / 180),
  }
}

interface Sample {
  t: number
  mag: number
  gyro: number
}

interface Raw {
  t0: number
  t: number[]
  mag: number[]
  gyro: number[]
  kmh: number[]
  lat: (number | null)[]
  lon: (number | null)[]
}

const emptyRaw = (): Raw => ({ t0: 0, t: [], mag: [], gyro: [], kmh: [], lat: [], lon: [] })

export function useRide({ hazards, scenario, onReport, onPass }: UseRideOptions) {
  const sourceRef = useRef<SensorSource | null>(null)
  const sourceModeRef = useRef<SensorMode | null>(null)
  const detectorRef = useRef<Detector | null>(null)
  const [running, setRunning] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const [phonePosition, setPhonePositionState] = useState<PhonePosition>('handlebar')
  const [sensitivity, setSensitivityState] = useState<Sensitivity>('normal')
  const [sensorMode, setSensorModeState] = useState<SensorMode>('demo')
  const [testMode, setTestMode] = useState(false)
  const [recordRaw, setRecordRaw] = useState(false)
  const [fix, setFix] = useState<GpsFix | null>(null)
  const [perm, setPerm] = useState<Perm>({ motion: 'granted', location: 'granted' })
  const [level, setLevel] = useState(0)
  const [threshold, setThreshold] = useState(() => thresholdFor('handlebar', detectorSettings.get(), 'normal'))
  const [detections, setDetections] = useState<Detection[]>([])
  const [feltCount, setFeltCount] = useState(0)
  const [flashKey, setFlashKey] = useState(0)
  const [ahead, setAhead] = useState<HazardAhead | null>(null)
  const [replay, setReplay] = useState<HazardAhead | null>(null)
  const [rawCount, setRawCount] = useState(0)

  const rideIdRef = useRef('')
  const allDetectionsRef = useRef<Detection[]>([])
  const ringRef = useRef<Sample[]>([])
  const pendingClipsRef = useRef<{ id: string; t: number }[]>([])
  const rawRef = useRef<Raw>(emptyRaw())
  const lastJoltAtRef = useRef(0)
  const prevDistRef = useRef(new Map<string, number>())
  const passedRef = useRef(new Set<string>())
  const lastWarnedRef = useRef<Hazard | null>(null)
  /** Hazards warned about on this approach: what was said, and the slowest speed near the hazard. */
  const warnedRef = useRef(
    new Map<string, { level: 1 | 2; warnedAtKmh: number; minNearKmh: number; urgent: boolean; type: Hazard['type']; safe: number }>(),
  )
  const levelTickRef = useRef(0)
  // The newest GPS fix and ride status, kept outside React state so a burst of readings (the Android app
  // catching up after the screen was off) is matched to the right position and time, not a stale one.
  const fixRef = useRef<GpsFix | null>(null)
  const permRef = useRef<Perm>({ motion: 'granted', location: 'granted' })
  const statusRef = useRef<RideStatus>({ kind: 'idle' })

  // Default to the phone's own sensors where the browser allows them; remember the rider's choice.
  useEffect(() => {
    let saved: string | null = null
    try {
      saved = localStorage.getItem(SENSOR_MODE_KEY)
    } catch {}
    setSensorModeState(saved === 'demo' || saved === 'phone' ? saved : isNativeApp() || deviceSensorsAvailable() ? 'phone' : 'demo')
  }, [])

  // Demo hazards show (on this phone only) while Demo ride is chosen.
  useEffect(() => demoData.setOn(sensorMode === 'demo'), [sensorMode])

  // Keep the screen on while riding with the phone on the handlebar, or while navigating; let it sleep in a pocket.
  const { route: navRoute } = useNav()
  const screenOn = running && (phonePosition === 'handlebar' || Boolean(navRoute))
  useEffect(() => {
    keepScreenOn(screenOn)
    if (!screenOn) return
    const again = () => document.visibilityState === 'visible' && keepScreenOn(true)
    document.addEventListener('visibilitychange', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
      keepScreenOn(false)
    }
  }, [screenOn])

  const status = deriveStatus(running, testMode, perm, fix, now || Date.now())

  const latest = useRef({ status, testMode, fix, recordRaw, onReport, onPass, hazards, phonePosition, sensitivity, sensorMode })
  latest.current = { status, testMode, fix, recordRaw, onReport, onPass, hazards, phonePosition, sensitivity, sensorMode }

  useEffect(() => {
    sourceRef.current?.setScenario(scenario)
  }, [scenario])

  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [running])

  useEffect(() => () => sourceRef.current?.stop(), [])

  const finishClips = useCallback((nowS: number, force = false) => {
    const pending = pendingClipsRef.current
    if (!pending.length) return
    const ring = ringRef.current
    pendingClipsRef.current = pending.filter((p) => {
      if (!force && nowS < p.t + CLIP_AFTER_S) return true
      const t: number[] = []
      const mag: number[] = []
      const gyro: number[] = []
      for (const s of ring) {
        const rel = s.t - p.t
        if (rel < -CLIP_BEFORE_S || rel > CLIP_AFTER_S) continue
        t.push(rel)
        mag.push(s.mag)
        gyro.push(s.gyro)
      }
      if (t.length) void detectionsStore.attachClip(p.id, packClip({ t, mag, gyro }))
      return false
    })
  }, [])

  const onEvent = useCallback((e: DetectorEvent) => {
    const L = latest.current
    const st = statusRef.current
    const active = st.kind === 'detecting' || st.kind === 'test'
    if (!active) return
    const atMs = Math.round(e.t * 1000)
    const source: DetectionSource = L.sensorMode === 'demo' ? 'demo' : L.testMode ? 'test' : 'phone'
    const id = `${getRiderId()}-${atMs.toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    const pos = e.pos
    const detection: Detection = {
      id,
      type: e.type,
      jolt: e.jolt,
      speedKmh: Math.round(fixRef.current?.speedKmh ?? 0),
      lat: pos?.lat ?? 0,
      lon: pos?.lon ?? 0,
      at: atMs,
      label: null,
      test: L.testMode,
    }
    const stored: StoredDetection = {
      id,
      rideId: rideIdRef.current,
      riderId: getRiderId(),
      at: atMs,
      type: e.type,
      jolt: e.jolt,
      score: e.score,
      thr: thresholdFor(L.phonePosition, detectorSettings.get(), L.sensitivity),
      width: e.width,
      dir: e.dir,
      speedKmh: Math.round(L.testMode ? (fixRef.current?.speedKmh ?? 0) : e.spdKmh),
      lat: pos?.lat ?? null,
      lon: pos?.lon ?? null,
      gpsAccM: fixRef.current ? Math.round(fixRef.current.accuracyM) : null,
      mount: L.phonePosition,
      sensitivity: L.sensitivity,
      source,
      label: null,
      labelAt: null,
      clip: null,
      updatedAt: Date.now(),
    }
    void detectionsStore.add(stored)
    pendingClipsRef.current.push({ id, t: e.t })
    lastJoltAtRef.current = atMs
    allDetectionsRef.current.push(detection)
    setDetections((prev) => [detection, ...prev].slice(0, DETECTION.historyLimit))
    setFeltCount((c) => c + 1)
    setFlashKey((k) => k + 1)
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(120)
    if (source !== 'test' && pos) {
      L.onReport({
        lat: pos.lat,
        lon: pos.lon,
        type: e.type,
        jolt: e.jolt,
        speedKmh: stored.speedKmh,
        riderId: source === 'demo' ? 'demo-me' : getRiderId(),
        at: new Date(atMs).toISOString(),
        night: isNight(new Date(atMs)),
      })
    }
  }, [])

  /** (Re)build the detector with the current settings, mount and sensitivity. */
  const buildDetector = useCallback(
    (mount: PhonePosition, sens: Sensitivity) => {
      const settings = detectorSettings.get()
      detectorRef.current = createDetector(mount, settings, sens, onEvent)
      setThreshold(thresholdFor(mount, settings, sens))
    },
    [onEvent],
  )

  // Settings changed on the Tune screen while riding: use them straight away.
  useEffect(
    () =>
      detectorSettings.subscribe(() => {
        const L = latest.current
        if (detectorRef.current) buildDetector(L.phonePosition, L.sensitivity)
        else setThreshold(thresholdFor(L.phonePosition, detectorSettings.get(), L.sensitivity))
      }),
    [buildDetector],
  )

  const start = useCallback(() => {
    const mode = latest.current.sensorMode
    if (!sourceRef.current || sourceModeRef.current !== mode) {
      sourceRef.current?.stop()
      sourceRef.current =
        mode === 'demo' ? createMockSensorSource(SAMPLE_ROAD) : isNativeApp() ? createNativeSensorSource() : createDeviceSensorSource()
      sourceModeRef.current = mode
    }
    const source = sourceRef.current
    rideIdRef.current = `ride-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    buildDetector(phonePosition, sensitivity)
    ringRef.current = []
    pendingClipsRef.current = []
    rawRef.current = emptyRaw()
    setRawCount(0)
    prevDistRef.current.clear()
    passedRef.current.clear()
    warnedRef.current.clear()
    setFix(null)
    fixRef.current = null
    setPerm({ motion: 'granted', location: 'granted' })
    permRef.current = { motion: 'granted', location: 'granted' }
    source.setScenario(scenario)
    source.setPhonePosition(phonePosition)
    source.start({
      onPermission: (kind, state) => {
        permRef.current = { ...permRef.current, [kind]: state }
        setPerm(permRef.current)
      },
      onGps: (f) => {
        fixRef.current = f
        setFix(f)
      },
      onStopped: () => stopRef.current(),
      onMotion: (s) => {
        const L = latest.current
        const tS = s.t / 1000
        const st = deriveStatus(true, L.testMode, permRef.current, fixRef.current, s.t)
        statusRef.current = st
        // Keep a few seconds of signal so each detection can be saved with its clip.
        const ring = ringRef.current
        ring.push({ t: tS, mag: s.mag, gyro: s.gyro })
        while (ring.length && tS - ring[0].t > CLIP_BEFORE_S + CLIP_AFTER_S + 1) ring.shift()

        const f = fixRef.current
        const fresh = f && s.t - f.t <= FIX_STALE_MS && f.accuracyM <= GATES.maxGpsAccuracyM
        const pos = fresh ? projected(f, s.t) : null
        // Test mode works at any speed; otherwise only with good, fresh GPS (as the status banner says).
        const spd = L.testMode ? 99 : st.kind === 'detecting' && fresh ? f.speedKmh : 0

        if (L.recordRaw && !L.testMode) {
          const raw = rawRef.current
          if (raw.t.length < RAW_SAMPLE_LIMIT) {
            if (!raw.t.length) raw.t0 = tS
            raw.t.push(+(tS - raw.t0).toFixed(3))
            raw.mag.push(+s.mag.toFixed(3))
            raw.gyro.push(+s.gyro.toFixed(3))
            raw.kmh.push(fresh ? +f.speedKmh.toFixed(1) : 0)
            raw.lat.push(pos ? +pos.lat.toFixed(6) : null)
            raw.lon.push(pos ? +pos.lon.toFixed(6) : null)
            if (raw.t.length % 60 === 0) setRawCount(raw.t.length)
          }
        }

        detectorRef.current?.push(tS, s.mag, s.gyro, spd, pos ?? (L.testMode && f ? { lat: f.lat, lon: f.lon } : null))
        finishClips(tS)
        // The meter does not need every reading: 10 updates a second is plenty.
        if (s.t - levelTickRef.current > 100) {
          levelTickRef.current = s.t
          setLevel(detectorRef.current?.score ?? 0)
        }
      },
    })
    setRunning(true)
    setStartedAt(Date.now())
  }, [scenario, phonePosition, sensitivity, buildDetector, finishClips])

  const stop = useCallback(() => {
    sourceRef.current?.stop()
    finishClips(Infinity, true)
    const raw = rawRef.current
    if (raw.t.length) {
      const L = latest.current
      const ride: StoredRide = {
        id: rideIdRef.current,
        startedAt: Math.round(raw.t0 * 1000),
        endedAt: Date.now(),
        mount: L.phonePosition,
        sensitivity: L.sensitivity,
        source: L.sensorMode,
        t: raw.t,
        mag: raw.mag,
        gyro: raw.gyro,
        kmh: raw.kmh,
        lat: raw.lat,
        lon: raw.lon,
        detections: allDetectionsRef.current.filter((d) => d.at >= raw.t0 * 1000).length,
      }
      void localDb.putRide(ride)
    }
    detectorRef.current = null
    setRunning(false)
    setFix(null)
    setLevel(0)
    setAhead(null)
  }, [finishClips])

  const stopRef = useRef(stop)
  stopRef.current = stop

  const setPhonePosition = useCallback(
    (p: PhonePosition) => {
      setPhonePositionState(p)
      sourceRef.current?.setPhonePosition(p)
      if (detectorRef.current) buildDetector(p, latest.current.sensitivity)
      else setThreshold(thresholdFor(p, detectorSettings.get(), latest.current.sensitivity))
    },
    [buildDetector],
  )

  const setSensitivity = useCallback(
    (s: Sensitivity) => {
      setSensitivityState(s)
      if (detectorRef.current) buildDetector(latest.current.phonePosition, s)
      else setThreshold(thresholdFor(latest.current.phonePosition, detectorSettings.get(), s))
    },
    [buildDetector],
  )

  const setSensorMode = useCallback((m: SensorMode) => {
    setSensorModeState(m)
    try {
      localStorage.setItem(SENSOR_MODE_KEY, m)
    } catch {}
  }, [])

  // Hazard-ahead warnings and clean-pass tracking, once per GPS fix.
  useEffect(() => {
    if (!fix || !running) return
    const L = latest.current
    let best: HazardAhead | null = null
    for (const h of L.hazards) {
      if (h.fixed) continue
      const d = haversineM(fix.lat, fix.lon, h.lat, h.lon)
      const prev = prevDistRef.current.get(h.id)
      if (d > WARNING.lookAheadM + 100) {
        prevDistRef.current.delete(h.id)
        passedRef.current.delete(h.id)
        warnedRef.current.delete(h.id)
        continue
      }
      prevDistRef.current.set(h.id, d)
      const warned = warnedRef.current.get(h.id)
      if (warned && d <= 30) warned.minNearKmh = Math.min(warned.minNearKmh, fix.speedKmh)
      if (prev !== undefined && prev <= CROWD.passRadiusM && d > prev && !passedRef.current.has(h.id)) {
        passedRef.current.add(h.id)
        // Did the rider slow down for it? Kept on this phone for the Speed safety card and the report.
        if (warned && !L.testMode) {
          speedLog.add({
            at: fix.t,
            hazardType: warned.type,
            safeKmh: warned.safe,
            warnedAtKmh: Math.round(warned.warnedAtKmh),
            atHazardKmh: Math.round(Number.isFinite(warned.minNearKmh) ? warned.minNearKmh : fix.speedKmh),
            urgent: warned.urgent,
            source: L.sensorMode === 'demo' ? 'demo' : 'phone',
          })
          warnedRef.current.delete(h.id)
        }
        if (!L.testMode && L.sensorMode === 'phone') {
          L.onPass({
            hazardId: h.id,
            riderId: getRiderId(),
            jolted: fix.t - lastJoltAtRef.current < CROWD.passJoltWindowMs,
            at: new Date(fix.t).toISOString(),
          })
        }
      }
      const approaching = prev === undefined || d <= prev
      if (h.confirmed && approaching && d <= WARNING.lookAheadM && (!best || d < best.distanceM)) {
        best = { hazard: h, distanceM: d, replay: false }
      }
    }
    if (best) {
      lastWarnedRef.current = best.hazard
      // Speak: once on approach (firmly if too fast), and again within 100 m if still too fast.
      const h = best.hazard
      const v = fix.speedKmh
      const fast = v > h.safeSpeedKmh + SPEED_TOLERANCE_KMH
      const w = warnedRef.current.get(h.id)
      const say = (urgent: boolean) => {
        void speakWarning({ kind: h.type, distanceM: best!.distanceM, safeKmh: h.safeSpeedKmh, speedKmh: v, urgent })
        if (urgent && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.([250, 120, 250])
        if (urgent && L.sensorMode === 'demo' && Math.random() < 0.85) sourceRef.current?.slowTo?.(h.safeSpeedKmh, 25)
      }
      if (!w) {
        warnedRef.current.set(h.id, { level: 1, warnedAtKmh: v, minNearKmh: Infinity, urgent: fast, type: h.type, safe: h.safeSpeedKmh })
        say(fast)
      } else if (w.level === 1 && fast && best.distanceM <= 100) {
        w.level = 2
        w.urgent = true
        say(true)
      }
    }
    setAhead(best)
  }, [fix, running])

  useEffect(() => {
    if (!replay) return
    const id = setTimeout(() => {
      setReplay((r) => (r && r.distanceM > WARNING.replayStepM ? { ...r, distanceM: r.distanceM - WARNING.replayStepM } : null))
    }, WARNING.replayTickMs)
    return () => clearTimeout(id)
  }, [replay])

  const replayLastAlert = useCallback(() => {
    const hazard = lastWarnedRef.current ?? latest.current.hazards.find((h) => h.confirmed && !h.fixed) ?? null
    if (hazard) setReplay({ hazard, distanceM: WARNING.lookAheadM, replay: true })
    return hazard
  }, [])

  const labelDetection = useCallback((id: string, label: DetectionLabel) => {
    setDetections((prev) => prev.map((d) => (d.id === id ? { ...d, label } : d)))
    const target = allDetectionsRef.current.find((d) => d.id === id)
    if (target) target.label = label
    void detectionsStore.label(id, label)
  }, [])

  const injectShake = useCallback(() => sourceRef.current?.injectShake(), [])

  const downloadCsv = useCallback(() => {
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
    downloadText(
      `roadsense-ride-${stamp}.csv`,
      toCsv(
        ['time', 'type', 'jolt_ms2', 'speed_kmh', 'lat', 'lon', 'label', 'test'],
        allDetectionsRef.current.map((d) => [
          new Date(d.at).toISOString(),
          d.type,
          d.jolt,
          d.speedKmh,
          d.lat.toFixed(6),
          d.lon.toFixed(6),
          d.label ?? '',
          d.test,
        ]),
      ),
    )
    const raw = rawRef.current
    if (raw.t.length) downloadText(`roadsense_${latest.current.phonePosition}_${stamp}.csv`, rawRideToCsv(raw))
  }, [])

  const labelled = allDetectionsRef.current.filter((d) => d.label !== null)
  const precisionPct = labelled.length
    ? Math.round((labelled.filter((d) => d.label === 'real').length / labelled.length) * 100)
    : null

  return {
    running,
    elapsedMs: running && startedAt ? Math.max(0, now - startedAt) : 0,
    start,
    stop,
    status,
    fix,
    speedKmh: fix?.speedKmh ?? 0,
    gpsAccuracyM: fix?.accuracyM ?? null,
    level,
    threshold,
    phonePosition,
    setPhonePosition,
    sensitivity,
    setSensitivity,
    sensorMode,
    setSensorMode,
    testMode,
    setTestMode,
    recordRaw,
    setRecordRaw,
    rawCount,
    detections,
    feltCount,
    precisionPct,
    labelledCount: labelled.length,
    labelDetection,
    flashKey,
    hazardAhead: replay ?? ahead,
    replayLastAlert,
    injectShake,
    downloadCsv,
  }
}

export type RideController = ReturnType<typeof useRide>
