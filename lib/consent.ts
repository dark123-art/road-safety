'use client'

/** Whether the rider has read and accepted the short privacy note before their first ride. */
const KEY = 'rs_consent_v1'

export const consent = {
  given(): boolean {
    try {
      return localStorage.getItem(KEY) === '1'
    } catch {
      return false
    }
  },
  give() {
    try {
      localStorage.setItem(KEY, '1')
    } catch {}
  },
}
