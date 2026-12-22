import assert from 'node:assert/strict'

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
  await page.waitForFunction(id => {
    const style = document.querySelector(id + ' .vq-nav-rail').style
    return ['position', 'stretch', 'lifted'].every(key => style.getPropertyValue('--vq-' + key) === '0')
  }, card)
  assert.equal(await rail.evaluate(el => +el.style.getPropertyValue('--vq-index')), 0)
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
  if (card === '#C10') assert.equal(await glass.locator('.vq-nav-face svg').count(), 4)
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
  await page.mouse.down()
  await page.waitForFunction(id => {
    const rail = document.querySelector(id + ' .vq-nav-rail')
    return rail.style.getPropertyValue('--vq-lifted') === '1'
  }, card)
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
  const crossing = await page.screenshot({ clip: center })
  await rim.evaluate(node => { node.style.visibility = 'hidden' })
  const flat = await page.screenshot({ clip: center })
  await rim.evaluate(node => node.style.removeProperty('visibility'))
  assert(!crossing.equals(flat), card + ' 选区经过图文时，弧边应改变实际像素')
  await page.mouse.move(x + step, y)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await items.first().getAttribute(card === '#C10' ? 'aria-current' : 'aria-selected'),
    card === '#C10' ? 'page' : 'true')
  await page.mouse.move(x, y)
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
