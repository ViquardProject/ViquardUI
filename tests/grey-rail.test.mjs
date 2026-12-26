import test from 'node:test'
import assert from 'node:assert/strict'
import { greyRailReady } from './timing.browser.mjs'

test('C03 keeps the original hold time, width and opacity and rejects a lost optical tier', t => {
  const dataset = { tier:'L2' }
  let width = 57.24, glow = '1', now = 419
  t.mock.method(performance, 'now', () => now)
  const node = {
    isConnected:true, ownerDocument:{documentElement:{dataset}},
    getBoundingClientRect:() => ({width}), style:{getPropertyValue:() => glow}
  }
  const sample = () => greyRailReady({node,tier:'L2',start:0})
  assert.equal(sample(),false)
  now = 420
  assert.equal(sample(),true)
  width = 57.30
  assert.equal(sample(),false)
  width = 57.24
  glow = '.999'
  assert.equal(sample(),false)
  for (const tier of ['L1','L0']) {
    dataset.tier = tier
    assert.throws(sample,/C03 grey rail lost its L2 hold/)
  }
  dataset.tier = 'L2'
  node.isConnected = false
  assert.throws(sample,/C03 grey rail/)
})
