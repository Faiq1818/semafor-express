import type { VoiceKeyword } from '../control'

export type VoiceAdapterStatus = 'idle' | 'listening' | 'unavailable' | 'error'

export interface VoiceReading {
  readonly keyword: VoiceKeyword | null
  readonly rawTranscript: string | null
  readonly confidence: number
  readonly isFinal: boolean
  readonly latencyMs: number | null
  readonly timestampMs: number
}

export type VoiceListener = (reading: VoiceReading) => void

export type VoiceStatusListener = (
  status: VoiceAdapterStatus,
  errorMessage: string | null,
) => void

/**
 * Port interface for any voice backend (Web Speech API, local browser
 * keyword spotting, or no-op fallback). Keeps audio processing decoupled
 * from pose detection, session orchestration, and the game engine.
 */
export interface VoiceRecognizerPort {
  readonly kind: string
  readonly available: boolean
  readonly unavailableReason: string | null
  getStatus: () => VoiceAdapterStatus
  getErrorMessage: () => string | null
  init: () => Promise<void>
  start: () => Promise<void>
  stop: () => void
  getLatestReading: (nowMs?: number) => VoiceReading | null
  subscribe: (listener: VoiceListener) => () => void
  subscribeStatus: (listener: VoiceStatusListener) => () => void
  dispose: () => void
}
