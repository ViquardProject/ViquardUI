import assert from 'node:assert/strict'
import test from 'node:test'
import { contrastRatio, onAccent } from '../dist/packages/components/nav.js'
import { toneOf, toHex } from '../dist/packages/components/shared/color.js'

test('C41 preserves the original sRGB color through HSB, including neutrals and hue boundaries', () => {
  const circle = ['#ff0000','#ffff00','#00ff00','#00ffff','#0000ff','#ff00ff','#ff0000']
  circle.forEach((color,i) => assert.equal(toHex({h:i*60,s:100,b:100}),color))
  assert.deepEqual(toneOf('#ffffff',237),{h:237,s:0,b:100})
  assert.deepEqual(toneOf('#000000',122),{h:122,s:0,b:0})
  for (let i = 0; i <= 0xffffff; i += 811) {
    const hex = '#' + i.toString(16).padStart(6,'0')
    assert.equal(toHex(toneOf(hex)),hex)
  }
})

test('C41 evaluates opaque colors at the actual WCAG ratio, never at the rounded label', () => {
  assert.equal(contrastRatio('#000000','#FFFFFF'),21)
  assert.equal(contrastRatio('#F8A725','#f8a725'),1)
  assert.equal(contrastRatio('#126383','#e0f2f5'),contrastRatio('#e0f2f5','#126383'))
  assert(contrastRatio('#767676','#FFFFFF') > 4.5)
  assert(contrastRatio('#777777','#FFFFFF') < 4.5)
  for (let i = 0; i <= 255; i++) {
    const page = '#' + i.toString(16).padStart(2,'0').repeat(3)
    assert(contrastRatio(onAccent(page),page) >= 4.5)
  }
  for (const invalid of ['#abc','007aff','#fffff0ff','red','#ffffff;']) {
    assert.throws(() => contrastRatio('#ffffff',invalid),RangeError)
    assert.throws(() => onAccent(invalid),RangeError)
  }
})
