import type { VoiceKeyword } from '../control'
import type {
  VoiceErrorCode,
  VoiceLexicon,
  VoiceUnavailableReasonCode,
} from '../i18n'

export type VoiceAdapterStatus = 'idle' | 'listening' | 'unavailable' | 'error'

export type OnDeviceSpeechStatus =
  'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported'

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
  errorCode: VoiceErrorCode | null,
) => void

/**
 * Port interface for any voice backend (Web Speech API, local browser
 * keyword spotting, or no-op fallback). Reports typed error/unavailable codes
 * so presentation copy stays strictly inside `modules/i18n`.
 */
export interface VoiceRecognizerPort {
  readonly kind: string
  readonly available: boolean
  readonly unavailableReasonCode: VoiceUnavailableReasonCode | null
  getSpeechLang: () => string
  setLexicon: (lexicon: VoiceLexicon) => void
  setCustomAliases: (aliases: Readonly<Record<string, VoiceKeyword>>) => void
  getStatus: () => VoiceAdapterStatus
  getErrorCode: () => VoiceErrorCode | null
  getOnDeviceStatus: () => OnDeviceSpeechStatus
  isProcessingLocally: () => boolean
  checkOnDeviceAvailability: () => Promise<OnDeviceSpeechStatus>
  installLocalPack: () => Promise<boolean>
  init: () => Promise<void>
  start: () => Promise<void>
  stop: () => void
  getLatestReading: (nowMs?: number) => VoiceReading | null
  subscribe: (listener: VoiceListener) => () => void
  subscribeStatus: (listener: VoiceStatusListener) => () => void
  dispose: () => void
}
