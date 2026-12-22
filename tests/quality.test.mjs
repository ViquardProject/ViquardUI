import assert from 'node:assert/strict'
import test from 'node:test'
import { Pressure } from '../dist/packages/core/quality.js'
import spec from '../spec/budgets.json' with { type: 'json' }

test('a stall sheds optics immediately, separated windows do not accumulate', () => {
  const p = new Pressure(spec.controller)
  for (const [ms, period] of [[0, 1], [-2, 1], [NaN, 1], [10, 0], [Infinity, 1], [3, NaN]]) {
    assert.equal(p.sample(ms, period), 'unknown')
  }
  assert.equal(p.sample(50, 1000 / 60), 'base')
  assert.equal(p.sample(15, 10), 'keep')
  assert.equal(p.sample(20, 10), 'keep')
  assert.equal(p.sample(16, 10), 'lower')
  assert.equal(p.sample(19, 10), 'keep')
  for (let n = 0; n < 29; n++) assert.equal(p.sample(10, 10), 'keep')
  assert.equal(p.sample(19, 10), 'keep')
  p.reset()
  for (let n = 0; n < 29; n++) assert.equal(p.sample(10, 10), 'keep')
  assert.equal(p.sample(19, 10), 'keep')
  assert.equal(p.sample(19, 10), 'lower')
  assert.throws(() => new Pressure({ ...spec.controller, windowFrames: 0 }))
})
