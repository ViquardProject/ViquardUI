import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { chromium, firefox, webkit } from 'playwright'

const root = process.argv.includes('--archived-36') ? 'artifacts/studio/archive36/' : ''
const info=JSON.parse(readFileSync(root+'artifacts/ios27-index.json'))
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const gallery = root+'index.html'
console.log('Checking replay frames against',gallery)
assert.equal(digest(gallery),info.sha)
assert.equal(new Set(info.manifest.map(x=>x.id)).size,36)
assert.equal(info.manifest.reduce((n,s)=>s.count+n,0),info.total)
const base=process.argv.slice(2).find(arg=>!arg.startsWith('--')) || new URL('../'+root+'artifacts/',import.meta.url).href
for (const item of info.manifest) {
  const path=root+'artifacts/replays/'+item.slug+'.js'
  assert.equal(digest(path),item.hash)
  const raw=readFileSync(path,'utf8')
  const script=JSON.parse(raw.slice(raw.indexOf('(')+1,-1))
  assert.equal(script.slug,item.slug)
  assert.equal(script.frames.length,item.count)
  for (const f of script.frames) {
    assert(f.slice(4).every((i,k)=>k===1 && item.group==='dismiss' ? i===null : script.images[i]?.startsWith('UklGR')))
  }
}
async function load(page,slug) {
  await page.waitForFunction(slug=>document.querySelector('#component').value===slug &&
    document.querySelector('#stage').style.visibility==='visible' &&
    document.querySelector('#seek').max>0,slug)
  await page.evaluate(()=>Promise.all(Array.from(document.querySelectorAll('figure img'))
    .filter(img=>!img.closest('figure').hidden).map(img=>img.decode())))
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
}

async function inspect(name,engine) {
  const browser=await engine.launch(name==='chromium'?{channel:'chromium'}:{})
  try {
    const page=await browser.newPage({viewport:{width:1280,height:820}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    page.setDefaultTimeout(5500)
    await page.goto(base+'compare.html')
    await load(page,'C33')
    if (!root) {
      const picker = page.locator('#vq-component-picker-trigger')
      await picker.click()
      await page.locator('#vq-component-picker').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('#vq-component-picker').waitFor({ state:'hidden' })
      assert(await picker.evaluate(node=>document.activeElement===node))
      assert(await page.locator('.vq-adjust-range #seek').count())
    }
    await page.locator('#zoom').click()
    assert.equal(await page.locator('#zoom').getAttribute('aria-pressed'),'true')
    await page.locator('#native').click()
    assert.equal(await page.locator('#zoom').getAttribute('aria-pressed'),'false')
    await page.locator('#compare').check()
    await page.locator('#component').selectOption('page-drag')
    await load(page,'page-drag')
    await page.locator('#next').click()
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('#seek').inputValue(),'2')
    await page.locator('#speed').selectOption('1')
    await page.locator('#play').click()
    await page.waitForFunction(()=>document.querySelector('#next').disabled)
    await page.locator('#back').click()
    await page.locator('#seek').press('Home')
    assert.equal(await page.locator('#seek').inputValue(),'0')
    if(name==='chromium') {
      for(const item of info.manifest) {
        await page.locator('#component').selectOption(item.slug)
        await load(page,item.slug)
        assert.equal(await page.locator('#kit').textContent(),item.group==='appkit'?'AppKit':'UIKit')
        await page.locator('#seek').press('End')
        await load(page,item.slug)
        assert.equal(await page.locator('#seek').inputValue(),String(item.count-1))
        assert.equal(await page.locator('#prior').isHidden(),item.group==='dismiss')
      }
      await page.locator('#component').selectOption('C19')
      await load(page,'C19')
      await page.locator('#seek').press('End')
      await load(page,'C19')
      await page.screenshot({path:'artifacts/compare-desktop.png'})
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(base+'navigation-replay.html?component=C23')
    await load(page,'C23')
    await page.locator('#seek').press('End')
    await load(page,'C23')
    if(name==='chromium')await page.screenshot({path:'artifacts/compare-mobile.png',fullPage:true})
    await page.goto(base+'controls-replay.html?component=dock')
    await load(page,'controls-dock')
    await page.locator('#live').click()
    await page.locator('#C10 nav').waitFor()
    assert.deepEqual(errors,[])
    console.log(name,'passed')
  }finally{await browser.close()}
}
for (const [name,engine] of Object.entries({chromium,webkit,firefox})) await inspect(name,engine)
console.log(info.manifest.length, info.total, info.sha)
