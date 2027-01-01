import { motionAllowed } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame, commitFrame } from '../../packages/dom/scheduler.js'
import { travel } from './travel.js'
import { wallpaper } from './art.js'
import { loader, type Model, type Snapshot } from './bridge.js'
import { editTitle, fit } from './lettering.js'
import { createCurve, returnScale } from './curve.js'
import { showcase } from './showcase.js'
import { paper } from './planes.js'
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
    const tilt = !motionAllowed() || document.documentElement.dataset.theme==='dark' ? 0 :
      clamp(window.scrollY / Math.max(1, frame.height), 1)
    if (frame.tilt === tilt || document.hidden || art.hidden) return
    frame.tilt = tilt
    frame.host.style.setProperty('--lab-glint', (-28 + 105 * tilt) + 'deg')
    update()
  }
  function schedule() {
    if (pending || art.hidden) return
    const { tier, theme } = document.documentElement.dataset
    const still = tier === 'L0' || theme === 'dark'
    if (still ? !frame.tilt : frame.tilt === 1 && window.scrollY > frame.height + 120) return
    pending = requestFrame(paint)
  }
  window.addEventListener('scroll', schedule, { signal, passive: true })
  const observer = new MutationObserver(schedule)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tier','data-theme'] })
  signal.addEventListener('abort', () => {
    cancelFrame(pending)
    observer.disconnect()
  }, { once: true })
}

function project(frame: Snapshot, zoom: HTMLElement, reflection: HTMLElement) {
  const r = frame.diameter/2
  const [a,b,c] = frame.strain
  const det = a*c-b*b
  // Keep both sources registered to the backdrop when the shell stretches.
  const move = `translate(${r}px,${r}px) matrix(${c/det},${-b/det},${-b/det},${a/det},0,0)`
  const origin = `translate3d(${-frame.x-r}px,${-frame.y-r}px,0)`
  zoom.style.transform = move + ' ' + origin
  reflection.style.transform = move + ' scale(' + returnScale + ') ' + origin
}

function contact(frame: Snapshot, signal: AbortSignal) {
  const {host} = frame
  host.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button) return
    const box = host.getBoundingClientRect()
    frame.contact = [(e.clientX-box.left)/box.width*2-1,(e.clientY-box.top)/box.height*2-1]
  }, {signal})
  host.addEventListener('keydown', () => { frame.contact = [0,0] }, {signal})
}

function position(frame: Snapshot, signal: AbortSignal, update: () => void) {
  const { host, image } = frame
  const zoom = host.querySelector<HTMLElement>('.lab-field')!
  const warp = createCurve(signal)
  const art = image.parentElement!
  const reflection = host.querySelector<HTMLElement>('.lab-return .lab-field')!
  let u = .694, v = .387, originX = 0, originY = 0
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
    zoom.style.width = reflection.style.width = w + 'px'
    zoom.style.height = reflection.style.height = h + 'px'
    if (frame.detached) return
    draw(u * w - d / 2, v * h - d / 2)
    park()
  }
  keyboard(frame, signal, travel(frame, draw, update, park, signal,focus))
  contact(frame,signal)
  lift(frame, signal, () => {
    warp.focus(frame.lift)
    focus()
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'click']) {
    host.addEventListener(event, park, { signal })
  }
  observe(frame, resize, signal)
  return (x:number,y:number) => { u = x; v = y; resize() }
}

function observe(frame: Snapshot, resize: () => void, signal: AbortSignal) {
  const art = frame.image.parentElement!
  resize()
  const change = new MutationObserver(resize)
  change.observe(art, { attributes: true, attributeFilter: ['hidden'] })
  change.observe(frame.title, { childList: true, subtree: true, characterData: true })
  change.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tier','data-theme'] })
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

// Loading the optional renderer can straddle a tab switch. Do not treat
// a hidden document as a failed GPU or replay an obsolete tier request.
function opticsSession(frame:Snapshot,signal:AbortSignal) {
  const load = loader(signal)
  let revision = 0, model:Model | undefined, resume:(()=>void) | undefined
  const submit = () => model?.draw(frame)
  const draw = () => { if (model) commitFrame(submit) }
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden) resume?.()
  },{signal})
  function release() {
    revision++
    resume = undefined
    model?.release()
    model = undefined
  }
  signal.addEventListener('abort', release, { once: true })
  const enableLens = async (enable: boolean, failure: () => void) => {
    if (!enable || signal.aborted) return release()
    if (model) return draw()
    const request = ++revision
    resume = undefined
    try {
      const open = await load()
      if (request !== revision || signal.aborted) return
      if (document.hidden) {
        resume = () => { if (request === revision) void enableLens(true,failure) }
        return
      }
      model = open(failure,paper())
      draw()
    } catch (error) {
      console.warn('Lens preview unavailable', error)
      if (request === revision) failure()
    }
  }
  return { draw, enableLens }
}

export function installLens(signal: AbortSignal) {
  const host = document.getElementById('lab-lens')!
  const image = document.querySelector<HTMLImageElement>('#lab-art')!
  const title = document.querySelector<HTMLElement>('#lab-hero h2')!
  const skin = host.querySelector<HTMLElement>('.lab-lens-skin')!
  const frame: Snapshot = { host, skin, image, title, revision: 0, detached: false,
    width: 0, height: 0, x: 0, y: 0, diameter: 0, tilt: 0, lift: 0, strain: [1,0,1], diffusion: 0, contact: [0,0] }
  let index = 0
  function setImage(url: string) {
    if (image.src === url) return
    image.src = url
    for (const img of host.querySelectorAll('img')) img.src = image.src
    host.querySelector('canvas')?.remove()
  }
  function change() {
    image.parentElement!.toggleAttribute('data-grid', index % 4 === 3)
    setImage(wallpaper(index++,hero.clientWidth / Math.max(1,hero.clientHeight)))
  }
  const { draw, enableLens } = opticsSession(frame,signal)
  image.addEventListener('load', draw, { signal })
  document.getElementById('lab-change')!.addEventListener('click', change, { signal })
  const hero = image.parentElement!
  const visibility = new MutationObserver(() => {
    if (!hero.hidden && !image.hasAttribute('src')) change()
  })
  visibility.observe(hero, { attributes: true, attributeFilter: ['hidden'] })
  signal.addEventListener('abort', () => visibility.disconnect(), { once: true })
  const locate = position(frame, signal, draw)
  const open = showcase(frame,signal,setImage,draw,locate)
  editTitle(frame, signal)
  scrollLight(frame, signal, draw)
  return { enableLens, open }
}
