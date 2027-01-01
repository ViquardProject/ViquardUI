import assert from 'node:assert/strict'

const controls = ['C03','C05','C06','C08','C11','C12','C24','C25','C26','C28','C30',
  'C32','C33','C35','C36','C42','C43','C44','C45','C67']

async function layout(page,width,size,rtl = false) {
  await page.evaluate(async ({ controls,width,size,rtl }) => {
    document.documentElement.style.fontSize = size + 'px'
    for (const id of controls) {
      const stage = document.querySelector('#' + id + ' .lab-stage')
      stage.dir = rtl ? 'rtl' : 'ltr'
      stage.style.inlineSize = width + 'px'
      stage.style.alignSelf = 'center'
    }
    await document.fonts.ready
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  },{ controls,width,size,rtl })
}

// A local scrollport may be wider inside. It must expose the actual focus
// target, including when a sticky cell sits between the target and the user.
async function reachable(item) {
  const state = await item.evaluate(el => {
    const box = el.getBoundingClientRect()
    const x = box.left + box.width / 2, y = box.top + box.height / 2
    const hit = document.elementFromPoint(x,y)
    return [el === document.activeElement, !!hit && el.contains(hit)]
  })
  assert.deepEqual(state,[true,true],item.toString())
}

async function scaling(page) {
  for (const width of [240,200,160]) {
    await layout(page,width,32)
    const issues = await page.evaluate(({controls,width}) => controls.flatMap(id => {
      const stage = document.querySelector('#' + id + ' .lab-stage')
      const box = stage.getBoundingClientRect()
      if (Math.abs(box.width - width) > 1 || stage.scrollWidth > stage.clientWidth + 1) {
        return [[id,box.width,stage.scrollWidth]]
      }
      return []
    }),{ controls,width })
    assert.deepEqual(issues,[],width + 'px at twice the root font size')
  }
  for (const selector of ['#C24 input[type=password]', '#C25 [role=combobox]', '#C26 [data-local]', '#C44 input[type=number]']) {
    const room = await page.locator(selector).first().evaluate(el => {
      const css = getComputedStyle(el)
      return el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
    })
    assert(room >= 64, selector + ' editing area ' + room)
  }
  const wheels = page.locator('#C42 [role=spinbutton]')
  assert(await wheels.evaluateAll(items => items.length === 2 && items.every(el => el.scrollWidth <= el.clientWidth + 1)))
  const step = page.locator('#C06 .vq-step')
  await step.locator('button').last().click()
  assert.equal(await step.locator('input').inputValue(),'4')
  await page.locator('#C35 [data-down]').first().click()
  assert.equal(await page.locator('#C35 [data-name]').nth(1).innerText(),'前言')
}

async function segments(page) {
  const stage = page.locator('#C08 .lab-stage')
  const items = stage.locator('input')
  const selection = async index => {
    assert(await items.nth(index).isChecked())
    const visible = await items.nth(index).evaluate(el => {
      const viewport = el.closest('.lab-stage').getBoundingClientRect()
      const target = el.getBoundingClientRect()
      const shell = el.closest('[role=radiogroup]').querySelector('.vq-adjust-slide').getBoundingClientRect()
      return target.width >= 44 && target.left >= viewport.left - 1 && target.right <= viewport.right + 1 &&
        Math.abs(shell.left - target.left) < 1 && Math.abs(shell.width - target.width) < 1
    })
    assert(visible,'The active slot and its lens must agree at index ' + index)
  }
  await items.nth(1).press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await selection(3)
  await page.keyboard.press('ArrowRight')
  await selection(0)
  await layout(page,160,16,true)
  await items.last().click()
  await selection(3)
}

async function navigation(page) {
  await layout(page,320,16)
  const path = page.locator('#C11 [data-vq-path]')
  const first = path.locator('button').first()
  await first.focus()
  await layout(page,160,16)
  assert(await first.evaluate(el => el === document.activeElement && el.offsetWidth >= 44))
  const more = page.locator('#C11 [aria-controls=vq-path]')
  await more.focus()
  const remaining = path.locator('button:visible')
  assert.equal(await remaining.count(),1)
  assert((await remaining.boundingBox()).width >= 44)
  await more.press('Enter')
  await page.locator('#vq-path [role=menuitem]').first().click()
  assert.equal(await page.locator('#C11 [aria-current]').innerText(),'资料库')

  await layout(page,160,40)
  const tools = page.locator('#C12 [role=toolbar]')
  await tools.locator('[data-tool=edit]').click()
  assert(await tools.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await page.locator('#C12 input').fill('潮声')
  await tools.locator('[data-tool=more]').click()
  assert.equal(await page.locator('#C12 input').inputValue(),'潮声')
  assert(await page.locator('#C12 input').evaluate(el => el.readOnly))
}

async function files(page) {
  const files = page.locator('#C32 .vq-files')
  const search = files.locator('input[type=search]')
  const sort = files.locator('thead button')
  const divider = files.getByRole('separator')
  for (const [width,size,rtl] of [[240,16,false],[200,16,false],[160,16,true],[160,32,false],[262,32,true]]) {
    await layout(page,width,size,rtl)
    await files.evaluate(el => el.scrollIntoView({ block:'center', behavior:'instant' }))
    assert((await search.boundingBox()).width >= 44)
    await search.fill('手记')
    assert.equal(await files.locator('tbody tr:visible').count(),1)
    await search.press('Escape')
    await divider.press('End')
    assert.equal(await divider.getAttribute('aria-valuenow'),'50')
    for (const index of [2,1,0]) {
      const target = sort.nth(index)
      await target.focus()
      await reachable(target)
      await target.press('Enter')
      assert(await target.evaluate(el => el.closest('th').hasAttribute('aria-sort')))
    }
    await divider.press('Home')
    assert.equal(await divider.getAttribute('aria-valuenow'),'34')
  }
}

async function pages(page) {
  await layout(page,160,16)
  const pager = page.locator('#C33 .vq-page-control')
  const dots = pager.locator('.vq-page-dot')
  const touch = await page.evaluate(() => matchMedia('(pointer:coarse)').matches)
  const widths = await dots.evaluateAll(items => items.map(el => el.getBoundingClientRect().width))
  assert(widths.every(width => width >= (touch ? 44 : 24)))
  await pager.locator('.vq-page-edge').last().click()
  assert.equal(await dots.nth(1).getAttribute('aria-current'),'page')
  await pager.locator('.vq-page-edge').first().click()
  assert.equal(await dots.first().getAttribute('aria-current'),'page')
  await page.locator('#lab-sidebar .lab-directory a[href="#C33"]').evaluate(link => link.click())
  const stage = page.locator('#lab-example #C33 .lab-stage')
  const field = page.locator('#lab-code')
  await field.fill(JSON.stringify({pages:['甲','乙','丙','丁','戊','己','庚','辛'],numbered:false}))
  await stage.evaluate(el => { el.style.inlineSize = '160px' })
  await stage.locator('.vq-page-dot').first().press('End')
  assert.equal(await stage.locator('output').textContent(),'辛')
  await page.waitForFunction(() => {
    const el = document.querySelector('#lab-example #C33 .vq-page-view')
    const rect = el.getBoundingClientRect()
    const items = el.querySelectorAll('.vq-page-dot[aria-current], .vq-page-edge')
    return el.scrollWidth <= el.clientWidth + 1 && [...items].every(item => {
      const target = item.getBoundingClientRect()
      return target.left >= rect.left - 1 && target.right <= rect.right + 1
    })
  })
  await stage.locator('.vq-page-edge').first().click()
  assert.equal(await stage.locator('output').textContent(),'庚')
}

export async function check(page) {
  await page.emulateMedia({reducedMotion:'reduce'})
  await scaling(page)
  await segments(page)
  await navigation(page)
  await files(page)
  await pages(page)
}
