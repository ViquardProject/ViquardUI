import test from 'node:test'
import assert from 'node:assert/strict'
import { dragPercent, dropIndex, orderedLocalTimes } from '../dist/packages/core/data.js'
import { intent } from '../dist/packages/core/adjust.js'
import { bindLocalEditor, localValue, orderedValues, withinBounds } from '../dist/packages/components/data/data-local.js'

function localField(local, value, bounds = {}) {
  return Object.assign(new EventTarget(), {
    dataset: { local, ...bounds }, hasAttribute: name => name === 'data-local',
    defaultValue: value, value, type: 'text', step: '', selectionStart: null, selectionEnd: null,
  })
}

test('C26 date and time fields preserve only the requested parts and enforce their own bounds', () => {
  const date = localField('date', '2028/2/29', { min: '2024-01-01', max: '2030-12-31' })
  assert.equal(localValue(date), '2028-02-29')
  assert.equal(localValue(date, '2027-02-29'), '')
  assert.equal(localValue(date, '2028-02-29T00:00'), '')
  assert(withinBounds(date, '2024-01-01'))
  assert(!withinBounds(date, '2031-01-01'))
  assert(orderedValues(date, '2028-02-29', '2028-03-01'))
  const time = localField('time', '9：05', { min: '09:00', max: '17:30' })
  assert.equal(localValue(time), '09:05')
  for (const value of ['24:00', '23:60', '09:05:00', '2028-02-29 09:05', '09:05Z']) {
    assert.equal(localValue(time, value), '')
  }
  assert(withinBounds(time, '17:30'))
  assert(!withinBounds(time, '17:31'))
  assert(!orderedValues(time, '23:59', '00:00'))
  assert(orderedValues(time, '00:00', '00:00'))
})

test('C26 keeps the ISO separator out of the visible input and preserves pasted precision', () => {
  for (const kind of ['', 'datetime']) {
    const controller = new AbortController()
    const field = localField(kind, '2028-02-29T09:00')
    bindLocalEditor(field, controller.signal)
    assert.equal(field.value, '2028-02-29 09:00')
    assert.equal(field.defaultValue, field.value)
    assert.equal(localValue(field), '2028-02-29T09:00')
    field.value = '2027-02-29T11:00'
    field.dispatchEvent(new Event('input'))
    assert.equal(field.value, '2027-02-29 11:00')
    assert.equal(localValue(field), '')
    field.step = 'any'
    field.value = '2028/2/29t7：05:03.125'
    field.dispatchEvent(new Event('blur'))
    assert.equal(field.value, '2028-02-29 07:05:03.125')
    assert.equal(localValue(field), '2028-02-29T07:05:03.125')
    controller.abort()
  }
})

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
