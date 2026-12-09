import type { VoiceRecognizerPort } from './port'

/**
 * No-op voice adapter used while speech recognition is deferred.
 * Performs no microphone capture and always reports `null`.
 */
export function createNoopVoiceRecognizer(): VoiceRecognizerPort {
  return {
    kind: 'noop',
    async init() {
      // Intentionally no-op until a speech backend is selected.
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
    dispose() {
      // Nothing to release.
    },
  }
}
