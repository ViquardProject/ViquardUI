import assert from 'node:assert/strict'

async function desktopPicker(button, menu) {
  const anchor = await button.boundingBox()
  const current = menu.locator('[aria-checked=true]')
  const box = await current.boundingBox()
  assert(Math.abs(box.y + box.height / 2 - anchor.y - anchor.height / 2) < 1)
  // Gecko returns the four corners separately to Playwright. Subtracting
  // fractional screen coordinates can lose precision at the 24px boundary.
  const height = await current.evaluate(el => el.getBoundingClientRect().height)
  console.log('Desktop picker row', { height, bounds:box.height })
  assert(height >= 24 && height <= 30, 'Desktop menu row height ' + height)
  assert(Math.abs(box.height - height) < .001, JSON.stringify({ box, height }))
  assert.equal(await current.getAttribute('data-hot'), '')
  assert.equal(await menu.evaluate(el => getComputedStyle(el).transform), 'none')
}

async function tail(page, menu) {
  await menu.evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)))
  await page.keyboard.press('Escape')
  const opacity = await menu.evaluate(el => {
    const fade = el.getAnimations()[0]
    if (!fade) return null
    fade.pause()
    fade.currentTime = fade.effect.getTiming().duration / 2
    return Number(getComputedStyle(el).opacity)
  })
  const leaving = await menu.evaluate(el => ({
    inert: el.inert,
    hot: el.querySelector('[data-hot]')?.textContent,
    transform: getComputedStyle(el).transform,
  }))
  assert(leaving.inert)
  assert.equal(leaving.hot, '华南')
  assert.equal(leaving.transform, 'none')
  if (opacity !== null) {
    assert(opacity > 0 && opacity < .5)
    await page.keyboard.press('Enter')
    await menu.evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)))
    assert(await menu.evaluate(el => !el.inert && getComputedStyle(el).opacity === '1'))
    await page.keyboard.press('Escape')
  }
  await menu.waitFor({ state: 'hidden' })
}

export async function check(page) {
  const region = page.locator('#vq-region-trigger')
  const menu = page.locator('#vq-regions')
  const city = page.locator('#C25 input')
  const list = page.locator('#C25 [role=listbox]')
  await page.locator('[data-grade=L1]').click()
  await region.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const before = await city.boundingBox()
  await region.press('ArrowDown')
  const current = menu.locator('[role=menuitemradio][aria-checked=true]')
  assert.equal(await current.textContent(), '华东')
  await desktopPicker(region, menu)
  assert(await current.evaluate(item => item === document.activeElement))
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('#C25 select').inputValue(), 'south')
  assert.equal(await region.textContent().then(s => s.trim()), '华南')
  assert(await region.evaluate(item => item === document.activeElement))
  await region.press('Enter')
  assert.equal(await current.textContent(), '华南')
  await desktopPicker(region, menu)
  await tail(page, menu)
  assert.deepEqual(await city.boundingBox(), before)
  await city.click()
  await list.waitFor({ state: 'visible' })
  const popup = await list.boundingBox()
  const input = await city.boundingBox()
  assert(popup.y >= input.y + input.height || popup.y + popup.height <= input.y)
  assert.equal(await list.locator('li').first().textContent(), '广州')
  await city.press('Escape')
  await city.press('ArrowDown')
  assert.equal(await city.getAttribute('aria-activedescendant'), 'vq-cities-0')
  await city.press('Enter')
  assert.equal(await city.inputValue(), '广州')
  await list.waitFor({ state: 'hidden' })
  await page.locator('#vq-scenario-trigger').click()
  await page.locator('#vq-scenarios [role=menuitemradio]').last().click()
  assert(await page.locator('#C30 .vq-btn').isDisabled())
  assert.match(await page.locator('#C30 [role=status]').textContent(), /没有权限/)
  assert(await page.locator('#C30 .vq-data-file svg').isHidden())
}
