import type { VoiceCalibrationState } from '#/hooks/use-train-control'
import { useI18n } from '#/modules/i18n'
import type {
  TranslationCatalog,
  VoiceErrorCode,
  VoiceLexicon,
  VoiceUnavailableReasonCode,
} from '#/modules/i18n'
import type {
  BrowserFamily,
  BrowserVersionInfo,
  OnDeviceSpeechStatus,
  VoiceAdapterStatus,
  VoiceReading,
} from '#/modules/voice'
import { VoiceCalibrationPanel } from './voice-calibration-panel'

export interface VoiceControlPanelProps {
  readonly voiceAvailable: boolean
  readonly voiceEnabled: boolean
  readonly voiceStatus: VoiceAdapterStatus
  readonly voiceSpeechLang: string
  readonly voiceReading: VoiceReading | null
  readonly voiceErrorCode: VoiceErrorCode | null
  readonly voiceUnavailableCode: VoiceUnavailableReasonCode | null
  readonly voiceOnDeviceStatus: OnDeviceSpeechStatus
  readonly voiceProcessingLocally: boolean
  readonly browserInfo: BrowserVersionInfo
  readonly micLevel: number
  readonly calibration: VoiceCalibrationState
  readonly onVoiceEnabledChange: (enabled: boolean) => void
  readonly onInstallLocalPack: () => void
  readonly onStartCalibration: () => void
  readonly onSkipCalibrationWord: () => void
  readonly onCancelCalibration: () => void
  readonly onDismissCalibrationDone: () => void
  readonly onResetCalibration: () => void
}

const BROWSER_DISPLAY_NAMES: Readonly<Record<BrowserFamily, string>> = {
  chrome: 'Chrome',
  edge: 'Edge',
  safari: 'Safari',
  firefox: 'Firefox',
  other: 'Browser',
}

function formatBrowserWarning(
  browserInfo: BrowserVersionInfo,
  messages: TranslationCatalog,
): string | null {
  if (browserInfo.meetsMinimumVersion !== false) {
    return null
  }
  const browserName = BROWSER_DISPLAY_NAMES[browserInfo.family]
  if (
    browserInfo.version !== null &&
    browserInfo.minSupportedVersion !== null
  ) {
    return messages.dock.browserVersionOutdated({
      browserName,
      version: browserInfo.version,
      minVersion: browserInfo.minSupportedVersion,
    })
  }
  if (browserInfo.family === 'firefox') {
    return messages.dock.browserMobileUnsupported(browserName)
  }
  return null
}

function formatVoiceBadge(
  props: Pick<
    VoiceControlPanelProps,
    | 'voiceAvailable'
    | 'voiceEnabled'
    | 'voiceStatus'
    | 'voiceSpeechLang'
    | 'voiceReading'
    | 'voiceErrorCode'
    | 'voiceUnavailableCode'
  >,
  messages: TranslationCatalog,
  voiceLexicon: VoiceLexicon,
): {
  label: string
  detail: string | null
  badgeClass: string
} {
  if (!props.voiceAvailable) {
    return {
      label: messages.dock.voiceUnavailableBadge,
      detail: props.voiceUnavailableCode
        ? messages.errors.voiceUnavailable[props.voiceUnavailableCode]
        : null,
      badgeClass: 'bg-slate-200 text-slate-600',
    }
  }

  if (!props.voiceEnabled) {
    return {
      label: messages.dock.voiceOffBadge,
      detail: null,
      badgeClass: 'bg-slate-200 text-slate-600',
    }
  }

  if (props.voiceStatus === 'error') {
    return {
      label: messages.dock.voiceErrorBadge,
      detail: props.voiceErrorCode
        ? messages.errors.voice[props.voiceErrorCode]
        : null,
      badgeClass: 'bg-red-200 text-red-800',
    }
  }

  const reading = props.voiceReading
  if (reading?.keyword) {
    const localizedWord = voiceLexicon.displayKeywords[reading.keyword]
    return {
      label: messages.dock.voiceMatchedBadge(localizedWord, reading.latencyMs),
      detail: reading.rawTranscript,
      badgeClass: 'bg-emerald-200 text-emerald-800',
    }
  }

  if (reading?.rawTranscript) {
    return {
      label: messages.dock.voiceHeardBadge(reading.rawTranscript),
      detail: null,
      badgeClass: 'bg-amber-100 text-amber-800',
    }
  }

  if (props.voiceStatus === 'listening') {
    const speechLang = props.voiceSpeechLang || voiceLexicon.speechLang
    return {
      label: messages.dock.voiceListeningBadge(speechLang),
      detail: null,
      badgeClass: 'bg-sky-100 text-sky-800',
    }
  }

  return {
    label: messages.dock.voiceReadyBadge,
    detail: null,
    badgeClass: 'bg-slate-200 text-slate-700',
  }
}

/**
 * Self-contained Voice Control panel: Web Speech toggle, on-device model
 * availability/install trigger, browser version warning, mic meter, and
 * calibration subpanel.
 */
export function VoiceControlPanel({
  voiceAvailable,
  voiceEnabled,
  voiceStatus,
  voiceSpeechLang,
  voiceReading,
  voiceErrorCode,
  voiceUnavailableCode,
  voiceOnDeviceStatus,
  voiceProcessingLocally,
  browserInfo,
  micLevel,
  calibration,
  onVoiceEnabledChange,
  onInstallLocalPack,
  onStartCalibration,
  onSkipCalibrationWord,
  onCancelCalibration,
  onDismissCalibrationDone,
  onResetCalibration,
}: VoiceControlPanelProps) {
  const { messages, voiceLexicon } = useI18n()

  const voice = formatVoiceBadge(
    {
      voiceAvailable,
      voiceEnabled,
      voiceStatus,
      voiceSpeechLang,
      voiceReading,
      voiceErrorCode,
      voiceUnavailableCode,
    },
    messages,
    voiceLexicon,
  )

  const voiceUnavailableText = voiceUnavailableCode
    ? messages.errors.voiceUnavailable[voiceUnavailableCode]
    : undefined

  const voiceErrorText = voiceErrorCode
    ? messages.errors.voice[voiceErrorCode]
    : null

  const browserWarning = !voiceAvailable
    ? formatBrowserWarning(browserInfo, messages)
    : null

  const activeSpeechLang = voiceSpeechLang || voiceLexicon.speechLang
  const showInstallLocal =
    voiceAvailable &&
    (voiceOnDeviceStatus === 'downloadable' ||
      voiceOnDeviceStatus === 'downloading')

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={!voiceAvailable}
        title={voiceUnavailableText}
        onClick={() => onVoiceEnabledChange(!voiceEnabled)}
        className={`pixel-chip w-full cursor-pointer px-2 py-1.5 text-[10px] font-bold disabled:cursor-not-allowed disabled:opacity-60 ${
          voiceEnabled && voiceAvailable
            ? 'bg-emerald-600 text-white hover:bg-emerald-500'
            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
        }`}
      >
        {voiceAvailable
          ? voiceEnabled
            ? messages.dock.voiceToggleOn
            : messages.dock.voiceToggleOff
          : messages.dock.voiceToggleUnavailable}
      </button>

      <div className="flex items-center gap-1">
        <span
          title={voice.detail ?? undefined}
          className={`pixel-chip flex-1 truncate px-2 py-1 text-[10px] font-bold ${voice.badgeClass}`}
        >
          {voice.label}
        </span>
        {voiceAvailable && voiceProcessingLocally ? (
          <span className="pixel-chip shrink-0 bg-emerald-100 px-1.5 py-1 text-[9px] font-bold text-emerald-800 uppercase">
            {messages.dock.voiceLocalBadge}
          </span>
        ) : null}
      </div>

      {showInstallLocal ? (
        <button
          type="button"
          disabled={voiceOnDeviceStatus === 'downloading'}
          onClick={onInstallLocalPack}
          className="pixel-chip w-full cursor-pointer bg-sky-100 px-2 py-1 text-[10px] font-bold text-sky-900 hover:bg-sky-200 disabled:cursor-wait disabled:opacity-60"
        >
          {voiceOnDeviceStatus === 'downloading'
            ? messages.dock.voiceInstallingLocalButton
            : messages.dock.voiceInstallLocalButton(activeSpeechLang)}
        </button>
      ) : null}

      {browserWarning ? (
        <p className="pixel-chip bg-amber-50 px-2 py-1 text-[10px] leading-snug text-amber-900">
          {browserWarning}
        </p>
      ) : null}

      {voiceEnabled && voiceAvailable ? (
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-slate-500">
            {messages.dock.micLabel}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden bg-slate-200">
            <div
              className={`h-full transition-all duration-75 ${
                micLevel > 0.25 ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
              style={{ width: `${Math.round(micLevel * 100)}%` }}
            />
          </div>
        </div>
      ) : null}

      {voiceAvailable ? (
        <VoiceCalibrationPanel
          calibration={calibration}
          onStartCalibration={onStartCalibration}
          onSkipCalibrationWord={onSkipCalibrationWord}
          onCancelCalibration={onCancelCalibration}
          onDismissCalibrationDone={onDismissCalibrationDone}
          onResetCalibration={onResetCalibration}
        />
      ) : null}

      {voiceErrorText ? (
        <p className="pixel-chip bg-amber-100 px-2 py-1.5 text-[10px] leading-snug text-amber-900">
          {voiceErrorText}
        </p>
      ) : null}
    </div>
  )
}
