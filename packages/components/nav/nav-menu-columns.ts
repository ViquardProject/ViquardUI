import { surface } from '../../dom/surface.js'
import { menuFlex } from '../shared/panel-pull.js'
import { desktopMenu, alignDestinations, motionAllowed, type menuTrail } from './nav-menu-trail.js'

interface Column {
  anchor: HTMLElement
  node: HTMLElement
  scope: AbortController
}

/** Share the same visual viewport and edge inset at every menu depth. */
export function menuBounds() {
  const { offsetLeft:x, offsetTop:y, width, height } = window.visualViewport ||
    { offsetLeft:0, offsetTop:0, width:innerWidth, height:innerHeight }
  return { left:x+8,top:y+8,right:x+width-8,bottom:y+height-8 }
}

function direction(panel: HTMLElement, sign: number) {
  if (sign) panel.dataset.vqSpread = sign > 0 ? 'right' : 'left'
  else delete panel.dataset.vqSpread
}

function sidePosition(parent: HTMLElement, item: HTMLElement, node: HTMLElement, sign: number) {
  // Anchor to resting layout, even if the parent is still springing home.
  const left = parent.offsetLeft
  const top = parent.offsetTop + parent.clientTop + item.offsetTop - parent.scrollTop
  const view = menuBounds()
  const edge = sign > 0 ? left + parent.offsetWidth - 5 : left + 5
  const room = sign > 0 ? view.right-edge : edge-view.left
  const next = node.querySelector(':scope > [data-branch]') ? parent.offsetWidth : 0
  // Long labels wrap before the next column can be pushed over this one.
  node.style.maxWidth = Math.max(0,room-next)+'px'
  node.style.maxHeight = Math.max(0,view.bottom-view.top)+'px'
  direction(node,sign)
  const width = node.offsetWidth
  const preferred = sign > 0 ? edge : edge - width
  const x = Math.max(view.left, Math.min(view.right - width, preferred))
  const y = Math.max(view.top, Math.min(view.bottom - node.offsetHeight, top - 5))
  node.style.left = x + 'px'
  node.style.top = y + 'px'
  surface(node)
}

function reveal(panel: HTMLElement, item: HTMLElement, sign: number) {
  const children = Array.from(panel.querySelectorAll<HTMLElement>(':scope > [data-vq-level]:not([data-back])'))
    .filter(row => row.dataset.vqLevel === item.dataset.branch)
  if (!children.some(row => row.matches('[role=menuitem]:not(:disabled,[aria-disabled=true])'))) return
  const node = document.createElement('div')
  node.setAttribute('role', 'menu')
  node.setAttribute('aria-label', (item.textContent || '').trim())
  node.setAttribute('popover', 'manual')
  node.className = 'vq-float vq-nav-menu vq-menu-column'
  node.classList.toggle('vq-commands',panel.classList.contains('vq-commands'))
  node.setAttribute('data-fine', '')
  if (panel.id) {
    node.id = panel.id + '-column-' + panel.querySelectorAll(':scope > .vq-menu-column').length
    item.setAttribute('aria-controls',node.id)
  }
  item.setAttribute('aria-expanded', 'true')
  for (const row of children) { row.hidden = false; node.append(row) }
  alignDestinations(children)
  panel.append(node)
  node.showPopover()
  const scope = new AbortController()
  menuFlex(node,scope.signal)
  sidePosition(item.parentElement!, item, node, sign)
  if (motionAllowed() && typeof node.animate === 'function') desktopMenu.enter(node)
  return { node, anchor: item, scope }
}

function recycle({anchor, node, scope}: Column, panel: HTMLElement) {
  scope.abort()
  anchor.setAttribute('aria-expanded', 'false')
  if (node.id) anchor.removeAttribute('aria-controls')
  if (node.isConnected && node.matches(':popover-open')) node.hidePopover()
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
  // Do not split an in-place navigation stack in the middle of a resize.
  const inline = panel.querySelector(':scope > [data-back]:not([hidden])')
  const sign = allow && !inline ? room(panel) : 0
  direction(panel,sign)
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
    const parent = stack[stack.length - 1]
    if (!parent) return false
    trim(stack.length - 1)
    parent.anchor.focus({ preventScroll: true })
    return true
  }
  function enter(item: HTMLElement) {
    if (!sign || !item.dataset.branch) return false
    const depth = stack.findIndex(column => column.node === item.parentElement) + 1
    const open = stack[depth]
    if (open && open.anchor === item) {
      if (stack.length > depth + 1) trim(depth + 1)
    } else {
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
    direction(panel,0)
    branches(panel, false)
  }
  const cancel = bindHover(panel, signal, stack, item => {
    if (sign && !panel.hidden && !item.hidden && panel.contains(item) && !enter(item)) {
      trim(stack.findIndex(column => column.node === item.parentElement) + 1)
      item.focus({ preventScroll: true })
    }
  })
  signal.addEventListener('abort', () => dismiss(false), { once: true })
  return { adapt, dismiss, enter, current, back, start, layout, cancel }
}

// A narrow desktop window and a keyboard still use desktop typography.
function presentation(trigger: HTMLElement, panel: HTMLElement) {
  const isMenu = panel.classList.contains('vq-nav-menu')
  const mouse = isMenu && matchMedia('(pointer:fine)').matches
  if (isMenu) {
    const {left,right,top,bottom} = menuBounds()
    panel.style.setProperty('--vq-menu-width',Math.max(0,right-left)+'px')
    panel.style.setProperty('--vq-menu-height',Math.max(0,bottom-top)+'px')
    panel.toggleAttribute('data-short-menu',bottom-top < 370)
  }
  panel.toggleAttribute('data-fine', mouse)
  trigger.toggleAttribute('data-fine', mouse)
}

function room(panel: HTMLElement) {
  const view = menuBounds()
  if (!panel.hasAttribute('data-fine') || view.right-view.left < 684 || typeof panel.showPopover !== 'function') return 0
  const right = view.right - panel.offsetLeft - panel.offsetWidth
  const left = panel.offsetLeft - view.left
  const need = 2 * panel.offsetWidth
  const rtl = getComputedStyle(panel).direction === 'rtl'
  return right >= need && (!rtl || left < need) ? 1 : left >= need ? -1 : 0
}

interface Sample {
  x: number
  y: number
  owner: HTMLElement | null
}

// Project the most recent segment onto the near edge of the child's actual
// rectangle. Use the same test for a left-opening or bottom-clamped column.
function crossing(stack: Column[], item: HTMLElement, prev: Sample | undefined, now: Sample) {
  if (!prev || prev.owner !== now.owner || prev.x === now.x) return false
  const child = stack.find(entry => entry.anchor.parentElement === now.owner)
  if (!child || child.anchor === item) return false
  const rect = child.node.getBoundingClientRect()
  const edge = child.node.dataset.vqSpread === 'left' ? rect.right : rect.left
  const t = (edge-prev.x)/(now.x-prev.x)
  const y = prev.y + t*(now.y-prev.y)
  return t >= 1 && y >= rect.top-12 && y <= rect.bottom+12
}

function bindHover(panel: HTMLElement, signal: AbortSignal, stack: Column[], run: (el: HTMLElement) => void) {
  let timer = 0
  let hover: HTMLElement | undefined, previous: Sample | undefined
  const cancel = () => {
    window.clearTimeout(timer)
    if (hover) hover.removeAttribute('data-passing')
    hover = undefined
  }
  function clear() { cancel(); previous = undefined }
  panel.addEventListener('pointermove', event => {
    if (event.buttons || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return
    if (!panel.hasAttribute('data-fine')) return
    if (!panel.hasAttribute('data-hover')) panel.setAttribute('data-hover','')
    const item = event.target.closest<HTMLElement>('[role=menuitem]')
    if (!item || item.matches(':disabled,[aria-disabled=true],[data-back]')) return cancel()
    const now = {x:event.clientX,y:event.clientY,owner:item.parentElement}
    if (item === hover && previous && previous.x === now.x && previous.y === now.y) return
    const passing = crossing(stack,item,previous,now)
    previous = now
    if (item === hover && !passing && !item.hasAttribute('data-passing')) return
    cancel()
    hover = item
    // While aimed into the open submenu, leave its parent highlighted.
    // A pause or a reversal still lets the adjacent row take over.
    item.toggleAttribute('data-passing',passing)
    timer = window.setTimeout(() => {
      item.removeAttribute('data-passing')
      run(item)
    },passing ? 320 : 205)
  }, { signal })
  panel.addEventListener('pointerleave',clear,{signal})
  panel.addEventListener('pointerdown',clear,{signal})
  panel.addEventListener('pointercancel',clear,{signal})
  signal.addEventListener('abort',clear,{once:true})
  return clear
}
