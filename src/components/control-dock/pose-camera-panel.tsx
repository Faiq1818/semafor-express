import { useI18n } from '#/modules/i18n'
import type { TranslationCatalog } from '#/modules/i18n'
import type { ArmElevation, PoseEvaluation } from '#/modules/pose'
import type { SessionStatus } from '#/modules/session'

export interface PoseCameraPanelProps {
  readonly videoRef: React.RefObject<HTMLVideoElement | null>
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>
  readonly visible: boolean
  readonly active: boolean
  readonly status: SessionStatus
  readonly holdProgress: number
  readonly poseEvaluation: PoseEvaluation | null
  readonly onStartPose: () => void
  readonly onStopPose: () => void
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

/**
 * Self-contained Pose Camera viewport + arm telemetry + camera lifecycle button.
 * Keeps `<video>` and `<canvas>` mounted (visually hidden when inactive) so
 * MediaPipe can start immediately when switching to Pose mode.
 */
export function PoseCameraPanel({
  videoRef,
  canvasRef,
  visible,
  active,
  status,
  holdProgress,
  poseEvaluation,
  onStartPose,
  onStopPose,
}: PoseCameraPanelProps) {
  const { messages } = useI18n()
  const isRunning = active && status === 'running'
  const isLoading = active && status === 'loading'
  const arms = poseEvaluation?.arms
  const progressPercent = Math.round(holdProgress * 100)

  return (
    <>
      <div
        className={
          !visible || !active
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

        {active && status === 'idle' ? (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/75 px-4 text-center">
            <p className="text-[11px] leading-snug text-slate-200">
              {messages.dock.cameraPausedHint}
            </p>
          </div>
        ) : null}
      </div>

      {visible && isRunning ? (
        <div className="flex flex-col gap-2">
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
        </div>
      ) : null}

      {visible && active ? (
        <div className="flex gap-1.5">
          {isRunning ? (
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
              disabled={isLoading}
              onClick={onStartPose}
              className="pixel-chip w-full cursor-pointer bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 active:translate-x-0.5 active:translate-y-0.5"
            >
              {isLoading
                ? messages.dock.loadingModel
                : messages.dock.activateCameraButton}
            </button>
          )}
        </div>
      ) : null}
    </>
  )
}
