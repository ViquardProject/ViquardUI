import assert from 'node:assert/strict'
import { test } from 'node:test'
import { observe, settleAfterScroll } from '../dist/apps/lab/setting-watch.js'

test('a slow frame retains the live pane and superseded scrolls cannot publish an old image', t => {
  const timers = new Map(), frames = new Map(), published = []
  let id = 0
  const apis = {
    window: { setTimeout(fn,ms) { assert.equal(ms,125); timers.set(++id,fn); return id } },
    clearTimeout: key => timers.delete(key),
    requestAnimationFrame(fn) { frames.set(++id,fn); return id },
    cancelAnimationFrame: key => frames.delete(key)
  }
  for (const [key,value] of Object.entries(apis)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(() => {
      if (prior) Object.defineProperty(globalThis,key,prior)
      else delete globalThis[key]
    })
    globalThis[key] = value
  }
  function advance(queue) {
    assert.equal(queue.size,1)
    const [key,fn] = queue.entries().next().value
    queue.delete(key)
    fn(300)
  }
  const cancel = settleAfterScroll(() => published.push('stale'),true)
  advance(timers)
  assert.deepEqual(published,[])
  cancel()
  assert.equal(frames.size,0)
  settleAfterScroll(() => published.push('closed'),true)()
  assert.equal(timers.size,0)
  settleAfterScroll(() => published.push('current'),true)
  advance(timers)
  assert.deepEqual(published,[])
  advance(frames)
  assert.deepEqual(published,['current'])
  settleAfterScroll(() => published.push('list'),false)
  advance(timers)
  assert.deepEqual(published,['current','list'])
  assert.equal(frames.size + timers.size,0)
})

test('opening a popover consumes its size notification without repainting unchanged pixels', t => {
  const updates = [], watched = new Map()
  const controller = new AbortController()
  const panel = { classList:{contains:() => false}, matches:() => false }
  const body = { getBoundingClientRect:() => ({width:1314,height:1682.5}) }
  const stage = { matches:() => true }
  const main = Object.assign(new EventTarget(), { querySelectorAll:() => [stage] })
  const studio = { hidden:false }
  const document = Object.assign(new EventTarget(), {
    body, documentElement:{},
    getElementById:id => ({'lab-main':main,'lab-studio':studio})[id]
  })
  class Sizes {
    constructor(deliver) { this.deliver = deliver }
    observe(target) { watched.set(target,this.deliver) }
    disconnect() {
      for (const [target,deliver] of watched) if (deliver === this.deliver) watched.delete(target)
    }
  }
  class Mutations { observe() {} disconnect() {} }
  for (const [key,value] of Object.entries({ document, window:new EventTarget(),
    ResizeObserver:Sizes, MutationObserver:Mutations })) {
    const prior = Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(() => {
      if (prior) Object.defineProperty(globalThis,key,prior)
      else delete globalThis[key]
    })
    globalThis[key] = value
  }
  const remember = observe(panel,controller.signal,stale => updates.push(stale),
    () => ({x:1030,y:536,w:180,h:84}),() => undefined)
  const resize = (target,inlineSize,blockSize) => watched.get(target)([
    {target,borderBoxSize:[{inlineSize,blockSize}]}
  ])
  remember()
  resize(panel,179.875,84.25)
  resize(body,1314,1682.5)
  resize(stage,220,72)
  assert.deepEqual(updates,[])
  resize(panel,185,84.25)
  resize(body,1314,1690)
  studio.hidden = true
  resize(stage,220,84)
  assert.deepEqual(updates,[true,true,true])
  controller.abort()
  assert.equal(watched.size,0)
})
