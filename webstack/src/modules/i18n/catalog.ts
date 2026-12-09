import { EN_MESSAGES, EN_VOICE_LEXICON } from './locales/en'
import { ID_MESSAGES, ID_VOICE_LEXICON } from './locales/id'
import type { Locale, TranslationCatalog, VoiceLexicon } from './types'

export const DEFAULT_LOCALE: Locale = 'id'
export const SUPPORTED_LOCALES: readonly Locale[] = ['id', 'en']
const STORAGE_KEY = 'semafor-express.locale'

const MESSAGES_BY_LOCALE: Readonly<Record<Locale, TranslationCatalog>> = {
  id: ID_MESSAGES,
  en: EN_MESSAGES,
}

const VOICE_LEXICONS_BY_LOCALE: Readonly<Record<Locale, VoiceLexicon>> = {
  id: ID_VOICE_LEXICON,
  en: EN_VOICE_LEXICON,
}

export function isSupportedLocale(
  value: string | null | undefined,
): value is Locale {
  return value === 'id' || value === 'en'
}

export function getMessages(locale: Locale): TranslationCatalog {
  return MESSAGES_BY_LOCALE[locale]
}

export function getVoiceLexicon(locale: Locale): VoiceLexicon {
  return VOICE_LEXICONS_BY_LOCALE[locale]
}

export function detectInitialLocale(): Locale {
  if (typeof window === 'undefined') {
    return DEFAULT_LOCALE
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (isSupportedLocale(stored)) {
      return stored
    }
  } catch {
    // Ignore storage access restrictions.
  }

  const browserLang = navigator.language.toLowerCase()
  if (browserLang.startsWith('en')) {
    return 'en'
  }
  return DEFAULT_LOCALE
}

export function persistLocale(locale: Locale): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    // Ignore storage access restrictions.
  }
}
