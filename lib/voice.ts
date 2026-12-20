'use client'

import { useSyncExternalStore } from 'react'
import { RoadSenseSensors, isNativeApp, speakText } from './sensors/native-source'
import { VOICE_LOCALE, warningText, type VoiceLang, type Warning } from './voice-text'

const KEY = 'rs_voice_lang'
const listeners = new Set<() => void>()
let current: VoiceLang | null = null
const availability = new Map<VoiceLang, boolean>()

function load(): VoiceLang {
  if (current) return current
  if (typeof window === 'undefined') return 'en'
  try {
    const v = localStorage.getItem(KEY)
    current = v === 'ta' || v === 'hi' ? v : 'en'
  } catch {
    current = 'en'
  }
  return current
}

export const voiceSettings = {
  get: load,
  set(lang: VoiceLang) {
    current = lang
    try {
      localStorage.setItem(KEY, lang)
    } catch {}
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}

export function useVoiceLang(): VoiceLang {
  return useSyncExternalStore(voiceSettings.subscribe, load, () => 'en')
}

function browserVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve([])
  const now = window.speechSynthesis.getVoices()
  if (now.length) return Promise.resolve(now)
  // Voices load late in some browsers.
  return new Promise((resolve) => {
    const done = () => resolve(window.speechSynthesis.getVoices())
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true })
    setTimeout(done, 1500)
  })
}

/** Whether this phone can speak the language (Tamil and Hindi voices are not on every phone). */
export async function voiceAvailable(lang: VoiceLang): Promise<boolean> {
  if (lang === 'en') return true
  if (availability.get(lang)) return true
  let ok = false
  if (isNativeApp()) {
    ok = await RoadSenseSensors.languageAvailable({ lang: VOICE_LOCALE[lang] })
      .then((r) => r.available)
      .catch(() => false)
  } else {
    ok = (await browserVoices()).some((v) => v.lang.toLowerCase().startsWith(lang))
  }
  // Remember only "yes": a "no" can mean the phone's speech engine was still starting.
  if (ok) availability.set(lang, true)
  return ok
}

/** Speak a hazard warning in the rider's language, or in English if the phone has no voice for it. */
export async function speakWarning(w: Warning, lang: VoiceLang = load()): Promise<VoiceLang> {
  const use = (await voiceAvailable(lang)) ? lang : 'en'
  speakText(warningText(use, w), VOICE_LOCALE[use])
  return use
}
