import type { VoiceUnavailableReasonCode } from '../i18n'
import type { OnDeviceSpeechStatus } from './port'

/**
 * Minimal typed surface for the browser Web Speech API (`SpeechRecognition` /
 * `webkitSpeechRecognition`), including optional modern on-device recognition
 * properties/methods (`processLocally`, `available()`, `install()`).
 */
export interface SpeechRecognitionAlternativeLike {
  readonly transcript: string
  readonly confidence: number
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean
  readonly length: number
  readonly [index: number]: SpeechRecognitionAlternativeLike | undefined
}

export interface SpeechRecognitionResultListLike {
  readonly length: number
  readonly [index: number]: SpeechRecognitionResultLike | undefined
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex: number
  readonly results: SpeechRecognitionResultListLike
}

export interface SpeechRecognitionErrorEventLike {
  readonly error: string
  readonly message?: string
}

export interface SpeechRecognitionAvailabilityOptions {
  readonly langs: ReadonlyArray<string>
  readonly processLocally?: boolean
}

export interface SpeechRecognitionInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  processLocally?: boolean
  onstart: (() => void) | null
  onspeechstart: (() => void) | null
  onspeechend: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

export interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance
  available?: (options: SpeechRecognitionAvailabilityOptions) => Promise<string>
  install?: (options: SpeechRecognitionAvailabilityOptions) => Promise<boolean>
}

export type SpeechApiVariant = 'standard' | 'webkit' | 'none'

export type BrowserFamily = 'chrome' | 'edge' | 'safari' | 'firefox' | 'other'

export interface BrowserVersionInfo {
  readonly family: BrowserFamily
  readonly version: number | null
  readonly minSupportedVersion: number | null
  readonly meetsMinimumVersion: boolean | null
}

export interface VoiceSupportReport {
  readonly supported: boolean
  readonly variant: SpeechApiVariant
  readonly constructor: SpeechRecognitionConstructor | null
  readonly reasonCode: VoiceUnavailableReasonCode | null
  readonly browser: BrowserVersionInfo
}

export interface SpeechSupportEnvironment {
  readonly SpeechRecognition?: SpeechRecognitionConstructor
  readonly webkitSpeechRecognition?: SpeechRecognitionConstructor
  readonly isSecureContext?: boolean
  readonly navigator?: {
    readonly userAgent?: string
  }
}

/**
 * Minimum browser versions for `SpeechRecognition` per MDN Browser Compat Data.
 * Used for informative diagnostics only — runtime execution always relies on
 * feature detection first.
 */
export const MIN_SPEECH_BROWSER_VERSIONS = {
  chrome: 25,
  edge: 79,
  safariMac: 14.1,
  safariIos: 14.5,
  firefoxDesktop: 160,
} as const

function parseNumericVersion(raw: string | undefined): number | null {
  if (!raw) {
    return null
  }
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Parses browser family and version from a User-Agent string and compares it
 * against MDN minimum versions for `SpeechRecognition`.
 */
export function detectBrowserVersion(userAgent = ''): BrowserVersionInfo {
  const ua = userAgent.trim()
  if (!ua) {
    return {
      family: 'other',
      version: null,
      minSupportedVersion: null,
      meetsMinimumVersion: null,
    }
  }

  const edgeMatch = /Edg(?:A|iOS)?\/(\d+(?:\.\d+)?)/.exec(ua)
  if (edgeMatch) {
    const version = parseNumericVersion(edgeMatch[1])
    const min = MIN_SPEECH_BROWSER_VERSIONS.edge
    return {
      family: 'edge',
      version,
      minSupportedVersion: min,
      meetsMinimumVersion: version !== null ? version >= min : null,
    }
  }

  const firefoxMatch = /Firefox\/(\d+(?:\.\d+)?)/.exec(ua)
  if (firefoxMatch) {
    const version = parseNumericVersion(firefoxMatch[1])
    const isAndroid = /Android/i.test(ua)
    if (isAndroid) {
      return {
        family: 'firefox',
        version,
        minSupportedVersion: null,
        meetsMinimumVersion: false,
      }
    }
    const min = MIN_SPEECH_BROWSER_VERSIONS.firefoxDesktop
    return {
      family: 'firefox',
      version,
      minSupportedVersion: min,
      meetsMinimumVersion: version !== null ? version >= min : null,
    }
  }

  const chromeMatch = /(?:Chrome|CriOS)\/(\d+(?:\.\d+)?)/.exec(ua)
  if (chromeMatch && !/OPR\//.test(ua)) {
    const version = parseNumericVersion(chromeMatch[1])
    const min = MIN_SPEECH_BROWSER_VERSIONS.chrome
    return {
      family: 'chrome',
      version,
      minSupportedVersion: min,
      meetsMinimumVersion: version !== null ? version >= min : null,
    }
  }

  const safariVersionMatch = /Version\/(\d+(?:\.\d+)?)/.exec(ua)
  if (safariVersionMatch && /Safari\//.test(ua)) {
    const version = parseNumericVersion(safariVersionMatch[1])
    const isIos = /iPhone|iPad|iPod/i.test(ua)
    const min = isIos
      ? MIN_SPEECH_BROWSER_VERSIONS.safariIos
      : MIN_SPEECH_BROWSER_VERSIONS.safariMac
    return {
      family: 'safari',
      version,
      minSupportedVersion: min,
      meetsMinimumVersion: version !== null ? version >= min : null,
    }
  }

  return {
    family: 'other',
    version: null,
    minSupportedVersion: null,
    meetsMinimumVersion: null,
  }
}

function getGlobalEnvironment(): SpeechSupportEnvironment | null {
  if (typeof window === 'undefined') {
    return null
  }
  return window
}

/**
 * Pure feature detection for browser Web Speech API support, paired with
 * MDN-based browser version diagnostics.
 */
export function detectWebSpeechSupport(
  env: SpeechSupportEnvironment | null = getGlobalEnvironment(),
): VoiceSupportReport {
  const browser = detectBrowserVersion(env?.navigator?.userAgent)

  if (!env) {
    return {
      supported: false,
      variant: 'none',
      constructor: null,
      reasonCode: 'no_window',
      browser,
    }
  }

  if (env.isSecureContext === false) {
    return {
      supported: false,
      variant: 'none',
      constructor: null,
      reasonCode: 'insecure_context',
      browser,
    }
  }

  if (typeof env.SpeechRecognition === 'function') {
    return {
      supported: true,
      variant: 'standard',
      constructor: env.SpeechRecognition,
      reasonCode: null,
      browser,
    }
  }

  if (typeof env.webkitSpeechRecognition === 'function') {
    return {
      supported: true,
      variant: 'webkit',
      constructor: env.webkitSpeechRecognition,
      reasonCode: null,
      browser,
    }
  }

  return {
    supported: false,
    variant: 'none',
    constructor: null,
    reasonCode: 'unsupported_browser',
    browser,
  }
}

function normalizeOnDeviceStatus(raw: string): OnDeviceSpeechStatus {
  switch (raw) {
    case 'available':
      return 'available'
    case 'downloadable':
      return 'downloadable'
    case 'downloading':
      return 'downloading'
    case 'unavailable':
      return 'unavailable'
    default:
      return 'unavailable'
  }
}

/**
 * Safely checks whether on-device speech recognition is available for `lang`.
 * Returns `'unsupported'` if the browser does not implement `SpeechRecognition.available()`.
 */
export async function checkOnDeviceSpeechSupport(
  ctor: SpeechRecognitionConstructor | null,
  lang: string,
): Promise<OnDeviceSpeechStatus> {
  if (!ctor || typeof ctor.available !== 'function' || !lang) {
    return 'unsupported'
  }

  try {
    const raw = await ctor.available({ langs: [lang], processLocally: true })
    return normalizeOnDeviceStatus(raw)
  } catch {
    return 'unavailable'
  }
}

/**
 * Requests installation of the on-device speech language pack for `lang`.
 * Must be triggered from a user gesture (click) to satisfy browser user activation.
 */
export async function installOnDeviceSpeechPack(
  ctor: SpeechRecognitionConstructor | null,
  lang: string,
): Promise<boolean> {
  if (!ctor || typeof ctor.install !== 'function' || !lang) {
    return false
  }

  try {
    const result = await ctor.install({ langs: [lang], processLocally: true })
    return Boolean(result)
  } catch {
    return false
  }
}
