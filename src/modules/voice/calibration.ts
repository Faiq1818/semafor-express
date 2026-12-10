import type { VoiceKeyword } from '../control'
import type { Locale } from '../i18n'

export type MicHealthStatus = 'ok' | 'too_quiet' | 'too_noisy'

export interface VoiceCalibrationProfile {
  readonly locale: Locale
  readonly noiseFloor: number
  readonly micHealth: MicHealthStatus
  readonly customAliases: Readonly<Record<string, VoiceKeyword>>
  readonly updatedAt: number
}

export const CALIBRATION_KEYWORDS: readonly VoiceKeyword[] = [
  'kiri',
  'kanan',
  'stop',
  'jalan',
]

const STORAGE_PREFIX = 'semafor-express.voice-calibration.'
const NOISY_THRESHOLD = 0.3
const QUIET_PEAK_THRESHOLD = 0.04

export function computeAverageNoiseFloor(samples: readonly number[]): number {
  if (samples.length === 0) {
    return 0
  }
  let sum = 0
  for (const value of samples) {
    sum += value
  }
  return Math.min(1, Math.max(0, sum / samples.length))
}

export function evaluateMicHealth(
  noiseFloor: number,
  peakSpeechLevel?: number,
): MicHealthStatus {
  if (noiseFloor > NOISY_THRESHOLD) {
    return 'too_noisy'
  }
  if (peakSpeechLevel !== undefined && peakSpeechLevel < QUIET_PEAK_THRESHOLD) {
    return 'too_quiet'
  }
  return 'ok'
}

/**
 * Extracts the last clean word token (>= 2 chars) from a raw calibration
 * transcript so browser-specific mishearings can be bound to `targetKeyword`.
 */
export function extractCalibrationToken(
  rawTranscript: string | null | undefined,
): string | null {
  if (!rawTranscript) {
    return null
  }
  const cleaned = rawTranscript
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .trim()
  if (!cleaned) {
    return null
  }
  const tokens = cleaned.split(/\s+/)
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    if (tokens[i].length >= 2) {
      return tokens[i]
    }
  }
  return null
}

function getStorageKey(locale: Locale): string {
  return `${STORAGE_PREFIX}${locale}`
}

export function loadCalibrationProfile(
  locale: Locale,
): VoiceCalibrationProfile | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(locale))
    if (!raw) {
      return null
    }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    const data = parsed as Record<string, unknown>
    if (
      data.locale !== locale ||
      typeof data.noiseFloor !== 'number' ||
      typeof data.customAliases !== 'object' ||
      data.customAliases === null
    ) {
      return null
    }
    const micHealth: MicHealthStatus =
      data.micHealth === 'too_noisy' || data.micHealth === 'too_quiet'
        ? data.micHealth
        : 'ok'
    return {
      locale,
      noiseFloor: data.noiseFloor,
      micHealth,
      customAliases: data.customAliases as Readonly<
        Record<string, VoiceKeyword>
      >,
      updatedAt:
        typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
    }
  } catch {
    return null
  }
}

export function saveCalibrationProfile(profile: VoiceCalibrationProfile): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(
      getStorageKey(profile.locale),
      JSON.stringify(profile),
    )
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function clearCalibrationProfile(locale: Locale): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.removeItem(getStorageKey(locale))
  } catch {
    // Ignore storage errors.
  }
}
