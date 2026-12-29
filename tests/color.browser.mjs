import assert from 'node:assert/strict'

async function edit(page,trigger,picker,field) {
  await trigger.press('Enter')
  const hex = picker.getByRole('textbox',{name:'十六进制色值'})
  await hex.fill('#D3F')
  await hex.press('Enter')
  assert.equal(await hex.getAttribute('aria-invalid'),'true')
  assert.equal(await field.inputValue(),'#1685ff')
  assert.equal(await trigger.getAttribute('aria-expanded'),'true')
  await hex.fill('ff0000')
  assert.equal(await field.inputValue(),'#ff0000')
  const hue = picker.getByRole('spinbutton',{name:'色相'})
  const saturation = picker.getByRole('spinbutton',{name:'饱和度'})
  const brightness = picker.getByRole('spinbutton',{name:'亮度'})
  await saturation.press('Home')
  await hue.fill('240')
  assert.equal(await field.inputValue(),'#ffffff')
  await saturation.press('End')
  assert.equal(await field.inputValue(),'#0000ff')
  await brightness.press('Home')
  await hue.press('PageUp')
  assert.equal(await field.inputValue(),'#000000')
  await brightness.press('End')
  assert.equal(await hue.inputValue(),'250')
  await hue.press('ArrowDown')
  assert.equal(await hue.inputValue(),'249')
  const committed = await field.inputValue()
  await brightness.fill('105')
  await picker.locator('[data-accept]').click()
  assert(await brightness.evaluate(el=>el === document.activeElement))
  assert.equal(await field.inputValue(),committed)
  await picker.locator('[data-original]').click()
  assert.equal(await field.inputValue(),'#1685ff')
  await picker.locator('[role=radio][aria-label="#FF912E"]').click()
  assert.equal(await field.inputValue(),'#ff912e')
  await page.keyboard.press('Escape')
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  assert(await trigger.evaluate(el=>el === document.activeElement))
}

async function drag(page,trigger,picker,field) {
  await trigger.click()
  assert(await trigger.evaluate(el=>el === document.activeElement))
  const plane = picker.locator('.vq-color-plane')
  await plane.click({trial:true})
  const box = await plane.boundingBox()
  const before = await field.inputValue()
  await field.evaluate(el=>{
    el.dataset.events = ''
    for (const event of ['input','change']) el.addEventListener(event,()=>{ el.dataset.events += event })
  })
  await page.mouse.move(box.x+box.width/2,box.y+10)
  await page.mouse.down()
  await page.mouse.move(box.x+box.width-5,box.y+box.height-5,{steps:6})
  assert.equal(await field.inputValue(),before)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  assert(await plane.isHidden())
  assert.equal(await field.inputValue(),before)
  assert.equal(await field.getAttribute('data-events'),'')
  await trigger.click()
  await plane.click({trial:true})
  const again = await plane.boundingBox()
  await page.mouse.move(again.x+again.width/2,again.y+10)
  await page.mouse.down()
  await page.mouse.move(again.x-5,again.y-5)
  await page.mouse.up()
  assert.equal(await field.inputValue(),'#ffffff')
  assert.equal(await field.getAttribute('data-events'),'inputchange')
  await picker.locator('.vq-color-hue').click()
  await picker.locator('[data-channel=s]').press('End')
  assert(Math.abs(Number(await picker.locator('[data-channel=h]').inputValue())-180)<=1)
  await picker.locator('[data-accept]').click()
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
}

async function compact(page,trigger,picker) {
  await page.setViewportSize({width:320,height:640})
  await page.emulateMedia({reducedMotion:'reduce'})
  for (const size of ['100%','200%']) {
    await page.evaluate(value=>{ document.documentElement.style.fontSize = value },size)
    await trigger.click()
    const layout = await picker.evaluate(panel=>{
      const box=panel.getBoundingClientRect()
      const controls=[...panel.querySelectorAll('input:not([hidden]),button,.vq-color-plane,.vq-color-hue')]
      return controls.filter(item=>{
        const rect=item.getBoundingClientRect()
        return !rect.width || !rect.height || rect.left < box.left || rect.right > box.right ||
          item.matches("input, button") && item.scrollWidth > item.clientWidth + 1
      }).map(item=>item.getAttribute('aria-label') || item.className)
    })
    assert.deepEqual(layout,[])
    await picker.locator('[data-channel=b]').press('PageDown')
    await page.keyboard.press('Escape')
    assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  }
}

async function composition(picker) {
  const result=await picker.evaluate(root=>{
    const field=root.querySelector('[data-vf-value]')
    const hex=root.querySelector('[data-hex-editor]')
    const events=[]
    for(const type of ['input','change']) {
      root.addEventListener(type,e=>events.push(type+' '+e.target.type))
    }
    hex.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
    hex.value='#234567'
    hex.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}))
    const pending=field.value
    hex.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
    hex.dispatchEvent(new InputEvent('input',{bubbles:true}))
    const committed=field.value
    const form=document.createElement('form')
    root.before(form)
    form.append(root)
    field.name='ink'
    const payload=[...new FormData(form)]
    const controls=[...form.elements].filter(el=>el instanceof HTMLInputElement).map(el=>el.name)
    form.replaceWith(root)
    return {pending,committed,events,payload,controls}
  })
  assert.deepEqual(result,{pending:'#1685ff',committed:'#234567',events:['input hidden','change hidden'],
    payload:[['ink','#234567']],controls:['ink']})
}

async function typeValue(input,text) {
  await input.selectText()
  await input.pressSequentially(text)
}

async function drafts(trigger,picker,field) {
  const initial=await field.inputValue()
  const hex=picker.locator('[data-hex-editor]')
  const sat=picker.locator('[data-channel=s]')
  const done=picker.locator('[data-accept]')
  const restore=picker.locator('[data-original]')
  await field.evaluate(el=>{
    el.dataset.changes=''
    for(const type of ['input','change']) {
      el.addEventListener(type,()=>{el.dataset.changes+=type+el.value})
    }
  })
  const events=()=>field.getAttribute('data-changes')
  await trigger.click()
  const saturation=await sat.inputValue()
  await typeValue(sat,'105')
  await done.click()
  assert.equal(await sat.getAttribute('aria-invalid'),'true')
  assert.equal(await field.inputValue(),initial)
  await sat.press('Escape')
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  await trigger.click()
  assert.equal(await sat.inputValue(),saturation)
  await typeValue(hex,'11223344')
  await hex.press('Enter')
  assert.equal(await hex.getAttribute('aria-invalid'),'true')
  assert.equal(await field.inputValue(),initial)
  await typeValue(hex,'123456')
  assert.equal(await picker.evaluate(el=>el.style.getPropertyValue('--vq-picked')),'#123456')
  await restore.click()
  assert.equal(await hex.inputValue(),initial.toUpperCase())
  await typeValue(sat,'25')
  await sat.press('Escape')
  assert.equal(await events(),'')
  await trigger.click()
  await typeValue(hex,'123456')
  await hex.press('Tab')
  assert.equal(await events(),'input#123456change#123456')
  await typeValue(sat,'50')
  await restore.click()
  assert.equal(await events(),'input#123456change#123456input'+initial+'change'+initial)
  await typeValue(hex,'ff0000')
  await done.click()
  assert.equal(await field.inputValue(),'#ff0000')
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
  await trigger.click()
  await typeValue(sat,'50')
  await sat.press('Enter')
  assert.equal(await field.inputValue(),'#ff8080')
  assert.equal(await trigger.getAttribute('aria-expanded'),'false')
}

async function zoomColors(page) {
  const zoom = page.locator('#lab-zoom')
  const expanded = () => zoom.getAttribute('aria-expanded')
  for (const id of ['C41','C73']) {
    await page.locator('#lab-sidebar .lab-directory a[href="#'+id+'"]').evaluate(el=>el.click())
    const root = page.locator('#lab-example #'+id)
    await root.waitFor()
    await zoom.click()
    const inline = id==='C41'
    const trigger = root.locator(inline ? '.vf-mix button' : '[aria-controls=vq-ink-picker]')
    const hex = root.locator((inline ? '' : '#vq-ink-picker ')+'[data-hex-editor]')
    const original = await hex.inputValue()
    if (inline) {
      // A collapsed HEX field owns Escape only while it has a pending edit.
      await hex.fill('#1')
      await hex.press('Escape')
      assert.equal(await hex.inputValue(),original)
      assert.equal(await expanded(),'true')
      await hex.press('Escape')
      assert.equal(await expanded(),'false')
      await zoom.click()
    }
    await trigger.click()
    await hex.fill('#12')
    await hex.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
      for (const key of ['Enter','Escape']) {
        el.dispatchEvent(new KeyboardEvent('keydown',{key,isComposing:true,bubbles:true,cancelable:true}))
      }
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
    })
    assert.equal(await trigger.getAttribute('aria-expanded'),'true')
    assert.equal(await hex.inputValue(),'#12')
    await hex.press('Escape')
    assert.equal(await trigger.getAttribute('aria-expanded'),'false')
    assert.equal(await hex.inputValue(),original)
    assert(await trigger.evaluate(el=>el===document.activeElement))
    assert.equal(await expanded(),'true')
    await page.keyboard.press('Escape')
    assert.equal(await expanded(),'false')
    if (!inline) {
      // A popover may also receive Escape from its anchor via document.
      await zoom.click()
      await trigger.click()
      await trigger.press('Escape')
      assert.equal(await trigger.getAttribute('aria-expanded'),'false')
      assert.equal(await expanded(),'true')
      await page.keyboard.press('Escape')
      assert.equal(await expanded(),'false')
    }
  }
  await page.locator('#lab-path a').click()
}

export async function check(page) {
  const picker = page.locator('#C41 .vq-vf[data-vq-field=color]')
  const trigger = picker.locator('.vf-mix button')
  const field = picker.locator('[data-vf-value]')
  assert.equal(await picker.locator('input[type=color]').count(),0)
  await trigger.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await composition(picker)
  await picker.locator('[role=radio][aria-label="#1685FF"]').click()
  await edit(page,trigger,picker,field)
  await drag(page,trigger,picker,field)
  await drafts(trigger,picker,field)
  const card=page.locator('#C73')
  await drafts(card.locator('[aria-controls=vq-ink-picker]'),card.locator('#vq-ink-picker'),
    card.locator('input[type=color]').first())
  await zoomColors(page)
  await compact(page,trigger,picker)
}
