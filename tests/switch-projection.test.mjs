import { test } from 'node:test'
import assert from 'node:assert/strict'
import { switchProjection } from '../dist/packages/components/adjust/adjust-optics.js'

test('a cold switch publishes complete frames only and can redirect a pending raster', t => {
  let clock = 0, cost = 3, requested = false, projected = false
  const images = []
  const ctx = {
    createImageData: (w,h) => ({ data: new Uint8ClampedArray(w*h*4) }),
    putImageData: pixels => images.push(pixels.data.slice())
  }
  const canvas = Object.assign(new EventTarget(), {
    setAttribute() {}, getContext: () => ctx,
    remove() { this.parentNode = null },
  })
  const bend = {
    append(child) { child.parentNode = this },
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
  const paint = switchProjection(thumb,abort.signal,() => { requested = true })
  function tick(x) {
    requested = false
    paint(true,x,1.59,1.54,x,1)
    assert.equal(projected, canvas.parentNode === bend)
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
  paint(false,1,1,1,1,0)
  assert.equal(canvas.width,0)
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
  assert.equal(images.length,2)
  assert.equal(canvas.parentNode,bend)
  cost = 0
  tick(0)
  assert(projected)
  assert.equal(images.length,3)
  assert.notDeepEqual(images[1],images[2])
  abort.abort()
  assert(!projected)
  assert.equal(canvas.parentNode,null)
})
