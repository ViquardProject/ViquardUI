import { sampleGlass, dispersion, transferTables } from '../../packages/core/optics.js'
import { previewPixels } from '../../packages/tokens/budget.js'

// Fit of the clear, straight wall to the published 300x64 pt ramp test.
// Round ends have less reach. The effective distance for the *reflection*
// is the nearby scenery, not the longer virtual focal length of the lens.
export function wallRay(depth: number, band: number, cap: number) {
  const s = Math.max(0,Math.min(1,depth/band))
  const u = 1-(s < .075 ? .0375+s*s/.15 : s)
  const q = Math.sqrt(1-u*u)
  const slope = .6*u*u/q, height = band*(4.575+.3*(Math.acos(u)+u*q))
  const cos = 1/Math.sqrt(1+slope*slope), sin = slope*cos
  const ct = Math.sqrt(1-(sin/1.47)**2)
  const angle = sin*(ct-cos/1.47)/(cos*ct+sin*sin/1.47)
  const distance = height*(1-.375*cap*cap*Math.max(0,1-s/.55)**2)
  const bend = distance*angle
  const split = Math.min(.24,distance*dispersion(sin,cos,ct*1.47))
  const z = 2*cos*cos-1
  const bounce = 2*cos*sin*(.8-.4*z)*band
  const rs = (cos-1.47*ct)/(cos+1.47*ct), rp = (1.47*cos-ct)/(1.47*cos+ct)
  const fresnel = .5*(rs*rs+rp*rp)
  return {bend,bounce,fresnel,z,split}
}

// Store distances in the bounded cover texture. The camera crop is supplied
// by the host, and zoom can reuse every ray without remeasuring the toolbar.
export function lens(w: number,h: number,fine: boolean) {
  const r = h/2, band = .625*r, pad = Math.ceil(1.12*band)
  const density = Math.min(1,Math.sqrt(previewPixels.photoToolbar/((w+2*pad)*(h+2*pad))))
  const sw = Math.floor((w+2*pad)*density), sh = Math.floor((h+2*pad)*density)
  const sx = sw/(w+2*pad), sy = sh/(h+2*pad)
  const stride = 8, rays = new Float32Array(w*h*stride)
  for (let y=0; y<h; y++) {
    const dy = y+.5-r
    for (let x=0; x<w; x++) {
      const dx = x+.5-Math.max(r,Math.min(w-r,x+.5))
      const d = Math.hypot(dx,dy), i = (y*w+x)*stride
      const nx = dx/(d||1), ny = dy/(d||1)
      const {bend,bounce,fresnel,z,split} = wallRay(r-d,band,nx)
      const cx = x+.5+pad, cy = y+.5+pad
      rays[i] = (cx-nx*bend)*sx-.5
      rays[i+1] = (cy-ny*bend)*sy-.5
      if (d <= r-band) continue
      rays[i+2] = (cx+nx*bounce)*sx-.5
      rays[i+3] = (cy+ny*bounce)*sy-.5
      rays[i+4] = fresnel*Math.min(1,Math.max(0,-z*3))
      const face = -.43*nx-.9*ny, grazing = Math.max(0,1-z*z)
      rays[i+5] = grazing*(.5*Math.max(0,face)**6+.34*Math.max(0,-face)**8) - .065*(1-z)*Math.max(0,-ny)
      rays[i+6] = fine ? nx*split*sx : 0
      rays[i+7] = fine ? ny*split*sy : 0
    }
  }
  function project(crop: Uint8ClampedArray, pixels: Uint8ClampedArray) {
    const scene = {width:sw,height:sh,data:crop}, lut = transferTables()
    for (let i=0,p=0; i<rays.length; i+=stride,p+=4) {
      const rx = rays[i+2]!, ry = rays[i+3]!
      // Outside the cover the canvas can be transparent. Do not turn a
      // missing environment sample into a black ring around the picture.
      const visible = rays[i+4] && crop[4*(Math.round(ry)*sw+Math.round(rx))+3]
      sampleGlass(scene,lut,pixels,p,rays[i]!,rays[i+1]!,rays[i+6]!,rays[i+7]!,
        rx,ry,visible ? rays[i+4]!*visible/255 : 0,rays[i+5]!)
      pixels[p+3] = 255
    }
  }
  return {sw,sh,project,pad}
}
