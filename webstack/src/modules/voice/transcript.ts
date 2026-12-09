import { normalizeVoiceKeyword } from '../control'
import type { VoiceKeyword } from '../control'
import type { SpeechRecognitionResultLike } from './support'

/**
 * Phonetic aliases commonly produced by Indonesian Web Speech recognition
 * for our 4 closed command keywords. Kept mutually exclusive to avoid
 * cross-command false positives.
 */
const VOICE_KEYWORD_ALIASES: Readonly<Record<string, VoiceKeyword>> = {
  kanan: 'kanan',
  kanannya: 'kanan',
  kahanan: 'kanan',
  kiri: 'kiri',
  kirinya: 'kiri',
  kirim: 'kiri',
  stop: 'stop',
  setop: 'stop',
  stok: 'stop',
  top: 'stop',
  berhenti: 'stop',
  henti: 'stop',
  jalan: 'jalan',
  berjalan: 'jalan',
  jalani: 'jalan',
  maju: 'jalan',
}

export interface ExtractedVoiceMatch {
  readonly keyword: VoiceKeyword | null
  readonly rawTranscript: string
  readonly confidence: number
}

function matchToken(token: string): VoiceKeyword | null {
  const exact = normalizeVoiceKeyword(token)
  if (exact) {
    return exact
  }
  return VOICE_KEYWORD_ALIASES[token] ?? null
}

/**
 * Extracts the most recently spoken valid command keyword from a raw STT
 * transcript by scanning tokens from right to left.
 */
export function extractKeywordFromTranscript(
  rawTranscript: string | null | undefined,
): VoiceKeyword | null {
  if (!rawTranscript) {
    return null
  }

  const cleaned = rawTranscript
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .trim()

  if (!cleaned) {
    return null
  }

  const tokens = cleaned.split(/\s+/)
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const matched = matchToken(tokens[i])
    if (matched) {
      return matched
    }
  }

  return null
}

/**
 * Scans all recognition alternatives (ordered by engine confidence) and returns
 * the first alternative containing a valid command keyword; otherwise returns
 * the primary transcript with `keyword: null` for UI visibility.
 */
export function extractMatchFromSpeechResult(
  result: SpeechRecognitionResultLike,
): ExtractedVoiceMatch | null {
  if (result.length === 0) {
    return null
  }

  let fallbackTranscript = ''
  let fallbackConfidence = 0

  for (let i = 0; i < result.length; i += 1) {
    const alternative = result[i]
    if (!alternative) {
      continue
    }

    const transcript = alternative.transcript.trim()
    if (!transcript) {
      continue
    }

    if (i === 0) {
      fallbackTranscript = transcript
      fallbackConfidence = alternative.confidence
    }

    const keyword = extractKeywordFromTranscript(transcript)
    if (keyword) {
      return {
        keyword,
        rawTranscript: transcript,
        confidence: alternative.confidence,
      }
    }
  }

  if (!fallbackTranscript) {
    return null
  }

  return {
    keyword: null,
    rawTranscript: fallbackTranscript,
    confidence: fallbackConfidence,
  }
}
