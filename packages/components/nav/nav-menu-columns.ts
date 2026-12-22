import { menu as msFor } from '../../tokens/timing.js'
import { watchMotion } from '../../dom/preferences.js'
import { surface } from '../../dom/surface.js'
import { menuFlex } from '../shared/panel-pull.js'
import { alignDestinations, motionAllowed, type menuTrail } from './nav-menu-trail.js'

interface Column {
  anchor: HTMLElement
  node: HTMLElement
  scope: AbortController
}

function sidePosition(parent: HTMLElement, item: HTMLElement, node: HTMLElement, sign: number) {
  // Anchor to resting layout, even if the parent is still springing home.
  const left = parent.offsetLeft
  const top = parent.offsetTop + parent.clientTop + item.offsetTop - parent.scrollTop
  const width = node.offsetWidth
  const preferred = sign > 0 ? left + parent.offsetWidth - 5 : left - width + 5
  const x = Math.max(8, Math.min(innerWidth - width - 8, preferred))
  const y = Math.max(8, Math.min(innerHeight - node.offsetHeight - 8, top - 5))
  node.style.left = x + 'px'
  node.style.top = y + 'px'
  surface(node)
}

function reveal(panel: HTMLElement, item: HTMLElement, sign: number) {
  const children = Array.from(panel.querySelectorAll<HTMLElement>(':scope > [data-vq-level]:not([data-back])'))
    .filter(row => row.dataset.vqLevel === item.dataset.branch)
  if (!children.length) return
  const node = document.createElement('div')
  node.setAttribute('role', 'menu')
  node.setAttribute('aria-label', (item.textContent || '').trim())
  node.setAttribute('popover', 'manual')
  node.className = 'vq-float vq-nav-menu vq-menu-column'
  node.classList.toggle('vq-commands',panel.classList.contains('vq-commands'))
  node.setAttribute('data-fine', '')
  item.setAttribute('aria-expanded', 'true')
  for (const row of children) { row.hidden = false; node.append(row) }
  alignDestinations(children)
  panel.append(node)
  node.showPopover()
  const scope = new AbortController()
  menuFlex(node,scope.signal)
  sidePosition(item.parentElement!, item, node, sign)
  if (motionAllowed() && node.animate) watchMotion(node.animate([{ opacity: 0 }, { opacity: 1 }],
    { duration: msFor.column, easing: 'cubic-bezier(.2,.72,.32,1)' }))
  return { node, anchor: item, scope }
}

function recycle({anchor, node, scope}: Column, panel: HTMLElement) {
  scope.abort()
  anchor.setAttribute('aria-expanded', 'false')
  node.hidePopover()
  for (const row of Array.from(node.querySelectorAll(':scope > [data-vq-level]'))) {
    if (row instanceof HTMLElement) { row.hidden = true; panel.append(row) }
  }
  node.remove()
}

function branches(panel: HTMLElement, active: boolean) {
  for (const item of panel.querySelectorAll('[data-branch]:not([data-back])')) {
    if (active) {
      item.setAttribute('aria-haspopup', 'menu')
      item.setAttribute('aria-expanded', 'false')
    } else {
      item.removeAttribute('aria-haspopup')
      item.removeAttribute('aria-expanded')
    }
  }
}

function reposition(panel: HTMLElement, stack: Column[], allow: boolean, collapse: () => void) {
  const sign = allow ? room(panel) : 0
  if (!sign && stack.length) {
    const first = stack[0]!.anchor
    const restore = stack.some(({node}) => node.contains(document.activeElement))
    collapse()
    if (restore) first.focus({ preventScroll: true })
  }
  if (sign) for (const {anchor, node} of stack) sidePosition(anchor.parentElement!, anchor, node, sign)
  return sign
}

/**
 * A column borrows the original rows until it closes. Snapshot all expanded parents before
 * detaching their children so the last column stays on top and selected rows stay visible.
 */
export function menuColumns(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal, trail: ReturnType<typeof menuTrail>) {
  const stack: Column[] = []
  let sign = 0
  const current = () => stack.length ? stack[stack.length - 1]!.node : panel
  function trim(depth: number, animate = true) {
    cancel()
    if (animate) for (const {node} of stack.slice(depth)) {
      trail.leave(node, 'side', [{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], 33)
    }
    while (stack.length > depth) recycle(stack.pop()!, panel)
  }
  const back = () => {
    const parent = stack[stack.length - 1]?.anchor
    if (!parent) return false
    trim(stack.length - 1)
    parent.focus({ preventScroll: true })
    return true
  }
  function enter(item: HTMLElement) {
    if (!sign || !item.dataset.branch) return false
    const depth = stack.findIndex(column => column.node === item.parentElement) + 1
    if (stack[depth]?.anchor === item && stack.length > depth + 1) trim(depth + 1)
    if (stack[depth]?.anchor !== item) {
      trim(depth)
      const child = reveal(panel, item, sign)
      if (!child) return false
      stack.push(child)
    }
    current().querySelector<HTMLElement>('[role=menuitem]:not(:disabled,[aria-disabled=true])')?.focus({ preventScroll: true })
    return true
  }
  let allowSides = false
  function start(keyboard: boolean) {
    trim(0, false)
    branches(panel, true)
    allowSides = panel.classList.contains('vq-commands') || !keyboard && trigger.classList.contains('vq-menu-source')
    adapt()
    sign = 0
  }
  function adapt() { presentation(trigger,panel) }
  function layout() {
    cancel()
    sign = reposition(panel, stack, allowSides, () => trim(0, false))
  }
  function dismiss(animate = true) {
    trim(0, animate)
    branches(panel, false)
  }
  const cancel = bindHover(panel, signal, item => {
    if (sign && !panel.hidden && item.isConnected && !enter(item)) {
      trim(stack.findIndex(column => column.node === item.parentElement) + 1)
      item.focus({ preventScroll: true })
    }
  })
  signal.addEventListener('abort', () => dismiss(false), { once: true })
  return { adapt, dismiss, enter, current, back, start, layout, cancel }
}

// A narrow desktop window and a keyboard still use desktop typography.
function presentation(trigger: HTMLElement, panel: HTMLElement) {
  const mouse = panel.classList.contains('vq-nav-menu') && matchMedia('(pointer:fine)').matches
  panel.toggleAttribute('data-fine', mouse)
  trigger.toggleAttribute('data-fine', mouse)
}

function room(panel: HTMLElement) {
  if (!panel.hasAttribute('data-fine') || innerWidth < 700 || typeof panel.showPopover !== 'function') return 0
  const right = innerWidth - panel.offsetLeft - panel.offsetWidth - 8
  const left = panel.offsetLeft - 8
  const need = 2 * panel.offsetWidth
  const rtl = getComputedStyle(panel).direction === 'rtl'
  return right >= need && (!rtl || left < need) ? 1 : left >= need ? -1 : 0
}

function bindHover(panel: HTMLElement, signal: AbortSignal, run: (el: HTMLElement) => void) {
  let timer = 0
  let hover: HTMLElement | undefined
  const cancel = () => { window.clearTimeout(timer); hover = undefined }
  const schedule = (item: HTMLElement) => {
    if (item === hover || !panel.hasAttribute('data-fine')) return
    cancel()
    hover = item
    timer = window.setTimeout(() => run(item), 205)
  }
  panel.addEventListener('pointermove', event => {
    if (event.buttons || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return
    if (!panel.hasAttribute('data-hover')) panel.setAttribute('data-hover', '')
    const item = event.target.closest<HTMLElement>('[role=menuitem]')
    if (item && !item.matches(':disabled,[aria-disabled=true]')) schedule(item)
    else cancel()
  }, { signal })
  panel.addEventListener('pointerleave', cancel, { signal })
  panel.addEventListener('pointerdown', cancel, { signal })
  return cancel
}
