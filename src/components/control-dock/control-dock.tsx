import { useState } from 'react'
import type { VoiceCalibrationState } from '#/hooks/use-train-control'
import { COMMAND_RULE_BY_GESTURE } from '#/modules/control'
import type { GestureSource } from '#/modules/control'
import { SUPPORTED_LOCALES, useI18n } from '#/modules/i18n'
import type { TranslationCatalog, VoiceLexicon } from '#/modules/i18n'
import type { SessionSnapshot } from '#/modules/session'
import type { BrowserVersionInfo } from '#/modules/voice'
import { PoseCameraPanel } from './pose-camera-panel'
import { VoiceControlPanel } from './voice-control-panel'

export interface ControlDockProps {
  readonly videoRef: React.RefObject<HTMLVideoElement | null>
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>
  readonly snapshot: SessionSnapshot
  readonly browserInfo: BrowserVersionInfo
  readonly gestureSource: GestureSource
  readonly voiceEnabled: boolean
  readonly micLevel: number
  readonly calibration: VoiceCalibrationState
  readonly onGestureSourceChange: (source: GestureSource) => void
  readonly onVoiceEnabledChange: (enabled: boolean) => void
  readonly onInstallLocalVoicePack: () => void
  readonly onStartPose: () => void
  readonly onStopPose: () => void
  readonly onStartCalibration: () => void
  readonly onSkipCalibrationWord: () => void
  readonly onCancelCalibration: () => void
  readonly onDismissCalibrationDone: () => void
  readonly onResetCalibration: () => void
}

function formatControlCombo(
  gestureSource: GestureSource,
  voiceEnabled: boolean,
  messages: TranslationCatalog,
): string {
  if (gestureSource === 'pose') {
    return voiceEnabled
      ? messages.dock.comboPoseVoice
      : messages.dock.comboPoseOnly
  }
  return voiceEnabled
    ? messages.dock.comboKeyboardVoice
    : messages.dock.comboKeyboardOnly
}

function getGestureStatusLabel(
  snapshot: SessionSnapshot,
  gestureSource: GestureSource,
  voiceEnabled: boolean,
  messages: TranslationCatalog,
  voiceLexicon: VoiceLexicon,
): {
  text: string
  badgeClass: string
} {
  if (gestureSource === 'pose') {
    if (snapshot.status === 'idle') {
      return {
        text: messages.dock.statusCameraIdle,
        badgeClass: 'bg-slate-200 text-slate-700',
      }
    }
    if (snapshot.status === 'loading') {
      return {
        text: messages.dock.statusLoadingMediaPipe,
        badgeClass: 'bg-amber-200 text-amber-800',
      }
    }
    if (snapshot.status === 'error') {
      return {
        text: messages.dock.statusCameraFailed,
        badgeClass: 'bg-red-200 text-red-800',
      }
    }
  }

  const activeGesture = snapshot.stableGesture ?? snapshot.candidateGesture
  if (activeGesture) {
    const rule = COMMAND_RULE_BY_GESTURE[activeGesture]
    const commandLabel = messages.commands[activeGesture].label
    if (snapshot.decision.status === 'accepted') {
      return {
        text: commandLabel,
        badgeClass: 'bg-emerald-200 text-emerald-800',
      }
    }
    if (snapshot.decision.reason === 'mismatch') {
      return {
        text: messages.dock.statusMismatch(commandLabel),
        badgeClass: 'bg-red-200 text-red-800',
      }
    }
    const expectedSpoken = voiceLexicon.displayKeywords[rule.expectedVoice]
    return {
      text: messages.dock.statusSpeakPrompt(commandLabel, expectedSpoken),
      badgeClass: 'bg-amber-200 text-amber-800',
    }
  }

  if (gestureSource === 'keyboard') {
    return {
      text: voiceEnabled
        ? messages.dock.statusKeyboardVoiceReady
        : messages.dock.statusKeyboardReady,
      badgeClass: 'bg-slate-200 text-slate-700',
    }
  }

  if (snapshot.poseEvaluation?.reason === 'no_pose') {
    return {
      text: messages.dock.statusNoPose,
      badgeClass: 'bg-slate-200 text-slate-700',
    }
  }

  return {
    text: messages.dock.statusNeutralPose,
    badgeClass: 'bg-slate-200 text-slate-700',
  }
}

/**
 * Multimodal input control dock shell. Composes independent `PoseCameraPanel`
 * and `VoiceControlPanel` subcomponents with strict unidirectional props.
 */
export function ControlDock({
  videoRef,
  canvasRef,
  snapshot,
  browserInfo,
  gestureSource,
  voiceEnabled,
  micLevel,
  calibration,
  onGestureSourceChange,
  onVoiceEnabledChange,
  onInstallLocalVoicePack,
  onStartPose,
  onStopPose,
  onStartCalibration,
  onSkipCalibrationWord,
  onCancelCalibration,
  onDismissCalibrationDone,
  onResetCalibration,
}: ControlDockProps) {
  const { locale, setLocale, messages, voiceLexicon } = useI18n()
  const [minimized, setMinimized] = useState(false)

  const isPoseMode = gestureSource === 'pose'
  const isPoseRunning = isPoseMode && snapshot.status === 'running'
  const isPoseLoading = isPoseMode && snapshot.status === 'loading'
  const comboLabel = formatControlCombo(gestureSource, voiceEnabled, messages)
  const status = getGestureStatusLabel(
    snapshot,
    gestureSource,
    voiceEnabled,
    messages,
    voiceLexicon,
  )

  const sessionErrorText = snapshot.errorCode
    ? snapshot.errorDetail
      ? `${messages.errors.session[snapshot.errorCode]} (${snapshot.errorDetail})`
      : messages.errors.session[snapshot.errorCode]
    : null

  return (
    <aside className="pixel-card fixed right-4 bottom-4 z-30 w-72 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-pixel-head text-[9px] tracking-wider text-slate-500 uppercase">
          {messages.dock.title}
        </h2>

        <div className="flex items-center gap-1">
          {isPoseRunning ? (
            <span className="font-mono text-[10px] text-slate-500">
              {snapshot.inferenceTimeMs.toFixed(0)}ms
            </span>
          ) : null}

          <div className="flex items-center gap-0.5">
            {SUPPORTED_LOCALES.map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocale(loc)}
                className={`pixel-chip cursor-pointer px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                  locale === loc
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {loc}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setMinimized((prev) => !prev)}
            className="pixel-chip cursor-pointer bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
          >
            {minimized ? messages.dock.openButton : messages.dock.closeButton}
          </button>
        </div>
      </div>

      <PoseCameraPanel
        videoRef={videoRef}
        canvasRef={canvasRef}
        visible={!minimized}
        active={isPoseMode}
        status={snapshot.status}
        holdProgress={snapshot.holdProgress}
        poseEvaluation={snapshot.poseEvaluation}
        onStartPose={onStartPose}
        onStopPose={onStopPose}
      />

      {!minimized ? (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500">
              {messages.dock.gestureSourceLabel}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onGestureSourceChange('keyboard')}
                className={`pixel-chip cursor-pointer px-2 py-1.5 text-[10px] font-bold ${
                  !isPoseMode
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {messages.dock.keyboardOption}
              </button>
              <button
                type="button"
                disabled={isPoseLoading}
                onClick={() => onGestureSourceChange('pose')}
                className={`pixel-chip cursor-pointer px-2 py-1.5 text-[10px] font-bold disabled:opacity-50 ${
                  isPoseMode
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {isPoseLoading
                  ? messages.dock.loadingShort
                  : messages.dock.poseOption}
              </button>
            </div>
          </div>

          <span
            className={`pixel-chip truncate px-2 py-1 text-[10px] font-bold ${status.badgeClass}`}
          >
            {status.text}
          </span>

          <VoiceControlPanel
            voiceAvailable={snapshot.voiceAvailable}
            voiceEnabled={voiceEnabled}
            voiceStatus={snapshot.voiceStatus}
            voiceSpeechLang={snapshot.voiceSpeechLang}
            voiceReading={snapshot.voiceReading}
            voiceErrorCode={snapshot.voiceErrorCode}
            voiceUnavailableCode={snapshot.voiceUnavailableCode}
            voiceOnDeviceStatus={snapshot.voiceOnDeviceStatus}
            voiceProcessingLocally={snapshot.voiceProcessingLocally}
            browserInfo={browserInfo}
            micLevel={micLevel}
            calibration={calibration}
            onVoiceEnabledChange={onVoiceEnabledChange}
            onInstallLocalPack={onInstallLocalVoicePack}
            onStartCalibration={onStartCalibration}
            onSkipCalibrationWord={onSkipCalibrationWord}
            onCancelCalibration={onCancelCalibration}
            onDismissCalibrationDone={onDismissCalibrationDone}
            onResetCalibration={onResetCalibration}
          />

          {!isPoseMode && voiceEnabled ? (
            <p className="pixel-chip bg-sky-50 px-2 py-1.5 text-[10px] leading-snug text-sky-900">
              {messages.dock.keyboardVoiceHint}
            </p>
          ) : null}

          {sessionErrorText ? (
            <p className="pixel-chip bg-red-100 px-2 py-1.5 text-[10px] leading-snug text-red-800">
              {sessionErrorText}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="pixel-chip truncate bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
            {comboLabel}
          </span>
          <span
            className={`pixel-chip truncate px-2 py-0.5 text-[10px] font-bold ${status.badgeClass}`}
          >
            {status.text}
          </span>
        </div>
      )}
    </aside>
  )
}
