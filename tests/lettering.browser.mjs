import assert from 'node:assert/strict'

// The same lens position with and without a visible glyph. A wallpaper-only
// shader produces identical pixels. No comparison against the renderer itself.
async function letteringPixels(page, a, b) {
  const data = [a, b].map(bytes => 'data:image/png;base64,' + bytes.toString('base64'))
  return page.evaluate(async urls => {
    const images = await Promise.all(urls.map(async url => {
      const img = new Image()
      img.src = url
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return ctx.getImageData(0, 0, img.width, img.height)
    }))
    const [{ width: w, height: h, data: first }, { data: second }] = images
    let center = 0, rim = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const radius = Math.hypot((x+.5)/w-.5, (y+.5)/h-.5)*2
      const i = (y*w+x)*4
      const difference = Math.abs(first[i] - second[i]) + Math.abs(first[i+1] - second[i+1])
      if (difference < 70) continue
      if (radius < .67) center++
      if (radius > .8 && radius < .965) rim++
    }
    return { center, rim }
  }, data)
}

async function dragTo(page, x, y) {
  const lens = page.locator('#lab-lens')
  const start = await lens.boundingBox()
  await page.mouse.move(start.x + start.width/2, start.y + start.height/2)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 7 })
  await page.mouse.up()
}

async function capture(page, name) {
  if (!process.argv.includes('--visual')) return
  const engine = page.context().browser().browserType().name()
  await page.screenshot({ path: 'artifacts/' + engine + '-' + name + '.png' })
}

async function inspectPage(page) {
  const lens = page.locator('#lab-lens')
  const heading = page.locator('#C03 h3')
  const label = await heading.boundingBox()
  await dragTo(page, label.x + label.width/2, label.y + label.height/2)
  assert(await lens.evaluate(el => el.hasAttribute('data-free')))
  await capture(page, 'floating')
  const first = await lens.screenshot()
  await heading.evaluate(el => { el.textContent = '玻璃文字 反光' })
  const second = await lens.screenshot()
  const r = await letteringPixels(page, first, second)
  console.log('Gallery heading reflected in page lens', r)
  assert(r.center > 100, 'The live title in a gallery card must reach the lens')
  await page.evaluate(() => window.scrollBy(0, 130))
  const third = await lens.screenshot()
  assert((await letteringPixels(page, second, third)).center > 100)
  await page.locator('#lab-home').click()
  assert(await page.locator('#lab-home').isHidden())
  assert.equal(await page.locator('.lab-reading').count(), 0)
}

export async function check(page) {
  const lens = page.locator('#lab-lens')
  assert(await lens.isHidden())
  await page.locator('#C33').evaluate(card => card.scrollIntoView({ block: 'center' }))
  await page.locator('#lab-options').click()
  await page.locator('#lab-specimen').check()
  await page.waitForSelector('#lab-hero:not([hidden]) .lab-zoom[data-warp]')
  // Wait for both the specimen and the outgoing settings panel to settle before hit-testing.
  await page.locator('#lab-settings').waitFor({state:'hidden'})
  await page.locator('#lab-free').click()
  await lens.click({trial:true})
  const title = page.locator('#lab-hero h2')
  const box = await title.boundingBox()
  const start = await lens.boundingBox()
  const header = await page.locator('.lab-toolbar').boundingBox()
  assert(start.y >= header.y + header.height - 1, 'Opening the specimen must reveal the entire lens below the toolbar')
  await page.mouse.move(start.x + start.width/2, start.y + start.height/2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * .52, box.y + box.height / 2, { steps: 6 })
  await page.waitForFunction(() => document.querySelector('#lab-lens:not([data-lifting])')?.style.getPropertyValue('--lab-lift') === '1')
  const before = await lens.screenshot()
  const echo = lens.locator('.lab-return')
  await echo.evaluate(el => { el.style.visibility = 'hidden' })
  const single = await lens.screenshot()
  await echo.evaluate(el => el.style.removeProperty('visibility'))
  const reflected = await letteringPixels(page, before, single)
  console.log('Isolated reflected glyph pixels', reflected)
  assert(reflected.center === 0 && reflected.rim > 10, 'Reflected glyphs should only change the rim')
  await title.evaluate(el => { el.textContent = 'IIII IIII IIII' })
  const after = await lens.screenshot()
  const r = await letteringPixels(page, before, after)
  console.log('Changed title pixels under lens', r)
  assert(r.center > 150 && r.rim > 20, 'The lens must show the live title through the center and return its light at the rim')
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('#lab-lens:not([data-lifting])')?.style.getPropertyValue('--lab-lift') === '0')
  await page.locator('#lab-edit').click()
  const input = page.locator('#lab-copy input')
  await input.fill('流动玻璃')
  await input.press('Enter')
  assert.equal(await title.textContent(), '流动玻璃')
  await page.locator('#lab-optics').click()
  await lens.locator('canvas').waitFor()
  const rect = await lens.boundingBox()
  assert(rect.y >= header.y + header.height - 1, 'Changing the optical tier must not move the lens above the toolbar')
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
  await page.mouse.down()
  await page.waitForFunction(() => document.querySelector('#lab-lens:not([data-lifting])')?.style.getPropertyValue('--lab-lift') === '1')
  await capture(page, 'glyphs')
  const first = await lens.screenshot()
  await title.evaluate(el => { el.textContent = 'Viquard UI' })
  await lens.locator('canvas').waitFor()
  const enhanced = await letteringPixels(page, first, await lens.screenshot())
  console.log('Changed WebGL title pixels', enhanced)
  assert(enhanced.center > 150 && enhanced.rim > 20)
  await page.mouse.up()
  await inspectPage(page)
}
