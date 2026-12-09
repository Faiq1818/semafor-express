import { normalizeVoiceKeyword } from '../control'
import type { VoiceKeyword } from '../control'
import type { SpeechRecognitionResultLike } from './support'

const CANONICAL_KEYWORDS: readonly VoiceKeyword[] = [
  'kanan',
  'kiri',
  'stop',
  'jalan',
]

/**
 * Phonetic aliases commonly produced by Indonesian Web Speech recognition
 * for our 4 closed command keywords. Kept mutually exclusive so commands
 * cannot collide.
 */
const VOICE_KEYWORD_ALIASES: Readonly<Record<string, VoiceKeyword>> = {
  kanan: 'kanan',
  kanannya: 'kanan',
  kahanan: 'kanan',
  tanan: 'kanan',
  kalan: 'kanan',
  ganan: 'kanan',
  kiri: 'kiri',
  kirinya: 'kiri',
  kirim: 'kiri',
  giri: 'kiri',
  ciri: 'kiri',
  diri: 'kiri',
  stop: 'stop',
  setop: 'stop',
  stok: 'stop',
  staf: 'stop',
  stob: 'stop',
  stap: 'stop',
  top: 'stop',
  berhenti: 'stop',
  henti: 'stop',
  jalan: 'jalan',
  berjalan: 'jalan',
  jalani: 'jalan',
  jalam: 'jalan',
  maju: 'jalan',
}

export interface ExtractedVoiceMatch {
  readonly keyword: VoiceKeyword | null
  readonly rawTranscript: string
  readonly confidence: number
}

/**
 * Computes Levenshtein edit distance between two short lowercase strings.
 * Safe for our 4 canonical keywords because pairwise distances are all >= 4.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) {
    return 0
  }
  const lenA = a.length
  const lenB = b.length
  if (lenA === 0) {
    return lenB
  }
  if (lenB === 0) {
    return lenA
  }

  let prev = Array.from({ length: lenB + 1 }, (_, j) => j)
  let curr = new Array<number>(lenB + 1)

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i
    const charA = a.charCodeAt(i - 1)
    for (let j = 1; j <= lenB; j += 1) {
      const cost = charA === b.charCodeAt(j - 1) ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    const tmp = prev
    prev = curr
    curr = tmp
  }

  return prev[lenB]
}

function matchToken(
  token: string,
  customAliases?: Readonly<Record<string, VoiceKeyword>>,
): VoiceKeyword | null {
  const exact = normalizeVoiceKeyword(token)
  if (exact) {
    return exact
  }

  if (customAliases && token in customAliases) {
    return customAliases[token]
  }

  if (token in VOICE_KEYWORD_ALIASES) {
    return VOICE_KEYWORD_ALIASES[token]
  }

  // Fuzzy fallback (edit distance <= 1) for single-letter STT slips on >= 3-char tokens.
  if (token.length >= 3) {
    for (const candidate of CANONICAL_KEYWORDS) {
      if (
        Math.abs(token.length - candidate.length) <= 1 &&
        levenshteinDistance(token, candidate) <= 1
      ) {
        return candidate
      }
    }
  }

  return null
}

/**
 * Extracts the most recently spoken valid command keyword from a raw STT
 * transcript by scanning tokens from right to left.
 */
export function extractKeywordFromTranscript(
  rawTranscript: string | null | undefined,
  customAliases?: Readonly<Record<string, VoiceKeyword>>,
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
    const matched = matchToken(tokens[i], customAliases)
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
  customAliases?: Readonly<Record<string, VoiceKeyword>>,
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

    const keyword = extractKeywordFromTranscript(transcript, customAliases)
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
