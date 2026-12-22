import { glassAllowed, watchPreferences } from '../../packages/dom/preferences.js'
import { previewPixels } from '../../packages/tokens/budget.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { part } from './nav-parts.js'
import { artwork } from './studio-parts.js'
import { photos } from './studio-var-view.js'
import { coverZoom } from './scenery.js'

const root = document.documentElement

// The centred cover zooms around the frame's centre. Cache relative geometry
// only. Page scrolling moves both boxes by the same distance.
function placement(plate: HTMLElement, frame: HTMLElement) {
  const {width,height,left,top} = plate.getBoundingClientRect()
  const cover = frame.getBoundingClientRect()
  if (!width || !height || !cover.width || !cover.height) return
  return {width,height,dx:left-cover.left-cover.width/2,dy:top-cover.top-cover.height/2,
    coverWidth:cover.width,coverHeight:cover.height}
}
type Placement = NonNullable<ReturnType<typeof placement>>

// The wake, horizon or silhouette folds back along the normal of the actual
// capsule. In the centre the map is the identity, including at both end caps.
function lens(w: number, h: number, fine: boolean) {
  const r = h / 2, depth = r * (fine ? .51 : .46)
  // A slightly smaller source softens fine detail beneath the symbols. Cache
  // subpixel coordinates so a moving diagonal doesn't skip whole source rows.
  const sw = Math.max(2,Math.ceil(w*.62)), sh = Math.max(2,Math.ceil(h*.62))
  const origin = new Uint16Array(w*h), fx = new Float32Array(w*h), fy = new Float32Array(w*h)
  for (let y = 0; y < h; y++) {
    const dy = y + .5 - r
    for (let x = 0; x < w; x++) {
      const dx = x + .5 - Math.max(r,Math.min(w - r,x + .5))
      const d = Math.sqrt(dx*dx + dy*dy)
      const t = Math.max(0,Math.min(1,1 - (r-d) / depth))
      const bend = t*t * (fine ? .98 : .87)
      const u = Math.max(0,Math.min(sw-1,(x+.5 - dx*bend)*sw/w - .5))
      const v = Math.max(0,Math.min(sh-1,(y+.5 - dy*bend)*sh/h - .5))
      const left = Math.min(sw-2,Math.floor(u)), top = Math.min(sh-2,Math.floor(v))
      const i = y*w+x
      origin[i] = top*sw + left
      fx[i] = u - left
      fy[i] = v - top
    }
  }
  function project(crop: Uint8ClampedArray, pixels: Uint8ClampedArray) {
    for (let i = 0; i < origin.length; i++) {
      const u = fx[i]!, v = fy[i]!
      for (let c = 0; c < 3; c++) {
        const a = origin[i]!*4 + c, b = a + sw*4
        const top = crop[a]!*(1-u) + crop[a+4]!*u
        const bottom = crop[b]!*(1-u) + crop[b+4]!*u
        pixels[i*4+c] = top*(1-v) + bottom*v
      }
      pixels[i*4+3] = 255
    }
  }
  return { sw, sh, project }
}

// Both buffers are CPU-backed, sized to the glass alone. Never read a page,
// a full cover, a user-provided image or the browser's composited backdrop.
function renderer(w: number, h: number, fine: boolean) {
  const context = (width: number, height: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas.getContext('2d',{ willReadFrequently:true })
  }
  const rays = lens(w,h,fine), {sw,sh} = rays
  const source = context(sw,sh), dest = context(w,h)
  if (!source || !dest) return
  const result = dest.createImageData(w,h)
  const canvas = dest.canvas
  canvas.setAttribute('aria-hidden','true')
  canvas.setAttribute('data-photo-glass','')
  function project(img: HTMLImageElement, plate: Placement, zoom: number) {
    if (!source || !dest) return
    const scale = zoom * Math.max(plate.coverWidth / img.naturalWidth,plate.coverHeight / img.naturalHeight)
    const x = img.naturalWidth/2 + plate.dx / scale
    const y = img.naturalHeight/2 + plate.dy / scale
    source.clearRect(0,0,sw,sh)
    source.drawImage(img,x,y,plate.width / scale,plate.height / scale,0,0,sw,sh)
    rays.project(source.getImageData(0,0,sw,sh).data,result.data)
    dest.putImageData(result,0,0)
    if (canvas.dataset.tone !== img.dataset.tone) canvas.dataset.tone = img.dataset.tone ?? '0'
  }
  return { canvas, fine, project }
}

function localCover(img: HTMLImageElement) {
  const photo = photos.find(item => item.id === img.dataset.art)
  return img.complete && !!img.naturalWidth && !!photo && img.currentSrc === artwork(photo.id)
}

function surface(plate: HTMLElement, img: HTMLImageElement) {
  let layer: ReturnType<typeof renderer>
  let position: Placement | undefined
  function clear() {
    layer?.canvas.remove()
    layer = undefined
    position = undefined
    plate.removeAttribute('data-refracting')
  }
  function draw(reuse: boolean) {
    const frame = reuse && position ? position : placement(plate,img.parentElement!)
    if (!frame) return clear()
    const fine = root.dataset.tier === 'L2'
    const scale = Math.min(fine ? 2 : 1,Math.sqrt((fine ? previewPixels.finePhoto : previewPixels.photo) / (frame.width * frame.height)))
    const w = Math.floor(frame.width * scale), h = Math.floor(frame.height * scale)
    try {
      if (!layer || layer.canvas.width !== w || layer.canvas.height !== h || layer.fine !== fine) {
        clear()
        layer = renderer(w,h,fine)
      }
      if (!layer) return
      position = frame
      layer.project(img,frame,coverZoom(img))
      if (!layer.canvas.parentElement) {
        plate.prepend(layer.canvas)
        plate.setAttribute('data-refracting','')
      }
    } catch {
      // A browser can decline local canvas reads. Keep the normal toolgroup.
      clear()
    }
  }
  return { draw, clear }
}

export function photoGlass(photo: HTMLElement, signal: AbortSignal) {
  const img = part<HTMLImageElement>(photo,'.var-frame img'), frame = img.parentElement!
  const plate = part(photo,'.vq-toolgroup'), bar = plate.parentElement!
  const glass = surface(plate,img)
  let pending = 0, visible = typeof IntersectionObserver !== 'function', known = localCover(img)
  function schedule() {
    if (!pending && !signal.aborted) pending = requestFrame(() => paint(false))
  }
  function paint(reuse: boolean) {
    pending = 0
    if (signal.aborted || !glassAllowed() || bar.dataset.style !== 'glass' || !known ||
      img.closest('[hidden],[data-private],[contenteditable]')) return glass.clear()
    if (!visible) return
    glass.draw(reuse)
    if (!reuse && frame.getAnimations?.().some(a => a.playState === 'running')) schedule()
  }
  function load() {
    known = localCover(img)
    schedule()
  }
  const change = new MutationObserver(events => {
    if (events.some(e => e.attributeName === 'src' || e.attributeName === 'data-art')) return load()
    // The slider already coalesces moves in rAF. Deliver its transform to the
    // lens before the same paint instead of lagging one frame behind the photo.
    if (!events.some(e => e.target === bar || e.target.contains(img))) return
    // Structural changes, resizes and photo slides always refresh the boxes.
    // While zooming avoid forcing layout after every slider write.
    const reuse = !pending && events.every(e => e.target === img && e.attributeName === 'style')
    cancelFrame(pending)
    paint(reuse)
  })
  change.observe(img,{attributeFilter:['src','data-art','data-tone','style']})
  change.observe(bar,{attributeFilter:['data-style']})
  change.observe(root,{attributeFilter:['data-private','contenteditable']})
  change.observe(document.body,{subtree:true,attributeFilter:['data-private','contenteditable','hidden']})
  const size = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : undefined
  size?.observe(plate)
  size?.observe(frame)
  const onScreen = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    visible = entries[entries.length - 1]!.isIntersecting
    if (visible) schedule()
  },{rootMargin:'80px'}) : undefined
  onScreen?.observe(photo)
  img.addEventListener('load',load,{signal})
  img.addEventListener('error',load,{signal})
  window.addEventListener('resize',schedule,{signal})
  watchPreferences(schedule,signal)
  signal.addEventListener('abort', () => {
    cancelFrame(pending)
    change.disconnect()
    size?.disconnect()
    onScreen?.disconnect()
    glass.clear()
  },{once:true})
  schedule()
}
