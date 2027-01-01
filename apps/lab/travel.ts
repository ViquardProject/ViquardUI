import { glassAllowed } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { dragStrain } from '../../packages/dom/strain.js'
import { bindTranslation } from '../../packages/dom/point.js'
import type { Snapshot } from './bridge.js'
import { reader } from './reader.js'
import { lensPull } from './lens-pull.js'

type Draw = (x: number, y: number) => void

function flight(scene: Snapshot, update: () => void, signal: AbortSignal) {
  const { host, image } = scene
  const hero = image.parentElement!
  const home = document.getElementById('lab-home')!
  let lens: ReturnType<typeof reader> | undefined
  let x = 0, y = 0, pending = 0
  function paint() {
    pending = 0
    lens?.draw(x, y, scene.diameter)
  }
  function schedule() {
    if (!pending && lens && !document.hidden) pending = requestFrame(paint)
  }
  // Free movement and its return control also work without a projection.
  function sync() {
    if (scene.detached && glassAllowed()) {
      lens ??= reader(scene.skin, schedule)
      schedule()
    } else {
      cancelFrame(pending)
      pending = 0
      lens?.release()
      lens = undefined
    }
  }
  function place(left: number, top: number) {
    if (!scene.detached) {
      scene.detached = true
      sync()
      hero.toggleAttribute('data-floating', true)
      host.toggleAttribute('data-free', true)
      home.hidden = false
      update()
    }
    x = Math.max(0, Math.min(innerWidth - scene.diameter, left))
    y = Math.max(0, Math.min(innerHeight - scene.diameter, top))
    host.style.transform = `translate3d(${x}px,${y}px,0)`
    const side = x + scene.diameter < innerWidth - 14 ? x + scene.diameter - 26 : x - 4
    home.style.transform = `translate3d(${side}px,${y + 1}px,0)`
    cancelFrame(pending)
    paint()
  }
  function stop() {
    if (!scene.detached) return
    scene.detached = false
    sync()
    home.hidden = true
    hero.removeAttribute('data-floating')
    host.removeAttribute('data-free')
  }
  document.addEventListener('scroll', schedule, { capture: true, passive: true, signal })
  window.addEventListener('resize', () => { if (scene.detached) place(x, y) }, { signal })
  signal.addEventListener('abort', stop, { once: true })
  document.addEventListener('visibilitychange', sync, {signal})
  return { place, stop, home, sync }
}

function deform(scene: Snapshot, signal: AbortSignal, focus: () => void) {
  const host = scene.host, hero = scene.image.parentElement!
  let moving = false
  const strain = dragStrain(host,signal,(a,b,c) => {
    scene.strain = [a,b,c]
    if (!moving && !signal.aborted && !hero.hidden) focus()
  })
  function sample(x:number,y:number) {
    moving = true
    strain.move(x,y)
    moving = false
  }
  return { ...strain, sample }
}

// Repeat keys start from the last clamped position. Cross and re-enter
// on the edge in free mode, allowing for half a pixel of layout rounding.
function outside(box:DOMRect,x:number,y:number,diameter:number,freeKey:boolean) {
  const reach = freeKey ? .5 : diameter/2
  return x + reach < box.left || x + diameter - reach > box.right ||
    y + reach < box.top || y + diameter - reach > box.bottom
}

export function travel(scene: Snapshot, draw: Draw, update: () => void, park: () => void, signal: AbortSignal, focus: () => void) {
  const { host, image } = scene
  const glass = flight(scene, update, signal)
  const strain = deform(scene,signal,focus)
  const pull = lensPull(scene,draw,park,signal)
  const free = document.getElementById('lab-free')!
  const hero = image.parentElement!
  let box = hero.getBoundingClientRect()
  const stop = pointer(host,free,pull,read,(x,y) => {
    strain.sample(x,y)
    move(x,y)
  },signal)
  function read() {
    box = hero.getBoundingClientRect()
    const {left:x,top:y} = host.getBoundingClientRect()
    strain.start(x,y)
    return {x,y}
  }
  function move(x: number, y: number, keyboard = false) {
    const {solid,contrast} = document.documentElement.dataset
    if (!hero.closest('dialog') && solid !== 'true' && contrast !== 'true' &&
        outside(box,x,y,scene.diameter,keyboard && free.getAttribute('aria-pressed')==='true')) {
      return glass.place(x, y)
    }
    glass.stop()
    draw(x - box.left, y - box.top)
  }
  function reset() {
    stop()
    strain.clear()
    glass.stop()
    draw(.694 * scene.width - scene.diameter / 2, .387 * scene.height - scene.diameter / 2)
  }
  free.addEventListener('click', () => {
    stop()
    const on = free.getAttribute('aria-pressed') !== 'true'
    free.setAttribute('aria-pressed', String(on))
    document.getElementById('lab-gesture')!.textContent = on ? '拖过页面文字，双击收回' : '拉动镜片，松手回弹'
    host.setAttribute('aria-label',(on ? '自由移动镜片' : '拉动玻璃镜片，松手回弹')+'，方向键微调，回车居中')
    if (!on) reset()
  },{signal})
  glass.home.addEventListener('click', () => { reset(); host.focus() }, { signal })
  host.addEventListener('dblclick', reset, { signal })
  host.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.defaultPrevented && scene.detached) reset()
  }, { signal })
  const state = new MutationObserver(() => {
    const { solid, contrast } = document.documentElement.dataset
    if (scene.detached && (hero.hidden || solid === 'true' || contrast === 'true')) reset()
    else glass.sync()
  })
  state.observe(hero, { attributes: true, attributeFilter: ['hidden'] })
  state.observe(document.documentElement, { attributes: true, attributeFilter: ['data-solid', 'data-contrast', 'data-theme', 'data-tier', 'data-motion'] })
  signal.addEventListener('abort', () => state.disconnect(), { once: true })
  return {
    step(dx: number, dy: number) { stop(); const start = read(); move(start.x + dx, start.y + dy, true) },
    center() { stop(); glass.stop(); draw((scene.width-scene.diameter)/2, (scene.height-scene.diameter)/2) }
  }
}

function pointer(host: HTMLElement, free: HTMLElement, pull: ReturnType<typeof lensPull>,
  read: () => {x:number,y:number}, move: Draw, signal: AbortSignal) {
  let hold: ReturnType<typeof pull.start> | undefined
  function start() {
    if (free.getAttribute('aria-pressed') === 'true' || host.hasAttribute('data-free')) return read()
    hold = pull.start()
    return {x:0,y:0}
  }
  const cancel = bindTranslation(host,start,(x,y) => {
    if (hold) hold.move(x,y)
    else move(x,y)
  },signal, cancelled => { hold?.end(cancelled); hold = undefined })
  return () => { cancel(); pull.reset() }
}
