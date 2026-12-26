import assert from 'node:assert/strict'

async function show(page, id) {
  const card = page.locator('#' + id)
  await card.locator('.lab-example').click()
  const stage = card.locator('.lab-stage[data-example][data-private]')
  await stage.waitFor()
  return stage
}

async function busy(page) {
  const stage = await show(page, 'C01')
  const trigger = stage.locator('.vq-primary')
  const status = stage.locator('[role=status]')
  const width = await trigger.evaluate(el => el.offsetWidth)
  await trigger.press('Enter')
  assert.equal(await trigger.getAttribute('aria-disabled'), 'true')
  assert.equal(await stage.locator('.lab-activity').isVisible(), true)
  await trigger.evaluate(el => el.click())
  await page.waitForFunction(() => document.querySelector('#C01 [data-label]').textContent === '重试')
  assert.match(await status.textContent(), /连接中断/)
  assert.equal(await trigger.evaluate(el => el.offsetWidth), width)
  assert(await trigger.evaluate(el => document.activeElement === el))
  await trigger.press('Space')
  await stage.locator('[data-cancel]').press('Enter')
  assert.match(await status.textContent(), /取消/)
  assert(await trigger.evaluate(el => document.activeElement === el))
  await trigger.evaluate(el => { el.click(); el.click() })
  await page.waitForFunction(() => document.querySelector('#C01 .vq-primary').getAttribute('aria-busy') === 'false')
  assert.equal(await status.textContent(), '已添加到收藏')
  await trigger.press('Enter')
  await page.locator('#C01 .lab-reset').click()
  assert.match(await status.textContent(), /首次/)
}

async function hold(page) {
  const stage = await show(page, 'C06')
  const input = stage.locator('input')
  // A real scroll interrupts a hold. Finish centering the stepper before pressing it.
  await stage.evaluate(async node => {
    node.scrollIntoView({ block: 'center', behavior: 'instant' })
    await Promise.allSettled(node.getAnimations().map(animation => animation.finished))
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
  const plus = stage.locator('[data-action=up]')
  const minus = stage.locator('[data-action=down]')
  await input.evaluate(el => {
    el.dataset.changes = '0'
    el.addEventListener('change', () => { el.dataset.changes = String(+el.dataset.changes + 1) })
  })
  await plus.hover()
  await page.mouse.down()
  await page.waitForFunction(() => document.querySelector('#C06 input').value === '20')
  await page.mouse.up()
  await page.waitForTimeout(1050)
  assert.equal(await input.getAttribute('data-changes'), '2')
  assert.equal(await plus.getAttribute('aria-disabled'), 'true')
  assert.match(await page.locator('#C01 [role=status]').textContent(), /首次/)
  await minus.hover()
  await page.mouse.down()
  await page.waitForFunction(() => +document.querySelector('#C06 input').value < 20)
  const released = await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'))
    return document.querySelector('#C06 input').value
  })
  await page.mouse.up()
  await page.waitForTimeout(200)
  assert.equal(await input.inputValue(), released)
  await minus.click()
  assert.equal(await input.inputValue(), String(+released - 1))
  await minus.press('Enter')
  assert.equal(await input.inputValue(), String(+released - 2))
  await minus.hover()
  await input.evaluate(el => {
    window.addEventListener('pointerup', () => { el.dataset.released = el.value }, { capture: true, once: true })
  })
  await page.mouse.down()
  await page.waitForFunction(previous => +document.querySelector('#C06 input').value < +previous - 2, released)
  await page.mouse.up()
  await page.waitForTimeout(180)
  const stopped = await input.getAttribute('data-released')
  assert(+stopped > 0)
  assert.equal(await input.inputValue(), stopped, 'a held press must not produce an extra step at release')
  await input.dispatchEvent('compositionstart')
  await plus.evaluate(el => el.click())
  assert.equal(await input.inputValue(), stopped)
  await input.dispatchEvent('compositionend')
  await page.locator('#C06 .lab-example').click()
  assert.equal(await page.locator('#C06 input').inputValue(), '3')
  await page.locator('#C06 [data-action=up]').hover()
  await page.mouse.down()
  await page.waitForTimeout(570)
  assert.equal(await page.locator('#C06 input').inputValue(), '3', 'long press remains opt-in')
  await page.mouse.up()
  assert.equal(await page.locator('#C06 input').inputValue(), '4')
}

async function expanding(page) {
  const stage = await show(page, 'C15')
  const open = stage.locator('button[aria-expanded]')
  await open.click()
  const input = stage.locator('[role=combobox]')
  const list = stage.locator('[role=listbox]')
  assert(await input.evaluate(el => document.activeElement === el))
  await input.fill('北')
  await input.fill('北京')
  // A dismissing list can still be painted, but is inert until the latest lookup opens it.
  await page.waitForFunction(() => {
    const field = document.querySelector('#C15 [role=combobox]')
    return field.value === '北京' && !field.hasAttribute('aria-busy') && field.getAttribute('aria-expanded') === 'true'
  })
  await list.waitFor({ state: 'visible' })
  assert.deepEqual(await list.locator('li').allTextContents(), ['北京'])
  await input.press('ArrowDown')
  await stage.locator('button[data-clear]').click()
  await page.waitForTimeout(760)
  assert.equal(await input.getAttribute('aria-activedescendant'), null)
  assert.equal(await input.getAttribute('aria-expanded'), 'false')
  assert.equal(await input.inputValue(), '')
  assert(await input.evaluate(el => document.activeElement === el))
  await input.evaluate(el => {
    el.dispatchEvent(new Event('compositionstart'))
    el.value = '北京'
    el.dispatchEvent(new Event('input'))
  })
  await input.press('Enter')
  await input.press('Escape')
  assert.equal(await input.getAttribute('aria-busy'), null)
  assert.equal(await open.getAttribute('aria-expanded'), 'true')
  const requests = await input.evaluate(async el => {
    const events = []
    const observer = new MutationObserver(records => events.push(...records))
    observer.observe(el, { attributes: true, attributeFilter: ['aria-busy'] })
    el.dispatchEvent(new Event('compositionend'))
    el.dispatchEvent(new Event('input'))
    await Promise.resolve()
    observer.disconnect()
    return events.length
  })
  assert.equal(requests, 1, 'one request per composition')
  await list.waitFor({ state: 'visible' })
  await input.press('Escape')
  assert.equal(await input.getAttribute('aria-expanded'), 'false')
  assert.equal(await open.getAttribute('aria-expanded'), 'true')
  await input.press('Escape')
  assert(await open.evaluate(el => document.activeElement === el))
  assert.equal(await open.getAttribute('aria-expanded'), 'false')
}

async function combo(page) {
  const stage = await show(page, 'C25')
  const input = stage.locator('[role=combobox]')
  const offline = stage.locator('input[type=checkbox]')
  const retry = stage.locator('[data-retry]')
  await offline.check()
  await input.fill('北京')
  await retry.waitFor()
  // As in feedback, use macOS WebKit's all-controls navigation for buttons.
  const webkit = page.context().browser().browserType().name() === 'webkit'
  await input.press(webkit && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab')
  assert(await retry.evaluate(el => el === document.activeElement))
  await retry.press('Enter')
  await input.press('ArrowDown')
  await stage.locator('li[aria-selected=true]').waitFor()
  await input.press('Enter')
  assert.equal(await stage.locator('[role=status]').textContent(), '已选择北京')
  await input.fill('未知')
  await page.waitForFunction(() => document.querySelector('#C25 [role=status]').textContent.includes('未找到'))
  await input.fill('北')
  await stage.locator('select').selectOption('east')
  await offline.focus()
  await page.waitForTimeout(725)
  assert.equal(await input.getAttribute('aria-expanded'), 'false')
  assert.equal(await input.inputValue(), '')
  assert(await offline.evaluate(el => document.activeElement === el))
  await input.fill('杭')
  await stage.locator('li').first().click()
  assert.equal(await input.inputValue(), '杭州')
}

export async function check(page) {
  assert.equal(await page.locator('.lab-example').count(), 18)
  await busy(page)
  await hold(page)
  await expanding(page)
  await combo(page)
}
