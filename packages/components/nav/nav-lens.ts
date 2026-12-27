import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, motionAllowed, watchPreferences } from '../../dom/preferences.js'
import { step, lensPose, catchPose, releaseSpeed, type State, type Pose } from '../../core/nav-motion.js'
import { edgePull } from '../../core/elastic.js'
import { tab, dock } from '../../tokens/geometry.js'
import { labelProjection } from './nav-dock.js'
import { drag, type Lens } from './nav-gesture.js'

/** 仅接受显式标注的文本及本地图标路径，不读取其他 DOM、表单或位图。 */
function sample(item: HTMLElement): HTMLElement | null {
  const label = item.querySelector<HTMLElement>(':scope > [data-vq-sample]')
  if (!label) return null
  const copy = document.createElement('span')
  for (const node of label.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) copy.append(node.textContent ?? '')
    else if (node instanceof SVGSVGElement) {
      const solid = node.querySelector('path[data-vq-filled]')?.getAttribute('d') ?? node.getAttribute('data-vq-filled')
      const path = node.querySelector('path:not([data-vq-filled])')?.getAttribute('d')
      if (!path && !solid) return null
      const vector = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      for (const key of ['viewBox', 'width', 'height', 'stroke-width']) {
        const value = node.getAttribute(key)
        if (value) vector.setAttribute(key, value)
      }
      // Keep the path crossing the rim identical to the outside stroke.
      // Only the settled selection should display the filled alternate.
      for (const [kind, d] of [['outline', path], ['solid', solid]] as const) {
        if (!d) continue
        const ink = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        ink.setAttribute('d', d)
        ink.setAttribute('data-' + kind + '-icon', '')
        vector.append(ink)
      }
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

// Pointer events can advance the spring several times before the next paint.
// Hit-test the last drawn lens, including dock spread and endpoint recoil.
function passing({ x, lift, stretch }: Pose, state: State, point: number) {
  if (Math.abs(x - state.goal) < .001 && Math.abs(state.v) < .02) return
  const model = state.dock ? dock : tab
  const center = x + model.spread * lift * (x - state.lastSlot / 2)
  const span = model.width + model.growth * lift + model.stretch * stretch
  return Math.abs(center - point) < span / 2 ? x : undefined
}

/** 位置单位为等宽槽位，独立于字号和方向。CSS 负责转为真实位置。 */
function travel(bar: HTMLElement, state: State, signal: AbortSignal) {
  const project = labelProjection(bar, signal)
  const edge = edgePull()
  let pitch = 1, last = 0, frame = 0
  let painted = lensPose(state, edge, pitch, 0)
  function advance(now: number) {
    const again = step(state, Math.max(0, now - last))
    last = Math.max(last, now)
    return again
  }
  function draw(now: number) {
    frame = 0
    const again = advance(now)
    painted = lensPose(state, edge, pitch, now)
    const { x, lift, stretch } = painted
    project?.(lift)
    bar.style.setProperty('--vq-position', String(x))
    bar.style.setProperty('--vq-lifted', String(lift))
    bar.style.setProperty('--vq-stretch', String(stretch))
    if (again || edge.busy()) frame = requestFrame(draw)
    else bar.removeAttribute('data-vq-moving')
  }
  const stop = () => {
    cancelFrame(frame)
    edge.tick(0, true)
    project?.(0)
    bar.removeAttribute('data-vq-moving')
    frame = 0
    state.down = false
    state.x = state.destination = state.goal
    state.sweep = state.v = state.lift = state.rise = state.dragWidth = state.stretch = state.rate = 0
    painted = lensPose(state, edge, pitch, 0)
    for (const key of ['--vq-position', '--vq-lifted', '--vq-stretch']) bar.style.removeProperty(key)
  }
  signal.addEventListener('abort', stop, { once: true })
  function run(active: boolean, goal: number, down = false, width = 0, beyond?: number) {
    if (!active || signal.aborted || document.hidden) {
      state.goal = goal
      return stop()
    }
    const now = performance.now()
    if (frame) advance(now)
    else {
      last = now
      bar.toggleAttribute('data-vq-moving', true)
      painted = lensPose(state, edge, pitch, now)
      bar.style.setProperty('--vq-position', String(painted.x))
      frame = requestFrame(draw)
    }
    if (state.dragWidth && !width) releaseSpeed(state, goal)
    if (width) pitch = width
    edge.set(beyond, Math.min(16, pitch * .2), now)
    state.goal = goal
    state.dragWidth = width
    state.down = down
  }
  const hit = (point: number) => passing(painted, state, point)
  const hold = () => catchPose(state, painted, edge, pitch)
  return { run, hold, hit }
}

function observe(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal, refresh: () => void, update: () => void) {
  const observer = new MutationObserver(refresh)
  watchPreferences(refresh, signal)
  const labels = new MutationObserver(update)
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

function initialState(bar: HTMLElement, lastSlot: number): State {
  return {
    dock: bar.classList.contains('vq-nav-dock'),
    x: 0, v: 0, goal: 0, lift: 0, rise: 0, down: false, dragWidth: 0, stretch: 0, rate: 0, lastSlot,
  }
}

function control(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal): Lens {
  const sync = typeof CSS !== 'undefined' && CSS.supports('mask-composite', 'intersect, intersect, add') && mountLens(bar, items, signal)
  let approved = sync && sync()
  let selected: number | undefined, tracking: number | undefined
  let active = false, moving = false
  const state = initialState(bar, items.length - 1)
  const { run, hold, hit } = travel(bar, state, signal)
  let pending = 0
  signal.addEventListener('abort', () => cancelFrame(pending), { once: true })
  const refresh = () => {
    moving = motionAllowed() && !bar.matches('[data-compact],[data-collapsed]')
    active = moving && approved && glassAllowed()
    bar.toggleAttribute('data-vq-liquid', active)
    if (!active || document.hidden) {
      const current = tracking ?? selected ?? 0
      if (!moving) run(false, current)
      bar.style.setProperty('--vq-index', String(current))
    }
  }
  observe(bar, items, signal, refresh, () => {
    approved = sync && sync()
    refresh()
  })
  refresh()
  const move = (goal: number, down = false, width = 0, beyond?: number) => {
    if (pending) { cancelFrame(pending); pending = 0 }
    tracking = width > 0 ? goal : undefined
    run(moving, goal, down, width, beyond)
    if (!down || (!active && width > 0)) bar.style.setProperty('--vq-index', String(goal))
  }
  return {
    commit(slot) {
      // The initial route needs only --vq-index. No movement, no cold rAF.
      if (selected === undefined && !state.down) {
        state.x = state.goal = state.destination = selected = slot
        return bar.style.setProperty('--vq-index', String(slot))
      }
      selected = slot
      move(slot)
    },
    press(slot, point, width) {
      const x = moving ? hit(point) : undefined
      if (x !== undefined) {
        move(Math.max(0, Math.min(state.lastSlot, x)), true, width)
        hold()
        return x
      }
      if (state.dock || slot === selected) move(slot, true)
      return slot
    },
    track: (slot, width, beyond) => move(slot, true, width, beyond),
    release(tap) {
      // Let the native click commit the preview. Roll back only if the
      // click never arrives, without steering toward the old slot first.
      const restore = () => move(selected ?? 0)
      if (tap && state.down && state.goal !== selected) pending = requestFrame(restore)
      else restore()
    },
  }
}

/** Unsampled tabs keep native hits, drag, cancellation and the CSS selection indicator. */
export function selectionTrack(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal) {
  let selected = 0
  const paint = (slot: number) => bar.style.setProperty('--vq-index', String(slot))
  const commit = (slot: number) => { selected = slot; paint(slot) }
  return drag(bar, items, { commit, press: slot => slot, track: paint, release: () => paint(selected) }, signal)
}

export function navigationLens(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal): (slot: number) => void {
  return drag(bar, items, control(bar, items, signal), signal)
}
