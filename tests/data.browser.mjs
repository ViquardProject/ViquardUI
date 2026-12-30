import assert from 'node:assert/strict'

async function fields(page) {
  const password = page.locator('#C24 #vq-password')
  const toggle = page.locator('#C24 .vq-password button')
  await password.fill('demo-input')
  await password.evaluate(input => input.setSelectionRange(2, 6))
  await toggle.click()
  assert.equal(await password.getAttribute('type'), 'text')
  assert.equal(await password.inputValue(), 'demo-input')
  assert.deepEqual(await password.evaluate(input => [input.selectionStart, input.selectionEnd]), [2, 6])
  await toggle.click()
  assert.equal(await password.getAttribute('type'), 'password')
  await page.locator('#C24 textarea').fill('第一行\n第二行')
  assert.equal(await page.locator('#C24 textarea').inputValue(), '第一行\n第二行')

  const combo = page.locator('#C25 input')
  await combo.focus()
  await combo.press('ArrowDown')
  assert.equal(await combo.getAttribute('aria-activedescendant'), 'vq-cities-0')
  assert.equal(await combo.inputValue(), '')
  await combo.press('Escape')
  assert.equal(await combo.getAttribute('aria-expanded'), 'false')
  await combo.dispatchEvent('compositionstart')
  await combo.press('ArrowDown')
  assert.equal(await combo.getAttribute('aria-expanded'), 'false')
  await combo.dispatchEvent('compositionend')
  await combo.fill('杭')
  await combo.press('ArrowDown')
  await combo.press('Enter')
  assert.equal(await combo.inputValue(), '杭州')
  await page.locator('#C25 select').selectOption('south')
  await combo.click()
  await page.locator('#C25 [role=option]').first().click()
  assert.equal(await combo.inputValue(), '广州')
  await combo.fill('不匹配')
  assert.equal(await page.locator('#C25 output').textContent(), '尚未选择城市')
  assert.equal(await page.locator('#C25 [role=status]').textContent(), '没有匹配的城市')
  const end = page.locator('#C26 input').last()
  const accept = page.locator('#C26 button[type=submit]')
  await end.fill('2028-02-28T11:00')
  await accept.click()
  assert.equal(await end.getAttribute('aria-invalid'), 'true')
  await end.fill('2028-02-29T11:00')
  await accept.click()
  await end.fill('2028-03-05T11:00')
  await page.locator('#C26 button[type=reset]').click()
  assert.equal(await end.inputValue(), '2028-02-29 11:00')
  assert.equal(await end.evaluate(input => new FormData(input.form).get(input.name)), '2028-02-29T11:00')
  assert.equal(await end.evaluate(input => getComputedStyle(input).opacity), '1')
}

async function tasks(page) {
  const upload = page.locator('#C27 input')
  const filename = page.locator('#C27 .vq-data-file span')
  await upload.setInputFiles({ name: 'demo.png', mimeType: 'image/png', buffer: Buffer.from('sample') })
  await upload.setInputFiles({ name: 'demo.txt', mimeType: 'text/plain', buffer: Buffer.from('reject') })
  assert.equal(await filename.textContent(), 'demo.png')
  assert.match(await page.locator('#C27 [role=status]').textContent(), /仅支持/)
  await page.locator('#C27 .vq-row button').first().click()
  assert.equal(await upload.isDisabled(), true)
  await page.locator('#C27 .vq-row button').last().click()
  assert.equal(await upload.isDisabled(), false)
  assert.equal(await filename.textContent(), 'demo.png')

  await page.locator('#C28 .vq-row button').first().click()
  assert.equal(await page.locator('#C28 [aria-busy]').getAttribute('aria-busy'), 'true')
  await page.locator('#C28 .vq-row button').last().click()
  assert.equal(await page.locator('#C28 [aria-busy]').getAttribute('aria-busy'), 'false')
  const status = page.locator('#C29 [role=status]')
  await page.locator('#C29 .vq-data .vq-btn').click()
  assert.match(await status.textContent(), /已移至/)
  // The notice expands around its centre while the button independently
  // compensates for that scale. Let both finish before aiming the pointer.
  const notice = page.locator('#C29 .vq-notice')
  await notice.evaluate(el => Promise.allSettled(el.getAnimations({subtree:true}).map(a => a.finished)))
  const undo = notice.locator('.vq-data-action')
  await undo.click()
  assert.match(await status.textContent(), /已还原/)
  assert(await undo.isHidden())

  const retry = page.locator('#C30 .vq-btn')
  await retry.click()
  await page.locator('#C30 select').selectOption('denied')
  assert.equal(await retry.isDisabled(), true)
  assert.match(await page.locator('#C30 [role=status]').textContent(), /没有权限/)
  await page.locator('#C30 select').selectOption('failed')
  await retry.click()
  await page.locator('#C30 [role=status]').filter({ hasText: '已恢复' }).waitFor()
  assert.equal(await page.locator('#C30 input').inputValue(), '手记')
}

async function rows(page) {
  const choices = page.locator('#C31 input')
  await choices.first().press('ArrowDown')
  assert.equal(await choices.nth(1).isChecked(), true)
  const sort = page.locator('#C32 th[scope=col]').nth(1)
  await sort.locator('button').click()
  assert.equal(await sort.getAttribute('aria-sort'), 'ascending')
  assert.equal(await page.locator('#C32 tbody td').first().textContent(), '3')
  await sort.locator('button').click()
  assert.equal(await page.locator('#C32 tbody td').first().textContent(), '15')
  const column = page.locator('#C32 [role=separator]')
  await column.press('Home')
  assert.equal(await column.getAttribute('aria-valuenow'), '34')
  const links = page.locator('#C33 nav a')
  await links.nth(2).click()
  assert.equal(await links.nth(2).getAttribute('aria-current'), 'page')
  await page.waitForFunction(() => {
    const plate = document.querySelector('#C33 .vq-page-mark').getBoundingClientRect()
    const page = document.querySelector('#C33 [aria-current]').getBoundingClientRect()
    return Math.abs(plate.left - page.left) < 1 && Math.abs(plate.width - page.width) < 1
  })
  await links.nth(3).click()
  assert.equal(await links.last().getAttribute('aria-disabled'), 'true')
  await page.goBack()
  await page.locator('#C33 [aria-current][href="#C33-2"]').waitFor()
  assert.ok(await links.nth(2).evaluate(link => link === document.activeElement))
  await links.nth(1).click()
  assert.equal(await links.first().getAttribute('aria-disabled'), 'true')
}

async function drag(page, source, dx, dy, cancel) {
  // The mid-transition grab has its own deterministic check below.
  await source.evaluate(el=>el.closest('.vq-order')?.getAnimations({subtree:true}).forEach(a=>a.finish()))
  await source.scrollIntoViewIfNeeded()
  const rect = await source.boundingBox()
  assert.ok(rect)
  const x = rect.x + rect.width / 2
  const y = rect.y + rect.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 3 })
  if (dy) {
    await page.waitForFunction(expected => {
      const item = document.querySelector('#C35 [data-dragging] [data-grip]')
      return item && Math.abs(item.getBoundingClientRect().y - expected) < 1
    }, rect.y + dy)
  }
  assert.equal(await source.getAttribute('data-vq-lit'), null)
  if (cancel) await page.keyboard.press('Escape')
  await page.mouse.up()
}

async function interruptReorder(page, grip) {
  const order = page.locator('#C35 .vq-order')
  // Freeze the real click's transition in the same event dispatch. On a busy
  // WebKit host the transition can finish before the next automation command.
  await order.evaluate(list => list.addEventListener('click', () => {
    for (const motion of list.getAnimations({subtree:true})) motion.pause()
  }, {once:true}))
  await order.locator('[data-down]').first().click()
  const crossing = await order.evaluate(list => {
    const items = [...list.querySelectorAll('[data-item]')]
    const animations = list.getAnimations({subtree:true})
    for (const motion of animations) {
      motion.pause()
      motion.currentTime = motion.effect.getTiming().duration * .16
    }
    const [a,b] = items.map(el => el.getBoundingClientRect())
    const hit = document.elementFromPoint(b.x+b.width/2, (a.top+b.top+b.height)/2)
    const backing = getComputedStyle(items[1],'::before')
    const result = {gap:Math.abs(a.top-b.top), front:items[1].contains(hit),
      opacity:backing.opacity, color:backing.backgroundColor}
    for (const motion of animations) motion.currentTime = motion.effect.getTiming().duration * .26
    return {...result,measured:new DOMMatrixReadOnly(getComputedStyle(items[0]).transform).m42}
  })
  const {measured} = crossing
  assert(crossing.gap < 15 && crossing.front && crossing.opacity === '1' &&
    /^rgb\(/.test(crossing.color),JSON.stringify(crossing))
  assert(measured > 1 && measured < 18, 'Grab the moving row while it still has a visible translation')
  const rect = await grip.boundingBox()
  await page.mouse.move(rect.x+20,rect.y+10)
  await page.mouse.down()
  await page.mouse.move(rect.x+20,rect.y+46,{steps:3})
  await page.waitForFunction(y=>{
    const item = document.querySelector('#C35 [data-dragging] [data-grip]')
    return item && Math.abs(item.getBoundingClientRect().y - y) < 1
  },rect.y+36)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await order.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.finish()))
  assert(await order.locator('[data-item]').evaluateAll(items => items.every(item =>
    getComputedStyle(item,'::before').opacity === '0' && getComputedStyle(item).zIndex === '0')))
}

async function arrange(page) {
  const split = page.locator('#C34 [role=separator]')
  await split.press('End')
  assert.equal(await split.getAttribute('aria-valuenow'), '75')
  await split.press('Enter')
  assert.equal(await split.getAttribute('aria-valuenow'), '50')
  await drag(page, split, 35, 0, true)
  assert.equal(await split.getAttribute('aria-valuenow'), '50')
  await drag(page, split, 35, 0, false)
  assert.notEqual(await split.getAttribute('aria-valuenow'), '50')

  const names = page.locator('#C35 [data-name]')
  const grip = page.locator('#C35 [data-grip]').first()
  await page.locator('#C35').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.locator('[data-grade=L1]').evaluate(n=>n.click())
  await interruptReorder(page,grip)
  assert.deepEqual(await names.allTextContents(), ['调研', '前言', '方案'])
  await drag(page, grip, 0, 80, true)
  assert(await page.locator('#C35 [data-item]').evaluateAll(rows => rows.every(row =>
    !row.style.getPropertyValue('--vq-row-shift') && !row.hasAttribute('data-dragging'))))
  assert.deepEqual(await names.allTextContents(), ['调研', '前言', '方案'])
  await drag(page, grip, 0, 80, false)
  assert.deepEqual(await names.allTextContents(), ['前言', '调研', '方案'])
  await drag(page, names.first(), 58, 0, false)
  assert.deepEqual(await names.allTextContents(), ['调研', '前言', '方案'])
  await drag(page, names.nth(1), -58, 0, false)
  assert.deepEqual(await names.allTextContents(), ['前言', '调研', '方案'])
  const editor = page.locator('#C36 textarea')
  const toolbar = page.locator('#C36 [role=toolbar]')
  await editor.fill('保留草稿')
  await toolbar.locator('[data-command=bold]').press('Space')
  assert.equal(await editor.evaluate(el => el.classList.contains('vq-text-bold')), true)
  await toolbar.locator('[data-command=bold]').press('Escape')
  await toolbar.waitFor({ state: 'hidden' })
  assert.equal(await editor.evaluate(el => document.activeElement === el), true)
  await page.locator('#C36 button[aria-controls]').click()
  assert.equal(await editor.inputValue(), '保留草稿')
}

async function sortedFiles(page) {
  const files = page.locator('#C32 .vq-files')
  const search = files.getByRole('searchbox')
  const select = files.getByRole('combobox')
  const shown = files.locator('tbody tr:visible')
  const summary = files.locator('output')
  await select.selectOption({ label:'图集' })
  assert.equal(await shown.count(),2)
  assert.equal(await summary.innerText(),'2 份 · 27 页')
  await files.locator('[data-all-files]').click()
  await select.selectOption('all')
  await files.locator('thead th button').nth(1).click()
  await search.fill('手记')
  assert.equal(await shown.count(),1)
  await shown.locator('button').press('Space')
  assert.equal(await summary.innerText(),'已选 3 份 · 35 页')
  await search.fill('不存在')
  await files.locator('.vq-file-empty button').click()
  assert(await search.evaluate(el=>el===document.activeElement))
  assert.equal(await shown.count(),8)
  assert.equal(await files.locator('[aria-sort]').getAttribute('aria-sort'),'ascending')
  assert.equal(await files.locator('[role=separator]').getAttribute('aria-valuenow'),'34')
  await select.selectOption('selected')
  assert.deepEqual(await shown.locator('td:first-of-type').allTextContents(),['8','12','15'])
  const box = await shown.first().boundingBox()
  await files.locator('[data-density]').click()
  assert((await shown.first().boundingBox()).height < box.height)
  await files.locator('[data-clear]').click()
  assert.equal(await shown.count(),8)
  assert.equal(await summary.innerText(),'8 份 · 64 页')
  await search.fill('影集')
  await search.press('Escape')
  assert.equal(await search.inputValue(),'')
  assert.equal(await shown.count(),8)
}

export async function check(page) {
  await fields(page)
  await tasks(page)
  await rows(page)
  await sortedFiles(page)
  await arrange(page)
}
