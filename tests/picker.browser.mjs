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

async function hiddenOptions(page, trigger, menu) {
  const field = page.locator('#vq-region')
  const rows = menu.getByRole('menuitemradio')
  const submitted = () => field.evaluate(el => [el.selectedIndex, new FormData(el.form).get(el.name)])
  await field.evaluate(el => {
    const form = document.createElement('form')
    form.id = 'picker-owner'
    el.parentElement.before(form)
    el.setAttribute('form', form.id)
    el.name = 'region'
    el.innerHTML = '<option value="east" selected>华东</option><option value="south" hidden>华南</option>' +
      '<optgroup hidden label="其他"><option value="north">华北</option></optgroup>' +
      '<optgroup disabled label="不可选"><option>停用</option></optgroup><option value="southwest">西南</option>'
  })
  await trigger.press('ArrowDown')
  assert.deepEqual(await rows.allTextContents(), ['华东','停用','西南'])
  assert(await rows.nth(1).isDisabled())
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.deepEqual(await submitted(), [4,'southwest'])
  await field.evaluate(el => el.form.reset())
  assert.deepEqual(await submitted(), [0,'east'])
  assert.equal((await trigger.textContent()).trim(), '华东')

  // Reuse the same number of menu slots with different native option indices.
  await field.evaluate(el => {
    el.options[1].hidden = false
    el.options[4].hidden = true
  })
  await trigger.press('Enter')
  assert.deepEqual(await rows.allTextContents(), ['华东','华南','停用'])
  await rows.nth(1).click()
  assert.deepEqual(await submitted(), [1,'south'])
  await trigger.press('Enter')
  await field.evaluate(el => { el.options[1].hidden = true })
  await menu.waitFor({state:'hidden'})
  assert(await trigger.evaluate(el => document.activeElement === el))
  assert.deepEqual(await submitted(), [1,'south'], 'Hiding the current option must not synthesize a choice')
  assert.equal((await trigger.textContent()).trim(), '华南')

  await field.evaluate(el => { el.querySelector('optgroup').hidden = false })
  await trigger.press('Enter')
  // A focus handler can hide a group during the very click that would select it.
  await trigger.evaluate(el => el.addEventListener('focus', () => {
    document.querySelector('#vq-region optgroup').hidden = true
  }, { once:true }))
  await rows.nth(1).evaluate(el => el.click())
  assert.deepEqual(await submitted(), [1,'south'])
  await trigger.press('Enter')
  await menu.evaluate(node => {
    const field = document.querySelector('#vq-region')
    field.options[0].replaceWith(new Option('替换项', 'north'))
    node.querySelector('[role=menuitemradio]').click()
  })
  assert.deepEqual(await submitted(), [1,'south'], 'A stale row must never commit its replacement')

  await field.evaluate(el => { el.innerHTML = '<option value="east" hidden selected>占位</option>' })
  await trigger.press('Enter')
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  await field.evaluate(el => el.add(new Option('华东', 'east')))
  await trigger.press('Enter')
  assert.deepEqual(await rows.allTextContents(), ['华东'])
  await page.keyboard.press('Enter')
  assert.deepEqual(await submitted(), [1,'east'], 'Duplicate values retain distinct option identities')
}

async function compact(page, trigger, menu) {
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled:true })
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.setViewportSize({width:320,height:480})
    await page.locator('#vq-region').evaluate(el => {
      el.replaceChildren(...Array.from({length:12}, (_,i) => new Option('地区'+i, String(i), false, i===11)))
      el.dispatchEvent(new Event('change', {bubbles:true}))
    })
    await trigger.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
    await trigger.click()
    const item = menu.locator('[aria-checked=true]')
    assert.equal(await item.textContent(),'地区11')
    const hit = await item.evaluate(el => {
      const r = el.getBoundingClientRect(), list = el.parentElement
      const port = list.getBoundingClientRect()
      return [document.activeElement===el, list.scrollHeight>list.clientHeight, r.top>=port.top,
        r.bottom<=port.bottom, el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))]
    })
    assert.deepEqual(hit,[true,true,true,true,true],'打开长菜单时已选项必须在可触摸区域内')
    await page.keyboard.press('Escape')
  } finally {
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled:false })
    await cdp.detach()
  }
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
  await hiddenOptions(page, region, menu)
  if (page.context().browser().browserType().name()==='chromium') await compact(page, region, menu)
}
