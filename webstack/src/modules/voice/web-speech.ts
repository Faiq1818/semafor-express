import type { VoiceKeyword } from '../control'
import type {
  VoiceAdapterStatus,
  VoiceListener,
  VoiceReading,
  VoiceRecognizerPort,
  VoiceStatusListener,
} from './port'
import type {
  SpeechRecognitionConstructor,
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionEventLike,
  SpeechRecognitionInstance,
} from './support'
import { extractMatchFromSpeechResult } from './transcript'

export interface WebSpeechVoiceConfig {
  readonly lang: string
  /**
   * Default `false` (short-utterance mode with fast auto-restart): Chrome
   * flushes isolated 1-word commands ("kiri", "kanan", "stop", "jalan")
   * noticeably faster than in `continuous: true` sentence mode.
   */
  readonly continuous: boolean
  readonly interimResults: boolean
  readonly maxAlternatives: number
  /** Validity window (ms) for a recognized voice reading before expiring. */
  readonly readingTtlMs: number
  readonly restartBaseDelayMs: number
  readonly restartMaxDelayMs: number
  readonly maxConsecutiveErrors: number
  readonly customAliases?: Readonly<Record<string, VoiceKeyword>>
  /** Injectable monotonic clock (defaults to `performance.now`). */
  readonly now: () => number
}

export const DEFAULT_WEB_SPEECH_CONFIG: WebSpeechVoiceConfig = {
  lang: 'id-ID',
  continuous: false,
  interimResults: true,
  maxAlternatives: 5,
  readingTtlMs: 2500,
  restartBaseDelayMs: 60,
  restartMaxDelayMs: 1200,
  maxConsecutiveErrors: 5,
  now: () => performance.now(),
}

const FATAL_ERRORS: ReadonlySet<string> = new Set([
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
])

const IGNORED_ERRORS: ReadonlySet<string> = new Set(['no-speech', 'aborted'])

function formatSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
      return 'Izin mikrofon ditolak oleh browser.'
    case 'service-not-allowed':
      return 'Layanan Web Speech API diblokir oleh browser.'
    case 'audio-capture':
      return 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.'
    case 'network':
      return 'Gangguan koneksi ke layanan Web Speech API.'
    default:
      return `Kesalahan Web Speech API (${code}).`
  }
}

/**
 * Optimized browser Web Speech API adapter:
 * - Short-utterance (`continuous: false`) + `interimResults: true` +
 *   `maxAlternatives: 5` with fast 60ms restart for snappy 1-word commands.
 * - Sliding TTL window (`readingTtlMs`) so stale voice commands expire cleanly.
 * - Built-in onset-to-result latency measurement (`latencyMs`).
 * - Backoff auto-restart on timeouts/network blips while stopping immediately
 *   on fatal permission/hardware errors.
 */
export function createWebSpeechVoiceRecognizer(
  RecognitionCtor: SpeechRecognitionConstructor,
  overrides?: Partial<WebSpeechVoiceConfig>,
): VoiceRecognizerPort {
  const config: WebSpeechVoiceConfig = {
    ...DEFAULT_WEB_SPEECH_CONFIG,
    ...overrides,
  }

  let recognition: SpeechRecognitionInstance | null = null
  let status: VoiceAdapterStatus = 'idle'
  let errorMessage: string | null = null
  let shouldBeListening = false
  let isRunning = false
  let consecutiveErrors = 0
  let restartTimerId: ReturnType<typeof setTimeout> | null = null
  let speechStartedAtMs: number | null = null
  let latestReading: VoiceReading | null = null
  const listeners = new Set<VoiceListener>()
  const statusListeners = new Set<VoiceStatusListener>()

  const setStatus = (
    nextStatus: VoiceAdapterStatus,
    nextError: string | null = errorMessage,
  ) => {
    const changed = status !== nextStatus || errorMessage !== nextError
    status = nextStatus
    errorMessage = nextError
    if (changed) {
      for (const listener of statusListeners) {
        listener(status, errorMessage)
      }
    }
  }

  const clearRestartTimer = () => {
    if (restartTimerId !== null) {
      clearTimeout(restartTimerId)
      restartTimerId = null
    }
  }

  const emitReading = (reading: VoiceReading) => {
    for (const listener of listeners) {
      listener(reading)
    }
  }

  const isReadingFresh = (
    reading: VoiceReading | null,
    currentMs: number,
  ): reading is VoiceReading => {
    if (!reading) {
      return false
    }
    return currentMs - reading.timestampMs <= config.readingTtlMs
  }

  const safeStartRecognition = () => {
    if (!recognition || !shouldBeListening || isRunning) {
      return
    }

    try {
      isRunning = true
      recognition.start()
    } catch {
      // Browser may throw InvalidStateError if a restart races with onend.
      isRunning = false
    }
  }

  const scheduleRestart = () => {
    clearRestartTimer()
    const delayMs = Math.min(
      config.restartMaxDelayMs,
      config.restartBaseDelayMs * 2 ** consecutiveErrors,
    )
    restartTimerId = setTimeout(() => {
      restartTimerId = null
      safeStartRecognition()
    }, delayMs)
  }

  const handleResult = (event: SpeechRecognitionEventLike) => {
    const timestampMs = config.now()
    const startIdx = Math.max(0, event.resultIndex)

    for (let i = startIdx; i < event.results.length; i += 1) {
      const result = event.results[i]
      if (!result) {
        continue
      }

      const match = extractMatchFromSpeechResult(result, config.customAliases)
      if (!match) {
        continue
      }

      const latencyMs =
        speechStartedAtMs !== null
          ? Math.max(0, Math.round(timestampMs - speechStartedAtMs))
          : null

      const nextReading: VoiceReading = {
        keyword: match.keyword,
        rawTranscript: match.rawTranscript,
        confidence: match.confidence,
        isFinal: result.isFinal,
        latencyMs,
        timestampMs,
      }

      // Preserve a fresh matched keyword if an interim flutter has no keyword.
      const keepPreviousKeyword =
        nextReading.keyword === null &&
        !nextReading.isFinal &&
        isReadingFresh(latestReading, timestampMs) &&
        latestReading.keyword !== null

      if (!keepPreviousKeyword) {
        latestReading = nextReading
        emitReading(nextReading)
      }

      if (result.isFinal) {
        speechStartedAtMs = null
      }
    }
  }

  const handleError = (event: SpeechRecognitionErrorEventLike) => {
    const code = event.error

    if (IGNORED_ERRORS.has(code)) {
      return
    }

    const formatted = formatSpeechError(code)

    if (FATAL_ERRORS.has(code)) {
      shouldBeListening = false
      clearRestartTimer()
      setStatus('error', formatted)
      return
    }

    consecutiveErrors += 1
    if (consecutiveErrors >= config.maxConsecutiveErrors) {
      shouldBeListening = false
      clearRestartTimer()
      setStatus('error', formatted)
    } else {
      setStatus(status, formatted)
    }
  }

  const ensureRecognition = (): SpeechRecognitionInstance => {
    if (recognition) {
      return recognition
    }

    const instance = new RecognitionCtor()
    instance.lang = config.lang
    instance.continuous = config.continuous
    instance.interimResults = config.interimResults
    instance.maxAlternatives = config.maxAlternatives

    instance.onstart = () => {
      isRunning = true
      consecutiveErrors = 0
      setStatus('listening', null)
    }

    instance.onspeechstart = () => {
      speechStartedAtMs = config.now()
    }

    instance.onspeechend = () => {
      // Keep speechStartedAtMs until onresult calculates latencyMs.
    }

    instance.onresult = handleResult
    instance.onerror = handleError

    instance.onend = () => {
      isRunning = false
      speechStartedAtMs = null

      if (shouldBeListening) {
        scheduleRestart()
        return
      }

      if (status !== 'error') {
        setStatus('idle', errorMessage)
      }
    }

    recognition = instance
    return instance
  }

  return {
    kind: 'web-speech',
    available: true,
    unavailableReason: null,

    getStatus() {
      return status
    },

    getErrorMessage() {
      return errorMessage
    },

    async init() {
      ensureRecognition()
    },

    async start() {
      ensureRecognition()
      clearRestartTimer()
      shouldBeListening = true
      consecutiveErrors = 0
      setStatus(status === 'listening' ? 'listening' : 'idle', null)
      safeStartRecognition()
    },

    stop() {
      shouldBeListening = false
      clearRestartTimer()
      speechStartedAtMs = null
      latestReading = null
      if (recognition && isRunning) {
        try {
          recognition.stop()
        } catch {
          // Ignore stop errors if recognition already ended.
        }
      }
      isRunning = false
      if (status !== 'error') {
        setStatus('idle', errorMessage)
      }
    },

    getLatestReading(nowMs?: number) {
      const currentMs = nowMs ?? config.now()
      if (!isReadingFresh(latestReading, currentMs)) {
        latestReading = null
        return null
      }
      return latestReading
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    subscribeStatus(listener) {
      statusListeners.add(listener)
      return () => {
        statusListeners.delete(listener)
      }
    },

    dispose() {
      shouldBeListening = false
      clearRestartTimer()
      speechStartedAtMs = null
      latestReading = null
      listeners.clear()
      statusListeners.clear()

      if (recognition) {
        recognition.onstart = null
        recognition.onspeechstart = null
        recognition.onspeechend = null
        recognition.onresult = null
        recognition.onerror = null
        recognition.onend = null
        try {
          recognition.abort()
        } catch {
          // Ignore abort errors during teardown.
        }
        recognition = null
      }

      isRunning = false
      status = 'idle'
      errorMessage = null
    },
  }
}
