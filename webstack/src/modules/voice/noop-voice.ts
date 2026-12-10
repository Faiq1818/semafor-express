import type { VoiceUnavailableReasonCode } from '../i18n'
import type { VoiceRecognizerPort } from './port'

/**
 * No-op voice adapter used as a safe fallback when Web Speech API is
 * unavailable (e.g., unsupported browsers or non-secure environments). Performs zero
 * microphone capture and always reports `null`.
 */
export function createNoopVoiceRecognizer(
  unavailableReasonCode: VoiceUnavailableReasonCode = 'fallback_noop',
): VoiceRecognizerPort {
  let speechLang = ''

  return {
    kind: 'noop',
    available: false,
    unavailableReasonCode,
    getSpeechLang() {
      return speechLang
    },
    setLexicon(lexicon) {
      speechLang = lexicon.speechLang
    },
    setCustomAliases() {
      // Intentionally no-op.
    },
    getStatus() {
      return 'unavailable'
    },
    getErrorCode() {
      return null
    },
    getOnDeviceStatus() {
      return 'unsupported'
    },
    isProcessingLocally() {
      return false
    },
    async checkOnDeviceAvailability() {
      return 'unsupported'
    },
    async installLocalPack() {
      return false
    },
    async init() {
      // Intentionally no-op.
    },
    async start() {
      // Intentionally no-op.
    },
    stop() {
      // Intentionally no-op.
    },
    getLatestReading() {
      return null
    },
    subscribe() {
      return () => {
        // Nothing subscribed.
      }
    },
    subscribeStatus() {
      return () => {
        // Nothing subscribed.
      }
    },
    dispose() {
      // Nothing to release.
    },
  }
}
