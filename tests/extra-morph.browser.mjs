import assert from 'node:assert/strict'

async function card(page,id) {
  const root=page.locator('#C'+id+' .lab-stage').first()
  await root.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  return root
}

// Sample one timeline in a single JS task. Slow frames and a busy GPU should
// never affect this measurement of the join between two interrupted paths.
async function panels(page) {
  for(const id of [50,51,52,53,59,61]){
    const root=await card(page,id)
    const gaps=await root.evaluate(el=>{
      const button=el.querySelector('[data-open]')
      const source=button.closest('[data-vq-surface=viewer] .vq-sf-postcard')??button
      const panel=el.querySelector('dialog')
      const diff=(a,b)=>Math.max(...['x','y','width','height'].map(key=>Math.abs(a[key]-b[key])))
      const rect=()=>panel.getBoundingClientRect()
      const clock=()=>panel.getAnimations().find(a=>a.id==='vq-morph')
      const start=source.getBoundingClientRect()
      button.click()
      const enter=clock()
      if(!enter)return ['No opening morph']
      enter.pause()
      enter.currentTime=0
      const birth=diff(start,rect())
      enter.currentTime=enter.effect.getTiming().duration*.37
      const mid=rect()
      panel.dispatchEvent(new Event('cancel',{cancelable:true}))
      const exit=clock()
      if(!exit||enter===exit)return ['No reversed morph']
      const join=diff(mid,rect())
      exit.finish()
      return [birth,join]
    })
    assert(gaps.every(v=>v<1.5),'C'+id+' opening and reversal gaps in CSS pixels '+gaps)
    await root.locator('dialog').waitFor({state:'hidden'})
    await root.locator('[data-open][aria-expanded=false]').waitFor()
    assert.equal(await root.locator('dialog').evaluate(el=>el.getAnimations({subtree:true})
      .filter(a=>a.id==='vq-morph-content').length),0)
  }
}

async function transfer(page) {
  const root=await card(page,45)
  const check=await root.evaluate(el=>{
    const first=el.querySelector('.vf-list [data-vf-at]')
    const key=first.getAttribute('data-vf-at')
    const current=()=>el.querySelector('.vf-flight')
    const position=()=>current().getBoundingClientRect()
    const value=()=>el.querySelector('[data-vf-value]').value
    const before=value()
    first.click()
    const original=current()
    const action=original.getAnimations()[0]
    action.pause()
    action.currentTime=action.effect.getTiming().duration*.34
    const a=position()
    el.querySelector('[data-vf-at="'+key+'"]').click()
    const b=position()
    return {joined:Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.width-b.width)),
      unique:!original.isConnected&&el.querySelectorAll('.vf-flight[aria-hidden=true]').length===1,
      inert:getComputedStyle(current()).pointerEvents==='none',restored:before===value()}
  })
  assert(check.joined<1.5,'C45 transfer row reversal gap '+check.joined)
  assert(check.unique&&check.inert&&check.restored,JSON.stringify(check))
  await root.locator('.vf-flight').waitFor({state:'detached'})
}

async function wizard(page) {
  const root=await card(page,55)
  const gap=await root.evaluate(el=>{
    const [a,b]=el.querySelectorAll('section:not([hidden]) [data-choice]')
    const current=()=>el.querySelector('.vq-sf-selection')
    b.click()
    const action=current().getAnimations()[0]
    action.pause()
    action.currentTime=action.effect.getTiming().duration*.4
    const from=current().getBoundingClientRect()
    a.click()
    const to=current().getBoundingClientRect()
    return Math.max(...['left','top','right','bottom'].map(k=>Math.abs(from[k]-to[k])))
  })
  assert(gap<1.5,'C55 interrupted choice gap '+gap)
  await root.locator('.vq-sf-selection').waitFor({state:'detached'})
  assert.equal(await root.locator('[data-in-flight]').count(),0)
}

async function fan(page) {
  const root=await card(page,57)
  const gaps=await root.evaluate(el=>{
    const trigger=el.querySelector('[data-trigger]')
    const choices=Array.from(el.querySelectorAll('[data-quick] button'))
    const boxes=()=>choices.map(b=>b.getBoundingClientRect())
    const pivot=trigger.getBoundingClientRect()
    trigger.click()
    const start=boxes().map(b=>Math.hypot(b.left-pivot.left+(b.width-pivot.width)/2,
      b.top-pivot.top+(b.height-pivot.height)/2))
    for(const button of choices){
      const run=button.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform))
      run.pause()
      run.currentTime=run.effect.getTiming().duration*.32
    }
    const before=boxes()
    const opacity=choices.map(button=>Number(getComputedStyle(button).opacity))
    // At peak travel the icon keeps its final dimensions. Reversing the
    // fan must sample both its position and its partially visible face.
    const stretch=before.map(b=>Math.max(Math.abs(b.width-pivot.width),Math.abs(b.height-pivot.height)))
    trigger.click()
    const reverse=boxes().map((a,i)=>Math.max(...['x','y','width','height'].map(k=>Math.abs(a[k]-before[i][k]))))
    const fade=choices.map((button,i)=>100*Math.abs(Number(getComputedStyle(button).opacity)-opacity[i]))
    return [...start,...stretch,...reverse,...fade]
  })
  assert(gaps.length&&gaps.every(d=>d<1.5),'C57 fan origin and reversal gaps '+gaps)
  await root.locator('[data-quick]').waitFor({state:'hidden'})
}

async function strokes(page) {
  const root=await card(page,69)
  const check=await root.evaluate(el=>{
    const button=el.querySelector('[data-cmd=play]')
    const path=button.querySelector('path')
    const support=CSS.supports('d','path(\"M0 0L1 1\")')
    const shape=()=>getComputedStyle(path).getPropertyValue('d')
    const first=shape()
    button.click()
    const action=path.getAnimations()[0]
    action.pause()
    action.currentTime=action.effect.getTiming().duration*.4
    const mid=shape()
    button.click()
    return {same:path===button.querySelector('path'),unchanged:!support||mid===shape(),
      bent:!support||mid!==first,paused:button.dataset.icon==='play'}
  })
  assert(Object.values(check).every(Boolean),'C69 interrupted stroke '+JSON.stringify(check))
}

async function messages(page) {
  const root=await card(page,66)
  const shape=await root.evaluate(el=>{
    const input=el.querySelector('input')
    input.value='test <text>'
    input.dispatchEvent(new Event('input',{bubbles:true}))
    el.querySelector('[data-cmd=send]').click()
    const moving=el.querySelector('.vc-transfer-message')
    const empty=moving?.textContent===''&&moving.getAttribute('aria-hidden')==='true'
    const text=el.querySelector('[role=log] p:last-child').textContent
    document.querySelector('[data-grade=L0]').click()
    return {empty,text}
  })
  assert.deepEqual(shape,{empty:true,text:'test <text>'})
  await root.locator('.vc-transfer').waitFor({state:'detached'})
  assert(await root.locator('[role=log] p').last().isVisible())
}

export async function check(page){
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  await panels(page)
  await transfer(page)
  await wizard(page)
  await fan(page)
  await strokes(page)
  await messages(page)
}
