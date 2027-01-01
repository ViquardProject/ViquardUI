import { drag, type Lens } from './nav-gesture.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { position, presentStep, lensPose, catchPose, releaseSpeed, type State, type Pose } from '../../core/nav-motion.js'
import { edgePull } from '../../core/elastic.js'
import { swipeShape } from '../shared/swipe.js'
import { compactDock, compactTab, dock, tab } from '../../tokens/geometry.js'
import { wideRail } from '../../tokens/index.js'
import { labelProjection } from './nav-dock.js'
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
function passing({ x, lift, stretch }: Pose, state: State, point: number, wide:boolean) {
  if (Math.abs(x - state.goal) < .001 && Math.abs(state.v) < .02) return
  const model = state.dock ? (wide ? dock : compactDock) : (wide ? tab : compactTab)
  const center = x + model.spread * lift * (x - state.lastSlot / 2)
  const span = model.width + model.growth * lift + model.stretch * stretch
  return Math.abs(center - point) < span / 2 ? x : undefined
}

// A captured fingertip owns the centre. Keep the spring behind it for
// strain and lighting, and hand off from the visible pose on release.
function heldPosition(state:State, lift:number, wide:boolean, point:number) {
  const spread=state.dock ? (wide ? dock : compactDock).spread*lift : 0
  return (point + spread*state.lastSlot/2)/(1+spread)
}

function projector(bar: HTMLElement, items: HTMLElement[], state: State, signal: AbortSignal) {
  const project = labelProjection(bar, signal)
  let previousDraw = 0, gleam = 0
  return (now:number, {x,lift,stretch}:Pose, again?:boolean)=>{
    const elapsed = Math.max(0, now - previousDraw)
    previousDraw = now
    // Follow the same local direction as the CSS rail, including a
    // change after mount. Don't flush style for each newly mounted lens.
    const direction = bar.matches(':is(:dir(rtl))') ? -1 : 1
    const angle = direction * (.19 * (x / Math.max(1,state.lastSlot) - .5) + .25 * Math.tanh(state.v * .51))
    gleam += (angle - gleam) * (again ? 1 - Math.exp(-elapsed / 39) : 1)
    project?.({lift,stretch,offset:direction*(x-state.lastSlot/2),gleam})
    // The widest stretched dock spans <1.8 slots. Keep its half-width
    // plus each full label's half-slot and never cull across the rim.
    if (state.dock) items.forEach((item,i) => item.toggleAttribute('data-vq-far', !!lift && Math.abs(x-i) > 1.4))
    if (again === undefined) return
    bar.style.setProperty('--vq-gleam-pos',((.5 + gleam) * 100).toFixed(2) + '%')
    bar.style.setProperty('--vq-gleam-shift',(gleam*1.8).toFixed(3)+'px')
    bar.style.setProperty('--vq-position', String(x))
    bar.style.setProperty('--vq-lifted', String(lift))
    bar.style.setProperty('--vq-stretch', String(stretch))
  }
}

function settle(bar:HTMLElement, state:State) {
  state.x = state.destination = state.goal
  state.sweep = state.v = state.lift = state.rise = state.dragWidth = state.stretch = state.rate = 0
  bar.removeAttribute('data-vq-moving')
  for (const key of ['--vq-position', '--vq-lifted', '--vq-stretch', '--vq-gleam-pos','--vq-gleam-shift']) bar.style.removeProperty(key)
}

// Fingers stay in viewport coordinates. A mouse or pen catches the
// aligned artwork as the rail spreads, retaining the original grab.
type Grip = false | 'finger' | 'rail'

// Only constrain the displayed position after horizontal intent is
// established. The spring keeps driving shape, glints and release speed.
function gripMode(bar:HTMLElement, caught:boolean): Grip {
  return caught ? 'finger' : bar.hasAttribute('data-vq-track') && 'rail'
}

// A dock starts travelling at press, a tab waits for horizontal intent.
// Track the remaining gap to the press target before replacing it with
// the drag target. Zero gap or crossing the lens locks the grip at once.
function railGrip(state: State) {
  let start = -Infinity, direction = 0
  function begin(now: number, goal: number) {
    start = now
    direction = Math.sign((state.down ? state.goal : goal) - position(state))
  }
  function offset(now: number) {
    const t = (now - start) / wideRail.tabTrack.ms
    if (t >= 1) return 0
    const gap = position(state) - state.goal
    if (gap * direction >= 0) {
      start = -Infinity
      return 0
    }
    return gap * (1-t) * (1-t) * (1+2*t)
  }
  return { begin, offset }
}

// Keep tap geometry on its own spring. A captured drag also deforms the
// physical rim, the label masks and the projected background together.
function liquidShape(state:State) {
  const shape = swipeShape()
  let base = 0
  function update(pose:Pose, now:number) {
    base = pose.stretch
    const wave = shape.tick(now)
    if (!shape.busy()) return false
    const strain = wave * pose.lift
    pose.stretch = state.dock
      ? Math.min(1.95, Math.max(-.85, base + 2.48 * strain))
      : Math.min(5.2, Math.max(-2.6, base + 5.25 * strain))
    return true
  }
  // Re-grabbing the spring must not add the stored wave a second time.
  const spring = (pose:Pose) => ({...pose,stretch:base})
  return { update, spring, reset:shape.reset, sample:shape.sample }
}

/** 位置单位为等宽槽位，独立于字号和方向。CSS 负责转为真实位置。 */
function travel(bar: HTMLElement, items: HTMLElement[], state: State, signal: AbortSignal) {
  const paint=projector(bar,items,state,signal), rail=railGrip(state), shape=liquidShape(state)
  const wide=()=>!!bar.closest('[data-vq-navigation=wide]'), edge=edgePull()
  let pitch = 1, last = 0, frame = 0
  let pinned: Grip = false
  const anchor = (lift:number, point=state.goal) => pinned==='finger'
    ? heldPosition(state,lift,wide(),point) : point + rail.offset(last)
  let painted = lensPose(state,edge,pitch,0)
  function advance(now: number) {
    const again = presentStep(state, Math.max(0, now - last))
    last = Math.max(last, now)
    return again
  }
  function draw(now: number) {
    const again = advance(now)
    painted = lensPose(state,edge,pitch,now)
    if (pinned) painted.x = anchor(painted.lift, state.goal + (painted.x - position(state)))
    const moving = shape.update(painted,now) || again || edge.busy()
    paint(now,painted,moving)
    frame = moving ? requestFrame(draw) : 0
    if (!moving) bar.removeAttribute('data-vq-moving')
  }
  const stop = () => {
    cancelFrame(frame)
    edge.tick(0, true)
    shape.reset()
    pinned = state.down = false
    frame = 0
    settle(bar,state)
    painted = lensPose(state,edge,pitch,0)
    paint(0,painted)
  }
  signal.addEventListener('abort', stop, { once: true })
  function run(active: boolean, goal: number, down = false, width = 0, beyond?: number, pin:Grip = false) {
    if (!active || signal.aborted || document.hidden) { state.goal = goal; return stop() }
    if (state.dock) bar.toggleAttribute('data-vq-moving',true)
    const now = performance.now()
    if (frame) advance(now)
    else {
      last = now
      painted = lensPose(state,edge,pitch,now)
      bar.style.setProperty('--vq-position', String(painted.x))
      frame = requestFrame(draw)
    }
    if (pin==='finger' && !pinned) { state.x = goal; state.v = 0; edge.hold(beyond ?? 0,Math.min(16,width*.2)) }
    if (pin==='rail' && !pinned) rail.begin(now,goal)
    if (pinned && !pin) state.x = anchor(Math.max(0,Math.min(1,state.lift)))
    pinned = pin
    if (state.dragWidth && !width) releaseSpeed(state, goal)
    if (width) pitch = width
    edge.set(beyond, Math.min(16, pitch * .2), now)
    state.goal = goal
    state.dragWidth = width
    state.down = down
  }
  function align(goal: number) {
    painted.x = state.x = state.destination = state.goal = goal
  }
  return {run,align,sample:shape.sample,hit:(point:number)=>passing(painted,state,point,wide()),hold:()=>catchPose(state,shape.spring(painted),edge,pitch)}
}

function catchLens(bar:HTMLElement, left:number, event:PointerEvent, pitch:number) {
  const rect=bar.querySelector('.vq-nav-face')?.getBoundingClientRect()
  if (!rect?.width || event.clientX<rect.left || event.clientX>rect.right) return undefined
  // Keep a centred grab exactly on its detent. Subtracting two rounded
  // slot coordinates here can change whether the touch offset is kept.
  const offset = rect.x + rect.width/2 - left - Math.abs(pitch)/2
  return Math.abs(offset) < .01 ? 0 : offset/pitch
}

function monitor(bar: HTMLElement, items: HTMLElement[], signal: AbortSignal,
  sync: false | (() => boolean), update: (active: boolean) => void) {
  let approved = sync && sync()
  const refresh = () => update(approved && glassAllowed() && !bar.matches('[data-compact],[data-collapsed]'))
  const observer = new MutationObserver(refresh)
  watchPreferences(refresh, signal)
  const labels = new MutationObserver(() => { approved = sync && sync(); refresh() })
  for (const item of items) labels.observe(item, {
    childList: true, characterData: true, subtree: true,
    attributeFilter: ['data-vq-sample','data-vq-filled','d','viewBox','stroke-width','width','height']
  })
  observer.observe(bar, { attributes: true, attributeFilter: ['data-compact', 'data-collapsed'] })
  refresh()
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
  const lastSlot = items.length - 1
  let selected: number | undefined, tracking: number | undefined
  let active = false, caught = false, pending = 0
  const sync = typeof CSS !== 'undefined' && CSS.supports('mask-composite', 'intersect,intersect,add') && mountLens(bar, items, signal)
  const state = initialState(bar,lastSlot)
  const { run, align, hold, hit, sample } = travel(bar, items, state, signal)
  signal.addEventListener('abort', () => cancelFrame(pending), { once: true })
  monitor(bar, items, signal, sync, enabled => {
    active = enabled
    bar.toggleAttribute('data-vq-liquid', active)
    if (!active || document.hidden) {
      const current = tracking ?? selected ?? 0
      run(false, current)
      bar.style.setProperty('--vq-index', String(current))
    }
  })
  const move = (goal: number, down = false, width = 0, beyond?: number) => {
    if (pending) { cancelFrame(pending); pending = 0 }
    tracking = width > 0 ? goal : undefined
    // The observer already retired the lens. Keep its next pickup
    // aligned without tearing down the projection on every basic move.
    if (active) run(true, goal, down, width, beyond, down && gripMode(bar, caught))
    else align(goal)
    if (!down || (!active && width > 0)) bar.style.setProperty('--vq-index', String(goal))
  }
  return {
    sample: event => sample(event, active),
    track: (slot, width, beyond) => move(slot, true, width, beyond),
    commit(slot) {
      const initial = selected === undefined && !state.down
      selected = slot
      if (!initial) return move(slot)
      align(slot)
      bar.style.setProperty('--vq-index', String(slot))
    },
    press(slot, point, event, pitch, left) {
      const delta=active && event.pointerType==='touch' ? catchLens(bar,left,event,pitch) : undefined
      caught=delta!==undefined
      if (delta!==undefined) {
        const home = Math.max(0,Math.min(lastSlot,slot+delta))
        move(home,true,Math.abs(pitch),(slot+delta-home)*Math.abs(pitch))
        return slot+delta
      }
      const x = active ? hit(point) : undefined
      if (x!==undefined) {
        move(Math.max(0, Math.min(lastSlot,x)),true,Math.abs(pitch))
        hold()
        return x
      }
      if (state.dock || slot===selected) move(slot,true)
      return slot
    },
    release(tap) {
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
