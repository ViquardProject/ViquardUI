import assert from 'node:assert/strict'
import { dockIcons, facePixels, landingInk, paintedFrame } from './nav-optics.mjs'

// Use the unsprung track to see which slot the gesture requested before a
// focus transfer can flush styles. The spring has its own frame-level checks.
export async function tabGestures(page) {
  const rail = page.locator('#C09 [role=tablist]')
  const tabs = rail.locator('[role=tab]')
  const first = tabs.first(), next = tabs.nth(1)
  await page.locator('[data-grade=L0]').evaluate(el => el.click())
  await rail.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  for (const dir of ['ltr', 'rtl']) {
    await rail.evaluate((el, dir) => { el.dir = dir }, dir)
    await first.evaluate(el => el.click())
    const a = await first.boundingBox(), b = await next.boundingBox()
    const x = a.x + a.width / 2, y = a.y + a.height / 2, pitch = b.x - a.x
    const events = await rail.evaluateHandle(el => {
      const clicks = []
      const record = e => clicks.push({ id: e.target.id, before: Number(el.style.getPropertyValue('--vq-index')) })
      el.addEventListener('click', record, true)
      return () => { el.removeEventListener('click', record, true); return clicks }
    })
    await page.mouse.move(x + .43 * pitch, y)
    await page.mouse.down()
    // Safari can move focus to the surrounding stage before pointermove.
    await rail.evaluate(el => el.closest('.lab-stage').focus({ preventScroll: true }))
    assert(await rail.evaluate(el => el.hasAttribute('data-vq-touch')))
    await page.mouse.move(x + .53 * pitch, y)
    const drag = await rail.evaluate(el => Number(el.style.getPropertyValue('--vq-index')))
    assert(drag > .04 && drag < .22, dir + ' off-center grab jumped to ' + drag)
    await page.mouse.move(x + .72 * pitch, y)
    await page.mouse.up()
    const clicks = await events.evaluate(done => done())
    await events.dispose()
    assert.deepEqual(clicks.map(e => e.id), [await next.getAttribute('id')])
    assert(clicks[0].before > drag, 'release rewound the lens before committing the new slot')
    assert.equal(await next.getAttribute('aria-selected'), 'true')
    assert(await next.evaluate(el => el === document.activeElement))
    await page.waitForFunction(expected => {
      const el = document.querySelector('#C09 [role=tablist]')
      return Math.abs(new DOMMatrix(getComputedStyle(el, '::before').transform).e - expected) < 1
    }, pitch)
  }
  await rail.evaluate(el => el.removeAttribute('dir'))
  await first.evaluate(el => el.click())
  const { x, y, width, height } = await first.boundingBox()
  const dragToNext = async () => {
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.down()
    await page.mouse.move(x + width * 1.5, y + height / 2, { steps: 3 })
    assert(await rail.evaluate(el => el.hasAttribute('data-vq-track')))
    assert.equal(await first.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)',
      'the pointer owner must not paint a second selection while dragging')
  }
  const cancelled = async () => {
    await page.mouse.up()
    assert(await rail.evaluate(el => !el.hasAttribute('data-vq-touch') && !el.hasAttribute('data-vq-track') &&
      el.style.getPropertyValue('--vq-index') === '0'))
    assert.equal(await first.getAttribute('aria-selected'), 'true')
  }
  await dragToNext()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await cancelled()
  await dragToNext()
  const panel = page.locator('#C09 [role=tabpanel]:visible')
  await panel.focus()
  await cancelled()
  assert(await panel.evaluate(el => el === document.activeElement))
  await dragToNext()
  await next.evaluate(el => el.setAttribute('aria-disabled', 'true'))
  await cancelled()
  await next.focus()
  await page.keyboard.press('Enter')
  assert.equal(await first.getAttribute('aria-selected'), 'true')
  await first.press('ArrowRight')
  assert(await tabs.last().evaluate(el => el === document.activeElement))
  await next.evaluate(el => el.removeAttribute('aria-disabled'))
  await dragToNext()
  await first.evaluate(el => el.setAttribute('aria-disabled', 'true'))
  await cancelled()
  await first.evaluate(el => el.removeAttribute('aria-disabled'))
  await page.locator('[data-grade=L1]').evaluate(el => el.click())
}

export async function atOrigin(page, card, lift = '0') {
  await page.waitForFunction(({ id, lift }) => {
    // Lift is clamped at one during overshoot. Wait for the physical
    // spring and its edge pull to finish before comparing two stills.
    const rail = document.querySelector(id + ' .vq-nav-rail')
    if (rail.hasAttribute('data-vq-moving')) return false
    const style = rail.style
    return style.getPropertyValue('--vq-position') === '0' && style.getPropertyValue('--vq-stretch') === '0' &&
      style.getPropertyValue('--vq-lifted') === lift
  }, { id: card, lift })
}

async function pullEndpoint(page, card, x, y, pitch) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - .8 * pitch, y)
  await page.waitForFunction(id => {
    const style = document.querySelector(id + ' .vq-nav-rail').style
    const pos = +style.getPropertyValue('--vq-position')
    return pos < -.05 && pos >= -.201 && +style.getPropertyValue('--vq-stretch') > .14
  }, card)
  const rail = page.locator(card + ' .vq-nav-rail')
  assert.equal(await rail.evaluate(el => +el.style.getPropertyValue('--vq-index')), 0)
  if (card === '#C10') await page.keyboard.press('Escape')
  await page.mouse.up()
  await atOrigin(page, card)
  assert.equal(await rail.evaluate(el => +el.style.getPropertyValue('--vq-index')), 0)
}

export async function liftedInk(page, card, original, glass, clip) {
  await atOrigin(page, card, '1')
  // A lifted lens must fully replace the underlying ink, even at low tint.
  // Change only the original ink. Removing a masked layer with
  // visibility:hidden can change the compositing of the lens above it.
  const ink = () => original.evaluate(el => {
    const path = el.querySelector('svg path:not([data-vq-filled])')
    return [getComputedStyle(el).color, ...(path ? [getComputedStyle(path).stroke] : [])]
  })
  const clear = Array(card === '#C10' ? 2 : 1).fill('rgba(0, 0, 0, 0)')
  const reference = await ink()
  assert(reference.every(color => color !== clear[0]))
  if (card === '#C10') assert.equal(await original.evaluate(el => getComputedStyle(el).opacity), '0')
  let inkClip = clip, bounds
  if (card === '#C10') {
    // WebKit paints the requested snapshot rectangle. Capture the entire
    // filtered face on pixel boundaries, including the requested icon and label area.
    bounds = await glass.locator('.vq-nav-face').boundingBox()
    assert(bounds)
    const left = Math.floor(Math.min(bounds.x, clip.x))
    const top = Math.floor(Math.min(bounds.y, clip.y))
    const right = Math.ceil(Math.max(bounds.x + bounds.width, clip.x + clip.width))
    const bottom = Math.ceil(Math.max(bounds.y + bounds.height, clip.y + clip.height))
    const viewport = await page.evaluate(() => ({width:innerWidth, height:innerHeight}))
    assert(left >= 0 && top >= 0 && right <= viewport.width && bottom <= viewport.height,
      'Held dock face must fit inside the screenshot')
    inkClip = { x: left, y: top, width: right - left, height: bottom - top }
  }
  let held, masked
  try {
    // Make both captures change only the source color on the same layer.
    await original.evaluate((el,color) => { el.style.color = color }, reference[0])
    held = await paintedFrame(page, { clip: inkClip })
    assert.deepEqual(await ink(),reference)
    await original.evaluate(el => { el.style.color = 'transparent' })
    masked = await paintedFrame(page, { clip: inkClip })
    assert.deepEqual(await ink(), clear)
    if (bounds) assert.deepEqual(await glass.locator('.vq-nav-face').boundingBox(), bounds,
      'Held dock face moved during source comparison')
  } finally {
    await original.evaluate(el => el.style.removeProperty('color'))
  }
  if (!held.equals(masked)) {
    // Preserve the exact composited frames from the failed comparison.
    console.error('Lifted ink', card, held.toString('base64'), masked.toString('base64'))
    const restored = await paintedFrame(page, { clip: inkClip })
    console.error('Restored ink matches', {held:held.equals(restored), masked:masked.equals(restored)})
    assert.fail(card + ' source ink leaked through the lifted face')
  }
}

export async function lens(page, card, selectors) {
  const rail = page.locator(card + ' .vq-nav-rail')
  const items = rail.locator(selectors)
  await rail.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await page.locator('[data-grade=L1]').evaluate(node => node.click())
  const glass = rail.locator('.vq-nav-glass')
  await glass.waitFor()
  assert.equal(await glass.getAttribute('aria-hidden'), 'true')
  assert.equal(await glass.locator('button, a, [id], [tabindex]').count(), 0)
  assert.equal(await glass.locator('.vq-nav-face .vq-nav-print > span').count(), await items.count())
  if (card === '#C10') await dockIcons(glass.locator('.vq-nav-face'), true)
  const first = await items.first().boundingBox()
  const second = await items.nth(1).boundingBox()
  assert(first && second)
  const x = first.x + first.width / 2
  const y = first.y + first.height / 2
  const step = second.x - first.x
  const rim = glass.locator('.vq-nav-rim')
  assert.equal(await rim.evaluate(node => getComputedStyle(node).opacity), '0')
  assert.equal(await glass.locator('.vq-nav-echo').count(), 0)
  await pullEndpoint(page, card, x, y, step)
  await page.mouse.move(x, y)
  const clip = { x: x - 15, y: y - 12, width: 30, height: 24 }
  const resting = await paintedFrame(page, { clip })
  await page.mouse.down()
  await liftedInk(page, card, items.first().locator('[data-vq-sample]'), glass, clip)
  await facePixels(page, card, glass, false)
  await page.mouse.move(x + .5 * step, y, { steps: 4 })
  await page.waitForFunction(id => {
    const node = document.querySelector(id + ' .vq-nav-rail')
    const pos = Number(node.style.getPropertyValue('--vq-position'))
    return Math.abs(pos - .5) < .04 && Number(node.style.getPropertyValue('--vq-lifted')) > .8 &&
      Math.abs(Number(node.style.getPropertyValue('--vq-stretch'))) > .005
  }, card)
  await page.waitForFunction(id => {
    const style = document.querySelector(id + ' .vq-nav-rail').style
    return style.getPropertyValue('--vq-stretch') === '0' && style.getPropertyValue('--vq-lifted') === '1'
  }, card)
  const center = await glass.boundingBox()
  // The four dock glyphs move outwards with the bar. Compare against the
  // visual midpoint while retaining the original, unscaled hit regions.
  const content = items.locator('[data-vq-sample]')
  const left = await content.first().boundingBox()
  const right = await content.nth(1).boundingBox()
  const mid = (left.x + right.x) / 2 + (left.width + right.width) / 4
  assert(center && Math.abs(center.x + center.width / 2 - mid) < 1.6)
  if (card === '#C10') {
    assert(left.x < first.x - step * .05)
    assert.equal((await items.first().boundingBox()).x, first.x)
  }
  assert(await glass.evaluate(node => {
    const face = getComputedStyle(node.querySelector('.vq-nav-face .vq-nav-print')).transform
    const edge = getComputedStyle(node.querySelector('.vq-nav-rim .vq-nav-print')).transform
    return new DOMMatrix(face).a < 1.04 && new DOMMatrix(edge).d > 1.1
  }))
  if (card === '#C10') {
    const size = await rim.locator('canvas').evaluate(c => c.width * c.height)
    assert(size > 0 && size <= 342 * 180)
  }
  // Between two labels, the center column at both edges is entirely
  // overhang. An opaque synthetic rail here hides the actual backdrop.
  const highlight = await rim.locator('canvas').evaluate(c => {
    const column = c.getContext('2d').getImageData(Math.floor(c.width / 2), 0, 1, c.height).data
    return [0, c.height - 1].map((start, side) => {
      let max = 0
      for (let i = 0; i < c.height / 14; i++) {
        max = Math.max(max, column[4 * (start + (side ? -i : i)) + 3])
      }
      return max
    })
  })
  assert(highlight.every(alpha => alpha > 0 && alpha < 100), card + ' overhang alpha ' + highlight)
  // The rim is a scaled child. On compact tabs the entire contour can
  // extend beyond the stationary hit box, including its rounded corners.
  const outline = await rim.boundingBox()
  assert(outline && outline.width >= center.width && outline.height >= center.height)
  const crossing = await paintedFrame(page, { clip: outline })
  let flat
  try {
    await rim.evaluate(node => { node.style.visibility = 'hidden' })
    flat = await paintedFrame(page, { clip: outline })
  } finally {
    await rim.evaluate(node => node.style.removeProperty('visibility'))
  }
  assert(!crossing.equals(flat), card + ' 选区经过图文时，弧边应改变实际像素')
  await facePixels(page, card, glass, true)
  if (card === '#C10') await dockIcons(glass.locator('.vq-nav-face'), false)
  await page.mouse.move(x + step, y)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await items.first().getAttribute(card === '#C10' ? 'aria-current' : 'aria-selected'),
    card === '#C10' ? 'page' : 'true')
  await page.mouse.move(x, y)
  await atOrigin(page, card)
  assert.equal(await glass.locator('.vq-nav-face').evaluate(el => getComputedStyle(el).filter), 'none')
  assert.equal(await rim.locator('canvas').count(), 0)
  assert(resting.equals(await paintedFrame(page, { clip })), card + ' resting ink did not recover after cancel')
  if (card === '#C10') await landingInk(page,rail)
  await page.mouse.down()
  await page.mouse.move(x + step, y, { steps: 5 })
  await page.mouse.up()
  assert.equal(await items.nth(1).getAttribute(card === '#C10' ? 'aria-current' : 'aria-selected'),
    card === '#C10' ? 'page' : 'true')
  if (card === '#C10') {
    await rim.locator('canvas').waitFor({ state: 'detached' })
    await page.goBack()
    await rail.locator('[aria-current][data-key="home"]').waitFor()
  } else await items.first().click()
}

// Freeze the clock between two destinations. The same visible lens should
// stay under the pointer even though the panel has already changed.
export async function regrab(page) {
  const epoch = new Date()
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(+epoch + 1500))
  await page.reload()
  const rail = page.locator('#C09 [role=tablist]')
  const tabs = rail.locator('[role=tab]')
  const glass = rail.locator('.vq-nav-glass')
  const position = () => rail.evaluate(el => +el.style.getPropertyValue('--vq-position'))
  await rail.evaluate(el => {
    el.dir = 'rtl'
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
  })
  await page.clock.runFor(200)
  const origin = await tabs.first().boundingBox()
  await tabs.last().evaluate(el => el.click())
  // Aim between frame boundaries. The clock phase after a reload varies,
  // so read the displayed position immediately before the pointer lands.
  await page.clock.runFor(59)
  const x = await position()
  assert(x > .25 && x < 1.4)
  const box = await glass.boundingBox()
  assert(Math.abs(box.x - origin.x + x * origin.width) < 1)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  for (let i = 0; i < 2; i++) {
    await page.clock.runFor(16)
    const held = await position()
    assert(Math.abs(held - x) < .01, 'a re-grab drifted from ' + x + ' to ' + held)
  }
  await page.clock.runFor(500)
  assert(Math.abs(await position() - x) < .01, 'a re-grab must not finish the previous trip')
  assert.equal(await tabs.last().getAttribute('aria-selected'), 'true')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.clock.runFor(700)
  assert.equal(await position(), 2)
  assert.equal(await rail.locator('canvas').count(), 0)
}
