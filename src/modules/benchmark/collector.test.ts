import { describe, expect, it } from 'vitest'
import {
  computeFpsStats,
  computeMetricStats,
  createBenchmarkCollector,
  resolveBenchmarkModeKey,
} from './index'

describe('benchmark statistics helpers', () => {
  it('computes avg, min, max, and P95 accurately', () => {
    const samples = Array.from({ length: 20 }, (_, i) => (i + 1) * 10) // 10..200
    const stats = computeMetricStats(samples)

    expect(stats.count).toBe(20)
    expect(stats.avg).toBe(105)
    expect(stats.min).toBe(10)
    expect(stats.max).toBe(200)
    expect(stats.p95).toBe(190)
  })

  it('computes avg FPS, min window FPS, and 1% low FPS', () => {
    // 99 frames at 16ms (~62.5 FPS) + 1 slow frame at 50ms (20 FPS)
    const deltas = [...Array<number>(99).fill(16), 50]
    const windows = [60, 58, 61]
    const stats = computeFpsStats(deltas, windows)

    expect(stats.frameCount).toBe(100)
    expect(stats.avgFps).toBe(61.2)
    expect(stats.minWindowFps).toBe(58)
    expect(stats.p1LowFps).toBe(20)
  })

  it('maps gesture source and voice toggle to benchmark mode keys', () => {
    expect(resolveBenchmarkModeKey('keyboard', false)).toBe('keyboard_only')
    expect(resolveBenchmarkModeKey('pose', false)).toBe('pose_only')
    expect(resolveBenchmarkModeKey('keyboard', true)).toBe('keyboard_voice')
    expect(resolveBenchmarkModeKey('pose', true)).toBe('pose_voice')
  })
})

describe('createBenchmarkCollector', () => {
  it('ignores samples during warmup and transitions automatically to recording and done', () => {
    let now = 1000
    const collector = createBenchmarkCollector(
      { warmupMs: 2000, targetDurationMs: 3000, windowMs: 1000 },
      () => now,
    )

    collector.startRun('pose_only', { poseDelegate: 'GPU' }, now)
    expect(collector.getSnapshot(now).phase).toBe('warmup')

    // Samples during warmup should be ignored
    now = 2000
    collector.recordRenderFrame(now)
    collector.recordPoseInference(99, now, 'GPU')
    collector.recordCommandLatency(500)
    expect(collector.getSnapshot(now).summaries.pose_only?.fps.frameCount).toBe(
      0,
    )

    // Cross warmup boundary at t=3000
    now = 3000
    collector.recordRenderFrame(now)
    expect(collector.getSnapshot(now).phase).toBe('recording')

    // Feed 60 FPS frames for 3 seconds (t=3000..6000)
    for (let step = 1; step <= 180; step += 1) {
      now = 3000 + step * (1000 / 60)
      collector.recordRenderFrame(now)
      if (step % 4 === 0) {
        collector.recordPoseInference(12, now, 'GPU')
      }
    }
    collector.recordCommandLatency(240)

    // Cross target duration at t=6000 -> transitions to done
    now = 6020
    collector.recordRenderFrame(now)

    const snap = collector.getSnapshot(now)
    expect(snap.phase).toBe('done')

    const summary = snap.summaries.pose_only
    expect(summary).not.toBeNull()
    expect(summary?.fps.avgFps).toBeCloseTo(60, 0)
    expect(summary?.poseInferenceMs.avg).toBe(12)
    expect(summary?.poseDelegate).toBe('GPU')
  })

  it('deduplicates repeated voice readings with the same timestampMs', () => {
    let now = 0
    const collector = createBenchmarkCollector(
      { warmupMs: 0, targetDurationMs: 10000, windowMs: 1000 },
      () => now,
    )

    collector.startRun('pose_voice', { poseDelegate: 'CPU' }, now)
    collector.recordVoiceLatency(310, 500, true)
    collector.recordVoiceLatency(310, 500, true) // duplicate TTL reading
    collector.recordVoiceLatency(410, 1200, true)

    now = 2000
    collector.stopRun(now)

    const summary = collector.getSnapshot(now).summaries.pose_voice
    expect(summary?.voiceLatencyMs.count).toBe(2)
    expect(summary?.voiceLatencyMs.avg).toBe(360)
    expect(summary?.voiceLocal).toBe(true)
  })

  it('formats a Markdown table matching Tabel 2 structure', () => {
    let now = 0
    const collector = createBenchmarkCollector(
      { warmupMs: 0, targetDurationMs: 5000, windowMs: 1000 },
      () => now,
    )

    collector.startRun('keyboard_only', undefined, now)
    for (let i = 1; i <= 60; i += 1) {
      now = i * 16.67
      collector.recordRenderFrame(now)
    }
    collector.recordCommandLatency(12.4)
    collector.stopRun(now)

    const md = collector.formatMarkdown(null, now)
    expect(md).toContain('| Mode Operasi | FPS Arena (Avg / Min) |')
    expect(md).toContain('| Keyboard Saja | 60.0 /')
    expect(md).toContain('| 12.4 |')
  })
})
