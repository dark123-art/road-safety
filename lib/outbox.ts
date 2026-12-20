import type { HazardReport, PassReport } from './types'

export type OutboxItem =
  | { id: string; kind: 'report'; payload: HazardReport; queuedAt: number }
  | { id: string; kind: 'pass'; payload: PassReport; queuedAt: number }

type Listener = () => void

let items: OutboxItem[] = []
const listeners = new Set<Listener>()
const emit = () => listeners.forEach((l) => l())

/** Reports recorded while offline wait here until the phone is back online. */
export const outbox = {
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  getSnapshot: () => items,
  getServerSnapshot: () => items,
  add(item: Omit<OutboxItem, 'id' | 'queuedAt'>) {
    items = [...items, { ...item, id: `ob-${Date.now().toString(36)}-${items.length}`, queuedAt: Date.now() } as OutboxItem]
    emit()
  },
  remove(id: string) {
    items = items.filter((i) => i.id !== id)
    emit()
  },
}
