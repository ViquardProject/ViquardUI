export interface Limits {
  maxScale: number
  opticalPx: number
  uploadKiB: number
  managedMiB: number
}
export interface Geometry {
  width: number
  height: number
  mode: 0 | 1 | 2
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
}

export interface Source {
  u: number
  v: number
  du: number
  dv: number
}

export interface RailState {
  active: boolean
  kind: 'slider' | 'range' | 'switch'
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

