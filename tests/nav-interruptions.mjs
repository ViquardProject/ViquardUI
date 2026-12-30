import assert from 'node:assert/strict'

// Share regrab's paused clock. Move a real pointer over the fixed hit
// cells. In C09 they run right to left, in C10 they run left to right.
async function track(page, id) {
  const rail = page.locator('#' + id + ' .vq-nav-rail')
  const items = rail.locator(':scope > :is(a,button)')
  await items.first().evaluate(el => el.click())
  await rail.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await page.clock.runFor(700)
  const a = await items.first().boundingBox(), b = await items.nth(1).boundingBox()
  const x = a.x + a.width / 2, y = a.y + a.height / 2, pitch = b.x - a.x
  const move = slot => page.mouse.move(x + pitch * slot, y)
  const read = () => rail.evaluate(el => {
    const children = [...el.querySelectorAll(':scope > :is(a,button)')]
    return {
      x: parseFloat(el.style.getPropertyValue('--vq-position')),
      active: children.findIndex(item => item.matches('[aria-current=page],[aria-selected=true]')),
      tracking: el.matches('[data-vq-touch],[data-vq-track]'),
    }
  })
  return { rail, items, read, move, last: await items.count() - 1 }
}

// Neither the down preview nor the click is allowed to paint an
// unvisited detent between two rendered samples.
async function burst(page, { rail, read, move, last }) {
  for (const [slot, gap] of [[last,48],[0,32],[last,80],[1,48],[0,64],[last,32],[1,48]]) {
    await move(slot)
    const before = await read()
    await page.mouse.down()
    assert.equal((await read()).active, before.active)
    await page.mouse.up()
    const after = await read()
    assert.equal(after.x, before.x)
    assert.equal(after.active, slot)
    await page.clock.runFor(gap)
    const { x, tracking } = await read()
    assert(x >= -.04 && x <= last + .04 && !tracking)
    assert.equal(await rail.locator('.vq-nav-glass').count(), 1)
  }
  await page.clock.runFor(700)
  assert.deepEqual(await read(), { x: 1, active: 1, tracking: false })
  assert.equal(await rail.locator('canvas').count(), 0)
  await rail.locator(':scope > :is(a,button)').first().evaluate(el => el.click())
  await page.clock.runFor(700)
}

async function reverse(page, { rail, items, read, move, last }) {
  await move(last)
  await page.mouse.down()
  await page.clock.runFor(48)
  const preview = await read()
  assert.equal(preview.active, 0)
  if (last === 3) assert(preview.x > 0 && preview.x < last)
  else assert.equal(preview.x, 0)
  await page.mouse.up()
  assert.equal((await read()).active, last)
  await page.clock.runFor(74)
  const moving = await read()
  assert(moving.x > 0 && moving.x < last)
  await move(0)
  await page.mouse.down()
  assert.equal((await read()).x, moving.x, 'a reversal must not snap to a slot')
  await page.clock.runFor(22)
  assert.equal((await read()).active, last)
  await page.mouse.up()
  await page.clock.runFor(104)
  const back = await read()
  assert.equal(back.active, 0)
  assert(back.x > 0 && back.x < moving.x)

  // Change destination and catch the previously painted frame before
  // another draw. The invisible spring can be several pixels ahead.
  await items.last().evaluate(el => el.click())
  const glass = await rail.locator('.vq-nav-glass').boundingBox()
  await page.mouse.move(glass.x + glass.width / 2, glass.y + glass.height / 2)
  await page.mouse.down()
  await page.clock.runFor(48)
  assert(Math.abs((await read()).x - back.x) < .005, 'the re-grab used an unpainted position')
  await move(last)
  await page.clock.runFor(78)
  const forward = await read()
  assert(forward.tracking && forward.x > back.x && forward.x < last + .01)
  await move(0)
  await page.clock.runFor(96)
  const reversed = await read()
  assert(reversed.x < .2 && reversed.active === last)
  await items.nth(1).evaluate(el => el.click())
  assert(!(await read()).tracking)
  await page.mouse.up()
  await page.clock.runFor(700)
  assert.deepEqual(await read(), { active: 1, x: 1, tracking: false })
}

// The visible lens follows the delivered input. Its separate strain
// spring must still have energy at the instant the pointer stops.
async function directDrag(page, { rail, read, move }) {
  await move(0)
  await page.mouse.down()
  await page.clock.runFor(450)
  const rim = rail.locator('.vq-nav-rim')
  const held = await rim.boundingBox()
  for (const target of [.12,.25,.5,.68,.33]) {
    await move(target)
    await page.clock.runFor(16)
    const { active, x } = await read()
    assert.equal(active,0)
    assert(Math.abs(x-target)<.016, 'pointer moved to '+target+' while the lens was at '+x)
    if (target === .68) {
      const fast = await rim.boundingBox()
      assert(fast.width > held.width * 1.1 && fast.height < held.height, JSON.stringify({held,fast}))
      if (await rail.evaluate(el=>el.matches('.vq-nav-dock'))) {
        const print = await rail.locator('.vq-nav-face .vq-nav-print > span').first().boundingBox()
        assert(print.height < fast.height * .96, 'the dock caption entered the refracted rim')
      }
    }
  }
  const pose = () => rail.evaluate(el => ['lifted','stretch'].map(k=>Number(el.style.getPropertyValue('--vq-'+k))))
  assert(Math.abs((await pose())[1])>.005)
  // Sample the rendered rim after a reversal. Its width and height must
  // move in opposite directions while the finger stays on the same point.
  const frame = async ms => {
    await page.clock.runFor(ms)
    return rail.evaluate(el => {
      const { x,width,height } = el.querySelector('.vq-nav-rim').getBoundingClientRect()
      return { center:x+width/2, width,height }
    })
  }
  const narrow = await frame(48), wide = await frame(96), echo = await frame(112), still = await frame(344)
  const trace = JSON.stringify([narrow,wide,echo,still])
  assert(wide.width > narrow.width+.5 && wide.height < narrow.height,trace)
  assert(wide.width > still.width && echo.width < still.width,trace)
  assert(still.width - echo.width < wide.width - still.width,trace)
  assert([narrow,wide,echo].every(s=>Math.abs(s.center-still.center)<.25),trace)
  assert.deepEqual(await pose(),[1,0])
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.clock.runFor(700)
  assert.deepEqual(await read(),{ active:0,x:0,tracking:false })
}

// An inactive tab stays still until a drag is recognised. Cover the
// gap without teleporting, then lock as soon as the pointer crosses it.
async function distantDrag(page, { read, move, last }) {
  await move(last)
  await page.mouse.down()
  await page.clock.runFor(240)
  assert.equal((await read()).x,0)
  await move(last - .15)
  await page.clock.runFor(32)
  const approaching = await read()
  assert(approaching.tracking && approaching.active === 0)
  assert(approaching.x > .2 && approaching.x < last - .3, 'off-selection drag jumped to the pointer')
  for (const x of [.1,.8]) {
    await move(x)
    await page.clock.runFor(16)
    assert(Math.abs((await read()).x - x) < .016, 'the pointer crossed the lens without catching it')
  }
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.clock.runFor(700)
  assert.deepEqual(await read(), { active:0,x:0,tracking:false })
}

// Some touch screens deliver a down/up pair before a coalesced move.
// A horizontal flick gets a single native activation in the final slot.
async function quickSwipe(page, { items, read }) {
  const { clicked, ring } = await items.first().evaluate(button => {
    const rail = button.parentElement, clicks = []
    // The gallery can focus its card when opening a link. A subsequent
    // swipe mustn't copy that keyboard ring onto the new selection.
    let supportsRing = false
    rail.closest('.lab-card').focus({ preventScroll:true, get focusVisible() { supportsRing = true; return true } })
    const record = e => clicks.push(e.target === button.nextElementSibling)
    rail.addEventListener('click',record)
    const {left, width, top, height} = button.getBoundingClientRect()
    const next = button.nextElementSibling.getBoundingClientRect()
    const send = (type, dx, dy) => button.dispatchEvent(new PointerEvent(type, {
      pointerId: 84, pointerType: 'touch', isPrimary: true, bubbles: true,
      clientX: left + width / 2 + dx, clientY: top + height / 2 + dy
    }))
    send('pointerdown',0,0)
    send('pointerup',next.left-left,2*width)
    send('pointerdown',0,0)
    send('pointerup',next.left-left,0)
    rail.removeEventListener('click',record)
    return { clicked:clicks, ring:supportsRing && button.nextElementSibling.matches(':focus-visible') }
  })
  assert.deepEqual(clicked,[true])
  assert.equal(ring,false,'touch release inherited the old focus ring')
  await page.clock.runFor(700)
  assert.deepEqual(await read(), {active:1,x:1,tracking:false})
  await items.first().evaluate(el=>el.click())
  await page.clock.runFor(700)
}

async function catchEdge(page, { items, read, move }) {
  await items.first().evaluate(el => el.click())
  await page.clock.runFor(700)
  await move(0)
  await page.mouse.down()
  await move(-.8)
  await page.clock.runFor(400)
  await page.mouse.up()
  await page.clock.runFor(48)
  const { x } = await read()
  assert(x < -.05 && x > -.21)
  await move(x)
  await page.mouse.down()
  await page.clock.runFor(120)
  assert(Math.abs((await read()).x - x) < .005, 'the old recoil continued through a new hold')
  await move(x - .14)
  await page.clock.runFor(180)
  const out = await read()
  assert(out.x < x && out.x > -.21, 'a second outward pull must not slide inwards')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.clock.runFor(700)
  assert.deepEqual(await read(), { active: 0, x: 0, tracking: false })
}

async function delayedActivation(page, { rail, read, move, last }) {
  await move(last)
  await page.mouse.down()
  await page.clock.runFor(650)
  assert.deepEqual(await read(), { active: 0, x: last, tracking: true })
  // Separate native release and activation by one render opportunity.
  await rail.evaluate(el => el.addEventListener('click', event => {
    event.preventDefault()
    event.stopImmediatePropagation()
    requestAnimationFrame(() => el.querySelector(':scope > a:last-of-type').click())
  }, { capture: true, once: true }))
  await page.mouse.up()
  await page.clock.runFor(48)
  assert.deepEqual(await read(), { active: last, x: last, tracking: false })
  await page.clock.runFor(700)
  assert.equal(await rail.locator('canvas').count(), 0)
}

async function captureTransfer(page, { items, read }) {
  const tracking = await items.first().evaluate(button => {
    const label = button.querySelector('[data-vq-sample]')
    const rail = button.closest('.vq-nav-rail')
    const {left, width, top, height} = button.getBoundingClientRect()
    const options = { pointerId: 24, pointerType: 'touch', isPrimary: true, bubbles: true,
      clientX: left + width / 2, clientY: top + height / 2 }
    label.dispatchEvent(new PointerEvent('pointerdown', options))
    // Implicit capture moves from the nested target to the slot.
    label.dispatchEvent(new PointerEvent('lostpointercapture', options))
    const held = rail.hasAttribute('data-vq-touch')
    button.dispatchEvent(new PointerEvent('lostpointercapture', options))
    return [held, rail.hasAttribute('data-vq-touch')]
  })
  assert.deepEqual(tracking, [true, false])
  await page.clock.runFor(700)
  assert.deepEqual(await read(), { active: 0, x: 0, tracking: false })
}

export async function interruptedTrips(page) {
  for (const id of ['C09', 'C10']) {
    const row = await track(page, id)
    await captureTransfer(page, row)
    await directDrag(page, row)
    if (id === 'C09') await distantDrag(page, row)
    await quickSwipe(page, row)
    await burst(page, row)
    await reverse(page, row)
    await catchEdge(page, row)
    if (id === 'C10') await delayedActivation(page, row)
  }
}
