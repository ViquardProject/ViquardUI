import { lens } from './photo-rays.js'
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
  // The column can enter with different horizontal and vertical scales.
  // Cache the crop in layout pixels. Neither the cover nor the toolbar
  // receives a resize event when their shared transform finishes.
  const style = getComputedStyle(frame)
  const coverWidth = parseFloat(style.width), coverHeight = parseFloat(style.height)
  const sx = coverWidth / cover.width, sy = coverHeight / cover.height
  return {width:width*sx,height:height*sy,dx:(left-cover.left)*sx-coverWidth/2,
    dy:(top-cover.top)*sy-coverHeight/2,coverWidth,coverHeight}
}
type Placement = NonNullable<ReturnType<typeof placement>>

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
    const padX = plate.width*rays.pad/(w*scale), padY = plate.height*rays.pad/(h*scale)
    source.clearRect(0,0,sw,sh)
    source.drawImage(img,x-padX,y-padY,plate.width/scale+2*padX,plate.height/scale+2*padY,0,0,sw,sh)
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
