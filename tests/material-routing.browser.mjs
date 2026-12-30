import assert from 'node:assert/strict'

async function localLight(page, selector) {
  const node=page.locator(selector).first()
  await node.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(360)
  const {x,y,width,height}=await node.boundingBox()
  const sample=async pos=>{
    await page.mouse.move(x+pos*width,y+height*.5)
    // A native scroll notification need not arrive before the first hover.
    if (pos===.28) await page.evaluate(()=>document.dispatchEvent(new Event('scroll')))
    await page.clock.runFor(42)
    return node.evaluate(el=>{
      const s=getComputedStyle(el),surface=el.matches('.vq-btn,.vq-chip')?'::before':null
      return {x:parseFloat(s.getPropertyValue('--vq-ray-x')),active:el.getAttribute('data-vq-shine'),
        light:getComputedStyle(el,surface).backgroundImage.includes('radial-gradient')}
    })
  }
  const a=await sample(.28),b=await sample(.72)
  assert(a.active && a.light && b.light && b.x-a.x>20,selector+' '+JSON.stringify([a,b]))
  if (selector.startsWith('#C24 ')) {
    await page.evaluate(()=>new Promise(resolve=>{
      document.addEventListener('scroll',()=>resolve(),{once:true})
      window.scrollBy({top:160,behavior:'instant'})
    }))
    await page.clock.runFor(42)
    assert.equal(await node.getAttribute('data-vq-shine'),null)
  }
  await page.mouse.move(2,2)
  await page.clock.runFor(50)
  assert.equal(await node.getAttribute('data-vq-shine'),null)
  assert.equal(await page.locator('filter[id^="vq-facet-"]').count(),0)
}

// Reversals should move the two shoulder highlights, even when another
// pointer sample was consumed immediately before the frame was drawn.
async function dock(page) {
  const bar=page.locator('#C10 .vq-nav-dock')
  await bar.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(480)
  const {x,y,width,height}=await bar.locator('a').first().boundingBox()
  const pos=async f=>{
    await page.mouse.move(x+width*(.5+f),y+height/2)
    await page.clock.runFor(32)
    return bar.evaluate(n=>parseFloat(n.style.getPropertyValue('--vq-gleam-pos')))
  }
  await pos(0)
  await page.mouse.down()
  await page.clock.runFor(400)
  for (const i of [.25,.5,.75]) await pos(i)
  const forward=await pos(1)
  for(const i of [.8,.6,.4])await pos(i)
  const back=await pos(.2)
  assert(forward-back>19,JSON.stringify({forward,back}))
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.clock.runFor(800)
  assert.equal(await bar.locator('.vq-nav-rim canvas').count(),0)
}

export async function check(page){
  const now=Date.now()
  await page.clock.install({time:new Date(now)})
  await page.clock.pauseAt(new Date(now+2000))
  await page.reload()
  await page.clock.runFor(1100)
  await page.locator('[data-grade=L2]').evaluate(e=>e.click())
  await page.clock.runFor(800)
  for(const selector of ['#C01 .vq-btn:not(.vq-primary)','#C02 .vq-chip','#C24 .vq-field','#C27 .vq-drop']){
    await localLight(page,selector)
  }
  await dock(page)
  const button=page.locator('#C01 .vq-btn:not(.vq-primary)').first()
  await button.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(240)
  const {x,y,width,height}=await button.boundingBox()
  await page.mouse.move(x+width*.5,y+height*.5)
  await page.clock.runFor(50)
  await page.locator('[data-grade=L0]').evaluate(e=>e.click())
  await page.clock.runFor(600)
  assert.equal(await page.locator('[data-vq-shine],filter[id^="vq-facet-"]').count(),0)
}
