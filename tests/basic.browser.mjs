import assert from 'node:assert/strict'
import { centerBeforePress } from './motion-setup.mjs'

async function gallery(page) {
  const cards = page.locator('.lab-card:visible')
  await page.locator('[data-group="1"]').click()
  assert.equal(await cards.count(), 11)
  await page.keyboard.press('/')
  const search = page.locator('#lab-search')
  await search.fill('slider')
  assert.equal(await cards.count(), 1)
  assert.equal(await cards.first().getAttribute('id'), 'C04')
  await search.fill('不匹配的关键字')
  await page.locator('#lab-clear').click()
  assert.equal(await cards.count(), 78)
  await page.keyboard.press('Escape')
  await page.locator('#lab-theme').click()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await page.locator('#lab-options').click()
  await page.locator('#lab-solid').check()
  assert.equal(await page.locator('html').getAttribute('data-solid'), 'true')
  await page.locator('#lab-system').click()
  await page.keyboard.press('Escape')
  await page.locator('#lab-settings').waitFor({ state: 'hidden' })
}

async function actions(page) {
  const add = page.locator('#C01 .vq-primary')
  await add.evaluate(el => { el.click(); el.click() })
  await page.waitForFunction(() => document.querySelector('#C01 output').textContent === '已添加 1 项')
  await page.locator('#C01 [data-clear]').click()
  assert.equal(await page.locator('#C01 output').textContent(), '已清空')
  const heart = page.locator('#C01 [aria-pressed]')
  await heart.click()
  assert.equal(await heart.getAttribute('aria-pressed'), 'true')
  await page.locator('#C01 .lab-reset').click()
  assert.equal(await heart.getAttribute('aria-pressed'), 'false')
  const chips = page.locator('#C02 [aria-pressed]')
  await chips.first().click()
  assert.equal(await chips.first().getAttribute('aria-pressed'), 'false')
  await page.locator('#C02 [data-remove]').first().click()
  assert.equal(await chips.count(), 2)
  assert(await chips.first().evaluate(el => el === document.activeElement))
  await page.locator('#C02 .lab-reset').click()
  assert.equal(await chips.count(), 3)
}

async function chipFocus(page) {
  const card = page.locator('#C02')
  const chips = card.locator('button[aria-pressed]')
  const remove = card.locator('[data-remove]')
  const reset = card.locator('.lab-reset')
  const focused = node => node.evaluate(el => el === document.activeElement)
  for (const mode of ['disabled', 'aria-disabled', 'hidden', 'inert', 'css']) {
    await chips.nth(1).evaluate((item, mode) => {
      if (mode === 'css') item.style.display = 'none'
      else if (mode === 'aria-disabled') item.setAttribute('aria-disabled', 'true')
      else if (mode === 'disabled') item.disabled = true
      else item.parentElement.setAttribute(mode, '')
    }, mode)
    await remove.first().press('Enter')
    assert(await focused(chips.last()), 'Skip unavailable chip after removal: ' + mode)
    await reset.click()
  }
  await remove.last().press('Enter')
  assert(await focused(chips.last()), 'Return to the preceding chip')
  await remove.first().press('Enter')
  await remove.first().press('Enter')
  assert.equal(await chips.count(), 0)
  assert(await focused(card.getByRole('group', { name:'内容筛选' })))
  await reset.click()
}

async function checkReset(page) {
  const state = await page.locator('#C07').evaluate(async card => {
    const choices = card.querySelector('.vq-checks')
    const all = choices.querySelector('[data-all]')
    const items = [...choices.querySelectorAll('[data-choice]')]
    const form = document.createElement('form')
    choices.before(form)
    form.append(choices)
    all.click()
    let events = 0
    for (const type of ['change','input']) form.addEventListener(type, () => events++)
    const afterReset = () => new Promise(resolve => setTimeout(resolve, 0))
    const read = () => [all.checked, all.indeterminate, ...items.map(item => item.checked), events]
    form.addEventListener('reset', event => event.preventDefault(), { once: true })
    form.reset()
    await afterReset()
    const cancelled = read()
    form.reset()
    await afterReset()
    const restored = read()
    all.click()
    form.reset()
    card.querySelector('.lab-reset').click()
    await afterReset()
    return { cancelled, restored, stale: all.indeterminate, mounted: card.querySelector('[data-all]').indeterminate }
  })
  assert.deepEqual(state.cancelled, [true, false, true, true, 0])
  assert.deepEqual(state.restored, [false, true, true, false, 0])
  assert.equal(state.stale, false, 'Do not update the aborted group')
  assert.equal(state.mounted, true)
}

// Real user input can deliver DOM mutations between click, input and change.
// Synchronous element.click() alone would miss that timing.
async function liveChecks(page) {
  const card = page.locator('#C07')
  const all = card.locator('[data-all]')
  const states = () => card.locator('[data-choice]').evaluateAll(items => items.map(i => i.checked))
  await all.evaluate(master => {
    const root = master.closest('.vq-checks')
    const status = document.createElement('output')
    root.append(status)
    master.addEventListener('input', () => { status.textContent = String(master.checked) })
  })
  await centerBeforePress(all)
  await all.click()
  assert.deepEqual(await states(),[true,true])
  await all.evaluate(master => master.addEventListener('input', () => {
    const root = master.closest('.vq-checks')
    const extra = root.querySelector('[data-choice]').cloneNode()
    extra.checked = true
    root.append(extra)
  },{once:true}))
  await all.click()
  assert.deepEqual(await states(),[false,false,false])
  await all.evaluate(master => master.addEventListener('click', e => e.preventDefault(),{once:true}))
  await all.click()
  assert.deepEqual(await states(),[false,false,false])
  await card.locator('.lab-reset').evaluate(el => el.click())
}

async function dynamicChecks(page) {
  const result = await page.locator('#C07').evaluate(async card => {
    const choices = card.querySelector('.vq-checks')
    const all = choices.querySelector('[data-all]')
    const [a,b] = choices.querySelectorAll('[data-choice]')
    const form = document.createElement('form')
    const other = document.createElement('form')
    other.id = 'other-checks'
    choices.before(form, other)
    form.append(choices)
    const saved = owner => new FormData(owner).getAll('items')
    const read = () => [all.checked, all.indeterminate, all.disabled]
    a.name = b.name = 'items'
    a.value = 'A'
    b.value = 'B'
    other.append(b)
    await Promise.resolve()
    const removed = read()
    const events = []
    for (const type of ['input','change']) other.addEventListener(type, e => events.push(e.target.value))
    all.click()
    all.click()
    const moved = saved(other)

    const box = document.createElement('fieldset')
    const c = b.cloneNode()
    c.value = 'C'
    box.append(c)
    choices.append(box)
    await Promise.resolve()
    const added = read()
    c.click()
    const selected = read()
    form.reset()
    await Promise.resolve()
    const reset = read()
    all.click()
    const submitted = saved(form)

    all.click()
    a.click()
    box.disabled = true
    await Promise.resolve()
    const disabled = read()
    box.disabled = false
    c.setAttribute('form', other.id)
    await Promise.resolve()
    const reassigned = read()
    all.click()
    all.click()
    const unrelated = saved(other)
    c.removeAttribute('form')
    await Promise.resolve()
    a.click()
    // The host can change the group synchronously, before the observer runs.
    a.addEventListener('input', () => other.append(c), {once:true})
    all.click()
    const interrupted = [saved(form), saved(other), read()]
    a.remove()
    await Promise.resolve()
    const empty = read()
    card.querySelector('.lab-reset').click()
    return { removed, moved, added, selected, reset, submitted, disabled, reassigned,
      unrelated, interrupted, events, empty, released: !all.disabled }
  })
  const full = [true,false,false], partial = [false,true,false]
  assert.deepEqual(result, {
    removed:full, moved:[], added:partial, selected:full, reset:partial, submitted:['A','C'],
    disabled:full, reassigned:full, unrelated:[], interrupted:[['A'],[],full], events:[],
    empty:[false,false,true], released:true,
  })
}

async function fields(page) {
  const value = page.locator('#C06 input')
  await page.locator('#C06 [data-action=up]').click()
  assert.equal(await value.inputValue(), '4')
  await value.fill('99')
  const up = page.locator('#C06 [data-action=up]')
  assert(await up.isDisabled())
  await up.press('Enter')
  assert.equal(await value.inputValue(), '99')
  await value.fill('-5')
  await value.press('Tab')
  assert.equal(await value.inputValue(), '99')
  await value.evaluate(input => {
    const form = document.createElement('form')
    form.id = 'stepper-test'
    input.after(form)
    input.setAttribute('form', form.id)
    form.addEventListener('reset', e => e.preventDefault(), { once: true })
    form.reset()
  })
  assert.equal(await value.inputValue(), '99')
  assert(await up.isDisabled())
  await value.evaluate(input => input.form.reset())
  assert.equal(await value.inputValue(), '3')
  await value.fill('')
  await value.press('Tab')
  assert.equal(await value.inputValue(), '3')
  assert(await up.isEnabled())
  // An edit in the first microtask after reset must use the new baseline,
  // even if no timer has had a chance to run yet.
  assert.equal(await value.evaluate(async input => {
    input.value = '17'
    input.dispatchEvent(new Event('change'))
    input.form.reset()
    await Promise.resolve()
    input.value = ''
    input.dispatchEvent(new Event('change'))
    return input.value
  }), '3')
  await value.evaluate(input => {
    input.form.remove()
    input.removeAttribute('form')
  })
  const all = page.locator('#C07 input[data-all]')
  assert(await all.evaluate(el => el.indeterminate))
  await all.click()
  assert.equal(await page.locator('#C07 input[data-choice]:checked').count(), 2)
  await all.click()
  assert.equal(await page.locator('#C07 input[data-choice]:checked').count(), 0)
  const radio = page.locator('#C07 input[type=radio]')
  await radio.first().press('ArrowRight')
  assert(await radio.last().isChecked())
}

async function limits(page) {
  const value = page.locator('#C06 input')
  const available = await value.evaluate(async el=>{
    el.max = '2'
    await Promise.resolve()
    const clamped = el.value
    el.value = ''
    el.dispatchEvent(new Event('change'))
    const restored = el.value
    el.step = '1.5'
    await Promise.resolve()
    return [clamped,restored,el.value,el.validity.valid]
  })
  assert.deepEqual(available,['2','2','1.5',true])
  const up = page.locator('#C06 [data-action=up]')
  assert(await up.isDisabled(),'The next step would exceed the maximum')
  await value.evaluate(el=>{ el.max='3' })
  assert(await up.isEnabled())
  await value.evaluate(el=>{ el.step='any' })
  assert(await up.isDisabled())
  assert(await page.locator('#C06 [data-action=down]').isDisabled())
  await up.evaluate(el=>el.click())
  assert.equal(await value.inputValue(),'1.5')
  await page.locator('#C06 .lab-reset').evaluate(el=>el.click())
  const all = page.locator('#C07 [data-all]')
  const choices = page.locator('#C07 [data-choice]')
  await choices.evaluateAll(items=>items.forEach(item=>{ item.disabled = true }))
  assert(await all.isDisabled())
  await choices.first().evaluate(el=>{ el.disabled = false })
  assert(await all.isEnabled())
  await all.evaluate(el=>{ el.disabled = true })
  await choices.first().evaluate(el=>{ el.disabled = true })
  await choices.evaluateAll(items=>items.forEach(item=>{ item.disabled = false }))
  assert(await all.isDisabled(),'Preserve a host-disabled master checkbox')
  await page.locator('#C07 .lab-reset').evaluate(el=>el.click())
}

async function light(page) {
  await page.locator('[data-grade=L1]').click()
  const button = page.locator('#C01 [data-clear]')
  await button.scrollIntoViewIfNeeded()
  const initial = await button.boundingBox()
  const y = initial.y + initial.height / 2
  await page.mouse.move(initial.x + 9, y)
  await page.waitForFunction(() => document.querySelector('#C01 [data-clear]').hasAttribute('data-vq-lit'))
  const origin = await button.evaluate(el => el.style.getPropertyValue('--vq-light-at'))
  await page.mouse.move(initial.x + initial.width - 9, y)
  await page.waitForFunction(point => {
    const el = document.querySelector('#C01 [data-clear]')
    return el.hasAttribute('data-vq-lit') && el.style.getPropertyValue('--vq-light-at') !== point
  }, origin)
  await page.mouse.down()
  await page.waitForFunction(() => {
    const el = document.querySelector('#C01 [data-clear]')
    return getComputedStyle(el, '::before').transform !== 'none'
  })
  assert.deepEqual(await button.boundingBox(), initial)
  await page.mouse.up()
  await page.locator('[data-grade=L0]').click()
  await button.hover()
  assert.equal(await button.getAttribute('data-vq-lit'), null)
  await page.locator('[data-grade=L1]').click()
}

// Seek the browser's own CSS transition. Frame sampling with timer delays
// would race short peaks on slower machines.
async function rebound(page) {
  const button = page.locator('#C01 [data-clear]')
  const response = await button.evaluate(el => {
    const height = () => {
      const transform = getComputedStyle(el, '::before').transform
      return transform === 'none' ? 1 : new DOMMatrix(transform).d
    }
    const finish = () => el.getAnimations({ subtree: true }).forEach(a => a.finish())
    const press = () => el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    finish()
    press()
    finish()
    const held = height()
    el.removeAttribute('data-vq-pulse')
    const release = el.getAnimations({ subtree: true }).find(a => a.transitionProperty === 'transform')
    release.pause()
    const at = fraction => {
      release.currentTime = release.effect.getTiming().duration * fraction
      return height()
    }
    const peak = at(.375)
    const returnHeight = at(.75)
    const during = at(.16)
    press()
    const repressed = height()
    finish()
    const heldAgain = height()
    el.removeAttribute('data-vq-pulse')
    finish()
    return { held, peak, returnHeight, during, repressed, heldAgain, rest: height() }
  })
  assert(response.held < .95 && response.held > .9)
  assert(response.peak > 1.005 && response.peak < 1.02)
  assert(response.returnHeight < response.peak && Math.abs(1 - response.returnHeight) < .005)
  assert(response.during > response.held && response.during < 1)
  assert(Math.abs(response.repressed - response.during) < .0001)
  assert.equal(response.heldAgain, response.held)
  assert.equal(response.rest, 1)
}

async function pagerReversal(page) {
  const movement = await page.locator('#C33 nav').evaluate(nav => {
    const plate = nav.querySelector('.vq-page-mark')
    const links = nav.querySelectorAll('a')
    const x = () => new DOMMatrix(getComputedStyle(plate).transform).e
    const width = plate.offsetWidth
    const start = x()
    links[2].click()
    const transition = plate.getAnimations().find(a => a.transitionProperty === 'transform')
    transition.pause()
    const duration = transition.effect.getTiming().duration
    transition.currentTime = duration * .46
    const peak = x()
    transition.currentTime = duration * .2
    const midway = x()
    links[1].click()
    const reversed = x()
    plate.getAnimations().forEach(a => a.finish())
    return { width, start, peak, midway, reversed, end: x() }
  })
  assert(movement.peak > 1.03 * movement.width && movement.peak < 1.08 * movement.width)
  assert(movement.midway > movement.start && movement.midway < movement.width)
  assert(Math.abs(movement.reversed - movement.midway) < .001)
  assert.equal(movement.end, movement.start)
}

async function primaryHold(page) {
  const add = page.locator('#C01 .vq-primary')
  await add.scrollIntoViewIfNeeded()
  const box = await add.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  // No settling delay. The first press after returning from the pager
  // must hit the button even before an intersection observer could run.
  await page.mouse.down()
  assert.equal(await add.getAttribute('data-vq-pulse'), '', 'First press missed the button after a long scroll')
  const scale = await add.evaluate(el => new Promise(resolve => {
    setTimeout(() => resolve(new DOMMatrix(getComputedStyle(el, '::before').transform).a), 270)
  }))
  assert(scale > 1.12 && scale < 1.18, 'Held primary scale ' + scale)
  assert.equal(await add.getAttribute('data-vq-pulse'), '')
  assert.deepEqual(await add.boundingBox(), box)
  await page.mouse.move(box.x, box.y - 30)
  await page.mouse.up()
  assert.equal(await add.getAttribute('data-vq-pulse'), null)
}

async function reducedFeedback(page) {
  const button = page.locator('#C01 [data-clear]')
  await page.locator('[data-grade=L0]').click()
  const heights = await button.evaluate(el => {
    const height = () => new DOMMatrix(getComputedStyle(el, '::before').transform).d
    el.setAttribute('data-vq-pulse', '')
    el.getAnimations({ subtree: true }).forEach(a => a.finish())
    const samples = [height()]
    el.removeAttribute('data-vq-pulse')
    const release = el.getAnimations({ subtree: true }).find(a => a.transitionProperty === 'transform')
    release.pause()
    for (const fraction of [.25, .5, .75]) {
      release.currentTime = release.effect.getTiming().duration * fraction
      samples.push(height())
    }
    release.finish()
    return samples
  })
  assert(Math.abs(heights[0] - .98) < .001)
  assert(heights.every((h, i) => h <= 1 && (!i || h > heights[i - 1])))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('html[data-motion=reduce]')
  await button.hover()
  await page.mouse.down()
  assert.equal(await button.evaluate(el => getComputedStyle(el, '::before').transform), 'none')
  await page.mouse.up()
}

export async function check(page) {
  await gallery(page)
  await actions(page)
  await chipFocus(page)
  await fields(page)
  await checkReset(page)
  await limits(page)
  await liveChecks(page)
  await dynamicChecks(page)
  await light(page)
  await rebound(page)
  await pagerReversal(page)
  await primaryHold(page)
  await reducedFeedback(page)
}
