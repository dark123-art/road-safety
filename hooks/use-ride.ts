'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CROWD, DETECTION, GATES, WARNING } from '@/lib/config'
import { downloadText, toCsv } from '@/lib/csv'
import { createDetector, joltThreshold } from '@/lib/detection'
import { haversineM } from '@/lib/geo'
import { isNight } from '@/lib/hazard-meta'
import { SAMPLE_ROAD } from '@/lib/sample-road'
import { createMockSensorSource } from '@/lib/sensors/mock-source'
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

export const RIDER_ID = 'me'
const RAW_SAMPLE_LIMIT = 24000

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
  createSource?: () => SensorSource
}

function deriveStatus(
  running: boolean,
  testMode: boolean,
  perm: { motion: SensorPermission; location: SensorPermission },
  fix: GpsFix | null,
): RideStatus {
  if (!running) return { kind: 'idle' }
  if (perm.motion === 'denied') return { kind: 'paused_motion' }
  if (testMode) return { kind: 'test' }
  if (perm.location === 'denied') return { kind: 'paused_location' }
  if (!fix) return { kind: 'waiting_gps' }
  if (fix.accuracyM > GATES.maxGpsAccuracyM) return { kind: 'paused_gps', accuracyM: fix.accuracyM }
  if (fix.speedKmh < GATES.minSpeedKmh) return { kind: 'paused_speed', speedKmh: fix.speedKmh }
  return { kind: 'detecting' }
}

export function useRide({ hazards, scenario, onReport, onPass, createSource }: UseRideOptions) {
  const sourceRef = useRef<SensorSource | null>(null)
  const detectorRef = useRef(createDetector())
  const [running, setRunning] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const [phonePosition, setPhonePositionState] = useState<PhonePosition>('handlebar')
  const [sensitivity, setSensitivity] = useState<Sensitivity>('normal')
  const [testMode, setTestMode] = useState(false)
  const [recordRaw, setRecordRaw] = useState(false)
  const [fix, setFix] = useState<GpsFix | null>(null)
  const [perm, setPerm] = useState<{ motion: SensorPermission; location: SensorPermission }>({
    motion: 'granted',
    location: 'granted',
  })
  const [level, setLevel] = useState(0)
  const [detections, setDetections] = useState<Detection[]>([])
  const [feltCount, setFeltCount] = useState(0)
  const [flashKey, setFlashKey] = useState(0)
  const [ahead, setAhead] = useState<HazardAhead | null>(null)
  const [replay, setReplay] = useState<HazardAhead | null>(null)
  const [rawCount, setRawCount] = useState(0)

  const allDetectionsRef = useRef<Detection[]>([])
  const rawRef = useRef<{ t: number; az: number }[]>([])
  const lastJoltAtRef = useRef(0)
  const prevDistRef = useRef(new Map<string, number>())
  const passedRef = useRef(new Set<string>())
  const lastWarnedRef = useRef<Hazard | null>(null)

  const status = deriveStatus(running, testMode, perm, fix)
  const threshold = joltThreshold(sensitivity, phonePosition)

  const latest = useRef({ status, testMode, threshold, fix, recordRaw, onReport, onPass, hazards })
  latest.current = { status, testMode, threshold, fix, recordRaw, onReport, onPass, hazards }

  const getSource = useCallback(() => {
    if (!sourceRef.current) sourceRef.current = createSource ? createSource() : createMockSensorSource(SAMPLE_ROAD)
    return sourceRef.current
  }, [createSource])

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

  const start = useCallback(() => {
    const source = getSource()
    detectorRef.current.reset()
    prevDistRef.current.clear()
    passedRef.current.clear()
    setFix(null)
    source.setScenario(scenario)
    source.setPhonePosition(phonePosition)
    source.start({
      onPermission: (kind, state) => setPerm((p) => ({ ...p, [kind]: state })),
      onGps: (f) => setFix(f),
      onMotion: (s) => {
        const L = latest.current
        if (L.recordRaw && rawRef.current.length < RAW_SAMPLE_LIMIT) {
          rawRef.current.push(s)
          if (rawRef.current.length % 20 === 0) setRawCount(rawRef.current.length)
        }
        const step = detectorRef.current.push(s.az, s.t, L.threshold)
        setLevel(step.level)
        if (!step.detection) return
        const active = L.status.kind === 'detecting' || L.status.kind === 'test'
        if (!active) return
        const detection: Detection = {
          id: `d-${s.t.toString(36)}`,
          type: step.detection.type,
          jolt: step.detection.jolt,
          speedKmh: Math.round(L.fix?.speedKmh ?? 0),
          lat: L.fix?.lat ?? 0,
          lon: L.fix?.lon ?? 0,
          at: s.t,
          label: null,
          test: L.testMode,
        }
        lastJoltAtRef.current = s.t
        allDetectionsRef.current.push(detection)
        setDetections((prev) => [detection, ...prev].slice(0, DETECTION.historyLimit))
        setFeltCount((c) => c + 1)
        setFlashKey((k) => k + 1)
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(120)
        if (!L.testMode && L.fix) {
          L.onReport({
            lat: L.fix.lat,
            lon: L.fix.lon,
            type: detection.type,
            jolt: detection.jolt,
            speedKmh: detection.speedKmh,
            riderId: RIDER_ID,
            at: new Date(s.t).toISOString(),
            night: isNight(new Date(s.t)),
          })
        }
      },
    })
    setRunning(true)
    setStartedAt(Date.now())
  }, [getSource, scenario, phonePosition])

  const stop = useCallback(() => {
    sourceRef.current?.stop()
    setRunning(false)
    setFix(null)
    setLevel(0)
    setAhead(null)
  }, [])

  const setPhonePosition = useCallback((p: PhonePosition) => {
    setPhonePositionState(p)
    sourceRef.current?.setPhonePosition(p)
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
        continue
      }
      prevDistRef.current.set(h.id, d)
      if (prev !== undefined && prev <= CROWD.passRadiusM && d > prev && !passedRef.current.has(h.id)) {
        passedRef.current.add(h.id)
        if (!L.testMode) {
          L.onPass({
            hazardId: h.id,
            riderId: RIDER_ID,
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
    if (best) lastWarnedRef.current = best.hazard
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
    if (rawRef.current.length) {
      downloadText(
        `roadsense-raw-${stamp}.csv`,
        toCsv(['time_ms', 'vertical_ms2'], rawRef.current.map((s) => [s.t, s.az.toFixed(3)])),
      )
    }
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
