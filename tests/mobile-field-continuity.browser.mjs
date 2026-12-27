import assert from 'node:assert/strict'

const groups=[[40,'.vf-stars'],[41,'.vf-pigments'],[46,'.vf-days'],[47,'.vf-people']]

// Pause one real transition in its middle. The next press must take over
// this painted position, even in the gap between two native buttons.
async function intercept(page,id,selector){
  const row=page.locator('#C'+id+' '+selector)
  const point=await row.evaluate(el=>{
    el.scrollIntoView({block:'center',behavior:'instant'})
    const buttons=el.querySelectorAll('button')
    buttons[0].click()
    for(const a of el.getAnimations({subtree:true}))a.finish()
    return Promise.resolve().then(()=>{
      buttons[buttons.length-1].click()
      const lens=el.querySelector('.vf-lens')
      if(!lens)return null
      for(const a of lens.getAnimations()){
        a.pause()
        a.currentTime=83
      }
      const r=lens.getBoundingClientRect()
      return {x:r.left+r.width/2,y:r.top+r.height/2,value:buttons.length-1}
    })
  })
  assert(point,'Missing selection lens C'+id)
  return {row,point}
}

async function sample(row,x,value,label){
  const state=await row.evaluate(el=>{
    const lens=el.querySelector('.vf-lens[data-tactile]')
    if(!lens)return null
    const r=lens.getBoundingClientRect()
    return {count:el.querySelectorAll('.vf-lens').length,center:r.x+r.width/2,
      width:r.width,contact:parseFloat(getComputedStyle(lens).getPropertyValue('--vf-contact')),
      selected:Number(el.querySelector('[aria-checked=true]').dataset.vfAt)}
  })
  assert(state,label+' missing contact')
  assert.equal(state.count,1,label+' overlapping lenses')
  assert.equal(state.selected,value,label+' committed during preview')
  assert(Math.abs(state.center-x)<1.1,label+' drift '+(state.center-x))
  assert(state.width>0 && state.contact>0 && state.contact<100,label+' invalid optical geometry')
  return state
}

async function trace(page,dispatch) {
  for(const [id,selector] of groups){
    const {row,point}=await intercept(page,id,selector)
    const {x,y,value}=point
    await dispatch('Start',{x,y})
    const initial=await sample(row,x,value,'grab C'+id)
    const contacts=[]
    for(const dx of [-14,-27,-12]){
      await dispatch('Move',{x:x+dx,y})
      contacts.push((await sample(row,x+dx,value,'reverse C'+id)).contact)
    }
    assert(contacts.some(v=>Math.abs(initial.contact-v)>1),'Static reflection C'+id)
    await dispatch('Cancel')
    await row.locator('.vf-lens').waitFor({state:'detached'})
    assert.equal(await row.locator('[aria-checked=true]').getAttribute('data-vf-at'),String(value))
  }
}

export async function check(page){
  if(!await page.evaluate(()=>['L1','L2'].includes(document.documentElement.dataset.tier)&&
    !matchMedia('(prefers-reduced-motion: reduce),(forced-colors: active)').matches))return
  await trace(page,async(type,point)=>{
    if(point)await page.mouse.move(point.x,point.y)
    if(type==='Start')await page.mouse.down()
    if(type==='Cancel'){await page.keyboard.press('Escape');await page.mouse.up()}
  })
  if(page.context().browser()?.browserType().name()!=='chromium')return
  await page.setViewportSize({width:390,height:844})
  const cdp=await page.context().newCDPSession(page)
  try{
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true})
    await trace(page,async(type,point)=>{
      await cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:point?[{...point,id:1}]:[]})
    })
  }finally{
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false})
    await cdp.detach()
  }
}
