import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { step, position, type State } from '../../core/nav-motion.js'
import { edgePull } from '../../core/elastic.js'
import { labelProjection } from './nav-dock.js'

interface Lens {
  readonly commit: (slot: number) => void
  readonly press: (slot: number) => void
  readonly track: (slot: number, width: number, beyond: number) => void
  readonly release: () => void
}

/** 仅接受显式标注的文本及本地图标路径，不读取其他 DOM、表单或位图。 */
function sample(item: HTMLElement): HTMLElement | null {
  const label = item.querySelector<HTMLElement>(':scope > [data-vq-sample]')
  if (!label) return null
  const copy = document.createElement('span')
  for (const node of label.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) copy.append(node.textContent ?? '')
    else if (node instanceof SVGSVGElement) {
      const solid = node.querySelector('path[data-vq-filled]')?.getAttribute('d') ?? node.getAttribute('data-vq-filled')
      const path = solid ?? node.querySelector('path')?.getAttribute('d')
      if (!path) return null
      const vector = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      for (const key of ['viewBox', 'width', 'height', 'stroke-width']) {
        const value = node.getAttribute(key)
        if (value) vector.setAttribute(key, value)
      }
      const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      outline.setAttribute('d', path)
      if (solid) vector.setAttribute('data-solid-icon', '')
      vector.append(outline)
      copy.append(vector)
    } else return null
  }
  return copy
}

/** 中央与弧边共享只读字稿。只有实际按钮能接收输入和读屏焦点。 */
function mountLens(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal) {
  const shell = document.createElement('span')
  shell.className = 'vq-nav-glass'
  shell.setAttribute('aria-hidden', 'true')
  const tracks = ['face', 'rim'].map(layer => {
    const clip = document.createElement('span')
    clip.className = 'vq-nav-' + layer
    const track = document.createElement('span')
    track.className = 'vq-nav-print'
    clip.append(track)
    shell.append(clip)
    return track
  })
  function sync() {
    const copies = items.map(sample)
    for (const track of tracks) track.replaceChildren()
    if (copies.some(item => !item)) return false
    for (const track of tracks) for (const item of copies) track.append(item!.cloneNode(true))
    return true
  }
  items.forEach((item, i) => item.style.setProperty('--vq-slot', String(i)))
  bar.append(shell)
  signal.addEventListener('abort', () => {
    shell.remove()
    for (const item of items) item.style.removeProperty('--vq-slot')
  }, { once: true })
  return sync
}

/** 位置单位为等宽槽位，独立于字号和方向。CSS 负责转为真实位置。 */
function travel(bar: HTMLElement, state: State, signal: AbortSignal) {
  const project = labelProjection(bar, signal)
  const edge = edgePull()
  let pitch = 1
  let last = 0
  let frame = 0
  function advance(now: number) {
    const again = step(state, Math.max(0, now - last))
    last = Math.max(last, now)
    return again
  }
  function draw(now: number) {
    frame = 0
    const again = advance(now)
    const x = position(state) + edge.tick(now) / pitch, lift = Math.max(0, Math.min(1, state.lift))
    const strain = state.stretch + edge.strain() * (state.dock ? .66 : 1)
    const stretch = Math.max(state.dock ? -1 : -.3, Math.min(1, strain))
    project?.(x, lift, stretch)
    bar.style.setProperty('--vq-position', String(x))
    bar.style.setProperty('--vq-lifted', String(lift))
    bar.style.setProperty('--vq-stretch', String(stretch))
    if (again || edge.busy()) frame = requestFrame(draw)
  }
  const stop = () => {
    cancelFrame(frame)
    edge.tick(0, true)
    project?.(state.goal, 0, 0)
    frame = 0
    state.x = state.goal
    state.v = state.lift = state.rise = state.dragWidth = state.stretch = state.rate = 0
    for (const key of ['--vq-position', '--vq-lifted', '--vq-stretch']) bar.style.removeProperty(key)
  }
  signal.addEventListener('abort', stop, { once: true })
  return (active: boolean, goal: number, down = false, width = 0, beyond?: number) => {
    if (!active || signal.aborted || document.hidden) {
      state.goal = goal
      return stop()
    }
    const now = performance.now()
    if (frame) advance(now)
    else {
      last = now
      bar.style.setProperty('--vq-position', String(position(state) + edge.tick(now) / pitch))
      frame = requestFrame(draw)
    }
    if (state.dragWidth && !width) state.v = Math.max(-4, Math.min(4, state.v))
    if (width) pitch = width
    edge.set(beyond, Math.min(16, pitch * .2), now)
    state.goal = goal
    state.dragWidth = width
    state.down = down
  }
}

function control(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal): Lens {
  const lastSlot = items.length - 1
  const sync = typeof CSS !== 'undefined' && CSS.supports('mask-composite', 'exclude') && mountLens(bar, items, signal)
  let approved = sync && sync()
  let selected: number | undefined
  let tracking: number | undefined
  let active = false
  const state: State = {
    dock: bar.classList.contains('vq-nav-dock'),
    x: 0, v: 0, goal: 0, lift: 0, rise: 0, down: false, dragWidth: 0, stretch: 0, rate: 0, lastSlot,
  }
  const run = travel(bar, state, signal)
  const refresh = () => {
    active = approved && glassAllowed() && !bar.matches('[data-compact],[data-collapsed]')
    bar.toggleAttribute('data-vq-liquid', active)
    if (!active || document.hidden) {
      const current = tracking ?? selected ?? 0
      run(false, current)
      bar.style.setProperty('--vq-index', String(current))
    }
  }
  const observer = new MutationObserver(refresh)
  watchPreferences(refresh, signal)
  const labels = new MutationObserver(() => {
    approved = sync && sync()
    refresh()
  })
  for (const item of items) labels.observe(item, {
    childList: true, characterData: true, subtree: true,
    attributeFilter: ['data-vq-sample','data-vq-filled','d','viewBox','stroke-width','width','height']
  })
  observer.observe(bar, { attributes: true, attributeFilter: ['data-compact', 'data-collapsed'] })
  signal.addEventListener('abort', () => {
    labels.disconnect()
    observer.disconnect()
    bar.removeAttribute('data-vq-liquid')
  }, { once: true })
  refresh()
  const move = (goal: number, down = false, width = 0, beyond?: number) => {
    tracking = width > 0 ? goal : undefined
    run(active, goal, down, width, beyond)
    if (!down || (!active && width > 0)) bar.style.setProperty('--vq-index', String(goal))
  }
  return {
    commit(slot) {
      if (selected === undefined) state.x = slot
      selected = slot
      move(slot)
    },
    press: slot => move(slot, true),
    track: (slot, width, beyond) => move(slot, true, width, beyond),
    release: () => move(selected ?? 0),
  }
}

interface Touch {
  id: number
  x: number
  y: number
  start: number
  width: number
  moved: boolean
  owner: HTMLElement
}

function begin(bar: HTMLElement, items: HTMLElement[], lens: Lens, event: PointerEvent): Touch | undefined {
  if (!event.isPrimary || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
    bar.matches('[data-compact],[data-collapsed]')) return
  const target = event.target
  const index = items.findIndex(item => target instanceof Node && item.contains(target))
  const owner = items[index]
  if (!owner || owner.matches(':disabled, [aria-disabled="true"]')) return
  const width = owner.getBoundingClientRect().width
  if (!(width > 0)) return
  const sign = getComputedStyle(bar).direction === 'rtl' ? -1 : 1
  // Re-grabs keep the running spring's velocity, but hit thresholds must
  // always follow the touched slot. The old lens may be half a slot away.
  const start = index
  // A tap on another tab commits on release. A horizontal drag takes
  // control at the capture threshold, and a vertical scroll never selects.
  if (bar.classList.contains('vq-nav-dock') || owner.matches('[aria-selected=true],[aria-pressed=true]')) lens.press(start)
  return { id: event.pointerId, x: event.clientX, y: event.clientY, width: sign * width, start, owner, moved: false }
}

function capture(touch: Touch, event: PointerEvent): boolean {
  const threshold = event.pointerType === 'touch' ? 6 : 3
  const dx = Math.abs(event.clientX - touch.x)
  const dy = Math.abs(event.clientY - touch.y)
  if (Math.max(dx, dy) < threshold) return true
  if (dx <= 1.25 * dy) return Math.max(dx, dy) < threshold * 2
  try {
    touch.owner.setPointerCapture(event.pointerId)
    touch.moved = true
    return true
  } catch {
    return false
  }
}

function listen(signal: AbortSignal, cancel: () => void) {
  const options = { signal, passive: true }
  window.addEventListener('blur', cancel, options)
  window.addEventListener('resize', cancel, options)
  document.addEventListener('visibilitychange', cancel, options)
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cancel() }, options)
}

function track(lens: Lens, input: Touch, x: number, count: number) {
  const point = input.start + (x - input.x) / input.width
  const slot = Math.min(count - 1, Math.max(0, point))
  const width = Math.abs(input.width)
  lens.track(slot, width, (point - slot) * width)
  return Math.round(slot)
}

/** 仅锁定后接管指针。普通点击和修饰键点击继续走浏览器原生路径。 */
function drag(bar: HTMLElement, items: HTMLElement[], lens: Lens, signal: AbortSignal): void {
  let touch: Touch | undefined
  let gesture: AbortController | undefined
  let blockClick = false
  const cancel = () => {
    if (!touch) return
    const { id, owner } = touch
    touch = undefined
    gesture?.abort()
    blockClick = true
    bar.removeAttribute('data-vq-track')
    bar.removeAttribute('data-vq-touch')
    if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id)
    lens.release()
  }
  bar.addEventListener('pointerdown', event => {
    if (touch) return
    blockClick = false
    touch = begin(bar, items, lens, event)
    if (!touch) return
    bar.setAttribute('data-vq-touch', '')
    gesture = new AbortController()
    const options = { signal: gesture.signal, passive: true }
    window.addEventListener('pointermove', move, options)
    window.addEventListener('pointerup', up, options)
    listen(gesture.signal, cancel)
  }, { signal })
  bar.addEventListener('dragstart', event => { if (touch) event.preventDefault() }, { signal })
  bar.addEventListener('click', event => {
    if (!blockClick || !event.detail) return
    blockClick = false
    event.preventDefault()
    event.stopImmediatePropagation()
  }, { signal, capture: true })
  function move(event: PointerEvent) {
    if (!touch || event.pointerId !== touch.id) return
    if (!touch.moved && !capture(touch, event)) return cancel()
    if (touch.moved) {
      if (!bar.hasAttribute('data-vq-track')) bar.setAttribute('data-vq-track', '')
      track(lens, touch, event.clientX, items.length)
    }
  }
  function up(event: PointerEvent) {
    if (!touch || event.pointerId !== touch.id) return
    const item = touch.moved ? items[track(lens, touch, event.clientX, items.length)] : null
    cancel()
    if (item === null) blockClick = false
    if (!item || item.matches(':disabled, [aria-disabled="true"]')) return
    item.focus({ preventScroll: true })
    item.click()
  }
  const lost = (event: PointerEvent) => { if (touch?.id === event.pointerId) cancel() }
  bar.addEventListener('lostpointercapture', lost, { signal })
  bar.addEventListener('pointercancel', lost, { signal })
  signal.addEventListener('abort', cancel, { once: true })
}

/** Unsampled tabs keep native hits, drag, cancellation and the CSS selection indicator. */
export function selectionTrack(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal) {
  let selected = 0
  const paint = (slot: number) => bar.style.setProperty('--vq-index', String(slot))
  const commit = (slot: number) => { selected = slot; paint(slot) }
  drag(bar, items, { commit, press: () => {}, track: paint, release: () => paint(selected) }, signal)
  return commit
}

export function navigationLens(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal): (slot: number) => void {
  const lens = control(bar, items, signal)
  drag(bar, items, lens, signal)
  return lens.commit
}
