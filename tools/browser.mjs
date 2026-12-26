import { chromium, webkit, firefox } from 'playwright'
import { execFileSync } from 'node:child_process'
import { statSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { availableParallelism } from 'node:os'
import { browserBatches, browserPlan } from './browser-plan.mjs'

const url = new URL('../index.html', import.meta.url).href
const { cases, suites } = browserPlan()
const engines = { chromium, webkit, firefox }
const batchPlan = process.env.VQ_REPLAY && JSON.parse(process.env.VQ_REPLAY)
const worker = process.env.VQ_WORKER && JSON.parse(process.env.VQ_WORKER)
const requested = process.argv.slice(2)
const pressure = requested.includes('--pressure')
const hostedMac = process.platform === 'darwin' && process.env.RUNNER_ENVIRONMENT === 'github-hosted'
const selected = requested.find(arg => arg.startsWith('--case='))?.slice(7)
if (pressure) assert(!selected && !requested.includes('--visual'), 'Run real-time pressure checks separately')
if (selected) assert(cases.includes(selected + '.browser.mjs'), 'Unknown test group')
const consumer = ['continuity', 'consumer']
if (!worker && !batchPlan && !pressure && (!selected || consumer.includes(selected)) && ['base.html','enhanced.html','optics.js'].some(name =>
  !(statSync('dist/' + name, { throwIfNoEntry: false })?.mtimeMs >=
    Math.max(...['dist/package.json','tests/fixtures/consumer.mjs','tools/consumer.mjs'].map(path => statSync(path).mtimeMs))))) {
  execFileSync(process.execPath, ['tools/consumer.mjs'], { stdio: 'inherit' })
}
for (const group of [...consumer, 'accessibility', 'adjust', 'base-rendering', 'basic', 'data', 'interrupt', 'lettering', 'mobile', 'nav', 'optics', 'timing',
  'field-motion', 'fusion', 'gallery-nav', 'menu-depth', 'menu-pull', 'pull', 'transitions', 'union', 'union-actions', 'volume', 'studio-music', 'studio-variants', 'studio-project', 'studio-document', 'studio-gallery']) {
  assert(cases.includes(group + '.browser.mjs'), 'Missing browser group ' + group)
}
for (const arg of requested) {
  assert(['--visual','--pressure', ...suites.map(s=>s.name), '--case=' + selected].includes(arg), 'Unknown option ' + arg)
}
const screenshots = requested.includes('--visual')
if (screenshots) mkdirSync('artifacts', { recursive: true })

async function run(browser, width, name, execute, extra = {}) {
  const context = await browser.newContext({ viewport: { width, height: 930 }, ...extra })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', req => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  const start = performance.now()
  const stages = {}
  try {
    // Let the engine finish opening its blank tab before navigating. In
    // particular Firefox can still be dispatching the initial load event.
    await page.waitForLoadState('load')
    stages.blank = Math.round(performance.now()-start)
    await page.goto(url)
    stages.load = Math.round(performance.now()-start)
    await page.waitForSelector('html[data-ready=true]')
    assert.equal(await page.locator('.lab-card:visible').count(), 37)
    stages.ready = Math.round(performance.now()-start)
    if (name.endsWith('-1440')) console.log('First page ms',name,stages)
    await execute(page)
    assert.deepEqual(errors, [])
    console.log('PASS', name, Math.round(performance.now() - start), 'ms')
  } catch (error) {
    console.error('FAIL', name, errors, error)
    console.error('Page stages ms',name,stages)
    // Capture the actual state before closing the failing context. Do not
    // reload, switch tiers or retry an assertion to obtain diagnostics.
    for (const instance of context.pages()) {
      const state = await instance.evaluate(() => ({
        tier: document.documentElement.dataset.tier,
        status: document.querySelector('#lab-state')?.textContent,
        reason: document.querySelector('#lab-state')?.title,
        scroll: [scrollX,scrollY],
        active: document.activeElement?.closest('.lab-card')?.id,
        focus: document.activeElement?.tagName,
        canvases: document.querySelectorAll('canvas').length,
        motion: document.documentElement.dataset.motion,
        panels: document.querySelectorAll('[data-vq-pane]:not([hidden])').length
      })).catch(() => null)
      console.error('Browser state',JSON.stringify(state))
    }
    process.exitCode = 1
  } finally {
    await context.close()
  }
}

async function layout(page, label) {
  assert(await page.locator('#lab-hero').isHidden())
  assert.equal(await page.locator('#lab-art').getAttribute('src'), null)
  assert.equal(await page.locator('#lab-curve').count(), 0)
  const overflow = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.lab-card'))
    return cards.filter(card => card.scrollWidth > card.clientWidth + 1).map(card => card.id)
  })
  if (screenshots) await page.screenshot({ path: `artifacts/${label}.png` })
  assert.deepEqual(overflow, [])
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  if (label === 'chromium-1440' && screenshots) {
    for (const i of [1, 2, 3, 5]) {
      await page.locator('[data-set="' + i + '"]').screenshot({ path: 'artifacts/section-' + i + '.png' })
    }
    await page.locator('#lab-theme').click()
    await page.locator('[data-grade=L2]').click()
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.locator('#lab-tiers').evaluate(async el => {
      await new Promise(requestAnimationFrame)
      await Promise.allSettled(el.getAnimations({ subtree: true }).map(a => a.finished))
    })
    await page.screenshot({ path: 'artifacts/dark.png' })
  }
}

async function checkFiles({browser,name,options},files) {
  for (const file of files) {
    if (selected && file !== selected + '.browser.mjs') continue
    const { check } = await import('../tests/' + file)
    const touch = file === 'mobile.browser.mjs' && name !== 'firefox'
    const timing = file === 'timing.browser.mjs'
    // The Gecko process shares a compositor across contexts. Exercise
    // the only DPR 2 suite from a cold launch with identical preferences,
    // including startup and shutdown in the same replay deadline.
    const cold = timing && name === 'firefox' && hostedMac && batchPlan
      ? await firefox.launch(options) : null
    try {
      if (cold) console.log('Cold Firefox timing process', cold.version())
      await run(cold ?? browser, 1360, name + ' ' + file, check, {
        hasTouch: touch, deviceScaleFactor: timing ? 2 : 1
      })
    } finally { await cold?.close() }
  }
}

async function runBatch(plans) {
  const opened = []
  try {
    for (const plan of plans) {
      const {name,widths} = plan
      const start = performance.now()
      const options = name === 'chromium' ? { channel: 'chromium' } : {}
      // On hosted macOS the virtual GPU composites an idle page at only
      // a few frames per second. Rasterize layers on the CPU while keeping
      // WebGL2, the normal optical renderer and real frame sampling enabled.
      if (name === 'chromium' && hostedMac) {
        options.args = ['--disable-gpu-compositing']
        console.log('Chromium on hosted macOS: software compositing, WebGL2 required')
      }
      if (name === 'firefox' && hostedMac && batchPlan) {
        // The virtual CGL driver can stall for two display ticks when
        // presenting a tiny live WebGL surface. Keep the application's
        // explicit flush and WebRender without a second driver queue.
        options.firefoxUserPrefs = { 'webgl.cgl.multithreaded':false }
        console.log('Firefox on hosted macOS: single-threaded CGL, WebGL2 required')
      }
      if (worker && process.platform === 'linux' && name === 'firefox') {
        options.headless = false
        options.firefoxUserPrefs = { 'webgl.force-enabled': true }
      }
      const browser = await engines[name].launch(options)
      opened.push({...plan,browser,start,options})
      console.log(name, browser.version())
      if (hostedMac && batchPlan) {
        const probe = await browser.newPage()
        try {
          const settings = await probe.evaluate(() => ({
            reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
            reducedTransparency: matchMedia('(prefers-reduced-transparency: reduce)').matches,
            webgl2: !!document.createElement('canvas').getContext('webgl2')
          }))
          if (name === 'firefox') console.log('Graphics environment', await probe.evaluate(() => {
            const gl = document.createElement('canvas').getContext('webgl2', {
              alpha:true, antialias:false, depth:false, stencil:false,
              powerPreference:'low-power'
            })
            return {
              screen:[screen.width, screen.height], dpr:window.devicePixelRatio,
              renderer:gl?.getParameter(gl.RENDERER),
              version:gl?.getParameter(gl.VERSION),
              attributes:gl?.getContextAttributes()
            }
          }))
          const intervals = await probe.evaluate(async () => {
            const tick = () => new Promise(requestAnimationFrame)
            let previous = await tick()
            const gaps = []
            for (let i = 0; i < 12; i++) {
              const now = await tick()
              gaps.push(Math.round((now - previous) * 10) / 10)
              previous = now
            }
            return gaps
          })
          console.log('Rendering environment', name, settings, 'idle rAF ms', intervals)
          assert.deepEqual(settings, { reducedMotion:false, reducedTransparency:false, webgl2:true })
        } finally {
          await probe.close()
        }
      }
      if (pressure) {
        // Start each gesture on a fresh page. A previous fallback must
        // never turn the rest of a run into a low-tier functional test.
        const focus = await import('../tests/variant-pressure.mjs')
        for (let round = 1; round <= 4; round++) {
          for (const id of focus.cases) {
            await run(browser,1360,[name,'pressure',round,id].join(' '),page => focus.check(page,id))
          }
        }
        continue
      }
      for (const width of widths) {
        const label = name + '-' + width
        await run(browser, width, label, p => layout(p, label))
      }
    }
    if (pressure) return
    const done = await Promise.allSettled(opened.map(item=>checkFiles(item,item.concurrent)))
    for (const result of done) if (result.status === 'rejected') throw result.reason
    for (const item of opened) await checkFiles(item,item.serial)
    // A failed suite stays failed. On a separate blank page, distinguish
    // dispatch delays from WebGL submission and visible layer composition.
    if (process.exitCode && hostedMac && batchPlan) {
      const firefox = opened.find(item => item.name === 'firefox')
      if (firefox) {
        const { graphicsProbe, comparePresentation } = await import('./graphics-probe.mjs')
        await graphicsProbe(firefox.browser)
        await comparePresentation(firefox.browser)
      }
    }
  } finally {
    await Promise.all(opened.map(async ({name,browser,start})=>{
      await browser.close()
      console.log('Browser elapsed', name, Math.round(performance.now()-start), 'ms')
    }))
  }
}

const explicit = requested.filter(arg=>!arg.startsWith('-'))
let plans = suites.filter(plan=>!explicit.length || explicit.includes(plan.name))
if (worker || batchPlan) {
  assert(!requested.length && !(worker && batchPlan))
  const assignments = worker ? [worker] : batchPlan
  assert(assignments.length && new Set(assignments.map(a => a.engine)).size === assignments.length)
  plans = assignments.map(assignment => assignedSuite(assignment))
}
function assignedSuite(worker) {
  assert(Array.isArray(worker.cases) && worker.cases.length)
  const suite = suites.find(s => s.name === worker.engine)
  assert(suite && Number.isInteger(worker.shard) && worker.shard > 0)
  const files = suite.files.filter(file => worker.cases.includes(file.slice(0, -'.browser.mjs'.length)))
  assert.equal(files.length, worker.cases.length, 'Unknown or duplicate test assignment')
  return { ...suite, files, widths: worker.shard === 1 ? suite.widths : [] }
}
const capacity = pressure || screenshots || selected || process.env.VQ_CAPTURE ? 1 : availableParallelism()
for (const batch of browserBatches(plans, capacity)) await runBatch(batch)
