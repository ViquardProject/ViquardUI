import assert from 'node:assert/strict'

async function roundTrip(page,source,panel,close) {
  const result=await page.evaluate(async ({source,panel,close})=>{
    const pick=s=>document.querySelector(s)
    const rect=n=>{ const {x,y,width,height}=n.getBoundingClientRect(); return [x,y,width,height] }
    const button=pick(source)
    const origin=rect(button)
    button.click()
    const el=pick(panel)
    const animation=()=>el.getAnimations().find(a=>a.id==='vq-morph')
    const read=p=>{
      const a=animation()
      if(!a)throw new Error('No transition '+JSON.stringify({panel,p,tier:document.documentElement.dataset.tier,source:origin,box:rect(el),active:el.getAnimations().map(a=>a.id),width:innerWidth,open:button.getAttribute('aria-expanded')}))
      a.pause()
      a.currentTime=a.effect.getTiming().duration*p
      return rect(el)
    }
    const start=read(0)
    const path=Array.from({length:21},(_,i)=>read(i/20))
    const middle=read(.385)
    const radius=getComputedStyle(el).borderTopLeftRadius
    const final=read(1)
    read(.385)
    pick(close).click()
    const reverse=read(0)
    const back=read(1)
    const a=animation()
    a.finish()
    await a.finished
    const overshoot=Math.max(...path.map(([x,y,w,h])=>Math.max(-x,-y,x+w-innerWidth,y+h-innerHeight)))
    return {origin,start,middle,final,reverse,back,radius,overshoot}
  },{source,panel,close})
  const {origin,start,middle,final,reverse,back,radius}=result
  if(panel==='.lab-side-panel')assert(result.overshoot<9,JSON.stringify(result))
  const near=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<1.1)
  assert(near(origin,start) && near(origin,back),JSON.stringify(result))
  assert(near(middle,reverse),JSON.stringify(result))
  assert(middle[2]>origin[2] && middle[2]<final[2] && parseFloat(radius)>0,JSON.stringify(result))
}

async function moveCards(page) {
  const result=await page.evaluate(()=>{
    const q=document.querySelector('#lab-search'),card=document.querySelector('#C04')
    const x=()=>card.getBoundingClientRect().x
    const hit=text=>{q.value=text;q.dispatchEvent(new Event('input',{bubbles:true}))}
    const read=fraction=>{
      const a=card.getAnimations().find(a=>a.id==='vq-match')
      a.pause()
      a.currentTime=fraction*a.effect.getTiming().duration
      return x()
    }
    const initial=x()
    hit('slider')
    const start=read(0),end=read(.999),middle=read(.47)
    hit('')
    const reverse=read(0)
    for(const a of document.getAnimations()) if(a.id.startsWith('vq-'))a.finish()
    return {initial,start,end,middle,reverse}
  })
  assert(Math.abs(result.initial-result.start)<1 && Math.abs(result.end-result.start)>80,JSON.stringify(result))
  assert(Math.abs(result.middle-result.reverse)<1,JSON.stringify(result))
}

export async function check(page) {
  await page.setViewportSize({width:1380,height:930})
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  await roundTrip(page,'#lab-options','#lab-settings','#lab-options')
  await page.locator('#lab-settings').waitFor({state:'hidden'})
  await roundTrip(page,'#C01 .lab-write','dialog.lab-copy','.lab-copy [data-dismiss]')
  await page.locator('.lab-copy').waitFor({state:'detached'})
  await moveCards(page)
  await page.locator('#lab-sidebar [data-scene=music]').click()
  await page.locator('#music-tools').waitFor()
  const count=await page.evaluate(()=>{
    for(const a of document.getAnimations())if(a.id.startsWith('vq-'))a.finish()
    document.querySelector('#music-tools [data-tool=list]').click()
    return document.getAnimations().filter(a=>a.id==='vq-album' && a.effect.target.matches('img[data-cover]')).length
  })
  assert(count>=3,'Album pictures should move into the matching rows')
  await page.setViewportSize({width:408,height:824})
  await page.locator('#lab-open').waitFor()
  // The CSS breakpoint can show the button before the media query's
  // change handler has switched the desktop sidebar to a closed drawer.
  await page.locator('#lab-sidebar[inert]').waitFor({state:'attached'})
  await roundTrip(page,'#lab-open','.lab-side-panel','#lab-close')
  await page.locator('.lab-side-panel').waitFor({state:'hidden'})
  assert.equal(await page.locator('#lab-main').evaluate(el=>el.inert),false)
  await page.evaluate(()=>{
    document.querySelector('#lab-open').click()
    document.documentElement.dataset.motion='reduce'
  })
  await page.waitForFunction(()=>!document.querySelector('#lab-sidebar').hasAttribute('data-morph'))
  assert.equal(await page.locator('#lab-open').getAttribute('aria-expanded'),'true')
  await page.locator('#lab-close').click()
  assert.equal(await page.locator('.lab-side-panel').isVisible(),false)
}
