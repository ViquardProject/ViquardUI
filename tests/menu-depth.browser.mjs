import assert from 'node:assert/strict'

const focused = locator => locator.evaluate(el => document.activeElement === el)

async function keyboard(page, card, rtl) {
  await card.evaluate((node, dir) => { node.dir = dir }, rtl ? 'rtl' : 'ltr')
  const enter = rtl ? 'ArrowLeft' : 'ArrowRight'
  const back = rtl ? 'ArrowRight' : 'ArrowLeft'
  const trigger = card.locator('[aria-haspopup]')
  const panel = card.locator('[role=menu]')
  const move = panel.locator('[data-branch="move"]:not([data-back])')
  const archive = panel.locator('[data-branch="archive"]')
  await trigger.press('ArrowUp')
  assert(await focused(move), 'opening with Up starts at the last command')
  if (await page.evaluate(() => matchMedia('(pointer:fine)').matches)) {
    assert.equal(await move.evaluate(el=>el.offsetHeight),24)
  }
  await page.keyboard.press(enter)
  assert(await focused(panel.locator('[data-value="收件箱"]')))
  await page.keyboard.press('End')
  assert(await focused(archive))
  await page.keyboard.press(enter)
  assert.equal(await panel.getAttribute('aria-label'), '归档')
  assert.equal(await panel.locator('[role=menuitem]:visible').count(), 4)
  assert(await focused(panel.locator('[data-value="归档 / 今年"]')))
  await page.keyboard.press('Escape')
  assert(await focused(archive), 'Escape restores the parent branch')
  await page.keyboard.press(back)
  assert(await focused(move), 'back restores the original branch')
  await page.keyboard.press('Escape')
  assert(await panel.isHidden())
  assert(await focused(trigger))
}

async function bounds(page, menu) {
  const { x, y, width, height } = await menu.boundingBox()
  const viewport = page.viewportSize()
  assert(x >= 7 && y >= 7)
  assert(x + width <= viewport.width - 7 && y + height <= viewport.height - 7)
}

async function pointer(page, card, tier) {
  await page.locator('[data-grade=' + tier + ']').evaluate(n => n.click())
  const trigger = card.locator('[aria-haspopup]')
  const panel = card.locator('[role=menu]')
  await trigger.click()
  if (await page.evaluate(() => matchMedia('(pointer:fine)').matches)) {
    assert.equal(await panel.evaluate(el=>el.offsetHeight),58,'The narrow desktop keeps two compact rows')
  }
  await panel.getByRole('menuitem', { name: '移动到', exact: true }).click()
  await panel.getByRole('menuitem', { name: '归档', exact: true }).click()
  await bounds(page, panel)
  await panel.locator('[data-back]:visible').click()
  assert(await focused(panel.locator('[data-branch="archive"]')))
  await panel.locator('[data-branch="archive"]').click()
  const command = panel.getByRole('menuitem', { name: '去年', exact: true })
  if (tier === 'L0') {
    // Measure the resting row after the submenu entrance.
    await command.click({trial:true})
    const box = await command.boundingBox()
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x + 30,y,{steps:4})
    // A drag still suppresses the click. The base panel now follows the
    // pointer and recoils before its commands reach their resting boxes.
    await page.waitForFunction(()=>parseFloat(document.querySelector('#C19 [role=menu]').style.translate)>0)
    const pulled = await command.boundingBox()
    assert(pulled.x > box.x && pulled.x < box.x + 30)
    await page.mouse.up()
    assert(await command.isVisible(), 'A base-tier drag must not run the menu command')
    await page.waitForFunction(()=>{
      const {translate,scale} = document.querySelector('#C19 [role=menu]').style
      return !translate && !scale
    })
    assert.deepEqual(await command.boundingBox(),box)
  }
  await command.click()
  assert(await panel.isHidden())
  assert(await focused(trigger))
  assert.match(await card.locator('output').innerText(), /归档 \/ 去年/)
  assert.equal(await panel.locator('[aria-current="location"]').getAttribute('data-value'), '归档 / 去年')
  await trigger.click()
  assert.equal(await panel.getAttribute('aria-label'), '文件操作')
  assert.equal(await panel.locator('[role=menuitem]:visible').count(), 2)
  await page.keyboard.press('Escape')
  await page.locator('.vq-menu-outline').waitFor({ state: 'detached' })
}

async function desktop(page, card) {
  if (!await page.evaluate(() => matchMedia('(pointer:fine)').matches)) return
  await page.locator('[data-grade=L1]').evaluate(el => el.click())
  const trigger = card.locator('.vq-menu-source')
  const panel = card.locator('#vq-file')
  const columns = panel.locator('.vq-menu-column')
  await trigger.click()
  await panel.locator('[data-branch=move]:visible').hover()
  await columns.first().waitFor()
  await panel.locator('[data-branch=archive]:visible').hover()
  await columns.nth(1).waitFor()
  const boxes = await Promise.all([panel, columns.first(), columns.nth(1)].map(el => el.boundingBox()))
  assert(boxes.every(box => box.x >= 7 && box.x + box.width <= page.viewportSize().width - 7))
  assert(Math.abs(boxes[0].x - boxes[1].x) > 120)
  for (const [i,branch] of ['move','archive'].entries()) {
    const item = await panel.locator('[data-branch='+branch+']:visible').boundingBox()
    assert(Math.abs(item.y - boxes[i+1].y - 5) < 1,'Child first row must align with its parent')
  }
  const curves = await panel.evaluate(root => [root, ...root.querySelectorAll('.vq-menu-column')].map(el => {
    const css = getComputedStyle(el)
    const row = getComputedStyle(el.querySelector(':scope > button:not([hidden])'))
    return [parseFloat(css.borderTopLeftRadius), parseFloat(row.borderTopLeftRadius),
      parseFloat(css.paddingLeft) + parseFloat(css.borderLeftWidth)]
  }))
  for (const [outer, inner, gap] of curves) {
    assert.equal(outer, 14)
    assert.equal(inner + gap, outer)
  }
  const budget = await panel.evaluate(root => [root, ...root.querySelectorAll('.vq-menu-column')].reduce((area, el) => {
    const css = getComputedStyle(el)
    const r = Number(/blur\(([0-9.]+)/.exec(css.backdropFilter || css.webkitBackdropFilter)?.[1] || 0)
    const rim = getComputedStyle(el,'::before')
    const strip = rim.content === 'none' ? 0 : Number(/blur\(([0-9.]+)/.exec(rim.backdropFilter || rim.webkitBackdropFilter)?.[1] || 0)
    if (r && strip) throw new Error('Duplicate sampling on a menu column')
    const radius = r || strip
    const height = strip ? parseFloat(rim.height) : el.offsetHeight
    return area + (radius ? (el.offsetWidth + radius * 6) * (height + radius * 6) * devicePixelRatio ** 2 : 0)
  }, 0))
  assert(budget <= 96000)
  await page.keyboard.press('Escape')
  assert.equal(await columns.count(), 1)
  assert(await focused(panel.locator('[data-branch=archive]')))
  await panel.locator('[data-branch=archive]').click()
  await panel.getByRole('menuitem', { name: '往年' }).click()
  assert(await panel.isHidden())
  await trigger.click()
  await panel.locator('[data-branch=move]:visible').click()
  await panel.locator('[data-branch=archive]:visible').click()
  await checkSideDismissal(panel)
  assert.match(await card.locator('output').innerText(), /归档 \/ 往年/)
  const after = page.locator('.vq-menu-after')
  await trigger.click()
  assert.equal(await after.count(), 0)
  await page.mouse.click(4, 4)
  assert(await panel.isHidden())
  await after.first().waitFor({ state: 'detached' })
}

async function groups(page) {
  if (!await page.evaluate(()=>matchMedia('(pointer:fine)').matches)) return
  const panel=page.locator('#vq-file')
  // Try a plain text menu, including an inactive command in the second group.
  await panel.evaluate(menu=>{
    menu.replaceChildren()
    for (const [i,label] of ['Edit','Annotate','Back','Forward','Reload','Inspect'].entries()) {
      const row=document.createElement('button')
      row.type='button'
      row.textContent=label
      row.setAttribute('role','menuitem')
      row.disabled=i===3
      if (i===2 || i===5) row.dataset.section=''
      menu.append(row)
    }
  })
  await page.locator('#C19 .vq-menu-source').press('ArrowDown')
  const columns = await panel.evaluate(el=>[...el.children].filter(row=>row.matches('button')).map(row=>{
    const css = getComputedStyle(row)
    return [row.offsetTop, row.offsetLeft+parseFloat(css.paddingInlineStart),row.offsetHeight,parseFloat(css.fontSize)]
  }))
  assert.deepEqual(columns,[5,29,64,88,112,147].map(top=>[top,16,24,13]))
  assert.equal(await panel.evaluate(el=>el.offsetHeight),176)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  assert(await focused(panel.getByRole('menuitem',{name:'Reload'})),'Disabled commands stay in place and are skipped')
  await page.keyboard.press('Escape')
}

async function checkSideDismissal(panel) {
  const report = await panel.evaluate(async root => {
    await Promise.all(root.getAnimations({ subtree: true }).map(a => a.finished))
    const year = root.querySelector('[data-value$="往年"]')
    year.focus()
    year.click()
    const layers = [...document.querySelectorAll('.vq-menu-after[data-depart=side]')]
    return layers.map(el => {
      const animation = el.getAnimations()[0]
      const samples = [19,36].map(ms => {
        animation.currentTime = ms
        return Number(getComputedStyle(el).opacity)
      })
      animation.finish()
      return { selected: el.querySelector('[data-parent],[data-lit]')?.textContent.trim(), samples,
        inert: el.inert && !el.querySelector('button,[id]') }
    })
  })
  assert.deepEqual(report, [
    { selected: '归档', samples: [1,0], inert: true },
    { selected: '往年', samples: [1,0], inert: true },
  ])
}

async function release(card) {
  const report = await card.evaluate(async el => {
    const panel = el.querySelector('#vq-file')
    const trigger = el.querySelector('.vq-menu-source')
    const open = () => trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    open()
    await Promise.all(panel.getAnimations({ subtree: true }).map(a => a.finished))
    panel.querySelector('[data-value=star]').click()
    const leaving = document.querySelector('.vq-menu-after')
    const info = { inert: leaving?.hasAttribute('inert'), text: leaving?.textContent, buttons: leaving?.querySelectorAll('button').length,
      hidden: panel.hidden, focus: document.activeElement === trigger }
    open()
    return { ...info, old: leaving?.isConnected, reopened: !panel.hidden }
  })
  assert(report.inert && report.hidden && report.focus && report.reopened && !report.old)
  assert.match(report.text, /标星/)
  assert.equal(report.buttons, 0)
}

async function touch(browser, url) {
  if (browser.browserType().name() === 'firefox') return
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 844, height: 490 } })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    await page.goto(url)
    await page.waitForSelector('html[data-ready=true]')
    const card = page.locator('#C19')
    const trigger = card.locator('.vq-menu-source')
    await trigger.tap()
    const menu = card.locator('#vq-file')
    await menu.locator('[data-branch=move]:visible').tap()
    const parent = menu.locator('.vq-parent-preview')
    assert.match(await parent.innerText(), /标星/)
    assert(await parent.evaluate(el => el.inert && el.getAttribute('aria-hidden') === 'true'))
    await menu.locator('[data-branch=archive]:visible').tap()
    assert.match(await parent.innerText(), /标星[\s\S]+移动到[\s\S]+收件箱[\s\S]+随笔/)
    assert.equal(await parent.locator('button, [id], [role=menuitem]').count(), 0)
    assert.equal(await parent.locator('.vq-parent-page').count(), 2)
    const year = menu.getByRole('menuitem', { name: '今年' })
    assert.equal(await year.locator('svg').isVisible(), false)
    assert.equal(await menu.locator('.vq-menu-column').count(), 0)
    await menu.locator('[data-back]:visible').tap()
    assert(await focused(menu.locator('[data-branch=archive]')))
    assert.match(await parent.innerText(), /标星/)
    await menu.getByRole('menuitem', { name: '旅行' }).tap()
    assert.match(await card.locator('output').innerText(), /旅行/)
    assert(await focused(trigger))
    await page.locator('.vq-menu-after').first().waitFor({ state: 'detached' })
  } finally {
    await context.close()
  }
}

export async function check(page) {
  await touch(page.context().browser(), page.url())
  const card = page.locator('#C19')
  await keyboard(page, card, true)
  await keyboard(page, card, false)
  await desktop(page, card)
  await page.setViewportSize({ width: 320, height: 490 })
  for (const tier of ['L0', 'L1', 'L2']) await pointer(page, card, tier)
  await page.locator('[data-grade=L1]').evaluate(el => el.click())
  await release(card)
  await page.keyboard.press('Escape')
  await card.locator('.vq-row').click({ button: 'right', position: { x: 12, y: 12 } })
  const panel = card.locator('[role=menu]')
  await panel.waitFor()
  await bounds(page, panel)
  await panel.locator('[data-branch="move"]:visible').click()
  await page.keyboard.press('Tab')
  assert(await panel.isHidden())
  await page.locator('.vq-menu-outline').waitFor({ state: 'detached' })
  await groups(page)
}
