import { useEffect, useMemo, useRef } from 'react'
import { createBenchmarkCollector } from '#/modules/benchmark'
import type {
  BenchmarkCollector,
  BenchmarkEnvironmentInfo,
} from '#/modules/benchmark'
import type { MediaPipeDelegate } from '#/modules/pose'
import type { TrainControlTelemetrySink } from './use-train-control'

declare global {
  interface Window {
    __semaforBench?: {
      collector: BenchmarkCollector
      report: () => ReturnType<BenchmarkCollector['getReport']>
      markdown: () => string
    }
  }
}

function readBenchmarkQueryFlags(): {
  benchEnabled: boolean
  poseDelegate: MediaPipeDelegate | undefined
} {
  if (typeof window === 'undefined') {
    return { benchEnabled: false, poseDelegate: undefined }
  }
  const params = new URLSearchParams(window.location.search)
  const benchRaw = params.get('bench')?.toLowerCase()
  const benchEnabled = benchRaw === '1' || benchRaw === 'true'
  const delegateRaw = params.get('delegate')?.toLowerCase()
  const poseDelegate: MediaPipeDelegate | undefined =
    delegateRaw === 'cpu' ? 'CPU' : delegateRaw === 'gpu' ? 'GPU' : undefined
  return { benchEnabled, poseDelegate }
}

function readBenchmarkEnvironment(): BenchmarkEnvironmentInfo {
  if (typeof window === 'undefined') {
    return {
      userAgent: '',
      hardwareConcurrency: null,
      screenResolution: '0x0',
      viewportResolution: '0x0',
      devicePixelRatio: 1,
    }
  }
  return {
    userAgent: navigator.userAgent,
    hardwareConcurrency:
      typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : null,
    screenResolution: `${window.screen.width}x${window.screen.height}`,
    viewportResolution: `${window.innerWidth}x${window.innerHeight}`,
    devicePixelRatio: window.devicePixelRatio || 1,
  }
}

export interface UseBenchmarkResult {
  readonly collector: BenchmarkCollector | null
  readonly environment: BenchmarkEnvironmentInfo
  readonly poseDelegate: MediaPipeDelegate | undefined
  readonly onFrameRendered: ((nowMs: number) => void) | undefined
  readonly telemetry: TrainControlTelemetrySink | undefined
}

/**
 * Encapsulates opt-in `?bench=1` / `?delegate=cpu|gpu` benchmark wiring so
 * route components stay focused on layout and game orchestration.
 */
export function useBenchmark(): UseBenchmarkResult {
  const queryFlags = useMemo(() => readBenchmarkQueryFlags(), [])
  const collector = useMemo(
    () => (queryFlags.benchEnabled ? createBenchmarkCollector() : null),
    [queryFlags.benchEnabled],
  )
  const environment = useMemo(() => readBenchmarkEnvironment(), [])
  const pendingCommandStartsRef = useRef<Array<number>>([])

  useEffect(() => {
    if (!collector) return
    window.__semaforBench = {
      collector,
      report: () => collector.getReport(environment),
      markdown: () => collector.formatMarkdown(environment),
    }
    return () => {
      delete window.__semaforBench
    }
  }, [collector, environment])

  const onFrameRendered = useMemo<((nowMs: number) => void) | undefined>(
    () =>
      collector
        ? (renderedAtMs) => {
            collector.recordRenderFrame(renderedAtMs)
            const pending = pendingCommandStartsRef.current
            if (pending.length > 0) {
              for (const startMs of pending) {
                collector.recordCommandLatency(renderedAtMs - startMs)
              }
              pending.length = 0
            }
          }
        : undefined,
    [collector],
  )

  const telemetry = useMemo<TrainControlTelemetrySink | undefined>(
    () =>
      collector
        ? {
            onPoseFrame: ({ inferenceTimeMs, timestampMs, delegate }) => {
              collector.recordPoseInference(
                inferenceTimeMs,
                timestampMs,
                delegate,
              )
            },
            onVoiceMatch: ({ latencyMs, readingTimestampMs, isLocal }) => {
              collector.recordVoiceLatency(
                latencyMs,
                readingTimestampMs,
                isLocal,
              )
            },
            onCommandDispatched: ({ inputStartMs }) => {
              pendingCommandStartsRef.current.push(inputStartMs)
            },
          }
        : undefined,
    [collector],
  )

  return {
    collector,
    environment,
    poseDelegate: queryFlags.poseDelegate,
    onFrameRendered,
    telemetry,
  }
}
