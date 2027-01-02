import assert from 'node:assert/strict'

const handle=(page,id)=>page.locator('#C'+id+' [role=separator]')
async function point(control) {
  await control.evaluate(async el=>{
    el.scrollIntoView({block:'center',behavior:'instant'})
    // Drain the focus scroll and its anchoring adjustment before pointerdown.
    // The divider deliberately cancels a drag on a real viewport change.
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  })
  const b=await control.boundingBox()
  return {x:b.x+b.width/2,y:b.y+b.height/2}
}

async function sample(page,id,offset,x) {
  await page.waitForFunction(({id,offset})=>{
    const h=document.querySelector('#C'+id+' .vq-divider')
    return Math.abs(parseFloat(h.style.getPropertyValue('--vq-drag-offset'))-offset)<1.1
  },{id,offset})
  const state=await handle(page,id).locator('.vq-divider-lens').evaluate(lens=>{
    const css=getComputedStyle(lens), rect=lens.getBoundingClientRect()
    return {
      center:rect.left+rect.width/2,
      width:lens.offsetWidth,height:lens.offsetHeight,
      map:lens.style.getPropertyValue('--vq-active-map'),
      filter:css.backdropFilter||css.webkitBackdropFilter,
      x:parseFloat(css.getPropertyValue('--vq-flare-x')),
      rim:getComputedStyle(lens,'::before').backgroundImage,
      hidden:lens.getAttribute('aria-hidden'),
      l2:document.documentElement.dataset.tier==='L2'&&/Chrome\//.test(navigator.userAgent)&&
        CSS.supports('backdrop-filter','url(#local)')
    }
  })
  assert(Math.abs(state.center-x-offset)<1.1,'Divider projection must follow the grab point')
  assert.equal(state.hidden,'true')
  assert.match(state.rim,/conic-gradient/)
  assert(state.height>state.width)
  if(state.l2){
    assert.match(state.map,/url\(#vq-facet-\d+\)/)
    assert.match(state.filter,/url\(/)
  }
  return state
}

async function grip(page,id) {
  const control=handle(page,id),dx=id===32?11:29
  await control.press('Enter')
  const {x,y}=await point(control)
  const initial=await control.getAttribute('aria-valuenow')
  const active=control.locator('.vq-divider-lens')
  await page.mouse.move(x+3,y)
  await page.mouse.down()
  await active.waitFor({state:'attached'})
  await page.mouse.move(x+3+dx,y)
  const forward=await sample(page,id,dx,x)
  await page.mouse.move(x+3-dx,y+4)
  const reverse=await sample(page,id,-dx,x)
  assert.equal(forward.map,reverse.map)
  assert(forward.x>reverse.x,'Specular response must reverse with the drag')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await control.getAttribute('aria-valuenow'),initial)
  assert.equal(await active.count(),0)
  assert.equal(await control.getAttribute('data-dragging'),null)
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y,{steps:3})
  await sample(page,id,dx,x)
  await page.mouse.up()
  assert.notEqual(await control.getAttribute('aria-valuenow'),initial)
  await active.waitFor({state:'detached'})
  const name=forward.map.slice(5,-1)
  if(name)assert.equal(await page.locator('#'+name).count(),0)
  await control.press('Home')
  assert.equal(await control.getAttribute('aria-valuenow'),await control.getAttribute('aria-valuemin'))
  await control.press('End')
  assert.equal(await control.getAttribute('aria-valuenow'),await control.getAttribute('aria-valuemax'))
  await control.press('Enter')
  assert.equal(await control.getAttribute('aria-valuenow'),initial)
  return forward
}

async function reduced(page) {
  const control=handle(page,34),{x,y}=await point(control)
  const previous=await page.evaluate(()=>document.documentElement.getAttribute('data-motion'))
  try{
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+16,y,{steps:3})
    await sample(page,34,16,x)
    await page.evaluate(()=>document.documentElement.setAttribute('data-motion','reduce'))
    await control.locator('.vq-divider-lens').waitFor({state:'detached'})
    await page.mouse.move(x+34,y,{steps:3})
    await page.waitForFunction(()=>{
      const h=document.querySelector('#C34 .vq-divider')
      return h.hasAttribute('data-dragging') && Math.abs(parseFloat(h.style.getPropertyValue('--vq-drag-offset'))-34)<1.1
    })
    await page.mouse.up()
    assert(Number(await control.getAttribute('aria-valuenow'))>50)
    await control.press('Enter')
  }finally{
    await page.evaluate(previous=>{
      if(previous===null)document.documentElement.removeAttribute('data-motion')
      else document.documentElement.setAttribute('data-motion',previous)
    },previous)
  }
}

async function narrowDividers(page) {
  await page.setViewportSize({width:320,height:568})
  const table=page.locator('#C32 .vq-files')
  for(const dir of ['ltr','rtl']){
    await table.evaluate((el,dir)=>{el.dir=dir},dir)
    for(const key of ['Home','End']){
      await handle(page,32).press(key)
      const controls=await table.locator('thead button, thead .vq-divider').evaluateAll(items=>
        items.map(el=>el.getBoundingClientRect()).sort((a,b)=>a.x-b.x)
          .map(({left,right,width,height})=>({left,right,width,height})))
      assert.equal(controls.length,4)
      assert(controls.every((r,i)=>r.width>=44 && r.height>=44 &&
        (!i || r.left>=controls[i-1].right-.5)),dir+' '+key+' '+JSON.stringify(controls))
    }
  }
  const split=handle(page,34)
  await point(split)
  assert(await split.evaluate(el=>{
    const r=el.getBoundingClientRect()
    return r.width>=44 && [-21,0,21].every(dx=>
      el.contains(document.elementFromPoint(r.x+r.width/2+dx,r.y+r.height/2)))
  }),'C34 must accept an off-centre grip')
}

export async function check(page) {
  const grade=page.locator('[data-grade=L2]')
  if(await grade.count())await grade.evaluate(el=>el.click())
  const column=await grip(page,32),split=await grip(page,34)
  assert(column.width<split.width&&column.height<split.height,'Column and panel lenses have different geometry')
  await reduced(page)
  await narrowDividers(page)
}
