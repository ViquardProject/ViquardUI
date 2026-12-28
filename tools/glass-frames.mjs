// Real-time diagnostic. Leave hardware acceleration and the optical policy
// alone. A missing effect must never count as a faster sample.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const html = readFileSync(process.argv[2] ?? 'index.html')
const sha = createHash('sha256').update(html).digest('hex')
const runs = []
const browser = await chromium.launch(process.env.CHROMIUM_PATH ?
  { executablePath:process.env.CHROMIUM_PATH } : { channel:'chromium' })

function record() {
  const root = document.documentElement
  const events = [], ticks = [], long = [], policy = []
  let active = true
  const collect = entries => {
    for (const e of entries) long.push({
      start:e.startTime, duration:e.duration, layoutStart:e.styleAndLayoutStart,
      scripts:e.scripts.map(s=>[s.invoker,s.duration,s.forcedStyleAndLayoutDuration])
    })
  }
  const observer = new PerformanceObserver(list => collect(list.getEntries()))
  observer.observe({type:'long-animation-frame'})
  const watch = new MutationObserver(list => {
    for (const m of list) policy.push([m.attributeName,m.oldValue])
  })
  watch.observe(root,{attributeFilter:['data-tier','data-theme','data-optics-budget'],attributeOldValue:true})
  const scope = new AbortController()
  for (const type of ['pointerdown','gotpointercapture','pointerup','lostpointercapture','pointercancel'])
    window.addEventListener(type,()=>events.push([type,performance.now()]),{signal:scope.signal,capture:true})
  function tick(now) {
    if (!active) return
    ticks.push(now)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  window.stopRecording = () => {
    active = false
    scope.abort()
    collect(observer.takeRecords())
    observer.disconnect()
    watch.disconnect()
    return { events,ticks,long,policy,tier:root.dataset.tier,theme:root.dataset.theme,
      budget:root.dataset.opticsBudget,pinned:document.querySelector('#lab-hold-optics').checked }
  }
}

function inspect(id) {
  const card = document.getElementById(id)
  if (id === 'C08') {
    const glyphs = card.querySelector('canvas.vq-adjust-glyphs')
    const gl = card.querySelector('.vq-adjust-thumb canvas')?.getContext('webgl2')
    return { glyphs:glyphs && [glyphs.width,glyphs.height],
      lens:gl && !gl.isContextLost() && [gl.drawingBufferWidth,gl.drawingBufferHeight] }
  }
  const face = card.querySelector('[data-prism] .vq-nav-face')
  const filter = document.getElementById(face?.style.filter.match(/#([\w-]+)/)?.[1])
  return { scale:filter?.querySelector('feDisplacementMap')?.scale.baseVal,
    soft:!!filter?.querySelector('feGaussianBlur'),rim:!!card.querySelector('.vq-nav-rim canvas') }
}

async function drag(page,id) {
  const segment = id === 'C08'
  const start = page.locator(segment ? '#C08 .vq-adjust-slot' : '#C10 .vq-nav-rail a').first()
  await start.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}))
  await page.waitForTimeout(650)
  const {x,y,width,height} = await start.boundingBox()
  const left = x+width/2, right = x+width*(segment ? 2.45 : 2.5), center = y+height/2
  await page.mouse.move(left,center)
  await page.evaluate(record)
  await page.mouse.down()
  for (let i=0; i<4; i++) await page.mouse.move(i%2 ? left : right,center,{steps:20})
  const optics = await page.evaluate(inspect,id)
  await page.mouse.up()
  await page.waitForTimeout(720)
  const trace = await page.evaluate(()=>window.stopRecording())
  const gaps = trace.ticks.slice(1).map((t,i)=>Math.round((t-trace.ticks[i])*10)/10).sort((a,b)=>a-b)
  const summary = { n:gaps.length,p50:gaps[Math.floor(gaps.length/2)],p95:gaps[Math.ceil(gaps.length*.95)-1],
    max:gaps.at(-1),gaps50:gaps.filter(d=>d>=50).length }
  return { id,optics,summary,...trace }
}

async function measure(theme,rate,mobile) {
  const viewport = mobile ? {width:390,height:844} : {width:1366,height:870}
  const page = await browser.newPage({viewport,deviceScaleFactor:mobile ? 3 : 1,colorScheme:theme})
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  const url = 'http://localhost/index.html?glass=1&theme='+theme
  await page.route('**/*',r=>r.request().url()===url ?
    r.fulfill({body:html,contentType:'text/html; charset=utf-8'}) : r.abort())
  try {
    await page.goto(url)
    await page.waitForSelector('html[data-ready=true][data-tier=L2]')
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate',{rate})
    for (const id of ['C08','C10']) {
      const run = await drag(page,id)
      runs.push({viewport,theme,rate,mobile,...run})
      console.log(theme,rate,viewport.width,id,run.summary,run.optics)
      assert.deepEqual(errors,[])
      assert.equal(run.theme,theme)
      assert.equal(run.tier,'L2')
      assert.equal(run.budget,undefined)
      assert(run.pinned && !run.policy.length && run.summary.n)
      assert(run.events.some(([event])=>event==='gotpointercapture'))
      assert(!run.events.some(([event])=>event==='pointercancel'))
      const o = run.optics
      if (id==='C08') assert(o.glyphs?.every(v=>v>0) && o.lens?.every(v=>v>0))
      else assert(o.soft && o.rim && o.scale>0)
    }
  } finally { await page.close() }
}

try {
  for (const mobile of [false,true]) for (const theme of ['dark','light'])
    for (const rate of [1,4]) await measure(theme,rate,mobile)
} finally {
  mkdirSync('artifacts',{recursive:true})
  const path = 'artifacts/glass-frames-'+sha.slice(0,12)+'.json'
  writeFileSync(path,JSON.stringify({sha,chromium:browser.version(),runs},null,2)+'\n')
  console.log(path)
  await browser.close()
}
