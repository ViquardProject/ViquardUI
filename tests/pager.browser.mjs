import assert from 'node:assert/strict'

const nav = '#C33 .vq-page-control'
const strip = '#C33 .vq-page-strip'

async function dot(page, number) {
  const link = page.locator(nav + ' .vq-page-dot').nth(number - 1)
  await link.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const box = await link.boundingBox()
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function committed(page, number) {
  await page.locator(nav + ' [aria-current=page][href="#C33-' + number + '"]').waitFor()
  assert.equal(await page.locator(nav + ' [data-page-on]').textContent(), String(number))
  assert((await page.locator('#C33 output').textContent()).startsWith('第 ' + number + ' 页'))
}

async function pointer(page) {
  await page.locator('[data-grade=L1]').click()
  const links = page.locator(nav + ' .vq-page-dot')
  await links.nth(2).click()
  await committed(page, 3)
  await page.keyboard.press('Home')
  await committed(page, 1)
  const start = await dot(page, 1)
  const end = await dot(page, 3)
  const original = page.url()
  const scrub = async () => {
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(end.x + 24, end.y, { steps: 3 })
    await page.locator(nav + '[data-tracking] [data-page-on][href="#C33-3"]').waitFor()
    assert.equal(page.url(), original)
    assert.equal(await page.locator(nav + ' [aria-current]').textContent(), '1')
    const preview = await page.locator(strip).evaluate(el => {
      const box = el.getBoundingClientRect()
      const offset = el.parentElement.getBoundingClientRect().x - box.x
      return {
        tracking: el.hasAttribute('data-tracking'), position: Number(el.style.getPropertyValue('--vq-page')),
        aligned: Math.abs(offset - 2 * box.width) < 1, animations: el.getAnimations().map(a => a.playState),
      }
    })
    assert.deepEqual(preview, { tracking: true, position: 2, aligned: true, animations: [] })
  }
  await scrub()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await committed(page, 1)
  await scrub()
  await page.mouse.up()
  await committed(page, 3)
  await page.goBack()
  await committed(page, 1)
  assert.equal(page.url(), original)
}

async function edge(page) {
  const first = await dot(page, 1)
  const link = page.locator(nav + ' .vq-page-dot').first()
  const original = await link.boundingBox()
  const hash = page.url()
  await page.mouse.move(first.x, first.y)
  await page.mouse.down()
  await page.locator(nav + '[data-holding]').waitFor()
  await page.mouse.move(first.x - 122, first.y, { steps: 4 })
  await page.waitForFunction(selector => {
    const root = document.querySelector(selector)
    const travel = parseFloat(getComputedStyle(root, '::before').translate)
    const glass = getComputedStyle(root.querySelector('.vq-page-mark'), '::before')
    return travel < -10 && travel > -15 && Number(glass.opacity) > .95 && glass.boxShadow !== 'none'
  }, nav)
  assert.deepEqual(await link.boundingBox(), original, 'Moving the glass must not move the link')
  assert.equal(await page.locator(strip).evaluate(el => el.style.getPropertyValue('--vq-page')), '0')
  // Install the sampler before sending mouseup. Start the clock at
  // dispatch, so transport delays cannot hide the first return frames.
  const release = await page.locator(nav).evaluateHandle(root => {
    const state = { over: 0, done: false, stopped: false }
    window.addEventListener('pointerup', () => {
      const start = performance.now()
      function frame() {
        const value = root.style.getPropertyValue('--vq-page-pull')
        if (!value || performance.now() - start > 1800) {
          state.stopped = !value
          state.done = true
          return
        }
        state.over = Math.max(state.over, parseFloat(value))
        requestAnimationFrame(frame)
      }
      frame()
    }, { capture: true, once: true })
    return state
  })
  await page.mouse.up()
  await page.waitForFunction(state => state.done, release)
  const result = await release.jsonValue()
  await release.dispose()
  assert(result.stopped && result.over > .25,
    'A resisted endpoint should return through home, then stop ' + JSON.stringify(result))
  assert.equal(page.url(), hash)
  await committed(page, 1)
}

async function swipe(page) {
  const card = page.locator('#C33 .vq-page-content')
  await card.evaluate(el => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
    el.getAnimations({ subtree: true }).forEach(animation => animation.finish())
  })
  const rect = await card.boundingBox()
  const y = rect.y + rect.height / 2
  await page.mouse.move(rect.x + rect.width * .75, y)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * .25, y, { steps: 4 })
  await page.waitForFunction(selector => {
    const el = document.querySelector(selector)
    const pixels = el.parentElement.getBoundingClientRect().x - el.getBoundingClientRect().x
    return Math.abs(pixels / el.offsetWidth - .5) < .025
  }, strip)
  await page.mouse.up()
  await committed(page, 2)
  await page.locator(nav + ' [aria-current]').press('End')
  await committed(page, 3)
}

async function touch(page) {
  const viewport = page.viewportSize()
  const session = await page.context().newCDPSession(page)
  const send = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
  try {
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await page.setViewportSize({ width: 320, height: 700 })
    const first = await dot(page, 1)
    const last = await dot(page, 3)
    await send('touchStart', first)
    await page.locator(nav + '[data-holding]').waitFor()
    await send('touchEnd')
    await committed(page, 3)
    assert.equal(await page.locator(nav).getAttribute('data-holding'), null)
    await send('touchStart', first)
    await send('touchEnd')
    await committed(page, 2)
    const touchStyles = await page.locator(nav).evaluate(el => [
      getComputedStyle(el).webkitTapHighlightColor,
      getComputedStyle(el.querySelector('.vq-page-dot')).backgroundColor,
    ])
    assert.deepEqual(touchStyles, ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'])
    const middle = await dot(page, 2)
    await send('touchStart', middle)
    await send('touchMove', last)
    await page.locator(nav + ' [data-page-on][href="#C33-3"]').waitFor()
    await send('touchCancel')
    await committed(page, 2)
    await send('touchStart', middle)
    await send('touchMove', first)
    await page.locator(nav + ' [data-page-on][href="#C33-1"]').waitFor()
    await send('touchEnd')
    await committed(page, 1)
    await send('touchStart', first)
    await send('touchMove', { x: first.x + 2, y: first.y - 64 })
    await send('touchEnd')
    await committed(page, 1)
    assert.equal(await page.locator(nav).getAttribute('data-tracking'), null)
  } finally {
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: false })
    await session.detach()
    await page.setViewportSize(viewport)
  }
}

// Interrupt a CSS page turn before horizontal intent. The new contact
// pins the displayed fraction, while cancellation keeps the committed URL.
async function basicTurn(page) {
  await page.locator('[data-grade=L0]').click()
  const content = page.locator('#C33 .vq-page-content')
  await content.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  const result = await content.evaluate(el => {
    const strip = el.querySelector('.vq-page-strip')
    const dots = document.querySelectorAll('#C33 .vq-page-dot')
    dots[0].click()
    strip.getAnimations().forEach(a=>a.finish())
    const rect = el.getBoundingClientRect()
    const position = () => (rect.x-strip.getBoundingClientRect().x)/rect.width
    position()
    dots[1].click()
    const move = strip.getAnimations().find(a=>a.transitionProperty==='transform')
    if (!move) throw Error('L0 tap did not move the reading strip')
    move.pause()
    move.currentTime = move.effect.getTiming().duration * .35
    const before = position()
    const pointer = {pointerId:9, isPrimary:true, pointerType:'touch', clientX:rect.x+rect.width/2, bubbles:true}
    el.dispatchEvent(new PointerEvent('pointerdown',pointer))
    const held = position()
    const pinned = strip.hasAttribute('data-tracking') && strip.getAnimations().length === 0
    el.dispatchEvent(new PointerEvent('pointercancel',pointer))
    const released = !strip.hasAttribute('data-tracking')
    return { before, held, pinned, released }
  })
  assert(result.before > 0 && result.before < 1 && Math.abs(result.held-result.before) < .01,JSON.stringify(result))
  assert(result.pinned && result.released,JSON.stringify(result))
  await committed(page,2)
}

async function reduced(page) {
  await page.locator('[data-grade=L0]').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('html[data-motion=reduce]')
  await page.locator('#lab-theme').click()
  await page.evaluate(() => document.documentElement.dir = 'rtl')
  const first = page.locator(nav + ' .vq-page-dot').first()
  await first.press('Home')
  await first.press('ArrowLeft')
  await committed(page, 2)
  assert.equal(await page.locator(strip).evaluate(el => el.getAnimations().length), 0)
  assert(await page.locator(strip).evaluate(el => {
    const box = el.children[1].getBoundingClientRect()
    return Math.abs(box.x - el.parentElement.getBoundingClientRect().x) < 1
  }))
}

export async function check(page) {
  await pointer(page)
  await edge(page)
  await swipe(page)
  if (page.context().browser().browserType().name() === 'chromium') await touch(page)
  await basicTurn(page)
  await reduced(page)
}
