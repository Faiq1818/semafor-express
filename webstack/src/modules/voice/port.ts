import type { VoiceKeyword } from '../control'

export interface VoiceReading {
  readonly keyword: VoiceKeyword | null
  readonly rawTranscript: string | null
  readonly confidence: number
  readonly timestampMs: number
}

export type VoiceListener = (reading: VoiceReading) => void

/**
 * Port interface for any future voice backend (Web Speech API, local browser
 * keyword spotting, or Python). Keeps audio processing decoupled from pose,
 * session orchestration, and the game engine.
 */
export interface VoiceRecognizerPort {
  readonly kind: string
  init: () => Promise<void>
  start: () => Promise<void>
  stop: () => void
  getLatestReading: () => VoiceReading | null
  subscribe: (listener: VoiceListener) => () => void
  dispose: () => void
}
