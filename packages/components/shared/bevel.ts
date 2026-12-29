import { dispersion } from '../../core/optics.js'

function slope(fraction: number) {
  const s = Math.min(1,Math.max(0,fraction))
  const u = 1 - (s < .075 ? .0375+s*s/.15 : s)
  const m = .6*u*u/Math.sqrt(1-u*u)
  const cos = 1/Math.sqrt(1+m*m), sin = m*cos
  const ct = Math.sqrt(1-(sin/1.47)**2)
  const a = (cos-1.47*ct)/(cos+1.47*ct), b = (1.47*cos-ct)/(1.47*cos+ct)
  return {
    inward: sin*(ct-cos/1.47)/(cos*ct+sin*sin/1.47),
    split: dispersion(sin,cos,1.47*ct),
    outward: 2*sin*cos, weight:(a*a+b*b)*.5,
    z: 2*cos*cos-1
  }
}

const profile = /* @__PURE__ */ Array.from({length:257},(_,i)=>slope(i/256))

// Index by inward distance divided by the optical border width.
export function bevel(t:number) {
  return profile[Math.round(Math.min(1,Math.max(0,t))*256)]!
}
