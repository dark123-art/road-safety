'use client'

import { createContext, useCallback, useContext } from 'react'
import { useHazards } from '@/hooks/use-hazards'
import { useRide, type RideController } from '@/hooks/use-ride'
import type { HazardReport, PassReport } from '@/lib/types'
import { useApp } from './app-provider'

const RideContext = createContext<RideController | null>(null)

/** Lives above the tabs so a ride keeps running while the rider checks the map. */
export function RideProvider({ children }: { children: React.ReactNode }) {
  const { hazards } = useHazards()
  const { scenario, sendReport, sendPass } = useApp()
  const onReport = useCallback((r: HazardReport) => void sendReport(r), [sendReport])
  const onPass = useCallback((p: PassReport) => void sendPass(p), [sendPass])
  const ride = useRide({ hazards, scenario, onReport, onPass })
  return <RideContext.Provider value={ride}>{children}</RideContext.Provider>
}

export function useRideContext() {
  const ctx = useContext(RideContext)
  if (!ctx) throw new Error('useRideContext must be used inside RideProvider')
  return ctx
}
