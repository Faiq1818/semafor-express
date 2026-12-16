import type { MediaPipeDelegate } from '../pose'
import { BENCHMARK_MODE_LABELS, BENCHMARK_MODE_ORDER } from './types'
import type {
  BenchmarkCollectorSnapshot,
  BenchmarkConfig,
  BenchmarkEnvironmentInfo,
  BenchmarkFpsStats,
  BenchmarkMetricStats,
  BenchmarkModeKey,
  BenchmarkModeMeta,
  BenchmarkModeSummary,
  BenchmarkPhase,
  BenchmarkReport,
} from './types'

export const DEFAULT_BENCHMARK_CONFIG: BenchmarkConfig = {
  warmupMs: 5000,
  targetDurationMs: 60000,
  windowMs: 1000,
}

const MAX_VALID_FRAME_DELTA_MS = 1000
const MAX_VALID_LATENCY_MS = 30000

interface ModeBucket {
  recordingStartedAtMs: number | null
  recordingEndedAtMs: number | null
  frameDeltasMs: Array<number>
  windowFpsSamples: Array<number>
  poseInferenceSamples: Array<number>
  voiceLatencySamples: Array<number>
  totalLatencySamples: Array<number>
  lastVoiceTimestampMs: number | null
  poseDelegate: MediaPipeDelegate | null
  voiceLocal: boolean | null
}

function createEmptyBucket(meta?: BenchmarkModeMeta): ModeBucket {
  return {
    recordingStartedAtMs: null,
    recordingEndedAtMs: null,
    frameDeltasMs: [],
    windowFpsSamples: [],
    poseInferenceSamples: [],
    voiceLatencySamples: [],
    totalLatencySamples: [],
    lastVoiceTimestampMs: null,
    poseDelegate: meta?.poseDelegate ?? null,
    voiceLocal: meta?.voiceLocal ?? null,
  }
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function computeMetricStats(
  samples: ReadonlyArray<number>,
): BenchmarkMetricStats {
  const count = samples.length
  if (count === 0) {
    return { count: 0, avg: null, min: null, max: null, p95: null }
  }

  let sum = 0
  let min = samples[0]
  let max = samples[0]
  for (let i = 0; i < count; i += 1) {
    const val = samples[i]
    sum += val
    if (val < min) min = val
    if (val > max) max = val
  }

  const sorted = [...samples].sort((a, b) => a - b)
  const p95Idx = Math.min(count - 1, Math.ceil(0.95 * count) - 1)

  return {
    count,
    avg: round1(sum / count),
    min: round1(min),
    max: round1(max),
    p95: round1(sorted[p95Idx]),
  }
}

export function computeFpsStats(
  frameDeltasMs: ReadonlyArray<number>,
  windowFpsSamples: ReadonlyArray<number>,
): BenchmarkFpsStats {
  const frameCount = frameDeltasMs.length
  if (frameCount === 0) {
    return {
      frameCount: 0,
      avgFps: null,
      minWindowFps: null,
      p1LowFps: null,
    }
  }

  let totalDeltaMs = 0
  for (let i = 0; i < frameCount; i += 1) {
    totalDeltaMs += frameDeltasMs[i]
  }
  const avgDeltaMs = totalDeltaMs / frameCount
  const avgFps = avgDeltaMs > 0 ? round1(1000 / avgDeltaMs) : null

  const minWindowFps =
    windowFpsSamples.length > 0 ? round1(Math.min(...windowFpsSamples)) : avgFps

  // 1% Low FPS = 1000 / mean(slowest 1% of frames, at least 1 frame)
  const sortedDesc = [...frameDeltasMs].sort((a, b) => b - a)
  const worstCount = Math.max(1, Math.ceil(frameCount * 0.01))
  let worstSum = 0
  for (let i = 0; i < worstCount; i += 1) {
    worstSum += sortedDesc[i]
  }
  const worstAvgMs = worstSum / worstCount
  const p1LowFps = worstAvgMs > 0 ? round1(1000 / worstAvgMs) : null

  return {
    frameCount,
    avgFps,
    minWindowFps,
    p1LowFps,
  }
}

function summarizeBucket(
  mode: BenchmarkModeKey,
  bucket: ModeBucket,
  nowMs: number,
): BenchmarkModeSummary {
  const endMs = bucket.recordingEndedAtMs ?? nowMs
  const durationMs =
    bucket.recordingStartedAtMs !== null
      ? Math.max(0, endMs - bucket.recordingStartedAtMs)
      : 0
  const durationSec = round1(durationMs / 1000)
  const poseStats = computeMetricStats(bucket.poseInferenceSamples)
  const actualPoseFps =
    durationMs > 0 && poseStats.count > 0
      ? round1((poseStats.count * 1000) / durationMs)
      : null

  return {
    mode,
    durationSec,
    fps: computeFpsStats(bucket.frameDeltasMs, bucket.windowFpsSamples),
    poseInferenceMs: poseStats,
    actualPoseFps,
    voiceLatencyMs: computeMetricStats(bucket.voiceLatencySamples),
    totalLatencyMs: computeMetricStats(bucket.totalLatencySamples),
    poseDelegate: bucket.poseDelegate,
    voiceLocal: bucket.voiceLocal,
  }
}

function formatNumberOrDash(value: number | null, suffix = ''): string {
  return value === null ? '-' : `${value.toFixed(1)}${suffix}`
}

function formatModeRowLabel(
  mode: BenchmarkModeKey,
  summary: BenchmarkModeSummary | null,
): string {
  const base = BENCHMARK_MODE_LABELS[mode]
  if (mode === 'pose_only') {
    const delegate = summary?.poseDelegate ?? 'GPU/CPU'
    return `${base} (${delegate})`
  }
  return base
}

export function formatBenchmarkMarkdownTable(report: BenchmarkReport): string {
  const lines: Array<string> = [
    '| Mode Operasi | FPS Arena (Avg / Min) | Inferensi Pose (ms) | Latensi Suara (ms) | Latensi Total (ms) |',
    '| :--- | :---: | :---: | :---: | :---: |',
  ]

  for (const mode of BENCHMARK_MODE_ORDER) {
    const summary = report.modes[mode]
    const label = formatModeRowLabel(mode, summary)
    if (!summary) {
      lines.push(`| ${label} | - | - | - | - |`)
      continue
    }

    const fpsCell =
      summary.fps.avgFps !== null && summary.fps.minWindowFps !== null
        ? `${summary.fps.avgFps.toFixed(1)} / ${summary.fps.minWindowFps.toFixed(1)}`
        : '-'
    const poseCell =
      mode === 'pose_only' || mode === 'pose_voice'
        ? formatNumberOrDash(summary.poseInferenceMs.avg)
        : '-'
    const voiceCell =
      mode === 'keyboard_voice' || mode === 'pose_voice'
        ? formatNumberOrDash(summary.voiceLatencyMs.avg)
        : '-'
    const totalCell = formatNumberOrDash(summary.totalLatencyMs.avg)

    lines.push(
      `| ${label} | ${fpsCell} | ${poseCell} | ${voiceCell} | ${totalCell} |`,
    )
  }

  lines.push('')
  lines.push('Detail statistik (P95, 1% Low FPS, N sampel):')
  for (const mode of BENCHMARK_MODE_ORDER) {
    const summary = report.modes[mode]
    if (!summary) continue
    const parts: Array<string> = [
      `durasi=${summary.durationSec.toFixed(1)}s`,
      `1%Low=${formatNumberOrDash(summary.fps.p1LowFps)} FPS`,
      `frames=${summary.fps.frameCount}`,
    ]
    if (summary.poseInferenceMs.count > 0) {
      parts.push(
        `poseP95=${formatNumberOrDash(summary.poseInferenceMs.p95)}ms`,
        `poseFPS=${formatNumberOrDash(summary.actualPoseFps)}`,
        `delegate=${summary.poseDelegate ?? 'unknown'}`,
      )
    }
    if (summary.voiceLatencyMs.count > 0) {
      parts.push(
        `voiceP95=${formatNumberOrDash(summary.voiceLatencyMs.p95)}ms (n=${summary.voiceLatencyMs.count}, ${summary.voiceLocal ? 'local' : 'cloud'})`,
      )
    }
    if (summary.totalLatencyMs.count > 0) {
      parts.push(
        `totalP95=${formatNumberOrDash(summary.totalLatencyMs.p95)}ms (n=${summary.totalLatencyMs.count})`,
      )
    }
    lines.push(`- **${BENCHMARK_MODE_LABELS[mode]}**: ${parts.join(', ')}`)
  }

  if (report.environment) {
    lines.push('')
    lines.push(
      `Perangkat uji: cores=${report.environment.hardwareConcurrency ?? '?'}, screen=${report.environment.screenResolution} @${report.environment.devicePixelRatio}x, viewport=${report.environment.viewportResolution}, UA=\`${report.environment.userAgent}\``,
    )
  }

  return lines.join('\n')
}

export interface BenchmarkCollector {
  setTargetDurationMs: (durationMs: number) => void
  startRun: (
    mode: BenchmarkModeKey,
    meta?: BenchmarkModeMeta,
    nowMs?: number,
  ) => void
  stopRun: (nowMs?: number) => void
  resetMode: (mode: BenchmarkModeKey) => void
  resetAll: () => void
  recordRenderFrame: (nowMs: number) => void
  recordPoseInference: (
    inferenceTimeMs: number,
    nowMs: number,
    delegate?: MediaPipeDelegate | null,
  ) => void
  recordVoiceLatency: (
    latencyMs: number,
    readingTimestampMs: number,
    isLocal: boolean,
  ) => void
  recordCommandLatency: (totalLatencyMs: number) => void
  getSnapshot: (nowMs?: number) => BenchmarkCollectorSnapshot
  getReport: (
    environment?: BenchmarkEnvironmentInfo | null,
    nowMs?: number,
  ) => BenchmarkReport
  formatMarkdown: (
    environment?: BenchmarkEnvironmentInfo | null,
    nowMs?: number,
  ) => string
}

export function createBenchmarkCollector(
  overrides?: Partial<BenchmarkConfig>,
  nowProvider: () => number = () => performance.now(),
): BenchmarkCollector {
  const config = {
    ...DEFAULT_BENCHMARK_CONFIG,
    ...overrides,
  }

  const buckets: Partial<Record<BenchmarkModeKey, ModeBucket>> = {}
  let phase: BenchmarkPhase = 'idle'
  let activeMode: BenchmarkModeKey | null = null
  let runStartedAtMs = 0
  let lastRenderAtMs: number | null = null
  let windowStartAtMs: number | null = null
  let windowFrameCount = 0
  let currentFps: number | null = null

  const getActiveBucket = (): ModeBucket | null => {
    if (!activeMode) return null
    return buckets[activeMode] ?? null
  }

  const transitionPhaseIfNeeded = (nowMs: number) => {
    const bucket = getActiveBucket()
    if (!bucket) return

    if (phase === 'warmup') {
      if (nowMs - runStartedAtMs >= config.warmupMs) {
        phase = 'recording'
        bucket.recordingStartedAtMs = nowMs
        lastRenderAtMs = nowMs
        windowStartAtMs = nowMs
        windowFrameCount = 0
      }
      return
    }

    if (
      phase === 'recording' &&
      bucket.recordingStartedAtMs !== null &&
      nowMs - bucket.recordingStartedAtMs >= config.targetDurationMs
    ) {
      // Flush partial last window if it contains at least half a window
      if (
        windowStartAtMs !== null &&
        windowFrameCount > 0 &&
        nowMs - windowStartAtMs >= config.windowMs * 0.5
      ) {
        const fps = (windowFrameCount * 1000) / (nowMs - windowStartAtMs)
        bucket.windowFpsSamples.push(fps)
        currentFps = round1(fps)
      }
      bucket.recordingEndedAtMs = nowMs
      phase = 'done'
    }
  }

  const buildSummaries = (
    nowMs: number,
  ): Readonly<Record<BenchmarkModeKey, BenchmarkModeSummary | null>> => ({
    keyboard_only: buckets.keyboard_only
      ? summarizeBucket('keyboard_only', buckets.keyboard_only, nowMs)
      : null,
    pose_only: buckets.pose_only
      ? summarizeBucket('pose_only', buckets.pose_only, nowMs)
      : null,
    keyboard_voice: buckets.keyboard_voice
      ? summarizeBucket('keyboard_voice', buckets.keyboard_voice, nowMs)
      : null,
    pose_voice: buckets.pose_voice
      ? summarizeBucket('pose_voice', buckets.pose_voice, nowMs)
      : null,
  })

  return {
    setTargetDurationMs(durationMs) {
      if (Number.isFinite(durationMs) && durationMs > 0) {
        config.targetDurationMs = durationMs
      }
    },

    startRun(mode, meta, nowMs = nowProvider()) {
      const bucket = createEmptyBucket(meta)
      buckets[mode] = bucket
      activeMode = mode
      runStartedAtMs = nowMs
      lastRenderAtMs = nowMs
      windowStartAtMs = nowMs
      windowFrameCount = 0
      currentFps = null

      if (config.warmupMs <= 0) {
        phase = 'recording'
        bucket.recordingStartedAtMs = nowMs
      } else {
        phase = 'warmup'
      }
    },

    stopRun(nowMs = nowProvider()) {
      const bucket = getActiveBucket()
      if (phase === 'recording' && bucket) {
        if (
          windowStartAtMs !== null &&
          windowFrameCount > 0 &&
          nowMs - windowStartAtMs >= config.windowMs * 0.5
        ) {
          const fps = (windowFrameCount * 1000) / (nowMs - windowStartAtMs)
          bucket.windowFpsSamples.push(fps)
          currentFps = round1(fps)
        }
        bucket.recordingEndedAtMs = nowMs
        phase = 'done'
        return
      }
      if (phase === 'warmup' && activeMode) {
        delete buckets[activeMode]
        phase = 'idle'
      }
    },

    resetMode(mode) {
      delete buckets[mode]
      if (activeMode === mode) {
        phase = 'idle'
        activeMode = null
        lastRenderAtMs = null
        windowStartAtMs = null
        windowFrameCount = 0
        currentFps = null
      }
    },

    resetAll() {
      for (const mode of BENCHMARK_MODE_ORDER) {
        delete buckets[mode]
      }
      phase = 'idle'
      activeMode = null
      lastRenderAtMs = null
      windowStartAtMs = null
      windowFrameCount = 0
      currentFps = null
    },

    recordRenderFrame(nowMs) {
      if (phase !== 'warmup' && phase !== 'recording') {
        return
      }

      transitionPhaseIfNeeded(nowMs)
      if (phase !== 'recording') {
        lastRenderAtMs = nowMs
        return
      }

      const bucket = getActiveBucket()
      if (!bucket) return

      if (lastRenderAtMs !== null) {
        const deltaMs = nowMs - lastRenderAtMs
        if (deltaMs > 0 && deltaMs <= MAX_VALID_FRAME_DELTA_MS) {
          bucket.frameDeltasMs.push(deltaMs)
        }
      }
      lastRenderAtMs = nowMs

      windowFrameCount += 1
      if (windowStartAtMs === null) {
        windowStartAtMs = nowMs
      } else if (nowMs - windowStartAtMs >= config.windowMs) {
        const fps = (windowFrameCount * 1000) / (nowMs - windowStartAtMs)
        bucket.windowFpsSamples.push(fps)
        currentFps = round1(fps)
        windowStartAtMs = nowMs
        windowFrameCount = 0
      }
    },

    recordPoseInference(inferenceTimeMs, nowMs, delegate) {
      if (phase !== 'warmup' && phase !== 'recording') {
        return
      }
      transitionPhaseIfNeeded(nowMs)
      if (phase !== 'recording') return

      const bucket = getActiveBucket()
      if (!bucket) return

      if (delegate !== undefined) {
        bucket.poseDelegate = delegate
      }
      if (Number.isFinite(inferenceTimeMs) && inferenceTimeMs >= 0) {
        bucket.poseInferenceSamples.push(inferenceTimeMs)
      }
    },

    recordVoiceLatency(latencyMs, readingTimestampMs, isLocal) {
      if (phase !== 'recording') return
      const bucket = getActiveBucket()
      if (!bucket) return

      bucket.voiceLocal = isLocal
      if (bucket.lastVoiceTimestampMs === readingTimestampMs) {
        return
      }
      bucket.lastVoiceTimestampMs = readingTimestampMs

      if (
        Number.isFinite(latencyMs) &&
        latencyMs >= 0 &&
        latencyMs <= MAX_VALID_LATENCY_MS
      ) {
        bucket.voiceLatencySamples.push(latencyMs)
      }
    },

    recordCommandLatency(totalLatencyMs) {
      if (phase !== 'recording') return
      const bucket = getActiveBucket()
      if (!bucket) return

      if (
        Number.isFinite(totalLatencyMs) &&
        totalLatencyMs >= 0 &&
        totalLatencyMs <= MAX_VALID_LATENCY_MS
      ) {
        bucket.totalLatencySamples.push(totalLatencyMs)
      }
    },

    getSnapshot(nowMs = nowProvider()) {
      transitionPhaseIfNeeded(nowMs)
      const bucket = getActiveBucket()

      const warmupRemainingMs =
        phase === 'warmup'
          ? Math.max(0, config.warmupMs - (nowMs - runStartedAtMs))
          : 0

      let elapsedRecordingMs = 0
      if (bucket && bucket.recordingStartedAtMs !== null) {
        const endMs = bucket.recordingEndedAtMs ?? nowMs
        elapsedRecordingMs = Math.min(
          config.targetDurationMs,
          Math.max(0, endMs - bucket.recordingStartedAtMs),
        )
      }

      return {
        phase,
        activeMode,
        warmupRemainingMs,
        elapsedRecordingMs,
        targetDurationMs: config.targetDurationMs,
        currentFps,
        summaries: buildSummaries(nowMs),
      }
    },

    getReport(environment = null, nowMs = nowProvider()) {
      transitionPhaseIfNeeded(nowMs)
      return {
        generatedAt: new Date().toISOString(),
        environment,
        modes: buildSummaries(nowMs),
      }
    },

    formatMarkdown(environment = null, nowMs = nowProvider()) {
      return formatBenchmarkMarkdownTable(this.getReport(environment, nowMs))
    },
  }
}
