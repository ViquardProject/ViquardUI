import assert from 'node:assert/strict'
import { retained } from './retained-glass.mjs'

// Allow the viewport change and its intersection notifications to finish
// before measuring the first frame of the inner list's own scroll.
const center = node => node.evaluate(async el => {
  el.scrollIntoView({ block: 'center', behavior: 'instant' })
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
})

// Read the bounded optical surface only, never a screenshot of the document.
function sample(list, top) {
  return list.evaluate(async (el, y) => {
    el.scrollTop = y
    el.dispatchEvent(new Event('scroll'))
    await new Promise(requestAnimationFrame)
    const layer = el.parentElement.querySelector('.vq-nav-reflection')
    const canvas = layer.querySelector('canvas')
    if (!canvas) return null
    const { width, height } = canvas
    const image = canvas.getContext('2d').getImageData(0, 0, width, height).data
    const rect = canvas.getBoundingClientRect()
    const row = el.querySelector('div:not([data-vq-heading])')
    const line = (row?.getBoundingClientRect().top ?? 0) - rect.top
    let ink = 0, red = 0, cyan = 0, middle = 0, lowest = 0, light = 0
    for (let i = 0; i < image.length; i += 4) {
      if (image[i + 3] < 5) continue
      ink++
      if (image[i] > 185 && image[i + 1] > 185 && image[i + 2] > 185) light++
      const x = (i / 4 % width) * rect.width / width
      if (x > 54 && x < rect.width - 54) middle++
      if (image[i] > 175 && image[i + 1] < 70) red++
      if (image[i] < 50 && image[i + 2] > 150) {
        cyan++
        const py = (Math.floor(i / 4 / width) + .5) * rect.height / height
        lowest = Math.max(lowest, py - line)
      }
    }
    return { ink, red, cyan, lowest, middle, light, area: width * height }
  }, top)
}

async function provenance(page) {
  const list = page.locator('#C11 [data-vq-reflect]')
  const first = list.locator('div:not([data-vq-heading])').first()
  await center(list)
  await first.evaluate(row => {
    row.style.color = 'rgb(222, 10, 24)'
    row.style.borderTop = '2px solid rgb(4, 180, 222)'
  })
  const words = await sample(list, 82)
  assert(words && words.red > 10, 'The source glyphs should be visible inside the circular edge')
  assert.equal(words.middle, 0, 'The unglazed toolbar title must be outside the effect')
  assert(words.area <= 48000)
  await first.evaluate(row => { row.textContent = '' })
  const blank = await sample(list, 83)
  assert.equal(blank.red, 0, 'Removed glyphs must not be replayed')
  const separator = await sample(list, 57)
  assert(separator.cyan > 8 && separator.lowest > 2, 'The original 2px rule should bend beyond its source edge')
  assert.equal(separator.middle, 0)
  const surface = page.locator('#C11 .vq-nav-reflection canvas')
  await retained(surface)
  await list.evaluate(el => el.closest('.vq-nav').setAttribute('data-private',''))
  await surface.waitFor({state:'detached'})
  await list.evaluate(el => el.closest('.vq-nav').removeAttribute('data-private'))
  await surface.waitFor()
  await center(page.locator('#C35'))
  await surface.waitFor({state:'detached'})
  await center(list)
  await surface.waitFor()
}

async function playerInk(list, layer, y) {
  const row = list.locator('[data-track]').first()
  const value = await row.innerText()
  await row.evaluate(node => { node.style.color = 'rgb(222, 10, 24)' })
  try {
    const colored = await sample(list,y)
    assert(colored?.red > 10, 'C16 must use the current track ink')
    await row.evaluate(node => { node.textContent = '' })
    assert.equal((await sample(list,y))?.red, 0, 'A cleared track must also lose its diffuse red halo')
    await row.evaluate((node, text) => { node.textContent = text },value)
    assert((await sample(list,y))?.red > 10)
    await list.evaluate(node => node.setAttribute('data-private',''))
    await layer.waitFor({state:'detached'})
  } finally {
    await row.evaluate((node, text) => {
      node.textContent = text
      node.style.removeProperty('color')
    },value)
    await list.evaluate(node => node.removeAttribute('data-private'))
  }
  await layer.waitFor()
  assert.equal((await sample(list,y))?.red, 0, 'C16 must not reuse a pre-privacy texture')
}

async function controls(page) {
  for (const [id, y] of [['C10', 30], ['C16', 43], ['C18', 31], ['C32', 24]]) {
    const list = page.locator('#' + id + ' :is(.vq-nav-scroll,.vq-data-scroll)')
    await center(list)
    const pixels = await sample(list, y)
    assert(pixels?.ink > 10 && pixels.area <= 48000, id + ' must show a bounded edge while scrolling')
    if (id === 'C32') {
      const strip = await page.locator('#C32 .vq-nav-reflection canvas').boundingBox()
      const port = await list.boundingBox()
      assert(Math.abs(strip.x - port.x) + Math.abs(strip.width - port.width) < 1, 'The strip must fit the actual table')
    }
    await list.dispatchEvent('pointercancel')
    const layer = page.locator('#' + id + ' .vq-nav-reflection canvas')
    await retained(layer)
    await list.evaluate(el => el.removeAttribute('data-vq-reflect'))
    await layer.waitFor({state:'detached'})
    await list.evaluate(el => el.setAttribute('data-vq-reflect',''))
    await layer.waitFor()
    if (id === 'C16') await playerInk(list,layer,y)
    if (id === 'C10' && await page.evaluate(() => matchMedia('(min-width: 701px)').matches)) {
      assert.equal(await sample(list, 0), null, 'No reflection above the first row at rest')
      await page.locator('#C10 nav [data-key=heart]').click()
      assert.equal(await list.locator('strong').innerText(), '收藏夹')
      assert.equal(await layer.count(), 0)
      assert((await sample(list, 30))?.ink > 10, 'Scrolling the new route must restore its optical strip')
    }
  }
  const table = page.locator('#C18 [data-vq-reflect]')
  await page.locator('[data-grade=L2]').click()
  await center(table)
  const fine = await sample(table, 83)
  assert(fine?.ink > 5 && fine.area <= 96000)
  await page.locator('[data-grade=L0]').click()
  await center(table)
  assert.equal(await sample(table, 135), null)
  await page.locator('[data-grade=L1]').click()
  await center(table)
  await table.hover()
  await page.mouse.wheel(0, 52)
  await page.waitForFunction(() => document.querySelector('#C18 [data-vq-reflect]').scrollTop > 135)
  await retained(page.locator('#C18 .vq-nav-reflection canvas'))
}

// Simulate a WebKit rubber-band offset independently of platform gesture
// support. A measurement made at the limit must survive the return trip.
async function rebound(table) {
  const rest = await sample(table, 1e4)
  const stretched = await table.evaluate(async el => {
    const top = el.scrollTop + 27
    const shift = el.querySelector('tbody').animate({ translate: ['0 -27px','0 -27px'] }, 1000)
    shift.pause()
    Object.defineProperty(el, 'scrollTop', { configurable: true, value: top })
    try {
      el.setAttribute('data-vq-reflect', '')
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      const holder = el.parentElement.querySelector('.vq-nav-reflection span')
      return holder.style.getPropertyValue('--vq-scroll-y') === -top + 'px'
    } finally {
      shift.cancel()
      delete el.scrollTop
    }
  })
  assert(stretched, 'Optical coordinates should include the elastic offset')
  const returned = await sample(table, 1e4)
  assert.equal(returned?.ink, rest?.ink, 'No stale projection once the rows settle')
}

async function touch(page) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#lab-theme').click()
  const table = page.locator('#C18 [data-vq-reflect]')
  await center(table)
  await rebound(table)
  const dark = await sample(table, 31)
  assert(dark?.light > 8, 'A dark surface needs the light ink of its own rows')
  if (page.context().browser().browserType().name() !== 'chromium') return
  const layer = page.locator('#C18 .vq-nav-reflection canvas')
  await retained(layer)
  const session = await page.context().newCDPSession(page)
  const box = await table.boundingBox()
  const send = (type, dy) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: dy === undefined ? [] : [{ x: box.x + box.width / 2, y: box.y + box.height - 12 - dy }]
  })
  try {
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await send('touchStart', 0)
    await send('touchMove', 39)
    await send('touchMove', 74)
    await page.waitForFunction(() => document.querySelector('#C18 [data-vq-reflect]').scrollTop > 31)
    assert(await table.evaluate(el => el.scrollTop > 31), 'Native touch scrolling must still own the list')
    await send('touchCancel')
    await retained(layer)
  } finally {
    await session.detach()
  }
}

export async function check(page) {
  await provenance(page)
  await controls(page)
  await touch(page)
}
