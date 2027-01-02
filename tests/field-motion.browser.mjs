import assert from 'node:assert/strict'

async function contact(page) {
  await page.locator('[data-grade=L1]').click()
  const add = page.locator('#C01 .vq-primary')
  await add.hover()
  const box = await add.boundingBox()
  await page.mouse.down()
  assert.equal(await add.getAttribute('data-vq-pulse'), '')
  await page.mouse.move(box.x, box.y - 20)
  assert.equal(await add.getAttribute('data-vq-pulse'), null)
  await page.mouse.up()
  await add.focus()
  await page.keyboard.down('Space')
  assert.equal(await add.getAttribute('data-vq-pulse'), '')
  await page.locator('[data-grade=L0]').evaluate(button => button.click())
  assert.equal(await add.getAttribute('data-vq-pulse'), null)
  await page.keyboard.up('Space')
  await page.locator('[data-grade=L1]').click()
  const chip = page.locator('#C02 .vq-chip').first()
  const before = await chip.boundingBox()
  await chip.locator('[aria-pressed]').click()
  assert.equal((await chip.boundingBox()).width, before.width)
}

async function suggestions(page) {
  const city = page.locator('#C25 input')
  const list = page.locator('#C25 [role=listbox]')
  // Capture the entrance when the list opens. Its animation can finish
  // between Playwright's visibility check and a subsequent attribute read.
  const opening = await list.evaluateHandle(el => {
    let first
    const observer = new MutationObserver(() => {
      if (el.hidden) return
      observer.disconnect()
      const playing = el.getAnimations().some(animation => {
        const frames = animation.effect.getKeyframes()
        return animation.playState === 'running' && Number(frames[0].opacity) === 0 &&
          Number(frames.at(-1).opacity) === 1 && frames[0].transform !== frames.at(-1).transform
      })
      first = { marker: el.getAttribute('data-enter'), playing }
    })
    observer.observe(el, { attributeFilter: ['hidden'] })
    return () => first
  })
  await city.focus()
  await list.waitFor({ state: 'visible' })
  assert.deepEqual(await opening.evaluate(read => read()), { marker: '', playing: true })
  await opening.dispose()
  await city.fill('州')
  await list.waitFor({ state: 'visible' })
  assert.equal(await list.getAttribute('data-enter'), null)
  assert.deepEqual(await list.locator('li').allTextContents(), ['杭州', '苏州'])
  await city.evaluate(input => {
    input.dispatchEvent(new Event('compositionstart'))
    input.value = '苏'
    input.dispatchEvent(new Event('compositionend'))
    input.dispatchEvent(new Event('input'))
  })
  assert.equal(await city.getAttribute('aria-expanded'), 'true')
  assert.equal(await list.getAttribute('data-enter'), null)
  assert.deepEqual(await list.locator('li').allTextContents(), ['苏州'])
  await city.press('Escape')
  assert.equal(await city.getAttribute('aria-expanded'), 'false')
  await list.waitFor({ state: 'hidden' })
}

async function previews(page) {
  const start = page.locator('#C28 .vq-primary')
  const ready = page.locator('#C28 .vq-data-strip [data-ready]')
  const targets = () => page.locator('#C28 .vq-row button').evaluateAll(buttons =>
    buttons.map(button => [button.offsetLeft, button.offsetWidth]))
  const initial = await targets()
  // Trigger cancellation at the first published preview. A slow compositor
  // can spend the entire remaining four timer ticks on click actionability.
  // data.browser also covers a physical click on the cancel button.
  await page.locator('#C28 .vq-data-strip').evaluate(strip => {
    const observer = new MutationObserver(() => {
      if (!strip.querySelector('[data-ready]')) return
      observer.disconnect()
      strip.closest('.vq-data').querySelector('.vq-row button:last-of-type').click()
    })
    observer.observe(strip,{subtree:true,attributeFilter:['data-ready']})
  })
  await start.click()
  await ready.first().waitFor({ state: 'visible' })
  assert.equal(await page.locator('#C28 [aria-busy]').getAttribute('aria-busy'),'false')
  assert.equal(await ready.count(),1)
  assert.equal(await start.innerText(),'继续')
  assert.deepEqual(await targets(), initial, 'Cancelling previews moved the controls')
  const first = await ready.locator('img').elementHandle()
  assert(await page.locator('#C28 .vq-row button').last().isDisabled())
  assert.equal(await ready.count(), Number(await page.locator('#C28 progress').getAttribute('value')))
  await start.click()
  await page.waitForFunction(() => document.querySelector('#C28 progress').value === 5)
  assert.equal(await ready.count(), 5)
  assert.deepEqual(await targets(), initial, 'Restart label moved the controls')
  assert(await first.evaluate(el => el.isConnected))
  assert(await ready.locator('img').evaluateAll(images => images.length === 5 && images.every(i => i.naturalWidth > 0)))
  assert.equal(await page.locator('#C28 .vq-meter-track [data-ready]').count(), 0)
}

async function divider(page) {
  const handle = page.locator('#C34 [role=separator]')
  await handle.scrollIntoViewIfNeeded()
  const rect = await handle.boundingBox()
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
  const panes = page.locator('#C34 .vq-split > div')
  const measure = () => panes.evaluateAll(items => items.map(item => ({
    width: item.offsetWidth,
    x: item.querySelector('span').getBoundingClientRect().x,
    scale: new DOMMatrix(getComputedStyle(item, '::before').transform).a,
  })))
  const before = await measure()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 32, y, { steps: 3 })
  // The first pointermove starts the preview. The last position is applied
  // on the next animation frame, which can follow the automation response.
  await page.waitForFunction(() => {
    const handle = document.querySelector('#C34 [data-dragging]')
    return handle && Math.abs(parseFloat(handle.style.getPropertyValue('--vq-drag-offset')) - 32) < 3
  })
  const preview = await measure()
  for (const [i, pane] of preview.entries()) {
    assert.equal(pane.width, before[i].width)
    assert(Math.abs(pane.x - before[i].x - 16) < 1.6)
    assert(i === 0 ? pane.scale > 1 : pane.scale < 1)
  }
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await measure(), before)
}

async function toolbar(page) {
  const bold = page.locator('#C36 [data-command=bold]')
  await bold.hover()
  const box = await bold.boundingBox()
  await page.mouse.down()
  await page.waitForFunction(() => {
    const bar = document.querySelector('#C36 [role=toolbar]')
    const transform = getComputedStyle(bar, '::before').transform
    return transform !== 'none' && new DOMMatrix(transform).a > 1.04
  })
  assert.deepEqual(await bold.boundingBox(), box)
  await page.mouse.up()
  assert.equal(await bold.getAttribute('aria-pressed'), 'true')
}

export async function check(page) {
  await contact(page)
  await suggestions(page)
  await previews(page)
  await divider(page)
  await toolbar(page)
}
