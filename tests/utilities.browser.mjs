import assert from 'node:assert/strict'

async function repeat(page) {
  const form = page.locator('#C74 form')
  const values = () => form.evaluate(el => Array.from(new FormData(el).values()))
  assert.deepEqual(await values(), ['MO','WE','FR','RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'])
  await form.getByRole('button',{name:'周末'}).click()
  assert.deepEqual(await values(), ['SA','SU','RRULE:FREQ=WEEKLY;BYDAY=SA,SU'])
  await form.locator('input[value=SA]').press('Space')
  await form.locator('input[value=SU]').press('Space')
  assert.deepEqual(await values(), [])
  assert.match(await form.locator('output').innerText(), /不重复/)
  await form.evaluate(el => el.reset())
  assert.equal((await values()).length,4)
  await form.locator('input[value=MO]').evaluate(el=>{el.disabled=true})
  assert.deepEqual(await values(), ['WE','FR','RRULE:FREQ=WEEKLY;BYDAY=WE,FR'])
  await page.locator('#C74 .lab-reset').click()
}

async function contrast(page) {
  const card = page.locator('#C73')
  const ink = card.locator('input[type=color]').first()
  const bg = card.locator('input[type=color]').last()
  const result = card.locator('output')
  const ratio = await result.textContent()
  const initial = await ink.inputValue()
  const exchange = card.locator('.lab-contrast-pair > button')
  await exchange.click()
  assert.equal(await bg.inputValue(),initial)
  assert.equal(await result.textContent(),ratio)
  await card.locator('.lab-contrast-result button').click()
  assert.equal(await ink.inputValue(),'#ffffff')
  await contrastReset(card,ratio)
  await card.locator('.lab-reset').click()
  assert.equal(await ink.inputValue(),initial)
  const tip = page.locator('.vq-quick-hint')
  await exchange.hover()
  await tip.waitFor()
  assert.equal(await tip.innerText(),'交换颜色')
  await page.keyboard.press('Escape')
  assert(await tip.isHidden())
  await exchange.focus()
  // macOS WebKit skips buttons unless full keyboard navigation is requested.
  const tab = process.platform === 'darwin' && page.context().browser().browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.keyboard.press(tab)
  await page.keyboard.press('Shift+'+tab)
  assert(await exchange.evaluate(el => el === document.activeElement && el.matches(':focus-visible')))
  await tip.waitFor()
  assert.equal(await tip.innerText(),'交换颜色')
  await page.keyboard.press('Escape')
  assert(await tip.isHidden())
}

async function contrastReset(card, initial) {
  const form = card.locator('form')
  const values = () => form.evaluate(el => Object.fromEntries(new FormData(el)))
  assert.deepEqual(await values(),{text:'#ffffff',background:'#126383'})
  const changed = await form.locator('output').textContent()
  assert.notEqual(changed,initial)
  await form.evaluate(el=>{
    const button = document.createElement('button')
    button.type = 'reset'
    button.textContent = '重置配色'
    el.append(button)
    el.addEventListener('reset',e=>e.preventDefault(),{once:true})
  })
  const reset = form.locator('button[type=reset]')
  await reset.click()
  assert.equal(await form.locator('output').textContent(),changed)
  await reset.click()
  assert.deepEqual(await values(),{text:'#126383',background:'#e0f2f5'})
  await form.page().waitForFunction(value=>document.querySelector('#C73 output').textContent===value,initial)
  assert.match(await form.locator('.vq-color').first().textContent(),/#126383/)
}

async function examples(page) {
  const chips = page.locator('#C02')
  await chips.locator('[aria-pressed]').nth(1).click()
  assert.match(await chips.locator('output').textContent(),/1 份文档 · 导出规范/)
  await chips.locator('[aria-pressed]').nth(2).click()
  assert.match(await chips.locator('output').textContent(),/没有/)
  await chips.locator('[data-remove]').last().click()
  assert.match(await chips.locator('output').textContent(),/导出规范/)
  await page.locator('#C08 .vq-adjust-slot').first().click()
  await page.waitForFunction(()=>document.querySelector('#C08 output').textContent.includes('今天导入 9 张'))
  const area = page.locator('#C36 textarea')
  await area.press('Control+b')
  assert.equal(await page.locator('#C36 [data-command=bold]').getAttribute('aria-pressed'),'true')
  assert(await area.evaluate(el=>el===document.activeElement))
}

async function paletteHints(page) {
  const first = page.locator('#C73 .vq-color-field').first()
  await first.locator('.vq-color').click()
  const panel = first.locator('.vq-palette')
  await panel.evaluate(el => Promise.allSettled(el.getAnimations().map(a=>a.finished)))
  await panel.locator('[data-channel=h]').press('Tab')
  const tip = page.locator('.vq-quick-hint')
  await tip.waitFor()
  assert.match(await tip.innerText(),/饱和度/)
  const hint = await tip.boundingBox(), box = await panel.boundingBox()
  assert(hint.x >= box.x+box.width || hint.x+hint.width <= box.x ||
    hint.y >= box.y+box.height || hint.y+hint.height <= box.y)
  await panel.locator('[data-hue="#be39ab"]').click()
  assert.equal(await first.locator('input[type=color]').inputValue(),'#be39ab')
  await page.keyboard.press('Escape')
  await tip.waitFor({state:'hidden'})
}

async function browse(page) {
  const crumbs = page.locator('#C11')
  await crumbs.locator('[aria-label="返回上级"]').click()
  await crumbs.locator('.lab-subfolder').press('Enter')
  assert.equal(await crumbs.locator('[aria-current]').textContent(),'导航')
  assert(await crumbs.locator('[aria-label="返回上级"]').evaluate(el => el===document.activeElement))
  const search = page.locator('#C15')
  await search.locator('.lab-find button').last().click()
  assert.equal(await search.locator('output').innerText(),'动态原型')
  await search.locator('input').press('Escape')
  assert.equal(await search.locator('output').textContent(),'')
  assert(await search.locator('.lab-find').isVisible())
}

export async function check(page) {
  await browse(page)
  await examples(page)
  await contrast(page)
  await paletteHints(page)
  await repeat(page)
}
