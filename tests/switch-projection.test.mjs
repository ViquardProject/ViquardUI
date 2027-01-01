import { test } from 'node:test'
import assert from 'node:assert/strict'
import { switchProjection } from '../dist/packages/components/adjust/adjust-optics.js'
import { lens, selection, switchLens } from '../dist/packages/components/adjust/adjust-lens.js'

test('a cold switch publishes complete frames only and can redirect a pending raster', async t => {
  let clock = 0, cost = 3, requested = false, projected = false
  const images = []
  let attachments = 0
  const ctx = {
    createImageData: (w,h) => ({ data: new Uint8ClampedArray(w*h*4) }),
    putImageData: pixels => images.push(pixels.data.slice())
  }
  const canvas = Object.assign(new EventTarget(), {
    style:{}, setAttribute() {}, getContext: () => ctx,
    remove() { this.parentNode = null },
  })
  const bend = {
    append(child) { attachments++; child.parentNode = this },
    toggleAttribute(name, ready) {
      assert.equal(name, 'data-projected')
      projected = ready
    },
  }
  const thumb = { querySelector: () => bend, closest: () => null }
  globalThis.window = { devicePixelRatio: 2 }
  globalThis.document = {documentElement:{dataset:{tier:'L1'}},createElement: () => canvas}
  globalThis.getComputedStyle = (_, pseudo) => ({
    backgroundColor: pseudo === '::after' ? 'rgb(36,192,96)' : pseudo ? 'rgb(181,181,184)' : 'rgb(255,255,255)'
  })
  globalThis.matchMedia = () => ({matches:false})
  let paletteChanged
  globalThis.MutationObserver = class {
    constructor(callback) { paletteChanged = callback }
    disconnect() {}
  }
  const abort = new AbortController()
  t.after(() => {
    abort.abort()
    for (const key of ['window','document','getComputedStyle','matchMedia','MutationObserver']) delete globalThis[key]
  })
  t.mock.method(performance,'now', () => clock += cost)
  const prepare = switchProjection(thumb,abort.signal,() => { requested = true })
  // As in switchLens, read the palette before writing the shell transform,
  // then project the sampled shape into the retained canvas.
  function paint(active,x,width,height,fill,focus) {
    const project = prepare(active,focus)
    return project?.(x,width,height,fill,focus)
  }
  function tick(x) {
    requested = false
    paint(true,x,1.59,1.54,x,1)
    assert.equal(projected, canvas.parentNode === bend && canvas.style.display !== 'none')
    assert.notEqual(requested, projected)
  }
  // Full focus on the very first sample, then reverse during a partial draw.
  for (let i=0;i<9;i++) tick(1)
  assert.equal(images.length,0)
  for (let i=0;i<40 && !projected;i++) tick(0)
  assert.equal(images.length,1)
  tick(0)
  assert.equal(images.length,1, 'a held projection must not repaint')
  tick(1)
  assert(!projected)
  assert.equal(canvas.parentNode,bend)
  assert.equal(canvas.style.display,'none')
  assert.equal(attachments,1,'a drag reversal must retain the mounted canvas')
  paint(false,1,1,1,1,0)
  assert.equal(canvas.width,0)
  assert.equal(canvas.parentNode,null)
  cost = 0
  tick(0)
  assert(!projected)
  tick(0)
  assert.equal(images.length,2)
  assert.deepEqual(images[0],images[1], 'a reversed slice must match an uninterrupted raster')
  // A palette-only update can yield without discarding the current canvas.
  // During that interval only the CSS rail may be shown.
  cost = 3
  globalThis.getComputedStyle = () => ({backgroundColor:'rgb(128,38,47)'})
  paletteChanged()
  requested = false
  paint(true,0,1.59,1.54,0,1)
  assert(requested && !projected)
  assert.equal(canvas.style.display,'none')
  assert.equal(images.length,2)
  assert.equal(canvas.parentNode,bend)
  cost = 0
  tick(0)
  assert(projected)
  assert.equal(images.length,3)
  assert.equal(attachments,2,'palette changes keep the same canvas attached')
  assert.notDeepEqual(images[1],images[2])
  paletteChanged()
  tick(0)
  assert.equal(images.length,3, 'unrelated inherited attributes preserve the same frame')
  // Ancestor changes can continue throughout an expensive update.
  // With identical computed colors they must not restart each slice.
  globalThis.getComputedStyle = () => ({backgroundColor:'rgb(16,28,39)'})
  cost = 3
  for (let i=0; i<40 && images.length===3; i++) {
    paletteChanged()
    paint(true,0,1.59,1.54,0,1)
    assert.equal(canvas.parentNode,bend)
  }
  assert(projected)
  assert.equal(images.length,4)
  assert.notDeepEqual(images[2],images[3])
  // At 3x, seven rows already use the entire pixel budget. If the
  // time check is unreachable, a cold map finishes in 17 slices.
  paint(false,0,1,1,0,0)
  globalThis.window.devicePixelRatio = 3
  const before = clock
  for (let i=0; i<18; i++) tick(0)
  assert(clock - before >= 2 * 18 * cost, 'each slow 3x slice must check its deadline')
  assert.equal(canvas.width,0)
  cost = 0
  for (let i=0; i<12 && !projected; i++) tick(0)
  assert(projected)
  assert.equal(canvas.width,174)
  assert.equal(images.length,5)

  // A held 3× projection can finish between display frames without
  // publishing partial pixels, or retaining work for superseded poses.
  const tasks = new Map()
  let id = 0
  t.mock.method(globalThis, 'setTimeout', run => { tasks.set(++id,run); return id })
  t.mock.method(globalThis, 'clearTimeout', key => { tasks.delete(key) })
  const hold = x => prepare(true,1)(x,1.59,1.54,x,1,true)
  cost = 3
  requested = false
  hold(1)
  assert.equal(tasks.size,1)
  hold(0)
  assert.equal(tasks.size,1)
  for (let n=0; n<90 && tasks.size; n++) {
    const [key,run]=tasks.entries().next().value
    tasks.delete(key)
    run()
  }
  assert.equal(tasks.size,0)
  assert.equal(requested,false)
  assert.equal(images.length,6)
  assert.deepEqual(images[5],images[4], 'independent slices must be pixel identical')
  hold(1)
  assert.equal(tasks.size,1)
  const resumes = []
  window.scheduler = { yield: () => new Promise(resolve => resumes.push(resolve)) }
  hold(0)
  assert.equal(tasks.size,0, 'the new pose cancels the fallback timer')
  hold(1)
  assert.equal(resumes.length,2)
  resumes.shift()()
  await Promise.resolve()
  assert.equal(resumes.length,1, 'the superseded continuation must stop')
  hold(0)
  for (let n=0; n<90 && resumes.length; n++) {
    resumes.shift()()
    await Promise.resolve()
  }
  assert.equal(resumes.length,0)
  assert.equal(images.length,7)
  assert.deepEqual(images[6],images[4], 'yielding cannot change the raster')
  hold(1)
  assert.equal(resumes.length,1)
  abort.abort()
  resumes.shift()()
  await Promise.resolve()
  assert.equal(resumes.length,0)
  assert.equal(images.length,7, 'unmount cancels pending work')
  assert.equal(tasks.size,0)
  assert(!projected)
  assert.equal(canvas.parentNode,null)
})

function rails(t) {
  const controller = new AbortController()
  const signal = controller.signal
  let step
  globalThis.document = Object.assign(new EventTarget(), {documentElement: {dataset: {tier:'L2'}}})
  globalThis.requestAnimationFrame = callback => { step = callback; return 1 }
  globalThis.cancelAnimationFrame = () => {}
  globalThis.matchMedia = () => Object.assign(new EventTarget(), {matches:false})
  globalThis.MutationObserver = class { observe() {} disconnect() {} }
  t.after(() => {
    controller.abort()
    for (const key of ['document','requestAnimationFrame','cancelAnimationFrame','matchMedia','MutationObserver']) delete globalThis[key]
  })
  function node(parentElement) {
    const style = {
      setProperty(k,v) { this[k]=v },
      removeProperty(k) { delete this[k] },
      getPropertyValue(k) { return this[k] || '' }
    }
    return Object.assign(new EventTarget(), {parentElement, style, dataset:{}, childElementCount:2, querySelector:()=>({})})
  }
  return { node, signal, step: now => step(now) }
}

test('an unpainted segment target adds no velocity, even across a long task', t => {
  const { node, signal, step } = rails(t)
  let now = 20, x
  t.mock.method(performance, 'now', () => now)
  const shell = node()
  const travel = selection(shell, left => { x = left })
  const segments = lens(node(shell), signal, 'segments', undefined, travel)
  segments.position(0, 50, 'direct')
  segments.position(150, 50, 'select')
  now += 128
  segments.position(100, 50, 'select')
  assert.equal(x, 0)
  step(now + 16)
  assert(x > 0 && x < 100)
  step(now + 700)
  assert.equal(x, 100)
  assert(!travel.busy())
})

test('a returning segment releases invisible optics before travel sleeps and can be grabbed again', t => {
  const { node, signal, step } = rails(t)
  let now = 20, left
  t.mock.method(performance,'now',()=>now)
  const shell = node(), thumb = node(shell), frames = []
  thumb.addEventListener('vq-lens',e=>frames.push(e.detail))
  const travel = selection(shell,x=>{ left=x })
  const drag = lens(thumb,signal,'segments',undefined,travel)
  drag.position(0,60,'direct')
  drag(true,now,0)
  step(now+=650)
  assert.equal(frames.at(-1).lift,1)
  drag(false,now,0)
  drag.position(160,60,'settle')
  step(now+=256)
  assert(travel.busy())
  assert.equal(frames.at(-1).active,false)
  const count = frames.length
  step(now+=32)
  step(now+=32)
  assert.equal(frames.length,count)
  drag(true,now,0)
  assert(frames.at(-1).active && frames.at(-1).claim)
  step(now+=700)
  assert.equal(left,160)
})

test('a held slider stays clear through the first trough and sparse settling frames', t => {
  const { node, signal, step } = rails(t)
  let now = 10
  t.mock.method(performance, 'now', () => now)
  const thumb = node(node(node())), drag = lens(thumb,signal,'slider')
  drag.bounds(100,100)
  drag(true,now,.5)
  step(now+=83)
  assert(Number(thumb.style['--vq-lens-base']) > 0)
  for (const elapsed of [165,267,325,525]) {
    step(now=10+elapsed)
    assert.equal(thumb.style['--vq-lens-base'],'0')
    assert.equal(thumb.style['--vq-lens-glow'],'1')
  }
})

test('a slider paints one area-preserving deformation per frame even on in-frame reversals', t => {
  const { node, signal, step } = rails(t)
  let now = 10
  t.mock.method(performance, 'now', () => now)
  const thumb = node(node(node())), drag = lens(thumb,signal,'slider'), samples = []
  thumb.addEventListener('vq-lens', e => samples.push(e.detail))
  drag.bounds(100,100)
  drag(true,now,.5)
  drag.sample({type:'pointerdown',clientX:100})
  step(now+=720)
  const held = samples.at(-1)
  for (let i=0;i<4;i++) {
    const count = samples.length
    drag.sample({clientX:i%2 ? 68 : 132})
    drag.sample({clientX:100})
    drag(true,now+=16,.5)
    const frame = samples.at(-1)
    assert.equal(samples.length,count+1)
    assert.equal(frame.value,.5)
    assert(frame.scaleX > 1.08*held.scaleX && frame.scaleY < held.scaleY)
    assert(Math.abs(frame.scaleX*frame.scaleY-held.scaleX*held.scaleY)<1e-6)
  }
  step(now+=740)
  assert.equal(samples.at(-1).scaleX,held.scaleX)
})

test('L2 can hand off the canvas to another thumb without losing CSS projection geometry', t => {
  const { node, signal, step } = rails(t)
  const path = node(), shell = node(path), thumb = node(shell)
  const slider = node(node(node()))
  const toggle = switchLens(path,shell,thumb,signal)
  toggle('sync',1,true,false)
  toggle('press',1,true,false)
  const drag = lens(slider,signal,'slider')
  drag.bounds(60,40)
  drag(true,performance.now(),.6)
  const now = performance.now()
  for (const ms of [120,700]) {
    step(now + ms)
    // Removing a canvas has no associated pointer event or motion tick.
    // The CSS projection must already match the current physical scale.
    const width = el => Number(el.style.transform.match(/scale\(([^,]+)/)[1])
    const projection = thumb.style['--vq-projection']
    assert.match(projection,/translateX\(-11\.5px\)/)
    assert(Math.abs(width(thumb) * Number(projection.match(/scale\(([^,]+)/)[1]) - 1) < 1e-9)
    assert(Math.abs(width(slider) * parseFloat(slider.style['--vq-ink-span']) - 54) < 1e-9)
  }
})
