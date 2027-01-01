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

async function selectionMark(dialog) {
  const mark = await dialog.locator('[aria-selected=true] button').evaluate(button => {
    const style = getComputedStyle(button, '::before')
    const box = button.parentElement
    return {
      width: parseFloat(style.width), height: parseFloat(style.height), radius: style.borderRadius,
      hit: [button.offsetWidth, button.offsetHeight], cell: [box.clientWidth, box.clientHeight],
      text: getComputedStyle(button).color, fill: style.backgroundColor
    }
  })
  assert.deepEqual(mark.hit, mark.cell, 'The entire date must still be tappable')
  assert.equal(mark.radius, '50%')
  assert(Math.abs(mark.width - mark.height) < 1 && mark.width <= Math.min(...mark.cell) - 3,
    'The selected date needs a circular mark with space around it')
  assert.notEqual(mark.text, mark.fill)
  const time = await dialog.locator('.vq-clock [data-active]').evaluate(input => {
    const line = getComputedStyle(input.parentElement, '::after')
    return [getComputedStyle(input).backgroundColor, parseFloat(line.height), parseFloat(line.width) / input.offsetWidth]
  })
  assert.equal(time[0], 'rgba(0, 0, 0, 0)')
  assert(time[1] > 0 && time[1] <= 2 && time[2] > 0 && time[2] < 1, 'Use a short marker below the active time')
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
  await selectionMark(dialog)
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
  assert.equal(await start.inputValue(), '2027-02-28 09:00')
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
  assert.equal(await end.inputValue(), '2028-02-28 10:00')
  await page.locator('#C26 [type=submit]').click()
  assert.equal(await end.getAttribute('aria-invalid'), 'true')
  await end.fill('2028-02-29T15:20')
  await page.locator('#C26 [type=submit]').click()
  assert.equal(await page.locator('#C26 [role=status]').textContent(), '时间已确认')
  await page.locator(endButton).click()
  await page.locator(date('2028-03-02')).click()
  await closed(page)
  assert.equal(await end.inputValue(), '2028-03-02 15:20')
  await page.locator('#C26 [type=reset]').click()
  assert.equal(await end.inputValue(), '2028-02-29 15:20')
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

async function touchLayer(page, dialog) {
  const state = await dialog.evaluate(el => [
    el.parentElement.matches(':popover-open'), el.matches(':modal'),
    el.getAttribute('aria-modal'), document.elementFromPoint(4,4) === el.parentElement,
  ])
  assert.deepEqual(state, [true,false,'true',true], 'Isolate touches without invalidating the whole document')
  const first = dialog.locator('[data-period]'), last = dialog.locator('[data-accept]')
  await last.focus()
  await page.keyboard.press('Tab')
  assert(await first.evaluate(el => el === document.activeElement))
  await page.keyboard.press('Shift+Tab')
  assert(await last.evaluate(el => el === document.activeElement))
  await page.locator(date('2028-02-24')).click()
  await page.mouse.click(4,4)
  await closed(page)
  assert.equal(await page.locator('#C26 input').first().inputValue(), '2028-02-29 09:00')
  assert(await page.locator(startButton).evaluate(el => el === document.activeElement))
  assert(await dialog.evaluate(el => !el.parentElement.hasAttribute('popover') && !el.hasAttribute('aria-modal')))
  await page.locator(startButton).click()
  await page.keyboard.press('Escape')
  await closed(page)
  await page.locator(startButton).click()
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
  await selectionMark(dialog)
  assert.equal(await dialog.locator('[role=row]:visible').count(), 6) // 星期栏与闰年二月的五周
  const bounds = await dialog.boundingBox()
  assert(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 320 && bounds.y + bounds.height <= 570)
  await touchLayer(page,dialog)
  if (page.context().browser().browserType().name() === 'chromium') await swipe(page)
  else await dialog.locator('[data-later]').click()
  await page.locator(date('2028-03-02')).click()
  assert.equal(await page.locator('#C26 input').first().inputValue(), '2028-02-29 09:00')
  await dialog.locator('[data-dismiss]').click()
  await closed(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator(startButton).click()
  await page.locator(date('2028-02-23')).click()
  await page.locator(date('2028-02-24')).click()
  assert.equal(await dialog.locator('[aria-selected=true] button').getAttribute('data-date'), '2028-02-24')
  assert.equal(await dialog.locator('button[data-endpoint]').getAttribute('data-date'), '2028-02-29')
  assert.deepEqual(await dialog.locator('[data-between] button').allTextContents(), ['25', '26', '27', '28'])
  assert.deepEqual(await dialog.evaluate(el => el.getAnimations({ subtree: true }).map(a => a.playState)), [])
  await page.setViewportSize({ width:320, height:480 })
  const controls = dialog.locator('.vq-calendar-head button,.vq-calendar-actions button')
  assert(await controls.evaluateAll(buttons => buttons.every(el => el.offsetWidth >= 44 && el.offsetHeight >= 44)))
  await dialog.locator('[aria-selected=true] button').focus()
  for (const [width,height] of [[280,480],[480,280],[320,480]]) {
    await page.setViewportSize({width,height})
    await page.waitForFunction(() => {
      const panel = document.querySelector('#C26 dialog')
      return ['[aria-selected=true] button','[data-accept]'].every(selector => {
        const node = panel.querySelector(selector)
        const r = node.getBoundingClientRect()
        return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })
    })
    const days = dialog.locator('[data-date]:not([hidden])')
    assert.equal(await days.count(),29)
    assert(await days.evaluateAll(list=>list.every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)))
    // Gecko can serialize generated text as attr(data-weekday) instead of
    // its resolved string. Check the actual date and the displayed label.
    const label = await days.last().evaluate(b => {
      const text = getComputedStyle(b,'::after').content
      return text.replace(/attr\(data-weekday\)/g, b.dataset.weekday ?? '')
    })
    assert.equal(await days.last().getAttribute('data-date'),'2028-02-29')
    assert.equal(label.includes('周二'),width===280)
  }
  await dialog.getByRole('spinbutton', { name:'分钟' }).focus()
  for (const [width,height] of [[320,190],[480,240]]) {
    await page.setViewportSize({width,height})
    await page.waitForFunction(() => ['.vq-clock input:focus','[data-accept]'].every(selector => {
      const el = document.querySelector('#C26 dialog ' + selector)
      const r = el?.getBoundingClientRect()
      return r && r.top >= 0 && r.bottom <= innerHeight &&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }))
  }
  await dialog.locator('[data-accept]').click()
  await closed(page)
  assert.equal(await page.locator('#C26 input').first().inputValue(), '2028-02-24 09:00')
}

async function workbench(page) {
  await page.setViewportSize({ width: 1360, height: 900 })
  await page.evaluate(() => { location.hash = 'C26' })
  const trigger = page.locator('#lab-example ' + startButton)
  await trigger.waitFor()
  await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await trigger.click()
  const dialog = page.locator(popup)
  assert.equal(await dialog.getAttribute('data-touch'), null)
  await selectionMark(dialog)
  // A positioned editor toolbar below the preview used to intercept these clicks.
  for (const part of await dialog.locator('.vq-clock input').all()) {
    await part.click()
    assert.equal(await part.getAttribute('data-active'), '')
  }
  await dialog.locator('[data-accept]').click()
  await closed(page)
}

async function variants(page) {
  const root = page.locator('#lab-example #C26')
  const mode = root.locator('[data-date-kind]')
  const range = root.locator('[data-date-range]')
  const form = root.locator('form')
  const start = form.locator('[name=start]')
  const end = form.locator('[name=end]')
  const dialog = root.locator('dialog')
  const values = () => form.evaluate(el => Object.fromEntries(new FormData(el)))
  for (const [kind, initial, selected, later] of [
    ['datetime', '2028-02-22T09:30', '2028-02-23 09:31', '2028-02-23T10:00'],
    ['date', '2028-02-22', '2028-02-23', '2028-02-24'],
    ['time', '09:30', '09:31', '10:00'],
  ]) {
    await mode.selectOption(kind)
    await range.click()
    assert.equal(await end.count(), 0)
    await start.fill(initial)
    assert.equal(await start.inputValue(), initial.replace('T', ' '))
    await start.press('Alt+ArrowDown')
    assert.equal(await dialog.locator('[role=grid]').count(), kind === 'time' ? 0 : 1)
    assert.equal(await dialog.locator('.vq-clock').count(), kind === 'date' ? 0 : 1)
    if (kind !== 'time') await page.locator(date('2028-02-23')).click()
    if (kind !== 'date') {
      await dialog.getByRole('spinbutton', { name: '分钟' }).press('ArrowUp')
      assert.equal(await start.inputValue(), initial.replace('T', ' '))
      await dialog.locator('[data-accept]').click()
    }
    await closed(page)
    const saved = selected.replace(' ', 'T')
    assert.equal(await start.inputValue(), selected)
    assert.deepEqual(await values(), { start: saved })
    await range.click()
    assert.equal(await start.inputValue(), selected)
    await end.fill(initial)
    await form.locator('[type=submit]').click()
    assert.equal(await end.getAttribute('aria-invalid'), 'true')
    await end.fill(later)
    await form.locator('[type=submit]').click()
    assert.deepEqual(await values(), { start: saved, end: later })
    await start.fill(initial)
    await form.locator('[type=reset]').click()
    assert.equal(await start.inputValue(), selected)
  }
  await page.locator(endButton).click()
  await dialog.getByRole('spinbutton', { name: '小时' }).press('ArrowDown')
  await dialog.locator('[data-dismiss]').click()
  await closed(page)
  assert.equal(await end.inputValue(), '10:00')
  await mode.selectOption('datetime')
  assert.deepEqual(await values(), { start: '2028-02-23T09:31', end: '2028-02-23T10:00' })
}

export async function check(page) {
  await page.locator('#C26').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await keyboard(page)
  await desktopDismissal(page)
  await desktop(page)
  await compact(page)
  await workbench(page)
  await variants(page)
}
