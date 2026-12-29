import assert from 'node:assert/strict'

async function months(page) {
  await page.locator('#C26 [data-calendar=start]').click()
  const panel = page.locator('#C26 .vq-calendar')
  const samples = await panel.evaluate(async el => {
    await Promise.allSettled(el.getAnimations().map(a => a.finished))
    const grid = el.querySelector('[role=grid]')
    function frame(progress) {
      const a = grid.getAnimations()[0]
      a.pause()
      a.currentTime = progress * a.effect.getTiming().duration
      const style = getComputedStyle(grid)
      return [new DOMMatrixReadOnly(style.transform).m41, Number(style.opacity)]
    }
    return [.25, .5, .75].map(p => {
      el.querySelector('[data-later]').click()
      const start = frame(p)
      el.querySelector('[data-earlier]').click()
      const next = frame(0)
      grid.getAnimations()[0].finish()
      return { start, next, title: el.querySelector('[data-period]').textContent.trim() }
    })
  })
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  console.log('Month reversal', JSON.stringify(samples))
  for (const {start, next, title} of samples) {
    assert.equal(title, '2028年2月')
    assert(Math.abs(start[0]-next[0]) < .1 && Math.abs(start[1]-next[1]) < .002, 'month jump')
  }
}

async function editor(page) {
  const result = await page.locator('#C36 .vq-editor').evaluate(async el => {
    el.scrollIntoView({block:'center',behavior:'instant'})
    await document.fonts.ready
    const bar = el.querySelector('[role=toolbar]')
    const open = el.querySelector('[aria-controls]')
    const other = el.cloneNode(true)
    el.after(other)
    // The second editor halves the available width. Wait for resize delivery,
    // the scheduled textarea fit, then the layout that includes that fit.
    await new Promise(resolve => {
      const changed = new ResizeObserver(() => {
        changed.disconnect()
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      })
      changed.observe(el)
    })
    const height = el.offsetHeight
    bar.id = 'editor-2-format'
    open.setAttribute('aria-controls', bar.id)
    bar.querySelector('button:last-child').click()
    const sample = {height, next:el.offsetHeight, area:getComputedStyle(open).gridArea,
      expanded:open.getAttribute('aria-expanded'), focused:document.activeElement===el.querySelector('textarea'),
      other: other.querySelector('[role=toolbar]').offsetHeight }
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    sample.settled = el.offsetHeight
    other.remove()
    return sample
  })
  assert.equal(result.height, result.next, 'editor height depends on ID')
  assert.equal(result.height, result.settled, 'editor height changed after focus')
  assert.equal(result.expanded, 'false')
  assert(result.focused)
  assert.notEqual(result.area,'auto')
  assert(result.other > 0)
}

async function labels(page) {
  const nav = page.locator('#C10 nav')
  await nav.scrollIntoViewIfNeeded()
  const first = nav.locator('a').first()
  const sample = first.locator('[data-vq-sample]')
  await sample.evaluate(el => { el.lastChild.textContent = '动态' })
  await nav.getByRole('link',{name:'动态'}).waitFor()
  const read = () => nav.locator('.vq-nav-print span:first-child').allTextContents()
  assert.deepEqual(await read(), ['动态','动态'])
  const box = await first.boundingBox()
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await page.mouse.down()
  const canvas = nav.locator('canvas')
  await canvas.waitFor()
  // The canvas carries only the contour. Both copies of the live ink
  // must be replaced without flashing the rim or dropping the filter.
  await page.waitForFunction(() => {
    const style = document.querySelector('#C10 nav').style
    return style.getPropertyValue('--vq-lifted') === '1' && style.getPropertyValue('--vq-stretch') === '0'
  })
  const rim = await canvas.elementHandle()
  const old = await nav.locator('.vq-nav-print > span:first-child').elementHandles()
  assert.equal(old.length, 2)
  const face = nav.locator('.vq-nav-face')
  const filter = await face.evaluate(el => el.style.filter)
  assert.match(filter, /^url\(/)
  const clip = await face.boundingBox()
  const before = await page.screenshot({clip})
  await sample.evaluate(el => { el.lastChild.textContent = '最新' })
  await page.waitForFunction(nodes => nodes.every(node => !node.isConnected), old)
  assert.deepEqual(await read(), ['最新','最新'])
  assert(await rim.evaluate(el => el.isConnected))
  assert.equal(await face.evaluate(el => el.style.filter), filter)
  assert(!before.equals(await page.screenshot({clip})), 'The lens still displays stale lettering')
  await page.mouse.up()
  await canvas.waitFor({state:'detached'})
  await sample.evaluate(el => el.append(document.createElement('b')))
  assert.equal(await nav.getAttribute('data-vq-liquid'),null)
  await sample.evaluate(el => el.lastChild.remove())
  assert.equal(await nav.getAttribute('data-vq-liquid'),'')
}

async function systemPreference(page) {
  // Deliberately no gallery preference bridge. Use the installed package.
  await page.goto(new URL('../dist/base.html',import.meta.url).href)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const state = await page.evaluate(async () => {
    document.documentElement.dataset.tier='L1'
    const toggle=document.querySelector('[role=switch]')
    const slide=document.querySelector('.vq-adjust-switch .vq-adjust-slide')
    const x=()=>new DOMMatrixReadOnly(getComputedStyle(slide).transform).m41
    const from=x()
    toggle.click()
    const initial=x()
    await new Promise(requestAnimationFrame)
    return {from, initial, end:x(), checked:toggle.checked}
  })
  assert.equal(state.checked,false)
  assert(state.from > 20 && state.initial === 0 && state.end === 0, JSON.stringify(state))
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.waitForFunction(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await page.locator('[role=switch]').evaluate(input => input.click())
  await page.waitForFunction(() => {
    const el = document.querySelector('.vq-adjust-switch .vq-adjust-slide')
    const x = new DOMMatrixReadOnly(getComputedStyle(el).transform).m41
    return x > 1 && x < 22
  })
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const final = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame)
    const el = document.querySelector('.vq-adjust-switch .vq-adjust-slide')
    return new DOMMatrixReadOnly(getComputedStyle(el).transform).m41
  })
  assert.equal(final,23)
  assert(await page.locator('[role=switch]').isChecked())
  assert.equal(await page.locator('canvas').count(),0)
}

export async function check(page) {
  const errors=[]
  for(const run of [months,editor,labels,systemPreference]) {
    try { await run(page) } catch (e) { errors.push(run.name+' '+e.message) }
  }
  assert.deepEqual(errors,[])
}
