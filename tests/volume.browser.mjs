import assert from 'node:assert/strict'

async function volume(page, tier) {
  await page.locator('[data-grade=' + tier + ']').click()
  await page.waitForSelector('html[data-tier=' + tier + ']')
  const card = page.locator('#C04')
  await card.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}))
  const slider = card.locator('input[type=range]')
  const box = await card.locator('.vq-adjust-path').boundingBox()
  const x = f => box.x + box.width * f
  const y = box.y + box.height / 2
  const value = await slider.inputValue()
  await slider.evaluate(el => {
    el.dataset.updates = '0'
    const onChange = () => { el.dataset.updates = String(+el.dataset.updates + 1) }
    for (const type of ['input','change']) el.addEventListener(type, onChange)
  })
  await page.mouse.click(x(.9), y)
  await page.mouse.move(x(.15), y)
  await page.mouse.down()
  await page.mouse.move(x(.36), y, { steps: 3 })
  assert.equal(await card.locator('[data-holding]').count(), 0)
  await page.mouse.up()
  await page.mouse.click(x(.13), y, { delay: 830 })
  assert.equal(await slider.inputValue(), value)
  const center = x(Number(value) / 100)
  await page.mouse.move(center, y)
  await page.mouse.down()
  await page.waitForSelector('#C04 [data-holding]')
  if (tier === 'L2') await page.waitForSelector('#C04 canvas')
  if (tier === 'L0') assert.equal(await page.locator('canvas').count(), 0)
  await page.mouse.up()
  await page.mouse.click(center, y)
  await page.waitForFunction(() => document.querySelector('#C04 .vq-adjust-thumb')
    .style.getPropertyValue('--vq-lens-glow') === '0')
  assert.equal(await slider.getAttribute('data-updates'), '0')
  assert.equal(await slider.inputValue(), value)
}

async function quickTap(page) {
  const epoch = new Date('2026-12-20T12:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(+epoch + 1200))
  await page.reload()
  const thumb = page.locator('#C04 .vq-adjust-thumb')
  await thumb.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const { x, y, width, height } = await thumb.boundingBox()
  const scale = async () => (await thumb.boundingBox()).width / width
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.clock.runFor(66)
  await page.mouse.up()
  await page.clock.runFor(170)
  assert(await scale() > 1.45, 'Brief contact still shows the lifted rail at 236 ms')
  await page.clock.runFor(120)
  assert(await scale() < 1.31, 'The cap is returning at 356 ms')
  await page.clock.runFor(450)
  assert(Math.abs(await scale() - 1) < .01)
  assert.equal(await page.locator('#C04 input[type=range]').inputValue(), '62')
}

export async function check(page) {
  await page.emulateMedia({ colorScheme: 'dark' })
  for (const tier of ['L0', 'L1', 'L2']) await volume(page, tier)
  const player = page.locator('#C16')
  await player.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  // An instant scroll can be reported between pointerdown and pointerup.
  // Dispatch after the axis starts its gesture, without changing its x bounds.
  await player.evaluate(el => el.addEventListener('pointerdown', () => {
    el.dataset.tapActive = String(!!el.querySelector('.vq-adjust-axis[data-holding]'))
    document.dispatchEvent(new Event('scroll'))
  }, { once: true }))
  const track = await player.locator('.vq-adjust-path').boundingBox()
  await page.mouse.click(track.x + track.width / 2, track.y + track.height / 2)
  assert.equal(await player.locator('input[type=range]').inputValue(), '4')
  assert.equal(await player.locator('output').textContent(), '0:04 / 0:08')
  assert.equal(await player.getAttribute('data-tap-active'), 'true')
  await quickTap(page)
}
