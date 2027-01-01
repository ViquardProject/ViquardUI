import assert from 'node:assert/strict'

const rail = '#C10 .vq-nav-dock'

async function read(page, ms) {
  await page.clock.runFor(ms)
  return page.locator(rail).evaluate(el => {
    const box = e => e.getBoundingClientRect()
    const center = e => box(e).left + box(e).width / 2
    const cells = [...el.querySelectorAll('a')]
    const pitch = center(cells[1]) - center(cells[0])
    const face = el.querySelector('.vq-nav-face')
    const lens = box(face)
    const samples = cells.map(cell => cell.querySelector('[data-vq-sample]'))
    return {
      x: (center(face) - center(cells[0])) / pitch,
      selected: el.querySelector('a[aria-current]').dataset.key,
      tracking: el.hasAttribute('data-vq-track'),
      moving: el.hasAttribute('data-vq-moving'),
      mask: samples.map(s => getComputedStyle(s).maskImage !== 'none'),
      overlap: samples.map(s => box(s).left < lens.right && box(s).right > lens.left),
      filter: getComputedStyle(face).filter,
      contour: !!el.querySelector('.vq-nav-rim canvas'),
      far: el.querySelectorAll('[data-vq-far]').length
    }
  })
}

async function points(page, dir) {
  const bar = page.locator(rail)
  await bar.evaluate((el, dir) => {
    el.dir = dir
    el.scrollIntoView({ block:'center', behavior:'instant' })
  }, dir)
  await page.clock.runFor(520)
  const cells = bar.locator('a')
  const first = await cells.first().boundingBox()
  const next = await cells.nth(1).boundingBox()
  const y = first.y + first.height / 2
  return slot => page.mouse.move(first.x + first.width / 2 + (next.x - first.x) * slot, y)
}

function landed(state, selected, slot) {
  assert.equal(state.selected, selected)
  assert(Math.abs(state.x - slot) < .01, JSON.stringify(state))
  assert(!state.contour && !state.moving && !state.tracking)
  assert.equal(state.filter, 'none')
  assert.equal(state.far, 0)
}

async function reverse(page, dir) {
  const move = await points(page, dir)
  await move(3)
  await page.mouse.down()
  const preview = await read(page, 16)
  await move(2.8)
  const approach = await read(page, 16)
  assert(approach.tracking && approach.selected === 'home')
  assert(approach.x > preview.x && approach.x < 2, JSON.stringify({preview,approach}))
  // Cross the approaching lens and carry it through the next reversal.
  for (const x of [.03,.7,2.3,.7]) {
    await move(x)
    const state = await read(page, 32)
    assert(Math.abs(state.x - x) < .1, JSON.stringify({x,state}))
    assert.equal(state.selected, 'home')
    assert(state.contour && state.filter !== 'none')
    assert(state.overlap.every((visible,i) => !visible || state.mask[i]), JSON.stringify(state))
    assert(!state.mask[x > 2 ? 0 : 3], 'A distant source retained its moving mask')
  }
  await page.keyboard.press('Escape')
  await page.mouse.up()
  landed(await read(page, 800), 'home', 0)
}

async function reflow(page) {
  const move = await points(page, 'ltr')
  await move(0)
  await page.mouse.down()
  await move(1)
  await page.clock.runFor(150)
  // The host gets narrower without resizing the browser. The fourth
  // cell now lies under the old third cell, still inside the same card.
  const bar = page.locator(rail)
  await bar.evaluate(el => {
    el.style.width = '200px'
    el.style.justifySelf = 'start'
    el.clicks = []
    el.addEventListener('click', event => el.clicks.push(event.target.closest('a')?.dataset.key))
  })
  const box = await bar.locator('a').last().boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const held = await read(page, 400)
  assert(held.selected === 'home' && held.tracking && Math.abs(held.x - 3) < .1, JSON.stringify(held))
  await page.mouse.up()
  landed(await read(page, 800), 'search', 3)
  assert.deepEqual(await bar.evaluate(el => el.clicks), ['search'])
}

export async function check(page) {
  await page.setViewportSize({width:320,height:540})
  const epoch = Date.now()
  await page.clock.install({time:new Date(epoch)})
  await page.clock.pauseAt(new Date(epoch+3000))
  await page.clock.runFor(900)
  await reverse(page, 'ltr')
  await reverse(page, 'rtl')
  await reflow(page)
}
