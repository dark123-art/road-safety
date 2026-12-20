'use client'

import { useMemo } from 'react'
import useSWR from 'swr'
import { api } from '@/lib/api'
import { useDemoHazards } from '@/lib/demo-data'

export const HAZARDS_KEY = '/api/reports'

/** Real hazards from the server, plus this phone's demo hazards while Demo ride is chosen. */
export function useHazards() {
  const { data, error, isLoading, mutate } = useSWR(HAZARDS_KEY, () => api.getReports(), {
    refreshInterval: 15000,
    revalidateOnFocus: true,
  })
  const demo = useDemoHazards()
  const real = data?.data
  const hazards = useMemo(() => (demo.length ? [...(real ?? []), ...demo] : (real ?? [])), [real, demo])
  return {
    hazards,
    source: data?.source,
    error: error as Error | undefined,
    isLoading,
    mutate,
  }
}
