'use client'

import useSWR from 'swr'
import { api } from '@/lib/api'

export const HAZARDS_KEY = '/api/reports'

export function useHazards() {
  const { data, error, isLoading, mutate } = useSWR(HAZARDS_KEY, () => api.getReports(), {
    refreshInterval: 15000,
    revalidateOnFocus: true,
  })
  return {
    hazards: data?.data ?? [],
    source: data?.source,
    error: error as Error | undefined,
    isLoading,
    mutate,
  }
}
