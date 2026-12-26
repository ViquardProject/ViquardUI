import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ScrollDensity, expandSheet } from '../dist/packages/core/nav.js'
import { navIconMarkup } from '../dist/packages/components/nav.js'
import { step, lensPose, catchPose, releaseSpeed } from '../dist/packages/core/nav-motion.js'
import { edgePull } from '../dist/packages/core/elastic.js'
import { tab, dock } from '../dist/packages/tokens/geometry.js'
import { stripInk } from '../dist/packages/components/nav/nav-rows.js'
import { localPixels } from '../dist/packages/tokens/budget.js'

test('a dock can share the falloff of matching ink only within its measured strip and budget', t => {
  const canvases = []
  const original = globalThis.document
  t.after(() => {
    if (original) globalThis.document = original
    else delete globalThis.document
  })
  globalThis.document = {
    createElement(name) {
      assert.equal(name,'canvas')
      const canvas = { getContext: () => ({
        scale() {}, setTransform() {}, fillRect() {}, fillText() {},
        createRadialGradient: () => ({ addColorStop() {} })
      }) }
      canvases.push(canvas)
      return canvas
    }
  }
  const rows = Array.from({length:32}, (_,i) => ({
    top: i * 50, bottom: (i+1) * 50, advance: 36, value: String(i),
    ink: i === 2 ? 'blue' : 'black', font: '16px sans-serif'
  }))
  const cache = stripInk(rows,true)
  assert(cache.covers([rows[1],rows[2]],true))
  assert(!cache.covers(rows,false))
  assert(!cache.covers([{ ...rows[0] }],true), 'a newly measured row must invalidate the cache')
  assert(cache.get(rows[0]).halo)
  assert.equal(cache.get(rows[0]).halo,cache.get(rows[1]).halo)
  assert.notEqual(cache.get(rows[0]).halo,cache.get(rows[2]).halo)
  assert.equal(cache.get(rows.at(-1)),rows.at(-1), 'overflow rows still use native text')
  assert(canvases.reduce((sum, canvas) => sum + canvas.width * canvas.height, 0) <= localPixels.glyph)
})

test('icon controls keep native button semantics and a separate, decorative glyph', () => {
  const more = navIconMarkup({icon:'more', label:'完整路径', menu:'root-menu'})
  assert.match(more, /<button type="button" class="vq-btn vq-nav-icon"/)
  assert.match(more, /aria-haspopup="menu" aria-controls="root-menu" aria-expanded="false"/)
  assert.match(more, /<svg aria-hidden="true" focusable="false"/)
  const pressed = navIconMarkup({icon:'heart', label:'收藏', pressed:false, marker:'favorite', hidden:true, disabled:true})
  assert.match(pressed, /aria-pressed="false" data-favorite hidden disabled/)
  assert.doesNotMatch(pressed, /aria-haspopup|aria-expanded/)
})

test('icon markup escapes labels, paths and control IDs and rejects missing names', () => {
  const button = navIconMarkup({label:'A < B & "C"', icon:{path:'M0 0"/><path d="M2 2'}, controls:'id"x'})
  assert.match(button, /aria-label="A &lt; B &amp; &quot;C&quot;"/)
  assert.match(button, /aria-controls="id&quot;x"/)
  assert.equal(button.match(/<path/g).length,1)
  assert.throws(() => navIconMarkup({label:' ',icon:'plus'}), RangeError)
  assert.throws(() => navIconMarkup({label:'菜单',icon:'missing'}), RangeError)
  assert.throws(() => navIconMarkup({label:'菜单',icon:'more',marker:'a b'}), RangeError)
})

test('scroll-density thresholds ignore overscroll, drift, keyboard focus and reduced motion', () => {
  const density = new ScrollDensity()
  const read = (y, lock = false, reduce = false) => density.update(y, 100, lock, reduce)
  assert.equal(read(-3), false)
  assert.equal(read(47.8), false)
  assert.equal(read(48), true)
  assert.equal(read(150), true)
  assert.equal(read(84.1), true)
  assert.equal(read(84), false)
  assert.equal(read(100, true), false)
  assert.equal(read(0), false)
  assert.equal(read(48), true)
  assert.equal(read(50, false, true), false)
  assert.equal(read(NaN), false)
})

test('sheet release uses clamped projection in CSS pixels per millisecond', () => {
  assert.equal(expandSheet(400, 800, -10), false)
  assert.equal(expandSheet(440, 800, -10), true)
  assert.equal(expandSheet(660, 800, .5), true)
  assert.equal(expandSheet(640, 800, .5), false)
  assert.equal(expandSheet(640, 800, NaN), true)
  assert.equal(expandSheet(640, 0, 1), false)
})

function journey(model, goal) {
  return { dock: model === dock, lastSlot: goal, x: 0, v: 0, goal, down: false,
    dragWidth: 0, lift: 0, rise: 0, stretch: 0, rate: 0 }
}

test('single and multi-slot taps lift once, stay bounded and settle at different cadences', () => {
  for (const hz of [30, 60, 90, 120, 144]) for (const model of [tab, dock]) {
    for (const goal of [1, model === tab ? 2 : 3]) {
      const state = journey(model, goal)
      let peak = 0, lowering = false, elapsed = 0
      do {
        elapsed += 1000 / hz
        const busy = step(state, 1000 / hz)
        const { lift, stretch } = state
        const w = model.width + model.growth * lift + model.stretch * stretch
        const h = 1 + model.rise * lift - model.squeeze * stretch
        assert(w * h < model.width * 1.4 && h < 1.25, JSON.stringify(state))
        if (lift < peak - .01) lowering = true
        if (lowering) assert(state.rise < .05, 'no second lift on landing')
        peak = Math.max(peak, lift)
        if (!busy) break
      } while (elapsed < 600)
      assert(peak > .6 && peak < .8)
      assert.deepEqual([state.x, state.v, state.stretch, state.lift], [goal, 0, 0, 0])
    }
  }
})

test('navigation follows a moving pointer and a missed frame preserves the lift envelope', () => {
  for (const model of [tab, dock]) {
    const small = journey(model, 2), large = journey(model, 2)
    for (let i = 0; i < 12; i++) step(small, 10)
    step(large, 120)
    for (const key of ['x', 'lift', 'stretch']) assert(Math.abs(large[key] - small[key]) < .01)
    const held = journey(model, 2)
    held.dragWidth = 100
    held.down = true
    for (let i = 1; i <= 30; i++) {
      held.goal = i / 15
      step(held, 1000 / 60)
      assert(Math.abs(held.x - held.goal) < .11)
    }
    assert.equal(step(held, 500), false)
    assert.deepEqual([held.x, held.lift, held.stretch], [2, 1, 0])
  }
})

// Native frame timestamps and the measured 258 px pitch are recorded in
// docs/research/interaction-evidence.md. Compare widths in pitches so the
// three- and four-item bars can have different insets at rest.
test('an adjacent dock tap opens sideways before it gains height, unlike a fast sweep', () => {
  const tap = journey(dock, 1), sweep = journey(dock, 3)
  let last = 0
  const width = s => dock.width + dock.growth * s.lift + dock.stretch * s.stretch
  const height = s => 1 + dock.rise * s.lift - dock.squeeze * s.stretch
  for (const [time, x, w, h] of [[83,128,356,176], [132,204,378,176], [215,252,360,188]]) {
    step(tap, time - last)
    step(sweep, time - last)
    last = time
    assert(Math.abs(tap.x - x / 258) < .04)
    assert(Math.abs(width(tap) - w / 258) < .08)
    assert(Math.abs(height(tap) - h / 162) < .055)
    assert(width(sweep) < width(tap) && height(sweep) > height(tap))
  }
})

test('retargeting several times within one frame preserves position, velocity and deformation', () => {
  for (const model of [tab, dock]) {
    const s = journey(model, 3)
    step(s, 77)
    const physical = () => [s.x, s.v, s.lift, s.rise, s.stretch, s.rate]
    const before = physical()
    const trip = [s.destination, s.sweep]
    for (const to of [1, 3, 0]) {
      s.goal = to
      step(s, 0)
      assert.deepEqual(physical(), before)
      assert.deepEqual([s.destination, s.sweep], trip, 'an unrendered stop changed the next frame')
    }
    step(s, 64)
    assert(s.x < before[0] && s.v < 0 && s.lift > .5)
    assert.equal(step(s, 680), false)
    assert.deepEqual(physical(), [0, 0, 0, 0, 0, 0])
  }
})

test('repeated dock reversals keep the incoming sweep until braking, without widening into a tap', () => {
  for (const hz of [30, 60, 90, 120, 144]) for (const dir of [-1, 1]) {
    const s = journey(dock, 3)
    const slot = i => dir === 1 ? i : 3 - i
    s.x = slot(0)
    for (const to of [3, 0, 3, 1]) {
      s.goal = slot(to)
      for (let t = 0; t < 80; t += 1000 / hz) {
        step(s, Math.min(1000 / hz, 80 - t))
        assert(s.stretch < 0, 'a retarget restarted lateral expansion')
      }
      assert(Math.sign(s.v) === dir * (to === 3 ? 1 : -1))
    }
    assert.equal(step(s, 600), false)
    assert.deepEqual([s.x, s.stretch, s.lift], [slot(1), 0, 0])
    s.goal = slot(2)
    step(s, 80)
    assert(s.stretch > .6, 'the previous sweep affected a fresh adjacent tap')
  }
})

test('catching a late frame keeps the painted height, width and strain through edge recoil', () => {
  for (const model of [tab, dock]) for (const dir of [-1, 1]) {
    for (const t of [24, 57, 67, 92, 144, 240]) for (const recoil of [0, 48, 188]) {
      const s = journey(model, model === dock ? 3 : 2), edge = edgePull()
      if (dir < 0) { s.x = s.lastSlot; s.goal = 0 }
      s.down = true
      s.dragWidth = 80
      edge.set(dir * 200, 16, 0)
      step(s, t)
      releaseSpeed(s, s.goal)
      s.down = false
      s.dragWidth = 0
      edge.set(undefined, 16, t)
      step(s, recoil)
      const now = t + recoil
      const pose = lensPose(s, edge, 80, now)
      // Pointer events may advance both motions before another paint.
      step(s, 28)
      edge.tick(now + 28)
      s.goal = Math.max(0, Math.min(s.lastSlot, pose.x))
      s.down = true
      s.dragWidth = 80
      catchPose(s, pose, edge, 80)
      const caught = lensPose(s, edge, 80, now + 28)
      for (const key of ['x', 'lift', 'stretch', 'rise', 'rate']) {
        assert(Math.abs(caught[key] - pose[key]) < 1e-9, key + ' jumped at ' + now)
      }
      assert.equal(s.v, 0)
      assert.equal(step(s, 650), false)
      assert.equal(lensPose(s, edge, 80, now + 678).x, caught.x)
    }
  }
})

test('a dock flick keeps its tall profile through reversal and release without a second inflation', () => {
  for (const samples of [4, 6, 10, 12, 24]) for (const reverse of [false, true]) {
    const s = journey(dock, 3)
    s.down = true
    s.dragWidth = 80
    s.lift = 1
    for (let i = 1; i <= samples; i++) {
      s.goal = 3 * i / samples
      step(s, 120 / samples)
    }
    assert(s.v > 14 && s.stretch < -.4)
    if (reverse) {
      for (let i = 1; i <= samples; i++) {
        s.goal = 3 - 3 * i / samples
        step(s, 120 / samples)
        assert(s.stretch < 0 && s.lift === 1)
        if (120 * i / samples >= 40) assert(s.v < 0)
      }
      assert(s.v < -14 && s.stretch < -.4)
    }
    releaseSpeed(s, s.goal)
    s.down = false
    s.dragWidth = 0
    for (let i = 0; i < 20; i++) {
      step(s, 8)
      assert(s.stretch <= 0, 'braking introduced a wide tap profile')
    }
    assert.equal(step(s, 600), false)
    assert.deepEqual([s.x, s.v, s.lift, s.stretch], [s.goal, 0, 0, 0])
  }
})
