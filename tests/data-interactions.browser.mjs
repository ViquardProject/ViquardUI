import assert from 'node:assert/strict'

const center = node => node.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))

async function textArea(page, id) {
  const field = page.locator('#' + id + ' textarea')
  await center(field)
  const initial = await field.inputValue()
  const height = async () => (await field.boundingBox()).height
  const before = await height()
  await field.fill('输入多行文字\n第二行\n第三行\n第四行')
  assert(await height() > before + 20, 'The textarea accommodates additional lines')
  assert(await field.evaluate(el => getComputedStyle(el).resize === 'none' && el === document.activeElement))
  await field.fill(initial)
  assert(Math.abs(await height() - before) < 2, 'Removing lines shrinks the textarea')
}

async function suggestions(page) {
  const card = page.locator('#C25')
  await center(card)
  const city = card.locator('input')
  const options = card.locator('[role=listbox]')
  await city.focus()
  await options.waitFor()
  await page.waitForSelector('#vq-cities:not([data-enter])')
  assert.equal(await city.evaluate(el => {
    const stale = document.querySelector('#vq-cities [role=option]')
    el.value = '杭'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    stale.click()
    return el.value
  }), '杭', 'A previously visible result cannot replace the new query')
  assert.equal(await card.locator('output').textContent(), '尚未选择城市')
  await city.press('ArrowDown')
  assert.equal(await options.locator('[aria-selected=true]').textContent(), '杭州')
  await page.evaluate(() => window.scrollBy({ top: innerHeight, behavior: 'instant' }))
  await options.waitFor({ state: 'hidden' })
  assert.equal(await city.getAttribute('aria-expanded'), 'false')
  assert.equal(await city.getAttribute('aria-activedescendant'), null)

  await center(card)
  const select = card.locator('select')
  const trigger = card.locator('[aria-haspopup=menu]')
  await select.evaluate(field => {
    field.value = 'south'
    field.dispatchEvent(new Event('vq-sync'))
  })
  assert.equal(await trigger.locator('span').textContent(), '华南')
  await trigger.click()
  assert.equal(await card.locator('[role=menuitemradio][aria-checked=true]').getAttribute('data-value'), 'south')
  await page.keyboard.press('Escape')
  await card.locator('[role=menu]').waitFor({ state: 'hidden' })
}

async function calendar(page) {
  const card = page.locator('#C26')
  await center(card)
  const trigger = card.locator('[data-calendar]').first()
  const panel = card.locator('dialog')
  await trigger.click()
  await panel.waitFor()
  await trigger.focus()
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  const field = card.locator('input').first()
  await field.evaluate(el => {
    el.step = '1'
    el.value = '2028-02-29T09:30:42'
  })
  await trigger.click()
  await panel.locator('[data-date="2028-02-28"]').click()
  await panel.waitFor({ state: 'hidden' })
  assert.equal(await field.inputValue(), '2028-02-28T09:30:42')
}

async function notification(page) {
  const card = page.locator('#C29')
  const archive = card.locator('.vq-data .vq-btn')
  const undo = card.locator('.vq-notice button')
  assert(await undo.isHidden())
  for (let n = 0; n < 2; n++) {
    await archive.press('Enter')
    assert(await undo.isVisible())
    await undo.press('Enter')
    assert(await undo.isHidden())
    assert.equal(await card.locator('[role=status]').textContent(), '已还原至收件箱')
    assert(await archive.evaluate(button => document.activeElement === button))
  }
}

async function formatting(page) {
  const editor = page.locator('#C36 textarea')
  const bar = page.locator('#C36 [role=toolbar]')
  const italic = bar.locator('[data-command=italic]')
  await center(editor)
  await editor.focus()
  await editor.evaluate(el => el.setSelectionRange(1, 4))
  await italic.click()
  assert.deepEqual(await editor.evaluate(el => [
    el === document.activeElement, el.selectionStart, el.selectionEnd, getComputedStyle(el).fontStyle,
  ]), [true, 1, 4, 'italic'])
  const top = (await editor.boundingBox()).y
  await bar.locator('button').last().click()
  await bar.waitFor({ state: 'hidden' })
  assert(Math.abs((await editor.boundingBox()).y - top) < 1, 'Collapsing does not move the editor')
  await page.locator('#C36 [aria-controls=vq-format]').press('Enter')
  assert(await italic.evaluate(button => document.activeElement === button))
  await page.keyboard.press('Space')
  assert.equal(await italic.getAttribute('aria-pressed'), 'false')
}

export async function check(page) {
  await textArea(page, 'C24')
  await suggestions(page)
  await calendar(page)
  await notification(page)
  await textArea(page, 'C36')
  await formatting(page)
}
