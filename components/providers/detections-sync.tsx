'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { detectionsStore, type DetectionsState } from '@/lib/detections/store'

const SYNC_EVERY_MS = 20000

/** Keeps the phone's detections and the server in step: on open, every 20 s, and when the signal returns. */
export function DetectionsSync() {
  useEffect(() => {
    void detectionsStore.sync()
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void detectionsStore.sync()
    }, SYNC_EVERY_MS)
    const now = () => void detectionsStore.sync()
    window.addEventListener('online', now)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', now)
    }
  }, [])
  return null
}

export function useDetections(): DetectionsState {
  return useSyncExternalStore(detectionsStore.subscribe, detectionsStore.getSnapshot, detectionsStore.getSnapshot)
}
