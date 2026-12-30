import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ScrollDensity, expandSheet } from '../dist/packages/core/nav.js'
import { navIconMarkup } from '../dist/packages/components/nav.js'
import { step, presentStep, lensPose, catchPose, releaseSpeed } from '../dist/packages/core/nav-motion.js'
import { edgePull } from '../dist/packages/core/elastic.js'
import { tab, dock, compactDock } from '../dist/packages/tokens/geometry.js'
import { stripInk, observeRows } from '../dist/packages/components/nav/nav-rows.js'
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
  for (const [time, x, w, h] of [[83,128,356,176], [132,204,378,176], [215,252,360,188]]) {
    step(tap, time - last)
    step(sweep, time - last)
    last = time
    assert(Math.abs(tap.x - x / 258) < .04)
    for (const model of [dock, compactDock]) {
      const width = s => model.width + model.growth * s.lift + model.stretch * s.stretch
      const height = s => 1 + model.rise * s.lift - model.squeeze * s.stretch
      assert(Math.abs(width(tap) - w / 258) < .08)
      assert(Math.abs(height(tap) - h / 162) < .055)
      assert(width(sweep) < width(tap) && height(sweep) > height(tap))
    }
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
test('a moving dock reuses one bounded strip across panels, without stretching its row coordinates', t => {
  const canvases = [], labels = [], fills = [], cleared = []
  const original = globalThis.document
  const dpr = globalThis.devicePixelRatio
  t.after(() => {
    if (original) globalThis.document = original
    else delete globalThis.document
    if (dpr !== undefined) globalThis.devicePixelRatio = dpr
    else delete globalThis.devicePixelRatio
  })
  globalThis.devicePixelRatio = 1
  globalThis.document = {
    createElement(name) {
      assert.equal(name,'canvas')
      const canvas = { getContext: () => ({
        scale() {}, setTransform() {}, fillRect() {},
        clearRect(...rect) { cleared.push(rect) },
        fillText(...args) { labels.push(args) },
        createPattern(source,repeat) { assert.equal(repeat,'no-repeat'); return source },
        createRadialGradient: () => ({ addColorStop() {} })
      }) }
      canvases.push(canvas)
      return canvas
    }
  }
  const rows = [0,1,2].map(i => ({
    top:200+i*50, bottom:250+i*50, width:340, left:4, x:14, y:225+i*50,
    advance:40, value:String(i), ink:'navy', font:'16px sans-serif', line:-1, rule:'gray'
  }))
  const cache = stripInk(rows,false)
  const a = cache.get(rows[0]), b = cache.get(rows[2])
  assert.equal(a.sheet,b.sheet)
  assert.deepEqual(labels,[['0',10,25,40],['1',10,75,40],['2',10,125,40]])
  const target = {
    translate(...args) { fills.push(args) },
    scale(x,y) { assert.equal(x,340/canvases[0].width); assert.equal(y,150/canvases[0].height) },
    fill(rule) { assert.equal(rule,'evenodd'); assert.equal(this.fillStyle,canvases[0]) }
  }
  a.sheet(target,140,215)
  b.sheet(target,125,275)
  assert.deepEqual(fills,[[-136,-15],[-121,-75]])
  assert.equal(labels.length,3)
  assert(canvases.reduce((sum,canvas) => sum+canvas.width*canvas.height,0) <= localPixels.glyph)
  const count = canvases.length
  const changed = rows.map(row => ({...row,value:row === rows[0] ? 'new' : ''}))
  const next = stripInk(changed,false,cache.storage)
  assert.equal(canvases.length,count,'A playlist swap should reuse the strip and halo')
  assert.deepEqual(cleared,[[0,0,canvases[0].width,canvases[0].height]])
  assert.deepEqual(labels.slice(3),[['new',10,25,40]])
  assert(!next.covers(rows,false),'Old row metrics may not survive a swap')
  assert(next.covers(changed,false))
  const heading = { ...rows[0], heading:{} }
  assert.equal(stripInk([heading],false).get(heading).sheet,undefined)
})

test('retaining only visible row reflections follows both the list and its moving dock', t => {
  const list = {}, bar = {matches:() => true}, changes = []
  const controller = new AbortController()
  let following = false
  let notify, mutation
  class View {
    constructor(callback) { notify = callback }
    observe() {}
    disconnect() {}
  }
  class Changes { constructor(callback) { mutation = callback } observe() {} disconnect() {} }
  for (const [key,value] of Object.entries({ window:new EventTarget(), document:{},
    MutationObserver:Changes, IntersectionObserver:View })) {
    const before = Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(() => {
      if (before) Object.defineProperty(globalThis,key,before)
      else delete globalThis[key]
    })
    globalThis[key] = value
  }
  const visible = observeRows(list,bar,controller.signal,() => changes.push('measure'),() => changes.push('move'),
    { release:() => changes.push('release'), aboveRows:() => false, following:() => following })
  const enter = target => ({target,isIntersecting:true})
  const leave = target => ({target,isIntersecting:false})
  notify([leave(bar),enter(list)])
  assert.equal(visible(),false)
  assert.deepEqual(changes,[])
  notify([enter(bar)])
  assert.equal(visible(),true)
  mutation([{target:bar,attributeName:'data-seeking'}])
  mutation([{target:list,attributeName:'aria-current'}])
  notify([leave(bar)])
  notify([leave(list)])
  assert.equal(visible(),false)
  assert.deepEqual(changes,['measure','move','measure','release'])
  changes.length = 0
  following = true
  notify([enter(list),enter(bar)])
  assert.equal(visible(),true)
  assert.deepEqual(changes,['move'], 'A late visibility event discarded an active expansion')
  mutation([{target:list,attributeName:'aria-current'}])
  notify([leave(list)])
  assert.deepEqual(changes,['move','measure','release'], 'Changes to the rows must still invalidate an expansion')
  controller.abort()
})


test('sparse tab presentation retains expansion, turning point and final alignment', () => {
  for(const first of [8,36,65,103,170,250]) {
    const state={...journey(tab,1),lastSlot:2}
    let width=0, peak=0
    for(const dt of [first,126,98,72,100,120,140,112,102,102,114]) {
      if(!presentStep(state,dt)) break
      peak=Math.max(peak,state.x)
      width=Math.max(width,(tab.width+tab.growth*state.lift+tab.stretch*state.stretch)/tab.width)
    }
    assert(width>1.1 && peak>1.01 && peak<1.04)
    assert.deepEqual([state.x,state.lift,state.stretch],[1,0,0])
  }
  assert.equal(presentStep(journey(tab,1),1000),false)
})

test('a gap just beyond the target still shows the first tab crest in both directions', () => {
  // WebKit presented the last approach frame at 201 ms, then missed 90 ms.
  for (const direction of [-1, 1]) for (const gap of [90, 180, 480, 999]) {
    const state = { ...journey(tab, 1), x: 1 - direction, lastSlot: 2 }
    for (const dt of [13, 58, 36, 12, 15, 17, 16, 16, 18]) assert(presentStep(state, dt))
    const past = () => direction * (state.x - state.goal)
    assert(past() > 0 && past() < .01)
    assert(presentStep(state, gap))
    assert(past() > .01 && past() < .04)
    for (let i = 0; i < 65 && presentStep(state, 16); i++) {}
    assert.deepEqual([state.x, state.lift, state.stretch], [1, 0, 0])
  }
})

test('a late second foreground frame cannot skip the tab crest or slow a grip', () => {
  for (const gap of [480,720,920,999]) {
    const state = {...journey(tab,1),lastSlot:2}
    assert(presentStep(state,14))
    assert(presentStep(state,gap))
    assert(state.x > 0 && state.x < 1)
    let peak = state.x
    for (let frame=0; frame<65 && presentStep(state,16); frame++) peak = Math.max(peak,state.x)
    assert(peak>1.01 && peak<1.04)
    assert.deepEqual([state.x,state.lift,state.stretch],[1,0,0])
    const held = {...journey(tab,1),down:true,dragWidth:90}
    const expected = {...held}
    step(expected,gap)
    presentStep(held,gap)
    assert.deepEqual(held,expected)
  }
})
