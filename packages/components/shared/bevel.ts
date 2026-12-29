import { dispersion } from '../../core/optics.js'

function slope(fraction: number) {
  const s = Math.min(1,Math.max(0,fraction))
  const u = 1 - (s < .075 ? .0375+s*s/.15 : s)
  const m = .6*u*u/Math.sqrt(1-u*u)
  const cos = 1/Math.sqrt(1+m*m), sin = m*cos
  const ct = Math.sqrt(1-(sin/1.47)**2)
  const a = (cos-1.47*ct)/(cos+1.47*ct), b = (1.47*cos-ct)/(1.47*cos+ct)
  const z=2*cos*cos-1, outward=2*sin*cos
  return {
    inward: sin*(ct-cos/1.47)/(cos*ct+sin*sin/1.47),
    split: dispersion(sin,cos,1.47*ct),
    outward, weight:(a*a+b*b)*.5, z,
    returning:.96*outward/Math.sqrt(z*z+.54*.54)
  }
}

const profile = /* @__PURE__ */ Array.from({length:257},(_,i)=>slope(i/256))

// Index by inward distance divided by the optical border width.
export function bevel(t:number) {
  return profile[Math.round(Math.min(1,Math.max(0,t))*256)]!
}

// Two directional lobes follow the rounded normal. Along a straight wall
// the finite width of each source matters too. The darker inner contour
// outlines white backdrops without tinting the centre of the panel.
export function rimLight(nx:number,ny:number,d:number,x:number,dark:boolean) {
  if(d>4.5)return 0
  const key=Math.max(0,-nx*.5-ny*.866)**5
  const fill=Math.max(0,nx*.69+ny*.72)**5
  const source=key*(.72-.48*x)+fill*(.19+.38*x)
  const lip=Math.max(0,1-Math.abs(d-.82)*.87)
  const shade=Math.max(0,1-Math.abs(d-2.16)*.48)
  return (dark ? .09 : 1)*source*lip - (.14-.11*source)*shade
}
