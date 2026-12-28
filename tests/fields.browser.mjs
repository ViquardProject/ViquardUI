import assert from 'node:assert/strict'

const payload = root => root.locator('[data-vf-value]').inputValue()
const byName = (root, name) => root.getByRole('radio', { name, exact: true })

async function entry(card) {
  const code = (await card(38)).locator('input')
  await code.fill('１２-3a4 56 7')
  assert.equal(await code.inputValue(), '123456')
  await code.press('Backspace')
  assert.equal(await code.inputValue(), '12345')

  const tags = await card(39)
  const field = tags.locator('.vf-tags input')
  await field.fill('海岸、灵感，春天')
  await field.press('Enter')
  assert.deepEqual(JSON.parse(await payload(tags)), ['灵感','已归档','海岸','春天'])
  await field.press('Backspace')
  await tags.getByRole('button', { name:'移除标签 海岸' }).click()
  assert.deepEqual(JSON.parse(await payload(tags)), ['灵感','已归档'])

  const rating = await card(40)
  await byName(rating, '4 星').press('ArrowRight')
  assert.equal(await payload(rating), '5')
  await byName(rating, '5 星').press('Home')
  assert.equal(await payload(rating), '1')

  const colors = await card(41)
  const hex = colors.locator('[aria-label="十六进制色值"]')
  await byName(colors, '#FF912E').click()
  assert.equal(await hex.inputValue(), '#FF912E')
  await hex.fill('abcd')
  await hex.press('Enter')
  assert.equal(await hex.getAttribute('aria-invalid'), 'true')
  assert.equal(await payload(colors), '#ff912e')
  await hex.fill('123adF')
  await hex.press('Enter')
  assert.equal(await payload(colors), '#123adf')
  assert.equal(await hex.inputValue(), '#123ADF')
}

async function measure(page, card) {
  const wheel = await card(42)
  const minutes = wheel.getByRole('spinbutton',{ name:'分钟' })
  await minutes.press('End')
  assert.equal(await payload(wheel), '09:55')
  await minutes.press('ArrowDown')
  assert.equal(await payload(wheel), '09:00')
  const { x, y, width, height } = await minutes.boundingBox()
  await page.mouse.move(x+width/2,y+height/2)
  await page.mouse.down()
  await page.mouse.move(x+width/2,y+height/6,{ steps:6 })
  assert.equal(await payload(wheel), '09:00')
  await page.mouse.up()
  assert.equal(await payload(wheel), '09:05')

  const filter = await card(43)
  await filter.getByRole('button',{ name:'音频' }).click()
  assert.deepEqual(JSON.parse(await payload(filter)), ['照片','视频','音频'])
  await filter.locator('[data-clear-filters]').click()
  assert.equal(await payload(filter), '[]')

  const unit = await card(44)
  const amount = unit.locator('input[type=number]')
  const trigger = unit.getByRole('button', { name:/单位/ })
  const menu = page.locator('#C44 [role=menu]')
  await trigger.click()
  await menu.waitFor({ state:'visible' })
  assert.equal(await menu.getAttribute('data-vq-pane'), '1')
  await menu.getByRole('menuitemradio', { name:'米', exact:true }).click()
  await menu.waitFor({ state:'hidden' })
  assert.equal(await unit.locator('select').inputValue(), '1')
  assert.equal(await amount.inputValue(), '2500')
  await amount.fill('4000')
  await unit.locator('select').selectOption('2')
  assert.equal(await trigger.getAttribute('aria-label'), '单位，英里')
  await trigger.press('ArrowDown')
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  await menu.waitFor({ state:'hidden' })
  assert(await trigger.evaluate(el=>el===document.activeElement))
  assert.equal(await amount.inputValue(), '4')
  assert.equal(await payload(unit), '4000')
}

async function choices(card) {
  const transfer = await card(45)
  await transfer.getByRole('button',{ name:'加入相册' }).click()
  assert.deepEqual(JSON.parse(await payload(transfer)), ['相册','文件','日历','地图'])
  await transfer.locator('[data-vf-side="0"]').click()
  assert.equal(JSON.parse(await payload(transfer)).length, 6)
  await transfer.locator('[data-vf-side="1"]').click()
  assert.equal(await payload(transfer), '[]')

  const slots = await card(46)
  assert(await byName(slots, '10:30').isDisabled())
  await byName(slots, '09:00').press('ArrowRight')
  assert.equal(await payload(slots), '今天 13:00')
  await byName(slots, '16:00').click()
  await byName(slots, '明天').click()
  assert.equal(await payload(slots), '')

  const members = await card(47)
  await members.getByRole('button',{ name:'上一位成员' }).click()
  assert.equal(await payload(members), '许言')
  await byName(members, '许言').press('ArrowRight')
  assert.equal(await payload(members), '林夏')

  const address = await card(48)
  for (const text of ['广东省','深圳市','福田区']) await byName(address, text).click()
  assert.deepEqual(JSON.parse(await payload(address)), ['广东省','深圳市','福田区'])
  await byName(address, '江苏省').click()
  assert.deepEqual(JSON.parse(await payload(address)), ['江苏省','南京市','鼓楼区'])

  const password = await card(49)
  const input = password.locator('input')
  await input.fill('ThisIsDemoOnly!42')
  assert.equal(await password.getByRole('meter').getAttribute('aria-valuenow'), '4')
  await password.locator('button').click()
  assert.equal(await input.getAttribute('type'), 'text')
  await input.fill('')
}

export async function check(page) {
  const card = async i => {
    const panel = page.locator('#C'+i+' .vq-vf.vq-crystal[data-glass=panel]')
    await panel.evaluate(el=>el.scrollIntoView({ block:'center', behavior:'instant' }))
    return panel
  }
  await entry(card)
  await measure(page, card)
  await choices(card)
}
