import assert from 'node:assert/strict'

const rose = [207, 32, 83], orange = [255, 153, 0], violet = [123, 51, 204]
const center = box => [box.x + box.width / 2, box.y + box.height / 2]
const css = (node, values) => node.evaluate(async (el, values) => {
  for (const [key, value] of Object.entries(values)) el.style.setProperty('--vq-' + key, value)
  // The palette observer schedules its draw after this task. Let that
  // frame reach the compositor before taking a screenshot of the lens.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
}, values)

// Sample the composited image. Three adjacent pixels well
// inside the ends of each rail avoid the moving rim and its dispersion.
async function strip(page, thumb, offsets) {
  const [x, y] = center(await thumb.boundingBox())
  const clip = { x: Math.round(x) - 52, y: Math.round(y) - 1, width: 104, height: 2 }
  const shot = await page.screenshot({ clip, scale: 'css', caret: 'initial' })
  return page.evaluate(async ([data, offsets]) => {
    const image = new Image()
    image.src = data
    await image.decode()
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(image, 0, 0)
    return offsets.map(offset => {
      const a = ctx.getImageData(51 + offset, 0, 3, 1).data
      return [0, 1, 2].map(i => Math.round((a[i] + a[i + 4] + a[i + 8]) / 3))
    })
  }, ['data:image/png;base64,' + shot.toString('base64'), offsets])
}

function near(got, expected, where, tolerance = 15) {
  assert(got.every((c, i) => Math.abs(c - expected[i]) <= tolerance),
    where + ' ' + got + ' expected ' + expected)
}

async function raised(page, thumb, tier, toggle = false) {
  await page.mouse.move(...center(await thumb.boundingBox()))
  await page.mouse.down()
  const canvas = thumb.locator('canvas')
  if (tier === 'L2' || tier === 'L1' && toggle) await canvas.waitFor()
  else assert.equal(await canvas.count(), 0)
  await page.waitForTimeout(tier === 'L0' ? 200 : 675)
  assert.equal(await thumb.evaluate(el => el.style.getPropertyValue('--vq-lens-glow')), '1')
}

async function settled(thumb) {
  await thumb.page().waitForFunction(el => el.style.getPropertyValue('--vq-lens-glow') === '0' &&
    !el.querySelector('canvas') && !el.closest('.vq-adjust-path').getAnimations({ subtree: true })
      .some(a => a.playState === 'running'), await thumb.elementHandle())
}

async function quiet(canvas, tier) {
  assert.equal(await canvas.evaluate(async (el, tier) => {
    if (!el.isConnected) throw new Error('Theme change discarded the active canvas')
    const ctx = el.getContext(tier === 'L1' ? '2d' : 'webgl2')
    const key = tier === 'L1' ? 'putImageData' : 'drawArrays'
    let draws = 0
    const draw = ctx[key]
    ctx[key] = function (...args) { draws++; return draw.apply(this, args) }
    try {
      await new Promise(resolve => setTimeout(resolve, 120))
      return draws
    } finally { delete ctx[key] }
  }, tier), 0, 'Stationary hold after a palette change must sleep')
}

async function toggle(page, tier) {
  const stage = page.locator('#C03 .lab-stage')
  const axis = stage.locator('.vq-adjust-axis').first()
  const input = axis.locator('input')
  const thumb = axis.locator('.vq-adjust-thumb')
  await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await css(stage, { 'switch-on': '#cf2053' })
  near((await strip(page, thumb, [-33]))[0], rose, tier + ' switch rest')
  await raised(page, thumb, tier, true)
  const check = async (rgb, offset) => {
    const [inside, outside] = await strip(page, thumb, [0, offset])
    near(outside, rgb, tier + ' switch rail', 22)
    near(inside, rgb, tier + ' switch lens', tier === 'L0' ? 36 : 15)
  }
  await check(rose, -35)
  const canvas = tier !== 'L0' && await thumb.locator('canvas').elementHandle()
  // No pointer event after the color changes. A stale canvas can outlive
  // the motion clock for the entire duration of a stationary hold.
  await page.locator('#lab-theme').evaluate(button => button.click())
  await css(stage, { 'switch-on': 'hsl(36 100% 50%)' })
  // The CSS rail changes immediately. A sliced L1 projection can still be
  // drawing underneath it. Require the retained canvas itself to show the
  // new pigment before testing the composited image and the idle interval.
  if (tier === 'L1') await page.waitForFunction(({ canvas, orange }) => {
    if (!canvas.isConnected || !canvas.parentElement.hasAttribute('data-projected')) return false
    const pixel = canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data
    return orange.every((c, i) => Math.abs(pixel[i] - c) <= 15)
  }, { canvas, orange })
  await check(orange, -35)
  if (canvas) await quiet(canvas, tier)
  const [x, y] = center(await thumb.boundingBox())
  await page.mouse.move(x - 23, y)
  await page.waitForFunction(x => document.querySelector('#C03 .vq-adjust-thumb')
    .getBoundingClientRect().right < x + 9, x)
  await css(stage, { 'switch-on': 'rgb(123 51 204)' })
  await check(violet, 35)
  assert(await input.isChecked(), 'Dragging preserves the committed switch color')
  await page.mouse.up()
  await settled(thumb)
  assert(!(await input.isChecked()))
  await input.press('Space')
  await settled(thumb)
  assert(await input.isChecked())
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#C03 .vq-adjust-path'), '::after').opacity === '1')
  near((await strip(page, thumb, [-33]))[0], violet, tier + ' switch restored')
}

async function slider(page, tier, id, index) {
  const stage = page.locator('#' + id + ' .lab-stage')
  const thumb = stage.locator('.vq-adjust-thumb').nth(index)
  const input = stage.locator('input[type=range]').nth(index)
  const direction = id === 'C05' && index === 0 ? 1 : -1
  const dark = await page.locator('html').getAttribute('data-theme') === 'dark'
  const offsets = [direction * 42, direction * 10, -direction * 10]
  const check = async (rgb, label) => {
    const [outside, inside, bare] = await strip(page, thumb, offsets)
    near(outside, rgb, tier + ' ' + id + ' ' + label + ' rail')
    near(inside, rgb, tier + ' ' + id + ' ' + label + ' lens', tier === 'L0' ? 38 : 15)
    assert(Math.max(...bare) - Math.min(...bare) < 15, 'Unfilled side takes no pigment')
    if (dark && tier !== 'L0') near(bare, [72, 72, 76], 'Dark unfilled lens', 6)
  }
  await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await css(stage, { accent: '#cf2053', 'slider-ink': '' })
  const [filled, unfilled] = await strip(page, thumb, [direction * 42, -direction * 28])
  near(filled, rose, tier + ' ' + id + ' rest')
  if (dark) near(unfilled, [72, 72, 76], 'Dark unfilled rail', 4)
  await raised(page, thumb, tier)
  await check(rose, 'press')
  await css(stage, { 'slider-ink': 'var(--vq-local)', local: 'hsl(36 100% 50%)' })
  await check(orange, 'scoped override')
  if (tier === 'L2' && id === 'C04') await quiet(await thumb.locator('canvas').elementHandle(), tier)
  const [x, y] = center(await thumb.boundingBox())
  const start = await input.inputValue()
  await page.mouse.move(x + 20, y)
  await css(stage, { local: 'rgb(123 51 204)' })
  await page.waitForFunction(({ id, index, start }) => {
    const host = document.getElementById(id)
    return host.querySelectorAll('input[type=range]')[index].value !== start &&
      !host.querySelectorAll('.vq-adjust-slide')[index].style.transform
  }, { id, index, start })
  await check(violet, 'drag')
  await page.mouse.up()
  await settled(thumb)
  near((await strip(page, thumb, offsets))[0], violet, tier + ' ' + id + ' release')
}

async function duration(page) {
  const slider = page.locator('#C04 input[type=range]')
  await slider.evaluate(node => {
    node.max = 52
    node.step = .1
    node.value = 26
    node.dispatchEvent(new Event('vq-sync'))
  })
  const path = await page.locator('#C04 .vq-adjust-path').boundingBox()
  const thumb = await page.locator('#C04 .vq-adjust-thumb').boundingBox()
  assert(Math.abs(center(path)[0] - center(thumb)[0]) < .5, 'A new duration remaps the same thumb')
  await page.mouse.move(...center(thumb))
  await page.mouse.down()
  await page.mouse.move(path.x + .75 * path.width, center(path)[1])
  await page.mouse.up()
  assert(Math.abs(+await slider.inputValue() - 39) < .2)
  await settled(page.locator('#C04 .vq-adjust-thumb'))
  await slider.press('End')
  assert.equal(await slider.evaluate(input => {
    const path = input.parentNode.querySelector('.vq-adjust-path')
    return getComputedStyle(path).outlineStyle === 'none' &&
      getComputedStyle(path.querySelector('.vq-adjust-thumb')).outlineStyle === 'solid'
  }), true, 'Focus follows the current handle through the endpoint')
}

export async function check(page) {
  for (const tier of ['L0', 'L1', 'L2']) {
    await page.locator('[data-grade=' + tier + ']').click()
    await page.waitForSelector('html[data-tier=' + tier + ']')
    await toggle(page, tier)
    await slider(page, tier, 'C04', 0)
    await slider(page, tier, 'C05', tier === 'L1' ? 0 : 1)
    assert.equal(await page.locator('html').getAttribute('data-tier'), tier)
    console.log('Scoped rail pixels', tier, 'switch, slider, range')
  }
  await duration(page)
}
