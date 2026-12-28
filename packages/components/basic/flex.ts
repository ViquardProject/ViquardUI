import { grip, momentum, releaseSkin, recoilMs, type Skin } from '../../core/elastic.js'
import { round } from '../../core/fusion.js'
import { clamp } from '../../core/geometry.js'
import { pullSession } from '../../dom/point.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, interruption } from '../../dom/preferences.js'
import { chipSurfaces } from './chips.js'
import { localPixels } from '../../tokens/budget.js'

const eligible = '.vq-btn,.vq-chip,.vq-step,.vq-select,.vq-color,.vq-tools .vq-action,.vq-format .vq-data-icon,[data-vq-elastic]'
const exclude = '[data-style=plain],[data-style=inset],input:not([type=checkbox],[type=radio]),textarea,[contenteditable]'
type Light = (el: HTMLElement, point: {clientX:number,clientY:number}, box: DOMRect) => void

// Keep the button and focus ring stationary. A group of toolbar items has
// one continuous surface, so its icons and the common outline move together.
function surface(node: HTMLElement, owner: HTMLElement, cancel: () => void) {
  const textButton = node.classList.contains('vq-btn') &&
    Array.from(node.childNodes).some(n => n.nodeType === 3 && n.textContent?.trim())
  const whole = owner !== node || textButton || (!node.matches('.vq-nav-icon') &&
    node.matches('.vq-tools > button,.vq-select,.vq-color,.vq-nav-tools .vq-btn,.vq-nav-crumbs > .vq-btn,.vq-nav-search > .vq-btn,[data-vq-elastic]'))
  const chip = chipSurfaces.get(owner)?.(owner,cancel)
  let frame = 0, pose: Skin | undefined
  function paint(next: Skin) {
    const {xx,xy,yy,x,y} = next
    const matrix = 'matrix(' + [xx,xy,xy,yy,x,y].map(round).join(',') + ')'
    if (!pose) owner.setAttribute('data-vq-flex',whole ? 'group' : '')
    pose = next
    owner.style.setProperty('--vq-pull',matrix)
    if (!whole) owner.style.setProperty('--vq-offset',round(x) + 'px ' + round(y) + 'px')
    owner.dispatchEvent(new Event('vq-material-frame',{bubbles:true}))
  }
  function clear() {
    cancelFrame(frame)
    chip?.clear()
    if (!pose) return
    // A displaced shell and its ink must reset in the same paint. Give
    // the next tap its transition back after that paint, without a reflow.
    if (!whole && owner.isConnected && Math.hypot(pose.x,pose.y) > .01) {
      owner.removeAttribute('data-vq-pulse')
      owner.setAttribute('data-vq-reset','')
      requestFrame(()=>requestFrame(()=>owner.removeAttribute('data-vq-reset')))
    }
    pose = undefined
    owner.removeAttribute('data-vq-flex')
    owner.removeAttribute('data-vq-local')
    owner.style.removeProperty('--vq-pull')
    owner.style.removeProperty('--vq-offset')
    owner.dispatchEvent(new Event('vq-material-frame',{bubbles:true}))
  }
  function settle(vx: number, vy: number, done: () => void) {
    const from = pose!, start = performance.now()
    function step(now: number) {
      const dt = Math.max(0,now-start)
      if (dt >= recoilMs || !owner.isConnected) return done()
      paint(releaseSkin(from,vx,vy,dt))
      frame = requestFrame(step)
    }
    frame = requestFrame(step)
  }
  return {owner,chip,paint,settle,clear,read:()=>pose,freeze:()=>cancelFrame(frame)}
}

function gesture(skin: ReturnType<typeof surface>, node: HTMLElement, start: PointerEvent,
  illuminate: Light, reset: () => void, done: () => void) {
  const target = (start.target as Element).closest<HTMLElement>('button') ?? node
  const box = node.getBoundingClientRect(), group = skin.owner
  const size = group === node ? box : group.getBoundingClientRect()
  const local = (size.width+20)*(size.height+20)*devicePixelRatio**2 <= localPixels.highlight
  const origin = skin.read()
  const strain = grip(size.width,size.height,node.classList.contains('vq-primary'),origin)
  const began = performance.now()
  const velocity = momentum(began,origin)
  let lift = 0, x = 0, y = 0
  function paint(now: number) {
    const t = clamp((now-began)/118)
    const next = strain(x,y,1-(1-t)**3)
    skin.chip?.track(next,x,y,origin)
    velocity.track(next,now)
    skin.paint(next)
    lift = t < 1 && !origin ? requestFrame(paint) : 0
  }
  function move(dx: number, dy: number) {
    cancelFrame(lift)
    if (local && !skin.read()) group.setAttribute('data-vq-local','')
    x = dx
    y = dy
    illuminate(node,{clientX:start.clientX+dx,clientY:start.clientY+dy},box)
    paint(performance.now())
  }
  function end(cancelled: boolean, moved: boolean) {
    cancelFrame(lift)
    if (moved) {
      reset()
      target.removeAttribute('data-vq-pulse')
    }
    if (cancelled || !skin.read() || !glassAllowed()) return done()
    const {vx,vy} = velocity.lift(performance.now())
    skin.settle(vx,vy,done)
  }
  return {move,end,target,sample:()=>cancelFrame(lift)}
}

// Crossing the edge of a control ends hover, never a captured pull. Only
// the current gesture has window listeners. No timer runs while held still.
export function contactFlex(root: HTMLElement, signal: AbortSignal, illuminate: Light, reset: () => void) {
  // A second contact may be on a different control while the first is
  // still relaxing. Only a contact on the same surface catches its spring.
  const skins = new Map<HTMLElement, ReturnType<typeof surface>>()
  let stop: (()=>void) | undefined, block: HTMLElement | undefined
  const settings = interruption(clear,glassAllowed)
  function clear() {
    stop?.()
    for (const skin of skins.values()) skin.clear()
    skins.clear()
    settings.disconnect()
  }
  function press(node: HTMLElement, event: PointerEvent) {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || stop || !node.matches(eligible)) return
    if (!(event.target instanceof Element) || event.target.closest(exclude)) return
    if (node.closest('.vq-nav-list') && !node.hasAttribute('data-vq-elastic')) return
    const owner = node.closest<HTMLElement>('.vq-toolgroup,.vq-format') ?? node
    const retire = () => {
      skins.get(owner)?.clear()
      skins.delete(owner)
      if (!skins.size) settings.disconnect()
    }
    const skin = skins.get(owner) ?? surface(node,owner,clear)
    skins.set(owner,skin)
    skin.freeze()
    settings.start()
    const pull = gesture(skin,node,event,illuminate,reset,retire)
    stop = pullSession(pull.target,event,pull,suppress => {
      stop = undefined
      if (suppress) block = pull.target
    })
  }
  root.addEventListener('pointerdown', event => { if (event.isPrimary) block = undefined }, {capture:true,signal})
  root.addEventListener('click', event => {
    if (!block || !(event.target instanceof Node) || !block.contains(event.target)) return
    if (!event.detail && !(event instanceof PointerEvent && event.pointerType)) return
    block = undefined
    event.preventDefault()
    event.stopImmediatePropagation()
  },{capture:true,signal})
  signal.addEventListener('abort',clear,{once:true})
  return {press,active:()=>!!stop}
}
