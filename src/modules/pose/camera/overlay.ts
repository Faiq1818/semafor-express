import type { CommandDecision, GestureIntent } from '../../control'
import { POSE_LANDMARK, UPPER_BODY_CONNECTIONS } from '../domain'
import type {
  ArmElevation,
  NormalizedLandmark,
  PoseEvaluation,
  PoseFrame,
} from '../domain'

const MIN_DRAW_VISIBILITY = 0.4

const UPPER_BODY_POINTS: readonly number[] = [
  POSE_LANDMARK.LEFT_SHOULDER,
  POSE_LANDMARK.RIGHT_SHOULDER,
  POSE_LANDMARK.LEFT_ELBOW,
  POSE_LANDMARK.RIGHT_ELBOW,
  POSE_LANDMARK.LEFT_WRIST,
  POSE_LANDMARK.RIGHT_WRIST,
  POSE_LANDMARK.LEFT_HIP,
  POSE_LANDMARK.RIGHT_HIP,
]

function colorForGesture(gesture: GestureIntent): string {
  switch (gesture) {
    case 'turn_left':
      return '#38bdf8'
    case 'turn_right':
      return '#f59e0b'
    case 'stop':
      return '#ef4444'
    case 'start':
      return '#22c55e'
  }
}

function colorForArm(
  state: ArmElevation,
  decision: CommandDecision | null,
): string {
  if (decision?.status === 'accepted') {
    return colorForGesture(decision.gesture)
  }
  if (decision?.reason === 'mismatch') {
    return '#ef4444'
  }

  switch (state) {
    case 'raised':
      return '#22c55e'
    case 'lowered':
      return '#38bdf8'
    case 'neutral':
      return '#f59e0b'
    case 'undetected':
      return '#94a3b8'
  }
}

function isDrawable(landmark: NormalizedLandmark | undefined): boolean {
  if (!landmark) {
    return false
  }
  return (landmark.visibility ?? 1) >= MIN_DRAW_VISIBILITY
}

function drawConnections(
  ctx: CanvasRenderingContext2D,
  landmarks: readonly NormalizedLandmark[],
  connections: readonly (readonly [number, number])[],
  width: number,
  height: number,
  strokeStyle: string,
  lineWidth: number,
): void {
  ctx.strokeStyle = strokeStyle
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'

  ctx.beginPath()
  for (const [startIdx, endIdx] of connections) {
    const start = landmarks[startIdx]
    const end = landmarks[endIdx]
    if (!isDrawable(start) || !isDrawable(end)) {
      continue
    }
    ctx.moveTo(start.x * width, start.y * height)
    ctx.lineTo(end.x * width, end.y * height)
  }
  ctx.stroke()
}

export function clearPoseOverlay(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height)
}

export function drawPoseOverlay(
  canvas: HTMLCanvasElement,
  pose: PoseFrame | null,
  evaluation: PoseEvaluation | null,
  decision: CommandDecision | null = null,
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return
  }

  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)

  if (!pose) {
    return
  }

  const landmarks = pose.landmarks
  const torsoColor =
    decision?.status === 'accepted'
      ? colorForGesture(decision.gesture)
      : 'rgba(226, 232, 240, 0.85)'

  drawConnections(
    ctx,
    landmarks,
    UPPER_BODY_CONNECTIONS,
    width,
    height,
    torsoColor,
    3,
  )

  if (evaluation) {
    drawConnections(
      ctx,
      landmarks,
      [
        [POSE_LANDMARK.LEFT_SHOULDER, POSE_LANDMARK.LEFT_ELBOW],
        [POSE_LANDMARK.LEFT_ELBOW, POSE_LANDMARK.LEFT_WRIST],
      ],
      width,
      height,
      colorForArm(evaluation.arms.left, decision),
      4,
    )
    drawConnections(
      ctx,
      landmarks,
      [
        [POSE_LANDMARK.RIGHT_SHOULDER, POSE_LANDMARK.RIGHT_ELBOW],
        [POSE_LANDMARK.RIGHT_ELBOW, POSE_LANDMARK.RIGHT_WRIST],
      ],
      width,
      height,
      colorForArm(evaluation.arms.right, decision),
      4,
    )
  }

  const pointFill =
    decision?.status === 'accepted'
      ? colorForGesture(decision.gesture)
      : '#0f172a'

  for (const idx of UPPER_BODY_POINTS) {
    const point = landmarks[idx]
    if (!isDrawable(point)) {
      continue
    }
    ctx.beginPath()
    ctx.arc(point.x * width, point.y * height, 5, 0, Math.PI * 2)
    ctx.fillStyle = pointFill
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#f8fafc'
    ctx.stroke()
  }
}
