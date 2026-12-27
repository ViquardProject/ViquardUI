import { glassAllowed } from '../../dom/preferences.js'

const ns = 'http://www.w3.org/2000/svg'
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
  // Approximate the projected aspect between a held and a travelling
  // lens. Compensate the outward scale of the cap normal separately.
  const aspect = tab ? .92 : 1.17
  width *= aspect
  const radius = Math.min(width, height) / 2
  const flat = width / 2 - radius
  const band = Math.min(tab ? 8 : 11, radius * .58)
  for (let row = 0, i = 0; row < h; row++) {
    const y = ((row + .5) / h - .5) * height
    for (let col = 0; col < w; col++, i += 4) {
      const x = ((col + .5) / w - .5) * width
      const dx = x - Math.max(-flat, Math.min(flat,x))
      const length = Math.sqrt(dx * dx + y * y)
      const t = Math.min(1, Math.max(0, 1 - (radius - length) / band))
      const amount = 127 * t * t * (1.5 - .5 * t) / (length || 1)
      image.data[i] = 127.5 - dx * amount / aspect
      image.data[i + 1] = 127.5 - y * amount
      image.data[i + 3] = 255
    }
  }
  ctx.putImageData(image,0,0)
  return canvas.toDataURL()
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
  image.setAttribute('height',String(height))
  image.setAttribute('href',data)
  image.setAttribute('preserveAspectRatio','none')
  image.setAttribute('result','normal')
  const warp = document.createElementNS(ns,'feDisplacementMap')
  warp.setAttribute('in','SourceGraphic')
  warp.setAttribute('in2','normal')
  warp.setAttribute('xChannelSelector','R')
  warp.setAttribute('yChannelSelector','G')
  filter.append(image,warp)
  svg.append(filter)
  const host = scope instanceof ShadowRoot ? scope : document.body
  host.append(svg)
  return { svg, warp, texture:{width,height,data}, url:'url(#' + id + ')' }
}

// Paint a broad wash above and below the ink, leaving the centre clear.
// CSS moves it with the lens, so no per-frame pixel loop or readback.
function highlight(width: number, height: number) {
  const canvas = document.createElement('canvas')
  const density = Math.min(2,Math.max(1.5,window.devicePixelRatio))
  canvas.width = Math.ceil(width * 1.42 * density)
  canvas.height = Math.ceil(height * 1.36 * density)
  canvas.style.cssText = 'display:block;width:100%;height:100%'
  const ctx = canvas.getContext('2d')
  if (!ctx?.roundRect) return
  ctx.scale(canvas.width / width, canvas.height / height)
  const light = ctx.createLinearGradient(0,0,0,height)
  light.addColorStop(0,'#ffffff30')
  light.addColorStop(.32,'#ffffff00')
  light.addColorStop(.72,'#ffffff00')
  light.addColorStop(1,'#ffffff1c')
  ctx.fillStyle = light
  ctx.beginPath()
  ctx.roundRect(0,0,width,height,height / 2)
  ctx.fill()
  return canvas
}

// A folded dock needs no live filter or canvas. Keep only the encoded
// field for the same slot size, including a player showing its scrubber.
function folded(bar: HTMLElement) {
  return bar.matches('[data-compact],[data-collapsed],.vq-nav-player[data-seeking] .vq-track-tabs') && glassAllowed()
}

export function labelProjection(bar: HTMLElement, signal: AbortSignal) {
  const shell = bar.querySelector<HTMLElement>('.vq-nav-glass')
  const rim = shell?.querySelector<HTMLElement>('.vq-nav-rim')
  const face = shell?.querySelector<HTMLElement>('.vq-nav-face')
  if (!shell || !rim || !face || !bar.matches('.vq-nav-dock, [role=tablist]')) return
  const tab = bar.getAttribute('role') === 'tablist'
  let map: ReturnType<typeof field>, canvas: HTMLCanvasElement | undefined
  let compact: Texture | undefined
  let depth = 0
  function hide() {
    face!.style.removeProperty('filter')
    shell!.removeAttribute('data-prism')
    canvas?.remove()
    depth = 0
  }
  function clear() {
    hide()
    map?.svg.remove()
    map = compact = undefined
    if (canvas) canvas.width = canvas.height = 0
    canvas = undefined
  }
  function resize({width,height}: DOMRectReadOnly) {
    const active = depth
    const saved = map?.texture ?? compact
    clear()
    if (!width && saved && folded(bar)) compact = saved
    if (width < 42 || width > 165 || height < 24 || height > 64 || !bar.hasAttribute('data-vq-liquid')) return
    try {
      canvas = highlight(width,height)
      map = field(shell!,width,height,tab,saved)
    } catch { return clear() }
    if (active) render(active)
  }
  function render(lift: number) {
    if (lift < .008) {
      if (depth) hide()
      // A policy change while folded produces no resize notification.
      if (compact && !glassAllowed()) compact = undefined
      return
    }
    depth = lift
    if (!canvas) return
    if (!canvas.parentNode) {
      rim!.append(canvas)
      shell!.dataset.prism = ''
      if (map) face!.style.filter = map.url
    }
    if (!face!.style.filter) return
    // Keep the displaced copy close to the stationary ink as a cap crosses
    // a symbol. The displacement map uses at most half the scale per axis.
    const scale = String((tab ? 4 : 5) * Math.min(1,1.45 * lift))
    if (map && map.warp.getAttribute('scale') !== scale) map.warp.setAttribute('scale',scale)
  }
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => resize(entries[0]!.contentRect))
  size?.observe(shell)
  signal.addEventListener('abort', () => { size?.disconnect(); clear() }, { once:true })
  return render
}
