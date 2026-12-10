import type { VoiceCalibrationState } from '#/hooks/use-train-control'
import { useI18n } from '#/modules/i18n'

export interface VoiceCalibrationPanelProps {
  readonly calibration: VoiceCalibrationState
  readonly onStartCalibration: () => void
  readonly onSkipCalibrationWord: () => void
  readonly onCancelCalibration: () => void
  readonly onDismissCalibrationDone: () => void
  readonly onResetCalibration: () => void
}

/**
 * Self-contained 2-step voice calibration UI (noise floor + spoken aliases).
 */
export function VoiceCalibrationPanel({
  calibration,
  onStartCalibration,
  onSkipCalibrationWord,
  onCancelCalibration,
  onDismissCalibrationDone,
  onResetCalibration,
}: VoiceCalibrationPanelProps) {
  const { messages, voiceLexicon } = useI18n()

  if (calibration.phase === 'noise') {
    return (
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
    )
  }

  if (calibration.phase === 'word' && calibration.targetKeyword) {
    return (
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
    )
  }

  if (calibration.phase === 'done' && calibration.profile) {
    return (
      <div className="pixel-chip flex flex-col gap-1 bg-emerald-50 p-2 text-[10px] text-emerald-950">
        <p className="font-bold">
          {messages.calibration.savedSummary(
            Object.keys(calibration.profile.customAliases).length,
          )}
        </p>
        <p className="text-emerald-800">
          {messages.calibration.micHealth[calibration.profile.micHealth]}
        </p>
        <button
          type="button"
          onClick={onDismissCalibrationDone}
          className="pixel-chip self-end cursor-pointer bg-emerald-600 px-2 py-0.5 font-bold text-white hover:bg-emerald-500"
        >
          {messages.calibration.doneButton}
        </button>
      </div>
    )
  }

  return (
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
}
