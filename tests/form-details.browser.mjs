import assert from 'node:assert/strict'

const center = locator => locator.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))

const cancelReset = form => form.evaluate(el => {
  el.addEventListener('reset', event => event.preventDefault(), { once:true })
})
async function invalidWithoutPopup(input) {
  const result = await input.evaluate(el => {
    let prevented = false
    el.addEventListener('invalid', event => { prevented = event.defaultPrevented }, { once:true })
    return [el.reportValidity(), prevented, !!el.validationMessage]
  })
  assert.deepEqual(result, [false, true, true])
}

async function choices(page) {
  const stepper = page.locator('#C06 input')
  await stepper.evaluate(el => { el.readOnly = true })
  assert(await page.locator('#C06 [data-action=up]').isDisabled())
  await page.locator('#C06 [data-action=down]').evaluate(el => el.click())
  assert.equal(await stepper.inputValue(), '3')
  await stepper.evaluate(el => { el.readOnly = false })
  assert(await page.locator('#C06 [data-action=up]').isEnabled())

  const all = page.locator('#C07 [data-all]')
  const last = page.locator('#C07 [data-choice]').last()
  await last.evaluate(el => { el.disabled = true })
  assert(await all.isChecked())
  await all.click()
  assert.equal(await page.locator('#C07 [data-choice]:checked').count(), 0)
  await last.evaluate(el => { el.disabled = false })
  await all.click()
  await page.locator('#C07').evaluate(root => {
    const form = document.createElement('form')
    form.id = 'checks-test'
    root.append(form)
    for (const input of root.querySelectorAll('input')) input.setAttribute('form', form.id)
    form.reset()
  })
  await page.waitForFunction(() => document.querySelector('#C07 [data-all]').indeterminate)
}

async function fields(page) {
  const name = page.locator('#C24 input').first()
  await name.fill(' ')
  await name.press('Tab')
  assert.equal(await name.getAttribute('aria-invalid'), 'true')
  assert.equal(await page.locator('#vq-name-hint').textContent(), '请填写昵称')
  await name.fill('小林')
  assert.equal(await name.getAttribute('aria-invalid'), 'false')

  const city = page.locator('#C25 [role=combobox]')
  await center(city)
  await city.focus()
  await city.press('Escape')
  await city.press('Alt+ArrowDown')
  assert.equal(await city.getAttribute('aria-expanded'), 'true')
  assert.equal(await city.getAttribute('aria-activedescendant'), null)
  await city.press('Alt+ArrowUp')
  assert.equal(await city.getAttribute('aria-expanded'), 'false')
  const top = (await city.boundingBox()).y
  await city.fill('not-a-city')
  await page.locator('#C25 [role=status]').waitFor()
  assert(Math.abs(top - (await city.boundingBox()).y) < 1)
  await city.fill('HANG')
  await city.press('ArrowDown')
  await city.press('Enter')
  assert.equal(await city.inputValue(), '杭州')
  await page.locator('#C25 button[data-clear]').click()
  assert.equal(await city.inputValue(), '')
  assert(await city.evaluate(el => el === document.activeElement))
  await city.press('Escape')
}

async function calendar(page) {
  const root = page.locator('#C26')
  const form = root.locator('form')
  const start = form.locator('input').first()
  const dialog = root.locator('dialog')
  const trigger = root.locator('[data-calendar=start]')
  const hour = dialog.getByRole('spinbutton', { name: '小时' })
  const minute = dialog.getByRole('spinbutton', { name: '分钟' })
  await center(root)
  await start.fill('2027-02-29 09:00')
  await form.locator('[type=submit]').click()
  assert.equal(await start.getAttribute('aria-invalid'), 'true')
  await invalidWithoutPopup(start)
  assert.equal(await form.evaluate(el => new FormData(el).get('start')), '')
  await start.press('Alt+ArrowDown')
  await hour.waitFor()
  await cancelReset(form)
  await form.evaluate(el => el.reset())
  assert(await dialog.isVisible())
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await start.inputValue(), '2027-02-29 09:00')
  await start.fill('2023-12-31 23:59')
  await form.locator('[type=submit]').click()
  assert.match(await form.locator('[role=status]').textContent(), /2024/)
  await invalidWithoutPopup(start)
  await start.fill('2028/2/29 7：45')
  assert(await form.evaluate(el => el.checkValidity()))
  assert.equal(await form.evaluate(el => new FormData(el).get('start')), '2028-02-29T07:45')
  await trigger.click()
  assert.equal(await hour.inputValue(), '07')
  await hour.press('ArrowUp')
  await dialog.locator('[data-increase]').click()
  assert.equal(await hour.inputValue(), '09')
  await minute.press('PageUp')
  assert.equal(await minute.inputValue(), '55')
  await minute.fill('68')
  await dialog.locator('[data-accept]').click()
  assert.equal(await minute.getAttribute('aria-invalid'), 'true')
  await minute.press('End')
  assert.equal(await minute.inputValue(), '59')
  await minute.press('ArrowUp')
  assert.equal(await minute.inputValue(), '00')
  await minute.fill('25')
  await minute.press('Enter')
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await start.inputValue(), '2028-02-29T09:25')
  await form.locator('[type=submit]').click()
  await dateReset(form)
  await page.setViewportSize({ width: 320, height: 570 })
  await start.focus()
  assert(await start.evaluate(el => el.offsetWidth <= el.parentElement.clientWidth))
  await trigger.click()
  await largeCalendar(dialog)
  await minute.press('Home')
  await page.setViewportSize({ width: 320, height: 310 })
  await page.waitForFunction(() => {
    const clock = document.querySelector('#C26 .vq-clock').getBoundingClientRect()
    const done = document.querySelector('#C26 [data-accept]').getBoundingClientRect()
    return clock.top >= 0 && done.bottom <= innerHeight
  })
  await page.setViewportSize({ width: 320, height: 570 })
  await dialog.locator('[data-dismiss]').click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await start.inputValue(), '2028-02-29T09:25')
}

async function largeCalendar(dialog) {
  const fits = await dialog.evaluate(async panel => {
    await Promise.allSettled(panel.getAnimations().map(animation => animation.finished))
    const root = document.documentElement, previous = root.style.fontSize
    try {
      root.style.fontSize = '32px'
      const row = panel.querySelector('.vq-calendar-week')
      const headers = [...row.querySelectorAll('[role=columnheader]')]
      const actions = [...panel.querySelectorAll('.vq-calendar-actions button')]
      return panel.scrollWidth <= panel.clientWidth + 1 &&
        headers.every(header => header.offsetHeight <= row.clientHeight + 1) &&
        actions.every(button => button.scrollHeight <= button.clientHeight + 1)
    } finally { root.style.fontSize = previous }
  })
  assert(fits, 'Large date labels and action buttons must not overlap adjacent rows')
}

async function dateReset(form) {
  const start = form.locator('input').first()
  const end = form.locator('input').last()
  const reset = form.locator('[type=reset]')
  await end.fill('2028-02-28 13:00')
  await invalidWithoutPopup(end)
  await cancelReset(form)
  await reset.click()
  assert.equal(await end.inputValue(), '2028-02-28T13:00')
  assert.equal(await form.evaluate(el => el.checkValidity()), false)
  await reset.click()
  await form.locator('[role=status]').filter({hasText:'已还原时间'}).waitFor()
  assert.equal(await start.inputValue(), '2028-02-29T09:25')
  assert.equal(await end.inputValue(), '2028-03-01T10:00')
  assert(await form.evaluate(el => el.checkValidity()))
}

async function attachment(page) {
  const root = page.locator('#C27')
  const input = root.locator('input')
  await input.setInputFiles({ name: '照片.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(4096) })
  assert.equal(await root.locator('.vq-attachment small').textContent(), '4 KB')
  await root.locator('[data-remove]').click()
  assert(await root.locator('.vq-attachment').isHidden())
  assert(await root.locator('.vq-row button').first().isDisabled())
  assert(await input.evaluate(el => el === document.activeElement))
}

export async function check(page) {
  await choices(page)
  await fields(page)
  await tags(page)
  await distance(page)
  await weekly(page)
  await punctuation(page)
  await calendar(page)
  await attachment(page)
}

const value = root => root.locator('[data-vf-value]').inputValue()

async function tags(page) {
  const root = page.locator('#C39')
  const input = root.locator('.vf-tag-editor input')
  const names = async () => JSON.parse(await value(root))
  await center(root)
  await input.fill('K'.repeat(37))
  await input.press('Enter')
  assert.equal(await input.getAttribute('aria-invalid'), 'true')
  await input.fill('修改')
  assert.equal(await input.getAttribute('aria-invalid'), 'false')
  assert.doesNotMatch(await root.locator('output').textContent(), /36/)
  assert.equal(await input.inputValue(), '修改')
  const paste = text => input.evaluate((node, text) => {
    node.select()
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', text)
    const event = new ClipboardEvent('paste', { clipboardData, cancelable:true, bubbles:true })
    // Firefox may replace the supplied transfer on a synthetic paste.
    if (!event.clipboardData?.getData('text/plain')) Object.defineProperty(event,'clipboardData',{value:clipboardData})
    return !node.dispatchEvent(event)
  }, text)
  const label = '一二三四五六七八九十一二三四五六七八九十'
  assert(await paste('灵感\r\n灵感\n' + label + '，海岸、海岸\t选片;提案，待确认，待确认'))
  const full = ['灵感','已归档',label,'海岸','选片','提案']
  assert.deepEqual(await names(), full)
  assert.equal(await input.inputValue(), '待确认')
  const edit = root.locator('[data-edit-tag="0"]')
  await edit.click()
  assert.equal(await input.inputValue(), '灵感')
  await input.fill('海岸')
  await input.press('Enter')
  assert.equal(await input.getAttribute('aria-invalid'), 'true')
  assert.deepEqual(await names(), full)
  await input.fill('新标签')
  assert.equal(await input.getAttribute('aria-invalid'), 'false')
  assert.deepEqual(await names(), full)
  await input.press('Escape')
  assert.equal(await input.inputValue(), '待确认')
  await edit.press('Enter')
  await input.fill('已分享')
  await input.press('Enter')
  assert.equal((await names())[0], '已分享')
  assert.equal(await input.inputValue(), '待确认')
  await root.locator('[data-remove-tag="2"]').click()
  await input.press('Enter')
  assert.equal((await names()).at(-1), '待确认')
  await input.fill('待导出')
  await root.locator('[data-edit-tag="2"]').click()
  await root.locator('[data-cancel-tag]').click()
  assert.equal(await input.inputValue(), '待导出')
}

async function distance(page) {
  const root = page.locator('#C44')
  const number = root.locator('input[type=number]')
  await number.fill('-1')
  assert.equal(await number.getAttribute('aria-invalid'), 'true')
  assert.match(await root.locator('output').textContent(), /0/)
  assert.equal(await value(root), '')
  await number.fill('1e307')
  assert.equal(await value(root), '')
  await invalidWithoutPopup(number)
  assert.equal(await number.evaluate(el => {
    const form = document.createElement('form')
    form.id = 'distance-test'
    el.parentElement.after(form)
    el.setAttribute('form', form.id)
    let sent = false
    form.addEventListener('submit', event => { event.preventDefault(); sent = true })
    form.requestSubmit()
    el.removeAttribute('form')
    form.remove()
    return sent
  }), false)
  assert.doesNotMatch(await root.locator('output').textContent(), /Infinity/)
  await root.locator('select').selectOption('1')
  assert.equal(await value(root), '1e+307')
  assert(await number.evaluate(el => el.checkValidity()))
  await root.locator('select').selectOption('0')
  await number.fill('')
  await invalidWithoutPopup(number)
  await number.fill('1.79769e305')
  assert.equal(await number.getAttribute('aria-invalid'), 'false')
  assert.doesNotMatch(await root.locator('output').textContent(), /Infinity/)
  await number.fill('0')
  assert.equal(await value(root), '0')
  await number.fill('12.375')
  await root.locator('select').selectOption('2')
  assert.equal(await number.getAttribute('min'), '0')
  assert.equal(await value(root), '12375')
  assert.equal(await number.getAttribute('aria-invalid'), 'false')
  await root.locator('select').selectOption('0')
  assert.equal(await number.inputValue(), '12.375')
  const all = page.locator('#C45 [data-vf-side]').first()
  assert.equal(await all.getAttribute('title'), null)
  assert.equal(await all.getAttribute('data-vq-tip'), await all.getAttribute('aria-label'))
}

async function weekly(page) {
  const form = page.locator('#C74 form')
  const rule = form.locator('[name=rrule]')
  const defaultRule = await rule.inputValue()
  const preview = form.locator('output')
  const initial = await preview.textContent()
  const weekend = form.locator('[data-weekdays]').nth(1)
  const reset = form.locator('[type=reset]')
  await form.evaluate(el => {
    const button = document.createElement('button')
    button.type = 'reset'
    button.textContent = 'Reset'
    el.append(button)
  })
  await weekend.click()
  await cancelReset(form)
  await reset.click()
  assert.equal(await weekend.getAttribute('aria-pressed'), 'true')
  assert.equal(await rule.inputValue(), 'RRULE:FREQ=WEEKLY;BYDAY=SA,SU')
  // A user click and a synchronous form.reset() do not run microtasks at the same time.
  await reset.click()
  await form.locator('[data-weekdays][aria-pressed=false]').nth(2).waitFor()
  assert.equal(await rule.inputValue(), defaultRule)
  assert.equal(await preview.textContent(), initial)
  await weekend.press('Enter')
  assert.deepEqual(await form.evaluate(el => {
    el.reset()
    return [...new FormData(el).values()]
  }), ['MO','WE','FR',defaultRule])
  await reset.evaluate(el => el.remove())
  const weekdays = 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
  const batch = await form.evaluate(el => {
    const events = [], rule = el.querySelector('[name=rrule]')
    const observer = new MutationObserver(() => {})
    observer.observe(el.querySelector('output'), { childList:true })
    const record = e => events.push([e.type,e.target.value,rule.value])
    for (const type of ['input','change']) el.addEventListener(type,record)
    el.querySelector('[data-weekdays]').click()
    for (const type of ['input','change']) el.removeEventListener(type,record)
    const renders = observer.takeRecords().length
    observer.disconnect()
    return { events, renders }
  })
  assert.equal(batch.renders, 1)
  assert.deepEqual(batch.events, ['TU','TH'].flatMap(day => [['input',day,weekdays],['change',day,weekdays]]))
}

async function punctuation(page) {
  await page.locator('#lab-sidebar .lab-directory a[href="#C39"]').evaluate(el => el.click())
  const root = page.locator('#lab-example #C39')
  await root.waitFor()
  const tags = ['沪，苏、浙','A,B;C']
  await page.locator('#lab-code').fill(JSON.stringify({tags,limit:4}))
  const field = root.locator('.vf-tag-editor input')
  await root.locator('[data-edit-tag="0"]').click()
  await field.press('Enter')
  assert(await root.locator('[data-cancel-tag]').isHidden())
  assert.deepEqual(JSON.parse(await value(root)), tags)
  await root.locator('[data-edit-tag="1"]').click()
  // Rename selects the whole tag. Right collapses the selection at its end
  // on macOS too, where End can scroll the page instead of moving the caret.
  assert.equal(await field.inputValue(), tags[1])
  await field.press('ArrowRight')
  assert.deepEqual(await field.evaluate(el => [el.selectionStart, el.selectionEnd]), [tags[1].length, tags[1].length])
  await field.press(',')
  await field.press('d')
  await field.press('Enter')
  assert.deepEqual(JSON.parse(await value(root)), [tags[0], 'A,B;C,d'])
  await page.locator('#lab-path a').click()
}
