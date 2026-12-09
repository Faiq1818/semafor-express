import { useState } from 'react'
import { COMMAND_RULE_BY_GESTURE } from '#/modules/control'
import type { GestureSource } from '#/modules/control'
import type { ArmElevation } from '#/modules/pose'
import type { SessionSnapshot } from '#/modules/session'

interface PoseCameraDockProps {
  readonly videoRef: React.RefObject<HTMLVideoElement | null>
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>
  readonly snapshot: SessionSnapshot
  readonly gestureSource: GestureSource
  readonly voiceEnabled: boolean
  readonly micLevel: number
  readonly onGestureSourceChange: (source: GestureSource) => void
  readonly onVoiceEnabledChange: (enabled: boolean) => void
  readonly onStartPose: () => void
  readonly onStopPose: () => void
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

function formatControlCombo(
  gestureSource: GestureSource,
  voiceEnabled: boolean,
): string {
  if (gestureSource === 'pose') {
    return voiceEnabled ? 'Pose + Suara' : 'Pose Saja'
  }
  return voiceEnabled ? 'Keyboard (Hold) + Suara' : 'Keyboard Saja'
}

function getGestureStatusLabel(
  snapshot: SessionSnapshot,
  gestureSource: GestureSource,
  voiceEnabled: boolean,
): {
  text: string
  badgeClass: string
} {
  if (gestureSource === 'pose') {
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
    if (snapshot.decision.reason === 'mismatch') {
      return {
        text: `${rule.label} (suara tidak cocok)`,
        badgeClass: 'bg-red-200 text-red-800',
      }
    }
    return {
      text: `${rule.label} (ucap "${rule.expectedVoice}")`,
      badgeClass: 'bg-amber-200 text-amber-800',
    }
  }

  if (gestureSource === 'keyboard') {
    return {
      text: voiceEnabled
        ? 'Tahan [A/D/S/W] + ucapkan'
        : 'Siap menerima [A/D/S/W]',
      badgeClass: 'bg-slate-200 text-slate-700',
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

function formatVoiceBadge(
  snapshot: SessionSnapshot,
  voiceEnabled: boolean,
): {
  label: string
  detail: string | null
  badgeClass: string
} {
  if (!snapshot.voiceAvailable) {
    return {
      label: 'Suara: tidak tersedia (no-op)',
      detail: snapshot.voiceUnavailableReason,
      badgeClass: 'bg-slate-200 text-slate-600',
    }
  }

  if (!voiceEnabled) {
    return {
      label: 'Suara: nonaktif',
      detail: null,
      badgeClass: 'bg-slate-200 text-slate-600',
    }
  }

  if (snapshot.voiceStatus === 'error') {
    return {
      label: 'Suara: error',
      detail: snapshot.voiceErrorMessage,
      badgeClass: 'bg-red-200 text-red-800',
    }
  }

  const reading = snapshot.voiceReading
  if (reading?.keyword) {
    const latency =
      reading.latencyMs !== null ? ` (${reading.latencyMs}ms)` : ''
    return {
      label: `Suara: "${reading.keyword.toUpperCase()}"${latency}`,
      detail: reading.rawTranscript,
      badgeClass: 'bg-emerald-200 text-emerald-800',
    }
  }

  if (reading?.rawTranscript) {
    return {
      label: `Terdengar: "${reading.rawTranscript}"`,
      detail: null,
      badgeClass: 'bg-amber-100 text-amber-800',
    }
  }

  if (snapshot.voiceStatus === 'listening') {
    return {
      label: 'Suara: mendengarkan (id-ID)',
      detail: null,
      badgeClass: 'bg-sky-100 text-sky-800',
    }
  }

  return {
    label: 'Suara: siap',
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
  onGestureSourceChange,
  onVoiceEnabledChange,
  onStartPose,
  onStopPose,
}: PoseCameraDockProps) {
  const [minimized, setMinimized] = useState(false)
  const isPoseMode = gestureSource === 'pose'
  const isPoseRunning = isPoseMode && snapshot.status === 'running'
  const isPoseLoading = isPoseMode && snapshot.status === 'loading'
  const comboLabel = formatControlCombo(gestureSource, voiceEnabled)
  const status = getGestureStatusLabel(snapshot, gestureSource, voiceEnabled)
  const voice = formatVoiceBadge(snapshot, voiceEnabled)
  const arms = snapshot.poseEvaluation?.arms
  const progressPercent = Math.round(snapshot.holdProgress * 100)

  return (
    <aside className="pixel-card fixed right-4 bottom-4 z-30 w-72 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-pixel-head text-[9px] tracking-wider text-slate-500 uppercase">
          Kontrol Input
        </h2>

        <div className="flex items-center gap-1.5">
          {isPoseRunning ? (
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

      {/* Always keep video/canvas mounted so Pose starts immediately on switch */}
      <div
        className={
          minimized || !isPoseMode
            ? 'pointer-events-none sr-only'
            : 'mt-2 relative aspect-[4/3] w-full overflow-hidden bg-slate-950'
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
              Kamera dijeda. Klik Aktifkan Kamera untuk melanjutkan deteksi
              pose.
            </p>
          </div>
        ) : null}
      </div>

      {!minimized ? (
        <div className="mt-2 flex flex-col gap-2">
          {/* Mutually exclusive gesture source selector: Keyboard vs Pose */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500">
              Sumber Gestur (pilih satu):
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
                Keyboard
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
                {isPoseLoading ? 'Memuat...' : 'Pose Kamera'}
              </button>
            </div>
          </div>

          {/* Independent Voice toggle */}
          <button
            type="button"
            disabled={!snapshot.voiceAvailable}
            title={snapshot.voiceUnavailableReason ?? undefined}
            onClick={() => onVoiceEnabledChange(!voiceEnabled)}
            className={`pixel-chip w-full cursor-pointer px-2 py-1.5 text-[10px] font-bold disabled:cursor-not-allowed disabled:opacity-60 ${
              voiceEnabled && snapshot.voiceAvailable
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {snapshot.voiceAvailable
              ? voiceEnabled
                ? 'Suara (Web Speech): AKTIF'
                : 'Suara (Web Speech): NONAKTIF'
              : 'Suara: Tidak Tersedia (No-Op)'}
          </button>

          {/* Status badges */}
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
              <span className="text-[10px] font-bold text-slate-500">Mic</span>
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
                  Kiri: <strong>{formatArmState(arms?.left)}</strong>
                </div>
                <div className="pixel-chip bg-slate-100 px-2 py-1 text-slate-700">
                  Kanan: <strong>{formatArmState(arms?.right)}</strong>
                </div>
              </div>
            </>
          ) : null}

          {!isPoseMode && voiceEnabled ? (
            <p className="pixel-chip bg-sky-50 px-2 py-1.5 text-[10px] leading-snug text-sky-900">
              Simulasi suara aktif: tahan [A/D/S/W] lalu ucapkan kiri, kanan,
              stop, atau jalan.
            </p>
          ) : null}

          {snapshot.errorMessage ? (
            <p className="pixel-chip bg-red-100 px-2 py-1.5 text-[10px] leading-snug text-red-800">
              {snapshot.errorMessage}
            </p>
          ) : null}

          {snapshot.voiceErrorMessage ? (
            <p className="pixel-chip bg-amber-100 px-2 py-1.5 text-[10px] leading-snug text-amber-900">
              {snapshot.voiceErrorMessage}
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
                  Jeda Kamera
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isPoseLoading}
                  onClick={onStartPose}
                  className="pixel-chip w-full cursor-pointer bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 active:translate-x-0.5 active:translate-y-0.5"
                >
                  {isPoseLoading ? 'Memuat Model...' : 'Aktifkan Kamera'}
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
