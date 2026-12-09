import { useState } from 'react'
import { COMMAND_RULE_BY_GESTURE } from '#/modules/control'
import type { ValidationMode } from '#/modules/control'
import type { ArmElevation } from '#/modules/pose'
import type { SessionSnapshot } from '#/modules/session'

interface PoseCameraDockProps {
  readonly videoRef: React.RefObject<HTMLVideoElement | null>
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>
  readonly snapshot: SessionSnapshot
  readonly onStart: () => void
  readonly onStop: () => void
  readonly onValidationModeChange: (mode: ValidationMode) => void
}

function formatArmState(state: ArmElevation | undefined): string {
  switch (state) {
    case 'raised':
      return 'NAIK'
    case 'lowered':
      return 'TURUN'
    case 'neutral':
      return 'NETRAL'
    default:
      return '-'
  }
}

function getPoseStatusLabel(snapshot: SessionSnapshot): {
  text: string
  badgeClass: string
} {
  if (snapshot.status === 'idle') {
    return {
      text: 'Kamera nonaktif',
      badgeClass: 'bg-slate-200 text-slate-700',
    }
  }
  if (snapshot.status === 'loading') {
    return {
      text: 'Memuat MediaPipe...',
      badgeClass: 'bg-amber-200 text-amber-800',
    }
  }
  if (snapshot.status === 'error') {
    return {
      text: 'Kamera gagal',
      badgeClass: 'bg-red-200 text-red-800',
    }
  }

  const activeGesture = snapshot.stableGesture ?? snapshot.candidateGesture
  if (activeGesture) {
    const rule = COMMAND_RULE_BY_GESTURE[activeGesture]
    if (snapshot.decision.status === 'accepted') {
      return {
        text: rule.label,
        badgeClass: 'bg-emerald-200 text-emerald-800',
      }
    }
    return {
      text: `${rule.label} (menunggu suara)`,
      badgeClass: 'bg-amber-200 text-amber-800',
    }
  }

  if (snapshot.poseEvaluation?.reason === 'no_pose') {
    return {
      text: 'Tubuh belum terlihat',
      badgeClass: 'bg-slate-200 text-slate-700',
    }
  }

  return {
    text: 'Posisi netral',
    badgeClass: 'bg-slate-200 text-slate-700',
  }
}

export function PoseCameraDock({
  videoRef,
  canvasRef,
  snapshot,
  onStart,
  onStop,
  onValidationModeChange,
}: PoseCameraDockProps) {
  const [minimized, setMinimized] = useState(false)
  const isRunning = snapshot.status === 'running'
  const isLoading = snapshot.status === 'loading'
  const status = getPoseStatusLabel(snapshot)
  const arms = snapshot.poseEvaluation?.arms
  const progressPercent = Math.round(snapshot.holdProgress * 100)

  return (
    <aside className="pixel-card fixed right-4 bottom-4 z-30 w-72 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-pixel-head text-[9px] tracking-wider text-slate-500 uppercase">
          Kamera Pose
        </h2>

        <div className="flex items-center gap-1.5">
          {isRunning ? (
            <span className="font-mono text-[10px] text-slate-500">
              {snapshot.inferenceTimeMs.toFixed(0)}ms
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => setMinimized((prev) => !prev)}
            className="pixel-chip cursor-pointer bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
          >
            {minimized ? 'Buka' : 'Tutup'}
          </button>
        </div>
      </div>

      {/* Keep video/canvas mounted even when minimized so tracking continues uninterrupted */}
      <div
        className={
          minimized ? 'pointer-events-none sr-only' : 'mt-2 flex flex-col gap-2'
        }
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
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

          {snapshot.status === 'idle' ? (
            <div className="absolute inset-0 grid place-items-center bg-slate-950/75 px-4 text-center">
              <p className="text-[11px] leading-snug text-slate-200">
                Aktifkan kamera untuk mengendalikan signalman dengan pose tubuh.
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span
            className={`pixel-chip truncate px-2 py-1 text-[10px] font-bold ${status.badgeClass}`}
          >
            {status.text}
          </span>
          <span className="text-[10px] font-bold text-slate-500">
            Suara: {snapshot.voiceAdapterKind}
          </span>
        </div>

        {isRunning ? (
          <div className="h-1.5 w-full overflow-hidden bg-slate-200">
            <div
              className={`h-full transition-all duration-75 ${
                progressPercent >= 100 ? 'bg-emerald-500' : 'bg-sky-500'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <div className="pixel-chip bg-slate-100 px-2 py-1 text-slate-700">
            Kiri: <strong>{formatArmState(arms?.left)}</strong>
          </div>
          <div className="pixel-chip bg-slate-100 px-2 py-1 text-slate-700">
            Kanan: <strong>{formatArmState(arms?.right)}</strong>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onValidationModeChange('pose_only')}
            className={`pixel-chip flex-1 cursor-pointer px-2 py-1 text-[10px] font-bold ${
              snapshot.validationMode === 'pose_only'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Pose Saja
          </button>
          <button
            type="button"
            onClick={() => onValidationModeChange('strict')}
            className={`pixel-chip flex-1 cursor-pointer px-2 py-1 text-[10px] font-bold ${
              snapshot.validationMode === 'strict'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Pose + Suara
          </button>
        </div>

        {snapshot.errorMessage ? (
          <p className="pixel-chip bg-red-100 px-2 py-1.5 text-[10px] leading-snug text-red-800">
            {snapshot.errorMessage}
          </p>
        ) : null}

        <div className="flex gap-1.5">
          {isRunning ? (
            <button
              type="button"
              onClick={onStop}
              className="pixel-chip w-full cursor-pointer bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-500 active:translate-x-0.5 active:translate-y-0.5"
            >
              Matikan Kamera
            </button>
          ) : (
            <button
              type="button"
              disabled={isLoading}
              onClick={onStart}
              className="pixel-chip w-full cursor-pointer bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 active:translate-x-0.5 active:translate-y-0.5"
            >
              {isLoading ? 'Memuat Model...' : 'Aktifkan Kamera'}
            </button>
          )}
        </div>
      </div>

      {minimized ? (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span
            className={`pixel-chip truncate px-2 py-0.5 text-[10px] font-bold ${status.badgeClass}`}
          >
            {status.text}
          </span>
          {isRunning ? (
            <button
              type="button"
              onClick={onStop}
              className="pixel-chip cursor-pointer bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white"
            >
              Stop
            </button>
          ) : (
            <button
              type="button"
              disabled={isLoading}
              onClick={onStart}
              className="pixel-chip cursor-pointer bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white"
            >
              Mulai
            </button>
          )}
        </div>
      ) : null}
    </aside>
  )
}
