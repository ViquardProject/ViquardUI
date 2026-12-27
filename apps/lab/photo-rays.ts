// A compact toolbar has a flat centre and bends only within a finite
// distance of its sides. Cache the two bilinear footprints at each pixel.
// sw/sh include a margin for light arriving from outside the toolbar.
function lookup(count: number, sw: number, sh: number) {
  const origin = new Uint32Array(count), fx = new Float32Array(count), fy = new Float32Array(count)
  function store(i: number, x: number, y: number) {
    const u = Math.max(0,Math.min(sw-1,x-.5)), v = Math.max(0,Math.min(sh-1,y-.5))
    const l = Math.min(sw-2,Math.floor(u)), t = Math.min(sh-2,Math.floor(v))
    origin[i] = (t*sw + l)*4
    fx[i] = u-l
    fy[i] = v-t
  }
  function sample(src: Uint8ClampedArray,i: number,c: number) {
    const a = origin[i]!+c, b = a+sw*4, u = fx[i]!, v = fy[i]!
    const top = src[a]!*(1-u) + src[a+4]!*u
    const bottom = src[b]!*(1-u) + src[b+4]!*u
    return top*(1-v) + bottom*v
  }
  return { store,sample }
}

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
  const bend = height*angle*(1-.375*cap*cap*Math.max(0,1-s/.55)**2)
  const z = 2*cos*cos-1
  const bounce = 2*cos*sin*(.8-.4*z)*band
  const fresnel = .036+.964*(1-cos)**5
  return {bend,bounce,fresnel,z}
}

export function lens(w: number,h: number,fine: boolean) {
  const r = h/2, band = .625*r, pad = Math.ceil(1.12*band)
  const density = fine ? .78 : .68
  const sw = Math.ceil((w+2*pad)*density), sh = Math.ceil((h+2*pad)*density)
  const sx = sw/(w+2*pad), sy = sh/(h+2*pad)
  const transmitted = lookup(w*h,sw,sh), reflected = lookup(w*h,sw,sh)
  const f = new Float32Array(w*h), shine = new Float32Array(w*h)
  for (let y=0; y<h; y++) {
    const dy = y+.5-r
    for (let x=0; x<w; x++) {
      const dx = x+.5-Math.max(r,Math.min(w-r,x+.5))
      const d = Math.hypot(dx,dy), i = y*w+x
      const nx = dx/(d||1), ny = dy/(d||1)
      const {bend,bounce,fresnel,z} = wallRay(r-d,band,nx)
      const cx = x+.5+pad, cy = y+.5+pad
      transmitted.store(i,(cx-nx*bend)*sx,(cy-ny*bend)*sy)
      if (d <= r-band) continue
      reflected.store(i,(cx+nx*bounce)*sx,(cy+ny*bounce)*sy)
      f[i] = fresnel
      const face = -.43*nx-.9*ny, grazing = Math.max(0,1-z*z)
      shine[i] = grazing*(.48*Math.max(0,face)**6+.31*Math.max(0,-face)**8) - .062*(1-z)*Math.max(0,-ny)
    }
  }
  function project(crop: Uint8ClampedArray, pixels: Uint8ClampedArray) {
    for (let i=0; i<w*h; i++) {
      const weight = f[i]!, key = shine[i]!
      for (let c=0; c<3; c++) {
        let value = transmitted.sample(crop,i,c)
        if (weight) {
          const a = reflected.sample(crop,i,3)/255
          value += (reflected.sample(crop,i,c)-value)*a*weight
          value += key*(key > 0 ? 255-value : value)
        }
        pixels[4*i+c] = value
      }
      pixels[i*4+3] = 255
    }
  }
  return {sw,sh,project,pad}
}
