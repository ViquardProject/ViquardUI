import { column, type Field } from '../../core/fusion.js'
import { clamp } from '../../core/geometry.js'
import { transferTables } from '../../core/optics.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { localPixels } from '../../tokens/budget.js'

export interface Projection {
  field: Field
  width: number
  // Map the frame at the rightmost disc centre to the actual background.
  x: number
  y: number
  xx: number
  xy: number
  yx: number
  yy: number
}

// Reserve the largest joined film, including 1.5 radii of travel. Keep
// this pitch from full contact through separation. The observer on the
// pair invalidates the texture when the group size or column gap changes.
function filmDensity(pair: HTMLElement, fine: boolean) {
  const style = getComputedStyle(pair)
  const h = parseFloat(style.height), w = parseFloat(style.width)
  const widest = Math.max(w+.75*h,2*h+(parseFloat(style.columnGap) || 0))
  // Leave a row for rounding both axes up in the canvas allocator.
  const rows = Math.floor(Math.sqrt(localPixels.toolbar*h/widest)) - 1
  return Math.min(fine ? 2 : 1.25,devicePixelRatio || 1,rows/h)
}

// Only the explicitly supplied cover is eligible. Decode once per source /
// resize, with no page capture or pixel readback in an input frame.
function texture(pair: HTMLElement, image: HTMLImageElement) {
  if (!glassAllowed() || !image.complete || !image.naturalWidth || !image.isConnected) return
  const box = image.getBoundingClientRect(), group = pair.getBoundingClientRect()
  const style = getComputedStyle(image)
  if (!box.width || !box.height || !group.height || style.objectFit !== 'cover') return
  const [left,top] = style.objectPosition.split(' ')
  if (!left?.endsWith('%') || !top?.endsWith('%')) return
  const fine = document.documentElement.dataset.tier === 'L2'
  const density = filmDensity(pair,fine)
  if (!(density > 0)) return
  const fit = Math.max(box.width / image.naturalWidth,box.height / image.naturalHeight)
  const ox = (image.naturalWidth-box.width/fit)*parseFloat(left)/100
  const oy = (image.naturalHeight-box.height/fit)*parseFloat(top)/100
  function crop(l: number, top: number, right: number, bottom: number, budget: number) {
    const width = right-l, height = bottom-top
    const scale = Math.min(density,Math.sqrt(budget/(width*height)))
    // A fractional cover near 1:1 must not be rounded and filtered once by
    // drawImage and again by the lens. Keep the original texel grid when
    // it fits. Larger photos still get a filtered reduction to film density.
    const ix = Math.max(0,Math.floor(ox+l/fit)), iy = Math.max(0,Math.floor(oy+top/fit))
    const cols = Math.min(image.naturalWidth,Math.ceil(ox+right/fit))-ix
    const rows = Math.min(image.naturalHeight,Math.ceil(oy+bottom/fit))-iy
    const exact = cols>=2 && rows>=2 && cols*rows<=budget &&
      width/fit<=width*density+1 && height/fit<=height*density+1
    const w = exact ? cols : Math.floor(width*scale), h = exact ? rows : Math.floor(height*scale)
    if (!(w>=2 && h>=2)) return
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d',{willReadFrequently:true})
    if (!ctx) return
    if (exact) ctx.drawImage(image,ix,iy,w,h,0,0,w,h)
    else ctx.drawImage(image,ox+l/fit,oy+top/fit,width/fit,height/fit,0,0,w,h)
    return {pixels:ctx.getImageData(0,0,w,h).data,w,h,l,top,right,bottom,
      x0:exact ? (ix-ox)*fit : l, y0:exact ? (iy-oy)*fit : top,
      sx:exact ? 1/fit : w/width, sy:exact ? 1/fit : h/height}
  }
  try {
    const rtl = getComputedStyle(pair).direction === 'rtl'
    const d = group.height
    const x = (rtl ? group.left+d/2 : group.right-d/2) - box.left
    const y = group.top + d/2 - box.top
    // Reserve the inset before downsampling would cost the controls detail.
    // Give every unused texel back to the long pulls and reflected scene.
    const budget = localPixels.highlight
    const pitch = Math.min(density,1/fit)
    const local = Math.ceil(box.width*pitch)*Math.ceil(box.height*pitch)>budget
    const focus = local ? crop(Math.max(0,group.left-box.left-d*(rtl ? .25 : .8)),Math.max(0,y-d*.77),
      Math.min(box.width,group.right-box.left+d*(rtl ? .8 : .25)),Math.min(box.height,y+d*.77),budget*.75) : undefined
    const screen = crop(0,0,box.width,box.height,budget-(focus ? focus.w*focus.h : 0))
    if (!screen) return
    return { ...transferTables(),screen,focus,x,y,density,fine }
  } catch {
    // A tainted or undecodable cover keeps the ordinary CSS material.
    return
  }
}

type Texture = NonNullable<ReturnType<typeof texture>>

type Plane = Texture['screen']

function sample(t: Plane, linear: Float32Array, x: number, y: number, c: number) {
  const u = clamp((x-t.x0)*t.sx - .5,0,t.w-1.001), v = clamp((y-t.y0)*t.sy - .5,0,t.h-1.001)
  const l = Math.floor(u), row = Math.floor(v)
  const fx = u-l, fy = v-row, a = (row*t.w+l)*4+c, b = a+t.w*4
  const {pixels} = t
  const upper = linear[pixels[a]!]!*(1-fx) + linear[pixels[a+4]!]!*fx
  const lower = linear[pixels[b]!]!*(1-fx) + linear[pixels[b+4]!]!*fx
  return upper*(1-fy) + lower*fy
}

// In the centre the three rays converge to a fraction of a texel. Share
// bilinear coefficients there instead of sampling each channel separately.
function center(t: Plane, linear: Float32Array, encoded: Uint8ClampedArray,
  data: Uint8ClampedArray, i: number, x: number, y: number) {
  const u = clamp((x-t.x0)*t.sx - .5,0,t.w-1.001), v = clamp((y-t.y0)*t.sy - .5,0,t.h-1.001)
  const l = Math.floor(u), row = Math.floor(v), src = t.pixels
  const fx = u-l, fy = v-row, a = (row*t.w+l)*4, b = a+t.w*4
  const tl=(1-fx)*(1-fy), tr=fx*(1-fy), bl=(1-fx)*fy, br=fx*fy
  for (let c=0; c<3; c++) {
    const value = tl*linear[src[a+c]!]! + tr*linear[src[a+c+4]!]!
      + bl*linear[src[b+c]!]! + br*linear[src[b+c+4]!]!
    data[i+c] = encoded[Math.round(value*4096)]!
  }
  data[i+3] = 255
}

// R points out of the lens. Two broad lights in screen space give short,
// unequal glints on the curved wall, including while the pair rotates.
function softbox(rx: number, ry: number, rz: number) {
  const key = Math.max(0,-.28*rx-.42*ry-.863*rz)
  const fill = Math.max(0,.32*rx+.42*ry-.849*rz)
  const k4 = (key*key)**2, f4 = (fill*fill)**2
  return .052 + 2.9*(k4*k4)**2 + 1.52*f4*f4*f4
}

// Trace the orthographic view through the sloped cap. For N=(sx,sy,1)*cos,
// Snell gives T.xy/-T.z = -(sx,sy)*q/(1+q), q=cos*(n*cosT-cos).
// The same normal gives the reflection R = 2*cos*N - (0,0,1).
function shade(t: Texture, data: Uint8ClampedArray, i: number, x: number, y: number,
  sx: number, sy: number, height: number) {
  const n2 = 1.49**2, cos2 = 1/(1+sx*sx+sy*sy), cos = Math.sqrt(cos2)
  const wave = Math.sqrt(n2-1+cos2), q = cos*(wave-cos)
  const bend = height*q/(1+q)
  const px = x-sx*bend, py = y-sy*bend
  const rz = 2*cos2-1
  const {screen,focus,linear} = t
  // Feather the high-resolution inset on long pulls across its boundary.
  const inset = focus ? Math.min(px-focus.l,focus.right-px,py-focus.top,focus.bottom-py) : 0
  const plane = inset>0 ? focus! : screen
  const far = inset>0 && inset<10 ? 1-inset/10 : 0
  if (rz >= -.28 && !far) return center(plane,linear,t.encoded,data,i,px,py)
  const rx = 2*cos2*sx, ry = 2*cos2*sy
  const rs = (cos-wave)/(cos+wave), rp = (n2*cos-wave)/(n2*cos+wave)
  // Fade the screen intersection near the horizon and the cover boundary.
  const fade = clamp((-rz-.28)/.42)
  const weight = .5*(rs*rs + rp*rp)*fade*fade*(3-2*fade)
  const path = height/Math.max(-rz,.28)
  const ex = x+rx*path, ey = y+ry*path
  const margin = Math.min(ex*screen.sx,(screen.right-ex)*screen.sx,ey*screen.sy,(screen.bottom-ey)*screen.sy)
  const reflection = weight*clamp((margin-1)/3)
  const glint = weight*softbox(rx,ry,rz)
  // The reflected image is highly minified. Average along its radial footprint.
  const dx = 3*rx/t.density
  const dy = 3*ry/t.density
  // First-order wavelength shift of the transmitted ray for n +/- .004.
  const split = t.fine && rz < -.28 ? .004*height*cos*1.49 / (wave*(1+q)*(1+q)) : 0
  for (let c=0; c<3; c++) {
    const delta = (1-c)*split
    let through = sample(plane,linear,px+sx*delta,py+sy*delta,c)
    if (far) through += far*(sample(screen,linear,px,py,c)-through)
    let light = (1-weight)*through + glint
    if (reflection) {
      const echo = sample(screen,linear,ex,ey,c)
      const blurred = t.fine ? .25*(2*echo + sample(screen,linear,ex+dx,ey+dy,c) + sample(screen,linear,ex-dx,ey-dy,c)) : echo
      light += reflection*blurred
    }
    data[i+c] = t.encoded[Math.min(4096,Math.round(light*4096))]!
  }
  data[i+3] = 255
}

// The normal is the derivative of a shallow dome with a cubic shoulder
// over the outer 36%. f = rho²-1 is the same field as the clip. Its gradient
// vanishes at pinch, so the two paths meet without a singularity or an inner rim.
function refract(t: Texture, image: ImageData, view: Projection) {
  const { width:w, height:h, data } = image
  const { field, width, xx,xy,yx,yy } = view
  const { radius:r, a } = field
  const ox = t.x + view.x, oy = t.y + view.y
  const det = xx*yy - xy*yx
  data.fill(0)
  for (let j=0; j<w; j++) {
    const x = (j+.5)*width/w - width + r
    const { value,normal:nx } = column(field,x+a)
    if (value > r*2) continue
    for (let row=0; row<h; row++) {
      const y = (row+.5)*2*r/h - r
      const d = value + y*y
      if (d > r*2) continue
      const rho2 = clamp(1 + d/(r*r))
      const rho = Math.sqrt(rho2), u = Math.max(0,(rho-.64)/.36)
      const z = Math.sqrt(1-.91*u*u*u)
      const height = r*(1.12 - .055*rho2 - (1.2*.36/.91)*(1-z))
      const slope = (.11 + (u ? 1.8*u*u/(rho*z) : 0))/(r*det)
      // Positions transform with the film. Gradients use its inverse transpose.
      const sx = (yy*nx-yx*y)*slope, sy = (xx*y-xy*nx)*slope
      shade(t,data,4*(row*w+j),ox+xx*x+xy*y,oy+yx*x+yy*y,sx,sy,height)
    }
  }
}

// One output per visible surface. During a merge there is just one, even
// when the outline has already pinched. A distant stationary cap is cached.
function output(plate: HTMLElement) {
  let buffer: ImageData | undefined, ctx: CanvasRenderingContext2D | null = null
  let fixed = false
  function clear() {
    ctx?.canvas.remove()
    ctx = null
    buffer = undefined
    fixed = false
  }
  function draw(t: Texture, view: Projection, stationary: boolean) {
    if (fixed && stationary) return
    const w = Math.ceil(view.width*t.density), h = Math.ceil(2*view.field.radius*t.density)
    if (w*h > localPixels.toolbar) return clear()
    if (!ctx) {
      const canvas = document.createElement('canvas')
      ctx = canvas.getContext('2d')
      if (!ctx) return
      plate.append(canvas)
    }
    if (!buffer || w !== buffer.width || h !== buffer.height) {
      ctx.canvas.width = w
      ctx.canvas.height = h
      buffer = ctx.createImageData(w,h)
    }
    refract(t,buffer,view)
    ctx.putImageData(buffer,0,0)
    fixed = stationary
  }
  return { draw,clear }
}

export function unionGlass(pair: HTMLElement, film: HTMLElement, other: HTMLElement,
  image: HTMLImageElement, signal: AbortSignal) {
  const main = output(film), cap = output(other)
  let source: Texture | undefined, pending = 0, idle = 0, revision = 0
  let visible = typeof IntersectionObserver === 'undefined'
  let current: Projection | undefined, end: Projection | undefined
  function show(first?: Projection, second?: Projection) {
    current = first; end = second
    if (!source || !first) return
    main.draw(source,first,false)
    if (second) cap.draw(source,second,true)
  }
  function clear() {
    revision++
    cancelFrame(pending)
    if (idle) window.cancelIdleCallback(idle)
    idle = 0
    source = undefined
    pending = 0
    main.clear()
    cap.clear()
  }
  function paint() {
    idle = pending = 0
    if (!visible || signal.aborted || !glassAllowed()) return
    source = texture(pair,image)
    show(current,end)
  }
  async function decode(defer:boolean) {
    clear()
    if (!visible || signal.aborted || !glassAllowed() || !image.complete || !image.naturalWidth) return
    const request=revision
    try { await image.decode() } catch { return }
    if(request!==revision || signal.aborted || !glassAllowed()) return
    if (defer && typeof window.requestIdleCallback==='function') idle=window.requestIdleCallback(paint,{timeout:125})
    else pending=requestFrame(paint)
  }
  const invalidate=()=>decode(false)
  const intersection = visible ? undefined : new IntersectionObserver(entries => {
    visible = entries[entries.length-1]!.isIntersecting
    void decode(true)
  })
  intersection?.observe(pair)
  const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(invalidate)
  resize?.observe(image)
  const changes = new MutationObserver(invalidate)
  changes.observe(image,{attributeFilter:['src','srcset','style','class']})
  image.addEventListener('load',invalidate,{signal})
  image.addEventListener('error',clear,{signal})
  window.addEventListener('resize',invalidate,{signal})
  watchPreferences(invalidate,signal)
  signal.addEventListener('abort',() => {
    clear()
    changes.disconnect()
    resize?.disconnect()
    intersection?.disconnect()
  },{once:true})
  if (visible) invalidate()
  return {show,invalidate}
}
