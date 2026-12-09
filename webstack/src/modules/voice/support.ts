import type { VoiceUnavailableReasonCode } from '../i18n'

/**
 * Minimal typed surface for the browser Web Speech API (`SpeechRecognition` /
 * `webkitSpeechRecognition`), avoiding reliance on inconsistent DOM typings
 * and enabling deterministic unit testing with mock constructors.
 */
export interface SpeechRecognitionAlternativeLike {
  readonly transcript: string
  readonly confidence: number
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean
  readonly length: number
  readonly [index: number]: SpeechRecognitionAlternativeLike | undefined
}

export interface SpeechRecognitionResultListLike {
  readonly length: number
  readonly [index: number]: SpeechRecognitionResultLike | undefined
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex: number
  readonly results: SpeechRecognitionResultListLike
}

export interface SpeechRecognitionErrorEventLike {
  readonly error: string
  readonly message?: string
}

export interface SpeechRecognitionInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onstart: (() => void) | null
  onspeechstart: (() => void) | null
  onspeechend: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

export type SpeechApiVariant = 'standard' | 'webkit' | 'none'

export interface VoiceSupportReport {
  readonly supported: boolean
  readonly variant: SpeechApiVariant
  readonly constructor: SpeechRecognitionConstructor | null
  readonly reasonCode: VoiceUnavailableReasonCode | null
}

export interface SpeechSupportEnvironment {
  readonly SpeechRecognition?: SpeechRecognitionConstructor
  readonly webkitSpeechRecognition?: SpeechRecognitionConstructor
  readonly isSecureContext?: boolean
}

function getGlobalEnvironment(): SpeechSupportEnvironment | null {
  if (typeof window === 'undefined') {
    return null
  }
  return window
}

/**
 * Pure feature detection for browser Web Speech API support.
 * Returns typed reason codes without throwing in SSR, unsupported browsers, or insecure origins.
 */
export function detectWebSpeechSupport(
  env: SpeechSupportEnvironment | null = getGlobalEnvironment(),
): VoiceSupportReport {
  if (!env) {
    return {
      supported: false,
      variant: 'none',
      constructor: null,
      reasonCode: 'no_window',
    }
  }

  if (env.isSecureContext === false) {
    return {
      supported: false,
      variant: 'none',
      constructor: null,
      reasonCode: 'insecure_context',
    }
  }

  if (typeof env.SpeechRecognition === 'function') {
    return {
      supported: true,
      variant: 'standard',
      constructor: env.SpeechRecognition,
      reasonCode: null,
    }
  }

  if (typeof env.webkitSpeechRecognition === 'function') {
    return {
      supported: true,
      variant: 'webkit',
      constructor: env.webkitSpeechRecognition,
      reasonCode: null,
    }
  }

  return {
    supported: false,
    variant: 'none',
    constructor: null,
    reasonCode: 'unsupported_browser',
  }
}
