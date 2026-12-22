import { motionAllowed } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { travel } from './travel.js'
import { wallpaper } from './art.js'
import { loader, type Model, type Snapshot } from './bridge.js'
import { editTitle, fit } from './lettering.js'
import { createCurve } from './curve.js'
import { lift } from './lift.js'

const clamp = (v: number, max: number) => Math.max(0, Math.min(v, max))
const keys: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
}

// Keep the lens under the pointer. Only the light shifts as the page moves.
function scrollLight(frame: Snapshot, signal: AbortSignal, update: () => void) {
  const art = frame.image.parentElement!
  let pending = 0
  function paint() {
    pending = 0
    const tilt = !motionAllowed() ? 0 :
      clamp(window.scrollY / Math.max(1, frame.height), 1)
    if (frame.tilt === tilt || document.hidden || art.hidden) return
    frame.tilt = tilt
    frame.host.style.setProperty('--lab-glint', (-28 + 105 * tilt) + 'deg')
    update()
  }
  function schedule() {
    if (pending || art.hidden || (!frame.tilt && document.documentElement.dataset.tier === 'L0')) return
    if (window.scrollY > frame.height + 120 && frame.tilt === 1) return
    pending = requestFrame(paint)
  }
  window.addEventListener('scroll', schedule, { signal, passive: true })
  const observer = new MutationObserver(schedule)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tier'] })
  signal.addEventListener('abort', () => {
    cancelFrame(pending)
    observer.disconnect()
  }, { once: true })
}

function project(frame: Snapshot, zoom: HTMLElement, reflection: HTMLElement) {
  const { diameter } = frame
  const scale = zoom.parentElement!.hasAttribute('data-warp') ? 1 + frame.lift * .035 : 1
  const tx = frame.x * scale + diameter / 2 * (scale - 1)
  const ty = frame.y * scale + diameter / 2 * (scale - 1)
  zoom.style.transform = `translate3d(${-tx}px,${-ty}px,0) scale(${scale})`
  const ry = diameter * 1.055 + frame.y * .29
  reflection.style.transform = `translate3d(${-frame.x}px,${ry}px,0) scale(1,-.29)`
}

function position(frame: Snapshot, signal: AbortSignal, update: () => void) {
  const { host, image } = frame
  const zoom = host.querySelector<HTMLElement>('.lab-field')!
  const warp = createCurve(signal)
  const art = image.parentElement!
  const reflection = host.querySelector<HTMLElement>('.lab-return .lab-type')!
  let u = .694, v = .387
  let originX = 0, originY = 0
  // Between interactions CSS owns the percentage anchor, including the
  // resize frame before ResizeObserver fires. Pointer moves only transform.
  function park() {
    if (frame.detached) return
    originX = frame.x
    originY = frame.y
    host.style.left = 'calc(' + u * 100 + '% - ' + frame.diameter / 2 + 'px)'
    host.style.top = 'calc(' + v * 100 + '% - ' + frame.diameter / 2 + 'px)'
    host.style.transform = 'none'
  }
  function draw(x: number, y: number) {
    const { diameter, width, height } = frame
    frame.x = clamp(x, width - diameter)
    frame.y = clamp(y, height - diameter)
    u = (frame.x + diameter / 2) / width
    v = (frame.y + diameter / 2) / height
    host.style.transform = `translate3d(${frame.x - originX}px,${frame.y - originY}px,0)`
    focus()
  }
  function focus() {
    if (frame.detached) return
    project(frame, zoom, reflection)
    update()
  }
  function resize() {
    if (art.hidden) { warp.clear(); return update() }
    const w = art.clientWidth, h = art.clientHeight, d = host.offsetWidth
    if (!w || !h || !d) return
    frame.width = w
    frame.height = h
    frame.diameter = d
    fit(frame)
    const enhanced = document.documentElement.dataset.tier !== 'L0'
    if (!enhanced) warp.clear()
    zoom.parentElement!.toggleAttribute('data-warp', enhanced && warp.resize(d))
    zoom.style.width = w + 'px'
    zoom.style.height = h + 'px'
    if (frame.detached) return
    draw(u * w - d / 2, v * h - d / 2)
    park()
  }
  keyboard(frame, signal, travel(frame, draw, update, park, signal))
  lift(frame, signal, () => {
    warp.focus(frame.lift)
    focus()
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'click']) {
    host.addEventListener(event, park, { signal })
  }
  observe(frame, resize, signal)
}

function observe(frame: Snapshot, resize: () => void, signal: AbortSignal) {
  const art = frame.image.parentElement!
  resize()
  const change = new MutationObserver(resize)
  change.observe(art, { attributes: true, attributeFilter: ['hidden'] })
  change.observe(frame.title, { childList: true, subtree: true, characterData: true })
  change.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tier'] })
  signal.addEventListener('abort', () => change.disconnect(), { once: true })
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(resize)
    observer.observe(art)
    signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  } else window.addEventListener('resize', resize, { signal })
}

function keyboard(frame: Snapshot, signal: AbortSignal, travel: { step(x: number, y: number): void, center(): void }) {
  const { host } = frame
  host.addEventListener('keydown', e => {
    const delta = keys[e.key]
    if (!delta) return
    e.preventDefault()
    const step = e.shiftKey ? 32 : 8
    travel.step(delta[0] * step, delta[1] * step)
  }, { signal })
  host.addEventListener('click', e => {
    if (e.detail === 0) travel.center()
  }, { signal })
}

export function installLens(signal: AbortSignal) {
  const load = loader(signal)
  const host = document.getElementById('lab-lens')!
  const image = document.querySelector<HTMLImageElement>('#lab-art')!
  const title = document.querySelector<HTMLElement>('#lab-hero h2')!
  const skin = host.querySelector<HTMLElement>('.lab-lens-skin')!
  const frame: Snapshot = { host, skin, image, title, revision: 0, detached: false,
    width: 0, height: 0, x: 0, y: 0, diameter: 0, tilt: 0, lift: 0 }
  let index = 0, revision = 0
  let model: Model | undefined
  function change() {
    image.parentElement!.toggleAttribute('data-grid', index % 4 === 3)
    image.src = host.querySelector('img')!.src = wallpaper(index++,hero.clientWidth / Math.max(1,hero.clientHeight))
    host.querySelector('canvas')?.remove()
  }
  const draw = () => model?.draw(frame)
  image.addEventListener('load', draw, { signal })
  document.getElementById('lab-change')!.addEventListener('click', change, { signal })
  const hero = image.parentElement!
  const visibility = new MutationObserver(() => {
    if (!hero.hidden && !image.hasAttribute('src')) change()
  })
  visibility.observe(hero, { attributes: true, attributeFilter: ['hidden'] })
  signal.addEventListener('abort', () => visibility.disconnect(), { once: true })
  position(frame, signal, draw)
  editTitle(frame, signal)
  scrollLight(frame, signal, draw)
  function release() {
    revision++
    model?.release()
    model = undefined
  }
  signal.addEventListener('abort', release, { once: true })
  return async (enable: boolean, failure: () => void) => {
    if (!enable) return release()
    if (model) return draw()
    const request = ++revision
    try {
      const open = await load()
      if (request !== revision || signal.aborted) return
      model = open(failure)
      draw()
    } catch (error) {
      console.warn('Lens preview unavailable', error)
      if (request === revision) failure()
    }
  }
}
