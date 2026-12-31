import { tabArrival } from './nav-match.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { reduced, watchPreferences } from '../../dom/preferences.js'
import { reflection } from './nav-refraction.js'
import { ScrollDensity } from '../../core/nav.js'
import { fieldMotion, layoutMotion } from '../../dom/transitions.js'
import { navigationLens, selectionTrack } from './nav-lens.js'
import { unavailable } from './nav-gesture.js'

/** 同一组只有一个 Tab 入口。由原生按钮负责 Enter 和空格。 */
export function roving(group: HTMLElement, signal: AbortSignal, vertical = false) {
  const buttons = () => Array.from(group.querySelectorAll('button'))
  const items = () => buttons().filter(button => !button.matches(unavailable))
  const set = (target?: HTMLButtonElement) => {
    for (const item of buttons()) item.tabIndex = item === target ? 0 : -1
  }
  const initial = items()
  set(initial.find(button => button.matches('[aria-selected=true]')) || initial[0])
  group.addEventListener('focusin', event => {
    if (event.target instanceof HTMLButtonElement && !event.target.matches(unavailable)) set(event.target)
  }, { signal })
  group.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
    const list = items()
    const index = list.indexOf(event.target as HTMLButtonElement)
    if (index < 0) return
    const step = !vertical && getComputedStyle(group).direction === 'rtl' ? -1 : 1
    const key = event.key
    let next: number
    if (key === 'Home') next = 0
    else if (key === 'End') next = list.length - 1
    else if (key === (vertical ? 'ArrowDown' : 'ArrowRight')) next = index + step
    else if (key === (vertical ? 'ArrowUp' : 'ArrowLeft')) next = index - step
    else return
    event.preventDefault()
    list[(next + list.length) % list.length]!.focus()
  }, { signal })
  return set
}

export function tabs(root: HTMLElement, signal: AbortSignal) {
  bindTabs(root, signal, navigationLens, tabArrival(root, signal))
}

export function baseTabs(root: HTMLElement, signal: AbortSignal) {
  // Hidden panels stop CSS animations natively, including fast reversals.
  signal.addEventListener('abort',()=>root.removeAttribute('data-vq-enter'),{once:true})
  bindTabs(root,signal,selectionTrack,()=>root.toggleAttribute('data-vq-enter',true))
}

function bindTabs(root: HTMLElement, signal: AbortSignal, indicator: typeof navigationLens,
  enter: (panel:HTMLElement)=>void) {
  const bar = root.querySelector<HTMLElement>('[role="tablist"]')
  if (!bar) return
  const focus=roving(bar, signal)
  const choices = Array.from(bar.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
  const panels = root.querySelectorAll<HTMLElement>('[role="tabpanel"]')
  const owned = choices.map(item => item.getAttribute('aria-controls'))
  const move = indicator(bar, choices, signal)
  let selected: number | undefined
  const activate = (button: HTMLButtonElement, index: number) => {
    focus(button)
    for(const item of choices)item.setAttribute('aria-selected',String(button===item))
    const previous = selected
    selected = index
    panels.forEach(panel => {
      if (!owned.includes(panel.id)) return
      panel.hidden = panel.id !== owned[index]
      if (!panel.hidden && previous !== undefined && previous !== index) enter(panel)
    })
    move(index)
  }
  choices.forEach((button, index) => {
    button.addEventListener('click', event => {
      if (!event.defaultPrevented && !button.matches(unavailable)) activate(button, index)
    }, { signal })
    if (button.tabIndex === 0) activate(button, index)
  })
  bar.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && bar.contains(event.relatedTarget)) return
    focus(choices[selected!])
  }, { signal })
}

function foldTitle(scroller: HTMLElement, crumbs: HTMLElement, y: number) {
  const title = scroller.querySelector<HTMLElement>('[data-vq-heading]')
  if (!title) return
  const height = Math.max(1, title.offsetHeight)
  const t = Math.max(0, Math.min(1, (y / height - .24) / .74))
  const path = crumbs.querySelector<HTMLElement>('[data-vq-path]')
  const pinned = path?.contains(document.activeElement)
  const phase = pinned ? 0 : t * t * (3 - 2 * t)
  crumbs.style.setProperty('--vq-fold', String(phase))
  if (path && path.hidden !== (phase >= .5)) path.hidden = phase >= .5
  title.style.setProperty('--vq-heading-opacity', String(Math.max(0, Math.min(1, 1.65 - 2 * y / height))))
}

// Reflection subscribes to optical policy and visibility independently.
// A change to reduced motion also affects the scroll density itself.
function watchDensity(draw: () => void, signal: AbortSignal) {
  let lastReduced = reduced()
  watchPreferences(() => {
    const next = reduced()
    if (next === lastReduced) return
    lastReduced = next
    draw()
  },signal)
}

// Some compositors drop backdrop-filter on sticky table rows. Only the
// registered reflection should transmit their ink through the heading.
function tableEdge(scroller: HTMLElement, signal: AbortSignal) {
  if (!scroller.hasAttribute('data-vq-reflect')) return
  const body = scroller.querySelector('tbody')
  if (!body) return
  const clip = (y: number) => body.style.setProperty('--vq-covered', Math.max(0, y) + 'px')
  clip(scroller.scrollTop)
  signal.addEventListener('abort', () => body.style.removeProperty('--vq-covered'), { once: true })
  return clip
}

export function scrollBar(scroller: HTMLElement, bar: HTMLElement, signal: AbortSignal): void {
  const density = new ScrollDensity()
  const wide = bar.hasAttribute('data-adaptive') ? matchMedia('(min-width: 701px)') : null
  const frame = scroller.parentElement
  const morph = bar.matches('.vq-nav-dock,.vq-nav-player') ? layoutMotion(bar, signal) : undefined
  const drawReflection = reflection(scroller, bar, signal)
  const clipRows = bar.tagName === 'THEAD' ? tableEdge(scroller, signal) : undefined
  const crumbs = bar.querySelector<HTMLElement>('.vq-nav-crumbs')
  let scheduled = 0
  const refresh = () => {
    scheduled = 0
    const locked = Boolean(bar.querySelector(':focus-visible, :active, [aria-expanded="true"]'))
    const top = scroller.scrollTop
    const max = scroller.scrollHeight - scroller.clientHeight
    // Shortening the bottom padding can clamp scrollTop to a smaller maximum.
    // Keep the current density until the finger actually leaves that edge.
    const clamped = top >= max - 1 && bar.matches('.vq-nav-player[data-compact],.vq-nav-dock[data-compact]')
    const compact = density.update(top, max, locked || clamped, reduced())
    // Clamp the controls, but pass WebKit's elastic offset to the optical
    // layer. Its cached row positions come from the moving content.
    const y = Math.max(0, Math.min(top, max))
    if (crumbs) foldTitle(scroller,crumbs,y)
    if (bar.tagName === 'THEAD') {
      bar.style.setProperty('--vq-edge-opacity', String(Math.min(1, y / 24)))
      clipRows?.(top)
    }
    const upper = wide?.matches && frame
    if (bar.hasAttribute('data-compact') === (compact && !upper) &&
      (!wide || frame?.hasAttribute('data-compact') === (compact && !!upper))) return drawReflection(top)
    const change = () => {
      if (wide) frame?.toggleAttribute('data-compact', compact && !!upper)
      bar.toggleAttribute('data-compact', compact && !upper)
      bar.querySelector('.vq-track-tabs')?.toggleAttribute('data-collapsed', compact)
    }
    if (morph) morph(change)
    else change()
    drawReflection(top)
  }
  const draw = () => { if (!scheduled) scheduled = requestFrame(refresh) }
  bar.closest('.vq-nav-browse')?.addEventListener('focusout', draw, { signal })
  scroller.addEventListener('vq-expand', () => {
    density.reset(scroller.scrollTop, false)
    refresh()
  }, { signal })
  wide?.addEventListener('change', draw, { signal })
  scroller.addEventListener('scroll', draw, { signal, passive: true })
  if (crumbs) {
    bar.addEventListener('focusout', draw, { signal })
    window.addEventListener('resize', draw, { signal })
  }
  watchDensity(draw,signal)
  signal.addEventListener('abort', () => cancelFrame(scheduled), { once: true })
}

/** 查询、光标由输入元素持有。取消返回按钮，清除保留焦点。 */
export function searchBar(root: HTMLElement, signal: AbortSignal,
  report: (query: string) => void, onClose?: () => void): void {
  const trigger = root.querySelector<HTMLButtonElement>('[aria-expanded]')
  const form = root.querySelector<HTMLElement>('[role="search"]')
  const input = form?.querySelector('input')
  const clear = form?.querySelector<HTMLButtonElement>('[data-clear]')
  const cancel = form?.querySelector<HTMLButtonElement>('[data-cancel]')
  if (!trigger || !form || !input || !clear || !cancel) return
  const swap = fieldMotion(signal)
  const face = input.parentElement ?? form
  let composing = false
  const update = () => {
    clear.hidden = !input.value
    report(input.value)
  }
  const toggle = (open: boolean) => {
    swap(open ? trigger : face, open ? face : trigger, () => {
      trigger.hidden = open
      form.hidden = !open
      trigger.setAttribute('aria-expanded', String(open))
      // Include the result line in the destination before measuring it.
      if (open) update()
      else onClose?.()
    })
    ;(open ? input : trigger).focus({ preventScroll: true })
  }
  trigger.addEventListener('click', () => toggle(true), { signal })
  cancel.addEventListener('click', () => toggle(false), { signal })
  clear.addEventListener('click', () => {
    input.value = ''
    input.focus()
    update()
  }, { signal })
  input.addEventListener('compositionstart', () => { composing = true }, { signal })
  input.addEventListener('compositionend', () => { composing = false; update() }, { signal })
  input.addEventListener('input', () => { if (!composing) update() }, { signal })
  form.addEventListener('submit', event => event.preventDefault(), { signal })
  form.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.key !== 'Escape' || event.isComposing || composing || event.keyCode === 229) return
    event.preventDefault()
    toggle(false)
  }, { signal })
}
