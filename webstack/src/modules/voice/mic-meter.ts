export type MicLevelListener = (level: number) => void

export interface MicLevelMeter {
  start: (onLevel: MicLevelListener) => Promise<void>
  stop: () => void
}

const SAMPLE_INTERVAL_MS = 80
const RMS_GAIN = 4.5

/**
 * Lightweight browser microphone RMS level meter (0..1) using Web Audio API.
 * Fails silently to 0 when microphone access or AudioContext is unavailable
 * so it never interferes with Web Speech API or Pose tracking.
 */
export function createMicLevelMeter(): MicLevelMeter {
  let stream: MediaStream | null = null
  let audioCtx: AudioContext | null = null
  let timerId: ReturnType<typeof setInterval> | null = null

  const stop = () => {
    if (timerId !== null) {
      clearInterval(timerId)
      timerId = null
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop()
      }
      stream = null
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {})
      audioCtx = null
    }
  }

  return {
    async start(onLevel) {
      stop()

      if (
        typeof navigator === 'undefined' ||
        typeof navigator.mediaDevices === 'undefined' ||
        typeof AudioContext === 'undefined'
      ) {
        onLevel(0)
        return
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        })

        audioCtx = new AudioContext()
        const source = audioCtx.createMediaStreamSource(stream)
        const analyser = audioCtx.createAnalyser()
        analyser.fftSize = 256
        source.connect(analyser)

        const samples = new Uint8Array(analyser.fftSize)
        timerId = setInterval(() => {
          analyser.getByteTimeDomainData(samples)
          let sumSquares = 0
          for (const sample of samples) {
            const normalized = (sample - 128) / 128
            sumSquares += normalized * normalized
          }
          const rms = Math.sqrt(sumSquares / samples.length)
          onLevel(Math.min(1, rms * RMS_GAIN))
        }, SAMPLE_INTERVAL_MS)
      } catch {
        stop()
        onLevel(0)
      }
    },

    stop,
  }
}
