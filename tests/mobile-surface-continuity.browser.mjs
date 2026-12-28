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
  const [x,y]=await center(grip)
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
  const send=async(type,x,y)=>{
    await session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:x==null?[]:[{id:0,x,y}]})
    await page.clock.runFor(16)
  }
  try {
    await sheet(page,send)
    await dock(page,send)
    await instruments(page,send)
  } finally { await session.detach() }
}
