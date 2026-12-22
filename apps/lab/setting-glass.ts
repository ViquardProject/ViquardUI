import { previewPixels } from '../../packages/tokens/budget.js'
import { glassAllowed as enabled } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { box, intersects, measure, paintScene, type Rect } from './scenery.js'

/** Some engines accept backdrop-filter but fail to blur fixed descendants. */
export const needsProjection = () => !CSS.supports('backdrop-filter: blur(1px)') ||
  CSS.supports('(-webkit-backdrop-filter: blur(1px)) or (-moz-appearance: none)')

type Brush = CanvasRenderingContext2D
type Layer = 'setting' | 'player' | 'tool' | 'pane'
interface Shape extends Rect { radius: number }
const root = document.documentElement
const modes = ['data-tier','data-theme','data-accent','data-contrast','data-solid','data-motion','data-scenery','data-collapsed',
  'data-private','contenteditable','dir']
const tint = () => Number(root.style.getPropertyValue('--vq-glass-tint') || '.5')

function brush() {
  return document.createElement('canvas').getContext('2d')
}

function size(p: Brush, width: number, height: number, scale: number, pad = 0) {
  const w = Math.max(1,Math.floor((width + 2*pad)*scale)), h = Math.max(1,Math.floor((height + 2*pad)*scale))
  if (p.canvas.width !== w) p.canvas.width = w
  if (p.canvas.height !== h) p.canvas.height = h
  const sx = w / (width + 2*pad), sy = h / (height + 2*pad)
  p.setTransform(sx,0,0,sy,pad*sx,pad*sy)
}

// Halve with bilinear filtering at every pass. A single large downscale can
// skip narrow strokes entirely and make the centre flicker during scrolling.
function diffuse(low: Brush, source: HTMLCanvasElement, area: Rect, spread: number) {
  let w = Math.ceil(source.width/2), h = Math.ceil(source.height/2)
  if (low.canvas.width !== w) low.canvas.width = w
  if (low.canvas.height !== h) low.canvas.height = h
  low.drawImage(source,0,0,w,h)
  while (w > (area.w + 32)/spread && h > 1) {
    const x = Math.ceil(w/2), y = Math.ceil(h/2)
    low.drawImage(low.canvas,0,0,w,h,0,0,x,y)
    w = x
    h = y
  }
  return { canvas:low.canvas,w,h }
}

// The centre transmits softly magnified colour. Toward the boundary, rays
// sample progressively deeper points inside this rounded rectangle.
function rim(dst: Brush, source: HTMLCanvasElement, {x,y,w,h,radius}: Shape, area: Rect,
  strength: number, offset: number, fine: boolean) {
  const sx = source.width / (area.w + 32), sy = source.height / (area.h + 32)
  const steps = fine ? 6 : 4, depth = Math.min(8,h * .16,w * .16)
  for (let i = 0; i < steps; i++) {
    const a = i * depth / steps, b = (i+1) * depth / steps
    const slope = 1 - (i + .4) / steps
    const bend = slope * slope * depth * 1.2
    dst.save()
    box(dst,x+a,y+a,w-2*a,h-2*a,radius-a)
    if (dst.roundRect) dst.roundRect(x+b,y+b,w-2*b,h-2*b,Math.max(0,radius-b))
    else dst.rect(x+b,y+b,w-2*b,h-2*b)
    dst.clip('evenodd')
    dst.globalAlpha = slope * strength
    dst.drawImage(source,(x+16)*sx,(y+16)*sy,w*sx,h*sy,x-bend,y-bend+offset*slope,w+2*bend,h+2*bend)
    dst.restore()
  }
}

function optics(layer: Layer, menu = false) {
  const dst = brush(), source = brush(), low = brush()
  if (!dst || !source || !low) return
  const canvas = dst.canvas
  canvas.setAttribute('aria-hidden','true')
  canvas.setAttribute('data-' + layer + '-glass','')
  let rows: ReturnType<typeof measure> = [], start = NaN, zoomable = false
  function draw(area: Rect, shapes: Shape[], dirty: boolean, shift: number, panes: number, wash: number) {
    if (!dst || !source || !low) return
    const fine = root.dataset.tier === 'L2', dark = root.dataset.theme === 'dark'
    const budget = previewPixels.projection[fine ? 'L2' : 'L1']
    const cap = layer === 'pane' ? budget.pane / panes : budget[layer]
    const scale = Math.min(1, Math.sqrt(cap / ((area.w + 32) * (area.h + 32))))
    size(dst,area.w,area.h,scale)
    size(source,area.w,area.h,scale,16)
    if (dirty || !Number.isFinite(start) || Math.abs(area.y - start) > 192) {
      start = area.y
      rows = measure({ x:area.x - 16, y:start - 208, w:area.w + 32, h:area.h + 416 })
    }
    zoomable = paintScene(source,rows,area,dark)
    const soft = wash && diffuse(low,source.canvas,area,menu ? 7 : 10)
    dst.clearRect(0,0,area.w,area.h)
    const density = tint()
    for (const shape of shapes) {
      if (soft) {
        dst.save()
        box(dst,shape.x,shape.y,shape.w,shape.h,shape.radius)
        dst.clip()
        const transmission = dark ? .30 - .21 * density : .34 - .23 * density
        dst.globalAlpha = Math.min(.74,transmission * wash)
        const lens = Math.min(.035,4/Math.max(shape.w,shape.h))
        const x = shape.x + shape.w/2 + 16, y = shape.y + shape.h/2 + 16
        dst.drawImage(soft.canvas,0,0,soft.w,soft.h,-16-lens*x,-16-lens*y,(area.w + 32)*(1+lens),(area.h + 32)*(1+lens))
        dst.restore()
      }
      const strength = wash ? (menu ? .41 : .59) * Math.sqrt(wash) : .7
      rim(dst,source.canvas,shape,area,strength * (1-.58*density),shift,fine)
    }
  }
  return { canvas,draw,hasCover:() => zoomable }
}

function bounds(panel: HTMLElement, layer: Layer) {
  // Use the final panel position during the opening transform. Top-layer
  // popovers use viewport coordinates, while settings follow the sticky bar.
  const parent = panel.offsetParent
  const w = panel.offsetWidth, h = panel.offsetHeight
  if (layer === 'pane' || layer === 'player') return { x:panel.offsetLeft + scrollX,y:panel.offsetTop + scrollY,w,h }
  const r = (parent || panel).getBoundingClientRect()
  return { x:r.left + scrollX + (parent ? panel.offsetLeft : 0), y:r.top + scrollY + (parent ? panel.offsetTop : 0),w,h }
}

// A popup can reuse one settled image for its departure animation. A moving
// backdrop uses the canvas directly. Lists keep their option children intact
// and wait for scrolling to stop before encoding a fresh background.
function expose(panel: HTMLElement, canvas: HTMLCanvasElement, pane: boolean, scroll: boolean) {
  function settle() {
    if (!enabled() || !panel.isConnected) return
    panel.style.setProperty('--vq-environment','url("' + canvas.toDataURL() + '")')
    canvas.remove()
  }
  if (pane && scroll && panel.matches('.vq-choices,[role=listbox],ul,ol')) return window.setTimeout(settle,125)
  if (pane && !scroll) { settle(); return 0 }
  if (!canvas.isConnected) {
    if (panel.scrollTop) canvas.style.transform = 'translateY(' + panel.scrollTop + 'px)'
    panel.prepend(canvas)
  }
  if (pane) {
    panel.style.removeProperty('--vq-environment')
    return window.setTimeout(settle,125)
  }
  return 0
}

function attach(panel: HTMLElement, signal: AbortSignal, layer: Layer) {
  let surface: ReturnType<typeof optics>
  const pane = layer === 'pane', live = layer === 'player' && panel.hasAttribute('data-live')
  const menu = panel.matches('.vq-nav-menu,.vq-union-menu,.vq-choices,.vq-nav-sheet[data-fine]')
  let frame = 0, timer = 0, dirty = true, moving = false, key = '', lastY = scrollY, radius = 0
  let area: Rect | undefined
  function clear() {
    clearTimeout(timer)
    cancelFrame(frame)
    frame = 0
    surface?.canvas.remove()
    surface = area = undefined
    if (pane) panel.style.removeProperty('--vq-environment')
  }
  function render() {
    frame = 0
    if (!enabled() || panel.hidden) return clear()
    // Fixed bars and the sticky settings shell share the window's delta.
    // Re-read layout only for an actual invalidation or a moving popup.
    const next: Rect = !pane && !dirty && area ? { ...area,y:area.y + scrollY - lastY } : bounds(panel,layer)
    if (next.w < 28 || next.h < 24 || panel.matches('[data-full]')) return clear()
    const full = panel.hasAttribute(root.dataset.tier === 'L2' ? 'data-frost' : 'data-small')
    const state = [next.x,next.y,next.w,next.h,tint(),full].join('/')
    const changed = dirty || area?.x !== next.x || area?.w !== next.w || area?.h !== next.h
    const scroll = moving
    moving = dirty = false
    if (pane && !changed && key === state) return
    surface ??= optics(layer,menu)
    if (!surface) return
    const { canvas,draw } = surface
    key = state
    area = next
    if (changed) {
      // A morph compensates for the scale with elliptical radii. The cached
      // projection needs the destination corners, even on the first frame.
      const style = getComputedStyle(panel)
      const curve = panel.classList.contains('vq-union-menu') ? style.getPropertyValue('--vq-panel-radius') : style.borderTopLeftRadius
      radius = Math.min(next.h/2,parseFloat(curve) || 0)
    }
    const shift = pane || live ? 0 : Math.min(2,Math.max(-2,(scrollY - lastY) * .09))
    lastY = scrollY
    const wash = menu ? (full && !needsProjection() ? .62 : 1.83) :
      pane ? (full ? 1.35 : 2.05) : layer === 'player' ? (root.dataset.theme === 'dark' ? 3 : 2.3) : 1
    draw(next,[{x:0,y:0,w:next.w,h:next.h,radius}],changed,shift,panel.dataset.vqPane === '3' ? 3 : 1,live ? 0 : wash)
    clearTimeout(timer)
    timer = expose(panel,canvas,pane,scroll)
    if (shift) schedule()
  }
  function schedule(stale = false, scroll = false) {
    dirty ||= stale
    moving ||= scroll
    if (!enabled()) return clear()
    if (!frame) frame = requestFrame(render)
  }
  observe(panel,signal,schedule,() => area,() => surface?.hasCover())
  signal.addEventListener('abort',clear,{once:true})
  // Let focus and scroll locking finish before measuring the new drawer.
  if (panel.classList.contains('lab-side-panel')) schedule()
  else render()
}

function observe(panel: HTMLElement, signal: AbortSignal, schedule: (stale?: boolean,scroll?: boolean) => void,
  area: () => Rect | undefined, hasCover: () => boolean | undefined) {
  const main = document.getElementById('lab-main')!
  const invalidate = () => schedule(true)
  const view = new MutationObserver(entries => schedule(entries.some(entry => entry.target !== panel)))
  view.observe(root,{attributeFilter:modes})
  view.observe(document.body,{subtree:true,attributeFilter:['data-private','contenteditable']})
  view.observe(panel,{attributeFilter:['data-full','data-vq-pane']})
  const content = new MutationObserver(entries => {
    let zoom = false
    for (const entry of entries) {
      const node = entry.target instanceof Element ? entry.target : entry.target.parentElement
      // Disposable lens canvases never contribute to the sampled background.
      if (!node || node.closest('.lab-toolbar,.song-panel,[data-vq-pane],.vq-nav-reflection,.vq-nav-glass,.vq-adjust-bend,.pjt-input,#doc-stage')) continue
      // Zoom text has a reserved width. The photo and header share a cached
      // frame, so repaint its contents without measuring the whole matrix.
      if (!entry.attributeName && node.matches('.var-zoom > span')) { zoom = true; continue }
      if (entry.attributeName || node.closest('.lab-section,.song-library,.var-matrix,.pjt-tree-body')) return invalidate()
    }
    if (zoom && hasCover()) schedule()
  })
  content.observe(main,{subtree:true,childList:true,characterData:true,
    attributeFilter:['hidden','data-playing','data-scene','open']})
  const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(invalidate) : null
  resize?.observe(panel)
  resize?.observe(document.body)
  main.addEventListener('load',e => {
    if (e.target instanceof HTMLImageElement && e.target.matches('[data-cover],[data-art]')) invalidate()
  },{signal,capture:true})
  document.getElementById('lab-tint')?.addEventListener('input',() => schedule(),{signal})
  main.addEventListener('change',invalidate,{signal})
  window.addEventListener('resize',invalidate,{signal})
  if (panel.classList.contains('lab-side-panel')) {
    panel.addEventListener('scroll',() => {
      const canvas = panel.querySelector<HTMLElement>(':scope > [data-setting-glass]')
      if (canvas) canvas.style.transform = 'translateY(' + panel.scrollTop + 'px)'
    },{signal,passive:true})
  }
  document.addEventListener('scroll',event => {
    if (event.target === document) return schedule(false,true)
    const port = event.target
    if (!(port instanceof Element) || !main.contains(port) || panel.contains(port) || !enabled() ||
      port.closest('[data-private],[contenteditable],input,textarea,.lab-toolbar,.song-panel,[data-vq-pane]')) return
    const r = port.getBoundingClientRect(), view = area()
    if (!view || intersects({ x:r.left + scrollX,y:r.top + scrollY,w:r.width,h:r.height },view)) schedule(true,true)
  },{signal,passive:true,capture:true})
  document.addEventListener('visibilitychange',invalidate,{signal})
  signal.addEventListener('abort',() => {
    view.disconnect()
    content.disconnect()
    resize?.disconnect()
  },{once:true})
}

export function settingGlass(panel: HTMLElement, signal: AbortSignal) {
  let active: AbortController | undefined
  signal.addEventListener('abort', () => active?.abort(), { once: true })
  return (show: boolean) => {
    // Only the drawer reverses with the same projection. The player also
    // calls show(true) when switching between edge-only and full sampling.
    if (show && active && panel.classList.contains('lab-side-panel')) return
    active?.abort()
    active = show ? new AbortController() : undefined
    if (active) attach(panel,active.signal,panel.classList.contains('song-panel') ? 'player' : 'setting')
  }
}

// Keep the last shared strip while the header overlaps content. Only resample
// on a change to the geometry, source or scroll position. Never cover the title.
function tools(main: HTMLElement, signal: AbortSignal) {
  const bar = main.querySelector<HTMLElement>('.lab-toolbar')!
  const targets = '.lab-search,.lab-display,.lab-rail-toggle,#lab-open,#lab-scene-tools :is(.vq-toolgroup,[data-overflow])'
  let surface: ReturnType<typeof optics>, frame = 0, dirty = true
  let shapes: Shape[] = [], area: Rect | undefined
  function stop() {
    cancelFrame(frame)
    frame = 0
    surface?.canvas.remove()
    surface = area = undefined
  }
  function visible() {
    return enabled() && scrollY > 0 && !main.inert &&
      !main.matches('[data-scene=document],[data-scene=project]')
  }
  function draw() {
    frame = 0
    if (!visible()) return stop()
    if (dirty || !area) {
      const r = bar.getBoundingClientRect()
      area = { x:r.left + scrollX,y:scrollY,w:r.width,h:r.height }
      shapes = []
      for (const node of bar.querySelectorAll<HTMLElement>(targets)) {
        const b = node.getBoundingClientRect()
        if (b.width && b.height) shapes.push({x:b.left-r.left,y:b.top-r.top,w:b.width,h:b.height,radius:b.height/2})
      }
    }
    if (!shapes.length || !area.w || !area.h) return stop()
    area.y = scrollY
    surface ??= optics('tool')
    if (!surface) return
    surface.draw(area,shapes,dirty,0,1,2.35)
    dirty = false
    if (!surface.canvas.isConnected) bar.append(surface.canvas)
  }
  function schedule(stale = false) {
    dirty ||= stale
    if (!visible()) return stop()
    if (!frame) frame = requestFrame(draw)
  }
  const reset = new MutationObserver(() => schedule(true))
  reset.observe(bar,{attributeFilter:['class']})
  reset.observe(main,{attributeFilter:['inert','data-scene']})
  reset.observe(bar.querySelector('#lab-scene-tools')!,{subtree:true,childList:true,attributeFilter:['hidden']})
  observe(bar,signal,schedule,() => area,() => surface?.hasCover())
  signal.addEventListener('abort',() => { reset.disconnect(); stop() },{once:true})
  schedule(true)
}

// Registration also survives temporary accessibility changes on an open
// popup. A detached or closed panel releases all sampling and scroll listeners.
export function paneGlass(main: HTMLElement, signal: AbortSignal) {
  const jobs = new Map<HTMLElement,AbortController>()
  const cleanup = new MutationObserver(() => {
    for (const [panel,ctl] of jobs) {
      if (panel.isConnected && !panel.hidden && (!(panel instanceof HTMLDialogElement) || panel.open)) continue
      ctl.abort()
      jobs.delete(panel)
    }
    if (!jobs.size) cleanup.disconnect()
  })
  const layouts = new MutationObserver(entries => {
    for (const entry of entries) {
      const panel = entry.target
      if (!(panel instanceof HTMLElement) || !panel.isConnected || panel.hidden || jobs.has(panel)) continue
      if (!jobs.size) cleanup.observe(main,{subtree:true,childList:true,attributeFilter:['hidden','open']})
      const ctl = new AbortController()
      jobs.set(panel,ctl)
      attach(panel,ctl.signal,'pane')
    }
  })
  layouts.observe(main,{subtree:true,attributeFilter:['data-vq-pane']})
  tools(main,signal)
  signal.addEventListener('abort',() => {
    layouts.disconnect()
    cleanup.disconnect()
    for (const ctl of jobs.values()) ctl.abort()
    jobs.clear()
  },{once:true})
}
