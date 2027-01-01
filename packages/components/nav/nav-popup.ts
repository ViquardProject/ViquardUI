import { anchorMorph } from '../../dom/morph.js'
import { closeOnScroll, followAnchor } from '../../dom/anchor.js'
import { dismissModal, travel, stopSurface } from '../../dom/presence.js'
import { bindMenu, type Anchor } from './nav-menu-directory.js'
import { menuBounds } from './nav-menu-columns.js'
import { menuFlex } from '../shared/panel-pull.js'
import { menuMotion, type MenuPoint } from './nav-menu.js'

import { surface } from '../../dom/surface.js'
export { surface } from '../../dom/surface.js'

/** Menus, popovers and the wide-screen picker all anchor to the visible viewport. */
export function placement(trigger: HTMLElement, panel: HTMLElement, point?: MenuPoint): void {
  locate(trigger,panel,point,panel.classList.contains('vq-callout') ? 14 : 0, (above,below)=>{
    if (panel.classList.contains('vq-nav-sheet')) panel.style.setProperty('--vq-room',Math.max(136,above,below)+'px')
    else if (panel.matches('.vq-float.vq-callout:not([role=tooltip])')) {
      // The normal callout needs its 128px content box plus the two borders.
      panel.toggleAttribute('data-tight',Math.max(above,below) < 128 + panel.clientTop * 2)
    }
  })
}

function locate(trigger: HTMLElement, panel: HTMLElement, point?: MenuPoint, gapPx=0, room?:(above:number,below:number)=>void) {
  const box = trigger.getBoundingClientRect()
  const {left:start, right:end, top:min, bottom:max} = menuBounds()
  const desk = panel.hasAttribute('data-fine')
  const source = !desk && trigger.classList.contains('vq-menu-source')
  const gap = gapPx || (desk ? 4 : 8)
  const lower = point ? point.y : source ? box.top : box.bottom + gap
  const upper = point ? point.y : source ? box.bottom : box.top - gap
  if (room) room(upper-min,max-lower)
  const width = panel.offsetWidth
  const height = panel.offsetHeight
  if (panel.classList.contains('vq-nav-menu')) {
    panel.toggleAttribute('data-fits',panel.scrollHeight <= panel.clientHeight)
  }
  if (panel.hasAttribute('data-stack')) {
    const cap = panel.querySelector<HTMLElement>(':scope > .vq-parent-preview')
    panel.style.setProperty('--vq-stack-height', (cap ? cap.offsetHeight : 0) + 'px')
  }
  const above = lower + height > max && upper - min > max - lower
  const rtl = (point || desk) && getComputedStyle(panel).direction === 'rtl'
  const x = point ? point.x - (rtl ? width : 0)
    : desk ? rtl ? box.right - width : box.left
      : box.left + (box.width - width) / 2
  const left = Math.max(start, Math.min(end - width, x))
  const top = Math.max(min, Math.min(max - height, above ? upper - height : lower))
  panel.style.left = left + 'px'
  panel.style.top = top + 'px'
  panel.style.setProperty('--vq-tip-x', box.left + box.width / 2 - left + 'px')
  panel.dataset.side = above ? 'above' : 'below'
  surface(panel, width, height)
}

function escapeKey(signal: AbortSignal, exit: () => void) {
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return
    event.preventDefault()
    exit()
  }, { signal })
}

function hidePanel(panel: HTMLElement) {
  if (typeof panel.hidePopover === 'function' && !panel.hidden && panel.isConnected) panel.hidePopover()
  panel.hidden = true
  panel.inert = false
}

// Command menus close when their trigger scrolls. Other surfaces may
// instead follow their trigger and supply a reversible presentation.
interface Surface {
  draw(open: boolean, done?: () => void): void
  watch: typeof followAnchor
  place(): void
  hint?: boolean
}

export function anchor(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal,
  motion?: ReturnType<typeof menuMotion>, surface?: Surface): Anchor {
  const hint = surface && surface.hint
  let scope: AbortController | undefined, point: MenuPoint | undefined
  const contains = (e: Event) => e.target instanceof Node && (trigger.contains(e.target) || panel.contains(e.target))
  const place = surface ? surface.place : () => locate(trigger, panel, point)
  const hide = () => hidePanel(panel)
  const close = (restore = false) => {
    if (!scope) return
    scope.abort()
    scope = undefined
    if (motion) motion.dismiss(point)
    trigger.removeAttribute('data-vq-context')
    trigger.removeAttribute('data-vq-open')
    panel.removeAttribute('data-hover')
    if (restore && trigger.isConnected && !signal.aborted) trigger.focus({ preventScroll: true })
    if (motion || signal.aborted) hide()
    else if (surface) surface.draw(false, hide)
    if (!hint) trigger.setAttribute('aria-expanded', 'false')
  }
  const open = (at?: MenuPoint) => {
    if (scope || signal.aborted) return
    point = at
    if (at) trigger.setAttribute('data-vq-context', '')
    trigger.setAttribute('data-vq-open', '')
    scope = new AbortController()
    if (panel.matches('.vq-nav-menu,.vq-union-menu,.vq-callout')) menuFlex(panel,scope.signal)
    const options = { signal: scope.signal, capture: true }
    if (panel.hidden) { panel.hidden = false; panel.showPopover?.() }
    panel.inert = false
    if (!hint) trigger.setAttribute('aria-expanded', 'true')
    place()
    if (surface) surface.draw(true)
    document.addEventListener('pointerdown', event => { if (!contains(event)) close() }, options)
    document.addEventListener('focusin', event => {
      if (event.target instanceof Element && event.target.contains(panel)) return
      if (!contains(event)) close()
    }, options)
    escapeKey(scope.signal, () => close(!hint))
    const watch = surface ? surface.watch : closeOnScroll
    watch(trigger, scope.signal, place, () => close(panel.contains(document.activeElement)))
    const resize = () => {
      if (motion) { motion.stop(); motion.columns.adapt() }
      place()
      if (motion) motion.columns.layout()
    }
    window.addEventListener('resize', resize, options)
    const view = window.visualViewport
    if (view) {
      view.addEventListener('resize', resize, options)
      view.addEventListener('scroll', resize, options)
    }
  }
  panel.setAttribute('popover', 'manual')
  signal.addEventListener('abort', () => { close(); hide() }, { once: true })
  return { open, close, isOpen: () => !!scope, place }
}

// Only panels using travel own a surface timeline. Menu directories and
// paired buttons stop their own motion without loading the morph runtime.
export function surfaceAnchor(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal,
  align?: () => void, animate?: typeof travel): Anchor {
  signal.addEventListener('abort', () => stopSurface(panel), { once:true })
  const kind = panel.getAttribute('role') === 'tooltip' ? 'hint' : 'panel'
  const draw = animate || travel
  return anchor(trigger, panel, signal, undefined, {
    watch: followAnchor,
    place: align || (() => placement(trigger,panel)),
    hint: kind === 'hint',
    draw(open,done) {
      if (!open) panel.inert = true
      else if (!animate) anchorMorph(panel,trigger)
      draw(panel,kind,open,done)
    }
  })
}

export function popover(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal): Anchor {
  const layer = surfaceAnchor(trigger, panel, signal)
  trigger.addEventListener('click', () => {
    if (layer.isOpen()) layer.close()
    else {
      layer.open()
      const first = panel.querySelector<HTMLElement>('button:not(:disabled),input,a[href]')
      ;(first || panel).focus({ preventScroll: true })
    }
  }, { signal })
  return layer
}

export function tooltip(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal): void {
  // The hint starts over its trigger. Let pointer-up reach the button
  // during that flight, then restore hover even if the motion reverses.
  let pointer = panel.style.pointerEvents
  const restore = () => { panel.style.pointerEvents = pointer }
  const layer = surfaceAnchor(trigger, panel, signal, undefined, (el, kind, opening, done) => {
    if (!opening) {
      restore()
      return travel(el, kind, false, done)
    }
    pointer = panel.style.pointerEvents
    panel.style.pointerEvents = 'none'
    travel(el, kind, true, restore)
  })
  signal.addEventListener('abort', restore, { once: true })
  let timer = 0
  let hovered = false
  const cancel = () => window.clearTimeout(timer)
  for (const node of [trigger, panel]) {
    node.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return
      hovered = true
      cancel()
      if (panel.inert && !panel.hidden) layer.open()
      else if (!layer.isOpen()) timer = window.setTimeout(layer.open, 400)
    }, { signal })
    node.addEventListener('pointerleave', () => {
      hovered = false
      cancel()
      if (!trigger.matches(':focus-visible')) timer = window.setTimeout(() => layer.close(), 120)
    }, { signal })
  }
  trigger.addEventListener('focus', () => {
    cancel()
    layer.open()
  }, { signal })
  trigger.addEventListener('blur', () => { if (!hovered) layer.close() }, { signal })
  trigger.addEventListener('keydown', event => { if (event.key === 'Escape') cancel() }, { signal })
  signal.addEventListener('abort', cancel, { once: true })
}

/** One menu controller per trigger, including the optional context-menu entry point. */
export function menu(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal,
  action: (key: string) => void): (x: number, y: number) => void {
  const motion = menuMotion(trigger, panel, signal)
  return bindMenu(trigger, panel, signal, action, motion, anchor(trigger, panel, signal, motion))
}

/** A single picker keeps selection, focus and scrolling across input or viewport changes. */
export function placePicker(trigger: HTMLElement, panel: HTMLDialogElement, compact: boolean, initial: boolean) {
  const focused = document.activeElement
  const list = panel.querySelector<HTMLElement>('.vq-nav-list')
  const selected = list?.querySelector<HTMLElement>('[aria-pressed=true]')
  const options = !compact && panel.hasAttribute('data-options') && matchMedia('(pointer:fine)').matches
  panel.toggleAttribute('data-compact', compact)
  panel.toggleAttribute('data-fine', options)
  panel.classList.toggle('vq-callout', !compact && !options)
  if (compact) {
    const view = window.visualViewport
    const height = view?.height ?? innerHeight
    panel.style.removeProperty('left')
    panel.style.removeProperty('top')
    const available = Math.max(0,height - 12)
    panel.style.setProperty('--vq-view-height', available + 'px')
    panel.style.setProperty('--vq-bottom', Math.max(0, innerHeight - height - (view?.offsetTop ?? 0)) + 'px')
    // A short landscape sheet still needs one complete row below the header.
    // Use the same lower stop for the resting layout and the travelling glass.
    const minimum = list && selected ? list.offsetTop + selected.offsetHeight +
      parseFloat(getComputedStyle(list).paddingBottom) + panel.clientTop * 2 + 8 : 0
    const shift = Math.max(1,Math.min(available / 2,available - minimum))
    panel.style.setProperty('--vq-pick-shift', shift + 'px')
    surface(panel)
  } else placement(trigger, panel)
  if (!selected || !list) return
  const item = !initial && focused instanceof HTMLElement && list.contains(focused) ? focused : selected
  if (!compact && (initial || focused?.hasAttribute('data-expand') || options && focused?.hasAttribute('data-safe'))) {
    item.focus({ preventScroll: true })
  }
  if (item.offsetTop < list.offsetTop + list.scrollTop || item.offsetTop + item.offsetHeight >
    list.offsetTop + list.scrollTop + list.clientHeight) list.scrollTop = item.offsetTop - list.offsetTop
}

export function pickerCommands(panel: HTMLDialogElement, signal: AbortSignal) {
  panel.addEventListener('close',menuFlex(panel,signal),{signal})
  panel.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || !(event.target instanceof HTMLElement)) return
    const rows = Array.from(panel.querySelectorAll<HTMLElement>('.vq-nav-list button:not(:disabled)'))
    if (!rows.length) return
    const index = rows.indexOf(event.target)
    const next: Record<string, number> = { Home: 0, End: rows.length - 1,
      ArrowUp: index < 1 ? rows.length - 1 : index - 1, ArrowDown: (index + 1) % rows.length }
    const to = next[event.key]
    if (typeof to !== 'number') return
    event.preventDefault()
    rows[to]?.focus()
  }, { signal })
  panel.addEventListener('click', event => {
    if (!panel.open || event.target !== panel) return
    const rect = panel.getBoundingClientRect()
    if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) dismissModal(panel)
  }, { signal })
}
