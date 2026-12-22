import test from 'node:test'
import assert from 'node:assert/strict'
import { dragPercent, dropIndex, orderedLocalTimes } from '../dist/packages/core/data.js'
import { intent } from '../dist/packages/core/adjust.js'

test('C26 compares validated local minute inputs without converting time zones', () => {
  assert.equal(orderedLocalTimes('2028-02-29T09:01', '2028-02-29T09:00'), false)
  assert.equal(orderedLocalTimes('2028-02-29T09:00', '2028-02-29T09:00'), true)
  assert.equal(orderedLocalTimes('2028-02-29T23:59', '2028-03-01T00:00'), true)
  assert.equal(orderedLocalTimes('', '2028-02-29T09:00'), false)
})

test('C26 preserves optional local seconds and fractions and rejects invalid dates and times', () => {
  const minute = '2028-02-29T09:00'
  assert(orderedLocalTimes(minute, minute + ':00.001'))
  assert(orderedLocalTimes(minute + ':00', minute))
  assert(!orderedLocalTimes(minute + ':01', minute))
  assert(orderedLocalTimes(minute + ':02.1', minute + ':02.100'))
  assert(!orderedLocalTimes(minute + ':02.101', minute + ':02.1'))
  assert(orderedLocalTimes('2000-02-29T23:59:59.999', '2000-03-01T00:00'))
  for (const value of ['0000-01-01T00:00', '1900-02-29T09:00', '2028-04-31T09:00', '2028-02-29T24:00',
    '2028-03-01T00:60', minute + ':60', minute + ':00.1234', minute + ':1', minute + 'Z']) {
    assert(!orderedLocalTimes(value, minute), value)
    assert(!orderedLocalTimes(minute, value), value)
  }
})

test('C32 C34 divider keeps grab offset, respects sign, bounds and zero-sized layouts', () => {
  assert.equal(dragPercent(50, 70, 100, 300, 25, 75), 60)
  assert.equal(dragPercent(50, 70, 100, -300, 25, 75), 40)
  assert.equal(dragPercent(50, 70, 300, 300, 25, 75), 75)
  assert.equal(dragPercent(50, 200, 0, 300, 25, 75), 25)
  assert.equal(dragPercent(50, 70, 300, 0, 25, 75), 50)
  assert.equal(dragPercent(50, 70, NaN, 300, 25, 75), 50)
})

test('C34 C35 axis lock rejects cross-axis travel and ambiguous or invalid samples', () => {
  assert.equal(intent(-5, 0, true), 'wait')
  assert.equal(intent(-5, 0, false), 'drag')
  assert.equal(intent(0, 7, true), 'cancel')
  assert.equal(intent(10, 10, true), 'cancel')
  assert.equal(intent(NaN, 0, true), 'cancel')
})

test('C35 reorders only after the pointer passes a neighboring center', () => {
  const rows = [24.25, 72.75, 121.25]
  assert.equal(dropIndex(rows, 120, 0), 1)
  assert.equal(dropIndex(rows, 122, 0), 2)
  assert.equal(dropIndex(rows, 73, 2), 2)
  assert.equal(dropIndex(rows, 72, 2), 1)
  assert.equal(dropIndex(rows, -10, 2), 0)
  assert.equal(dropIndex(rows, Infinity, 1), 1)
})
