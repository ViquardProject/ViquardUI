// Optional development probe. The synthetic CPU setting is not a hardware pass.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const html = new URL('../index.html',import.meta.url)
const out = new URL('../artifacts/studio/',import.meta.url)
mkdirSync(out,{recursive:true})
const report = {
  html: createHash('sha256').update(readFileSync(html)).digest('hex'),
  conditions: { software:true, cpuRate:4, targetHardware:'unmeasured', metric:'requestAnimationFrame gap, not presentation latency' },
  scenes: [], menuCycles:0, errors:[]
}
const browser = await chromium.launch({channel:'chromium',args:['--disable-gpu','--disable-webgl']})
const quantile = (data,p) => {
  const sorted = data.slice().sort((a,b)=>a-b)
  return +sorted[Math.ceil(sorted.length*p)-1].toFixed(2)
}
try {
  const page = await browser.newPage({viewport:{width:1314,height:737},deviceScaleFactor:2})
  const client = await page.context().newCDPSession(page)
  await client.send('Emulation.setCPUThrottlingRate',{rate:report.conditions.cpuRate})
  page.on('pageerror',e=>report.errors.push(e.message))
  await page.addInitScript(() => {
    window.count = {draws:0,requests:0}
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function(...args) {
      window.count.draws++
      return draw.apply(this,args)
    }
    const frame = window.requestAnimationFrame
    window.requestAnimationFrame = function(...args) {
      window.count.requests++
      return frame.apply(this,args)
    }
  })
  page.setDefaultTimeout(6000)
  await page.goto(html.href + '?theme=dark#music')
  await page.waitForSelector('html[data-ready=true]')
  for (const scene of ['music','variants','document','project']) {
    await page.locator('.lab-nav[data-scene='+scene+']').click()
    await page.waitForSelector('#lab-main[data-scene='+scene+']')
    await page.locator('[data-grade=L1]').click()
    if (scene === 'music') {
      const button = page.locator('.song-cover .song-play').first()
      const menu = page.locator('#record-0')
      for (let i=0;i<8;i++) {
        await button.click({button:'right'})
        await menu.waitFor()
        await page.keyboard.press('Escape')
        await menu.waitFor({state:'hidden'})
        assert.equal(await page.locator('.vq-commands:visible:not([inert][aria-hidden="true"])').count(),0)
        assert.equal(await page.locator('.vq-menu-after button').count(),0)
        report.menuCycles++
      }
      await page.locator('.vq-commands:visible').first().waitFor({state:'hidden',timeout:1200})
    }
    await page.waitForTimeout(650)
    const stats = await page.evaluate(async scene=>{
      const scrolling = document.scrollingElement
      const start = document.documentElement.dataset.tier
      const distance = Math.min(380,scrolling.scrollHeight-innerHeight)
      const times = []
      const draws = window.count.draws
      if (distance>5 && (scene==='music'||scene==='variants')) {
        for (let i=0;i<=120;i++) {
          times.push(await new Promise(requestAnimationFrame))
          window.scrollTo(0,distance * (1-Math.cos(i*Math.PI/30)) / 2)
        }
      }
      await new Promise(r=>setTimeout(r,600))
      const baseline = {...window.count}
      await new Promise(r=>setTimeout(r,1600))
      return { scene, start, end:document.documentElement.dataset.tier, distance,
        gaps:times.slice(1).map((v,i)=>v-times[i]),
        drawsDuringScroll:baseline.draws-draws,
        idleMs:1600,idleDraws:window.count.draws-baseline.draws,idleFrameRequests:window.count.requests-baseline.requests,
        overflow: document.documentElement.scrollWidth>innerWidth }
    },scene)
    const {gaps,...rest} = stats
    if (gaps.length) Object.assign(rest,{samples:gaps.length,p95:quantile(gaps,.95),max:quantile(gaps,1),over50:gaps.filter(v=>v>50).length})
    report.scenes.push(rest)
  }
  console.log(report)
  assert.deepEqual(report.errors,[])
  assert(report.scenes.every(s=>!(s.overflow || s.idleDraws || s.idleFrameRequests)))
} finally {
  writeFileSync(new URL('software-profile.json',out),JSON.stringify(report,null,2)+'\n')
  await browser.close()
}
