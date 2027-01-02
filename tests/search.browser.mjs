import assert from 'node:assert/strict'

async function resize(stage, width) {
  await stage.evaluate(async (el,width)=>{
    el.style.inlineSize=width+'px'
    el.style.maxInlineSize='none'
    el.style.alignSelf='center'
    el.scrollIntoView({behavior:'instant',block:'center'})
    for(let i=0;i<4;i++) await new Promise(requestAnimationFrame)
  },width)
}

async function shortViewport(page, stage, field, trigger, list) {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:320,height:480})
  await resize(stage,262)
  await trigger.click()
  await list.waitFor()
  await field.press('ArrowUp')
  const last=await list.locator('li').last().getAttribute('id')
  assert.equal(await field.getAttribute('aria-activedescendant'),last)
  // 先压缩到软键盘上方的高度，再旋转。保留正在编辑的输入和最后一个候选项。
  for(const [width,height] of [[320,202],[480,250],[320,480],[320,460]]) {
    // Leave the focused field just behind the sticky toolbar, still within
    // the document's viewport, before the last simulated keyboard resize.
    if(height===460) await field.evaluate(el=>window.scrollBy({
      top:el.getBoundingClientRect().top-12,behavior:'instant'
    }))
    await page.setViewportSize({width,height})
    await page.waitForFunction(id=>{
      const input=document.querySelector('#C15 form input')
      const option=document.getElementById(id)
      if(!option || document.activeElement!==input || input.getAttribute('aria-activedescendant')!==id)return false
      return [input,option].every(el=>{
        const r=el.getBoundingClientRect()
        return r.top>=0 && r.bottom<=innerHeight && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })
    },last)
  }
  await field.press('Enter')
  assert.equal(await field.inputValue(),'测试计划')
}

export async function check(page) {
  const card = page.locator('#C15')
  const stage = card.locator('.lab-stage')
  const field = card.locator('form input')
  const trigger = card.locator('button[aria-controls=vq-searchbar]')
  const list = card.locator('[role=listbox]')
  const active = () => field.evaluate(el=>el===document.activeElement)
  const mode = key => card.locator('[data-search-variant='+key+']')
  await resize(stage,320)
  await mode('panel').focus()
  // macOS WebKit uses Option+Tab to include native buttons in the tab order.
  const webkit = page.context().browser().browserType().name() === 'webkit'
  await page.keyboard.press(webkit && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab')
  assert(await active())
  await field.fill('组件')
  await field.dispatchEvent('compositionstart')
  await field.press('Escape')
  assert(await active())
  assert.equal(await field.inputValue(),'组件')
  await field.dispatchEvent('compositionend')
  await list.waitFor()
  await field.press('ArrowDown')
  assert.equal(await field.getAttribute('aria-activedescendant'),await list.locator('li').first().getAttribute('id'))
  await field.press('Enter')
  assert.equal(await field.inputValue(),'组件接口')
  assert.match(await card.locator('output').textContent(),/已选择/)
  await field.evaluate(el=>el.setSelectionRange(1,3))
  for(const width of [160,500,128,320]) {
    await resize(stage,width)
    const info = await field.evaluate(el=>{
      const box=el.getBoundingClientRect()
      return {floating:el.form.hasAttribute('data-search-panel'),width:box.width,
        projected:!!(el.form.querySelector('[data-pane-glass]') || el.form.style.getPropertyValue('--vq-environment')),
        range:[el.selectionStart,el.selectionEnd],value:el.value}
    })
    assert.equal(info.floating,width<240)
    if (!info.floating) assert.equal(info.projected,false,'an inline search must release its panel projection')
    assert(info.width>95,JSON.stringify({container:width,...info}))
    assert.equal(info.value,'组件接口')
    assert.deepEqual(info.range,[1,3])
    assert(await active())
  }
  await field.press('Escape')
  assert(await trigger.evaluate(el=>el===document.activeElement))
  // Reproduce a fractional focus correction even on engines that expose
  // only integral scroll offsets. Keep the real pointer and click events.
  await page.evaluate(()=>window.addEventListener('pointerdown',()=>{
    const original=Object.getOwnPropertyDescriptor(window,'scrollY')
    Object.defineProperty(window,'scrollY',{configurable:true,value:scrollY+.25})
    try { document.dispatchEvent(new Event('scroll')) }
    finally {
      if(original) Object.defineProperty(window,'scrollY',original)
      else delete window.scrollY
    }
  },{once:true}))
  await trigger.click()
  assert(await active())
  assert.equal(await field.inputValue(),'组件接口')
  await card.locator('button[data-clear]').click()
  await list.locator('li').last().click()
  assert.equal(await field.inputValue(),'测试计划')
  assert(await card.locator('button[data-clear]').isVisible())
  await field.press('Escape')
  for(const name of ['field','bar','icon','panel','auto']) {
    await mode(name).click()
    if(name==='field') await field.click()
    else await trigger.click()
    await field.fill('材质')
    await list.waitFor()
    await field.press('Enter')
    assert.equal(await field.inputValue(),'材质研究')
    const cancel = card.locator('[data-cancel]')
    // A final scroll notification from the outgoing list must not suppress
    // a real click on the stationary button, including in popover mode.
    await cancel.evaluate(el=>el.addEventListener('mousedown',()=>{
      el.closest('.vq-nav-search').querySelector('[role=listbox]').dispatchEvent(new Event('scroll'))
    },{once:true}))
    await cancel.click()
    assert.equal(await field.isVisible(),name==='field','field visibility after cancel in '+name+' mode')
    assert.equal(await trigger.getAttribute('aria-expanded'),'false','cancel in '+name+' mode')
  }
  await resize(stage,160)
  await trigger.click()
  await field.fill('无匹配项')
  await card.locator('[data-find-status]').waitFor()
  await field.fill('原型')
  await list.waitFor()
  await resize(stage,320)
  await resize(stage,160)
  await list.waitFor()
  const bounds = await list.boundingBox()
  assert(bounds && bounds.x>=0 && bounds.x+bounds.width<=page.viewportSize().width)
  assert(bounds.y>=0 && bounds.y+bounds.height<=page.viewportSize().height)
  await page.mouse.click(1,1)
  await field.waitFor({state:'hidden'})
  await list.waitFor({state:'hidden'})
  assert.equal(await card.locator(':popover-open').count(),0)
  await trigger.click()
  await card.locator('.lab-reset').evaluate(el=>el.click())
  assert.equal(await card.locator(':popover-open').count(),0)
  assert.equal(await field.inputValue(),'')
  await shortViewport(page,stage,field,trigger,list)
}
