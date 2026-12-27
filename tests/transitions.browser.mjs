import assert from 'node:assert/strict'

async function railPixels(page, thumb) {
  const bounds = await thumb.boundingBox()
  const clip = { x: Math.round(bounds.x + bounds.width / 2) - 22,
    y: Math.round(bounds.y + bounds.height / 2) - 1, width: 44, height: 3 }
  const data = await page.screenshot({ clip, scale: 'css' })
  return page.evaluate(async src => {
    const image = new Image()
    image.src = src
    await image.decode()
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(image, 0, 0)
    const pixels = ctx.getImageData(0, 1, 44, 1).data
    const blue = []
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 2] - pixels[i] > 115) blue.push(i / 4)
    }
    return { first: blue[0], last: blue.at(-1), count: blue.length, center: pixels[22 * 4] }
  }, 'data:image/png;base64,' + data.toString('base64'))
}

async function edges(page, rtl) {
  const card = page.locator('#C04')
  await card.evaluate((el, dir) => {
    el.dir = dir
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, rtl ? 'rtl' : 'ltr')
  const path = await card.locator('.vq-adjust-path').boundingBox()
  const value = card.locator('input[type=range]')
  const thumb = card.locator('.vq-adjust-thumb')
  const px = n => path.x + path.width * (rtl ? 1 - n : n)
  const y = path.y + path.height / 2
  await page.mouse.move(px(Number(await value.inputValue()) / 100), y)
  await page.mouse.down()
  await page.mouse.move(px(0), y)
  const hold = expected => page.waitForFunction(target => {
    const card = document.querySelector('#C04')
    const cap = card.querySelector('.vq-adjust-thumb')
    return card.querySelector('input[type=range]').value === String(target) &&
      cap.style.getPropertyValue('--vq-lens-glow') === '1' && !cap.parentElement.style.transform
  }, expected)
  await hold(0)
  const empty = await railPixels(page, thumb)
  assert.equal(empty.count, 0, 'zero leaves no false blue cap')
  assert(empty.center < 100, 'raised track remains dark')
  await page.mouse.move(px(.05), y)
  await hold(5)
  const near = await railPixels(page, thumb)
  assert(near.count >= 7 && near.count < 22, 'continuous ink through the rim near the endpoint')
  assert(rtl ? near.last >= 42 : near.first <= 1, 'the actual ink side follows direction')
  await page.mouse.move(px(1), y)
  await hold(100)
  const full = await railPixels(page, thumb)
  assert(full.count >= 37, 'the fill reaches the physical cap')
  await page.mouse.move(px(1.06), y)
  await page.waitForFunction(() => Number(document.querySelector('#C04 .vq-adjust-path')
    .style.getPropertyValue('--vq-thin') || 1) < .94)
  assert.equal(await value.inputValue(), '100')
  const beyond = await thumb.boundingBox()
  const delta = (beyond.x + beyond.width / 2 - px(1)) * (rtl ? -1 : 1)
  assert(delta > 0 && delta <= 14, 'only the shell yields beyond the end stop')
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelector('#C04 .vq-adjust-thumb')
    .style.getPropertyValue('--vq-lens-glow') === '0')
}

async function titles(page) {
  const card = page.locator('#C11')
  const scroll = card.locator('.vq-nav-scroll')
  // A remote boundingBox can subtract two rounded floats. Read both widths
  // with DOMRect, so subpixel columns receive the same exact comparison.
  const restore = await card.locator('header').evaluate(node => {
    const {x,width} = node.getBoundingClientRect()
    return {x,width}
  })
  async function position(y) {
    return scroll.evaluate(async (node, y) => {
      node.scrollTop = y
      node.dispatchEvent(new Event('scroll'))
      await new Promise(requestAnimationFrame)
      const bar = node.parentElement.querySelector('.vq-nav-crumbs')
      return {
        title: Number(getComputedStyle(bar.querySelector('strong')).opacity),
        path: !bar.querySelector('[data-vq-path]').hidden,
        x: bar.getBoundingClientRect().x,
        width: bar.getBoundingClientRect().width,
      }
    }, y)
  }
  const start = await position(0), mid = await position(35), end = await position(62)
  assert(start.path && start.title === 0 && mid.title > 0 && mid.title < 1)
  assert.equal(end.title, 1)
  assert(!end.path)
  assert.equal(end.x, restore.x)
  assert.equal(end.width, restore.width)
  assert.deepEqual(await position(35), mid)
  assert.deepEqual(await position(0), start)
  await card.locator('button[data-level="1"]').click()
  assert.equal(await card.locator('[aria-current]').textContent(), '设计')
  assert.equal(await scroll.evaluate(n => n.scrollTop), 0)
}

async function tabs(page) {
  // Prior drag samples can trigger automatic fallback. Measure the motion tier explicitly.
  await page.locator('[data-grade=L1]').evaluate(button => button.click())
  await page.waitForSelector('html[data-tier=L1] #C09 [data-vq-liquid] > .vq-nav-glass')
  const rail = page.locator('#C09 [role=tablist]')
  const tabs = rail.locator('[role=tab]')
  assert((await tabs.first().boundingBox()).height >= 44)
  assert((await rail.locator('.vq-nav-glass').boundingBox()).height <= 34)
  await tabs.nth(1).hover()
  await page.mouse.down()
  await page.waitForTimeout(130)
  assert.equal(await rail.evaluate(n => Number(n.style.getPropertyValue('--vq-position'))), 0)
  await page.mouse.up()
  await tabs.nth(2).evaluate(n => n.click())
  await tabs.first().evaluate(n => n.click())
  assert.equal(await page.locator('#C09 [role=tabpanel]:visible').count(), 1)
  assert.equal(await tabs.first().getAttribute('aria-selected'), 'true')
  await page.waitForFunction(() => !document.querySelector('#C09 canvas'))
  const current = page.locator('#C10 .vq-nav-face .vq-nav-print svg').first()
  // Read the resolved colour in sRGB, independent of CSS serialization.
  // Selected icons use 78% of the theme accent and 22% of the text colour.
  async function checkInk(accent, ink) {
    const rgba = await current.evaluate(el => {
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.fillStyle = getComputedStyle(el).color
      ctx.fillRect(0,0,1,1)
      return [...ctx.getImageData(0,0,1,1).data]
    })
    assert.equal(rgba[3],255)
    accent.forEach((v,i) => assert(Math.abs(rgba[i] - (v*.78 + ink[i]*.22)) <= 1, 'Dock icon colour ' + rgba))
  }
  await checkInk([100,184,255], [247,247,248])
  await tabs.first().hover()
  await page.mouse.down()
  await rail.locator('canvas').waitFor()
  await page.locator('#lab-theme').evaluate(n => n.click())
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  await page.mouse.up()
  await rail.locator('canvas').waitFor({ state: 'detached' })
  await checkInk([0,98,201], [28,28,30])
}

export async function check(page) {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForSelector('html[data-theme="dark"][data-tier="L1"]')
  await edges(page, false)
  await edges(page, true)
  await titles(page)
  await tabs(page)
}
