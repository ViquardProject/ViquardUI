// Deterministic browser capture. No app timing hooks or replacement renderer.
// After a build, run 'node tools/record-glass.mjs' with Chromium and FFmpeg.
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'

const folder = resolve(process.env.VQ_OUTPUT || 'artifacts/liquid-glass')
const source = await readFile('index.html')
const server = createServer((req,res) => {
  if (!req.url.startsWith('/index.html')) return res.writeHead(404).end()
  res.setHeader('Content-Type','text/html;charset=UTF-8')
  res.end(source)
})
const frames = resolve(folder,'frames')
await mkdir(frames,{recursive:true})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {channel:'chromium'}),
  args:['--enable-unsafe-swiftshader']
})

const page = await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1.5})
const errors = []
page.on('pageerror',e => errors.push(e.message))
const client = await page.context().newCDPSession(page)
const clip = {x:0,y:0,width:1280,height:720,scale:1}
// Chromium builds differ over whether CDP's CSS clip includes the device
// pixel ratio. Measure the surface before capturing any JPEGs.
async function surface() {
  const {data} = await client.send('Page.captureScreenshot',{format:'png',clip,fromSurface:true})
  const png = Buffer.from(data,'base64')
  return [png.readUInt32BE(16),png.readUInt32BE(20)]
}
const cursor = page.mouse
const lens = '#lab-lens', pair = '#lab-duo [data-primary]'
const clock = page.clock
const videoStart = Date.now()
let index = 0
const sections = {}
const at = selector => page.locator(selector)
const action = selector => at(selector).evaluate(el=>el.click())
const assertTier = async () => {
  assert.deepEqual(errors,[])
  assert.equal(await at('html').getAttribute('data-tier'),'L2')
}
async function frame(hold = 1) {
  // Advance exactly one animation tick. Encoding time never determines the
  // spring's integration step. Unchanging pauses reuse a settled frame.
  await clock.runFor(16)
  const {data} = await client.send('Page.captureScreenshot',{
    format:'jpeg',quality:97,fromSurface:true,optimizeForSpeed:true,clip
  })
  const bytes = Buffer.from(data,'base64')
  for (let k=0;k<hold;k++) {
    await writeFile(resolve(frames,String(index).padStart(5,'0')+'.jpg'),bytes)
    if (++index%60===0) {
      await assertTier()
      console.log('frames',index,Math.round((Date.now()-videoStart)/1000)+'s elapsed')
    }
  }
  if (hold>1) await clock.runFor((hold-1)*16)
}
async function ticks(n) {
  for(let i=0;i<n;i++) await frame()
}
async function waitForPaint() {
  await page.evaluate(()=>document.getElementById('lab-art').decode())
  await page.waitForTimeout(70)
  await clock.runFor(880)
  await page.waitForTimeout(100)
  await clock.runFor(460)
  await assertTier()
  const mode = await at('#lab-viewer').getAttribute('data-mode')
  const target = mode === '2' ? '#lab-duo .vq-union-film canvas' : lens+' canvas'
  assert(await at(target).first().isVisible(),target+' did not render')
}
async function scene(label, plate, mode=0) {
  sections[label] = index
  console.log(label,index)
  if (plate !== undefined) await action('[data-plate="'+plate+'"]')
  await action('button[data-mode="'+mode+'"]')
  await waitForPaint()
}
async function center(selector) {
  const b = await at(selector).boundingBox()
  return [b.x+b.width/2,b.y+b.height/2]
}
async function drag(selector, points, release=21) {
  let [x,y] = await center(selector)
  await cursor.move(x,y)
  await cursor.down()
  await ticks(8)
  for(const [toX,toY,n,arc] of points){
    for(let i=1;i<=n;i++){
      const t = .5-.5*Math.cos(Math.PI*i/n)
      await cursor.move(x+(toX-x)*t,y+(toY-y)*t+arc*Math.sin(Math.PI*t))
      await frame()
    }
    x=toX
    y=toY
  }
  await cursor.up()
  await ticks(release)
  await assertTier()
}
async function capture() {
  const now = Date.now()
  await clock.install({time:new Date(now)})
  await clock.pauseAt(new Date(now+3000))
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html?specimen=glass')
  await waitForPaint()
  clip.scale = 1920/(await surface())[0]
  assert.deepEqual(await surface(),[1920,1080])
  await scene('clear')
  await frame(38)
  await drag(lens,[[349,308,97,-48],[891,386,109,67]])
  await frame(17)
  await scene('grid',3)
  await frame(20)
  await drag(lens,[[499,292,89,15],[302,407,56,-33],[648,342,70,16]])
  await frame(14)
  await scene('regular',1)
  await frame(14)
  await action('button[data-mode="1"]')
  await ticks(22)
  await drag(lens,[[890,290,62,45],[518,383,82,-39]])
  await action('button[data-mode="0"]')
  await ticks(22)
  await frame(14)
  await scene('merge',2,2)
  await frame(20)
  const [u,v] = await center(pair)
  await drag(pair,[[u-54,v-8,45,4],[u-181,v+55,41,4]],37)
  await frame(14)
  await scene('pinch',3,2)
  await frame(14)
  await drag(pair,[[u-75,v-27,64,0],[u-29,v+5,51,0]],36)
  await frame(20)
  await scene('return',0)
  await drag(lens,[[833,311,70,-14],[767,387,44,8]])
  await frame(46)
  await writeFile(resolve(folder,'chapters.json'),JSON.stringify({frames:index,sections},null,2))
}

try { await capture() }
finally { await browser.close(); server.close() }
const output = resolve(folder,'Liquid-Glass.mp4')
const metadata = resolve(folder,'chapters.ffmeta')
const titles = ['通透玻璃','网格折射与反射','标准玻璃','拖动与融合','接缝与分离','回到通透玻璃']
const marks = Object.values(sections)
assert.equal(marks.length,titles.length)
const lines = [';FFMETADATA1','title=Liquid Glass · ViquardUI 浏览器演示',
  'comment=Chromium WebGL 2 frame capture. No Apple device footage.']
for (const [i,start] of marks.entries()) {
  lines.push('[CHAPTER]','TIMEBASE=1/60','START='+start,'END='+(marks[i+1] ?? index),'title='+titles[i])
}
await writeFile(metadata,lines.join('\n')+'\n')
const result = spawnSync('ffmpeg',['-loglevel','error','-y','-framerate','60','-i',resolve(frames,'%05d.jpg'),
  '-f','ffmetadata','-i',metadata,'-map','0:v:0','-map_metadata','1','-map_chapters','1',
  '-frames:v',String(index),'-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
  '-c:v','libx264','-crf','15','-preset','veryfast','-colorspace','bt709','-color_trc','bt709',
  '-color_primaries','bt709','-an','-movflags','+faststart',output],{stdio:'inherit'})
assert.equal(result.status,0)
console.log(output)
