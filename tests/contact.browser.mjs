import assert from 'node:assert/strict'

const paint = page => page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
async function grab(page, target, dx=66) {
  const b = await target.boundingBox()
  assert(b,'Missing grab bounds')
  const x=b.x+b.width/2, y=b.y+b.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+dx,y+7)
  await paint(page)
  return {x,y}
}

async function contact(page, selector, pseudo = false) {
  const item = page.locator(selector).first()
  await item.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await paint(page)
  const {x,y} = await grab(page,item)
  const state = await item.evaluate((node,pseudo)=>{
    const glass=node.closest('[data-vq-flex]') ?? node
    const s=getComputedStyle(glass,pseudo?'::before':null)
    const m=new DOMMatrixReadOnly(s.transform==='none'?undefined:s.transform)
    const box = node.getBoundingClientRect()
    return {tier:document.documentElement.dataset.tier,focus:document.activeElement?.tagName,
      hit:document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)?.outerHTML.slice(0,95),
      kind:glass.getAttribute('data-vq-flex'),dx:m.e,local:glass.hasAttribute('data-vq-local'),
      transition:s.transitionProperty,duration:s.transitionDuration}
  },pseudo)
  const reason = selector+' '+JSON.stringify(state)
  assert.equal(state.kind,pseudo?'':'group',reason)
  assert(state.dx > 4 && state.dx < 33,reason)
  assert(state.duration==='0s' || state.transition==='none',reason)
  assert(state.local,reason)
  await page.mouse.move(x,y)
  await page.mouse.up()
}

async function popup(page,selector) {
  const trigger=page.locator(selector).first()
  await trigger.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await trigger.click()
  const id=await trigger.getAttribute('aria-controls')
  const surface=page.locator('#'+id)
  await surface.waitFor({state:'visible'})
  await surface.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))))
  const row=surface.locator('[role=menuitemradio],[role=option],strong').first()
  await row.waitFor()
  const {x,y}=await grab(page,row)
  assert(await surface.evaluate(el=>parseFloat(el.style.translate)>5),id)
  await page.mouse.move(x,y)
  await page.mouse.up()
  await paint(page)
  assert(await surface.isVisible(),id)
  await page.keyboard.press('Escape')
  await surface.waitFor({state:'hidden'})
  assert.equal(await surface.evaluate(el=>el.style.translate),'')
}

export async function check(page) {
  // A pull that ends on the original hit target must never fire its command.
  for (const selector of [
    '#C07 [data-all]','#C11 [data-level]','#C13 [data-dock] button','#C14 summary',
    '#C14 button[aria-pressed=false]','#C16 [data-play]','#C17 nav a',
    '#C24 [aria-label="显示密码"]','#C25 .vq-choice-host button','#C26 [data-calendar]',
    '#C28 .vq-primary','#C29 .vq-btn','#C30 .vq-btn','#C31 li:nth-child(2) input',
    '#C32 thead button','#C34 [data-share="30"]','#C35 [data-down]',
  ]) await contact(page,selector)
  await contact(page,'#C19 .vq-menu-source',true)
  assert.equal(await page.locator('#C07 [data-all]').evaluate(n=>n.indeterminate),true)
  assert.equal(await page.locator('#C14 details').first().getAttribute('open'),'')
  assert.equal(await page.locator('#C14 .vq-nav-list button').first().getAttribute('aria-pressed'),'true')
  assert.equal(await page.locator('#C16 audio').evaluate(a=>a.paused),true)
  assert.equal(await page.locator('#C17 article').isVisible(),false)
  assert.equal(await page.locator('#C24 input[type=password]').count(),1)
  assert.equal(await page.locator('#C25 button[aria-expanded=true]').count(),0)
  assert.equal(await page.locator('#C26 dialog[open]').count(),0)
  assert.equal(await page.locator('#C28 .vq-primary').first().isEnabled(),true)
  assert(await page.locator('#C31 li:first-child input').isChecked())
  assert.equal((await page.locator('#C32 [aria-sort]').innerText()).trim(),'修改')
  assert.equal(await page.locator('#C34 [data-share="50"]').getAttribute('aria-pressed'),'true')
  assert.match(await page.locator('#C35 li').first().innerText(),/前言/)
  assert.equal(await page.locator('#vq-file').isVisible(),false)
  await popup(page,'#C20 .vq-glass-source')
  await popup(page,'#C25 .vq-choice-host button')
  await popup(page,'#C25 input[role=combobox]')
  await page.locator('[data-vq-flex],[data-vq-local]').first().waitFor({state:'detached'})
  await page.locator('#C17 nav a').first().click()
  await page.locator('#C17 article a').waitFor()
  await page.locator('#C17 article a').click({trial:true})
  await contact(page,'#C17 article a',true)
  assert.equal(await page.locator('#C17 article').isVisible(),true)
  await page.locator('#C17 article a').click()
  await page.locator('#C17 article').waitFor({state:'hidden'})
}
