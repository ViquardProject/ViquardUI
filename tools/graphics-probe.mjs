// Optional diagnostic on a new, isolated blank page after a failed run.
// All three cases use the same display size, shadow, CSS changes and real mouse.
import { build } from 'esbuild'

export async function graphicsProbe(browser) {
  const page = await browser.newPage({viewport:{width:1360,height:930},deviceScaleFactor:2})
  page.setDefaultTimeout(5000)
  try {
    const bundle = await build({
      stdin:{contents:"export { createRenderer } from './packages/glass/index.ts'; export { opticsLimits } from './packages/tokens/budget.ts'",resolveDir:process.cwd()},
      bundle:true, write:false, format:'iife',globalName:'optical'
    })
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    for (const kind of ['CSS','detached GL','visible GL','CSS']) {
      await page.evaluate(kind => {
        document.body.innerHTML = '<div style="position:absolute;top:350px;left:902px;width:36px;height:24px;border-radius:100%;background:#ddd;box-shadow:0 7px 9px #0002"></div>'
        const shell = document.body.firstChild, canvas = document.createElement('canvas')
        const lens = kind === 'CSS' ? null : optical.createRenderer(canvas,optical.opticsLimits,()=>{throw Error('GL context lost')})
        if (kind === 'visible GL') shell.append(canvas)
        lens?.colors(0x8888ff,0xffffff,0x22cc22,0xe6e6e8)
        const frames = [], moves = []
        let offset = 0, raf = 0
        document.onpointermove = event => {
          if (event.buttons) {
            offset = event.clientX - 922
            moves.push([performance.now(),document.timeline.currentTime,event.clientX])
          }
        }
        const start = performance.now()
        function draw(t) {
          const x = (t-start)/120, wave=Math.sin(x)
          const scaleX = 1.59+.07*wave, scaleY=1.54-.04*wave
          shell.style.transform='translateX('+offset+'px) scale('+scaleX+','+scaleY+')'
          lens?.draw({width:36,height:24,mode:2,scaleX,scaleY,lift:1,focus:1,direction:1,fill:1,
            left:-43-offset,right:20-offset,light:-.58},{u:0,v:0,du:1,dv:1})
          frames.push([t,performance.now()])
          raf = requestAnimationFrame(draw)
        }
        window.probe = { frames, end() {
          cancelAnimationFrame(raf)
          lens?.release()
          document.onpointermove = null
          return {kind,frames,moves}
        }}
        raf=requestAnimationFrame(draw)
      },kind)
      await page.mouse.move(922,362)
      await page.mouse.down()
      await page.waitForFunction(()=>window.probe.frames.length>=8)
      await page.mouse.move(907,362,{steps:4})
      await page.mouse.up()
      await page.waitForFunction(()=>window.probe.frames.length>=16)
      console.log('WebGL diagnostic',JSON.stringify(await page.evaluate(()=>window.probe.end())))
    }
  } finally { await page.close() }
}

// Keep diagnostics outside the measured tests. No result here can turn
// a failed check into a pass. Keep the real gallery, DPR and pointer path.
async function transferProbe(browser, label) {
  const page = await browser.newPage({viewport:{width:1360,height:930},deviceScaleFactor:2})
  page.setDefaultTimeout(5000)
  try {
    await page.goto(new URL('../index.html', import.meta.url).href)
    await page.waitForSelector('html[data-ready=true]')
    await page.locator('[data-grade=L2]').click()
    await page.locator('#C04 .lab-reset').click()
    const thumb = page.locator('#C03 .vq-adjust-thumb').first()
    const r = await thumb.boundingBox()
    const x = r.x + r.width/2, y = r.y + r.height/2
    await page.mouse.move(x,y)
    await thumb.evaluate(el => {
      const frames = [], moves = []
      const record = () => moves.push([performance.now(),document.timeline.currentTime])
      let raf
      function step(t) {
        frames.push([t,performance.now(),el.style.getPropertyValue('--vq-lens-glow')])
        raf = requestAnimationFrame(step)
      }
      document.addEventListener('pointerdown',() => {
        record()
        raf = requestAnimationFrame(step)
      },{once:true})
      document.addEventListener('pointermove',record)
      el.endFrames = () => {
        cancelAnimationFrame(raf)
        const state = document.querySelector('#lab-state')
        return {frames,moves,dpr:devicePixelRatio,tier:document.documentElement.dataset.tier,reason:state.title}
      }
    })
    await page.mouse.down()
    await page.waitForFunction(() => parseFloat(document.querySelector('#C03 .vq-adjust-thumb')
      .style.getPropertyValue('--vq-lens-glow')) > .995)
    await page.mouse.move(x-15,y,{steps:4})
    await page.mouse.up()
    console.log('Transfer diagnostic', label,JSON.stringify(await thumb.evaluate(el => el.endFrames())))
  } finally { await page.close() }
}

export async function comparePresentation(browser) {
  await transferProbe(browser,'default')
  const profiles = {
    nativeDpr: { 'layout.css.devPixelsPerPx':'2.0' },
    singleGL: { 'webgl.cgl.multithreaded':false },
    software: { 'gfx.webrender.software':true },
    remoteFlush: { 'webgl.auto-flush.gl':true }
  }
  for (const [label,firefoxUserPrefs] of Object.entries(profiles)) {
    const instance = await browser.browserType().launch({firefoxUserPrefs})
    try { await transferProbe(instance,label) } finally { await instance.close() }
  }
}
