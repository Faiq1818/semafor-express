import { useEffect, useState } from 'react'
import type { GameStatus } from '#/game'
import {
  BENCHMARK_MODE_LABELS,
  BENCHMARK_MODE_ORDER,
  resolveBenchmarkModeKey,
} from '#/modules/benchmark'
import type {
  BenchmarkCollector,
  BenchmarkCollectorSnapshot,
  BenchmarkEnvironmentInfo,
  BenchmarkModeKey,
} from '#/modules/benchmark'
import type { GestureSource } from '#/modules/control'
import type { PoseComputeDelegate } from '#/modules/pose'

export interface BenchmarkPanelProps {
  readonly collector: BenchmarkCollector
  readonly gestureSource: GestureSource
  readonly gameState: GameStatus
  readonly poseDelegate: PoseComputeDelegate | null
  readonly voiceEnabled: boolean
  readonly voiceProcessingLocally: boolean
  readonly environment: BenchmarkEnvironmentInfo
}

const DURATION_OPTIONS_SEC: ReadonlyArray<number> = [30, 60]

const SHORT_MODE_LABELS: Readonly<Record<BenchmarkModeKey, string>> = {
  keyboard_only: 'Keyboard',
  pose_only: 'Pose',
  keyboard_voice: 'Key+Voice',
  pose_voice: 'Pose+Voice',
}

function formatMs(value: number | null): string {
  return value === null ? '-' : `${value.toFixed(1)}`
}

export function BenchmarkPanel({
  collector,
  gestureSource,
  gameState,
  poseDelegate,
  voiceEnabled,
  voiceProcessingLocally,
  environment,
}: BenchmarkPanelProps) {
  const currentMode = resolveBenchmarkModeKey(gestureSource, voiceEnabled)
  const [minimized, setMinimized] = useState(false)
  const [durationSec, setDurationSec] = useState(60)
  const [copiedKind, setCopiedKind] = useState<'md' | 'json' | null>(null)
  const [benchSnap, setBenchSnap] = useState<BenchmarkCollectorSnapshot>(() =>
    collector.getSnapshot(),
  )

  // Prevent mixing samples across two different modes if switched mid-run.
  useEffect(() => {
    const snap = collector.getSnapshot()
    if (
      (snap.phase === 'warmup' || snap.phase === 'recording') &&
      snap.activeMode !== null &&
      snap.activeMode !== currentMode
    ) {
      collector.stopRun()
      setBenchSnap(collector.getSnapshot())
    }
  }, [collector, currentMode])

  useEffect(() => {
    const id = window.setInterval(() => {
      setBenchSnap(collector.getSnapshot())
    }, 250)
    return () => window.clearInterval(id)
  }, [collector])

  const isRunning =
    benchSnap.phase === 'warmup' || benchSnap.phase === 'recording'
  const progressPct =
    benchSnap.phase === 'recording' && benchSnap.targetDurationMs > 0
      ? Math.min(
          100,
          Math.round(
            (benchSnap.elapsedRecordingMs / benchSnap.targetDurationMs) * 100,
          ),
        )
      : benchSnap.phase === 'done'
        ? 100
        : 0

  const handleDurationChange = (sec: number) => {
    setDurationSec(sec)
    collector.setTargetDurationMs(sec * 1000)
    setBenchSnap(collector.getSnapshot())
  }

  const handleStart = () => {
    collector.setTargetDurationMs(durationSec * 1000)
    collector.startRun(currentMode, {
      poseDelegate,
      voiceLocal: voiceEnabled ? voiceProcessingLocally : null,
    })
    setBenchSnap(collector.getSnapshot())
  }

  const handleStop = () => {
    collector.stopRun()
    setBenchSnap(collector.getSnapshot())
  }

  const handleResetAll = () => {
    collector.resetAll()
    setBenchSnap(collector.getSnapshot())
  }

  const handleCopy = async (kind: 'md' | 'json') => {
    const payload =
      kind === 'md'
        ? collector.formatMarkdown(environment)
        : JSON.stringify(collector.getReport(environment), null, 2)
    try {
      await navigator.clipboard.writeText(payload)
      setCopiedKind(kind)
      window.setTimeout(() => setCopiedKind(null), 1500)
    } catch {
      console.info(`[Semafor Benchmark ${kind.toUpperCase()}]\n${payload}`)
    }
  }

  const phaseBadge = (() => {
    switch (benchSnap.phase) {
      case 'warmup':
        return {
          label: `WARM-UP ${(benchSnap.warmupRemainingMs / 1000).toFixed(1)}s`,
          cls: 'bg-amber-200 text-amber-900',
        }
      case 'recording':
        return {
          label: `REC ${(benchSnap.elapsedRecordingMs / 1000).toFixed(1)}s / ${(benchSnap.targetDurationMs / 1000).toFixed(0)}s`,
          cls: 'bg-red-200 text-red-900',
        }
      case 'done':
        return {
          label: 'SELESAI',
          cls: 'bg-emerald-200 text-emerald-900',
        }
      default:
        return {
          label: 'SIAP',
          cls: 'bg-slate-200 text-slate-700',
        }
    }
  })()

  return (
    <aside className="pixel-card fixed top-14 left-4 z-30 w-80 p-3 text-slate-900">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="font-pixel-head text-[9px] tracking-wider text-slate-600 uppercase">
            BENCHMARK
          </h2>
          <span
            className={`pixel-chip px-1.5 py-0.5 text-[9px] font-bold ${phaseBadge.cls}`}
          >
            {phaseBadge.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMinimized((prev) => !prev)}
          className="pixel-chip cursor-pointer bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
        >
          {minimized ? '+' : '-'}
        </button>
      </div>

      {!minimized ? (
        <div className="mt-2 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
            <span className="pixel-chip bg-slate-100 px-1.5 py-0.5 font-bold text-slate-800">
              Mode: {BENCHMARK_MODE_LABELS[currentMode]}
            </span>
            <div className="flex items-center gap-1">
              <span className="pixel-chip bg-sky-100 px-1.5 py-0.5 font-mono font-bold text-sky-900">
                {poseDelegate ?? 'NO-POSE'}
              </span>
              <span className="pixel-chip bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-700">
                {voiceEnabled
                  ? voiceProcessingLocally
                    ? 'VOICE:LOCAL'
                    : 'VOICE:CLOUD'
                  : 'VOICE:OFF'}
              </span>
            </div>
          </div>

          {gameState !== 'PLAYING' ? (
            <p className="pixel-chip bg-amber-50 px-2 py-1 text-[10px] leading-snug text-amber-900">
              Mulai gim (PLAYING) sebelum menekan Start agar beban kereta &
              partikel seragam.
            </p>
          ) : null}

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1">
              {DURATION_OPTIONS_SEC.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={isRunning}
                  onClick={() => handleDurationChange(sec)}
                  className={`pixel-chip cursor-pointer px-1.5 py-1 text-[10px] font-bold disabled:opacity-50 ${
                    durationSec === sec
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>

            {isRunning ? (
              <button
                type="button"
                onClick={handleStop}
                className="pixel-chip flex-1 cursor-pointer bg-red-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-500"
              >
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStart}
                className="pixel-chip flex-1 cursor-pointer bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-500"
              >
                Start ({durationSec}s + 5s warm-up)
              </button>
            )}

            <button
              type="button"
              disabled={isRunning}
              onClick={handleResetAll}
              className="pixel-chip cursor-pointer bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
            >
              Reset
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden bg-slate-200">
              <div
                className={`h-full transition-all duration-150 ${
                  benchSnap.phase === 'warmup'
                    ? 'bg-amber-400'
                    : benchSnap.phase === 'done'
                      ? 'bg-emerald-500'
                      : 'bg-sky-500'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono text-[10px] font-bold text-slate-700">
              {benchSnap.currentFps !== null
                ? `${benchSnap.currentFps.toFixed(1)} FPS`
                : '-- FPS'}
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 bg-slate-50">
            <table className="w-full border-collapse text-left font-mono text-[9px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-600">
                  <th className="px-1.5 py-1 align-bottom">Mode</th>
                  <th className="px-1 py-1 text-right">
                    FPS
                    <span className="block text-[8px] font-normal text-slate-400">
                      avg/min
                    </span>
                  </th>
                  <th className="px-1 py-1 text-right">
                    Pose
                    <span className="block text-[8px] font-normal text-slate-400">
                      (ms)
                    </span>
                  </th>
                  <th className="px-1 py-1 text-right">
                    Voice
                    <span className="block text-[8px] font-normal text-slate-400">
                      (ms)
                    </span>
                  </th>
                  <th className="px-1 py-1 text-right">
                    Total
                    <span className="block text-[8px] font-normal text-slate-400">
                      (ms)
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {BENCHMARK_MODE_ORDER.map((mode) => {
                  const s = benchSnap.summaries[mode]
                  const isCurrent = mode === currentMode
                  return (
                    <tr
                      key={mode}
                      className={`border-b border-slate-200/70 last:border-b-0 ${
                        isCurrent ? 'bg-sky-50/80 font-bold' : ''
                      }`}
                    >
                      <td className="px-1.5 py-1 text-slate-800">
                        {SHORT_MODE_LABELS[mode]}
                      </td>
                      <td className="px-1 py-1 text-right">
                        {s?.fps.avgFps !== null &&
                        s?.fps.avgFps !== undefined &&
                        s.fps.minWindowFps !== null
                          ? `${s.fps.avgFps.toFixed(0)}/${s.fps.minWindowFps.toFixed(0)}`
                          : '-'}
                      </td>
                      <td className="px-1 py-1 text-right">
                        {formatMs(s?.poseInferenceMs.avg ?? null)}
                      </td>
                      <td className="px-1 py-1 text-right">
                        {formatMs(s?.voiceLatencyMs.avg ?? null)}
                      </td>
                      <td className="px-1 py-1 text-right">
                        {formatMs(s?.totalLatencyMs.avg ?? null)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                void handleCopy('md')
              }}
              className="pixel-chip cursor-pointer bg-slate-900 px-2 py-1 text-[10px] font-bold text-white hover:bg-slate-800"
            >
              {copiedKind === 'md' ? 'Copied MD!' : 'Copy Tabel 2 (MD)'}
            </button>
            <button
              type="button"
              onClick={() => {
                void handleCopy('json')
              }}
              className="pixel-chip cursor-pointer bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-800 hover:bg-slate-200"
            >
              {copiedKind === 'json' ? 'Copied JSON!' : 'Copy JSON'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-600">
          <span>{SHORT_MODE_LABELS[currentMode]}</span>
          <span>
            {benchSnap.currentFps !== null
              ? `${benchSnap.currentFps.toFixed(1)} FPS`
              : '-- FPS'}
          </span>
        </div>
      )}
    </aside>
  )
}
