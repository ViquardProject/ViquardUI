import assert from 'node:assert/strict'

const card=(p,id)=>p.locator('#C'+id+' .lab-stage .vq-sf')
const settle=(node,subtree=false)=>node.evaluate(async (el,subtree)=>{
  const animations=el.getAnimations({subtree}).filter(animation=>Number.isFinite(animation.effect.getComputedTiming().endTime))
  await Promise.allSettled(animations.map(a=>a.finished))
},subtree)

async function press(page,target,dx,dy,cancel=false) {
  await target.scrollIntoViewIfNeeded()
  const {x,y,width,height}=await target.boundingBox()
  const start={x:x+width/2,y:y+height/2}
  // The browser assigns the mouse pointer ID. Cancel the active grab only.
  if(cancel) await target.evaluate(el=>el.addEventListener('pointerdown',event=>{
    el.dataset.cancelId=String(event.pointerId)
  },{once:true}))
  await page.mouse.move(start.x,start.y)
  await page.mouse.down()
  await page.mouse.move(start.x+dx,start.y+dy,{steps:5})
  if(cancel) {
    const pointer=await target.getAttribute('data-cancel-id')
    assert.notEqual(pointer,null,'Missing pointerdown on the drag target')
    await target.dispatchEvent('pointercancel',{pointerId:Number(pointer),isPrimary:true,pointerType:'mouse'})
    await target.evaluate(el=>delete el.dataset.cancelId)
    await page.mouse.up()
  }
}

async function tray(p) {
  const sheet=card(p,50)
  const modal=sheet.locator('dialog')
  await sheet.locator('[data-open]').click()
  await settle(modal)
  const grip=modal.locator('[data-drag]')
  const h0=(await modal.boundingBox()).height
  await press(p,grip,0,-64,true)
  await settle(modal)
  assert.equal(await grip.getAttribute('aria-expanded'),'false')
  assert(Math.abs((await modal.boundingBox()).height-h0)<1)
  const pair=await grip.evaluate(e=>{
    const dialog=e.closest('dialog')
    e.click()
    const run=dialog.getAnimations().find(a=>a.effect.getKeyframes().some(f=>f.height))
    if(run) run.currentTime=run.effect.getComputedTiming().endTime*.18
    const h=dialog.getBoundingClientRect().height
    e.click()
    return [h,dialog.getBoundingClientRect().height,!!run]
  })
  if(pair[2]) assert(Math.abs(pair[0]-pair[1])<1,'sheet reversal starts at the presented height')
  await settle(modal)
  await grip.press('End')
  await settle(modal)
  assert.equal(await grip.getAttribute('aria-expanded'),'true')
  assert((await modal.boundingBox()).height>h0)
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
}

async function carousel(p) {
  const root=card(p,56)
  const slides=root.locator('[data-slides]')
  await root.locator('[data-ahead]').press('Home')
  await slides.locator('div:first-child:not([hidden])').waitFor()
  await slides.locator('div:not(:first-child):not([hidden])').first().waitFor({state:'hidden'})
  await slides.scrollIntoViewIfNeeded()
  const r=await slides.boundingBox()
  const dx=Math.round(r.width*.31)
  await press(p,slides,-dx,0)
  const pair=await slides.locator('div:not([hidden])').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x))
  assert.equal(pair.length,2)
  assert(Math.abs(pair[0]-r.x+dx)<2,'current slide stays under the pointer')
  assert(Math.abs(pair[1]-pair[0]-r.width)<1,'adjoining slide has no gap')
  await p.mouse.up()
  await slides.locator('div:first-child').waitFor({state:'hidden'})
  assert(await slides.locator('div:nth-child(2)').isVisible())
  await press(p,slides,dx,0,true)
  await slides.locator('div:first-child').waitFor({state:'hidden'})
  assert.equal(await root.locator('output span:not([hidden])').count(),1)
  assert(await slides.locator('div:nth-child(2)').isVisible())
  await root.evaluate(node=>{
    for(const key of ['ahead','ahead','back','back','back']) node.querySelector('[data-'+key+']').click()
  })
  await slides.locator('div:not(:first-child):not([hidden])').first().waitFor({state:'hidden'})
  assert(await slides.locator('div:first-child').isVisible())
  assert(await root.locator('output span:first-child').isVisible())
}

async function navigation(p) {
  const wizard=card(p,55)
  await wizard.evaluate(el=>{
    el.querySelector('[data-next]').click()
    el.querySelector('[data-prev]').click()
  })
  assert.equal(await wizard.locator('section:not([hidden])').count(),1)
  assert(await wizard.locator('[data-prev]').isDisabled())
  const dial=card(p,57)
  await dial.locator('[data-trigger]').evaluate(el=>{ el.click();el.click();el.click() })
  assert(await dial.locator('[data-quick]:not([inert])').isVisible())
  await p.keyboard.press('Escape')
  await dial.locator('[data-quick]').waitFor({state:'hidden'})
  assert(await dial.locator('[data-trigger]:focus').isVisible())
  const dock=card(p,58), buttons=dock.locator('[role=toolbar] button')
  await buttons.first().press('Home')
  await buttons.first().scrollIntoViewIfNeeded()
  const first=await buttons.first().boundingBox(),last=await buttons.last().boundingBox()
  if(Math.abs(first.y-last.y)<1) {
    await press(p,buttons.first(),last.x-first.x,0)
    await p.mouse.up()
    assert(await buttons.last().locator('[data-cursor]').isVisible())
    assert.equal(await buttons.last().getAttribute('aria-pressed'),'true')
  }
  await buttons.last().press('Home')
  await settle(dock.locator('[data-cursor]'))
  assert(await buttons.first().locator('[data-cursor]').isVisible())
  assert(await dock.locator('[data-pages] div:first-child').isVisible())
  const rows=card(p,60)
  await rows.evaluate(root=>{ for(const summary of root.querySelectorAll('summary')) summary.click() })
  assert.equal(await rows.locator('details[open]').count(),1)
  // The accordion and inspector share a grid row. Finish the accordion's
  // height change before targeting the neighbouring inspector button.
  await settle(rows,true)
  assert(await rows.locator('details:last-of-type[open]').isVisible())
}

async function values(modal,radius,saturation) {
  const state=await modal.evaluate(el=>{
    const fields=[...el.querySelectorAll('[data-field]')].map(field=>{
      const input=field.querySelector('input[type=range]')
      const entry=field.querySelector('input[type=number]')
      const fill=field.querySelector('.vq-adjust-fill')
      const slide=field.querySelector('.vq-adjust-slide')
      return {range:+input.value,entry:+entry.value,max:+input.max,aria:input.getAttribute('aria-valuetext'),
        progress:parseFloat(fill.style.getPropertyValue('--vq-progress')),position:parseFloat(slide.style.insetInlineStart)}
    })
    const example=el.querySelector('[data-example]')
    return {fields,radius:example.style.borderRadius,color:example.querySelector('img').style.filter}
  })
  assert.equal(state.radius,radius+'px')
  assert.equal(state.color,'saturate('+saturation+'%)')
  for(const [i,val] of [radius,saturation].entries()) {
    const row=state.fields[i]
    assert.equal(row.range,val)
    assert.equal(row.entry,val)
    assert(row.aria.startsWith(String(val)))
    assert(Math.abs(row.progress-val*100/row.max)<.01)
    assert(Math.abs(row.position-row.progress)<.01)
  }
}

async function inspector(p) {
  const root=card(p,61), modal=root.locator('[data-side]')
  await root.locator('[data-open]').click()
  await settle(modal)
  assert.equal(await modal.locator('[data-adjust=slider][data-bound]').count(),2)
  await modal.locator('[data-revert]').click()
  await values(modal,18,100)
  const radius=modal.locator('[data-field=radius]')
  const saturation=modal.locator('[data-field=saturation]')
  await radius.locator('input[type=range]').press('ArrowRight')
  await saturation.locator('input[type=number]').fill('72')
  await saturation.locator('input[type=number]').press('Tab')
  await values(modal,19,72)
  const rail=saturation.locator('.vq-adjust-path')
  const hit=saturation.locator('.vq-adjust-thumb')
  await rail.scrollIntoViewIfNeeded()
  const box=await rail.boundingBox()
  await press(p,hit,box.width*.24,0)
  await p.mouse.up()
  const value=Number(await saturation.locator('input[type=range]').inputValue())
  assert(value>95&&value<150)
  await values(modal,19,value)
  await modal.locator('[data-apply]').click()
  await modal.waitFor({state:'hidden'})
  assert.equal(await root.locator('.vq-sf-postcard').evaluate(el=>el.style.borderRadius),'19px')
  await root.locator('[data-open]').click()
  await values(modal,19,value)
  await modal.locator('[data-revert]').click()
  await values(modal,18,100)
  await p.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  await root.locator('[data-open]').click()
  await values(modal,19,value)
  await modal.locator('[data-revert]').click()
  await modal.locator('[data-apply]').click()
  await modal.waitFor({state:'hidden'})
}

export async function check(page) {
  await tray(page)
  await carousel(page)
  await navigation(page)
  await inspector(page)
}
