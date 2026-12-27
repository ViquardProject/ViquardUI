import { unavailable } from './nav-gesture.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { step, compactStep, position, type State } from '../../core/nav-motion.js'
import { intent } from '../../core/adjust.js'
import { edgePull } from '../../core/elastic.js'
import { compactDock as dock } from '../../tokens/geometry.js'
import { labelProjection } from './nav-dock.js'
interface Lens {
  readonly commit: (slot: number) => void
  readonly press: (slot: number, owner: HTMLElement, event: PointerEvent, pitch: number) => number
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

// A captured fingertip owns the centre. Keep the spring behind it for
// strain and lighting, and hand off from the visible pose on release.
function heldPosition(state:State, lift:number) {
  const spread=state.dock ? dock.spread*lift : 0
  return (state.goal + spread*state.lastSlot/2)/(1+spread)
}

function projector(bar: HTMLElement, state: State, signal: AbortSignal) {
  const project = labelProjection(bar, signal)
  const direction = getComputedStyle(bar).direction === 'rtl' ? -1 : 1
  let previousDraw = 0, gleam = 0
  return (now:number, x:number, lift:number, pressure:number, again:boolean)=>{
    const elapsed = Math.max(0, now - previousDraw)
    previousDraw = now
    const strain = state.stretch + pressure * (state.dock ? .66 : 1)
    const stretch = Math.max(state.dock ? -1 : -.3, Math.min(1, strain))
    const angle = direction * (.19 * (x / Math.max(1,state.lastSlot) - .5) + .25 * Math.tanh(state.v * .51))
    gleam += (angle - gleam) * (again ? 1 - Math.exp(-elapsed / 39) : 1)
    bar.style.setProperty('--vq-gleam-pos',((.5 + gleam) * 100).toFixed(2) + '%')
    bar.style.setProperty('--vq-gleam-shift',(gleam*1.8).toFixed(3)+'px')
    project?.(x, lift, stretch)
    bar.style.setProperty('--vq-position', String(x))
    bar.style.setProperty('--vq-lifted', String(lift))
    bar.style.setProperty('--vq-stretch', String(stretch))
  }
}

/** 位置单位为等宽槽位，独立于字号和方向。CSS 负责转为真实位置。 */
function travel(bar: HTMLElement, state: State, signal: AbortSignal) {
  const paint=projector(bar,state,signal)
  const edge = edgePull()
  let pitch = 1, last = 0, frame = 0, pinned = false
  function advance(now: number) {
    const tick = bar.closest('[data-vq-navigation=wide]') ? step : compactStep
    const again = tick(state, Math.max(0, now - last))
    last = Math.max(last, now)
    return again
  }
  function draw(now: number) {
    frame = 0
    const again = advance(now)
    const lift = Math.max(0, Math.min(1, state.lift))
    const x = (pinned ? heldPosition(state,lift) : position(state)) + edge.tick(now) / pitch
    paint(now,x,lift,edge.strain(),again)
    if (again || edge.busy()) frame = requestFrame(draw)
  }
  const stop = () => {
    cancelFrame(frame)
    edge.tick(0, true)
    pinned = false
    frame = 0
    state.x = state.goal
    state.v = state.lift = state.rise = state.dragWidth = state.stretch = state.rate = 0
    paint(0,state.goal,0,0,false)
    for (const key of ['--vq-position', '--vq-lifted', '--vq-stretch', '--vq-gleam-pos','--vq-gleam-shift']) bar.style.removeProperty(key)
  }
  signal.addEventListener('abort', stop, { once: true })
  return (active: boolean, goal: number, down = false, width = 0, beyond?: number, pin = false) => {
    if (!active || signal.aborted || document.hidden) {
      state.goal = goal
      return stop()
    }
    const now = performance.now()
    if (frame) advance(now)
    else {
      last = now
      if (!pinned) bar.style.setProperty('--vq-position', String(position(state) + edge.tick(now) / pitch))
      frame = requestFrame(draw)
    }
    if (pin && !pinned) { state.x = goal; state.v = 0; edge.tick(now,true) }
    if (pinned && !pin) state.x = heldPosition(state,Math.max(0,Math.min(1,state.lift)))
    pinned = pin
    if (state.dragWidth && !width) state.v = Math.max(-4, Math.min(4, state.v))
    if (width) pitch = width
    edge.set(beyond, Math.min(16, pitch * .2), now)
    state.goal = goal
    state.dragWidth = width
    state.down = down
  }
}

function catchLens(bar:HTMLElement, owner:HTMLElement, event:PointerEvent, pitch:number) {
  const rect=bar.querySelector('.vq-nav-glass')?.getBoundingClientRect()
  if (!rect?.width || event.clientX<rect.left || event.clientX>rect.right) return undefined
  const target=owner.getBoundingClientRect()
  const offset=(rect.x + rect.width/2 - target.x - target.width/2)/pitch
  return event.pointerType==='touch' || Math.abs(offset)>.005 ? offset : undefined
}

function monitor(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal, refresh:()=>void, sample:()=>void) {
  const observer = new MutationObserver(refresh)
  watchPreferences(refresh, signal)
  const labels = new MutationObserver(() => { sample(); refresh() })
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
}

function control(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal): Lens {
  const lastSlot = items.length - 1
  const sync = typeof CSS !== 'undefined' && CSS.supports('mask-composite', 'exclude') && mountLens(bar, items, signal)
  let approved = sync && sync()
  let selected: number | undefined
  let tracking: number | undefined
  let active = false, caught = false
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
  monitor(bar,items,signal,refresh,()=>{ approved = sync && sync() })
  refresh()
  const move = (goal: number, down = false, width = 0, beyond?: number) => {
    tracking = width > 0 ? goal : undefined
    run(active, goal, down, width, beyond, down && caught)
    if (!down || (!active && width > 0)) bar.style.setProperty('--vq-index', String(goal))
  }
  return {
    commit(slot) {
      if (selected === undefined) state.x = slot
      selected = slot
      move(slot)
    },
    press(slot, owner, event, pitch) {
      const delta=active && (!state.dock || event.pointerType==='touch') ? catchLens(bar,owner,event,pitch) : undefined
      caught=delta!==undefined
      if (delta!==undefined) {
        move(slot+delta,true,Math.abs(pitch),0)
        return slot+delta
      }
      if (state.dock || owner.matches('[aria-selected=true],[aria-pressed=true]')) move(slot,true)
      return slot
    },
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
  if (!(target instanceof Node)) return
  const index = items.findIndex(item => item.contains(target))
  const owner = items[index]
  if (!owner || owner.matches(unavailable)) return
  const width = owner.getBoundingClientRect().width * (getComputedStyle(bar).direction === 'rtl' ? -1 : 1)
  if (!width) return
  const start = lens.press(index,owner,event,width)
  return { id: event.pointerId, x: event.clientX, y: event.clientY, width, start, owner, moved: false }
}

function capture(touch: Touch, event: PointerEvent): boolean {
  const direction = intent(event.clientX-touch.x, event.clientY-touch.y, event.pointerType==='touch')
  if (direction!=='drag') return direction==='wait'
  try {
    touch.owner.setPointerCapture(event.pointerId)
    touch.moved = true
    return true
  } catch {
    return false
  }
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
    gesture!.abort()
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
    for (const key of ['blur','resize','pagehide']) window.addEventListener(key,cancel,options)
    document.addEventListener('visibilitychange', cancel, options)
    document.addEventListener('keydown', e => { if (e.key === 'Escape') cancel() }, options)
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
      bar.toggleAttribute('data-vq-track',true)
      track(lens, touch, event.clientX, items.length)
    }
  }
  function up(event: PointerEvent) {
    if (!touch || event.pointerId !== touch.id) return
    const item = touch.moved ? items[track(lens, touch, event.clientX, items.length)] : null
    cancel()
    if (item === null) blockClick = false
    if (!item || item.matches(unavailable)) return
    item.focus({ preventScroll: true })
    item.click()
  }
  const lost = (event: PointerEvent) => { if (touch && touch.id === event.pointerId) cancel() }
  bar.addEventListener('lostpointercapture', lost, { signal })
  bar.addEventListener('pointercancel', lost, { signal })
  signal.addEventListener('abort', cancel, { once: true })
}

/** Unsampled tabs keep native hits, drag, cancellation and the CSS selection indicator. */
export function selectionTrack(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal) {
  let selected = 0
  const paint = (slot: number) => bar.style.setProperty('--vq-index', String(slot))
  const commit = (slot: number) => { selected = slot; paint(slot) }
  drag(bar, items, { commit, press: slot => slot, track: paint, release: () => paint(selected) }, signal)
  return commit
}

export function navigationLens(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal): (slot: number) => void {
  const lens = control(bar, items, signal)
  drag(bar, items, lens, signal)
  return lens.commit
}
