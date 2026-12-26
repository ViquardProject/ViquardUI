import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scrollBar } from '../dist/packages/components/nav/nav-focus.js'

test('optical preference changes do not measure idle navigation scroll ports', t => {
  const controller = new AbortController()
  let notify, tick, reads = 0, compact = false
  const dataset = { tier: 'L1' }
  const replacements = {
    document: Object.assign(new EventTarget(), { documentElement: { dataset } }),
    matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
    MutationObserver: class {
      constructor(fn) { notify = fn }
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame(fn) { tick = fn; return 1 }
  }
  for (const [key, value] of Object.entries(replacements)) {
    const original = globalThis[key]
    globalThis[key] = value
    t.after(() => {
      if (original === undefined) delete globalThis[key]
      else globalThis[key] = original
    })
  }
  const scroller = new class extends EventTarget {
    scrollHeight = 300
    clientHeight = 100
    get scrollTop() { reads++; return 98 }
    hasAttribute() { return false }
  }()
  const bar = {
    matches: () => false, querySelector: () => null, closest: () => null,
    hasAttribute: key => key === 'data-compact' && compact,
    toggleAttribute(key, value) { assert.equal(key,'data-compact'); compact = value }
  }
  scrollBar(scroller,bar,controller.signal)
  scroller.dispatchEvent(new Event('scroll'))
  tick(0)
  assert(compact)
  tick = undefined
  dataset.tier = 'L2'
  notify()
  assert.equal(tick,undefined)
  assert.equal(reads,1)
  dataset.motion = 'reduce'
  notify()
  tick(17)
  assert(!compact)
  assert.equal(reads,2)
  controller.abort()
})
