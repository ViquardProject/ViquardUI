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
  await selectTier(page, 'L1', 'C13 travelling selection')
  // A DOM click does not scroll like a user gesture. Offscreen selections
  // update immediately without creating a travelling plate.
  await nav.evaluate(el => el.scrollIntoView({ block:'center', behavior:'instant' }))
  const plate = await nav.evaluate(el => {
    const read = node => {
      const css = getComputedStyle(node)
      return [css.backgroundColor, css.boxShadow]
    }
    const first = el.querySelector('[aria-current]')
    const before = read(first)
    el.querySelector('button:not([aria-current])').click()
    const mark = el.querySelector('.vq-nav-mark')
    if (!mark) throw Error('Expected a travelling plate between visible C13 rows at L1')
    const moving = read(mark)
    const target = read(el.querySelector('[aria-current]'))
    first.click()
    return { before, moving, target }
  })
  assert.deepEqual(plate.moving, plate.before, 'The moving selection carries the same glass')
  assert.deepEqual(plate.target, ['rgba(0, 0, 0, 0)', 'none'], 'Only one selected plate during travel')
  await nav.locator('button').first().focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await card.locator('strong').innerText(), '已收藏')
  assert.equal(await card.locator('span.vq-muted').innerText(), '4 个项目')
}

// Keep the gallery and viewport wide. Only the component's host changes size.
async function host(card, width, compact, font = 16) {
  const measured = await card.evaluate(async (root, [width, font]) => {
    const stage = root.querySelector('.lab-stage')
    stage.style.width = width ? width + 'px' : ''
    document.documentElement.style.fontSize = font === 16 ? '' : font + 'px'
    // Allow layout, the ResizeObserver notification and the shared frame to finish.
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    const visible = selector => stage.querySelector(selector).getClientRects().length > 0
    return [root.querySelectorAll('nav').length, !!root.querySelector('dialog nav'),
      visible('[data-dock]'), visible('[data-fold-rail]'), visible('[aria-haspopup=dialog]')]
  }, [width, font])
  assert.deepEqual(measured, [1, compact, !compact, !compact, compact], 'host ' + width + ', root font ' + font)
}

async function container(card) {
  const trigger = card.locator('.lab-stage [aria-haspopup=dialog]')
  const toggle = card.locator('[data-fold-rail]')
  const dock = card.locator('[data-dock]')
  const panel = card.locator('dialog')
  const focused = control => control.evaluate(el => el === document.activeElement)
  await host(card,345,false)
  await dock.evaluate(el => {
    el.style.cssText = 'height:115px;overflow:auto'
    el.scrollTop = 54
    el.querySelector('[aria-current]').focus({preventScroll:true})
  })
  await host(card,344,true)
  assert(await focused(trigger))
  await host(card,360,true)
  await trigger.click()
  await panel.locator('nav button').last().focus()
  await host(card,361,false)
  assert(await panel.isHidden())
  assert(await focused(dock.locator('nav button').last()))
  assert.equal(await dock.evaluate(el => el.scrollTop),54)
  assert.equal(await dock.locator('[aria-current]').innerText(),'已收藏')
  await dock.evaluate(el => el.removeAttribute('style'))
  await toggle.click()
  await host(card,310,true)
  await trigger.click()
  await host(card,440,false)
  assert(await focused(toggle))
  assert.equal(await toggle.getAttribute('aria-expanded'),'false')
  assert(await dock.evaluate(el => el.inert))
  await toggle.click()
  // The width can stay fixed when text grows or shrinks.
  await host(card,440,true,24)
  await host(card,457,true,24)
  await host(card,458,false,24)
  await host(card,458,true,32)
  await host(card,591,true,32)
  await host(card,592,false,32)
  await host(card,0,false)
}

async function reset(card) {
  await host(card,310,true)
  const cleaned = await card.evaluate(root => {
    const previous = root.querySelector('.vq-nav-split')
    const nav = previous.querySelector('nav')
    const panel = previous.querySelector('dialog')
    previous.querySelector('[aria-haspopup=dialog]').click()
    root.querySelector('.lab-reset').click()
    return !panel.open && !previous.isConnected && previous.querySelector('[data-dock] nav') === nav &&
      !previous.querySelector('.vq-folder-size') && !previous.hasAttribute('data-compact')
  })
  assert(cleaned, 'Disposing a compact drawer should release the dialog and restore its single tree')
  await host(card,310,true)
  await host(card,0,false)
}

async function compact(page, card) {
  await page.setViewportSize({ width: 402, height: 874 })
  const trigger = card.locator('[aria-controls=vq-sidebar][aria-haspopup=dialog]')
  await trigger.waitFor()
  const panel = card.locator('dialog')
  const button = await trigger.boundingBox()
  assert.equal(button.width, 140)
  assert.equal(button.height, 54)
  await trigger.click()
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
  const bounds = await panel.boundingBox()
  assert.deepEqual(bounds, { x: 0, y: 0, width: 402, height: 874 })
  assert.equal(await panel.locator('form').evaluate(el => getComputedStyle(el).backgroundImage), 'none')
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
  const trigger = card.locator('[aria-controls=vq-sidebar][aria-haspopup=dialog]')
  const dialog = card.locator('dialog')
  await selectTier(page,'L0','C13 static')
  await trigger.click()
  assert.equal(await dialog.locator('[data-depart]').isVisible(),false)
  assert.equal(await dialog.locator('[data-index]').evaluate(el=>el.getBoundingClientRect().left),0)
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await selectTier(page,'L1','C13 travel')
  const points = await card.evaluate(root => {
    root.querySelector('[aria-controls=vq-sidebar][aria-haspopup=dialog]').click()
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
      return [previous.getBoundingClientRect().left, index.getBoundingClientRect().left, +getComputedStyle(index).opacity]
    }
    const samples = [at(63), at(113)]
    for (const effect of motion) effect.finish()
    panel.close()
    return samples
  })
  console.log('C13 travel',points)
  for (const [i, [front, list, opacity]] of points.entries()) {
    assert.equal(opacity,1,'Reversing into a fully opaque drawer should not flash the list')
    assert(Math.abs(front - [221, 317][i]) <= 12, 'The detail edge should track the recorded travel')
    assert(Math.abs(list + (402 - front) * .3) < 2, 'The category list should move with the outgoing detail')
  }
  await card.locator('dialog').waitFor({ state: 'hidden' })
}

async function resize(page, card) {
  await page.locator('#lab-theme').click()
  await card.locator('[aria-controls=vq-sidebar][aria-haspopup=dialog]').click()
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
  await card.locator('[aria-controls=vq-sidebar][aria-haspopup=dialog]').click()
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
  await container(card)
  await reset(card)
  await compact(page, card)
  await travel(page,card)
  await resize(page, card)
}
