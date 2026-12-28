import assert from 'node:assert/strict'
import test from 'node:test'
import { fieldMarkup } from '../dist/packages/components/fields.js'

const units = [{ label:'km', factor:1000 }, { label:'m', factor:1 }]

test('Unit limits use the initial unit and reject nonrepresentable conversions', () => {
  const unit = { kind:'unit', label:'Distance', units, amount:4, min:0, max:4 }
  const html = fieldMarkup(unit)
  assert.match(html, /min="0"/)
  assert.match(html, /max="4"/)
  for (const params of [{amount:4.01},{amount:-1},{min:5},{max:NaN},{amount:1e307,max:1e307}]) {
    assert.throws(() => fieldMarkup({...unit,...params}), RangeError)
  }
  assert.doesNotThrow(() => fieldMarkup({kind:'unit',label:'Offset',amount:-1,units}))
})

test('Editable tag names are unique after trimming and Unicode normalization', () => {
  const label = 'Labels'
  for (const tags of [['hello','hello '],['café','cafe\u0301']]) {
    assert.throws(() => fieldMarkup({kind:'tags',label,tags}), RangeError)
  }
})
