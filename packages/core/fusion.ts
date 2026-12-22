import { clamp } from './geometry.js'

export const pinch = .66

/** Two equal discs, in the frame of their centre line. Outside |x| < k the
 * field is exactly circular. In the middle replace |x| with (x²/k+k)/2.
 * Both value and first derivative match at ±k. F <= 0 is the glass. */
export function fusionField(radius: number, distance: number, progress: number) {
  const a = distance * .5
  const p = clamp(progress)
  const join = Math.min(1, p / pinch)
  const release = Math.max(0, (p - pinch) / (1 - pinch))
  const k = a === 0 ? 0 : Math.max(0, a - radius * radius * join * join / a) * (1 - release) ** 2
  const throat = radius * radius - a * (a - k)
  return { radius, a, k, throat, slope: k > 0 ? 1 - a / k : 0 }
}

export type Field = ReturnType<typeof fusionField>

// Precompute the horizontal term and half-gradient once per column.
// The vertical term is simply y², and its half-gradient is y.
export function column(field: Field, x: number) {
  const { k, a, slope, throat, radius } = field
  if (Math.abs(x) < k) return { value: slope * x * x - throat, normal: slope * x }
  const dx = x < 0 ? x + a : x - a
  return { value: dx * dx - radius * radius, normal: dx }
}

export const round = (value: number) => Math.round(value * 1000) / 1000

/** Analytic intersections with the circles, the contact plane and the
 * centre line. Quadratics approximate only the short hyperbolic arcs.
 * Never close two subpaths against each other while the neck exists. */
export function fusionPath(field: Field, width: number, inset = 0) {
  const { radius, a, k } = field
  const r = radius - inset, center = width - radius - a
  const at = (x: number, y: number) => round(center + x) + ' ' + round(radius + y)
  const arc = 'A' + round(r) + ' ' + round(r) + ' 0 1 1 '
  const y2 = r * r - (a - k) ** 2
  if (k < .001 || y2 <= 0) {
    const circle = (x: number) => 'M' + at(x,-r) + arc + at(x,r) + arc + at(x,-r) + 'Z'
    return circle(-a) + circle(a)
  }
  const y = Math.sqrt(y2)
  const h2 = r * r - a * (a - k)
  if (h2 > 0) {
    const h = Math.sqrt(h2), v = k * h / (y + h)
    const bridge = (s: number) => 'Q' + at(-s*v,-s*h) + ' ' + at(0,-s*h) +
      'Q' + at(s*v,-s*h) + ' ' + at(s*k,-s*y)
    return 'M' + at(-k,-y) + bridge(1) + arc + at(k,y) + bridge(-1) + arc + at(-k,-y) + 'Z'
  }
  const tip = Math.sqrt(-h2 / (a/k - 1)), v = y * tip / (k + tip)
  const drop = (s: number) => 'M' + at(s*k,-s*y) + arc + at(s*k,s*y) +
    'Q' + at(s*tip,s*v) + ' ' + at(s*tip,0) + 'Q' + at(s*tip,-s*v) + ' ' + at(s*k,-s*y) + 'Z'
  return drop(1) + drop(-1)
}

/** Symmetric stretch along the velocity vector, reciprocal compression
 * across it. The determinant remains one, even through reversals. */
export function stretchMatrix(vx: number, vy: number, speed: number, limit: number) {
  const d2 = vx*vx + vy*vy
  if (d2 < 1e-4) return { xx: 1, xy: 0, yy: 1 }
  const along = 1 + limit * d2 / (d2 + speed * speed)
  const across = 1 / along, gain = (along - across) / d2
  return { xx: across + vx*vx*gain, xy: vx*vy*gain, yy: across + vy*vy*gain }
}
