import type { GestureIntent, VoiceKeyword } from '../control'

export type Locale = 'id' | 'en'

export type VoiceUnavailableReasonCode =
  'no_window' | 'insecure_context' | 'unsupported_browser' | 'fallback_noop'

export type VoiceErrorCode =
  | 'not_allowed'
  | 'service_not_allowed'
  | 'audio_capture'
  | 'network'
  | 'unknown'

export type SessionErrorCode =
  | 'camera_unsupported'
  | 'camera_or_mediapipe_failed'
  | 'pose_init_failed'
  | 'session_init_failed'

export interface CanonicalVoiceEntry {
  readonly word: string
  readonly keyword: VoiceKeyword
}

/**
 * Locale-specific speech recognition lexicon mapping spoken words & phonetic
 * aliases to the canonical domain `VoiceKeyword`.
 */
export interface VoiceLexicon {
  readonly locale: Locale
  readonly speechLang: string
  readonly displayKeywords: Readonly<Record<VoiceKeyword, string>>
  readonly canonicalWords: readonly CanonicalVoiceEntry[]
  readonly aliases: Readonly<Record<string, VoiceKeyword>>
}

export interface CommandCopy {
  readonly label: string
  readonly shortTitle: string
  readonly gestureHint: string
}

export interface GameCanvasLabels {
  readonly stationLeft: string
  readonly stationRight: string
  readonly signalStop: string
  readonly signalGo: string
  readonly commandBadges: Readonly<{
    LEFT: string
    RIGHT: string
    STOP: string
    GO: string
  }>
  readonly telegraphBlue: string
  readonly telegraphAmber: string
  readonly telegraphCrossLeft: string
  readonly telegraphCrossRight: string
  readonly telegraphExpressLeft: string
  readonly telegraphExpressRight: string
  readonly popupWrongStation: string
  readonly popupCrash: string
  readonly popupCloseCall: string
  readonly popupWavePrefix: string
}

export interface TranslationCatalog {
  readonly locale: Locale
  readonly localeCodeLabel: string
  readonly appTitle: string
  readonly aria: {
    readonly railwayArena: string
    readonly lives: string
  }
  readonly hud: {
    readonly score: string
    readonly combo: string
    readonly wave: string
    readonly semaphorePanelTitle: string
    readonly modePoseBadge: string
    readonly modeHoldVoiceBadge: string
    readonly restartButton: string
  }
  readonly modal: {
    readonly gameOverTitle: string
    readonly gameOverSummary: (params: {
      score: number
      wave: number
      clearedCount: number
      maxCombo: number
    }) => string
    readonly introBody: string
    readonly playAgainButton: string
    readonly startPlayingButton: string
  }
  readonly commands: Readonly<Record<GestureIntent, CommandCopy>>
  readonly dock: {
    readonly title: string
    readonly openButton: string
    readonly closeButton: string
    readonly cameraPausedHint: string
    readonly gestureSourceLabel: string
    readonly keyboardOption: string
    readonly poseOption: string
    readonly loadingShort: string
    readonly loadingModel: string
    readonly voiceToggleOn: string
    readonly voiceToggleOff: string
    readonly voiceToggleUnavailable: string
    readonly micLabel: string
    readonly leftArmLabel: string
    readonly rightArmLabel: string
    readonly keyboardVoiceHint: string
    readonly pauseCameraButton: string
    readonly activateCameraButton: string
    readonly comboPoseVoice: string
    readonly comboPoseOnly: string
    readonly comboKeyboardVoice: string
    readonly comboKeyboardOnly: string
    readonly statusCameraIdle: string
    readonly statusLoadingMediaPipe: string
    readonly statusCameraFailed: string
    readonly statusMismatch: (commandLabel: string) => string
    readonly statusSpeakPrompt: (
      commandLabel: string,
      spokenWord: string,
    ) => string
    readonly statusKeyboardVoiceReady: string
    readonly statusKeyboardReady: string
    readonly statusNoPose: string
    readonly statusNeutralPose: string
    readonly voiceUnavailableBadge: string
    readonly voiceOffBadge: string
    readonly voiceErrorBadge: string
    readonly voiceMatchedBadge: (
      spokenWord: string,
      latencyMs: number | null,
    ) => string
    readonly voiceHeardBadge: (transcript: string) => string
    readonly voiceListeningBadge: (speechLang: string) => string
    readonly voiceReadyBadge: string
    readonly voiceLocalBadge: string
    readonly voiceInstallLocalButton: (speechLang: string) => string
    readonly voiceInstallingLocalButton: string
    readonly browserVersionOutdated: (params: {
      browserName: string
      version: number
      minVersion: number
    }) => string
    readonly browserMobileUnsupported: (browserName: string) => string
  }
  readonly arms: {
    readonly raised: string
    readonly lowered: string
    readonly neutral: string
    readonly undetected: string
  }
  readonly errors: {
    readonly voiceUnavailable: Readonly<
      Record<VoiceUnavailableReasonCode, string>
    >
    readonly voice: Readonly<Record<VoiceErrorCode, string>>
    readonly session: Readonly<Record<SessionErrorCode, string>>
  }
  readonly calibration: {
    readonly startButton: string
    readonly resetButton: string
    readonly skipButton: string
    readonly cancelButton: string
    readonly doneButton: string
    readonly noisePrompt: string
    readonly wordPrompt: (step: number, total: number, word: string) => string
    readonly savedSummary: (aliasCount: number) => string
    readonly activeProfileBadge: (aliasCount: number) => string
    readonly micHealth: {
      readonly ok: string
      readonly too_quiet: string
      readonly too_noisy: string
    }
  }
  readonly game: GameCanvasLabels
}
