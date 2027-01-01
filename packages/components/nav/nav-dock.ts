import { fitsLensField, sceneLens, type LensFrame } from './nav-scene.js'
import { glassAllowed } from '../../dom/preferences.js'
import { limitDetail } from '../../dom/pressure.js'

const ns = 'http://www.w3.org/2000/svg'
// Match the taller filter surface in nav-tabs.css. Its inverse vertical
// scale keeps the physical displacement and blur in the original units.
const tabRasterY = 1.5
let serial = 0

// The field holds directions only. Its centre is neutral, and the slopes
// at the shoulders join the straight upper and lower edges continuously.
// The filter acts on the selected, local vector artwork, never on the page.
function normals(width: number, height: number, tab: boolean) {
  const canvas = document.createElement('canvas')
  const w = canvas.width = Math.round(width * 1.5)
  const h = canvas.height = Math.round(height * 1.5)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const image = ctx.createImageData(w, h)
  const pixels = new Uint32Array(image.data.buffer)
  // Approximate the projected aspect between a held and a travelling
  // lens. Compensate the outward scale of the cap normal separately.
  const aspect = tab ? .82 : 1.17
  const horizontal = aspect * (tab ? tabRasterY : 1)
  width *= aspect
  const radius = Math.min(width, height) / 2
  const flat = width / 2 - radius
  // The compact tab lifts higher than the dock. Let the curved band
  // reach both glyph runs without softening the flat centre.
  const band = tab ? Math.min(12,radius * .8) : Math.min(11,radius * .58)
  for (let row = 0, i = 0; row < h; row++) {
    const y = ((row + .5) / h - .5) * height
    for (let col = 0; col < w; col++, i += 4) {
      const x = ((col + .5) / w - .5) * width
      const dx = x - Math.max(-flat, Math.min(flat,x))
      const length = Math.sqrt(dx * dx + y * y)
      const t = Math.min(1, Math.max(0, 1 - (radius - length) / band))
      const amount = 127 * t * t * (1.5 - .5 * t) / (length || 1)
      image.data[i] = 127.5 - dx * amount / horizontal
      image.data[i + 1] = 127.5 - y * amount
      image.data[i + 2] = 255 * t * t
      image.data[i + 3] = 255
      // Along a straight edge every column has the very same normal.
      // Copy the clamped RGBA word, leaving both cap boundaries exact.
      if (dx === 0 && col + 2 < w - col) {
        const count = w - 2 * col - 2
        pixels.fill(pixels[i / 4]!, i / 4 + 1, i / 4 + count + 1)
        col += count
        i += count * 4
      }
    }
  }
  ctx.putImageData(image,0,0)
  return canvas.toDataURL()
}

// Use the unused blue channel for the loss of focus at grazing angles.
// Mix premultiplied samples so the centre stays sharp and the softened
// silhouette cannot double the opacity of a half-covered stroke.
function soften(filter: SVGFilterElement, tab: boolean) {
  const blur = document.createElementNS(ns,'feGaussianBlur')
  blur.setAttribute('stdDeviation',tab ? '.55 ' + .55 * tabRasterY : '.9')
  blur.setAttribute('result','soft')
  const mask = document.createElementNS(ns,'feColorMatrix')
  mask.setAttribute('in','normal')
  mask.setAttribute('values','0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0')
  mask.setAttribute('result','edge')
  filter.append(blur,mask)
  for (const part of ['soft','sharp']) {
    const layer = document.createElementNS(ns,'feComposite')
    layer.setAttribute('in',part)
    layer.setAttribute('in2','edge')
    layer.setAttribute('operator',part === 'soft' ? 'in' : 'out')
    layer.setAttribute('result',part + 'Part')
    filter.append(layer)
  }
  const mix = document.createElementNS(ns,'feComposite')
  mix.setAttribute('in2','softPart')
  mix.setAttribute('operator','arithmetic')
  mix.setAttribute('k2','1')
  mix.setAttribute('k3','1')
  filter.append(mix)
}

type Texture = { width: number, height: number, data: string }

// Make a single small map for each visible lens size. One displacement
// affects text and symbols together, including any font/theme changes.
function field(shell: HTMLElement, width: number, height: number, tab: boolean, saved?: Texture) {
  if (typeof SVGFEDisplacementMapElement === 'undefined') return
  const data = saved?.width === width && saved.height === height ? saved.data : normals(width,height,tab)
  if (!data) return
  const root = shell.getRootNode()
  const scope = root instanceof ShadowRoot ? root : document
  let id: string
  do { id = 'vq-lens-map-' + ++serial } while (scope.getElementById(id))
  const svg = document.createElementNS(ns,'svg')
  svg.setAttribute('aria-hidden','true')
  svg.style.cssText = 'position:absolute;inset:0;width:0;height:0;pointer-events:none'
  const filter = document.createElementNS(ns,'filter')
  filter.id = id
  for (const key of ['width','height']) filter.setAttribute(key,'100%')
  for (const key of ['x','y']) filter.setAttribute(key,'0')
  filter.setAttribute('color-interpolation-filters','sRGB')
  const image = document.createElementNS(ns,'feImage')
  // WebKit can otherwise size the map to the overflowing row of icons.
  // Bind the texture to the unscaled face, including its *left* cap.
  image.setAttribute('x','0')
  image.setAttribute('y','0')
  image.setAttribute('width',String(width))
  image.setAttribute('height',String(tab ? height * tabRasterY : height))
  image.setAttribute('href',data)
  image.setAttribute('preserveAspectRatio','none')
  image.setAttribute('result','normal')
  const warp = document.createElementNS(ns,'feDisplacementMap')
  warp.setAttribute('in','SourceGraphic')
  warp.setAttribute('in2','normal')
  warp.setAttribute('xChannelSelector','R')
  warp.setAttribute('yChannelSelector','G')
  warp.setAttribute('result','sharp')
  filter.append(image,warp)
  // At the first pressure warning keep the displacement and omit only
  // the five extra passes that soften the very edge. Select the graph
  // before showing the lens, never in the middle of a grab or reversal.
  const detail = (enabled: boolean) => {
    if (!enabled) while (warp.nextSibling) warp.nextSibling.remove()
    else if (!warp.nextSibling) soften(filter,tab)
  }
  // Build the graph while it is detached. The first pointer frame only
  // connects the prepared filter and adjusts its displacement.
  detail(!limitDetail())
  svg.append(filter)
  const host = scope instanceof ShadowRoot ? scope : document.body
  host.append(svg)
  // The lens can travel at full displacement for the entire drag.
  // Don't read back or serialize the SVG attribute on that plateau.
  let strength = 0
  const scale = (lift: number) => {
    const next = lift*(2-lift)
    if (strength === next) return
    strength = next
    warp.setAttribute('scale',String((tab ? 5.5 * tabRasterY : 10.5) * strength))
  }
  return { svg, scale, detail, texture:{width,height,data}, url:'url(#' + id + ')' }
}

// A fine highlight follows the contour. Paint it once at the local scale.
// CSS moves it with the lens, so no per-frame pixel loop or readback.
function contour(width: number, height: number, tab: boolean) {
  const canvas = document.createElement('canvas')
  const density = Math.min(2,Math.max(1.5,window.devicePixelRatio))
  canvas.width = Math.ceil(width * 1.42 * density)
  canvas.height = Math.ceil(height * 1.36 * density)
  canvas.style.cssText = 'display:block;width:100%;height:100%'
  const ctx = canvas.getContext('2d')
  if (!ctx?.roundRect) return
  ctx.scale(canvas.width / width, canvas.height / height)
  const light = ctx.createLinearGradient(0,0,width,height)
  for (const [stop, color] of [[0,'#ffffff5c'],[.29,'#ffffff24'],[.48,'#ffffff0e'],[.71,'#ffffff20'],[1,'#ffffff53']] as const) {
    light.addColorStop(stop,color)
  }
  ctx.strokeStyle = light
  ctx.lineWidth = tab ? .85 : 1
  ctx.beginPath()
  ctx.roundRect(.65,.65,width - 1.3,height - 1.3,height / 2)
  ctx.stroke()
  return canvas
}

// A folded dock needs no live filter or canvas. Keep only the encoded
// field for the same slot size, including a player showing its scrubber.
function folded(bar: HTMLElement) {
  return bar.matches('[data-compact],[data-collapsed],.vq-nav-player[data-seeking] .vq-track-tabs') && glassAllowed()
}

function layers(bar:HTMLElement) {
  const shell = bar.querySelector<HTMLElement>('.vq-nav-glass')
  const rim = shell?.querySelector<HTMLElement>('.vq-nav-rim')
  const face = shell?.querySelector<HTMLElement>('.vq-nav-face')
  if (!shell || !rim || !face || !bar.matches('.vq-nav-dock, [role=tablist]')) return
  return {shell,rim,face}
}

// The ornament and label displacement are optional. A WebKit canvas
// without roundRect or SVG filters can still trace the scene underneath.
function decoration(shell:HTMLElement, {width,height}:DOMRectReadOnly, tab:boolean, saved?:Texture) {
  if (!fitsLensField(width,height)) return {}
  let canvas: HTMLCanvasElement | undefined
  try { canvas = contour(width,height,tab) } catch { canvas = undefined }
  try { return {canvas,map:field(shell,width,height,tab,saved)} }
  catch { return {canvas,map:undefined} }
}

// A vertical move or repeated horizontal sample can wake a settled
// hold. The scene observer handles a late photo independently.
function samePose(pose:LensFrame | undefined, frame:LensFrame) {
  return pose && pose.lift === frame.lift && pose.offset === frame.offset &&
    pose.stretch === frame.stretch && pose.gleam === frame.gleam
}

// A split pane can briefly have zero width. Release its pixels, but
// retain the current pose even when a stationary hold has no next tick.
export function labelProjection(bar:HTMLElement,signal:AbortSignal) {
  const nodes=layers(bar)
  if(!nodes)return
  const {shell,rim,face}=nodes
  const tab = bar.getAttribute('role') === 'tablist'
  let map: ReturnType<typeof field>, canvas: HTMLCanvasElement | undefined, compact: Texture | undefined
  let scene: ReturnType<typeof sceneLens>, pose:LensFrame|undefined
  let bounds: DOMRectReadOnly | undefined
  function hide() {
    face.style.removeProperty('filter')
    shell.removeAttribute('data-prism')
    canvas?.remove()
    scene?.close()
    scene = pose = undefined
  }
  function clear() {
    hide()
    map?.svg.remove()
    map = compact = undefined
    if (canvas) canvas.width = canvas.height = 0
    canvas = bounds = undefined
  }
  function resize(rect: DOMRectReadOnly) {
    const active = pose
    const saved = map?.texture ?? compact
    clear()
    if (!rect.width && saved && folded(bar)) compact = saved
    if (!bar.hasAttribute('data-vq-liquid')) return
    if (!rect.width || !rect.height) { pose = active; return }
    bounds = rect
    ;({canvas,map} = decoration(shell,rect,tab,saved))
    if (active) render(active)
  }
  function render(frame:LensFrame) {
    if (frame.lift < .008) {
      if (pose) hide()
      if (compact && !glassAllowed()) compact = undefined
      return
    }
    if (scene && samePose(pose,frame)) return
    pose = frame
    if (!bounds) return
    if (!shell.hasAttribute('data-prism')) {
      if (!glassAllowed()) return
      scene=sceneLens(bar,shell,tab,bounds.width,bounds.height)
      if (canvas) rim.append(canvas)
      shell.dataset.prism = ''
      if (map) {
        map.detail(!limitDetail())
        face.style.filter = map.url
      }
    }
    scene?.draw(frame)
    map?.scale(frame.lift)
  }
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => resize(entries[0]!.contentRect))
  size?.observe(shell)
  signal.addEventListener('abort', () => { size?.disconnect(); clear() }, { once:true })
  return render
}
