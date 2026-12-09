import { useCallback, useEffect, useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { PoseCameraDock } from '#/components/pose-dock'
import { GameEngine2D } from '#/game'
import type { GameSnapshot, LivePoseInput, SemaphoreCommand } from '#/game'
import { useTrainControl } from '#/hooks/use-train-control'

export const Route = createFileRoute('/')({ component: Home })

const INITIAL_SNAPSHOT: GameSnapshot = {
  state: 'IDLE',
  score: 0,
  clearedCount: 0,
  combo: 1,
  maxCombo: 1,
  wave: 1,
  lives: 3,
  switchDirection: 'LEFT',
  signalState: 'GO',
  lastEvent: null,
}

const COMMAND_ITEMS: ReadonlyArray<{
  cmd: SemaphoreCommand
  icon: string
  iconClass: string
  title: string
  hint: string
}> = [
  {
    cmd: 'LEFT',
    icon: '↖',
    iconClass: 'bg-sky-200 text-sky-700',
    title: 'KIRI -> Stasiun Biru',
    hint: 'Angkat tangan kiri · [A]',
  },
  {
    cmd: 'RIGHT',
    icon: '↗',
    iconClass: 'bg-amber-200 text-amber-700',
    title: 'KANAN -> Stasiun Kuning',
    hint: 'Angkat tangan kanan · [D]',
  },
  {
    cmd: 'STOP',
    icon: '▼',
    iconClass: 'bg-red-200 text-red-700',
    title: 'STOP',
    hint: 'Turunkan kedua tangan · [S]',
  },
  {
    cmd: 'GO',
    icon: '▲',
    iconClass: 'bg-emerald-200 text-emerald-700',
    title: 'JALAN',
    hint: 'Angkat kedua tangan · [W]',
  },
]

function PixelHeart({ filled }: { filled: boolean }) {
  return (
    <svg
      className="pixel-heart-shadow block"
      viewBox="0 0 9 8"
      width="24"
      height="22"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <path
        fill={filled ? '#ef4444' : 'rgba(255, 255, 255, 0.25)'}
        d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1V0z"
      />
      {filled ? <rect x="1" y="1" width="1" height="1" fill="#fca5a5" /> : null}
    </svg>
  )
}

function Home() {
  const containerRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<GameEngine2D | null>(null)
  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const engine = new GameEngine2D(container, {
      onStateChange: (next) => {
        setSnapshot(next)
      },
    })
    engineRef.current = engine
    engine.startRenderLoop()

    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  const handleStart = useCallback(() => {
    engineRef.current?.startNewGame()
  }, [])

  const handleCommand = useCallback((cmd: SemaphoreCommand) => {
    engineRef.current?.applyCommand(cmd)
  }, [])

  const handleLivePose = useCallback((input: LivePoseInput) => {
    engineRef.current?.setLivePose(input)
  }, [])

  const handleCameraStop = useCallback(() => {
    engineRef.current?.clearLivePose()
  }, [])

  const trainControl = useTrainControl({
    onLivePose: handleLivePose,
    onCommand: handleCommand,
    onCameraStop: handleCameraStop,
  })

  // Restart shortcut remains available across all control modes.
  // Direction keys (A/D/S/W) are managed exclusively by useTrainControl when
  // gestureSource === 'keyboard'.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'r') {
        handleStart()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleStart])

  const manualClickAllowed =
    trainControl.gestureSource === 'keyboard' && !trainControl.voiceEnabled

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-screen 2D Pixel Railway Canvas */}
      <div
        ref={containerRef}
        className="fixed inset-0 z-1"
        aria-label="Arena Rel Kereta 2D"
      />

      {/* Top HUD: Boxless Pixel Hearts (left) & Boxless Stats (right) */}
      <header className="pointer-events-none fixed top-4 right-5 left-5 z-10 flex items-start justify-between gap-4 select-none">
        <div className="flex items-center gap-2" aria-label="Nyawa">
          {[0, 1, 2].map((i) => (
            <PixelHeart key={i} filled={i < snapshot.lives} />
          ))}
        </div>

        <div className="flex items-start gap-7">
          <div className="flex flex-col items-end gap-1">
            <span className="pixel-text-shadow-sm text-[11px] font-bold tracking-wider text-white/80">
              SKOR
            </span>
            <strong className="font-pixel-head pixel-text-shadow text-lg leading-none text-white">
              {snapshot.score}
            </strong>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="pixel-text-shadow-sm text-[11px] font-bold tracking-wider text-white/80">
              COMBO
            </span>
            <strong className="font-pixel-head pixel-text-shadow text-lg leading-none text-yellow-300">
              x{snapshot.combo}
            </strong>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="pixel-text-shadow-sm text-[11px] font-bold tracking-wider text-white/80">
              WAVE
            </span>
            <strong className="font-pixel-head pixel-text-shadow text-lg leading-none text-white">
              {snapshot.wave}
            </strong>
          </div>
        </div>
      </header>

      {/* Bottom-Left Minimalist White Pixel Controls */}
      <aside className="pixel-card fixed bottom-4 left-4 z-10 hidden w-64 p-3.5 md:block">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="font-pixel-head text-[9px] tracking-wider text-slate-500 uppercase">
            Semafor & Tujuan
          </h2>
          {!manualClickAllowed ? (
            <span className="text-[9px] font-bold text-slate-400 uppercase">
              {trainControl.gestureSource === 'pose'
                ? 'Mode Pose'
                : 'Hold + Suara'}
            </span>
          ) : null}
        </div>

        <ul className="flex flex-col gap-1.5">
          {COMMAND_ITEMS.map((item) => {
            const active =
              (item.cmd === 'LEFT' && snapshot.switchDirection === 'LEFT') ||
              (item.cmd === 'RIGHT' && snapshot.switchDirection === 'RIGHT') ||
              (item.cmd === 'STOP' && snapshot.signalState === 'STOP') ||
              (item.cmd === 'GO' && snapshot.signalState === 'GO')

            return (
              <li key={item.cmd}>
                <button
                  type="button"
                  disabled={!manualClickAllowed}
                  onClick={() => handleCommand(item.cmd)}
                  className={`pixel-chip flex w-full items-center gap-2.5 px-2 py-1.5 text-left transition-transform disabled:cursor-default disabled:opacity-80 ${
                    manualClickAllowed
                      ? 'cursor-pointer active:translate-x-0.5 active:translate-y-0.5'
                      : ''
                  } ${
                    active
                      ? 'bg-sky-100 text-slate-900'
                      : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center text-xs font-bold ${item.iconClass}`}
                  >
                    {item.icon}
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-[11px] leading-tight font-bold">
                      {item.title}
                    </strong>
                    <small className="block text-[10px] text-slate-500">
                      {item.hint}
                    </small>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <div className="mt-2.5 flex gap-1.5">
          <button
            type="button"
            onClick={handleStart}
            className="pixel-chip cursor-pointer bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-900 hover:bg-slate-200 active:translate-x-0.5 active:translate-y-0.5"
          >
            Ulang [R]
          </button>
        </div>
      </aside>

      {/* Bottom-Right Pixel Control Dock (Keyboard / Pose + Voice toggle) */}
      <PoseCameraDock
        videoRef={trainControl.videoRef}
        canvasRef={trainControl.canvasRef}
        snapshot={trainControl.snapshot}
        gestureSource={trainControl.gestureSource}
        voiceEnabled={trainControl.voiceEnabled}
        micLevel={trainControl.micLevel}
        onGestureSourceChange={(source) => {
          void trainControl.setGestureSource(source)
        }}
        onVoiceEnabledChange={(enabled) => {
          void trainControl.setVoiceEnabled(enabled)
        }}
        onStartPose={() => {
          void trainControl.startPose()
        }}
        onStopPose={trainControl.stopPose}
      />

      {/* Start / Game Over Pixel White Modal */}
      {snapshot.state !== 'PLAYING' ? (
        <section className="fixed inset-0 z-20 grid place-items-center bg-slate-950/50 p-4">
          <div className="pixel-card w-full max-w-md px-6 py-7 text-center">
            <h2 className="font-pixel-head mb-3.5 text-sm leading-relaxed text-slate-900">
              {snapshot.state === 'GAME_OVER'
                ? 'Shift Selesai!'
                : 'Semafor Express'}
            </h2>
            <p className="mb-5 text-xs leading-relaxed text-slate-500">
              {snapshot.state === 'GAME_OVER'
                ? `Skor: ${snapshot.score} · Wave ${snapshot.wave} · ${snapshot.clearedCount} kereta selamat · Max Combo x${snapshot.maxCombo}.`
                : 'Arahkan Kereta Biru ke Kiri [A] dan Kereta Kuning ke Kanan [D]. Tahan dengan STOP [S] saat kereta merah melintas, lalu JALAN [W]. Pilih kombinasi Keyboard / Pose dan Suara di pojok kanan bawah.'}
            </p>
            <button
              type="button"
              onClick={handleStart}
              className="pixel-chip cursor-pointer bg-slate-900 px-5 py-3 text-xs font-bold text-white hover:bg-slate-800 active:translate-x-0.5 active:translate-y-0.5"
            >
              {snapshot.state === 'GAME_OVER' ? 'Main Lagi' : 'Mulai Bermain'}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  )
}
