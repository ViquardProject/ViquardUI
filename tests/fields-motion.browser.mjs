import assert from 'node:assert/strict'

const value=card=>card.locator('[data-vf-value]').inputValue()
const visible=page=>page.evaluate(()=>{
  const {tier,motion,solid,contrast}=document.documentElement.dataset
  const limited=matchMedia('(prefers-reduced-motion:reduce),(prefers-reduced-transparency:reduce),(prefers-contrast:more),(forced-colors:active)')
  return (tier==='L1'||tier==='L2') && motion!=='reduce' && solid!=='true' && contrast!=='true' && !limited.matches
})
async function center(locator){
  await locator.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}))
  const box=await locator.boundingBox()
  return {x:box.x+box.width/2,y:box.y+box.height/2,height:box.height,width:box.width}
}

async function drum(page){
  const card=page.locator('#C42 .vq-vf')
  const el=card.locator('.vf-drum').last()
  const start=await value(card)
  const {x,y,height}=await center(el)
  const row=height/3
  await el.evaluate(node=>{
    if(node.dataset.trace!==undefined) return
    node.addEventListener('pointerdown',e=>node.dataset.trace=String(e.pointerId))
    const input=node.closest('.vq-vf').querySelector('[data-vf-value]')
    input.dataset.events='0'
    input.addEventListener('change',()=>input.dataset.events=String(+input.dataset.events+1))
  })
  for(const cancel of ['Escape','pointercancel','lostpointercapture','blur']){
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x,y-row*.82,{steps:4})
    assert.equal(await value(card),start,'No provisional input should escape')
    assert.equal(await el.getAttribute('data-moving'),'')
    if(await visible(page)){
      assert.equal(await card.locator('.vf-wheel i[data-lit]').count(),1)
      const shade=await card.locator('.vf-wheel i').evaluate(node=>node.style.getPropertyValue('--vf-speed'))
      assert(Number.isFinite(Number.parseFloat(shade)))
    }
    if(cancel==='Escape') await page.keyboard.press('Escape')
    else await el.evaluate((node,type)=>{
      if(type==='blur') node.blur()
      else node.dispatchEvent(new PointerEvent(type,{pointerId:+node.dataset.trace,bubbles:true}))
    },cancel)
    await page.mouse.up()
    assert.equal(await el.getAttribute('data-moving'),null)
    assert.equal(await value(card),start)
  }
  await el.press('End')
  await el.press('ArrowDown')
  await el.press('ArrowUp')
  await el.press('ArrowDown')
  assert((await value(card)).endsWith(':00'))
  await page.waitForFunction(()=>{
    const drum=document.querySelector('#C42 .vf-drum:last-child')
    return !document.querySelector('#C42 [data-lit]') && drum.querySelector('span:nth-child(3)').textContent===drum.getAttribute('aria-valuenow').padStart(2,'0')
  })
  const events=card.locator('[data-vf-value]')
  const before=Number(await events.getAttribute('data-events'))
  await page.mouse.move(x,y)
  await page.mouse.down()
  for(const top of [y-row*.55,y+row*.32,y-row]) await page.mouse.move(x,top,{steps:3})
  assert((await value(card)).endsWith(':00'))
  await page.mouse.up()
  assert((await value(card)).endsWith(':05'))
  assert.equal(Number(await events.getAttribute('data-events')),before+1)
  await page.waitForFunction(()=>{
    const drum=document.querySelector('#C42 .vf-drum:last-child')
    return !document.querySelector('#C42 [data-lit]') && drum.querySelector('span:nth-child(3)').textContent===drum.getAttribute('aria-valuenow').padStart(2,'0')
  })
  assert.equal(await el.locator('span').nth(2).textContent(),'05')
}

async function choices(page){
  for(const [id,selector] of [[40,'.vf-stars'],[41,'.vf-pigments'],[46,'.vf-days'],[47,'.vf-people']]){
    const row=page.locator('#C'+id+' '+selector)
    const initial=row.locator('[aria-checked=true]')
    const original=await initial.getAttribute('data-vf-at')
    const buttons=row.locator('button')
    const target=original==='0'?await buttons.count()-1:0
    const from=await center(initial)
    const to=await center(buttons.nth(target))
    for(const cancel of [true,false]){
      await page.mouse.move(from.x,from.y)
      await page.mouse.down()
      await page.mouse.move(to.x,from.y,{steps:6})
      assert.equal(await initial.getAttribute('data-vf-at'),original,'Premature selection C'+id)
      if(id!==40 && await visible(page)){
        const lens=await row.locator('.vf-lens').boundingBox()
        assert(lens && Math.abs(lens.x+lens.width/2-to.x)<2,'Lens drift C'+id)
      }
      if(cancel) await page.keyboard.press('Escape')
      await page.mouse.up()
      assert.equal(await initial.getAttribute('data-vf-at'),cancel?original:String(target))
      // Both drags start at the selected button's centre. Grabbing during
      // the return spring would preserve its current offset, even past centre.
      if(cancel) await row.locator('.vf-lens').waitFor({state:'detached'})
    }
    await buttons.nth(target).press('Home')
    await buttons.nth(0).press('End')
    assert.equal(await initial.getAttribute('data-vf-at'),String(await buttons.count()-1))
  }
}

async function simplified(page){
  const el=page.locator('#C42 .vf-drum').last()
  const previous=await page.evaluate(()=>document.documentElement.dataset.motion)
  try {
    await el.press('ArrowDown')
    await page.evaluate(()=>document.documentElement.dataset.motion='reduce')
    await el.press('ArrowDown')
    assert.equal(await page.locator('#C42 [data-lit]').count(),0)
    assert.equal(await el.locator('span').nth(2).textContent(),(await el.getAttribute('aria-valuenow')).padStart(2,'0'))
    const group=page.locator('#C46 .vf-days')
    await group.locator('button').first().press('End')
    assert.equal(await group.locator('.vf-lens').count(),0)
  } finally {
    await page.evaluate(value=>{
      if(value===undefined) delete document.documentElement.dataset.motion
      else document.documentElement.dataset.motion=value
    },previous)
  }
}

export async function check(page){
  await drum(page)
  await choices(page)
  await simplified(page)
  await page.waitForFunction(()=>!document.querySelector('.vq-vf :is(.vf-lens,[data-lit],[data-vf-scrub],[data-moving])'))
}
