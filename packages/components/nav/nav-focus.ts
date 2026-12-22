import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { reduced, watchPreferences } from '../../dom/preferences.js'
import { reflection } from './nav-refraction.js'
import { ScrollDensity } from '../../core/nav.js'
import { contentMotion, fieldMotion, layoutMotion } from '../../dom/transitions.js'
import { navigationLens, selectionTrack } from './nav-lens.js'

/** 同一组只有一个 Tab 入口。由原生按钮负责 Enter 和空格。 */
export function roving(group: HTMLElement, signal: AbortSignal, vertical = false): void {
  function items(): HTMLElement[] {
    return Array.from(group.querySelectorAll<HTMLElement>('button:not(:disabled):not([hidden])'))
  }
  const set = (target: HTMLElement) => {
    for (const item of items()) item.tabIndex = item === target ? 0 : -1
  }
  const first = items()[0]
  if (first) set(group.querySelector<HTMLElement>('[aria-selected="true"]') ?? first)
  group.addEventListener('focusin', event => {
    if (event.target instanceof HTMLButtonElement) set(event.target)
  }, { signal })
  group.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
    const list = items()
    const index = list.findIndex(item => item === event.target)
    if (index < 0) return
    const rtl = !vertical && getComputedStyle(group).direction === 'rtl'
    let next: number
    switch (event.key) {
      case 'Home': next = 0; break
      case 'End': next = list.length - 1; break
      case vertical ? 'ArrowDown' : 'ArrowRight': next = index + (rtl ? -1 : 1); break
      case vertical ? 'ArrowUp' : 'ArrowLeft': next = index + (rtl ? 1 : -1); break
      default: return
    }
    event.preventDefault()
    list[(next + list.length) % list.length]?.focus()
  }, { signal })
}

export function tabs(root: HTMLElement, signal: AbortSignal) {
  bindTabs(root, signal, navigationLens)
}

export function baseTabs(root: HTMLElement, signal: AbortSignal) {
  bindTabs(root, signal, selectionTrack)
}

function bindTabs(root: HTMLElement, signal: AbortSignal, indicator: typeof navigationLens) {
  const bar = root.querySelector<HTMLElement>('[role="tablist"]')
  if (!bar) return
  roving(bar, signal)
  const choices = Array.from(bar.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
  const panels = root.querySelectorAll<HTMLElement>('[role="tabpanel"]')
  const move = indicator(bar, choices, signal)
  const enter = contentMotion(signal)
  let selected: number | undefined
  const activate = (button: HTMLButtonElement, index: number) => {
    for (const item of choices) {
      item.tabIndex = button === item ? 0 : -1
      item.setAttribute('aria-selected', String(button === item))
    }
    const previous = selected
    selected = index
    panels.forEach(panel => {
      panel.hidden = panel.id !== button.getAttribute('aria-controls')
      if (!panel.hidden && previous !== undefined && previous !== index) enter(panel, index - previous)
    })
    move(index)
  }
  choices.forEach((button, index) => {
    button.addEventListener('click', () => {
      activate(button, index)
    }, { signal })
    if (button.getAttribute('aria-selected') === 'true') activate(button, index)
  })
  bar.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && bar.contains(event.relatedTarget)) return
    for (const item of choices) item.tabIndex = item.getAttribute('aria-selected') === 'true' ? 0 : -1
  }, { signal })
}

function foldTitle(crumbs: HTMLElement, y: number, height: number) {
  const t = Math.max(0, Math.min(1, (y / Math.max(1, height) - .24) / .74))
  const path = crumbs.querySelector<HTMLElement>('[data-vq-path]')
  const pinned = path?.contains(document.activeElement)
  const phase = pinned ? 0 : t * t * (3 - 2 * t)
  crumbs.style.setProperty('--vq-fold', String(phase))
  if (path && path.hidden !== (phase >= .5)) path.hidden = phase >= .5
}

export function scrollBar(scroller: HTMLElement, bar: HTMLElement, signal: AbortSignal): void {
  const density = new ScrollDensity()
  const wide = bar.hasAttribute('data-adaptive') ? matchMedia('(min-width: 701px)') : null
  const frame = scroller.parentElement
  const morph = bar.matches('.vq-nav-dock,.vq-nav-player') ? layoutMotion(bar, signal) : undefined
  const drawReflection = reflection(scroller, bar, signal)
  const crumbs = bar.querySelector<HTMLElement>('.vq-nav-crumbs')
  let scheduled = 0
  const refresh = () => {
    scheduled = 0
    const locked = Boolean(bar.querySelector(':focus-visible, :active, [aria-expanded="true"]'))
    const top = scroller.scrollTop
    const max = scroller.scrollHeight - scroller.clientHeight
    const compact = density.update(top, max, locked, reduced())
    const y = Math.max(0, Math.min(top, max))
    const title = crumbs && scroller.querySelector<HTMLElement>('[data-vq-heading]')
    if (title) {
      const height = Math.max(1, title.offsetHeight)
      foldTitle(crumbs, y, height)
      title.style.setProperty('--vq-heading-opacity', String(Math.max(0, Math.min(1, 1.65 - 2 * y / height))))
    }
    if (bar.tagName === 'THEAD') bar.style.setProperty('--vq-edge-opacity', String(Math.min(1, y / 24)))
    const upper = wide?.matches && frame
    if (bar.hasAttribute('data-compact') === (compact && !upper) &&
      (!wide || frame?.hasAttribute('data-compact') === (compact && !!upper))) return drawReflection(y)
    const change = () => {
      if (wide) frame?.toggleAttribute('data-compact', compact && !!upper)
      bar.toggleAttribute('data-compact', compact && !upper)
      bar.querySelector('.vq-track-tabs')?.toggleAttribute('data-collapsed', compact)
    }
    if (morph) morph(change)
    else change()
    drawReflection(y)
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
  watchPreferences(draw,signal)
  signal.addEventListener('abort', () => {
    cancelFrame(scheduled)
  }, { once: true })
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
    })
    if (open) {
      input.focus()
      update()
    } else {
      onClose?.()
      trigger.focus({ preventScroll: true })
    }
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
    if (event.key !== 'Escape' || event.isComposing || composing || event.keyCode === 229) return
    event.preventDefault()
    toggle(false)
  }, { signal })
}
