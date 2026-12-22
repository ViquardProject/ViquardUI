import test from 'node:test'
import assert from 'node:assert/strict'
import { requestFrame, cancelFrame, observeFrames } from '../dist/packages/dom/scheduler.js'
import { strainFor } from '../dist/packages/core/geometry.js'
import { framePeriod } from '../dist/packages/core/quality.js'
import { position, step } from '../dist/packages/core/nav-motion.js'
import { surface } from '../dist/packages/dom/surface.js'
import { checkEdge, inspectSource } from '../tools/boundaries.mjs'

test('component families share infrastructure through explicit boundaries', () => {
  assert.throws(() => checkEdge('components/data/data-picker.ts','../nav/nav-popup.js'))
  assert.throws(() => checkEdge('components/shared/value.ts','../data/data-picker.js'))
  checkEdge('components/data/data-picker.ts','../../dom/anchor.js')
  assert.throws(() => inspectSource('components/basic.ts', 'window.requestAnimationFrame(draw)'))
})

test('one native callback per tick, including cancellation, reentry and idle', t => {
  const callbacks = new Map(), times = [], events = []
  let next = 0
  globalThis.requestAnimationFrame = cb => { callbacks.set(++next,cb); return next }
  globalThis.cancelAnimationFrame = id => callbacks.delete(id)
  const ctl = new AbortController()
  t.after(() => { ctl.abort(); delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame })
  observeFrames((ms,continuous) => times.push([ms,continuous]),ctl.signal)
  function tick(now) {
    assert.equal(callbacks.size,1)
    const [id, cb] = callbacks.entries().next().value
    callbacks.delete(id)
    cb(now)
  }
  requestFrame(() => {
    events.push(1)
    cancelFrame(second)
    requestFrame(() => events.push(3))
  })
  const second = requestFrame(() => events.push(2))
  requestFrame(() => events.push(4))
  tick(10)
  assert.deepEqual(events,[1,4])
  tick(20)
  assert.deepEqual(events,[1,4,3])
  cancelFrame(requestFrame(() => assert.fail()))
  assert.equal(callbacks.size,0)
  requestFrame(() => events.push(5))
  tick(500)
  assert.deepEqual(times,[[10,false],[20,true],[500,false]])
  assert.equal(callbacks.size,0)
})

test('frame period follows active cadence and ignores pauses', () => {
  for (const hz of [60,90,120,144]) {
    const period = 1000 / hz
    assert.equal(framePeriod([0,1,5,...Array(8).fill(period),50,120,15]),period)
  }
  assert.equal(framePeriod([8,8,8,16,16,16,16]),1000/60)
  assert.equal(framePeriod([]),1000/60)
})

test('saturated strain and interrupted navigation settle for different refresh rates', () => {
  assert.equal(strainFor(720,false),strainFor(-900,false))
  assert(strainFor(240,false) > 0 && strainFor(720,false) < 0)
  assert.equal(strainFor(720,true),.035)
  for (const hz of [60,90,120,144]) for (const dock of [false,true]) {
    const state = {x:0,v:0,goal:3,lift:0,rise:0,down:false,dragWidth:0,stretch:0,rate:0,lastSlot:3,dock}
    for (let i=0;i<Math.ceil(.12*hz);i++) step(state,1000/hz)
    const before = position(state)
    state.goal = 0
    assert.equal(position(state),before)
    assert(state.v > 0)
    for (let i=0;i<2*hz;i++) {
      assert(position(state) >= -.04 && position(state) <= 3.04)
      if (!step(state,1000/hz)) break
    }
    assert.deepEqual([state.x,state.v,state.lift,state.stretch],[0,0,0,0])
  }
})

test('multiple blur surfaces share a tier budget and release hidden reservations', t => {
  globalThis.devicePixelRatio = 1
  t.after(() => { delete globalThis.devicePixelRatio })
  const nodes = []
  function pane() {
    const attrs = new Set()
    const node = {dataset:{},attrs, ownerDocument:{querySelectorAll:()=>nodes},
      toggleAttribute:(name,on)=>on ? attrs.add(name) : attrs.delete(name),
      removeAttribute:name=>attrs.delete(name), setAttribute:name=>attrs.add(name),
      getClientRects:()=>[1], matches:()=>false, closest:()=>node.hidden}
    nodes.push(node)
    return node
  }
  const first = pane(), next = pane()
  surface(first,250,260)
  surface(next,250,260)
  assert(first.attrs.has('data-small'))
  assert(!next.attrs.has('data-small') && !next.attrs.has('data-frost'))
  first.hidden = true
  surface(next,250,260)
  assert(next.attrs.has('data-small') && next.attrs.has('data-clear'))
})

import { monitor, limitDetail } from '../dist/packages/dom/pressure.js'
function pressureClock(t) {
  const events = [], tasks = new Map()
  let id = 0, clock = 0
  const ctl = new AbortController()
  globalThis.document = Object.assign(new EventTarget(), {hidden:false,documentElement:{dataset:{tier:'L2'}}})
  globalThis.window = new EventTarget()
  globalThis.requestAnimationFrame = draw => { tasks.set(++id, draw); return id }
  globalThis.cancelAnimationFrame = id => tasks.delete(id)
  t.mock.method(performance, 'now', () => clock)
  t.after(() => {
    ctl.abort()
    delete globalThis.document
    delete globalThis.window
    delete globalThis.requestAnimationFrame
    delete globalThis.cancelAnimationFrame
  })
  monitor(ctl.signal,base => events.push(base))
  function tick(time, scroll = false) {
    if (scroll) document.dispatchEvent(new Event('scroll'))
    assert.equal(tasks.size,1)
    const cb = [...tasks.values()][0]
    tasks.clear()
    cb(time)
  }
  return {events,tick,ctl,tasks,work: ms => { clock += ms }}
}

test('pressure ignores idle gaps, sheds on active stalls and cancels trailing work', t => {
  const {events,tick,ctl,tasks,work}=pressureClock(t)
  tick(1,true)
  tick(20)
  tick(500,true)
  assert.deepEqual(events,[])
  tick(556,true)
  assert.deepEqual(events,[true])
  tick(572)
  requestFrame(() => requestFrame(() => {}))
  tick(700)
  tick(800)
  assert.deepEqual(events,[true])
  requestFrame(() => { work(10); requestFrame(() => {}) })
  tick(1000)
  tick(1060)
  assert.deepEqual(events,[true,true])
  document.documentElement.dataset.tier = 'L1'
  tick(1200,true)
  tick(1280,true)
  assert.deepEqual(events,[true,true], 'Cold tier initialization is a separate measurement')
  tick(1360,true)
  assert.deepEqual(events,[true,true,true], 'Active input stalls still shed work')
  ctl.abort()
  assert.equal(tasks.size,0)
  assert.equal(limitDetail(),false)
})

test('a 53ms tail after a single 4ms scroll frame does not downgrade an open panel', t => {
  const {events,tick,work}=pressureClock(t)
  requestFrame(() => work(4))
  tick(205,true)
  tick(258)
  assert.deepEqual(events,[])
  requestFrame(() => work(4))
  tick(500,true)
  document.dispatchEvent(new Event('pointerdown'))
  tick(553,true)
  assert.deepEqual(events,[])
  tick(606,true)
  assert.deepEqual(events,[true])
})

test('a pointerless activation separates anchor and command scrolling, even within one tier', t => {
  const {events,tick,work}=pressureClock(t)
  requestFrame(() => work(7))
  tick(128,true)
  document.dispatchEvent(new CustomEvent('click',{detail:0}))
  tick(204,true)
  assert.deepEqual(events,[])
  tick(255,true)
  assert.deepEqual(events,[true], 'a stall in the new scroll still triggers the emergency limit')
})

test('a stale first timestamp excludes pre-gesture delay while preserving drawing time', t => {
  const {events,tick,work}=pressureClock(t)
  work(59)
  requestFrame(() => work(3))
  tick(8,true)
  tick(74,true)
  assert.deepEqual(events,[])
  tick(124,true)
  assert.deepEqual(events,[true])
})

test('the resize marker remains active until the scheduler reports that frame', t => {
  const {events,tick,work}=pressureClock(t)
  window.dispatchEvent(new Event('resize'))
  requestFrame(() => { work(9); requestFrame(() => {}) })
  tick(3767)
  tick(3829)
  assert.deepEqual(events,[])
  requestFrame(() => { work(9); requestFrame(() => {}) })
  tick(4000)
  tick(4062)
  assert.deepEqual(events,[true])
})

test('a small autonomous draw cannot account for three periods of dispatch delay', t => {
  const {events,tick,work}=pressureClock(t)
  for (let n=0;n<=30;n++) tick(100+n*8.3,true)
  const draw = ms => requestFrame(() => { work(ms); requestFrame(() => {}) })
  draw(2)
  tick(510)
  tick(535)
  assert.deepEqual(events,[])
  draw(4)
  tick(610)
  tick(635)
  assert.deepEqual(events,[true])
})

test('a single coarse timer tick cannot attribute a missed 120Hz refresh to a spring', t => {
  const {events,tick,work}=pressureClock(t)
  for (let n=0;n<=30;n++) tick(100+n*8.3,true)
  const spring = ms => requestFrame(() => { work(ms); requestFrame(() => {}) })
  spring(1)
  tick(4875.36)
  tick(4900.46)
  assert.deepEqual(events,[])
  spring(4)
  tick(5100)
  tick(5125.1)
  assert.deepEqual(events,[true])
  tick(5200,true)
  tick(5225.1,true)
  assert.deepEqual(events,[true,true])
})

test('a late dispatch followed by a prompt spring tick cannot trigger a second stall', t => {
  const {events,tick,work}=pressureClock(t)
  requestFrame(() => requestFrame(() => { work(9); requestFrame(() => {}) }))
  tick(16)
  work(79)
  tick(32)
  tick(91)
  assert.deepEqual(events,[])
})

test('trim detail at the first late window, lower on persistent load and release on teardown', t => {
  const {events,tick,ctl}=pressureClock(t)
  for (const ms of [1,30,60]) tick(ms,true)
  assert.equal(limitDetail(),true)
  assert.deepEqual(events,[])
  for (const ms of [90,120]) tick(ms,true)
  assert.deepEqual(events,[false])
  assert.equal(limitDetail(),false)
  for (const ms of [150,180]) tick(ms,true)
  assert.equal(limitDetail(),true)
  ctl.abort()
  assert.equal(limitDetail(),false)
})

test('query reads cannot consume the change event needed by other components', async t => {
  const { preferences, watchSystem } = await import('../dist/packages/dom/preferences.js')
  const listeners = []
  let reduced = false
  globalThis.matchMedia = media => {
    const target = new EventTarget()
    let seen = reduced
    Object.defineProperty(target,'matches',{get() { return seen = reduced }})
    if (media.includes('reduced-motion')) listeners.push(() => {
      if (seen === reduced) return
      seen = reduced
      target.dispatchEvent(new Event('change'))
    })
    return target
  }
  t.after(() => { delete globalThis.matchMedia })
  const current = preferences()
  const signal = new AbortController()
  const received = []
  watchSystem(() => received.push(current.reduce.matches),signal.signal)
  for (const value of [true,false,true]) {
    reduced = value
    assert.equal(current.reduce.matches,value)
    listeners.forEach(notify=>notify())
    if (!value) signal.abort()
  }
  assert.deepEqual(received,[true,false])
})
