import assert from 'node:assert/strict'

const root=(page,id)=>page.locator('#C'+id+' .vq-collection')
const reset=(page,id)=>page.locator('#C'+id+' .lab-reset').evaluate(el=>el.click())
const center=async node=>node.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))

// At the wrap boundary the last note needs an extra line. A centred
// tour must keep both the step row and the action row fixed.
async function wrappedGuide(group) {
  const changes=await group.evaluate(async el=>{
    const items=el.querySelectorAll('[data-item]'),guide=el.querySelector('.vc-guide')
    const width=el.style.width
    await Promise.allSettled(guide.getAnimations().map(a=>a.finished))
    const measure=()=>[guide.getBoundingClientRect().top,el.getBoundingClientRect().height]
    try {
      return [320,280,244].map(w=>{
        el.style.width=w+'px'
        items[2].click()
        const before=measure()
        items[1].click()
        return measure().map((value,i)=>Math.abs(value-before[i]))
      })
    }finally{el.style.width=width}
  })
  assert(changes.flat().every(value=>value<1),'Wrapped tour notes shifted the guide or its controls')
  const message=group.locator('.vc-explain p:visible')
  assert.equal(await message.count(),1)
  assert.match(await message.innerText(),/焦点/)
}

async function selection(page,id) {
  const group=root(page,id)
  await center(group)
  const gap=await group.evaluate(async el=>{
    const items=el.querySelectorAll('[data-item]')
    const pos=i=>items[i].querySelector('.vc-selection').getBoundingClientRect()
    items[2].click()
    // The whole tour guide also rises 50px when it opens. Hold that
    // independent motion so its compositor travel cannot count as a
    // marker jump between the two viewport measurements.
    const guide=el.querySelector('.vc-guide')?.getAnimations().find(a=>a.transitionProperty==='translate')
    if(guide){
      guide.pause()
      guide.currentTime=guide.effect.getTiming().duration*.3
      await guide.ready
    }
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const from=pos(2)
    items[1].click()
    const to=pos(1)
    guide?.play()
    return el.querySelector('.vc-selection').animate&&el.getAnimations({subtree:true}).length
      ?Math.hypot(from.left-to.left,from.top-to.top):0
  })
  assert(gap<2,'Rapidly retargeted marker must start from its displayed position in C'+id+' (gap '+gap+'px)')
  const item=group.locator('[data-item="1"]')
  await item.press(id===62?'ArrowDown':'ArrowRight')
  assert.equal(await group.locator('[aria-pressed=true]').getAttribute('data-item'),'2')
  if(id===72){
    await wrappedGuide(group)
    await page.keyboard.press('Escape')
    assert(await group.locator('.vc-explain').isHidden())
    assert(await group.locator('[data-cmd=advance]').evaluate(el=>el===document.activeElement))
  }
  await reset(page,id)
}

async function words(page) {
  const badge=root(page,63)
  const text=await badge.evaluate(el=>{
    el.dataset.vqCopy=JSON.stringify({count:'<{count}> {count}'})
    el.querySelector('[data-cmd=add]').click()
    return el.querySelector('[role=status]').textContent
  })
  assert.equal(text,'<4> 4')
  const tree=root(page,65),search=tree.locator('input')
  await search.fill('代码')
  await tree.locator('.vc-directory button:visible').click()
  const selected=await tree.locator('output').textContent()
  await search.fill('---')
  await search.fill('')
  assert.equal(await tree.locator('output').textContent(),selected)
  assert.deepEqual(await tree.locator('details').evaluateAll(nodes=>nodes.map(n=>n.open)),[true,false])
  await tree.locator('summary').last().click()
  await page.waitForFunction(()=>{
    const host=document.querySelector('#C65 .vc-directory'), folder=host.querySelector('details:last-child')
    const box=host.getBoundingClientRect(), item=folder.querySelector('button').getBoundingClientRect()
    return folder.open&&item.height>0&&item.top>=box.top-1&&item.bottom<=box.bottom+1
  })
  const excess=await tree.locator('.vc-directory').evaluate(async host=>{
    await Promise.allSettled(host.getAnimations({subtree:true}).map(a=>a.finished))
    const first=host.querySelector('details:last-child button')
    return Math.min(host.scrollTop,host.getBoundingClientRect().bottom-first.getBoundingClientRect().bottom)
  })
  assert(excess<1.5,'C65 should stop scrolling once the first file is visible')
  const composer=root(page,66),input=composer.locator('input')
  const lines=composer.locator('[role=log] p'), initial=await lines.count()
  await input.fill('<em>候选</em>')
  await input.dispatchEvent('keydown',{key:'Enter',isComposing:true})
  assert.equal(await lines.count(),initial)
  await input.press('Enter')
  assert.equal(await lines.last().textContent(),'<em>候选</em>')
  assert.equal(await lines.last().locator('em').count(),0)
  for(const id of [63,65,66])await reset(page,id)
}

async function drag(page,id) {
  const group=root(page,id),input=group.locator('input')
  await center(input)
  const b=await input.boundingBox(), start=await input.inputValue()
  const x=u=>b.x+b.width*u,y=v=>b.y+b.height*v
  const keys=await input.evaluate(el=>{
    // Physical gestures belong to the bound frame. Observe its actual
    // pointer ID, including engines where zero is a valid mouse ID.
    el.parentElement.addEventListener('pointerdown',e=>el.dataset.pointer=String(e.pointerId),{once:true})
    el.parentElement.closest('.vq-collection').addEventListener('vq-collection',()=>{
      el.dataset.events=String(Number(el.dataset.events||0)+1)
    })
    return document.documentElement.dataset.tier!=='L0'&&
      document.documentElement.dataset.motion!=='reduce'&&!matchMedia('(prefers-reduced-motion:reduce)').matches
  })
  await page.mouse.move(x(id===67?.5:.23),y(id===67?.12:.5))
  await page.mouse.down()
  if(keys)await group.locator('[data-lift]').waitFor({state:'attached'})
  if(id===67){
    for(const angle of [65,135,170,190,205]){
      await page.mouse.move(x(.5+.37*Math.sin(angle*Math.PI/180)),y(.5-.37*Math.cos(angle*Math.PI/180)))
    }
    assert(Number(await input.inputValue())>=98,'Dial crossed its dead zone')
    await page.keyboard.press('Escape')
  }else{
    for(const t of [.7,.53,.21,.81]){
      await page.mouse.move(x(t),y(.5))
      const dot=await group.locator('i').boundingBox()
      assert(Math.abs(dot.x+dot.width/2-x(t))<2,'Off-axis handle in C'+id)
    }
    if(id===68)await input.evaluate(el=>{
      const pointerId=Number(el.dataset.pointer),frame=el.parentElement
      if(!Number.isInteger(pointerId)||!frame.hasPointerCapture(pointerId))throw Error('C68 pointer was not captured')
      frame.dispatchEvent(new PointerEvent('pointercancel',{pointerId,bubbles:true}))
    })
    else await input.evaluate(el=>el.blur())
  }
  await page.mouse.up()
  assert.equal(await input.inputValue(),start,'Cancel must roll back C'+id)
  assert.equal(await input.getAttribute('data-events'),null)
  assert.equal(await group.locator('[data-lift]').count(),0)
  if(id===71){
    await input.press('Home')
    const thumb=await group.locator('i').boundingBox()
    const grip=thumb.x+thumb.width/2
    await page.mouse.move(grip,y(.5))
    await page.mouse.down()
    assert.equal(await input.inputValue(),'0','Gripping an inset edge handle must not jump')
    await page.mouse.move(x(.65),y(.5),{steps:3})
    await page.mouse.up()
    assert.equal(await input.getAttribute('data-events'),'2')
    await group.locator('[data-lift]').waitFor({state:'detached'})
    assert.equal(await group.locator('canvas').count()<=1,true)
  }
  await reset(page,id)
}

async function interrupt(page) {
  const group=root(page,71), input=group.locator('input')
  await center(input)
  const b=await input.boundingBox(),y=b.y+b.height/2
  await page.mouse.move(b.x+b.width*.28,y)
  await page.mouse.down()
  const prior=await page.evaluate(()=>document.documentElement.getAttribute('data-motion'))
  try{
    await page.evaluate(()=>document.documentElement.setAttribute('data-motion','reduce'))
    await page.mouse.move(b.x+b.width*.76,y)
    assert.equal(await group.locator('[data-lift],canvas').count(),0)
    assert(Math.abs(Number(await input.inputValue())-76)<=1)
    await reset(page,71)
    await page.mouse.up()
    assert.equal(await group.locator('[data-lift],canvas').count(),0)
  }finally{
    await page.evaluate(value=>{
      const doc=document.documentElement
      if(value===null)doc.removeAttribute('data-motion')
      else doc.setAttribute('data-motion',value)
    },prior)
  }
}

export async function check(page) {
  for(const id of [62,64,72])await selection(page,id)
  await words(page)
  for(const id of [67,68,71])await drag(page,id)
  await interrupt(page)
}
