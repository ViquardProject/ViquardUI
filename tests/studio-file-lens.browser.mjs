import assert from 'node:assert/strict'

// Sample a controlled instant of the browser's actual animation. Interrupt it
// without advancing the clock, then verify that the visible rectangle survives.
async function reversal(page){
  const result=await page.locator('.pjt-tabs').evaluate(port=>{
    const read=node=>{
      const r=node.getBoundingClientRect()
      return {x:r.left,width:r.width}
    }
    const origin=port.querySelector('[aria-selected=true]')
    const before=read(origin)
    document.querySelector('[data-file="1"] .pjt-open').click()
    const lens=port.querySelector('.studio-file-lens')
    const selected=port.querySelector('[aria-selected=true]')
    const after=read(selected)
    if(!lens) return {before,after}
    function sample(t){
      const animation=lens.getAnimations()[0]
      animation.pause()
      animation.currentTime=t*animation.effect.getTiming().duration
      return read(lens)
    }
    const start=sample(0),end=sample(.999),middle=sample(.44)
    const style=getComputedStyle(lens)
    const passthrough=style.pointerEvents==='none' && lens.getAttribute('aria-hidden')==='true'
    const filter=style.backdropFilter
    origin.click()
    const reversed=sample(0)
    const count=port.querySelectorAll('.studio-file-lens').length
    lens.getAnimations()[0].finish()
    return {before,after,start,middle,end,reversed,count,passthrough,filter}
  })
  assert.notEqual(result.before.width,result.after.width)
  assert.equal(result.count,1)
  assert(result.passthrough)
  for(const key of ['x','width']){
    assert(Math.abs(result.before[key]-result.start[key])<1,'Lost starting '+key)
    assert(Math.abs(result.after[key]-result.end[key])<1,'Missed target '+key)
    assert(Math.abs(result.middle[key]-result.reversed[key])<1,'Jumped on reversal '+key)
  }
  assert(result.before.x<result.middle.x && result.middle.x<result.after.x)
  assert(result.middle.width>result.before.width && result.middle.width<result.after.width)
  console.log('Project file lens',result)
}

async function compact(page) {
  await page.locator('#pjt').evaluate(root=>{
    root.querySelectorAll('.pjt-open').forEach(el=>el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true})))
  })
  await page.setViewportSize({width:390,height:844})
  await page.waitForSelector('#pjt[data-compact]')
  const port=page.locator('#pjt .pjt-tabs')
  const chosen=port.locator('[aria-selected=true]')
  for(const key of ['Home','End','ArrowLeft','Home']){
    await chosen.press(key)
    assert(await port.evaluate(el=>{
      const tab=el.querySelector('[aria-selected=true]').getBoundingClientRect()
      const rail=el.getBoundingClientRect()
      return tab.left>=rail.left-1 && tab.right<=rail.right+1
    }),'Active tab outside the scrollport after '+key)
  }
  const remaining=port.locator('[role=tab]:visible')
  const count=await remaining.count()
  await chosen.locator('[data-dismiss]').click()
  assert.equal(await remaining.count(),count-1)
  await chosen.press('Delete')
  assert.equal(await remaining.count(),count-2)
  await chosen.press('Alt+Delete')
  assert.equal(await remaining.count(),1)
  await page.waitForFunction(()=>!document.querySelector('.studio-file-lens'))
  assert(await port.evaluate(el=>el.scrollWidth===el.clientWidth))
}

async function categories(page){
  await page.locator('#lab-sidebar [data-scene=document]').click()
  await page.locator('#doc-toolbar [data-tool=templates]').click()
  const chooser=page.locator('#doc-chooser')
  await chooser.waitFor()
  const state=await chooser.evaluate(el=>{
    const button=el.querySelector('[data-filter="基本"]')
    button.click()
    return {selected:button.getAttribute('aria-pressed'),lens:el.querySelectorAll('.studio-file-lens').length}
  })
  assert.deepEqual(state,{selected:'true',lens:1})
  await chooser.locator('[data-filter="图文"]').click()
  await chooser.locator('[data-cancel]').click()
  await chooser.waitFor({state:'hidden'})
  assert.equal(await chooser.locator('.studio-file-lens').count(),0)
}

export async function check(page){
  const original=page.viewportSize()
  await page.locator('[data-grade=L2]').first().evaluate(el=>el.click())
  await page.locator('#lab-sidebar [data-scene=project]').click()
  await page.locator('#pjt').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await reversal(page)
  await compact(page)
  await page.setViewportSize(original)
  await categories(page)
}
