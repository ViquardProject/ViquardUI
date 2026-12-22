import assert from 'node:assert/strict'

const pair = '#C37 .vq-union [aria-haspopup=menu]'
const tool = '#C12 .vq-tools [data-tool=edit]'

async function center(target) {
  await target.evaluate(async el => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  })
}

async function surface(target, pseudo) {
  return target.evaluate(async (el, part) => {
    await new Promise(requestAnimationFrame)
    await Promise.allSettled(el.getAnimations({ subtree:true }).map(a => a.finished))
    const style = getComputedStyle(el, part)
    const match = style.backgroundColor.match(/^rgba\(.*?,\s*([\d.]+)\)$/)
    return {
      alpha: match ? Number(match[1]) : style.backgroundColor === 'transparent' ? 0 : 1,
      image: style.backgroundImage,
      opacity: Number(style.opacity),
      shadow: style.boxShadow,
      filter: style.backdropFilter || style.webkitBackdropFilter || 'none',
    }
  }, pseudo)
}

// A shared surface lights up locally. Verify the strongest stop against
// the same opacity budget and ensure there is no hard disc underneath.
function peak(selector, surface) {
  if (selector !== pair) return surface.alpha
  assert.equal(surface.alpha, 0)
  assert.match(surface.image, /^radial-gradient\(/)
  const stops = [...surface.image.matchAll(/rgba\([^)]+,\s*([\d.]+)\)|transparent/g)]
  assert.equal(stops.length, 2, surface.image)
  assert.equal(Number(stops[1][1] ?? 0), 0)
  return Number(stops[0][1])
}

async function inline(page, selector) {
  const target = page.locator(selector)
  await center(target)
  await target.hover()
  await page.locator(selector + '[data-vq-lit]').waitFor()
  const hover = peak(selector, await surface(target))
  assert(hover <= .05, selector + ' darkened its entire hit area')
  const light = await surface(target, '::after')
  assert.equal(light.shadow, 'none')
  assert.equal(light.filter, 'none')
  assert(light.opacity > 0 && light.opacity <= .55)
  await page.mouse.down()
  const press = peak(selector, await surface(target))
  assert(press > hover && press <= .075, selector + ' press must remain translucent')
  await page.mouse.move(1, 1)
  await page.mouse.up()
  assert.equal(await target.getAttribute('data-vq-lit'), null)
  assert.equal((await surface(target, '::after')).opacity, 0)
}

async function state(page) {
  const bold = page.locator('#C36 [data-command=bold]')
  await center(bold)
  await bold.hover()
  const preview = await surface(bold, '::before')
  assert(preview.alpha * preview.opacity < .05 && preview.shadow === 'none')
  await bold.click()
  assert.equal(await bold.getAttribute('aria-pressed'), 'true')
  assert((await surface(bold, '::before')).alpha >= .5, 'selected items keep the selection colour')
  const link = page.locator('#C33 [href="#C33-1"].vq-page-dot')
  await center(link)
  await link.hover()
  assert.equal((await surface(link)).alpha, 0)
  assert((await surface(page.locator('#C33 .vq-page-control'), '::before')).alpha <= .46)
  const checkbox = page.locator('#C07 label').first()
  await center(checkbox)
  await checkbox.click()
  await page.mouse.move(1, 1)
  await page.locator('#C07 [data-vq-pulse]').waitFor({ state: 'detached' })
  assert.equal((await surface(checkbox, '::before')).opacity, 0)
}

async function focus(page) {
  const more = page.locator(pair)
  await center(more)
  await more.hover()
  await page.locator(pair + '[data-vq-lit]').waitFor()
  await page.evaluate(() => window.scrollBy({ top: 120, behavior: 'instant' }))
  await page.locator(pair + '[data-vq-lit]').waitFor({ state: 'detached' })
  await page.mouse.move(1, 1)
  // WebKit on macOS skips ordinary buttons on Tab unless full keyboard access is enabled.
  await page.locator('#C37 .vq-union [data-primary]').focus()
  const webkit = page.context().browser().browserType().name() === 'webkit'
  await page.keyboard.press(webkit && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab')
  assert(await more.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'))
  await page.keyboard.press('Enter')
  await page.locator('#C37 [role=menu]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#C37 [role=menu]').waitFor({ state: 'hidden' })
  assert(await more.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'))
}

export async function check(page) {
  await page.locator('[data-grade=L2]').click()
  for (const theme of ['light','dark']) {
    await page.evaluate(t => { document.documentElement.dataset.theme = t }, theme)
    await inline(page, tool)
    await inline(page, pair)
  }
  await state(page)
  await focus(page)
}
