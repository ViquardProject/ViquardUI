// Browser callback diagnostics. Samples in this file are not presentation timestamps.
import { chromium, firefox, webkit } from 'playwright'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import limits from '../spec/budgets.json' with {type:'json'}

const url = new URL('../index.html',import.meta.url)
const digest = createHash('sha256').update(readFileSync(url)).digest('hex')
const directory = 'artifacts/liquid-drag'
mkdirSync(directory,{recursive:true})

function install() {
  const request = requestAnimationFrame.bind(window)
  // Keep the input driver's frame barrier out of the application timings.
  window.nextInputFrame = () => new Promise(resolve => request(resolve))
  let active = false
  const frames = new Map()
  const stats = window.plateStats = { draws:0, reads:0, layouts:0, frames:0, idle:[], tiers:[], long:[] }
  const proto = CanvasRenderingContext2D.prototype
  const read = proto.getImageData, write = proto.putImageData
  proto.getImageData = function(...params) {
    if (active) stats.reads++
    return read.apply(this,params)
  }
  proto.putImageData = function(...params) {
    if (this.canvas.closest('.vq-union')) stats.draws++
    return write.apply(this,params)
  }
  const rect = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function() {
    if (active && this.closest('.vq-union')) stats.layouts++
    return rect.call(this)
  }
  window.requestAnimationFrame = cb => request(t => {
    const start = performance.now()
    cb(t)
    stats.frames++
    if (active) frames.set(t,(frames.get(t) ?? 0) + performance.now() - start)
  })
  if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) new PerformanceObserver(list => {
    if (active) stats.long.push(...list.getEntries().map(e=>e.duration))
  }).observe({type:'longtask'})
  window.measurePlate = on => {
    active = on
    if (!on) return Array.from(frames)
    stats.draws = stats.frames = 0
    const tier = () => stats.tiers.push(document.documentElement.dataset.tier)
    tier()
    new MutationObserver(tier).observe(document.documentElement,{attributeFilter:['data-tier']})
  }
}

const metric = items => {
  const sorted = items.slice().sort((a,b) => a-b)
  const pct = p => +sorted[Math.ceil(sorted.length*p)-1].toFixed(2)
  return {count:items.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(1)}
}
async function run(browser,width,dpr,slow=1,grade='L1') {
  const page = await browser.newPage({viewport:{width,height:844},deviceScaleFactor:dpr})
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(install)
  if (slow>1) {
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate',{rate:slow})
  }
  await page.goto(url.href+'?theme=dark#C37')
  await page.waitForSelector('html[data-ready=true]')
  await page.locator('[data-grade='+grade+']').evaluate(el=>el.click())
  await page.locator('#C37 [data-gap="0"]').evaluate(el=>el.click())
  await page.waitForSelector('#C37 .vq-union:not([data-split],[data-union-moving])')
  const first = page.locator('#C37 [data-primary]')
  await page.locator('#C37 .vq-union-film canvas').first().waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(350)
  const box = await first.boundingBox()
  const x = box.x + box.width/2, y = box.y + box.height/2
  // Playwright's WebKit can coalesce 288 synthetic mouse moves into just
  // a handful of frames. Submit one step per refresh in that engine.
  const paced = browser.browserType().name()==='webkit'
  let lastX=0, lastY=0
  async function move(dx,dy,steps) {
    if (!paced) return page.mouse.move(x+dx,y+dy,{steps})
    for (let i=1;i<=steps;i++) {
      await page.mouse.move(x+lastX+(dx-lastX)*i/steps,y+lastY+(dy-lastY)*i/steps)
      await page.evaluate(()=>window.nextInputFrame())
    }
    lastX=dx
    lastY=dy
  }
  await move(0,0,1)
  await page.mouse.down()
  await page.evaluate(()=>window.measurePlate(true))
  for (let i=0;i<4;i++) {
    await move(-24,5,18)
    await move(-Math.min(210,width*.4),68,18)
    await move(-23,7,18)
    await move(0,0,18)
  }
  const frames = await page.evaluate(()=>window.measurePlate(false))
  const result = await page.evaluate(async () => {
    const stats = window.plateStats
    const idle = async () => {
      await new Promise(resolve=>setTimeout(resolve,650))
      const {draws,frames} = stats
      await new Promise(resolve=>setTimeout(resolve,450))
      return [stats.draws-draws,stats.frames-frames]
    }
    const draws = stats.draws
    const held = await idle()
    return {...stats,draws,held}
  })
  await page.mouse.up()
  const idle = await page.evaluate(async () => {
    await new Promise(resolve=>setTimeout(resolve,650))
    const {draws,frames} = window.plateStats
    await new Promise(resolve=>setTimeout(resolve,450))
    return [window.plateStats.draws-draws,window.plateStats.frames-frames]
  })
  const value = await page.locator('#C37 input[type=range]').inputValue()
  await page.close()
  const gaps = frames.slice(1).map(([t],i)=>t-frames[i][0])
  const report = {engine:browser.browserType().name(),version:browser.version(),width,dpr,slow,grade,paced,...result,idle,
    value,errors,work:metric(frames.map(x=>x[1])),interval:metric(gaps),stalls:gaps.filter(g=>g>=limits.frame.stallMs).length}
  console.log(report)
  assert.deepEqual(errors,[])
  assert(frames.length>=200,'Too few distinct callback samples for the 288-step path')
  assert.equal(result.reads,0)
  assert.equal(result.layouts,0)
  assert.equal(value,'0')
  assert.deepEqual(idle,[0,0])
  assert.deepEqual(result.held,[0,0])
  return { ...report,frames }
}
const cases = []
for (const engine of [chromium,webkit,firefox]) {
  if (process.argv.includes('--quick') && engine!==chromium) break
  const browser = await engine.launch(engine===chromium ? {channel:'chromium'} : {})
  try {
    cases.push(await run(browser,1280,2))
    if (engine===chromium) {
      cases.push(await run(browser,390,3,4))
      if (!process.argv.includes('--quick')) cases.push(await run(browser,1280,2,1,'L2'))
    }
  } finally {
    await browser.close()
    writeFileSync(directory+'/frames.json',JSON.stringify({digest,cases},null,2)+'\n')
  }
}
