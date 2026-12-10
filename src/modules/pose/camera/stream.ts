export interface WebcamConfig {
  readonly width: number
  readonly height: number
  readonly facingMode: 'user' | 'environment'
}

export const DEFAULT_WEBCAM_CONFIG: WebcamConfig = {
  width: 640,
  height: 480,
  facingMode: 'user',
}

export class CameraStreamError extends Error {
  readonly code: 'camera_unsupported'

  constructor(code: 'camera_unsupported') {
    super(code)
    this.name = 'CameraStreamError'
    this.code = code
  }
}

export async function startWebcamStream(
  video: HTMLVideoElement,
  overrides?: Partial<WebcamConfig>,
): Promise<MediaStream> {
  if (typeof navigator.mediaDevices === 'undefined') {
    throw new CameraStreamError('camera_unsupported')
  }

  const config: WebcamConfig = {
    ...DEFAULT_WEBCAM_CONFIG,
    ...overrides,
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      width: { ideal: config.width },
      height: { ideal: config.height },
      facingMode: config.facingMode,
    },
  })

  video.srcObject = stream
  video.playsInline = true
  video.muted = true

  await video.play()
  return stream
}

export function stopWebcamStream(
  video: HTMLVideoElement | null,
  stream: MediaStream | null,
): void {
  if (stream) {
    for (const track of stream.getTracks()) {
      track.stop()
    }
  }

  if (video) {
    video.pause()
    video.srcObject = null
  }
}
