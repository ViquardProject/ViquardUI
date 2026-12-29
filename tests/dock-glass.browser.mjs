import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

async function finish(bar) {
  await bar.evaluate(el=>Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished)))
}

async function read(bar) {
  return bar.evaluate(el=>{
    const lens=el.querySelector('[data-cursor]')
    const style=getComputedStyle(lens)
    const {x,y,width,height}=lens.getBoundingClientRect()
    return {
      x:x+width/2,y:y+height/2,width,height,ray:lens.style.getPropertyValue('--vq-dock-ray'),
      map:lens.style.getPropertyValue('--vq-active-map'),
      filter:style.backdropFilter, coverage:Array.from(el.querySelectorAll('button'),
        button=>Number(button.style.getPropertyValue('--vq-coverage'))),
      current:el.querySelector('button[aria-pressed=true]').dataset.vqTip,
      count:el.querySelectorAll('[data-cursor],button[aria-pressed=true]').length
    }
  })
}

export async function check(page) {
  await page.setViewportSize({width:1360,height:880})
  await selectTier(page,'L2','dock optics')
  if(await page.locator('html').getAttribute('data-theme')!=='light')
    await page.locator('#lab-theme').evaluate(el=>el.click())
  // These controls share the same rail in the inspector and in the gallery.
  // At rest the original stop masks the progress line at its centre.
  const idle=await page.locator('#C04 .vq-adjust-thumb,#C05 .vq-adjust-thumb,#C61 .vq-adjust-thumb')
    .evaluateAll(ns=>ns.map(n=>getComputedStyle(n,'::before').backgroundColor))
  assert(idle.length>=5 && idle.every(color=>color==='rgb(255, 255, 255)'),JSON.stringify(idle))
  assert.equal(await page.locator('#C10 .vq-nav-dock').evaluate(el=>
    getComputedStyle(el).getPropertyValue('--vq-dock-selection').trim()),'#e9e9eb')

  const bar=page.locator('#C58 [role=toolbar]')
  await bar.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.waitForSelector('#C58 [data-vq-optical]')
  const start=await read(bar)
  assert.equal(start.current,await bar.locator('button[aria-pressed=true]').getAttribute('aria-label'))
  const mapped=page.context().browser()?.browserType().name()==='chromium'
  if(mapped) {
    assert.match(start.filter,/vq-facet-/)
    assert.equal(await page.locator('filter:has([result=transmission]) feDisplacementMap').count(),2)
  }
  assert.deepEqual(start.coverage,[1,0,0,0])
  const buttons=bar.locator('button')
  const last=await buttons.last().boundingBox()
  const pitch=(last.x+last.width/2-start.x)/3
  await page.mouse.move(start.x,start.y)
  await page.mouse.down()
  await page.waitForFunction(w=>document.querySelector('#C58 [data-cursor]').getBoundingClientRect().width>w+2,start.width)
  for(const step of [.5,1,2,1,.5]){
    await page.mouse.move(start.x+step*pitch,start.y)
    const now=await read(bar)
    assert(Math.abs(now.x-start.x-step*pitch)<1)
    assert.notEqual(now.ray,start.ray)
    assert.equal(now.map,start.map)
    assert.equal(now.count,2)
    assert.equal(now.current,start.current)
    if(step===.5) assert(now.coverage[0]>0 && now.coverage[1]>0)
    else assert.equal(now.coverage[step],1)
  }
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await finish(bar)
  const cancel=await read(bar)
  assert.equal(cancel.current,start.current)
  assert(Math.abs(cancel.x-start.x)<.5)
  assert.equal(cancel.map,start.map)
  await buttons.first().press('End')
  await finish(bar)
  const end=await read(bar)
  assert.equal(end.count,2)
  assert.deepEqual(end.coverage,[0,0,0,1])
  assert.equal(end.map,start.map)
  assert.equal(await bar.getAttribute('data-tracking'),null)
  await page.locator('#lab-solid').evaluate(el=>el.click())
  await page.waitForFunction(()=>!document.querySelector('#C58 [data-vq-optical]'))
  assert.equal((await read(bar)).map,'')
  assert.equal(await page.locator('filter:has([result=transmission])').count(),0)
  await buttons.last().press('Home')
  assert.equal((await read(bar)).current,start.current)
}
