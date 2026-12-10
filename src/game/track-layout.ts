import type {
  BranchName,
  LutPoint,
  Point2D,
  SegmentName,
  StationConfig,
  TrackSample,
  TrackSegment,
} from './types'

/**
 * Pure-math 2D railway layout with uniform-arc-length curve lookup tables (LUT).
 * Logical coordinate space: 1200 x 760.
 */
export const WORLD_W = 1200
export const WORLD_H = 760

export const SIGNAL_STOP_Y = 208
export const JUNCTION_PT: Point2D = { x: 600, y: 292 }
export const CROSSING_Y = 442
export const SIGNALMAN_POS: Point2D = { x: 600, y: 582 }

export const STATIONS: Record<BranchName, StationConfig> = {
  LEFT: {
    x: 265,
    y: 642,
    color: '#38bdf8',
    dark: '#0369a1',
    label: 'STASIUN BIRU',
  },
  RIGHT: {
    x: 935,
    y: 642,
    color: '#f59e0b',
    dark: '#b45309',
    label: 'STASIUN KUNING',
  },
}

function cubicPoint(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number,
): Point2D {
  const u = 1 - t
  const tt = t * t
  const uu = u * u
  const uuu = uu * u
  const ttt = tt * t
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  }
}

function buildPolylineLut(rawPoints: Point2D[]): TrackSegment {
  const lut: LutPoint[] = []
  let total = 0
  for (let i = 0; i < rawPoints.length; i += 1) {
    const p = rawPoints[i]
    if (i > 0) {
      const prev = rawPoints[i - 1]
      total += Math.hypot(p.x - prev.x, p.y - prev.y)
    }
    lut.push({ x: p.x, y: p.y, dist: total })
  }
  return { lut, length: total }
}

function buildBezierLut(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  steps = 140,
): TrackSegment {
  const pts: Point2D[] = []
  for (let i = 0; i <= steps; i += 1) {
    pts.push(cubicPoint(p0, p1, p2, p3, i / steps))
  }
  return buildPolylineLut(pts)
}

function buildLineLut(a: Point2D, b: Point2D, steps = 80): TrackSegment {
  const pts: Point2D[] = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  }
  return buildPolylineLut(pts)
}

export class TrackLayout {
  readonly segments: Record<SegmentName, TrackSegment>
  readonly signalStopDist: number
  readonly crossingPoints: Record<BranchName, LutPoint>

  constructor() {
    this.segments = {
      MAIN: buildLineLut({ x: 600, y: -60 }, { x: 600, y: 292 }, 70),
      LEFT: buildBezierLut(
        { x: 600, y: 292 },
        { x: 600, y: 425 },
        { x: 265, y: 430 },
        { x: 265, y: 810 },
        160,
      ),
      RIGHT: buildBezierLut(
        { x: 600, y: 292 },
        { x: 600, y: 425 },
        { x: 935, y: 430 },
        { x: 935, y: 810 },
        160,
      ),
      CROSS_EW: buildLineLut(
        { x: 1280, y: CROSSING_Y },
        { x: -80, y: CROSSING_Y },
        120,
      ),
      CROSS_WE: buildLineLut(
        { x: -80, y: CROSSING_Y },
        { x: 1280, y: CROSSING_Y },
        120,
      ),
    }

    // Exact distance along MAIN where a train nose stops before the red signal
    this.signalStopDist = SIGNAL_STOP_Y - -60

    // Locate crossing intersection coordinates on LEFT and RIGHT branches
    this.crossingPoints = {
      LEFT: this._findPointAtY('LEFT', CROSSING_Y),
      RIGHT: this._findPointAtY('RIGHT', CROSSING_Y),
    }
  }

  private _findPointAtY(segmentName: SegmentName, targetY: number): LutPoint {
    const { lut } = this.segments[segmentName]
    let best = lut[0]
    let bestErr = Infinity
    for (const p of lut) {
      const err = Math.abs(p.y - targetY)
      if (err < bestErr) {
        bestErr = err
        best = p
      }
    }
    return { x: best.x, y: best.y, dist: best.dist }
  }

  getLength(segmentName: SegmentName): number {
    return this.segments[segmentName].length
  }

  /**
   * Sample position & heading angle (radians) at arc-length distance along a segment.
   */
  sample(segmentName: SegmentName, distance: number): TrackSample {
    const { lut, length } = this.segments[segmentName]
    const d = Math.max(0, Math.min(length, distance))

    let lo = 0
    let hi = lut.length - 1
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1
      if (lut[mid].dist <= d) lo = mid
      else hi = mid
    }

    const a = lut[lo]
    const b = lut[hi]
    const span = Math.max(1e-6, b.dist - a.dist)
    const t = (d - a.dist) / span

    const x = a.x + (b.x - a.x) * t
    const y = a.y + (b.y - a.y) * t
    const angle = Math.atan2(b.y - a.y, b.x - a.x)
    return { x, y, angle }
  }
}
