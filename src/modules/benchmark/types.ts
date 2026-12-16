import type { GestureSource } from '../control'
import type { MediaPipeDelegate } from '../pose'

export type BenchmarkModeKey =
  'keyboard_only' | 'pose_only' | 'keyboard_voice' | 'pose_voice'

export type BenchmarkPhase = 'idle' | 'warmup' | 'recording' | 'done'

export interface BenchmarkMetricStats {
  readonly count: number
  readonly avg: number | null
  readonly min: number | null
  readonly max: number | null
  readonly p95: number | null
}

export interface BenchmarkFpsStats {
  readonly frameCount: number
  readonly avgFps: number | null
  readonly minWindowFps: number | null
  readonly p1LowFps: number | null
}

export interface BenchmarkModeMeta {
  readonly poseDelegate?: MediaPipeDelegate | null
  readonly voiceLocal?: boolean | null
}

export interface BenchmarkModeSummary {
  readonly mode: BenchmarkModeKey
  readonly durationSec: number
  readonly fps: BenchmarkFpsStats
  readonly poseInferenceMs: BenchmarkMetricStats
  readonly actualPoseFps: number | null
  readonly voiceLatencyMs: BenchmarkMetricStats
  readonly totalLatencyMs: BenchmarkMetricStats
  readonly poseDelegate: MediaPipeDelegate | null
  readonly voiceLocal: boolean | null
}

export interface BenchmarkEnvironmentInfo {
  readonly userAgent: string
  readonly hardwareConcurrency: number | null
  readonly screenResolution: string
  readonly viewportResolution: string
  readonly devicePixelRatio: number
}

export interface BenchmarkConfig {
  readonly warmupMs: number
  readonly targetDurationMs: number
  readonly windowMs: number
}

export interface BenchmarkCollectorSnapshot {
  readonly phase: BenchmarkPhase
  readonly activeMode: BenchmarkModeKey | null
  readonly warmupRemainingMs: number
  readonly elapsedRecordingMs: number
  readonly targetDurationMs: number
  readonly currentFps: number | null
  readonly summaries: Readonly<
    Record<BenchmarkModeKey, BenchmarkModeSummary | null>
  >
}

export interface BenchmarkReport {
  readonly generatedAt: string
  readonly environment: BenchmarkEnvironmentInfo | null
  readonly modes: Readonly<
    Record<BenchmarkModeKey, BenchmarkModeSummary | null>
  >
}

export const BENCHMARK_MODE_ORDER: ReadonlyArray<BenchmarkModeKey> = [
  'keyboard_only',
  'pose_only',
  'keyboard_voice',
  'pose_voice',
]

export const BENCHMARK_MODE_LABELS: Readonly<Record<BenchmarkModeKey, string>> =
  {
    keyboard_only: 'Keyboard Saja',
    pose_only: 'Pose Saja',
    keyboard_voice: 'Keyboard + Suara',
    pose_voice: 'Pose + Suara (Rule 5)',
  }

export function resolveBenchmarkModeKey(
  gestureSource: GestureSource,
  voiceEnabled: boolean,
): BenchmarkModeKey {
  if (gestureSource === 'pose') {
    return voiceEnabled ? 'pose_voice' : 'pose_only'
  }
  return voiceEnabled ? 'keyboard_voice' : 'keyboard_only'
}
