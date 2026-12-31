import assert from 'node:assert/strict'
import { checkTiers } from './tier-history.mjs'

async function until(page, id, active) {
  await page.waitForFunction(({ id, active }) => {
    const el = document.querySelector('#' + id + ' .vq-adjust-thumb')
    const glow = parseFloat(el.style.getPropertyValue('--vq-lens-glow'))
    return active ? glow > .995 : glow === 0
  }, { id, active })
}

async function capture(page, id, name) {
  if (!process.argv.includes('--visual')) return
  const engine = page.context().browser().browserType().name()
  const tier = await page.locator('html').getAttribute('data-tier')
  await page.locator('#' + id).screenshot({ path: 'artifacts/' + engine + '-' + name + '-' + tier + '.png' })
}

// A fully transparent thumb can still be expanding. Measure the peak and
// the settled hold separately, including the exposed rail in both states.
async function press(page, thumb, id) {
  await thumb.evaluate(async node => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const axis = node.closest('.vq-adjust-axis')
    axis.addEventListener('pointerdown', () => {
      const start = performance.now(), samples = []
      node.samples = new Promise(resolve => {
        function step(now) {
          const rect = node.getBoundingClientRect()
          samples.push({ atMs: now - start, width: rect.width, center: rect.x + rect.width / 2,
            base: Number(getComputedStyle(node, '::before').opacity) })
          if (now - start < 510) requestAnimationFrame(step)
          else resolve(samples)
        }
        // Start timing in capture, but read each pose after the control's
        // own callback. Sampling first pairs the previous width with now.
        axis.addEventListener('pointerdown', () => requestAnimationFrame(step), { once: true })
      })
    }, { capture: true, once: true })
  })
  await page.mouse.down()
  await until(page, id, true)
  const samples = await thumb.evaluate(node => node.samples)
  const peak = samples.reduce((big, s) => big.width > s.width ? big : s)
  const held = samples.at(-1)
  const tier = await page.locator('html').getAttribute('data-tier')
  console.log('Lift', id, { tier, frames: samples.length, peak, held })
  assert(peak.width > held.width + (id === 'C03' ? 2 : 1),
    id + ' must spring past the hold size ' + JSON.stringify(samples))
  assert(peak.width < 62 && peak.base === 0 && held.base === 0)
  assert(Math.abs(held.width - 57.24) < .4)
  assert(Math.abs(held.center - peak.center) < .5)
}

// Switch and slider share a single optical context. Start the next press
// while the switch is still returning and check every canvas transfer.
async function returningSwitch(page) {
  const thumb = page.locator('#C03 .vq-adjust-thumb').first()
  const r = await thumb.boundingBox()
  const x = r.x + r.width/2, y = r.y + r.height/2
  await page.mouse.move(x,y)
  // Correlate a compositor stall with dispatch of the original four
  // samples. Don't force style/layout or introduce an extra rAF loop.
  await thumb.evaluate(el => {
    const samples = []
    const log = e => samples.push([e.type, performance.now(), document.timeline.currentTime,
      e.clientX, el.style.getPropertyValue('--vq-lens-glow')])
    document.addEventListener('pointerdown', log, {once:true, capture:true})
    document.addEventListener('pointermove', log, true)
    el.endTrace = () => {
      document.removeEventListener('pointermove', log, true)
      delete el.endTrace
      return samples
    }
  })
  await page.mouse.down()
  await until(page,'C03',true)
  await page.mouse.move(x-15,y,{steps:4})
  const tier = await page.locator('html').getAttribute('data-tier')
  console.log('C03 transfer',JSON.stringify(await thumb.evaluate(el => el.endTrace())))
  assert.equal(tier,'L2','C03 lost L2 before canvas transfer')
  const record = await thumb.locator('canvas').evaluateHandle(canvas => {
    const owners = []
    const observer = new MutationObserver(changes => {
      for (const change of changes) if (Array.from(change.addedNodes).includes(canvas)) {
        owners.push(change.target.closest('.lab-card')?.id)
      }
    })
    observer.observe(document.body,{childList:true,subtree:true})
    return () => {
      observer.disconnect()
      return {owners, active:canvas.closest('.lab-card')?.id}
    }
  })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  return record
}

async function slider(page, expectedTier) {
  const thumb = page.locator('#C04 .vq-adjust-thumb')
  const value = page.locator('#C04 input[type=range]')
  const atRest = await thumb.boundingBox()
  const x = atRest.x + atRest.width / 2, y = atRest.y + atRest.height / 2
  const handoff = expectedTier === 'L2' ? await returningSwitch(page) : null
  await page.mouse.move(x, y)
  assert.equal(await thumb.evaluate(n => getComputedStyle(n, '::before').opacity), '1')
  await press(page, thumb, 'C04')
  assert.equal(await page.locator('html').getAttribute('data-tier'),expectedTier)
  if (expectedTier === 'L2') await thumb.locator('canvas').waitFor()
  await capture(page, 'C04', 'slider-hold')
  const held = await thumb.boundingBox()
  assert(held.width > atRest.width * 1.45 && held.height > atRest.height * 1.4)
  assert.equal(await value.inputValue(), '62')
  await page.mouse.move(x + 42, y)
  await page.waitForFunction(() => Number(document.querySelector('#C04 input[type=range]').value) > 62)
  // Deliberately stop without releasing, long enough to expose inactivity timeouts.
  const sustained = await thumb.evaluate(n => new Promise(resolve => {
    setTimeout(() => resolve([getComputedStyle(n, '::before').opacity, n.getBoundingClientRect().width]), 1250)
  }))
  assert.equal(sustained[0], '0')
  assert(Math.abs(held.width - sustained[1]) < 1)
  if (handoff) {
    assert.deepEqual(await handoff.evaluate(read => read()), {owners:['C04'],active:'C04'})
    await handoff.dispose()
  }
  await page.mouse.up()
  await until(page, 'C04', false)
  assert.equal((await thumb.boundingBox()).width, atRest.width)
  assert.equal(await thumb.evaluate(n => getComputedStyle(n, '::before').opacity), '1')
}

// A round trip to check the input can outlast a tap's entire glass phase.
// Look for it on actual frames from pointerup, independently of the commit.
async function watchRelease(page, id) {
  const trace = await page.evaluateHandle(id => {
    const state = { seen: false }
    const root = document.getElementById(id)
    window.addEventListener('pointerup', () => {
      const start = performance.now()
      function sample() {
        const thumb = root.querySelector('.vq-adjust-thumb')
        state.seen = id === 'C03'
          ? parseFloat(thumb.style.getPropertyValue('--vq-lens-glow')) > .995
          : !!root.querySelector('canvas.vq-adjust-glyphs') && !!thumb.querySelector('canvas.vq-segment-seam')
        if (!state.seen && performance.now() - start < 5000) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }, { capture: true, once: true })
    return state
  }, id)
  return async () => {
    try { await page.waitForFunction(state => state.seen, trace) }
    finally { await trace.dispose() }
  }
}

async function toggle(page) {
  const axis = page.locator('#C03 .vq-adjust-axis').first()
  const input = axis.locator('input')
  const track = axis.locator('.vq-adjust-path')
  const thumb = axis.locator('.vq-adjust-thumb')
  const box = await thumb.boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  const ink = () => track.evaluate(n => getComputedStyle(n, '::after').opacity)
  await page.mouse.move(x, y)
  await press(page, thumb, 'C03')
  await capture(page, 'C03', 'switch-hold')
  await page.mouse.move(x - 25, y)
  await page.waitForFunction(start => document.querySelector('#C03 .vq-adjust-thumb')
    .getBoundingClientRect().x < start - 25, box.x)
  assert(await input.isChecked())
  assert.equal(await ink(), '1', 'Dragging must leave the committed rail color intact')
  await page.mouse.up()
  assert(!(await input.isChecked()))
  assert.equal(await track.evaluate(n => getComputedStyle(n, '::before').outlineStyle), 'none')
  await until(page, 'C03', false)
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#C03 .vq-adjust-path'), '::after').opacity === '0')
  // A short tap should commit immediately and still show a glass phase in transit.
  const flash = await watchRelease(page, 'C03')
  await page.mouse.click(x - 25, y)
  assert(await input.isChecked())
  await flash()
  await until(page, 'C03', false)
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#C03 .vq-adjust-path'), '::after').opacity === '1')
  assert.equal(await ink(), '1')
}

export function greyRailReady({ node, tier, start }) {
  const actual = node.ownerDocument.documentElement.dataset.tier
  if (!node.isConnected || actual !== tier) throw Error('C03 grey rail lost its ' + tier + ' hold (tier ' + actual + ')')
  if (performance.now() - start < 420) return false
  const w = node.getBoundingClientRect().width
  return Math.abs(w - 57.24) < .05 && node.style.getPropertyValue('--vq-lens-glow') === '1'
}

// Compare the actual composited pixels, including the CSS mask and the
// selected optical layer. The grey rail isolates dispersion from its tint.
async function greyRail(page, tier) {
  const axis = page.locator('#C03 .vq-adjust-axis').nth(1)
  const thumb = axis.locator('.vq-adjust-thumb')
  const r = await thumb.boundingBox()
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
  await page.mouse.down()
  await thumb.locator('canvas').waitFor({ state: 'attached' })
  // A fallback removes the projected rail. Never spin on an impossible
  // hold geometry until the aggregate replay watchdog kills the next engine.
  const hold = await thumb.evaluateHandle((node, tier) => ({node,tier,start:performance.now()}),tier)
  try {
    await page.waitForFunction(greyRailReady,hold)
  } finally {
    await hold.dispose()
  }
  const png = await thumb.screenshot()
  const pixels = await page.evaluate(async src => {
    const image = new Image()
    image.src = src
    await image.decode()
    const canvas = document.createElement('canvas')
    const w = canvas.width = image.width, h = canvas.height = image.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const { data } = ctx.getImageData(0, 0, w, h)
    let rim = 0, center = 0, thickness = 0
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const u = (x + .5 - w / 2) / 2, v = (y + .5 - h / 2) / 2
      const radius = Math.hypot(Math.max(0, Math.abs(u) - 10.14), v)
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const diff = Math.max(r, g, b) - Math.min(r, g, b)
      if (radius > 15 && radius < 18.35 && diff > 18) rim++
      if (Math.abs(u) < 5 && Math.abs(v) < 7) center = Math.max(center, diff)
      if (x === Math.floor(w / 2) && Math.abs(v) < 13 && g >= 160 && g <= 214) thickness += .5
    }
    return { rim, center, thickness }
  }, 'data:image/png;base64,' + png.toString('base64'))
  console.log('Grey rail', pixels)
  assert(pixels.rim > 35 && pixels.center < 9)
  assert(pixels.thickness >= 20 && pixels.thickness <= 23.5)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await thumb.locator('canvas').waitFor({ state: 'detached' })
  assert(!(await axis.locator('input').isChecked()))
}

export async function check(page) {
  await checkTiers(page, ['L1', 'L2'], run)
}

async function run(page) {
  assert.equal(await page.locator('html').getAttribute('data-tier'), 'L1')
  await slider(page,'L1')
  await toggle(page)
  await greyRail(page,'L1')
  const target = page.locator('#C08 .vq-adjust-slot').nth(2)
  const selection = page.locator('#C08 .vq-adjust-slide')
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const prior = await selection.boundingBox()
  await page.mouse.down()
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 90)))
  assert(Math.abs((await selection.boundingBox()).x - prior.x) < 1, 'A tap must wait for release')
  assert(await page.locator('#C08 input').nth(1).isChecked())
  const crossing = await watchRelease(page, 'C08')
  await page.mouse.up()
  assert(await page.locator('#C08 input').nth(2).isChecked())
  await crossing()
  await page.waitForFunction(() => !document.querySelector('#C08 canvas'))
  assert.equal(await page.locator('html').getAttribute('data-tier'), 'L1', 'The first pass must finish in L1')
  await page.locator('[data-grade=L2]').click()
  assert(await page.locator('#lab-hero').isHidden())
  await page.locator('#C04 .lab-reset').click()
  await slider(page,'L2')
  await toggle(page)
  await greyRail(page,'L2')
  await page.locator('#C03 canvas').waitFor({ state: 'detached' })
  // A fallback rail can meet the same screenshot bounds as the WebGL rail.
  assert.equal(await page.locator('html').getAttribute('data-tier'), 'L2', 'The optical pass must finish in L2')
  assert.equal(await page.locator('canvas').count(), 0)
}
