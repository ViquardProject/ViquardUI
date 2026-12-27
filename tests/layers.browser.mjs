import assert from 'node:assert/strict'
import { pickerHeader } from './picker-header.mjs'
import { selectTier } from './motion-setup.mjs'

async function touchSheet(page) {
  const sheet = page.locator('#C23')
  await sheet.locator('[aria-haspopup]').tap()
  const phone = sheet.locator('dialog')
  await phone.evaluate(node => Promise.all(node.getAnimations().map(anim => anim.finished)))
  await pickerHeader(phone, 2)
  // A cold jump to C23 can trigger the real load guard on a 3× display.
  // A sheet over budget must never blur a strip across the first row.
  if (await page.locator('html').getAttribute('data-tier') === 'L0') {
    const solid = await material(phone)
    assert.equal(solid.blur, 'none')
    const strip = await phone.evaluate(el => {
      const style = getComputedStyle(el,'::before')
      return style.backdropFilter || style.webkitBackdropFilter || 'none'
    })
    assert.equal(strip,'none')
    assert(!await phone.evaluate(el => el.style.getPropertyValue('--vq-environment')))
    await selectTier(page,'L1','high-density picker background')
  }
  assert.equal(await page.locator('html').getAttribute('data-tier'),'L1')
  const half = await phone.boundingBox()
  assert.equal(half.x, 8)
  assert(Math.abs(half.height + half.y - page.viewportSize().height + 8) < 1)
  assert.equal((await material(phone)).blur, 'none', 'high-DPR sheet must skip a full-surface blur')
  assert(!(await phone.evaluate(node => node.hasAttribute('data-small') || node.hasAttribute('data-frost'))))
  assert.equal(await phone.evaluate(node=>getComputedStyle(node,'::before').content),'none')
  assert.equal(await phone.getAttribute('data-soft-rim'),null)
  const image = () => phone.evaluate(el => el.style.getPropertyValue('--vq-environment'))
  await page.waitForFunction(() => document.querySelector('#C23 dialog').style.getPropertyValue('--vq-environment'))
  const neutral = await image()
  assert.match(neutral, /data:image\/png/)
  await page.locator('#lab-scenery').evaluate(el => el.click())
  await page.waitForFunction(prev => document.querySelector('#C23 dialog').style.getPropertyValue('--vq-environment') !== prev, neutral)
  assert.match(await image(), /data:image\/png/)
  assert((half.width + 36) * (half.height + 36) * 3 ** 2 > 96000)
  const expand = sheet.locator('[data-expand]')
  await expand.click()
  assert.equal(await expand.getAttribute('aria-expanded'), 'true')
  const panel = sheet.locator('dialog')
  await panel.evaluate(async node => {
    await Promise.all(node.getAnimations().map(animation => animation.finished))
    node.querySelector('[data-expand]').click()
    const transition = node.getAnimations().find(animation => animation.transitionProperty === 'transform')
    transition.pause()
    transition.currentTime = 42
  })
  assert.equal(await expand.getAttribute('aria-expanded'), 'false')
  const handle = sheet.locator('[data-handle]')
  await handle.scrollIntoViewIfNeeded()
  const box = await handle.boundingBox()
  assert(box)
  await page.mouse.move(box.x + 30, box.y + 12)
  await page.mouse.down()
  await page.mouse.move(box.x + 30, box.y)
  await page.waitForFunction(top => {
    const rect = document.querySelector('#C23 [data-handle]').getBoundingClientRect()
    return Math.abs(rect.top - top) < 1
  }, box.y - 12)
  await page.mouse.move(box.x + 30, 20, { steps: 6 })
  await page.mouse.up()
  assert.equal(await expand.getAttribute('aria-expanded'), 'true')
  await panel.evaluate(node => Promise.all(node.getAnimations().map(anim => anim.finished)))
  const full = await panel.boundingBox()
  assert.equal(full.x, 0)
  assert(Math.abs(full.y + full.height - page.viewportSize().height) < 1)
  assert.equal((await material(panel)).blur, 'none')
  assert.equal(await panel.evaluate(node => getComputedStyle(node, '::before').content), 'none')
  await sheet.getByRole('button', { name: '南京' }).tap()
  assert.match(await sheet.locator('output').innerText(), /南京/)
  await sheet.locator('dialog').waitFor({ state: 'hidden' })
}

async function resizePicker(page) {
  const card = page.locator('#C23')
  const panel = card.locator('dialog')
  await card.locator('[aria-haspopup]').tap()
  await panel.locator('[data-expand]').waitFor()
  await page.setViewportSize({ width: 844, height: 390 })
  await card.locator('dialog.vq-callout').waitFor()
  assert(await panel.locator('[data-expand]').isHidden())
  const selected = panel.locator('[aria-pressed=true]')
  assert.equal(await selected.textContent(), '南京')
  await selected.focus()
  await page.setViewportSize({ width: 390, height: 844 })
  await card.locator('dialog[data-compact]').waitFor()
  assert(await selected.evaluate(node => node === document.activeElement))
  await panel.locator('[data-safe]').tap()
  await panel.waitFor({ state: 'hidden' })
  assert.match(await card.locator('output').innerText(), /南京/)
}

async function pickerOnTouch(page) {
  const engine = page.context().browser()
  if (engine.browserType().name() === 'firefox') return
  const context = await engine.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 3 })
  try {
    const phone = await context.newPage()
    phone.setDefaultTimeout(5000)
    const errors = []
    phone.on('pageerror', e => errors.push(e.message))
    await phone.goto(page.url())
    await phone.waitForSelector('html[data-ready=true]')
    await phone.locator('[data-grade=L1]').evaluate(el => el.click())
    assert(await phone.evaluate(() => matchMedia('(pointer: coarse)').matches))
    await touchSheet(phone)
    await phone.waitForFunction(() => !document.querySelector('#C23 dialog').style.getPropertyValue('--vq-environment'))
    await resizePicker(phone)
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
}

const material = node => node.evaluate(el => {
  const css = getComputedStyle(el)
  return { color: css.backgroundColor, blur: css.backdropFilter || css.webkitBackdropFilter || 'none' }
})

// A computed blur can still leave raw background text legible. Reverse a fine grid
// behind the real panel, measuring the centre and an exposed strip independently.
async function diffusion(page, layer) {
  const box = await layer.boundingBox()
  const clip = { x: Math.floor(box.x) - 20, y: Math.floor(box.y) + 26,
    width: Math.floor(box.width), height: Math.floor(box.height) - 52 }
  const grid = await page.evaluateHandle(() => {
    const node = document.createElement('div')
    node.style.cssText = 'position:fixed;inset:0;z-index:9;pointer-events:none;' +
      'background:repeating-linear-gradient(90deg,#000 0 4px,#fff 4px 8px)'
    document.body.append(node)
    return node
  })
  const frame = async () => 'data:image/png;base64,' + (await page.screenshot({ clip })).toString('base64')
  const a = await frame()
  await grid.evaluate(el => { el.style.backgroundPosition = '4px 0' })
  const b = await frame()
  await grid.evaluate(el => el.remove())
  await grid.dispose()
  const { inside, outside } = await page.evaluate(async urls => {
    const [first, second] = await Promise.all(urls.map(async url => {
      const image = new Image()
      image.src = url
      await image.decode()
      const c = document.createElement('canvas')
      c.width = image.width
      c.height = image.height
      const ctx = c.getContext('2d')
      ctx.drawImage(image,0,0)
      return ctx.getImageData(0,0,c.width,c.height)
    }))
    function mean(start, end) {
      let total = 0
      for (let y = 0; y < first.height; y++) for (let x = start; x < end; x++) {
        const i = (y * first.width + x) * 4
        total += Math.abs(first.data[i] - second.data[i])
      }
      return total / ((end - start) * first.height)
    }
    return { inside: mean(45,first.width - 16), outside: mean(0,10) }
  }, [a,b])
  console.log('Moving stripe difference', { inside, outside })
  assert(outside > 150 && inside < 7, 'Fine lettering beneath glass must diffuse in the reading area')
}

async function glass(page) {
  const button = page.locator('#C20 [aria-expanded]')
  const layer = page.locator('#C20 section')
  const set = tint => page.locator('#lab-tint').evaluate(async (slider, value) => {
    slider.value = String(value * 100)
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise(requestAnimationFrame)
  }, tint)
  for (const grade of ['L0', 'L1', 'L2']) {
    await page.locator('[data-grade=' + grade + ']').evaluate(node => node.click())
    await button.click()
    await layer.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)))
    const active = await page.locator('html').getAttribute('data-tier')
    await set(0)
    const clear = await material(layer)
    await set(1)
    const tinted = await material(layer)
    if (active === 'L0') {
      assert.equal(clear.color, tinted.color)
      const supports = await page.evaluate(() => CSS.supports('backdrop-filter','blur(1px)') ||
        CSS.supports('-webkit-backdrop-filter','blur(1px)'))
      assert.equal(clear.blur, supports ? 'blur(4px)' : 'none')
    } else {
      assert.notEqual(clear.color, tinted.color)
      if (await page.evaluate(() => CSS.supports('backdrop-filter', 'blur(1px)') ||
        CSS.supports('-webkit-backdrop-filter', 'blur(1px)'))) assert.match(clear.blur, /blur/)
    }
    if (active === 'L2') {
      // Scrolling the anchor into view may leave the live canvas in place
      // through the last animation frame. Check the actual settled projection.
      const live = layer.locator(':scope > [data-pane-glass]')
      if (await live.count()) {
        console.log('Waiting for the C20 scroll projection to settle')
        await live.waitFor({state:'detached'})
      }
      const painted = await layer.evaluate(el => {
        const filter = getComputedStyle(el).backdropFilter || ''
        return filter.includes('vq-pane-bevel') ? 'displacement' :
          el.style.getPropertyValue('--vq-environment').includes('data:image/png') ? 'projection' : 'none'
      })
      assert.notEqual(painted, 'none', 'Optical popover must retain its edge treatment')
      await set(0)
      await diffusion(page, layer)
    }
    const side = await layer.getAttribute('data-side')
    const box = await layer.boundingBox()
    const anchor = await button.boundingBox()
    const gap = side === 'above' ? anchor.y - box.y - box.height : box.y - anchor.y - anchor.height
    assert(Math.abs(gap - 14) < 1.5)
    await layer.locator('[data-close]').click()
    assert(await button.evaluate(el => el === document.activeElement))
  }
}

async function tail(page) {
  await page.locator('[data-grade=L1]').evaluate(el => el.click())
  for (const id of ['C19', 'C20']) {
    const card = page.locator('#' + id)
    await card.locator('.vq-glass-source').click()
    const sample = await card.evaluate(async (node, menu) => {
      const panel = node.querySelector('.vq-float')
      await Promise.all(panel.getAnimations().map(a => a.finished))
      const full = panel.getBoundingClientRect()
      if (menu) panel.querySelector('[data-value=star]').click()
      else panel.querySelector('[data-close]').click()
      const departing = menu ? document.querySelector('[data-depart=desktop]') : panel
      const anim = departing.getAnimations()[0]
      anim.pause()
      anim.currentTime = menu ? 119 : 100
      const box = departing.getBoundingClientRect()
      const alpha = Number(getComputedStyle(departing).opacity)
      anim.finish()
      return { ratio: box.width / full.width, alpha }
    }, id === 'C19')
    if (id === 'C19') {
      assert(Math.abs(sample.ratio - 1) < .01)
      assert(sample.alpha > .2 && sample.alpha < .4)
    } else {
      assert(sample.ratio > .5 && sample.ratio < .7)
      assert(sample.alpha > .4 && sample.alpha < .7)
    }
  }
}

async function menuSettings(page) {
  await page.locator('[data-grade=L1]').evaluate(el => el.click())
  const trigger = page.locator('#C19 [aria-haspopup]')
  const layer = page.locator('#C19 [role=menu]')
  await trigger.click()
  await page.locator('.vq-menu-outline').waitFor({ state: 'detached' })
  const lit = await material(layer)
  if (await page.evaluate(() => CSS.supports('backdrop-filter', 'blur(1px)') ||
    CSS.supports('-webkit-backdrop-filter', 'blur(1px)'))) assert.match(lit.blur, /blur/)
  const toggle = name => page.locator('#lab-' + name).evaluate(el => el.click())
  await toggle('theme')
  assert.notEqual((await material(layer)).color, lit.color)
  for (const name of ['solid', 'reduce', 'contrast']) {
    await toggle(name)
    assert.equal((await material(layer)).blur, name === 'reduce' && lit.blur !== 'none' ? 'blur(4px)' : 'none')
    assert(await layer.isVisible())
    await toggle(name)
  }
  await page.keyboard.press('Escape')
  assert(await trigger.evaluate(el => el === document.activeElement))
}

export async function check(page) {
  await glass(page)
  await tail(page)
  await menuSettings(page)
  await pickerOnTouch(page)
}
