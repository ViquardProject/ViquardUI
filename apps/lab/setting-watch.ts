import { projecting } from './surfaces-projection.js'
import { glassAllowed as enabled } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { overlaps, type Rect } from './scenery.js'

const modes = ['data-tier','data-theme','data-accent','data-contrast','data-solid','data-motion','data-scenery','data-collapsed',
  'data-private','contenteditable','dir']

interface Surface {
  card: (node: Element) => Rect | undefined
  hasCover: () => boolean
}

type Schedule = (stale?: boolean, scroll?: boolean) => void

// A busy compositor can deliver the idle timer before the next paint.
// Only a live canvas needs a frame boundary before switching to a PNG.
export function settleAfterScroll(publish: () => void, live: boolean) {
  let frame = 0
  const timer = window.setTimeout(() => {
    if (live) frame = requestFrame(publish)
    else publish()
  },125)
  return () => {
    clearTimeout(timer)
    cancelFrame(frame)
  }
}

// Viewport changes run before the frame, size notifications afterwards.
// Projection uses the destination box, not the opening transform. Match
// the same units when deciding whether a delivery repeats that measurement.
function watchSize(panel: HTMLElement, signal: AbortSignal, area: () => Rect | undefined, invalidate: () => void) {
  const rounded = !panel.classList.contains('lab-toolbar')
  let body: DOMRect | undefined
  const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(entries => {
    for (const entry of entries) {
      const size = entry.borderBoxSize?.[0]
      const box = area()
      if (!size || !body || !box) return invalidate()
      const own = entry.target === panel
      const w = own && rounded ? Math.round(size.inlineSize) : size.inlineSize
      const h = own && rounded ? Math.round(size.blockSize) : size.blockSize
      if (w !== (own ? box.w : body.width) || h !== (own ? box.h : body.height)) return invalidate()
    }
  }) : null
  resize?.observe(panel)
  resize?.observe(document.body)
  window.addEventListener('resize',invalidate,{signal})
  signal.addEventListener('abort',() => resize?.disconnect(),{once:true})
  return () => { if (resize) body = document.body.getBoundingClientRect() }
}

function watchContent(main: HTMLElement, signal: AbortSignal, schedule: Schedule, surface: () => Surface | undefined,
  intersects: (node: Element) => boolean) {
  const content = new MutationObserver(entries => {
    let zoom = false
    for (const entry of entries) {
      const node = entry.target instanceof Element ? entry.target : entry.target.parentElement
      // A private example contributes its card rectangle and public
      // heading only. Observe geometry separately from row/text changes.
      if (!node || (typeof ResizeObserver === 'function' && node.closest('.lab-stage[data-private]'))) continue
      if (node.closest('.lab-toolbar,.song-panel,[data-vq-pane],.vq-nav-reflection,.vq-nav-glass,.vq-adjust-thumb,.vq-union-film,.lab-lens-skin,.pjt-input,#doc-stage')) continue
      // Segmented lettering lives beside the slots, outside the thumb.
      if (entry.type === 'childList' && [...entry.addedNodes,...entry.removedNodes].every(child =>
        child instanceof HTMLCanvasElement && child.classList.contains('vq-adjust-glyphs'))) continue
      // The track list contributes ink. Playback symbols, titles and elapsed time
      // stay in fixed cells outside the backdrop's set of public labels.
      if (!entry.attributeName && node.closest('.vq-playing [data-seek],.vq-playing [data-play]')) continue
      if (entry.attributeName === 'aria-current' && !node.matches('[data-track]')) continue
      if ((node.matches('[data-track]') || !entry.attributeName && node.matches('.vq-nav-scroll')) && !intersects(node)) continue
      // Public labels outside the panel's measured strip are sampled on
      // scroll. ResizeObserver still invalidates changes to page geometry.
      if (typeof ResizeObserver === 'function' && node.closest('.lab-card .lab-stage') && !intersects(node)) continue
      if (!entry.attributeName && node.matches('.var-zoom > span')) { zoom = true; continue }
      if (entry.attributeName || node.closest('.lab-section,.song-library,.var-matrix,.pjt-tree-body')) return schedule(true)
    }
    if (zoom && surface()?.hasCover()) schedule()
  })
  content.observe(main,{subtree:true,childList:true,characterData:true,
    attributeFilter:['hidden','data-playing','data-scene','open','aria-current']})
  signal.addEventListener('abort',() => content.disconnect(),{once:true})
}

function watchView(main: HTMLElement, panel: HTMLElement, signal: AbortSignal, schedule: Schedule) {
  // Studio scenes replace the gallery entirely. Offscreen examples don't
  // contribute even a rectangle until the next scene change.
  const stages = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    if (document.getElementById('lab-studio')?.hidden !== false) schedule(true)
  }) : null
  const follow = (node: Element) => {
    if (node.matches('.lab-stage[data-private]')) stages?.observe(node)
    else stages?.unobserve(node)
  }
  main.querySelectorAll('.lab-stage[data-private]').forEach(follow)
  const view = new MutationObserver(entries => {
    for (const { target, attributeName } of entries) {
      if (attributeName === 'data-private' && target instanceof Element) follow(target)
    }
    schedule(entries.some(entry => entry.target !== panel))
  })
  view.observe(document.documentElement,{attributeFilter:modes})
  view.observe(document.body,{subtree:true,attributeFilter:['data-private','contenteditable']})
  const flags=['data-full','data-vq-pane','data-tracking','data-grab','data-landing','data-enter','data-leaving']
  if(projecting(panel))flags.push('style')
  view.observe(panel,{attributeFilter:flags})
  signal.addEventListener('abort',() => { view.disconnect(); stages?.disconnect() },{once:true})
  return stages
}

export function observe(panel: HTMLElement, signal: AbortSignal, schedule: Schedule,
  area: () => Rect | undefined, surface: () => Surface | undefined) {
  const main = document.getElementById('lab-main')!, invalidate = () => schedule(true)
  const stages = watchView(main,panel,signal,schedule)
  main.addEventListener('vq-paper-ready',invalidate,{signal})
  // A nested scroller can change between a lens style write and its next paint.
  // Reuse the measured card bounds to avoid forcing layout for offscreen edits.
  let stale = false
  function intersects(node: Element) {
    const card = node.closest('.lab-card')
    const box = card ? surface()?.card(card) : node
    if (!box) return false
    if (overlaps(box,area())) return true
    stale = true
    return false
  }
  watchContent(main,signal,schedule,surface,intersects)
  main.addEventListener('load',e => {
    if (e.target instanceof HTMLImageElement && e.target.matches('[data-cover],[data-art]')) invalidate()
  },{signal,capture:true})
  // Queue geometry reads before the bubbling handler writes a custom
  // property inherited by every card. Avoid forcing a full style flush.
  document.getElementById('lab-tint')?.addEventListener('input',() => schedule(),{signal,capture:true})
  main.addEventListener('change', event => {
    if (stages && event.target instanceof Element && event.target.closest('.lab-stage[data-private]')) return
    const control = event.target instanceof Element && event.target.closest('[data-adjust],.lab-card .lab-stage')
    if (!control || intersects(control)) invalidate()
  },{signal})
  if (panel.classList.contains('lab-side-panel')) {
    panel.addEventListener('scroll',() => {
      const canvas = panel.querySelector<HTMLElement>(':scope > [data-setting-glass]')
      if (canvas) canvas.style.transform = 'translateY(' + panel.scrollTop + 'px)'
    },{signal,passive:true})
  }
  document.addEventListener('scroll',event => {
    if (event.target === document) { schedule(stale,true); stale = false; return }
    const port = event.target
    if (!(port instanceof Element) || !main.contains(port) || panel.contains(port) || !enabled() ||
      port.closest('[data-private],[contenteditable],input,textarea,.lab-toolbar,.song-panel,[data-vq-pane]')) return
    if (intersects(port)) schedule(true,true)
  },{signal,passive:true,capture:true})
  document.addEventListener('visibilitychange',invalidate,{signal})
  return watchSize(panel,signal,area,invalidate)
}
