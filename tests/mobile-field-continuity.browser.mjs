import assert from 'node:assert/strict'

const groups=[[40,'.vf-stars'],[41,'.vf-pigments'],[46,'.vf-days'],[47,'.vf-people']]

// Pause one real transition in its middle. The next press must take over
// this painted position, even in the gap between two native buttons.
async function intercept(page,id,selector,tier){
  const row=page.locator('#C'+id+' '+selector)
  const {point,previous}=await row.evaluate(async (el,tier)=>{
    el.scrollIntoView({block:'center',behavior:'instant'})
    // A pending downgrade may land between two Playwright calls. Restore
    // the original tier in the same task that starts the next transition.
    const previous=document.documentElement.dataset.tier
    if(previous!==tier) document.querySelector('[data-grade='+tier+']').click()
    const buttons=el.querySelectorAll('button')
    buttons[0].click()
    for(const a of el.getAnimations({subtree:true}))a.finish()
    await Promise.resolve()
    buttons[buttons.length-1].click()
    const lens=el.querySelector('.vf-lens')
    if(!lens)return {point:null,previous}
    for(const a of lens.getAnimations()){
      a.pause()
      a.currentTime=83
    }
    const r=lens.getBoundingClientRect()
    return {point:{x:r.left+r.width/2,y:r.top+r.height/2,value:buttons.length-1},previous}
  },tier)
  if(previous!==tier)console.log('Selecting',tier,'for C'+id+' selection lens after',previous)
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

async function trace(page,tier,dispatch) {
  for(const [id,selector] of groups){
    const {row,point}=await intercept(page,id,selector,tier)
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

async function releaseSample(page,cdp) {
  // 最后一个位置只随抬手发送。滚动中间的一格不能提前写入表单。
  const send=(type,point)=>cdp.send('Input.dispatchMouseEvent',{
    type,...point,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1,
  })
  for(const [id,selector] of groups){
    const row=page.locator('#C'+id+' '+selector)
    const [first,middle,last]=await row.evaluate(el=>{
      el.scrollIntoView({block:'center',behavior:'instant'})
      const buttons=el.querySelectorAll('button')
      return [buttons[0],buttons[1],buttons[buttons.length-1]].map(button=>{
        const r=button.getBoundingClientRect()
        return {x:r.x+r.width/2,y:r.y+r.height/2}
      })
    })
    const selected=row.locator('[aria-checked=true]')
    const original=await selected.getAttribute('data-vf-at')
    await send('mousePressed',last)
    await send('mouseMoved',middle)
    assert.equal(await selected.getAttribute('data-vf-at'),original)
    await send('mouseReleased',first)
    assert.equal(await selected.getAttribute('data-vf-at'),'0','抬手位置 C'+id)
  }
}

async function wrappedLens(page,cdp,tier) {
  await page.setViewportSize({width:280,height:440})
  const {row,point:{x,y,value}}=await intercept(page,41,'.vf-pigments',tier)
  const target=await row.locator('[aria-checked=true] i').boundingBox()
  assert(Math.abs(x-target.x-target.width/2)<1 && Math.abs(y-target.y-target.height/2)<1,
    '跨行选色应在目标处淡入，不斜穿其他选项')
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]})
  await sample(row,x,value,'跨行选色中途接手')
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
  await row.locator('.vf-lens').waitFor({state:'detached'})
}

async function narrow(page,cdp) {
  await page.setViewportSize({width:280,height:440})
  const palette=page.locator('#C41 .vf-pigments')
  const [start,end]=await palette.evaluate(el=>{
    el.scrollIntoView({block:'center',behavior:'instant'})
    return [3,5].map(i=>{
      const r=el.querySelectorAll('button')[i].getBoundingClientRect()
      return {x:r.x+r.width/2,y:r.y+r.height/2,id:1}
    })
  })
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[end]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  assert.equal(await palette.locator('[aria-checked=true]').getAttribute('data-vf-at'),'5','换行后的色板横拖')
  await narrowTargets(page)
}

async function narrowTargets(page) {
  for(const width of [222,160]) {
    const issues=await page.evaluate(width=>{
      const groups=[[39,'.vf-tag'],[40,'.vf-stars'],[41,'.vf-pigments'],[46,'.vf-days'],[48,'.vf-address']]
      return groups.flatMap(([id,selector])=>{
        const stage=document.querySelector('#C'+id+' .lab-stage')
        stage.style.inlineSize=width+'px'
        const buttons=stage.querySelectorAll(selector+' button')
        const sizes=[...buttons].map(el=>el.getBoundingClientRect())
        const fits=sizes.every(r=>r.width>=44 && r.height>=44)
        return sizes.length && fits && stage.scrollWidth<=stage.clientWidth+1 ? [] : [{
          id, coarse:matchMedia('(any-pointer:coarse)').matches,
          overflow:stage.scrollWidth-stage.clientWidth, sizes:sizes.map(r=>[r.width,r.height])
        }]
      })
    },width)
    assert.deepEqual(issues,[],width+'px 容器内各触点至少 44×44 且不横向溢出')
  }
}

export async function check(page){
  const tier=await page.locator('html').getAttribute('data-tier')
  if(!['L1','L2'].includes(tier) || await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce),(forced-colors: active)').matches))return
  await trace(page,tier,async(type,point)=>{
    if(point)await page.mouse.move(point.x,point.y)
    if(type==='Start')await page.mouse.down()
    if(type==='Cancel'){await page.keyboard.press('Escape');await page.mouse.up()}
  })
  if(page.context().browser()?.browserType().name()!=='chromium')return
  await page.setViewportSize({width:390,height:844})
  const cdp=await page.context().newCDPSession(page)
  try{
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true})
    // Chromium can acknowledge a coalesced touch move before its pointer
    // event reaches the row. Synchronize on input, independently of the lens.
    await page.evaluate(()=>window.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch') window.touchX=event.clientX
    },{capture:true}))
    await trace(page,tier,async(type,point)=>{
      await cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:point?[{...point,id:1}]:[]})
      if(type==='Move') await page.waitForFunction(x=>Math.abs(window.touchX-x)<1,point.x)
    })
    await wrappedLens(page,cdp,tier)
    await page.setViewportSize({width:390,height:844})
    await page.emulateMedia({reducedMotion:'reduce'})
    await releaseSample(page,cdp)
    await narrow(page,cdp)
  }finally{
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false})
    await cdp.detach()
  }
  // Connecting a fine pointer must not shrink the same narrow-screen targets.
  await narrowTargets(page)
}
