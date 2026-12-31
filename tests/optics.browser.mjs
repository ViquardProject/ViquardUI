import assert from 'node:assert/strict'
import { paintedFrame } from './nav-optics.mjs'

async function drag(page) {
  const node = page.locator('#lab-lens')
  const initial = await node.boundingBox()
  await node.focus()
  await node.press('ArrowLeft')
  const moved = await node.boundingBox()
  assert(Math.abs(initial.x - moved.x - 8) < .5)
  const x = moved.x + moved.width / 2
  const y = moved.y + moved.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 52, y + 8)
  await page.mouse.up()
  assert(Math.abs((await node.boundingBox()).x - moved.x + 52) < .5)
}

async function measure(page, shot, reference) {
  return page.evaluate(async ([data, baseline]) => {
    const img = new Image()
    img.src = data
    await img.decode()
    const canvas = document.createElement('canvas')
    const size = canvas.width = canvas.height = img.width
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const { data: pixels } = ctx.getImageData(0, 0, size, size)
    const bare = new Image()
    bare.src = baseline
    await bare.decode()
    ctx.drawImage(bare, 0, 0)
    const plain = ctx.getImageData(0, 0, size, size).data
    let colored = 0, gray = 0, displaced = 0, baselineColor = 0
    for (let i = 0; i < size * size; i++) {
      const d = Math.hypot(i % size - size / 2, Math.floor(i / size) - size / 2) * 2 / size
      if (d < .7 || d > .95) continue
      const red = pixels[i*4], blue = pixels[i*4 + 2]
      if (Math.abs(red - blue) > 38) colored++
      if (Math.abs(red - blue) < 18) gray++
      if (Math.abs(plain[i*4] - plain[i*4 + 2]) > 38) baselineColor++
      if (plain[i*4+1] < 55 && pixels[i*4+1] > 170) displaced++
    }
    return { colored, gray, displaced, baselineColor }
  }, [shot, reference].map(s => 'data:image/png;base64,' + s.toString('base64')))
}

async function sample(page) {
  const lens = page.locator('#lab-lens')
  const c = page.locator('#lab-lens canvas')
  assert(await c.evaluate(el => el.width * el.height <= 96000 && el.width > 0))
  for (let i = 0; i < 3; i++) await page.locator('#lab-change').click()
  await page.waitForFunction(() => document.querySelector('#lab-hero[data-grid] #lab-lens canvas'))
  const clip = await lens.boundingBox()
  const idle = await paintedFrame(page, { clip })
  await page.mouse.move(clip.x + clip.width / 2, clip.y + clip.height / 2)
  await page.mouse.down()
  await page.waitForFunction(() => document.querySelector('#lab-lens:not([data-lifting])')?.style.getPropertyValue('--lab-lift') === '1')
  const image = await paintedFrame(page, { clip })
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('#lab-lens:not([data-lifting])')?.style.getPropertyValue('--lab-lift') === '0')
  const released = await paintedFrame(page, { clip })
  // Physically move the entire lens out of the reference patch. Opacity-only
  // changes may stay in a cached compositor surface during capture.
  for (let i = 0; i < 8; i++) await lens.press('Shift+ArrowLeft')
  const moved = await lens.boundingBox()
  assert(moved.x + moved.width < clip.x)
  const plain = await paintedFrame(page, { clip })
  assert(!image.equals(plain))
  const result = await measure(page, image, plain)
  const quiet = await measure(page, idle, plain)
  const settled = await measure(page, released, plain)
  console.log('Optical grid annulus', result, { idle: quiet.colored, released: settled.colored })
  assert(result.colored > quiet.colored && result.colored > settled.colored)
  assert(result.colored > 30 && result.gray > 1000)
  assert(result.displaced > 100 && result.baselineColor === 0)
  const axis = page.locator('#C04 .vq-adjust-path')
  const pos = await axis.boundingBox()
  await page.mouse.move(pos.x + pos.width * .62, pos.y + 3)
  await page.mouse.down()
  await page.waitForSelector('#C04 canvas')
  assert.equal(await page.locator('canvas').count(), 1)
  await page.mouse.move(pos.x + pos.width * .72, pos.y + 3)
  await page.mouse.up()
  await page.waitForSelector('#lab-lens canvas')
  assert.equal(await page.locator('#C04 input[type=range]').inputValue(), '72')
  const lost = await c.evaluate(el => {
    const ext = el.getContext('webgl2').getExtension('WEBGL_lose_context')
    ext?.loseContext()
    return !!ext
  })
  if (lost) await page.waitForSelector('html[data-tier=L1]')
}

export async function check(page) {
  assert.equal(await page.locator('canvas').count(), 0)
  await page.locator('#lab-options').click()
  await page.locator('#lab-specimen').check()
  await page.waitForSelector('#lab-hero:not([hidden]) .lab-zoom[data-warp]')
  await page.locator('#lab-free').click()
  await drag(page)
  await page.locator('#lab-optics').click()
  await page.waitForFunction(() => document.querySelector('#lab-lens canvas') ||
    document.querySelector('#lab-state').textContent.includes('不可用'))
  const tier = await page.locator('html').getAttribute('data-tier')
  console.log('Renderer:', tier, await page.locator('#lab-state').textContent())
  // The regular suite requires an optical-capable engine. Unaccelerated
  // fallback is exercised independently by the disabled-WebGL smoke test.
  assert.equal(tier, 'L2', 'Full optical replay requires WebGL2')
  await sample(page)
  await page.locator('[data-grade=L0]').click()
  assert.equal(await page.locator('canvas').count(), 0)
  await drag(page)
}
