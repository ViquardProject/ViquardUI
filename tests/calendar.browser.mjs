import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'
import { regularText } from './regular-text.mjs'

const popup = '#C26 .vq-calendar'
const startButton = '#C26 [data-calendar=start]'
const endButton = '#C26 [data-calendar=end]'
const date = value => popup + ' [data-date="' + value + '"]'

async function closed(page) {
  await page.locator(popup).waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#C26 [aria-expanded=true][data-calendar]').count(), 0)
}

async function keyboard(page) {
  const start = page.locator('#C26 input').first()
  const original = await start.inputValue()
  await start.press('Alt+ArrowDown')
  const dialog = page.locator(popup)
  assert.equal(await dialog.getAttribute('data-touch'), null)
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)))
  const seam = await dialog.evaluate(el => {
    const field = document.querySelector('#C26 .vq-local-time')
    const width = field.getBoundingClientRect().width
    const css = getComputedStyle(el)
    const top = el.dataset.side === 'below'
    return { flush: Math.abs(width - 218) <= 6, gap: Math.abs(width - el.getBoundingClientRect().width),
      near: top ? css.borderStartEndRadius : css.borderEndEndRadius,
      far: top ? css.borderEndEndRadius : css.borderStartEndRadius }
  })
  if (seam.flush) assert(seam.gap < 1 && seam.near === '0px')
  assert.equal(seam.far, '18px')
  assert(await dialog.locator('.vq-calendar-head [data-earlier] + [data-today] + [data-later]').isVisible())
  assert.equal(await dialog.locator('[role=columnheader]').first().textContent(), '日')
  await regularText(dialog)
  assert.equal(await page.locator(date('2028-02-29')).evaluate(el => el === document.activeElement), true)
  // Deliver a pending page scroll between opening the calendar and crossing leap day.
  await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator(date('2028-03-01')).evaluate(el => el === document.activeElement), true)
  await page.evaluate(() => scrollBy({ top: 24, behavior: 'instant' }))
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.equal(await dialog.getAttribute('data-closing'), null)
  assert.equal(await page.locator(date('2028-03-01')).evaluate(el => el === document.activeElement), true)
  await page.keyboard.press('Shift+PageUp')
  assert.equal(await page.locator(date('2027-03-01')).evaluate(el => el === document.activeElement), true)
  await page.keyboard.press('Escape')
  await closed(page)
  assert.equal(await start.inputValue(), original)
  assert.equal(await page.locator(startButton).evaluate(el => el === document.activeElement), true)
  await page.locator(startButton).click()
  const period = await dialog.evaluate(el => {
    el.querySelector('[data-period]').click()
    const grid = el.querySelector('[role=grid]')
    const transition = grid.getAnimations().find(a => a.id === 'vq-period')
    if (transition) {
      transition.pause()
      transition.currentTime = 0
    }
    const style = getComputedStyle(grid)
    const start = { clip:style.clipPath, opacity:Number(style.opacity) }
    transition?.finish()
    return start
  })
  assert.equal(period.clip, 'none')
  assert(period.opacity >= .7, 'Keep the month labels readable throughout the switch')
  assert.equal(await dialog.locator('[data-date]').count(), 12)
  await regularText(dialog)
  await dialog.locator('[data-earlier]').click()
  await page.locator(date('2027-02-01')).click()
  assert.equal(await page.locator(date('2027-02-29')).count(), 0)
  await page.keyboard.press('Enter')
  await closed(page)
  assert.equal(await start.inputValue(), '2027-02-28T09:00')
  await page.locator('#C26 [type=reset]').click()
  assert.equal(await start.inputValue(), original)
}

async function desktopDismissal(page) {
  await selectTier(page,'L0','C26 static dismissal')
  await page.locator(startButton).click()
  const instant = await page.locator(popup).evaluate(panel => {
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return !panel.isConnected || !panel.getClientRects().length
  })
  assert(instant,'L0 dismissal should be synchronous')
  await closed(page)
  await selectTier(page,'L1','C26 dismissal frames')
  await page.locator(startButton).click()
  const frames = await page.locator(popup).evaluate(async panel => {
    await Promise.all(panel.getAnimations().map(a => a.finished))
    const top = panel.getBoundingClientRect().top
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    const fade = panel.getAnimations().find(a => a.effect.getTiming().fill === 'forwards')
    if (!fade) throw Error('Missing C26 dismissal animation at ' + document.documentElement.dataset.tier)
    const values = [7, 32].map(t => {
      fade.currentTime = t
      return [Number(getComputedStyle(panel).opacity), panel.getBoundingClientRect().top - top]
    })
    fade.finish()
    return values
  })
  assert.deepEqual(frames, [[1, 0], [0, 0]])
  await closed(page)
}

async function desktop(page) {
  const end = page.locator('#C26 input').last()
  await page.locator(endButton).click()
  await page.locator(popup + ' [data-earlier]').click()
  await page.locator(date('2028-02-28')).click()
  await closed(page)
  assert.equal(await end.inputValue(), '2028-02-28T10:00')
  await page.locator('#C26 [type=submit]').click()
  assert.equal(await end.getAttribute('aria-invalid'), 'true')
  await end.fill('2028-02-29T15:20')
  await page.locator('#C26 [type=submit]').click()
  assert.equal(await page.locator('#C26 [role=status]').textContent(), '时间已确认')
  await page.locator(endButton).click()
  await page.locator(date('2028-03-02')).click()
  await closed(page)
  assert.equal(await end.inputValue(), '2028-03-02T15:20')
  await page.locator('#C26 [type=reset]').click()
  assert.equal(await end.inputValue(), '2028-02-29T15:20')
}

async function swipe(page) {
  const driver = await page.context().newCDPSession(page)
  const send = (type, touchPoints) => driver.send('Input.dispatchTouchEvent', { type, touchPoints })
  try {
    await driver.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    const box = await page.locator(popup + ' [role=grid]').boundingBox()
    const at = t => [{ x: box.x + t * box.width, y: box.y + box.height / 2 }]
    for (const finish of ['touchCancel', 'touchEnd']) {
      await send('touchStart', at(.8))
      await send('touchMove', at(.61))
      await send('touchMove', at(.33))
      await send(finish, [])
      const month = finish === 'touchEnd' ? '2028年3月' : '2028年2月'
      assert.equal(await page.locator(popup + ' [data-period] span').textContent(), month)
    }
  } finally {
    await driver.send('Emulation.setTouchEmulationEnabled', { enabled: false })
    await driver.detach()
  }
}

async function compact(page) {
  await page.setViewportSize({ width: 320, height: 570 })
  await page.locator('#lab-theme').click()
  await page.locator(startButton).click()
  const dialog = page.locator(popup)
  assert.equal(await dialog.getAttribute('data-touch'), '')
  assert(await dialog.locator('.vq-calendar-actions [data-today]').isVisible())
  assert.equal(await dialog.locator('[role=columnheader]').first().textContent(), '周日')
  await regularText(dialog)
  assert.equal(await dialog.locator('[role=row]:visible').count(), 6) // 星期栏与闰年二月的五周
  const bounds = await dialog.boundingBox()
  assert(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 320 && bounds.y + bounds.height <= 570)
  if (page.context().browser().browserType().name() === 'chromium') await swipe(page)
  else await dialog.locator('[data-later]').click()
  await page.locator(date('2028-03-02')).click()
  assert.equal(await page.locator('#C26 input').first().inputValue(), '2028-02-29T09:00')
  await dialog.locator('[data-dismiss]').click()
  await closed(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator(startButton).click()
  await page.locator(date('2028-02-23')).click()
  await page.locator(date('2028-02-24')).click()
  assert.deepEqual(await dialog.evaluate(el => el.getAnimations({ subtree: true }).map(a => a.playState)), [])
  await dialog.locator('[data-accept]').click()
  await closed(page)
  assert.equal(await page.locator('#C26 input').first().inputValue(), '2028-02-24T09:00')
}

export async function check(page) {
  await page.locator('#C26').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await keyboard(page)
  await desktopDismissal(page)
  await desktop(page)
  await compact(page)
}
