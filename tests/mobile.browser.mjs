import assert from 'node:assert/strict'
import { centerBeforePress } from './motion-setup.mjs'

async function pullButton(page, send) {
  const target = page.locator('#C01 [aria-pressed]')
  await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  const box = await target.boundingBox()
  const at = dy => [{x:box.x+box.width/2, y:box.y+box.height/2+dy}]
  for (const terminal of ['touchCancel','touchEnd']) {
    await send('touchStart',at(0))
    await send('touchMove',at(19))
    await send('touchMove',at(78))
    await page.waitForFunction(()=>{
      const el=document.querySelector('#C01 [aria-pressed]')
      const motion=getComputedStyle(el,'::before').transform
      return motion !== 'none' && new DOMMatrix(motion).f > 7
    })
    assert.deepEqual(await target.boundingBox(),box)
    await send(terminal,[])
    await page.locator('#C01 [data-vq-flex]').waitFor({state:'detached'})
    assert.equal(await target.getAttribute('aria-pressed'),'false')
  }
  await target.tap()
  assert.equal(await target.getAttribute('aria-pressed'),'true')
}

async function pullMenu(page, send) {
  const trigger = page.locator('#C19 .vq-menu-source')
  await centerBeforePress(trigger)
  await trigger.tap()
  await page.waitForSelector('#vq-file[data-fits]:not([data-flow],[data-landing])')
  const item = page.locator('#vq-file [data-value=star]')
  // Let the compositor pick up the fitted menu's touch-action before
  // dispatching a vertical drag. It must hit the row, not the old page.
  assert(await item.evaluate(async node => {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const box = node.getBoundingClientRect()
    return getComputedStyle(node).touchAction === 'pinch-zoom' &&
      node.contains(document.elementFromPoint(box.x+box.width*.55,box.y+box.height/2))
  }))
  const rect = await item.boundingBox()
  const at = dy => [{x:rect.x+rect.width*.55,y:rect.y+rect.height/2+dy}]
  await send('touchStart',at(0))
  await send('touchMove',at(18))
  await send('touchMove',at(78))
  await page.waitForFunction(()=>document.querySelector('#vq-file').style.translate.includes('px'))
  await send('touchEnd',[])
  await page.waitForFunction(()=>!document.querySelector('#vq-file').style.translate)
  assert(await item.isVisible(), 'A menu pull must not close or activate the row: ' +
    await page.locator('#C19 output').textContent() + ', scrollY=' + await page.evaluate(()=>scrollY))
  assert.equal(await item.innerText(),'标星')
  await page.keyboard.press('Escape')
}

async function dragTabs(page, send) {
  const tabs = page.locator('#C09 [role=tab]')
  await tabs.first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const box = await tabs.first().boundingBox()
  const at = slot => [{ x: box.x + box.width * (.5 + slot), y: box.y + box.height / 2 }]
  for (const terminal of ['touchCancel', 'touchEnd']) {
    await send('touchStart', at(0))
    await send('touchMove', at(.3))
    await send('touchMove', at(1.8))
    await page.waitForSelector('#C09 [data-vq-track]')
    assert.equal(await tabs.first().getAttribute('aria-selected'), 'true')
    await send(terminal, [])
    await page.waitForSelector('#C09 [data-vq-touch]', { state: 'detached' })
    const selected = terminal === 'touchCancel' ? tabs.first() : tabs.last()
    assert.equal(await selected.getAttribute('aria-selected'), 'true')
    assert.equal(await page.locator('#C09 [role=tabpanel]:visible').count(), 1)
  }
}

async function touchControls(page) {
  const thumb = page.locator('#C04 .vq-adjust-thumb')
  await thumb.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const box = await thumb.boundingBox()
  const at = offset => [{ x: box.x + box.width / 2 + offset, y: box.y + box.height / 2 }]
  const session = await page.context().newCDPSession(page)
  const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  try {
    await send('touchStart', at(0))
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#C04 .vq-adjust-thumb'), '::before').opacity === '0')
    assert.equal(await page.locator('#C04 input[type=range]').inputValue(), '62')
    await send('touchMove', at(44))
    await page.waitForFunction(() => Number(document.querySelector('#C04 input[type=range]').value) > 62)
    await send('touchEnd', [])
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#C04 .vq-adjust-thumb'), '::before').opacity === '1')
    assert(Number(await page.locator('#C04 input[type=range]').inputValue()) > 62)
    const wave = page.locator('#C37 [data-primary]')
    await wave.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    const origin = await wave.boundingBox()
    const point = (x,y) => [{x:origin.x+origin.width/2+x,y:origin.y+origin.height/2+y}]
    const gap = page.locator('#C37 input[type=range]')
    for (const end of ['touchCancel','touchEnd']) {
      await send('touchStart',point(0,0))
      await send('touchMove',point(-20,12))
      await send('touchMove',point(-68,27))
      await page.waitForFunction(()=>document.querySelector('#C37 input[type=range]').value==='100')
      await send(end,[])
      await page.waitForSelector('#C37 .vq-union:not([data-union-moving],[data-union-hold])')
      assert.equal(await gap.inputValue(),'0',end+' should restore the original glass position')
    }
    await wave.tap()
    await page.waitForFunction(()=>document.querySelector('#C37 input[type=range]').value==='100')
    await wave.tap()
    await page.waitForFunction(()=>document.querySelector('#C37 input[type=range]').value==='0')
    const axis = page.locator('#C03 .vq-adjust-axis').first()
    await axis.scrollIntoViewIfNeeded()
    const sw = await axis.locator('.vq-adjust-thumb').boundingBox()
    const drag = dx => [{ x: sw.x + sw.width / 2 + dx, y: sw.y + sw.height / 2 }]
    const input = axis.locator('input')
    for (const end of ['touchCancel', 'touchEnd']) {
      await send('touchStart', drag(0))
      await send('touchMove', drag(-12))
      await send('touchMove', drag(-25))
      await axis.locator('canvas').waitFor({ state: 'attached' })
      assert(await input.isChecked())
      await send(end, [])
      assert.equal(await input.isChecked(), end === 'touchCancel')
      await axis.locator('canvas').waitFor({ state: 'detached' })
    }
    await axis.tap()
    assert(await input.isChecked())
    await pullButton(page,send)
    await pullMenu(page,send)
    await dragTabs(page, send)
  } finally {
    await session.detach()
  }
}

async function releasedTap(page) {
  const pair = page.locator('#C37 .vq-union')
  const primary = pair.locator('button[data-primary]')
  assert.equal(await pair.getAttribute('data-split'),'')
  // After clearing search, bring the actual touch target into the viewport.
  // The first tap must reach the button even as its waveform scales down.
  const hit = await primary.evaluateHandle(el=>{
    el.scrollIntoView({block:'center',behavior:'instant'})
    const result = {direct:false}
    el.addEventListener('click',event=>{ result.direct=event.target===el },{once:true})
    return result
  })
  await primary.tap()
  await page.locator('#C37 .vq-union:not([data-split],[data-union-moving])').waitFor()
  assert.equal(await hit.evaluate(result=>result.direct),true)
  await hit.dispose()
  await primary.tap()
  await page.locator('#C37 .vq-union[data-split]').waitFor()
  await pair.locator('[data-vq-lit],[data-vq-pulse]').waitFor({ state: 'detached' })
  await page.waitForFunction(() => {
    const button = document.querySelector('#C37 .vq-union [data-primary]')
    const style = getComputedStyle(button)
    const blank = colour => colour === 'transparent' || colour === 'rgba(0, 0, 0, 0)'
    return blank(style.backgroundColor) && blank(style.webkitTapHighlightColor)
      && getComputedStyle(button, '::after').opacity === '0'
  })
  await primary.tap()
  await page.locator('#C37 .vq-union[data-split]').waitFor({ state: 'detached' })
}

async function touchPicker(page) {
  const field = page.locator('#vq-region')
  const button = page.locator('#vq-region-trigger')
  await button.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  await field.evaluate(el => {
    el.innerHTML = '<option selected value="east">华东</option><option hidden>历史项</option>' +
      '<optgroup label="已隐藏" hidden><option>组内项</option></optgroup><option value="south">华南</option>'
  })
  await button.tap()
  const rows = page.locator('#vq-regions [role=menuitemradio]')
  await rows.first().waitFor()
  assert.deepEqual(await rows.allTextContents(),['华东','华南'])
  await rows.last().tap()
  await page.locator('#vq-regions').waitFor({state:'hidden'})
  assert.deepEqual(await field.evaluate(el => [el.selectedIndex, el.value]),[3,'south'])
  await page.locator('#C25 .lab-reset').evaluate(el => el.click())
}

async function touchAreas(page) {
  await page.setViewportSize({width:320,height:568})
  const input = page.locator('#C06 input')
  await input.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  const box = await input.boundingBox()
  assert(box.width >= 44 && box.height >= 44)
  await page.touchscreen.tap(box.x + box.width / 2,box.y + 3)
  assert(await input.evaluate(el => document.activeElement === el))
  await input.blur()
  const table = page.locator('#C32 .vq-files')
  const before = await table.boundingBox()
  await table.locator('[data-density]').tap()
  assert.equal((await table.boundingBox()).height,before.height,'density must not move the summary')
  assert(await table.locator('th button').evaluateAll(items => items.length > 3 &&
    items.every(el => el.offsetHeight >= 44 && el.offsetWidth >= 44)))
  await table.locator('[data-density]').tap()
  await page.locator('#C30 .lab-example').tap()
  const query = page.locator('#C30 .vq-search-field input')
  await query.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  const target = await query.boundingBox()
  assert(target.height >= 44)
  await page.touchscreen.tap(target.x + 5,target.y + target.height - 3)
  assert(await query.evaluate(el => document.activeElement === el && el.value === '旅行'))
  await page.locator('#C30 .lab-example').tap()
}

export async function check(page) {
  await page.setViewportSize({ width: 360, height: 740 })
  const side = page.locator('#lab-sidebar')
  const open = page.locator('#lab-open')
  assert(await side.isHidden())
  await open.click()
  assert(await side.isVisible())
  await side.locator('[data-group="2"]').click()
  assert.equal(await page.locator('.lab-card:visible').count(), 5)
  assert(await side.isHidden())
  await open.click()
  await side.locator('[data-group="-1"]').click()
  assert.equal(await page.locator('.lab-card:visible').count(), 78)
  const search = page.locator('#lab-search')
  await search.click()
  await search.fill('滑块')
  assert.equal(await page.locator('.lab-card:visible').count(), 1)
  await search.press('Escape')
  assert.equal(await page.locator('.lab-card:visible').count(), 78)
  if (page.context().browser().browserType().name() !== 'firefox') await releasedTap(page)
  if (page.context().browser().browserType().name() === 'chromium') {
    await touchControls(page)
    await page.evaluate(() => window.scrollTo(0, 0))
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('html[data-motion=reduce]')
  await open.click()
  await side.locator('[data-grade=L2]').click()
  assert.equal(await page.locator('html').getAttribute('data-tier'), 'L0')
  assert.equal(await page.locator('canvas').count(), 0)
  await side.locator('[data-grade=L0]').click()
  await page.locator('#lab-close').click()
  if (page.context().browser().browserType().name() !== 'firefox') {
    const axis = page.locator('#C03 .vq-adjust-axis').first()
    const input = axis.locator('input')
    assert(await input.isChecked())
    await axis.tap()
    assert(!(await input.isChecked()))
    await axis.tap()
    assert(await input.isChecked())
    await touchPicker(page)
    await touchAreas(page)
  }
  await page.setViewportSize({ width: 320, height: 750 })
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await page.evaluate(() => window.scrollTo(0, 0))
  if (process.argv.includes('--visual')) {
    const name = page.context().browser().browserType().name()
    await page.screenshot({ path: 'artifacts/' + name + '-large.png' })
  }
  const clipped = () => page.evaluate(() => {
    const items = document.querySelectorAll('.lab-card, .lab-toolbar, #lab-main, #lab-hero')
    return [...items].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.className)
  })
  assert.deepEqual(await clipped(), [], '320 CSS px at double text size')
  await page.locator('#lab-specimen').evaluate(node => node.click())
  await page.waitForSelector('#lab-hero')
  assert.deepEqual(await clipped(), [], '320 CSS px with text test open at double text size')
}
