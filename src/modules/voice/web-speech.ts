import type { VoiceKeyword } from '../control'
import { ID_VOICE_LEXICON } from '../i18n'
import type { VoiceErrorCode, VoiceLexicon } from '../i18n'
import type {
  OnDeviceSpeechStatus,
  VoiceAdapterStatus,
  VoiceListener,
  VoiceReading,
  VoiceRecognizerPort,
  VoiceStatusListener,
} from './port'
import {
  checkOnDeviceSpeechSupport,
  installOnDeviceSpeechPack,
} from './support'
import type {
  SpeechRecognitionConstructor,
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionEventLike,
  SpeechRecognitionInstance,
} from './support'
import { extractMatchFromSpeechResult } from './transcript'

export interface WebSpeechVoiceConfig {
  readonly lexicon: VoiceLexicon
  /**
   * Default `false` (short-utterance mode with fast auto-restart): Chrome
   * flushes isolated 1-word commands noticeably faster than in `continuous: true`.
   */
  readonly continuous: boolean
  readonly interimResults: boolean
  readonly maxAlternatives: number
  /** Validity window (ms) for a recognized voice reading before expiring. */
  readonly readingTtlMs: number
  readonly restartBaseDelayMs: number
  readonly restartMaxDelayMs: number
  readonly maxConsecutiveErrors: number
  /**
   * When `true` (default), opportunistically enables `recognition.processLocally`
   * if `SpeechRecognition.available({ langs, processLocally: true })` reports
   * `'available'`. Falls back cleanly to standard browser recognition otherwise.
   */
  readonly preferLocal: boolean
  readonly customAliases?: Readonly<Record<string, VoiceKeyword>>
  /** Injectable monotonic clock (defaults to `performance.now`). */
  readonly now: () => number
}

export const DEFAULT_WEB_SPEECH_CONFIG: WebSpeechVoiceConfig = {
  lexicon: ID_VOICE_LEXICON,
  continuous: false,
  interimResults: true,
  maxAlternatives: 5,
  readingTtlMs: 2500,
  restartBaseDelayMs: 60,
  restartMaxDelayMs: 1200,
  maxConsecutiveErrors: 5,
  preferLocal: true,
  now: () => performance.now(),
}

const FATAL_ERRORS: ReadonlySet<string> = new Set([
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
])

const IGNORED_ERRORS: ReadonlySet<string> = new Set(['no-speech', 'aborted'])

function mapSpeechErrorCode(code: string): VoiceErrorCode {
  switch (code) {
    case 'not-allowed':
      return 'not_allowed'
    case 'service-not-allowed':
      return 'service_not_allowed'
    case 'audio-capture':
      return 'audio_capture'
    case 'network':
      return 'network'
    default:
      return 'unknown'
  }
}

/**
 * Locale-aware Web Speech API adapter:
 * - Short-utterance (`continuous: false`) + `interimResults: true` +
 *   `maxAlternatives: 5` with fast 60ms restart.
 * - Live locale switching via `setLexicon(lexicon)` (updates `recognition.lang`
 *   and fuzzy lexicon seamlessly).
 * - Reports typed `VoiceErrorCode` (zero hardcoded UI strings).
 */
export function createWebSpeechVoiceRecognizer(
  RecognitionCtor: SpeechRecognitionConstructor,
  overrides?: Partial<WebSpeechVoiceConfig>,
): VoiceRecognizerPort {
  const config: WebSpeechVoiceConfig = {
    ...DEFAULT_WEB_SPEECH_CONFIG,
    ...overrides,
  }

  let activeLexicon: VoiceLexicon = config.lexicon
  let activeCustomAliases: Readonly<Record<string, VoiceKeyword>> =
    config.customAliases ?? {}
  let recognition: SpeechRecognitionInstance | null = null
  let status: VoiceAdapterStatus = 'idle'
  let errorCode: VoiceErrorCode | null = null
  let onDeviceStatus: OnDeviceSpeechStatus = 'unsupported'
  let processingLocally = false
  let onDeviceCheckSeq = 0
  let disposed = false
  let shouldBeListening = false
  const isDisposed = () => disposed
  const isListeningRequested = () => shouldBeListening
  let isRunning = false
  let consecutiveErrors = 0
  let restartTimerId: ReturnType<typeof setTimeout> | null = null
  let speechStartedAtMs: number | null = null
  let latestReading: VoiceReading | null = null
  const listeners = new Set<VoiceListener>()
  const statusListeners = new Set<VoiceStatusListener>()

  const notifyStatusListeners = () => {
    for (const listener of statusListeners) {
      listener(status, errorCode)
    }
  }

  const setStatus = (
    nextStatus: VoiceAdapterStatus,
    nextError: VoiceErrorCode | null = errorCode,
  ) => {
    const changed = status !== nextStatus || errorCode !== nextError
    status = nextStatus
    errorCode = nextError
    if (changed) {
      notifyStatusListeners()
    }
  }

  const applyLocalModeToRecognition = () => {
    if (!recognition) {
      return
    }
    if ('processLocally' in recognition || processingLocally) {
      recognition.processLocally = processingLocally
    }
  }

  const refreshOnDeviceStatus = async (): Promise<OnDeviceSpeechStatus> => {
    const seq = (onDeviceCheckSeq += 1)
    const targetLang = activeLexicon.speechLang
    const nextOnDevice = await checkOnDeviceSpeechSupport(
      RecognitionCtor,
      targetLang,
    )
    if (disposed || seq !== onDeviceCheckSeq) {
      return onDeviceStatus
    }
    const nextLocal = config.preferLocal && nextOnDevice === 'available'
    const localModeChanged = nextLocal !== processingLocally
    const changed = nextOnDevice !== onDeviceStatus || localModeChanged
    onDeviceStatus = nextOnDevice
    processingLocally = nextLocal
    applyLocalModeToRecognition()
    if (localModeChanged && recognition && shouldBeListening && isRunning) {
      try {
        recognition.stop()
      } catch {
        // Restart will apply the updated processLocally flag cleanly.
      }
    }
    if (changed) {
      notifyStatusListeners()
    }
    return onDeviceStatus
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

      const match = extractMatchFromSpeechResult(
        result,
        activeLexicon,
        activeCustomAliases,
      )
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

    const mapped = mapSpeechErrorCode(code)

    if (FATAL_ERRORS.has(code)) {
      shouldBeListening = false
      clearRestartTimer()
      setStatus('error', mapped)
      return
    }

    consecutiveErrors += 1
    if (consecutiveErrors >= config.maxConsecutiveErrors) {
      shouldBeListening = false
      clearRestartTimer()
      setStatus('error', mapped)
    } else {
      setStatus(status, mapped)
    }
  }

  const ensureRecognition = (): SpeechRecognitionInstance => {
    if (recognition) {
      return recognition
    }

    const instance = new RecognitionCtor()
    instance.lang = activeLexicon.speechLang
    instance.continuous = config.continuous
    instance.interimResults = config.interimResults
    instance.maxAlternatives = config.maxAlternatives
    if (processingLocally) {
      instance.processLocally = true
    }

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
        setStatus('idle', errorCode)
      }
    }

    recognition = instance
    return instance
  }

  return {
    kind: 'web-speech',
    available: true,
    unavailableReasonCode: null,

    getSpeechLang() {
      return activeLexicon.speechLang
    },

    setLexicon(nextLexicon) {
      if (activeLexicon.locale === nextLexicon.locale) {
        return
      }
      activeLexicon = nextLexicon
      latestReading = null
      if (recognition) {
        recognition.lang = nextLexicon.speechLang
        if (shouldBeListening && isRunning) {
          // Restart cleanly so the browser applies the new recognition language.
          try {
            recognition.stop()
          } catch {
            // Ignore stop race.
          }
        }
      }
      void refreshOnDeviceStatus()
    },

    setCustomAliases(aliases) {
      activeCustomAliases = { ...aliases }
    },

    getStatus() {
      return status
    },

    getErrorCode() {
      return errorCode
    },

    getOnDeviceStatus() {
      return onDeviceStatus
    },

    isProcessingLocally() {
      return processingLocally
    },

    async checkOnDeviceAvailability() {
      return refreshOnDeviceStatus()
    },

    async installLocalPack() {
      if (disposed || onDeviceStatus === 'downloading') {
        return false
      }
      onDeviceStatus = 'downloading'
      notifyStatusListeners()

      const installed = await installOnDeviceSpeechPack(
        RecognitionCtor,
        activeLexicon.speechLang,
      )
      if (isDisposed()) {
        return false
      }
      await refreshOnDeviceStatus()

      if (installed && processingLocally && recognition && shouldBeListening) {
        try {
          recognition.stop()
        } catch {
          // Restart will apply processLocally on next start.
        }
      }

      return installed
    },

    async init() {
      if (isDisposed()) {
        return
      }
      ensureRecognition()
      await refreshOnDeviceStatus()
    },

    async start() {
      if (isDisposed()) {
        return
      }
      ensureRecognition()
      clearRestartTimer()
      shouldBeListening = true
      consecutiveErrors = 0
      await refreshOnDeviceStatus()
      if (isDisposed() || !isListeningRequested()) {
        return
      }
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
        setStatus('idle', errorCode)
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
      disposed = true
      onDeviceCheckSeq += 1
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
      errorCode = null
    },
  }
}
