import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

async function center(target) {
  const r=await target.boundingBox()
  return [r.x+r.width/2,r.y+r.height/2,r.width,r.height]
}

async function stage(page,id) {
  const scope=page.locator('#C'+id+' .lab-stage')
  await scope.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(220)
  return selector=>scope.locator(selector).first()
}

async function sheet(page,send) {
  const q=await stage(page,50), grip=q('[data-drag]')
  await q('[data-open]').evaluate(el=>el.click())
  await q('dialog').evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.finish()))
  await page.clock.runFor(80)
  const [x,y,,h]=await center(grip)
  assert(h>=44,'C50 touch handle')
  await send('Start',x,y)
  for(const n of [60,180,224,284,336,384])await send('Move',x,y-n)
  const [,top]=await center(grip)
  assert(y-top>225 && y-top<295,'elastic travel should decrease beyond the large detent')
  await send('End')
  await q('dialog').evaluate(el=>el.getAnimations().forEach(a=>a.finish()))
  await page.clock.runFor(460)
  const [,from]=await center(grip)
  await send('Start',x,from)
  for(const n of [24,75,110,148])await send('Move',x,from+n)
  await send('End')
  await q('dialog').evaluate(el=>el.getAnimations().forEach(a=>{a.pause();a.currentTime=56}))
  const [,mid]=await center(grip)
  await send('Start',x,mid)
  await page.clock.runFor(110)
  const [,hold]=await center(grip)
  assert(Math.abs(hold-mid)<1,'touch catches the moving sheet')
  await send('Cancel')
  await q('dialog').evaluate(el=>el.close())
}

async function dock(page,send) {
  const q=await stage(page,58)
  const cursor=q('[data-cursor]')
  const [start]=await center(cursor)
  const [x,y]=await center(q('[role=toolbar] button:last-child'))
  await send('Start',x,y)
  await send('Move',x-8,y)
  const [first]=await center(cursor)
  assert(Math.abs(first-start)<30,'first drag frame must start at the visible lens')
  for(const n of [20,38,66,90,50,24])await send('Move',x-n,y)
  const [last]=await center(cursor)
  assert(last>start+45,'lens follows a reversal')
  await send('Cancel')
  await page.clock.runFor(460)
  await cursor.evaluate(el=>el.getAnimations().forEach(a=>a.finish()))
  assert(Math.abs((await center(cursor))[0]-start)<1)
}

async function instruments(page,send) {
  for(const id of [67,68,71]){
    const q=await stage(page,id), input=q('input[type=range]')
    const [x,y,w]=await center(input)
    await input.evaluate(el=>{
      el.dataset.native='0'
      el.addEventListener('input',e=>{if(e.isTrusted)el.dataset.native++})
      el.parentElement.addEventListener('pointermove',e=>{el.lastTouchX=e.clientX})
    })
    await send('Start',x-w*.28,y)
    for(const n of [-.18,.02,.12,.28,.18,.07])await send('Move',x+n*w,y-14)
    const target=x-.066*w
    await send('Move',target,y-14)
    // Chromium can acknowledge a packet before dispatching its coalesced
    // pointermove. Sample the last contact before comparing it to release.
    const arrived=()=>input.evaluate((el,x)=>Math.abs(el.lastTouchX-x)<.75,target)
    for(let i=0;i<60 && !await arrived();i++)await page.waitForTimeout(16)
    assert(await arrived(),'C'+id+' did not receive the final move')
    const value=await input.inputValue()
    await send('End')
    assert.equal(await input.getAttribute('data-native'),'0','C'+id+' duplicated the physical gesture')
    assert.equal(await input.inputValue(),value)
    if(id===67)continue
    const lens=q(id===68?'.vc-plot i':'.vc-compare i')
    const [a,b]=await center(lens)
    await send('Start',a+13,b)
    assert(Math.abs((await center(lens))[0]-a)<1,'C'+id+' must retain an off-centre grip')
    await send('Move',a-22,b)
    await send('Cancel')
    assert.equal(await input.inputValue(),value)
  }
}

async function rotatePhoto(page,send) {
  await page.setViewportSize({width:320,height:480})
  const q=await stage(page,59), dialog=q('dialog')
  await q('[data-open]').evaluate(el=>el.click())
  await dialog.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.finish()))
  await page.clock.runFor(80)
  const [x,y]=await center(q('[data-viewport]'))
  const zoom=async()=>parseInt(await q('output').textContent())
  await send('Start',x-42,y,x+42)
  await send('Move',x-58,y,x+58)
  await send('Move',x-88,y,x+88)
  for(let i=0;i<60&&await zoom()<200;i++)await page.waitForTimeout(16)
  const held=await zoom()
  assert(held>=200,'two contacts zoom the picture')
  await page.setViewportSize({width:480,height:280})
  await page.clock.runFor(110)
  await send('Move',x-120,y,x+120)
  await send('End')
  assert.equal(await zoom(),held,'rotation retires the old contacts')
  assert(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'C59 zoom bar must fit below the pan area')
  const [a,b]=await center(q('[data-fit]'))
  await send('Start',a,b)
  await send('End')
  assert.equal(await zoom(),100,'reset must be directly tappable after rotating')
  await dialog.evaluate(el=>el.close())
}

async function compactInspector(page,send,session) {
  const q=await stage(page,61), dialog=q('dialog')
  await q('[data-open]').evaluate(el=>el.click())
  await dialog.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.finish()))
  const fits=()=>dialog.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1)
  assert(await fits(),'C61 controls fit alongside the landscape preview')
  const radius=q('[data-field=radius] input[type=range]')
  const [x,y,w]=await center(radius)
  await send('Start',x+w/4,y)
  await send('End')
  const value=await radius.inputValue()
  assert(+value>28,'C61 landscape slider accepts a tap')
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:false})
  await page.clock.runFor(110)
  assert(await fits(),'C61 landscape controls stay in view after switching to a mouse')
  assert(await q('[data-apply]').evaluate(el=>{
    const r=el.getBoundingClientRect()
    return r.width>=44 && r.height>=44 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }),'C61 apply remains reachable after the pointer change')
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:true})
  await page.setViewportSize({width:320,height:480})
  await page.clock.runFor(110)
  assert(await fits(),'C61 controls fit below the portrait preview')
  assert.equal(await q('[data-example]').evaluate(el=>el.style.borderRadius),value+'px')
  await dialog.evaluate(el=>el.close())
}

async function narrowControls(page,send) {
  await page.setViewportSize({width:280,height:480})
  const q=await stage(page,58)
  const [x,y]=await center(q('[data-cursor]'))
  const [a,b]=await center(q('[role=toolbar] button:last-child'))
  assert(Math.abs(b-y)<1,'C58 four touch targets fit on one track')
  await send('Start',x,y)
  await send('Move',x+42,y)
  await send('Move',a,b)
  await send('End')
  assert.equal(await q('[role=toolbar] button:last-child').getAttribute('aria-pressed'),'true')
  await selectTier(page,'L1','narrow rail')
  const rail=await page.locator('#C62 .vq-collection').evaluate(root=>{
    root.style.width='160px'
    const nav=root.querySelector('nav')
    const from=nav.offsetWidth
    nav.querySelector('[data-cmd=fold]').click()
    const runs=root.getAnimations({subtree:true})
    for(const a of runs){a.pause();a.currentTime=a.effect.getTiming().duration*.5}
    const mid=nav.offsetWidth,overflow=root.scrollWidth-root.clientWidth
    const opacity=Number(getComputedStyle(root.querySelector('section')).opacity)
    for(const a of runs)a.finish()
    return {from,mid,overflow,opacity,to:nav.offsetWidth}
  })
  assert(rail.from>rail.mid&&rail.mid>rail.to&&rail.opacity>0&&rail.opacity<1&&rail.overflow<=1,JSON.stringify(rail))
  const small=await page.evaluate(()=>{
    const undersized=[]
    for(const id of [56,57,62,65,66,69,74]) {
      const root=document.querySelector('#C'+id+' .lab-stage :is(.vq-sf,.vq-collection,.vq-week)')
      root.style.width='160px'
      for(const el of root.querySelectorAll('button,input')) {
        if(el.offsetWidth&&(el.offsetWidth<44||el.offsetHeight<44))undersized.push([id,el.offsetWidth,el.offsetHeight])
      }
      if(root.scrollWidth>root.clientWidth+1)undersized.push([id,'overflow'])
    }
    return undersized
  })
  assert.deepEqual(small,[],'touch controls in a narrow host')
  const edges=await page.evaluate(()=>{
    document.documentElement.style.fontSize='200%'
    const dial=document.querySelector('#C57 .vq-sf-postcard')
    dial.querySelector('[data-trigger]').click()
    for(const button of dial.querySelectorAll('[data-quick] button'))button.click()
    dial.getAnimations({subtree:true}).forEach(a=>a.finish())
    const box=node=>node.getBoundingClientRect()
    const card=document.querySelector('#C56 .vq-sf-postcard')
    return {
      swipe:box(card.querySelector('[data-glass=panel]')).top-box(card).top,
      gap:box(dial.querySelector('[data-quick] button')).top-box(dial.querySelector('output')).bottom
    }
  })
  assert(edges.swipe>=44 && edges.gap>=0,'C56 and C57 need clear touch targets at double text size '+JSON.stringify(edges))
}

// CDP supplies the native range's secondary drag. A synthetic PointerEvent
// alone would pass even if the UA later overwrote the selected value.
export async function check(page) {
  if(page.context().browser().browserType().name()!=='chromium')return
  const session=await page.context().newCDPSession(page)
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:true})
  await page.setViewportSize({width:390,height:844})
  await selectTier(page,'L1','surface touch')
  const now=Date.now()
  await page.clock.install({time:new Date(now)})
  await page.clock.pauseAt(new Date(now+2000))
  const send=async(type,x,y,second)=>{
    const touchPoints=[x,second].filter(n=>n!=null).map((x,id)=>({id,x,y}))
    await session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints})
    await page.clock.runFor(16)
  }
  try {
    await sheet(page,send)
    await dock(page,send)
    await instruments(page,send)
    await rotatePhoto(page,send)
    await compactInspector(page,send,session)
    await narrowControls(page,send)
  } finally { await session.detach() }
}
