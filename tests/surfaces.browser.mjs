import assert from 'node:assert/strict'

const card = (page, n) => page.locator('#C' + n + ' .lab-stage .vq-sf')

async function open(page, id) {
  const root = card(page, id)
  await root.locator('[data-open]').click()
  await root.locator('dialog:modal').waitFor({ state: 'visible' })
  assert.equal(await root.locator('[data-open]').getAttribute('aria-expanded'), 'true')
  return root.locator('dialog')
}

async function closed(page, id) {
  const root = card(page, id)
  await root.locator('dialog').waitFor({ state: 'hidden' })
  await root.locator('[data-open][aria-expanded=false]:focus').waitFor({ state: 'visible' })
  assert.equal(await page.locator('dialog:modal').count(), 0)
}

async function sheets(page) {
  const sheet = await open(page, 50)
  const handle = sheet.locator('[data-drag]')
  await handle.hover()
  const { x, y, width, height } = await handle.boundingBox()
  await page.mouse.down()
  await page.mouse.move(x + width/2, y + height/2 - 78, { steps: 6 })
  await page.mouse.up()
  assert.equal(await handle.getAttribute('aria-expanded'), 'true')
  await handle.press('ArrowDown')
  assert.equal(await handle.getAttribute('aria-expanded'), 'false')
  await page.mouse.click(3, 3)
  await closed(page, 50)

  const actions = await open(page, 51)
  await actions.locator('[data-pick][data-value=copy]').click()
  await closed(page, 51)
  const count = card(page, 51).locator('[data-open] small')
  assert.match(await count.innerText(), /2 份/)
  await page.locator('#C51 .lab-reset').click()
  assert.match(await count.innerText(), /1 份/)

  const commands = await open(page, 52)
  const search = commands.locator('input[type=search]')
  await search.fill('无结果')
  assert(await commands.locator('p[role=status]').isVisible())
  await search.fill('新建')
  await search.press('Enter')
  await closed(page, 52)
  assert.equal(await card(page, 52).locator('[data-report]').innerText(), '新相册 2')

  const share = await open(page, 53)
  assert.match(await share.locator('textarea').inputValue(), /白帆码头/)
  await share.locator('[data-close]').click()
  await closed(page, 53)
}

async function inline(page) {
  const messages = card(page, 54)
  await messages.locator('summary').first().click()
  await messages.locator('details[data-read]').first().waitFor()
  assert.equal(await messages.locator('output').innerText(), '2')
  await messages.locator('button[data-read]').click()
  assert.equal(await messages.locator('output').innerText(), '0')

  const wizard = card(page, 55)
  await wizard.getByText('山间小径', { exact: true }).click()
  for (let i = 0; i < 3; i++) await wizard.locator('[data-next]').click()
  assert.match(await wizard.locator('section:visible p').textContent(), /山间小径/)
  await wizard.locator('[data-next]').click()
  assert(await wizard.locator('[data-prev]').isDisabled())

  const slides = card(page, 56)
  await slides.locator('[data-ahead]').click()
  assert(await slides.locator('[data-ahead]:focus').isVisible())
  assert.match(await slides.locator('output span:visible').innerText(), /晴湾/)
  await page.keyboard.press('ArrowRight')
  assert.match(await slides.locator('output span:visible').innerText(), /晚霞/)

  const dial = card(page, 57)
  await dial.locator('[data-trigger]').click()
  const choice = dial.locator('[data-quick] button').first()
  await choice.click()
  assert(await choice.evaluate(button=>button===document.activeElement))
  assert.equal(await choice.getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Escape')
  assert(await dial.locator('[data-trigger][aria-expanded=false]:focus').isVisible())

  const dock = card(page, 58)
  await dock.locator('[role=toolbar] button').first().press('ArrowRight')
  assert(await dock.locator('button[aria-pressed=true]:focus').isVisible())
  assert.match(await dock.locator('[data-pages] div:visible').innerText(), /地点/)
}

async function media(page) {
  const viewer = await open(page, 59)
  await viewer.locator('[data-in]').click()
  assert.equal(await viewer.locator('output').innerText(), '150%')
  await viewer.locator('[data-fit]').click()
  assert.equal(await viewer.locator('output').innerText(), '100%')
  await page.keyboard.press('Escape')
  await closed(page, 59)

  const rows = card(page, 60)
  await rows.locator('summary').nth(1).click()
  await rows.locator('details[open]').first().locator('summary').getByText('建议时段').waitFor()
  assert.equal(await rows.locator('details[open]').count(), 1)

  const inspector = await open(page, 61)
  await inspector.locator('input[type=text]').fill('海风')
  await inspector.locator('[data-apply]').click()
  await closed(page, 61)
  await open(page, 61)
  await inspector.locator('input[type=text]').fill('未应用')
  await page.keyboard.press('Escape')
  await closed(page, 61)
  assert.equal(await card(page, 61).locator('[data-open] span').innerText(), '海风')
}

export async function check(page) {
  for (let id = 50; id <= 61; id++) {
    assert(await card(page, id).locator('.vq-crystal[data-glass]:visible').count(), 'C' + id)
  }
  await sheets(page)
  await inline(page)
  await media(page)
}
