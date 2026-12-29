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

// Half the spread of the red and blue transmission slopes about green.
// The third argument is the refractive index times the transmitted cosine.
export function dispersion(sin: number, cos: number, transmitted: number) {
  const d = cos*transmitted + sin*sin
  return .009*1.47*sin/(transmitted*d*d)
}

interface Pixels {
  width: number
  height: number
  data: Uint8ClampedArray
}
interface Transfer {
  linear: Float32Array
  encoded: Uint8ClampedArray
}

// Decode just the texels used by each ray. Keep the two small transfer
// tables shared across lenses, including when the artwork changes.
let tables: Transfer | undefined
export function transferTables() {
  if (tables) return tables
  const linear = new Float32Array(256), encoded = new Uint8ClampedArray(4097)
  for (let i=0; i<linear.length; i++) {
    const x = i / 255
    linear[i] = x <= .04045 ? x / 12.92 : ((x+.055)/1.055)**2.4
  }
  for (let i=0; i<encoded.length; i++) {
    const x = i / 4096
    encoded[i] = 255 * (x <= .0031308 ? x*12.92 : 1.055*x**(1/2.4)-.055)
  }
  tables = {linear,encoded}
  return tables
}

function sample(source: Pixels, linear: Float32Array, x: number, y: number, c: number) {
  const {width,height,data} = source
  const u = Math.max(0,Math.min(width-1,x)), v = Math.max(0,Math.min(height-1,y))
  const left = Math.floor(u), top = Math.floor(v), fx = u-left, fy = v-top
  const a = (top*width+left)*4+c
  const b = top+1 < height ? a+width*4 : a, step = left+1 < width ? 4 : 0
  const upper = linear[data[a]!]!*(1-fx) + linear[data[a+step]!]!*fx
  const lower = linear[data[b]!]!*(1-fx) + linear[data[b+step]!]!*fx
  return upper + (lower-upper)*fy
}

// All positions and the channel offsets are expressed in source texels.
// Mix transmission and reflection in linear light before adding the glint.
// A divider can transmit one image and reflect its neighbour.
export function sampleGlass(source: Pixels, transfer: Transfer, out: Uint8ClampedArray, index: number,
  x: number, y: number, dx: number, dy: number, rx: number, ry: number,
  reflection: number, light: number, exterior = source) {
  const {linear,encoded} = transfer
  for (let c=0; c<3; c++) {
    const through = sample(source,linear,x+(1-c)*dx,y+(1-c)*dy,c)
    const mix = reflection ? through + reflection*(sample(exterior,linear,rx,ry,c)-through) : through
    const value = encoded[Math.round(4096*mix)]!
    out[index+c] = value + light*(light > 0 ? 255-value : value)
  }
}
