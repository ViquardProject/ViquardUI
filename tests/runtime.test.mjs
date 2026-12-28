import test from 'node:test'
import assert from 'node:assert/strict'
import { requestFrame, cancelFrame, observeFrames, commitFrame } from '../dist/packages/dom/scheduler.js'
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
  let next = -1 // Native callback handles may wrap to zero.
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
  assert.equal(framePeriod([16,16,16,16,17,17,17]),1000/60)
  assert.equal(framePeriod(Array(10).fill(16.3)),1000/60)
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

import { monitor, monitorOptics, limitDetail } from '../dist/packages/dom/pressure.js'
function pressureClock(t, onDetail, hold) {
  const events = [], reports = [], tasks = new Map()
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
  const drop = (base, report) => { events.push(base); reports.push(report) }
  if (hold) monitorOptics(ctl.signal,hold,drop)
  else monitor(ctl.signal,drop,onDetail)
  function tick(time, scroll = false) {
    if (scroll) document.dispatchEvent(new Event('scroll'))
    assert.equal(tasks.size,1)
    const cb = [...tasks.values()][0]
    tasks.clear()
    cb(time)
  }
  return {events,reports,tick,ctl,tasks,work: ms => { clock += ms }}
}

test('independent springs submit one measured optical pose without a trailing frame', t => {
  const {events,reports,tick,tasks,work} = pressureClock(t)
  let lift = 0, travel = 0
  const poses = []
  const draw = () => { poses.push([lift,travel]); work(10) }
  commitFrame(draw)
  assert.deepEqual(poses,[[0,0]],'out-of-frame changes stay synchronous')
  requestFrame(() => { lift = 1; commitFrame(draw); requestFrame(() => {}) })
  requestFrame(() => { travel = 22; commitFrame(draw) })
  tick(100)
  assert.deepEqual(poses,[[0,0],[1,22]])
  tick(160)
  assert.equal(reports[0].work,10,'the pressure monitor must include the shared draw once')
  requestFrame(() => { travel = 50; commitFrame(draw) })
  requestFrame(() => requestFrame(() => {}))
  tick(200)
  tick(260)
  assert.deepEqual(events,[true],'a one-shot commit cannot be charged to a different spring')
  assert.deepEqual(poses.at(-1),[1,50])
  assert.equal(tasks.size,0)
})

test('locked optics preserves detail and schedules no pressure tails on either glass tier', t => {
  const {events,tick,tasks}=pressureClock(t,undefined,()=>true)
  for (const [index,tier] of ['L2','L1'].entries()) {
    document.documentElement.dataset.tier=tier
    for (const time of [1,30,60,120,245]) {
      document.dispatchEvent(new Event('scroll'))
      assert.equal(tasks.size,0)
      requestFrame(()=>{})
      tick(index*300+time)
      assert.equal(limitDetail(),false)
    }
  }
  assert.deepEqual(events,[])
})

test('opting out restores detail and emergency warnings, re-locking clears pending pressure', t => {
  let locked=false
  const {events,tick,tasks}=pressureClock(t,undefined,()=>locked)
  for (const time of [1,30,60]) tick(time,true)
  assert.equal(limitDetail(),true)
  locked=true
  tick(200)
  assert.equal(limitDetail(),false)
  assert.equal(tasks.size,0)
  assert.deepEqual(events,[])
  locked=false
  for (const time of [400,525]) tick(time,true)
  assert.deepEqual(events,[true])
})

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

test('scrolling the gallery to the player and scrolling tracks are separate gestures', t => {
  const {events,tick} = pressureClock(t)
  const list = new EventTarget()
  const scrollList = () => document.dispatchEvent(Object.defineProperty(new Event('scroll'),'target',{value:list}))
  tick(100,true)
  scrollList()
  tick(192)
  assert.deepEqual(events,[])
  scrollList()
  tick(250)
  assert.deepEqual(events,[true], 'a second slow scroll on the same list must still count')
})

test('a route click separates the press preview from the newly mounted view', t => {
  const {events,tick,work} = pressureClock(t)
  const pair = () => requestFrame(() => { work(11); requestFrame(() => {}) })
  pair()
  tick(10)
  document.dispatchEvent(new CustomEvent('click',{detail:1}))
  tick(88)
  assert.deepEqual(events,[])
  pair()
  tick(100)
  tick(178)
  assert.deepEqual(events,[true])
})

test('an unrelated one-shot measurement cannot be billed to a continuing spring', t => {
  const {events,tick,work} = pressureClock(t)
  function draw(cost, start) {
    requestFrame(() => work(15))
    requestFrame(() => { work(cost); requestFrame(() => {}) })
    tick(start)
    tick(start+60)
  }
  draw(.5,100)
  assert.deepEqual(events,[])
  draw(10,200)
  assert.deepEqual(events,[true])
  requestFrame(() => work(15))
  tick(300,true)
  tick(360,true)
  assert.deepEqual(events,[true,true])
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

test('delayed callbacks count their overlap with the display clock and their own work', t => {
  const {events,reports,tick,work}=pressureClock(t)
  function run(base, cost, scrolling) {
    requestFrame(() => requestFrame(() => { work(cost); requestFrame(() => {}) }))
    work(20)
    tick(base + 16,scrolling)
    work(69)
    tick(base + 32,scrolling)
    work(56 - cost)
    tick(base + 88,scrolling)
  }
  // rAF [32,88] had elapsed before the previous job even started at 89.
  run(0,9,false)
  assert.deepEqual(events,[])
  run(145,55,false)
  assert.deepEqual(events,[true], 'the draw alone exhausted three periods')
  run(290,9,true)
  assert.deepEqual(events,[true,true], 'consecutive input keeps the full interval')
  assert.deepEqual(reports, [
    { input:false, interval:56, attributed:55, work:55, period:1000/60 },
    { input:true, interval:56, attributed:56, work:9, period:1000/60 }
  ])
})

test('a long dispatch gap cannot amplify the measured script fraction', t => {
  const {events,tick,work}=pressureClock(t)
  const draw = ms => requestFrame(() => { work(ms); requestFrame(() => {}) })
  draw(6.1)
  tick(100)
  tick(153)
  assert.deepEqual(events,[], '6.1 ms of 53 ms stays below the script share')
  draw(6.5)
  tick(200)
  tick(253)
  assert.deepEqual(events,[true])
  draw(18)
  tick(300)
  tick(600)
  assert.deepEqual(events,[true,true], 'a full period spent drawing always counts')
})

test('trim detail at the first late window, lower on persistent load and release on teardown', t => {
  const details = []
  const {events,tick,ctl}=pressureClock(t,limited => details.push(limited))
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
  assert.deepEqual(details,[true,false,true,false])
})

test('query reads cannot consume the change event needed by other components', async t => {
  // Keep the cached mock MediaQueryLists local to this test even in a shared process.
  const { preferences, watchSystem } = await import('../dist/packages/dom/preferences.js?media-event-test')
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
