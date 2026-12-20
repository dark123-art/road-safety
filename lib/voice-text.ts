/**
 * Spoken hazard warnings in English, Tamil and Hindi. No imports, so tests can run it directly.
 * Tamil and Hindi wording: have a native speaker check it before a public launch.
 */
export type VoiceLang = 'en' | 'ta' | 'hi'
export type WarnKind = 'pothole' | 'speed_breaker' | 'rough_patch' | 'bump'

/** BCP-47 tags for the phone's text-to-speech. */
export const VOICE_LOCALE: Record<VoiceLang, string> = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN' }
export const VOICE_LABEL: Record<VoiceLang, string> = { en: 'English', ta: 'தமிழ்', hi: 'हिन्दी' }

const NAMES: Record<VoiceLang, Record<WarnKind, string>> = {
  en: { pothole: 'Pothole', speed_breaker: 'Speed breaker', rough_patch: 'Rough road', bump: 'Bump' },
  ta: { pothole: 'பள்ளம்', speed_breaker: 'வேகத்தடை', rough_patch: 'மோசமான சாலை', bump: 'மேடு' },
  hi: { pothole: 'गड्ढा', speed_breaker: 'स्पीड ब्रेकर', rough_patch: 'खराब सड़क', bump: 'उभार' },
}

export interface Warning {
  kind: WarnKind
  /** Metres to the hazard, rounded to 10. */
  distanceM: number
  safeKmh: number
  /** Rider's speed now; included in the urgent warning. */
  speedKmh: number
  /** The rider is faster than the safe speed: say so firmly. */
  urgent: boolean
}

export function warningText(lang: VoiceLang, w: Warning): string {
  const name = NAMES[lang][w.kind]
  const d = Math.max(10, Math.round(w.distanceM / 10) * 10)
  const v = Math.round(w.speedKmh)
  const s = w.safeKmh
  if (lang === 'ta') {
    return w.urgent
      ? `வேகத்தைக் குறைக்கவும்! ${d} மீட்டரில் ${name}. நீங்கள் ${v} வேகத்தில் செல்கிறீர்கள். ${s} ஆகக் குறைக்கவும்.`
      : `${d} மீட்டரில் ${name} உள்ளது. வேகம் ${s} க்குள் இருக்கட்டும்.`
  }
  if (lang === 'hi') {
    return w.urgent
      ? `धीरे चलिए! ${d} मीटर पर ${name} है। आपकी रफ़्तार ${v} है, ${s} कीजिए।`
      : `आगे ${d} मीटर पर ${name} है। रफ़्तार ${s} से कम रखें।`
  }
  return w.urgent
    ? `Slow down! ${name} in ${d} metres. You are at ${v}. Slow to ${s}.`
    : `${name} ahead, ${d} metres. Keep under ${s}.`
}

export function sampleText(lang: VoiceLang): string {
  return warningText(lang, { kind: 'pothole', distanceM: 200, safeKmh: 20, speedKmh: 45, urgent: true })
}
