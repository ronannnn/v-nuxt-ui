export interface ConcaveWingGeometry {
  width: number
  height: number
  insetInlineStart: number
  viewBox: string
  fillPath: string
  strokePath: string
}

function roundPx(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Computes the synchronized seam corner radius between the sliding active tab
 * and the main surface's top-left corner so both curves shrink/grow together
 * inside `[0, 2R]` and meet tangentially along `border-t`.
 */
export function computeTabSeamRadius(offsetX: number, maxRadius: number, canFlushStart: boolean): number {
  const clampedMax = Math.max(0, maxRadius)
  if (!canFlushStart) return roundPx(clampedMax)
  return roundPx(Math.min(clampedMax, Math.max(0, offsetX) / 2))
}

/**
 * Builds SVG box dimensions and quarter-circle concave fillet paths for the
 * active Chrome tab wing at a given seam radius.
 */
export function buildConcaveWingGeometry(radius: number): ConcaveWingGeometry | null {
  if (radius <= 0.5) return null
  const r = roundPx(radius)
  const a = Math.max(0, roundPx(r - 0.5))
  const width = roundPx(r + 1)
  return {
    width,
    height: r,
    insetInlineStart: -r,
    viewBox: `0 0 ${width} ${r}`,
    fillPath: `M 0 ${r} L 0 ${a} A ${a} ${a} 0 0 0 ${a} 0 L ${width} 0 L ${width} ${r} Z`,
    strokePath: `M 0 ${a} A ${a} ${a} 0 0 0 ${a} 0`
  }
}

function sampleBezier(a1: number, a2: number, t: number): number {
  return ((1 - 3 * a2 + 3 * a1) * t * t * t) + ((3 * a2 - 6 * a1) * t * t) + (3 * a1 * t)
}

function sampleBezierDerivative(a1: number, a2: number, t: number): number {
  return (3 * (1 - 3 * a2 + 3 * a1) * t * t) + (2 * (3 * a2 - 6 * a1) * t) + (3 * a1)
}

/**
 * Evaluates a CSS `cubic-bezier(p1x, p1y, p2x, p2y)` easing curve at `progress`
 * so `requestAnimationFrame` tab sliding matches CSS timing functions.
 */
export function cubicBezierEase(
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  progress: number
): number {
  if (progress <= 0) return 0
  if (progress >= 1) return 1

  let t = progress
  for (let i = 0; i < 6; i += 1) {
    const err = sampleBezier(p1x, p2x, t) - progress
    if (Math.abs(err) < 1e-6) break
    const slope = sampleBezierDerivative(p1x, p2x, t)
    if (Math.abs(slope) < 1e-6) break
    t = Math.min(1, Math.max(0, t - err / slope))
  }

  let lo = 0
  let hi = 1
  for (let i = 0; i < 12; i += 1) {
    const x = sampleBezier(p1x, p2x, t)
    if (Math.abs(x - progress) < 1e-5) break
    if (x < progress) {
      lo = t
    } else {
      hi = t
    }
    t = (lo + hi) / 2
  }

  return sampleBezier(p1y, p2y, t)
}
