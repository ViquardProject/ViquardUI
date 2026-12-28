// Local diagnostics only. Browser callback intervals are not presentation times.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import limits from '../spec/budgets.json' with { type: 'json' }

const url = path => new URL('../' + path, import.meta.url)
const sha = path => createHash('sha256').update(readFileSync(url(path))).digest('hex')
const launch = () => chromium.launch({ args: ['--disable-gpu', '--disable-webgl'] })
const browser = await launch()
const report = { channel: browser.version(), platform: process.platform, cpuSlowdown: 4,
  webgl: false, purpose: 'rAF diagnostic, not display or hardware certification', cases: [] }

async function baseContract(page) {
  const toggle = page.locator('[role=switch]')
  await toggle.press('Space')
  assert(!(await toggle.isChecked()))
  await page.locator('[aria-pressed]').click()
  assert.equal(await page.locator('[aria-pressed]').getAttribute('aria-pressed'), 'true')
  const days = page.locator('[type=radio]')
  await days.nth(0).press('ArrowRight')
  assert(await days.nth(1).isChecked())
  await page.locator('#second').click()
  assert(await page.locator('#p2').isVisible())
  await page.locator('[aria-haspopup]').click()
  await page.locator('[role=menuitem]').click()
  assert.equal(await page.locator('output').textContent(), '已归档')
}

async function instrument(page) {
  await page.addInitScript(threshold => {
    const request = window.requestAnimationFrame.bind(window)
    const sample = { count: 0, draws: 0, glyphDraws: 0, writes: 0, maxPixels: 0, recording: false, times: [], tasks: [] }
    window.requestAnimationFrame = function (fn) {
      return request(t => {
        sample.count++
        fn(t)
      })
    }
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      sample.draws++
      if (this.canvas.matches('#C08 .vq-adjust-glyphs')) sample.glyphDraws++
      return draw.apply(this, args)
    }
    const write = CanvasRenderingContext2D.prototype.putImageData
    CanvasRenderingContext2D.prototype.putImageData = function (image, ...args) {
      sample.writes++
      // The CPU refraction pass submits ImageData directly. Only count the
      // mounted C08 sheet, never an unrelated repaint or an offscreen copy.
      if (this.canvas.matches('#C08 .vq-adjust-glyphs')) sample.glyphDraws++
      sample.maxPixels = Math.max(sample.maxPixels, image.width * image.height)
      return write.call(this, image, ...args)
    }
    sample.tiers = []
    sample.late = []
    window.observation = sample
    new MutationObserver(() => {
      if (sample.recording) sample.tiers.push({ atMs: Math.round(performance.now() - sample.start),
        tier: document.documentElement.dataset.tier, writes: sample.writes })
    }).observe(document,{subtree:true,attributeFilter:['data-tier']})
    const observe = time => {
      if (!sample.recording) return
      const last = sample.times.at(-1)
      if (Math.round((time - last) * 100) >= threshold * 100) sample.late.push({
        frame: sample.times.length, previousMs: Math.round(last - sample.start),
        atMs: Math.round(time - sample.start), tier: document.documentElement.dataset.tier,
        dispatchDelayMs: Math.round(performance.now() - time), writes: sample.writes
      })
      sample.times.push(time)
      request(observe)
    }
    window.begin = () => {
      sample.start = performance.now()
      sample.recording = true
      request(observe)
    }
    new PerformanceObserver(list => {
      if (sample.recording) sample.tasks.push(...list.getEntries().map(e => e.duration))
    }).observe({ type: 'longtask' })
  },limits.frame.stallMs)
}

async function interaction(page, path) {
  const root = page.locator('html')
  const startTier = await root.getAttribute('data-tier')
  const isNative = path.includes('native')
  const parent = path === 'index.html' ? '#C04 ' : ''
  const input = page.locator(parent + 'input[type=range]').first()
  const axis = isNative ? input : page.locator(parent + '[data-adjust=slider] .vq-adjust-path')
  await axis.scrollIntoViewIfNeeded()
  const { x, y, width, height } = await axis.boundingBox()
  const at = ratio => [x + ratio * width, y + height * .5]
  await input.evaluate(n => {
    n.dataset.changes = '0'
    n.addEventListener('change', () => { n.dataset.changes = String(+n.dataset.changes + 1) })
  })
  // Keep all three hosts on the same trajectory. Start with the thumb
  // at 25%, including the volume example which ignores bare track taps.
  if (parent) await input.evaluate(n => {
    n.value = '25'
    n.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await page.mouse.move(...at(.25))
  await page.evaluate(() => window.begin())
  await page.mouse.down()
  for (const ratio of [.94, .06, .9, .15, .55, .4]) {
    await page.mouse.move(...at(ratio), { steps: 30 })
  }
  await page.mouse.up()
  const stats = await finish(page)
  const final = await input.inputValue()
  assert.equal(await input.getAttribute('data-changes'), '1')
  if (!isNative) assert.equal(final, '40')
  const result = { path, sha256: sha(path), startTier, endTier: await root.getAttribute('data-tier'),
    final, changes: 1, ...stats.summary }
  console.log(result)
  report.cases.push({ ...result, gaps: stats.gaps })
}

async function finish(page) {
  const { times, tasks, tiers, late } = await page.evaluate(() => {
    window.observation.recording = false
    return window.observation
  })
  const gaps = times.slice(1).map((t, i) => Math.round((t - times[i]) * 100) / 100)
  const sorted = [...gaps].sort((a, b) => a - b)
  assert(sorted.length > 0)
  const summary = { samples: gaps.length,
    p95Ms: sorted[Math.ceil(.95 * gaps.length)-1], maxMs: sorted.at(-1),
    gapsAtLeast50Ms: gaps.filter(ms => ms >= 50).length, longTasksMs: tasks, tiers, late }
  return { summary, gaps }
}

async function segments(page, key = 'segments') {
  // Separate navigation keeps the slider's sampling, tier history and idle check independent.
  await page.reload()
  await page.waitForSelector('html[data-ready=true][data-tier=L1]')
  const slots = page.locator('#C08 .vq-adjust-slot')
  const root = page.locator('html')
  await slots.nth(1).scrollIntoViewIfNeeded()
  const box = await slots.nth(1).boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  const startTier = await root.getAttribute('data-tier')
  await page.mouse.move(x, y)
  await page.mouse.down()
  const canvas = page.locator('#C08 canvas.vq-adjust-glyphs')
  await canvas.waitFor()
  const heldDraws = await page.evaluate(async () => {
    await new Promise(resolve => setTimeout(resolve, 750))
    const start = window.observation.glyphDraws
    await new Promise(resolve => setTimeout(resolve, 500))
    return window.observation.glyphDraws - start
  })
  assert.equal(heldDraws, 0)
  const before = await page.evaluate(() => { window.begin(); return window.observation.glyphDraws })
  for (const target of [1, 0, 1, 0, 1]) {
    await page.mouse.move(x + target * box.width, y, { steps: 36 })
  }
  await page.mouse.up()
  const stats = await finish(page)
  const draws = await page.evaluate(() => window.observation.glyphDraws) - before
  const final = await page.locator('#C08 input:checked').inputValue()
  const endTier = await root.getAttribute('data-tier')
  const result = { startTier, endTier, heldDraws, draws, final, ...stats.summary }
  console.log('Segmented control', result)
  report[key] = { ...result, gaps: stats.gaps }
  assert.equal(final, '月')
  assert(draws > 0, 'The text must be redrawn while crossing')
  await canvas.waitFor({ state: 'detached' })
}

async function toggle(page, key = 'toggle') {
  if (key === 'toggle') await page.reload()
  await page.waitForSelector('html[data-ready=true][data-tier=L1]')
  const axis = page.locator('#C03 .vq-adjust-axis').first()
  const input = axis.locator('input')
  const track = axis.locator('.vq-adjust-path')
  const root = page.locator('html')
  const startTier = await root.getAttribute('data-tier')
  const box = await track.boundingBox()
  const y = box.y + box.height / 2
  await input.evaluate(n => {
    n.dataset.changes = '0'
    n.addEventListener('change', () => { n.dataset.changes = String(+n.dataset.changes + 1) })
  })
  await page.mouse.move(box.x + box.width, y)
  await page.evaluate(() => window.begin())
  await page.mouse.down()
  for (const target of [0, 1, 0, 1, 0, 1, 0, 1, 0]) {
    await page.mouse.move(box.x + target * box.width, y, { steps: 20 })
  }
  assert(await input.isChecked())
  await page.mouse.up()
  const stats = await finish(page)
  const changes = Number(await input.getAttribute('data-changes'))
  const final = await input.isChecked()
  const endTier = await root.getAttribute('data-tier')
  const { writes, maxPixels } = await page.evaluate(() => window.observation)
  if (endTier === 'L1') assert(writes > 0 && maxPixels <= 174 * 114)
  // Regrab before the release finishes, then leave the pointer motionless.
  await page.mouse.move(box.x, y)
  await page.mouse.down()
  const held = await page.evaluate(async () => {
    await new Promise(resolve => setTimeout(resolve, 950))
    const start = [window.observation.writes, window.observation.count]
    await new Promise(resolve => setTimeout(resolve, 450))
    return [window.observation.writes - start[0], window.observation.count - start[1]]
  })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(held, [0, 0])
  assert.equal(await input.getAttribute('data-changes'), '1')
  await axis.locator('canvas').waitFor({ state: 'detached' })
  const result = { startTier, endTier, changes, final, writes, maxPixels, held, ...stats.summary }
  console.log('Switch reversals', result)
  report[key] = { ...result, gaps: stats.gaps }
  assert.equal(changes, 1)
  assert.equal(final, false)
}

async function dock(page, key = 'dock') {
  await page.reload()
  const root = page.locator('html')
  await page.waitForSelector('html[data-ready=true][data-tier=L1]')
  const rail = page.locator('#C10 nav')
  await rail.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const first = await rail.locator('a').first().boundingBox()
  const x = first.x + first.width / 2, y = first.y + first.height / 2
  const startTier = await root.getAttribute('data-tier')
  await page.mouse.move(x, y)
  await page.evaluate(() => window.begin())
  await page.mouse.down()
  const lens = rail.locator('canvas')
  await lens.waitFor({ state: 'attached' })
  for (const slot of [1, 3, 1, 2, 0, 1]) {
    await page.mouse.move(x + first.width * slot, y, { steps: 30 })
  }
  const stats = await finish(page)
  const { writes, maxPixels } = await page.evaluate(() => window.observation)
  const held = await page.evaluate(async () => {
    await new Promise(resolve => setTimeout(resolve, 950))
    const { writes, count } = window.observation
    await new Promise(resolve => setTimeout(resolve, 450))
    return [window.observation.writes - writes, window.observation.count - count]
  })
  await page.mouse.up()
  await lens.waitFor({ state: 'detached' })
  const final = await rail.locator('[aria-current=page]').getAttribute('data-key')
  const endTier = await root.getAttribute('data-tier')
  const result = { startTier, endTier, held, writes, maxPixels, final, ...stats.summary }
  console.log('Tab bar reversals', result)
  report[key] = { ...result, gaps: stats.gaps }
  assert(writes > 0 && maxPixels <= 342 * 180)
  assert.deepEqual(held, [0, 0])
  assert.equal(final, 'heart')
}

async function noGpu(page) {
  assert.equal(await page.locator('canvas').count(), 0)
  await page.locator('[data-grade=L2]').click()
  await page.waitForSelector('html[data-tier=L1]')
  assert.equal(await page.locator('canvas').count(), 0)
  await page.locator('[data-grade=L0]').click()
  const count = await page.evaluate(n => {
    const card = document.querySelector('#C04')
    const total = card.querySelectorAll('*').length
    for (let i = 0; i < n; i++) card.querySelector('.lab-reset').click()
    return card.querySelectorAll('*').length - total
  }, limits.sampling.mountCycles)
  assert.equal(count, 0)
}

async function idle(page) {
  const duration = limits.sampling.idleSeconds
  console.log('Observing idle callbacks for', duration, 'seconds')
  // Allow the last in-flight work to settle. No periodic rAF from the probe.
  const result = await page.evaluate(async seconds => {
    await Promise.all(document.getAnimations().map(a => a.finished.catch(() => undefined)))
    await new Promise(resolve => setTimeout(resolve, 650))
    const sample = window.observation
    const start = [sample.count, sample.draws + sample.writes]
    let visible = !document.hidden
    const changed = () => { if (document.hidden) visible = false }
    document.addEventListener('visibilitychange', changed)
    await new Promise(resolve => setTimeout(resolve, seconds * 1000))
    document.removeEventListener('visibilitychange', changed)
    return { seconds, visible, tier: document.documentElement.dataset.tier,
      callbacks: sample.count - start[0], canvasDraws: sample.draws + sample.writes - start[1] }
  }, duration)
  report.idle = result
  console.log(result)
  assert.equal(result.visible, true)
  assert.equal(result.callbacks, 0)
  assert.equal(result.canvasDraws, 0)
}

async function measurePage(browser, narrow = false) {
  const page = await browser.newPage({
    viewport: { width: narrow ? 390 : 1280, height: 850 }, deviceScaleFactor: narrow ? 3 : 1
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
  await instrument(page)
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setCPUThrottlingRate', { rate: report.cpuSlowdown })
  return { page, errors }
}

// Keep the slider page visible in its own browser for the entire idle
// interval. All six active interactions still run serially, with identical
// throttling, in a second process that cannot steal focus or issue rAFs here.
async function controls() {
  const browser = await launch()
  try {
    for (const narrow of [false, true]) {
      const { page, errors } = await measurePage(browser, narrow)
      await page.goto(url('index.html').href)
      if (narrow) {
        await toggle(page, 'toggle3x')
        await segments(page, 'segments3x')
        await dock(page, 'dock3x')
      } else {
        await segments(page)
        await toggle(page)
        await dock(page)
      }
      assert.deepEqual(errors, [])
      await page.close()
    }
  } finally { await browser.close() }
}

try {
  for (const [path, fallback] of [['dist/native.html'], ['dist/base.html'], ['index.html', true], ['index.html', false]]) {
    const { page, errors } = await measurePage(browser)
    await page.goto(url(path).href)
    if (path === 'dist/base.html') await baseContract(page)
    if (fallback) await noGpu(page)
    if (fallback === false) await page.waitForSelector('html[data-tier=L1]')
    await interaction(page, path)
    if (fallback === false) {
      const monitor = process.argv.includes('--short') ? undefined : idle(page)
      await Promise.all([monitor, controls()])
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
  mkdirSync('artifacts', { recursive: true })
  writeFileSync('artifacts/pressure.json', JSON.stringify(report, null, 2) + '\n')
}
