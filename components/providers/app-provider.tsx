'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { HAZARDS_KEY, useHazards } from '@/hooks/use-hazards'
import { api, ApiError, setForcedOffline } from '@/lib/api'
import { runAudit } from '@/lib/audit'
import { BATTERY } from '@/lib/config'
import { accountSheet } from '@/lib/auth'
import { demoData } from '@/lib/demo-data'
import { HAZARD_META } from '@/lib/hazard-meta'
import { DEFAULT_ASSUMPTIONS } from '@/lib/overtake-model'
import { outbox, type OutboxItem } from '@/lib/outbox'
import { SAMPLE_ROAD, SAMPLE_ROAD_NAME } from '@/lib/sample-road'
import type { AuditResult, HazardReport, PassReport, Scenario } from '@/lib/types'
import { mutate as globalMutate } from 'swr'

interface AppContextValue {
  scenario: Scenario
  setScenario: (s: Scenario) => void
  online: boolean
  batteryLow: boolean
  audit: AuditResult
  setAudit: (a: AuditResult) => void
  outboxItems: OutboxItem[]
  sendReport: (r: HazardReport, opts?: { silent?: boolean }) => Promise<void>
  sendPass: (p: PassReport, opts?: { silent?: boolean }) => Promise<void>
  flushOutbox: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [scenario, setScenario] = useState<Scenario>('normal')
  const browserOnline = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
  const online = browserOnline && scenario !== 'offline'
  const outboxItems = useSyncExternalStore(outbox.subscribe, outbox.getSnapshot, outbox.getServerSnapshot)
  const [audit, setAudit] = useState<AuditResult>(() => runAudit(SAMPLE_ROAD, DEFAULT_ASSUMPTIONS, SAMPLE_ROAD_NAME))
  const [realBatteryLow, setRealBatteryLow] = useState(false)
  const { mutate } = useHazards()
  const flushing = useRef(false)
  const notCountedShown = useRef(false)

  useEffect(() => {
    setForcedOffline(!online)
  }, [online])

  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (e: string, cb: () => void) => void }>
    }
    nav.getBattery?.().then((b) => {
      const update = () => setRealBatteryLow(b.level < BATTERY.lowLevel && !b.charging)
      update()
      b.addEventListener('levelchange', update)
      b.addEventListener('chargingchange', update)
    })
  }, [])

  const deliver = useCallback(
    async (item: Omit<OutboxItem, 'id' | 'queuedAt'>) => {
      if (item.kind === 'report') await api.postReport(item.payload as HazardReport)
      else await api.postPass(item.payload as PassReport)
      await mutate()
    },
    [mutate],
  )

  const sendReport = useCallback(
    async (r: HazardReport, opts?: { silent?: boolean }) => {
      // Demo ride and demo tools: kept on this phone only, never sent to the public map.
      if (r.riderId.startsWith('demo')) {
        const h = demoData.report(r)
        if (!opts?.silent)
          toast.success(`${HAZARD_META[h.type].label} reported (demo)`, {
            description: h.confirmed ? `Confirmed by ${h.riders} demo riders.` : `${h.riders} of ${h.ridersNeeded} demo riders so far.`,
          })
        return
      }
      if (!online) {
        outbox.add({ kind: 'report', payload: r })
        if (!opts?.silent) toast('Saved on this phone', { description: 'It will send when you are back online.' })
        return
      }
      try {
        const res = await api.postReport(r)
        await mutate()
        const h = res.data
        if (!h) {
          // Stored, but only signed-in riders' reports confirm hazards. Say so once per session.
          if (!notCountedShown.current) {
            notCountedShown.current = true
            toast('Felt and saved, but not counted', {
              description: 'Sign in so your reports help confirm hazards for everyone.',
              action: { label: 'Sign in', onClick: () => accountSheet.open() },
            })
          }
          return
        }
        if (!opts?.silent) {
          toast.success(`${HAZARD_META[h.type].label} reported`, {
            description: h.confirmed
              ? `Confirmed by ${h.riders} riders near ${h.place}.`
              : `${h.riders} of ${h.ridersNeeded} riders so far near ${h.place}.`,
          })
        }
      } catch (err) {
        outbox.add({ kind: 'report', payload: r })
        toast.error('Could not send the report', {
          description: err instanceof ApiError ? err.message : 'Saved on this phone to try again.',
        })
      }
    },
    [online, mutate],
  )

  const sendPass = useCallback(
    async (p: PassReport, opts?: { silent?: boolean }) => {
      if (demoData.has(p.hazardId)) {
        const h = demoData.pass(p)
        if (!opts?.silent && h?.fixed) toast.success('Marked as likely fixed (demo)')
        return
      }
      if (p.riderId.startsWith('demo')) return
      if (!online) {
        outbox.add({ kind: 'pass', payload: p })
        return
      }
      try {
        const res = await api.postPass(p)
        await mutate()
        if (!opts?.silent && res.data?.fixed) {
          toast.success('Marked as likely fixed', { description: `${HAZARD_META[res.data.type].label} at ${res.data.place}.` })
        }
      } catch (err) {
        if (!opts?.silent) toast.error('Could not save the pass', { description: err instanceof Error ? err.message : undefined })
      }
    },
    [online, mutate],
  )

  const flushOutbox = useCallback(async () => {
    if (flushing.current || !online) return
    const pending = outbox.getSnapshot()
    if (!pending.length) return
    flushing.current = true
    let sent = 0
    for (const item of pending) {
      try {
        await deliver(item)
        outbox.remove(item.id)
        sent++
      } catch {
        break
      }
    }
    flushing.current = false
    await globalMutate(HAZARDS_KEY)
    if (sent) toast.success(`${sent} saved ${sent === 1 ? 'report' : 'reports'} sent`)
  }, [online, deliver])

  useEffect(() => {
    if (online && outboxItems.length) void flushOutbox()
    // Only flush when connectivity returns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online])

  const value = useMemo<AppContextValue>(
    () => ({
      scenario,
      setScenario,
      online,
      batteryLow: realBatteryLow || scenario === 'battery_saver',
      audit,
      setAudit,
      outboxItems,
      sendReport,
      sendPass,
      flushOutbox,
    }),
    [scenario, online, realBatteryLow, audit, outboxItems, sendReport, sendPass, flushOutbox],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
