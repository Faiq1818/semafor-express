import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createBestVoiceRecognizer,
  createWebSpeechVoiceRecognizer,
  detectWebSpeechSupport,
  extractKeywordFromTranscript,
  extractMatchFromSpeechResult,
  levenshteinDistance,
} from '../index'
import type {
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionEventLike,
  SpeechRecognitionInstance,
} from '../index'

class FakeSpeechRecognition implements SpeechRecognitionInstance {
  static latest: FakeSpeechRecognition | null = null

  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 1
  onstart: (() => void) | null = null
  onspeechstart: (() => void) | null = null
  onspeechend: (() => void) | null = null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null = null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null = null
  onend: (() => void) | null = null

  startCalls = 0
  stopCalls = 0
  abortCalls = 0

  constructor() {
    FakeSpeechRecognition.latest = this
  }

  start(): void {
    this.startCalls += 1
    this.onstart?.()
  }

  stop(): void {
    this.stopCalls += 1
    this.onend?.()
  }

  abort(): void {
    this.abortCalls += 1
  }

  emitResult(
    alternatives: ReadonlyArray<{ transcript: string; confidence: number }>,
    isFinal = true,
  ): void {
    const resultObj = {
      isFinal,
      length: alternatives.length,
      ...Object.fromEntries(alternatives.map((alt, idx) => [idx, alt])),
    }
    this.onresult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: resultObj,
      },
    })
  }
}

afterEach(() => {
  FakeSpeechRecognition.latest = null
  vi.useRealTimers()
})

describe('detectWebSpeechSupport', () => {
  it('detects standard and webkit constructors cleanly', () => {
    expect(
      detectWebSpeechSupport({
        SpeechRecognition: FakeSpeechRecognition,
        isSecureContext: true,
      }),
    ).toMatchObject({
      supported: true,
      variant: 'standard',
      reason: null,
    })

    expect(
      detectWebSpeechSupport({
        webkitSpeechRecognition: FakeSpeechRecognition,
        isSecureContext: true,
      }),
    ).toMatchObject({
      supported: true,
      variant: 'webkit',
      reason: null,
    })
  })

  it('reports unsupported for Firefox-like env, insecure context, or SSR', () => {
    expect(detectWebSpeechSupport({ isSecureContext: true }).supported).toBe(
      false,
    )
    expect(
      detectWebSpeechSupport({
        SpeechRecognition: FakeSpeechRecognition,
        isSecureContext: false,
      }).supported,
    ).toBe(false)
    expect(detectWebSpeechSupport(null).supported).toBe(false)
  })
})

describe('transcript keyword extraction', () => {
  it('extracts canonical keywords, phonetic aliases, fuzzy slips, and rightmost spoken word', () => {
    expect(levenshteinDistance('kiri', 'kire')).toBe(1)
    expect(extractKeywordFromTranscript('belok kanan!')).toBe('kanan')
    expect(extractKeywordFromTranscript('kirim')).toBe('kiri')
    expect(extractKeywordFromTranscript('kire')).toBe('kiri')
    expect(extractKeywordFromTranscript('stob')).toBe('stop')
    expect(extractKeywordFromTranscript('berhenti sekarang')).toBe('stop')
    expect(extractKeywordFromTranscript('setop')).toBe('stop')
    expect(extractKeywordFromTranscript('jalan terus')).toBe('jalan')
    expect(extractKeywordFromTranscript('calan')).toBe('jalan')
    expect(extractKeywordFromTranscript('kanan lalu kiri')).toBe('kiri')
    expect(extractKeywordFromTranscript('halo dunia')).toBeNull()
  })

  it('falls back to secondary alternatives when primary has no keyword', () => {
    const match = extractMatchFromSpeechResult({
      isFinal: false,
      length: 2,
      0: { transcript: 'kirimkan', confidence: 0.9 },
      1: { transcript: 'kiri', confidence: 0.72 },
    })

    expect(match).toEqual({
      keyword: 'kiri',
      rawTranscript: 'kiri',
      confidence: 0.72,
    })
  })
})

describe('createBestVoiceRecognizer factory', () => {
  it('selects web-speech when supported and falls back to noop when unavailable', () => {
    const supported = createBestVoiceRecognizer({
      env: {
        webkitSpeechRecognition: FakeSpeechRecognition,
        isSecureContext: true,
      },
    })
    expect(supported.kind).toBe('web-speech')
    expect(supported.available).toBe(true)

    const fallback = createBestVoiceRecognizer({
      env: { isSecureContext: true },
    })
    expect(fallback.kind).toBe('noop')
    expect(fallback.available).toBe(false)
    expect(fallback.getStatus()).toBe('unavailable')
    expect(fallback.getLatestReading()).toBeNull()
  })
})

describe('createWebSpeechVoiceRecognizer', () => {
  it('measures latency, notifies subscribers, and expires readings after TTL', async () => {
    let nowMs = 1000
    const recognizer = createWebSpeechVoiceRecognizer(FakeSpeechRecognition, {
      readingTtlMs: 2000,
      now: () => nowMs,
    })

    const listener = vi.fn()
    const unsubscribe = recognizer.subscribe(listener)

    await recognizer.init()
    await recognizer.start()

    const fake = FakeSpeechRecognition.latest!
    expect(fake.lang).toBe('id-ID')
    expect(fake.continuous).toBe(false)
    expect(fake.interimResults).toBe(true)
    expect(fake.maxAlternatives).toBe(5)
    expect(recognizer.getStatus()).toBe('listening')

    fake.onspeechstart?.()
    nowMs = 1350
    fake.emitResult([{ transcript: 'belok kanan', confidence: 0.88 }], false)

    expect(listener).toHaveBeenCalledTimes(1)
    expect(recognizer.getLatestReading(1500)).toMatchObject({
      keyword: 'kanan',
      rawTranscript: 'belok kanan',
      latencyMs: 350,
      isFinal: false,
    })

    // Empty interim noise does not erase a fresh matched keyword
    nowMs = 1600
    fake.emitResult([{ transcript: 'hmm', confidence: 0.2 }], false)
    expect(recognizer.getLatestReading(1700)?.keyword).toBe('kanan')

    // Expired after 2000ms TTL (1350 + 2001 = 3351)
    expect(recognizer.getLatestReading(3351)).toBeNull()

    unsubscribe()
    recognizer.dispose()
    expect(fake.abortCalls).toBe(1)
  })

  it('auto-restarts on Chrome silent end, but stops immediately on fatal error', async () => {
    vi.useFakeTimers()
    const recognizer = createWebSpeechVoiceRecognizer(FakeSpeechRecognition, {
      restartBaseDelayMs: 250,
    })

    await recognizer.start()
    const fake = FakeSpeechRecognition.latest!
    expect(fake.startCalls).toBe(1)

    // Silent timeout end -> should restart after backoff
    fake.onend?.()
    vi.advanceTimersByTime(250)
    expect(fake.startCalls).toBe(2)

    // Fatal permission error -> must NOT restart
    fake.onerror?.({ error: 'not-allowed' })
    fake.onend?.()
    vi.advanceTimersByTime(2000)
    expect(fake.startCalls).toBe(2)
    expect(recognizer.getStatus()).toBe('error')
    expect(recognizer.getErrorMessage()).toContain('mikrofon')

    recognizer.dispose()
  })
})
