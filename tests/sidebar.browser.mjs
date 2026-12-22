import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

async function split(page, card) {
  const nav = card.locator('[data-dock] nav')
  await nav.waitFor()
  const insets = await nav.evaluate(node => {
    const dock = node.parentElement.getBoundingClientRect()
    const split = node.parentElement.parentElement.getBoundingClientRect()
    return [dock.left - split.left, dock.top - split.top, split.bottom - dock.bottom]
  })
  assert(insets.every(distance => distance <= 1.5), 'Leading column should share the outer frame')
  await nav.locator('button').first().focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await card.locator('strong').innerText(), '已收藏')
  assert.equal(await card.locator('span.vq-muted').innerText(), '4 个项目')
}

async function compact(page, card) {
  await page.setViewportSize({ width: 402, height: 874 })
  const trigger = card.locator('[aria-haspopup=dialog]')
  await trigger.waitFor()
  const panel = card.locator('dialog')
  const button = await trigger.boundingBox()
  assert.equal(button.width, 140)
  assert.equal(button.height, 54)
  await trigger.click()
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
  const bounds = await panel.boundingBox()
  assert.deepEqual(bounds, { x: 0, y: 0, width: 402, height: 874 })
  assert.equal(await panel.locator('nav').count(), 1)
  const corners = await panel.locator('nav button').first().evaluate(el => [
    getComputedStyle(el).borderBottomLeftRadius, getComputedStyle(el,'::after').borderBottomLeftRadius,
  ])
  assert.deepEqual(corners, ['0px','10px'], 'Keep the list divider straight, rounding only the contact light')
  assert.deepEqual(await panel.locator('nav button').evaluateAll(list =>
    list.map(el => [el.textContent.trim(), el.offsetHeight])), [['全部文件', 52], ['已收藏', 52], ['最近查看', 52]])
  await panel.locator('nav button').first().focus()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await panel.waitFor({ state: 'hidden' })
  assert.equal(await card.locator('strong').innerText(), '最近查看')
  assert(await trigger.evaluate(node => node === document.activeElement))
  const back = card.locator('button[data-back]')
  await back.click()
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  assert(await back.evaluate(node => node === document.activeElement))
}

async function travel(page,card) {
  const trigger = card.locator('[aria-haspopup=dialog]')
  const dialog = card.locator('dialog')
  await selectTier(page,'L0','C13 static')
  await trigger.click()
  assert.equal(await dialog.locator('[data-depart]').isVisible(),false)
  assert.equal(await dialog.locator('[data-index]').evaluate(el=>el.getBoundingClientRect().left),0)
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await selectTier(page,'L1','C13 travel')
  const points = await card.evaluate(root => {
    root.querySelector('[aria-haspopup=dialog]').click()
    const panel = root.querySelector('dialog')
    const previous = panel.querySelector('[data-depart]')
    const index = panel.querySelector('[data-index]')
    const motion = [previous, index].map(el => el.getAnimations().find(a=>a.effect.getTiming().duration>0))
    if (motion.some(effect=>!effect)) throw Error('Expected both C13 travel animations at L1')
    const at = time => {
      for (const effect of motion) {
        effect.pause()
        effect.currentTime = time + effect.effect.getTiming().delay
      }
      return [previous.getBoundingClientRect().left, index.getBoundingClientRect().left]
    }
    const samples = [at(63), at(113)]
    for (const effect of motion) effect.finish()
    panel.close()
    return samples
  })
  console.log('C13 travel',points)
  for (const [i, [front, list]] of points.entries()) {
    assert(Math.abs(front - [221, 317][i]) <= 12, 'The detail edge should track the recorded travel')
    assert(Math.abs(list + (402 - front) * .3) < 2, 'The category list should move with the outgoing detail')
  }
  await card.locator('dialog').waitFor({ state: 'hidden' })
}

async function resize(page, card) {
  await page.locator('#lab-theme').click()
  await card.locator('[aria-haspopup=dialog]').click()
  await page.setViewportSize({ width: 960, height: 720 })
  await card.locator('[data-dock] nav').waitFor()
  assert.equal(await card.locator('nav').count(), 1)
  assert.equal(await card.locator('[aria-current=page]').innerText(), '最近查看')
  assert(await card.locator('[aria-current=page]').evaluate(el => el === document.activeElement))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('html[data-motion=reduce]')
  await page.setViewportSize({ width: 320, height: 600 })
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl'
    document.documentElement.style.fontSize = '200%'
  })
  await card.locator('[aria-haspopup=dialog]').click()
  const side = card.locator('dialog')
  assert(await side.evaluate(el => {
    const index = el.querySelector('[data-index]')
    return index.scrollWidth <= index.clientWidth &&
      !el.getAnimations({ subtree: true }).some(effect => effect.playState === 'running')
  }), 'No clipping or page travel at double text size with reduced motion')
  await side.locator('[data-safe]').click()
  await side.waitFor({ state: 'hidden' })
}

export async function check(page) {
  const card = page.locator('#C13')
  await split(page, card)
  await compact(page, card)
  await travel(page,card)
  await resize(page, card)
}
