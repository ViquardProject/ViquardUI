import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ScrollDensity, expandSheet } from '../dist/packages/core/nav.js'
import { navIconMarkup } from '../dist/packages/components/nav.js'

test('icon controls keep native button semantics and a separate, decorative glyph', () => {
  const more = navIconMarkup({icon:'more', label:'完整路径', menu:'root-menu'})
  assert.match(more, /<button type="button" class="vq-btn vq-nav-icon"/)
  assert.match(more, /aria-haspopup="menu" aria-controls="root-menu" aria-expanded="false"/)
  assert.match(more, /<svg aria-hidden="true" focusable="false"/)
  const pressed = navIconMarkup({icon:'heart', label:'收藏', pressed:false, marker:'favorite', hidden:true, disabled:true})
  assert.match(pressed, /aria-pressed="false" data-favorite hidden disabled/)
  assert.doesNotMatch(pressed, /aria-haspopup|aria-expanded/)
})

test('icon markup escapes labels, paths and control IDs and rejects missing names', () => {
  const button = navIconMarkup({label:'A < B & "C"', icon:{path:'M0 0"/><path d="M2 2'}, controls:'id"x'})
  assert.match(button, /aria-label="A &lt; B &amp; &quot;C&quot;"/)
  assert.match(button, /aria-controls="id&quot;x"/)
  assert.equal(button.match(/<path/g).length,1)
  assert.throws(() => navIconMarkup({label:' ',icon:'plus'}), RangeError)
  assert.throws(() => navIconMarkup({label:'菜单',icon:'missing'}), RangeError)
  assert.throws(() => navIconMarkup({label:'菜单',icon:'more',marker:'a b'}), RangeError)
})

test('scroll-density thresholds ignore overscroll, drift, keyboard focus and reduced motion', () => {
  const density = new ScrollDensity()
  const read = (y, lock = false, reduce = false) => density.update(y, 100, lock, reduce)
  assert.equal(read(-3), false)
  assert.equal(read(47.8), false)
  assert.equal(read(48), true)
  assert.equal(read(150), true)
  assert.equal(read(84.1), true)
  assert.equal(read(84), false)
  assert.equal(read(100, true), false)
  assert.equal(read(0), false)
  assert.equal(read(48), true)
  assert.equal(read(50, false, true), false)
  assert.equal(read(NaN), false)
})

test('sheet release uses clamped projection in CSS pixels per millisecond', () => {
  assert.equal(expandSheet(400, 800, -10), false)
  assert.equal(expandSheet(440, 800, -10), true)
  assert.equal(expandSheet(660, 800, .5), true)
  assert.equal(expandSheet(640, 800, .5), false)
  assert.equal(expandSheet(640, 800, NaN), true)
  assert.equal(expandSheet(640, 0, 1), false)
})
