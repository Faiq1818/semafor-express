import type { VoiceRecognizerPort } from './port'

const DEFAULT_UNAVAILABLE_REASON =
  'Pengenalan suara tidak tersedia (fallback no-op).'

/**
 * No-op voice adapter used as a safe fallback when Web Speech API is
 * unavailable (e.g., Firefox or unsupported environments). Performs zero
 * microphone capture and always reports `null`.
 */
export function createNoopVoiceRecognizer(
  unavailableReason: string = DEFAULT_UNAVAILABLE_REASON,
): VoiceRecognizerPort {
  return {
    kind: 'noop',
    available: false,
    unavailableReason,
    getStatus() {
      return 'unavailable'
    },
    getErrorMessage() {
      return null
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
