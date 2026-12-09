import { createNoopVoiceRecognizer } from './noop-voice'
import type { VoiceRecognizerPort } from './port'
import { detectWebSpeechSupport } from './support'
import type { SpeechSupportEnvironment } from './support'
import { createWebSpeechVoiceRecognizer } from './web-speech'
import type { WebSpeechVoiceConfig } from './web-speech'

export interface CreateBestVoiceRecognizerOptions {
  readonly env?: SpeechSupportEnvironment | null
  readonly webSpeech?: Partial<WebSpeechVoiceConfig>
}

/**
 * Selects the optimal available browser voice backend:
 * - Uses Web Speech API when supported in the current browser & secure context.
 * - Falls back cleanly to the no-op adapter (marked unavailable) otherwise.
 */
export function createBestVoiceRecognizer(
  options?: CreateBestVoiceRecognizerOptions,
): VoiceRecognizerPort {
  const support = detectWebSpeechSupport(options?.env)

  if (support.supported && support.constructor) {
    return createWebSpeechVoiceRecognizer(
      support.constructor,
      options?.webSpeech,
    )
  }

  return createNoopVoiceRecognizer(
    support.reason ?? 'Web Speech API tidak tersedia pada browser ini.',
  )
}
