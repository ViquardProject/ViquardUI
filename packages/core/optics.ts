export interface Limits {
  maxScale: number
  opticalPx: number
  uploadKiB: number
  managedMiB: number
}
export interface Geometry {
  width: number
  height: number
  mode: 0 | 1 | 2 | 3
  lift: number
  focus?: number
  direction: number
  thin?: number
  tip?: number
  fill: number
  left: number
  right: number
  light: number
  scaleX?: number
  scaleY?: number
  /** Symmetric CSS deformation of a circular image lens, about its centre. */
  strain?: readonly [number,number,number]
  diffusion?: number
  contact?: readonly [number,number]
}

export interface Source {
  u: number
  v: number
  du: number
  dv: number
}

export interface RailState {
  active: boolean
  kind: 'slider' | 'range' | 'switch' | 'segments'
  light?: number
  contact?: readonly [number,number]
  reversed: boolean
  lift: number
  focus: number
  value: number
  thin: number
  tip: number
  shift: number
  fill: number
  scaleX: number
  scaleY: number
}


// Ray distances in units of radius. Positive transmission is inwards.
// The height derivative is -slope so the silhouette, normal and both paths
// describe the same flattened cap. The silhouette clips rays beyond rho=1.
export function capRay(radius: number, lift: number, ior = 1.49) {
  const rho = Math.min(1, Math.max(0,radius))
  const u = Math.max(0,(rho-.8)*5)
  const z = Math.sqrt(1-.91*u*u)
  // Integrate a smooth shoulder. At u=0 both the normal and its rate of
  // change match the core, so a straight line cannot kink at the join.
  const t = Math.max(0,1-(1-z)/.028)
  const slope = .09*rho + 1.6*u/z*(1-t*t)
  const sag = (1-z) - (.028/3)*(1-t*t*t)
  const height = .74 + .11*lift - .045*rho*rho - (.32/.91)*sag
  const cos = 1/Math.sqrt(1+slope*slope)
  const sin = cos*slope
  const c = Math.sqrt(1-(sin/ior)**2)
  const bend = height*sin*(c-cos/ior)/(cos*c+sin*sin/ior)
  const reflectZ = 2*cos*cos-1
  const outside = reflectZ < 0 ? -height*2*sin*cos/reflectZ : 0
  return { bend, outside, reflectZ }
}
