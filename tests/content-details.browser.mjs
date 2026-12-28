import assert from 'node:assert/strict'

const card = (page, id) => page.locator('#C' + id + ' .lab-stage')

async function actions(page) {
  const file = card(page, 51)
  const archive = file.locator('[data-value=archive]')
  for (const [label, state] of [['归档','已归档'],['移回资料库','在资料库中']]) {
    await file.locator('[data-open]').click()
    assert.equal((await archive.textContent()).trim(), label)
    await archive.click()
    await file.locator('dialog').waitFor({state:'hidden'})
    assert.equal(await file.locator('[data-report]').textContent(), state)
  }
  const finder = card(page, 52)
  await finder.locator('[data-open]').press('Control+k')
  const search = finder.locator('input[type=search]')
  await search.fill('重命名')
  assert.equal(await finder.locator('[data-pick]:visible').count(), 1)
  await finder.locator('[data-clear-search]').click()
  assert.equal(await search.inputValue(), '')
  assert.equal(await finder.locator('[data-pick]:visible').count(), 4)
  await search.fill('无结果')
  await search.press('Escape')
  assert.equal(await search.inputValue(), '')
  assert(await finder.locator('dialog').isVisible())
  await search.press('Escape')
  await finder.locator('dialog').waitFor({state:'hidden'})
}

async function notifications(page) {
  const events = await card(page, 54).evaluate(async root => {
    const events = []
    root.addEventListener('vq-surface-change', e => events.push([e.detail.action, e.detail.value]))
    const row = root.querySelector('details')
    for (let i = 0; i < 3; i++) {
      const settled = new Promise(resolve => row.addEventListener('toggle', resolve, {once:true}))
      row.querySelector('summary').click()
      await settled
    }
    root.querySelector('button[data-read]').click()
    return events
  })
  assert.deepEqual(events, [['read','林澈分享了相册'],['read-all','2']])
}

async function choices(page) {
  const wizard = card(page, 55)
  await wizard.locator('[data-choice]').first().press('ArrowRight')
  await wizard.locator('[data-next]').click()
  await wizard.locator('[data-prev]').click()
  const choice = wizard.locator('[data-choice]:focus')
  assert.equal(await choice.textContent(), '山间小径')
  assert.equal(await choice.getAttribute('aria-pressed'), 'true')
  const art = await page.locator('#C53 .vq-sf-postcard img, #C56 img, #C57 img, #C58 img, #C59 .vq-sf-postcard img')
    .evaluateAll(async images => {
      await Promise.all(images.map(img => img.decode()))
      return new Set(images.map(img => img.src)).size
    })
  assert.equal(art, 7, 'Each artwork should show a distinct place or viewpoint')
  const dial = card(page, 57)
  await dial.locator('[data-trigger]').click()
  await dial.locator('[data-quick] button').first().click()
  assert.equal(await dial.locator('output').textContent(), '收藏')
  const inspector = card(page, 61)
  await inspector.locator('[data-open]').click()
  await inspector.locator('input[type=text]').fill('一月的海')
  await inspector.locator('[data-apply]').click()
  await inspector.locator('dialog').waitFor({state:'hidden'})
  assert.equal(await inspector.locator('[data-vq-surface]').getAttribute('aria-label'), '一月的海')
}

async function directory(page) {
  const timeline = card(page, 64)
  await timeline.locator('.vq-collection').evaluate(node => {node.style.width = '10em'})
  await timeline.locator('[data-item]').first().press('ArrowDown')
  assert.match(await timeline.locator('output').textContent(), /分拣中心/)
  const tree = card(page, 65)
  const search = tree.locator('input')
  await search.fill('开发')
  await search.press('ArrowDown')
  assert.equal(await tree.locator('button:focus').textContent(), '示例代码')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await tree.locator('summary:focus').textContent(), '开发')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await tree.locator('output').textContent(), '开发 / 发布记录')
  await page.keyboard.press('Escape')
  assert.equal(await search.inputValue(), '')
  assert(await search.evaluate(node => node === document.activeElement))
  assert.deepEqual(await tree.locator('details').evaluateAll(nodes => nodes.map(n => n.open)), [true,false])
  await search.fill('不存在的目录')
  await tree.locator('[data-clear-search]').click()
  assert.equal(await tree.locator('output').textContent(), '开发 / 发布记录')
}

async function messages(page) {
  const composer = card(page, 66)
  await composer.locator('input').fill('字'.repeat(155))
  assert.equal(await composer.locator('small').textContent(), '余 5 字')
  await composer.locator('input').press('Enter')
  assert(await composer.locator('small').isHidden())
  const compare = card(page, 71)
  await compare.locator('input').press('End')
  assert.equal(await compare.locator('span:visible').textContent(), '黑白')
  assert.equal(await compare.locator('input').getAttribute('aria-valuetext'), '黑白 100% · 原色 0%')
  await compare.locator('input').press('Home')
  assert.equal(await compare.locator('span:visible').textContent(), '原色')
  const guide = card(page, 72)
  const advance = guide.locator('[data-cmd=advance]')
  await advance.click()
  await advance.click()
  await guide.locator('[data-cmd=previous]').click()
  assert.equal(await guide.locator('small').textContent(), '1 / 3')
  assert(await advance.evaluate(node => node === document.activeElement))
}

// Wait for the observer after a stylesheet edit, including when a hidden
// preview gets a layout box again.
const settle = page => page.evaluate(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

async function checkAxis(chart) {
  const {axis, ticks} = await chart.locator('.vc-years').evaluate(row => {
    const visible = [...row.children].filter(tick => getComputedStyle(tick).visibility === 'visible')
    const box = el => {
      const {left, right, bottom} = el.getBoundingClientRect()
      return {left, right, bottom}
    }
    return {axis:box(row), ticks:visible.map(box)}
  })
  assert(ticks.length >= 2 && ticks.length < 64)
  for (const [i, tick] of ticks.entries()) {
    if (i) assert(tick.left > ticks[i-1].right, 'Adjacent ticks overlap')
    assert(tick.left >= axis.left-7 && tick.right <= axis.right+7, 'Tick escaped the axis')
    assert(tick.bottom <= axis.bottom+1, 'Axis does not reserve room for the label')
  }
  assert(await chart.locator('.vc-years [data-active]').isVisible())
}

async function crowdedChart(page) {
  await page.locator('#lab-sidebar .lab-directory a[href="#C68"]').click()
  const code = page.locator('#lab-code')
  const labels = Array.from({length:64}, (_, i) => '第' + (i+1) + '天')
  const values = labels.map(() => 27)
  await code.fill(JSON.stringify({ ...JSON.parse(await code.inputValue()), labels, values }))
  const chart = page.locator('#lab-example #C68 .vq-collection')
  assert.equal(await chart.locator('.vc-years span').count(), 64)
  await chart.evaluate(node => {node.style.width = '206px'})
  await chart.locator('input').press('Home')
  await chart.locator('input').press('ArrowRight')
  assert.equal(await chart.locator('output').textContent(), '第2天 · 27')
  await chart.locator('.vc-years [data-active]:visible').waitFor()
  await checkAxis(chart)
  assert.equal(await chart.locator('.vc-plot i').evaluate(dot => dot.style.top), '50%')
  await page.locator('#lab-css').click()
  await code.fill('.vc-years span { font-size:25px; letter-spacing:5px; }')
  await settle(page)
  assert.equal(await page.locator('#lab-error').textContent(), '')
  await checkAxis(chart)
  await chart.evaluate(el => {el.hidden = true})
  await code.fill('')
  await settle(page)
  await chart.evaluate(el => {el.hidden = false})
  await settle(page)
  await checkAxis(chart)
}

async function comparisonLabels(page) {
  await page.locator('#lab-sidebar .lab-directory a[href="#C71"]').click()
  const code = page.locator('#lab-code')
  await code.fill(JSON.stringify({before:'编辑前图像', after:'编辑后图像', position:38}))
  const frame = page.locator('#lab-example .vc-compare')
  const labels = () => frame.locator('span:visible').allTextContents()
  await page.locator('#lab-css').click()
  await code.fill('.vc-compare { width:300px; }')
  await settle(page)
  assert.deepEqual(await labels(), ['编辑前图像','编辑后图像'])
  await code.fill('.vc-compare { width:300px; } .vc-compare span { font-size:24px; }')
  await settle(page)
  assert.deepEqual(await labels(), ['编辑后图像'])
  await code.fill('.vc-compare { width:300px; }')
  await settle(page)
  assert.deepEqual(await labels(), ['编辑前图像','编辑后图像'])
  await frame.locator('input').evaluate(input => {
    input.value = '50'
    input.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await code.fill('.vc-compare { width:225px; } .vc-compare span { font-size:28px; }')
  await settle(page)
  assert.equal(await page.locator('#lab-error').textContent(), '')
  assert.deepEqual(await labels(), ['编辑前图像','编辑后图像'])
}

export async function check(page) {
  await page.locator('[data-grade=L0]').evaluate(el => el.click())
  await actions(page)
  await notifications(page)
  await choices(page)
  await directory(page)
  await messages(page)
  await crowdedChart(page)
  await comparisonLabels(page)
}
