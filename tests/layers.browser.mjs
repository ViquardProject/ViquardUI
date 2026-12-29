import assert from 'node:assert/strict'
import { pickerHeader } from './picker-header.mjs'
import { selectTier } from './motion-setup.mjs'

async function touchSheet(page) {
  const sheet = page.locator('#C23')
  await sheet.locator('[aria-controls=vq-city-picker][aria-haspopup=dialog]').tap()
  const phone = sheet.locator('dialog')
  await phone.evaluate(node => Promise.all(node.getAnimations().map(anim => anim.finished)))
  await pickerHeader(phone, 2)
  // A cold jump to C23 can trigger the real load guard on a 3× display.
  // Exercise the solid fallback, then verify the live edge on this same open sheet.
  if (await page.locator('html').getAttribute('data-tier') === 'L0') {
    const solid = await material(phone)
    assert.equal(solid.blur, 'none')
    assert.equal(await phone.evaluate(el => getComputedStyle(el, '::before').content), 'none')
    assert(!await phone.evaluate(el => el.style.getPropertyValue('--vq-environment')))
    await selectTier(page,'L1','high-density picker edge')
  }
  assert.equal(await page.locator('html').getAttribute('data-tier'),'L1')
  const half = await phone.boundingBox()
  assert.equal(half.x, 8)
  assert(Math.abs(half.height + half.y - page.viewportSize().height + 8) < 1)
  assert.equal((await material(phone)).blur, 'none', 'high-DPR sheet must skip a full-surface blur')
  assert(!(await phone.evaluate(node => node.hasAttribute('data-small') || node.hasAttribute('data-frost'))))
  const rim = await phone.evaluate(node => {
    const css = getComputedStyle(node, '::before')
    return { height: css.height, blur: css.backdropFilter || css.webkitBackdropFilter, content: css.content }
  })
  assert.equal(await phone.getAttribute('data-soft-rim'), 'thin')
  assert.notEqual(rim.content, 'none')
  assert.equal(rim.height, '12px')
  const image = () => phone.evaluate(el => el.style.getPropertyValue('--vq-environment'))
  const singlePlate = async () => {
    const list = await phone.locator('.vq-nav-list').evaluate(el => {
      const css = getComputedStyle(el)
      return [css.backgroundColor, css.boxShadow]
    })
    assert.deepEqual(list, ['rgba(0, 0, 0, 0)', 'none'], 'The rows must share the picker glass')
  }
  await singlePlate()
  await page.waitForFunction(() => document.querySelector('#C23 dialog').style.getPropertyValue('--vq-environment'))
  const neutral = await image()
  assert.match(neutral, /data:image\/png/)
  await page.locator('#lab-scenery').evaluate(el => el.click())
  await page.waitForFunction(prev => document.querySelector('#C23 dialog').style.getPropertyValue('--vq-environment') !== prev, neutral)
  assert.match(await image(), /data:image\/png/)
  assert.match(rim.blur, /blur\(2px\)/)
  assert((half.width + 12) * (12 + 12) * 3 ** 2 <= 96000)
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
  await singlePlate()
  await page.waitForFunction(() => {
    const pane = document.querySelector('#C23 dialog[data-full]:not([data-landing])')
    return pane && getComputedStyle(pane).backgroundImage.includes('data:image/png')
  })
  await sheet.getByRole('button', { name: '南京' }).tap()
  assert.match(await sheet.locator('output').innerText(), /南京/)
  await sheet.locator('dialog').waitFor({ state: 'hidden' })
}

async function resizePicker(page) {
  const card = page.locator('#C23')
  const panel = card.locator('dialog')
  await card.locator('[aria-controls=vq-city-picker][aria-haspopup=dialog]').tap()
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
      assert.equal(clear.blur, 'none')
    } else {
      // Density changes diffusion on live glass, without a colour wash.
      assert.notDeepEqual(clear, tinted)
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
  const menu = page.locator('#C19')
  await menu.locator('.vq-glass-source').click()
  const sample = await menu.evaluate(async node => {
    const panel = node.querySelector('.vq-float')
    await Promise.all(panel.getAnimations().map(a => a.finished))
    const full = panel.getBoundingClientRect()
    panel.querySelector('[data-value=star]').click()
    const departing = document.querySelector('[data-depart=desktop]')
    const anim = departing.getAnimations()[0]
    anim.pause()
    anim.currentTime = 119
    const box = departing.getBoundingClientRect()
    const alpha = Number(getComputedStyle(departing).opacity)
    anim.finish()
    return { ratio: box.width / full.width, alpha }
  })
  assert(Math.abs(sample.ratio - 1) < .01)
  assert(sample.alpha > .2 && sample.alpha < .4)
  await calloutPath(page)
}

async function calloutPath(page) {
  const card = page.locator('#C20')
  await card.scrollIntoViewIfNeeded()
  const { source, full, enter, exit, focused } = await card.evaluate(async node => {
    const trigger = node.querySelector('.vq-glass-source')
    const panel = node.querySelector('.vq-float')
    const geometry = el => {
      const { x, y, width: w, height: h } = el.getBoundingClientRect()
      return { x: x + w / 2, y: y + h / 2, w, h, opacity: Number(getComputedStyle(el).opacity) }
    }
    const record = async () => {
      const clock = panel.getAnimations().find(a => a.id === 'vq-morph')
      clock.pause()
      const path = Array.from({ length: 21 }, (_, i) => {
        clock.currentTime = clock.effect.getTiming().duration * Math.min(.99999, i / 20)
        return geometry(panel)
      })
      clock.finish()
      await clock.finished
      return path
    }
    const source = geometry(trigger)
    trigger.click()
    const enter = await record()
    const full = geometry(panel)
    panel.querySelector('[data-close]').click()
    const exit = await record()
    return { source, full, enter, exit, focused: document.activeElement === trigger }
  })
  const close = (a, b, tolerance = 1) => {
    for (const k of ['x', 'y', 'w', 'h']) assert(Math.abs(a[k] - b[k]) < tolerance, k + ': ' + JSON.stringify({ a, b }))
  }
  assert(focused)
  close(enter[0], source)
  close(enter[20], full)
  close(exit[0], full)
  close(exit[20], source)
  assert(enter[0].opacity < .18 && exit[20].opacity < .18 && enter[20].opacity > .99)
  const distance = rect => Math.hypot(rect.x - source.x, rect.y - source.y)
  for (let i = 0; i <= 20; i++) {
    close(enter[i], exit[20 - i], 2)
    // Exclude the small edge crest and the final squeeze at contact.
    if (i < 6 || i > 17) continue
    assert(exit[i].w < exit[i - 1].w && exit[i].h < exit[i - 1].h)
    assert(distance(exit[i]) < distance(exit[i - 1]))
  }
}

async function menuSettings(page) {
  await page.locator('[data-grade=L1]').evaluate(el => el.click())
  const trigger = page.locator('#C19 [aria-controls=vq-file][aria-haspopup=menu]')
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
    assert.equal((await material(layer)).blur, 'none')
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
