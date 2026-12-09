import { useState } from 'react'
import type { VoiceCalibrationState } from '#/hooks/use-train-control'
import { COMMAND_RULE_BY_GESTURE } from '#/modules/control'
import type { GestureSource } from '#/modules/control'
import { SUPPORTED_LOCALES, useI18n } from '#/modules/i18n'
import type { TranslationCatalog, VoiceLexicon } from '#/modules/i18n'
import type { ArmElevation } from '#/modules/pose'
import type { SessionSnapshot } from '#/modules/session'

interface PoseCameraDockProps {
  readonly videoRef: React.RefObject<HTMLVideoElement | null>
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>
  readonly snapshot: SessionSnapshot
  readonly gestureSource: GestureSource
  readonly voiceEnabled: boolean
  readonly micLevel: number
  readonly calibration: VoiceCalibrationState
  readonly onGestureSourceChange: (source: GestureSource) => void
  readonly onVoiceEnabledChange: (enabled: boolean) => void
  readonly onStartPose: () => void
  readonly onStopPose: () => void
  readonly onStartCalibration: () => void
  readonly onSkipCalibrationWord: () => void
  readonly onCancelCalibration: () => void
  readonly onDismissCalibrationDone: () => void
  readonly onResetCalibration: () => void
}

function formatArmState(
  state: ArmElevation | undefined,
  messages: TranslationCatalog,
): string {
  switch (state) {
    case 'raised':
      return messages.arms.raised
    case 'lowered':
      return messages.arms.lowered
    case 'neutral':
      return messages.arms.neutral
    default:
      return messages.arms.undetected
  }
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

function formatVoiceBadge(
  snapshot: SessionSnapshot,
  voiceEnabled: boolean,
  messages: TranslationCatalog,
  voiceLexicon: VoiceLexicon,
): {
  label: string
  detail: string | null
  badgeClass: string
} {
  if (!snapshot.voiceAvailable) {
    return {
      label: messages.dock.voiceUnavailableBadge,
      detail: snapshot.voiceUnavailableCode
        ? messages.errors.voiceUnavailable[snapshot.voiceUnavailableCode]
        : null,
      badgeClass: 'bg-slate-200 text-slate-600',
    }
  }

  if (!voiceEnabled) {
    return {
      label: messages.dock.voiceOffBadge,
      detail: null,
      badgeClass: 'bg-slate-200 text-slate-600',
    }
  }

  if (snapshot.voiceStatus === 'error') {
    return {
      label: messages.dock.voiceErrorBadge,
      detail: snapshot.voiceErrorCode
        ? messages.errors.voice[snapshot.voiceErrorCode]
        : null,
      badgeClass: 'bg-red-200 text-red-800',
    }
  }

  const reading = snapshot.voiceReading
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

  if (snapshot.voiceStatus === 'listening') {
    const speechLang = snapshot.voiceSpeechLang || voiceLexicon.speechLang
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

export function PoseCameraDock({
  videoRef,
  canvasRef,
  snapshot,
  gestureSource,
  voiceEnabled,
  micLevel,
  calibration,
  onGestureSourceChange,
  onVoiceEnabledChange,
  onStartPose,
  onStopPose,
  onStartCalibration,
  onSkipCalibrationWord,
  onCancelCalibration,
  onDismissCalibrationDone,
  onResetCalibration,
}: PoseCameraDockProps) {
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
  const voice = formatVoiceBadge(snapshot, voiceEnabled, messages, voiceLexicon)
  const arms = snapshot.poseEvaluation?.arms
  const progressPercent = Math.round(snapshot.holdProgress * 100)

  const sessionErrorText = snapshot.errorCode
    ? snapshot.errorDetail
      ? `${messages.errors.session[snapshot.errorCode]} (${snapshot.errorDetail})`
      : messages.errors.session[snapshot.errorCode]
    : null

  const voiceErrorText = snapshot.voiceErrorCode
    ? messages.errors.voice[snapshot.voiceErrorCode]
    : null

  const voiceUnavailableText = snapshot.voiceUnavailableCode
    ? messages.errors.voiceUnavailable[snapshot.voiceUnavailableCode]
    : undefined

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

      {/* Always keep video/canvas mounted so Pose starts immediately on switch */}
      <div
        className={
          minimized || !isPoseMode
            ? 'pointer-events-none sr-only'
            : 'relative mt-2 aspect-[4/3] w-full overflow-hidden bg-slate-950'
        }
      >
        <video
          ref={videoRef}
          className="h-full w-full -scale-x-100 object-cover"
          playsInline
          muted
        />
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />

        {isPoseMode && snapshot.status === 'idle' ? (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/75 px-4 text-center">
            <p className="text-[11px] leading-snug text-slate-200">
              {messages.dock.cameraPausedHint}
            </p>
          </div>
        ) : null}
      </div>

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

          <button
            type="button"
            disabled={!snapshot.voiceAvailable}
            title={voiceUnavailableText}
            onClick={() => onVoiceEnabledChange(!voiceEnabled)}
            className={`pixel-chip w-full cursor-pointer px-2 py-1.5 text-[10px] font-bold disabled:cursor-not-allowed disabled:opacity-60 ${
              voiceEnabled && snapshot.voiceAvailable
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {snapshot.voiceAvailable
              ? voiceEnabled
                ? messages.dock.voiceToggleOn
                : messages.dock.voiceToggleOff
              : messages.dock.voiceToggleUnavailable}
          </button>

          <div className="flex flex-col gap-1">
            <span
              className={`pixel-chip truncate px-2 py-1 text-[10px] font-bold ${status.badgeClass}`}
            >
              {status.text}
            </span>
            <span
              title={voice.detail ?? undefined}
              className={`pixel-chip truncate px-2 py-1 text-[10px] font-bold ${voice.badgeClass}`}
            >
              {voice.label}
            </span>
          </div>

          {voiceEnabled && snapshot.voiceAvailable ? (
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

          {snapshot.voiceAvailable ? (
            calibration.phase === 'noise' ? (
              <div className="pixel-chip flex flex-col gap-1.5 bg-amber-50 p-2 text-[10px] text-amber-950">
                <p className="font-bold">{messages.calibration.noisePrompt}</p>
                <button
                  type="button"
                  onClick={onCancelCalibration}
                  className="pixel-chip self-end cursor-pointer bg-slate-200 px-2 py-0.5 font-bold text-slate-700 hover:bg-slate-300"
                >
                  {messages.calibration.cancelButton}
                </button>
              </div>
            ) : calibration.phase === 'word' && calibration.targetKeyword ? (
              <div className="pixel-chip flex flex-col gap-1.5 bg-sky-50 p-2 text-[10px] text-sky-950">
                <p className="font-bold">
                  {messages.calibration.wordPrompt(
                    calibration.stepIndex + 1,
                    calibration.totalSteps,
                    voiceLexicon.displayKeywords[calibration.targetKeyword],
                  )}
                </p>
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={onSkipCalibrationWord}
                    className="pixel-chip cursor-pointer bg-slate-200 px-2 py-0.5 font-bold text-slate-700 hover:bg-slate-300"
                  >
                    {messages.calibration.skipButton}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelCalibration}
                    className="pixel-chip cursor-pointer bg-slate-200 px-2 py-0.5 font-bold text-slate-700 hover:bg-slate-300"
                  >
                    {messages.calibration.cancelButton}
                  </button>
                </div>
              </div>
            ) : calibration.phase === 'done' && calibration.profile ? (
              <div className="pixel-chip flex flex-col gap-1 bg-emerald-50 p-2 text-[10px] text-emerald-950">
                <p className="font-bold">
                  {messages.calibration.savedSummary(
                    Object.keys(calibration.profile.customAliases).length,
                  )}
                </p>
                <p className="text-emerald-800">
                  {
                    messages.calibration.micHealth[
                      calibration.profile.micHealth
                    ]
                  }
                </p>
                <button
                  type="button"
                  onClick={onDismissCalibrationDone}
                  className="pixel-chip self-end cursor-pointer bg-emerald-600 px-2 py-0.5 font-bold text-white hover:bg-emerald-500"
                >
                  {messages.calibration.doneButton}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onStartCalibration}
                  className="pixel-chip flex-1 cursor-pointer bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                >
                  {calibration.profile
                    ? messages.calibration.activeProfileBadge(
                        Object.keys(calibration.profile.customAliases).length,
                      )
                    : messages.calibration.startButton}
                </button>
                {calibration.profile ? (
                  <button
                    type="button"
                    onClick={onResetCalibration}
                    className="pixel-chip cursor-pointer bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-200"
                  >
                    {messages.calibration.resetButton}
                  </button>
                ) : null}
              </div>
            )
          ) : null}

          {isPoseRunning ? (
            <>
              <div className="h-1.5 w-full overflow-hidden bg-slate-200">
                <div
                  className={`h-full transition-all duration-75 ${
                    progressPercent >= 100 ? 'bg-emerald-500' : 'bg-sky-500'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <div className="pixel-chip bg-slate-100 px-2 py-1 text-slate-700">
                  {messages.dock.leftArmLabel}:{' '}
                  <strong>{formatArmState(arms?.left, messages)}</strong>
                </div>
                <div className="pixel-chip bg-slate-100 px-2 py-1 text-slate-700">
                  {messages.dock.rightArmLabel}:{' '}
                  <strong>{formatArmState(arms?.right, messages)}</strong>
                </div>
              </div>
            </>
          ) : null}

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

          {voiceErrorText ? (
            <p className="pixel-chip bg-amber-100 px-2 py-1.5 text-[10px] leading-snug text-amber-900">
              {voiceErrorText}
            </p>
          ) : null}

          {isPoseMode ? (
            <div className="flex gap-1.5">
              {isPoseRunning ? (
                <button
                  type="button"
                  onClick={onStopPose}
                  className="pixel-chip w-full cursor-pointer bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-500 active:translate-x-0.5 active:translate-y-0.5"
                >
                  {messages.dock.pauseCameraButton}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isPoseLoading}
                  onClick={onStartPose}
                  className="pixel-chip w-full cursor-pointer bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 active:translate-x-0.5 active:translate-y-0.5"
                >
                  {isPoseLoading
                    ? messages.dock.loadingModel
                    : messages.dock.activateCameraButton}
                </button>
              )}
            </div>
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
