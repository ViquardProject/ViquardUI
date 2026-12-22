import { column, type Field } from '../../core/fusion.js'
import { clamp } from '../../core/geometry.js'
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
  const density = Math.min(fine ? 2 : 1.25,devicePixelRatio || 1)
  const scale = Math.min(density,Math.sqrt(localPixels.highlight / (box.width * box.height)))
  const w = Math.floor(box.width * scale), h = Math.floor(box.height * scale)
  if (w < 2 || h < 2) return
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  if (!ctx) return
  const fit = Math.max(box.width / image.naturalWidth,box.height / image.naturalHeight)
  const sw = box.width / fit, sh = box.height / fit
  try {
    ctx.drawImage(image,(image.naturalWidth-sw)*parseFloat(left)/100,
      (image.naturalHeight-sh)*parseFloat(top)/100,sw,sh,0,0,w,h)
    const rtl = getComputedStyle(pair).direction === 'rtl'
    const x = (rtl ? group.left + group.height/2 : group.right - group.height/2) - box.left
    const y = group.top + group.height/2 - box.top
    return { pixels: ctx.getImageData(0,0,w,h).data, w,h,x,y,density, sx:w/box.width, sy:h/box.height }
  } catch {
    // A tainted or undecodable cover keeps the ordinary CSS material.
    return
  }
}

type Texture = NonNullable<ReturnType<typeof texture>>

function sample(t: Texture, dest: Uint8ClampedArray, i: number, x: number, y: number, light: number) {
  const u = clamp(x*t.sx - .5,0,t.w-1.001), v = clamp(y*t.sy - .5,0,t.h-1.001)
  const l = Math.floor(u), row = Math.floor(v)
  const fx = u-l, fy = v-row, a = (row*t.w+l)*4, b = a+t.w*4
  const src = t.pixels
  for (let c=0; c<3; c++) {
    const upper = src[a+c]!*(1-fx) + src[a+c+4]!*fx
    const lower = src[b+c]!*(1-fx) + src[b+c+4]!*fx
    dest[i+c] = upper*(1-fy) + lower*fy + light
  }
  dest[i+3] = 255
}

// The wall, its normal and the reflected key light all use the same field.
// The fold is confined to the rim. A zero gradient at pinch has no ray offset.
function refract(t: Texture, image: ImageData, view: Projection) {
  const { width:w, height:h, data } = image
  const { field, width, xx,xy,yx,yy } = view
  const { radius:r, a } = field
  const ox = t.x + view.x, oy = t.y + view.y
  for (let j=0; j<w; j++) {
    const x = (j+.5)*width/w - width + r
    const { value,normal:nx } = column(field,x+a)
    if (value > r*2) continue
    for (let row=0; row<h; row++) {
      const y = (row+.5)*2*r/h - r
      const d = value + y*y
      if (d > r*2) continue
      const edge = clamp(1 + d / (.74*r*r))
      const inv = 1 / Math.sqrt(nx*nx+y*y+.08)
      // A shallow convex centre, then a stronger, narrow return at the rim.
      // The central displacement vanishes at the optical axis.
      const offset = .048 + inv * edge*edge*.71 * r
      const dx = x - nx*offset, dy = y - y*offset
      const cosine = ((.55*xx + .835*yx)*nx + (.55*xy + .835*yy)*y)*inv
      const c2 = cosine*cosine
      const light = edge * (edge * (18 + 79*c2*c2*c2) - 20)
      sample(t,data,4*(row*w+j),ox+xx*dx+xy*dy,oy+yx*dx+yy*dy,light)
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
  let source: Texture | undefined, pending = 0
  let visible = typeof IntersectionObserver === 'undefined'
  let current: Projection | undefined, end: Projection | undefined
  function show(first?: Projection, second?: Projection) {
    current = first
    end = second
    if (!source || !first) return
    main.draw(source,first,false)
    if (second) cap.draw(source,second,true)
  }
  function clear() {
    cancelFrame(pending)
    source = undefined
    pending = 0
    main.clear()
    cap.clear()
  }
  function invalidate() {
    clear()
    if (!visible || signal.aborted || !glassAllowed()) return
    pending = requestFrame(() => {
      pending = 0
      source = texture(pair,image)
      show(current,end)
    })
  }
  const intersection = visible ? undefined : new IntersectionObserver(entries => {
    visible = entries[entries.length-1]!.isIntersecting
    invalidate()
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
