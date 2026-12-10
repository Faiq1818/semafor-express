import { normalizeVoiceKeyword } from '../control'
import type { VoiceKeyword } from '../control'
import { ID_VOICE_LEXICON } from '../i18n'
import type { VoiceLexicon } from '../i18n'
import type { SpeechRecognitionResultLike } from './support'

export interface ExtractedVoiceMatch {
  readonly keyword: VoiceKeyword | null
  readonly rawTranscript: string
  readonly confidence: number
}

/**
 * Computes Levenshtein edit distance between two short lowercase strings.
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
  lexicon: VoiceLexicon,
  customAliases?: Readonly<Record<string, VoiceKeyword>>,
): VoiceKeyword | null {
  const exact = normalizeVoiceKeyword(token)
  if (exact) {
    return exact
  }

  if (customAliases && token in customAliases) {
    return customAliases[token]
  }

  if (token in lexicon.aliases) {
    return lexicon.aliases[token]
  }

  // Fuzzy fallback (edit distance <= 1) only for words of length >= 3 so
  // very short words (e.g. English "go") cannot collide with "no"/"so".
  if (token.length >= 3) {
    for (const entry of lexicon.canonicalWords) {
      if (
        entry.word.length >= 3 &&
        Math.abs(token.length - entry.word.length) <= 1 &&
        levenshteinDistance(token, entry.word) <= 1
      ) {
        return entry.keyword
      }
    }
  }

  return null
}

/**
 * Extracts the most recently spoken valid command keyword from a raw STT
 * transcript using the active locale's `VoiceLexicon`, scanning right-to-left.
 */
export function extractKeywordFromTranscript(
  rawTranscript: string | null | undefined,
  lexicon: VoiceLexicon = ID_VOICE_LEXICON,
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
    const matched = matchToken(tokens[i], lexicon, customAliases)
    if (matched) {
      return matched
    }
  }

  return null
}

/**
 * Scans all recognition alternatives (ordered by engine confidence) and returns
 * the first alternative containing a valid command keyword for the active locale;
 * otherwise returns the primary transcript with `keyword: null` for UI visibility.
 */
export function extractMatchFromSpeechResult(
  result: SpeechRecognitionResultLike,
  lexicon: VoiceLexicon = ID_VOICE_LEXICON,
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

    const keyword = extractKeywordFromTranscript(
      transcript,
      lexicon,
      customAliases,
    )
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
