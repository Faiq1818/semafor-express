import { describe, expect, it } from 'vitest'
import {
  EN_MESSAGES,
  EN_VOICE_LEXICON,
  ID_MESSAGES,
  ID_VOICE_LEXICON,
  SUPPORTED_LOCALES,
  getMessages,
  getVoiceLexicon,
  isSupportedLocale,
} from '../index'

describe('i18n catalogs and lexicons', () => {
  it('provides complete catalogs and voice lexicons for all supported locales', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const messages = getMessages(locale)
      const lexicon = getVoiceLexicon(locale)

      expect(messages.locale).toBe(locale)
      expect(lexicon.locale).toBe(locale)
      expect(lexicon.speechLang.length).toBeGreaterThan(0)
      expect(lexicon.canonicalWords).toHaveLength(4)
      expect(Object.keys(messages.commands)).toHaveLength(4)
    }
  })

  it('validates locale codes cleanly', () => {
    expect(isSupportedLocale('id')).toBe(true)
    expect(isSupportedLocale('en')).toBe(true)
    expect(isSupportedLocale('fr')).toBe(false)
    expect(isSupportedLocale(null)).toBe(false)
  })

  it('formats dynamic summaries and prompts in both ID and EN', () => {
    expect(
      ID_MESSAGES.modal.gameOverSummary({
        score: 500,
        wave: 2,
        clearedCount: 5,
        maxCombo: 3,
      }),
    ).toContain('Skor: 500')

    expect(
      EN_MESSAGES.modal.gameOverSummary({
        score: 500,
        wave: 2,
        clearedCount: 5,
        maxCombo: 3,
      }),
    ).toContain('Score: 500')

    expect(ID_VOICE_LEXICON.displayKeywords.kanan).toBe('kanan')
    expect(EN_VOICE_LEXICON.displayKeywords.kanan).toBe('right')
  })
})
