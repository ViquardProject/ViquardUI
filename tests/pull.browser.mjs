import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const waitPaint = page => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))

async function flex(page, target, skin, pseudo) {
  await selectTier(page,'L1','control pull')
  await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await waitPaint(page)
  const box = await target.boundingBox()
  const x = box.x+box.width*.41, y = box.y+box.height/2
  const read = () => skin.evaluate((el,selector)=>{
    const style = getComputedStyle(el,selector)
    const matrix = new DOMMatrixReadOnly(style.transform==='none' ? undefined : style.transform)
    return { x:matrix.e,y:matrix.f,sx:matrix.a,sy:matrix.d,
      moving:el.hasAttribute('data-vq-flex'),transition:style.transitionDuration }
  },pseudo)
  const pull = async (dx,dy) => {
    await page.mouse.move(x+dx,y+dy)
    await waitPaint(page)
    return read()
  }
  await page.mouse.move(x,y)
  await page.mouse.down()
  const near = await pull(24,0)
  const far = await pull(120,0)
  const acrossChips = await skin.evaluate(el=>el.classList.contains('vq-chip'))
  assert(near.moving && near.x > 4 && far.x > near.x &&
    (acrossChips ? far.x > box.width+.5 && far.x < 120 : far.x < 3*near.x),JSON.stringify({near,far}))
  assert(far.sx > far.sy && far.transition === '0s',JSON.stringify(far))
  if (pseudo) assert.deepEqual(await target.boundingBox(),box,'The native hit target stays put')
  else assert((await skin.boundingBox()).width > box.width,'The toolbar moves as a whole')
  const outside = await pull(0,-91)
  assert(outside.moving && outside.y < -6 && outside.y > -18 && outside.sy > outside.sx,JSON.stringify(outside))
  await page.mouse.up()
  assert((await read()).moving)
  await page.locator('[data-vq-flex]').waitFor({state:'detached'})
  assert(Math.abs((await read()).y)<.2)
  if (!pseudo) return
  // The ink returns immediately on interruption. The glass must follow
  // it on the same paint, even if a tier change interrupts the release.
  for (const released of [false,true]) {
    await selectTier(page,'L1','interrupted pull')
    await page.mouse.move(x,y)
    await page.mouse.down()
    assert((await pull(0,-91)).y < -6)
    if (released) await page.mouse.up()
    await page.evaluate(()=>document.documentElement.dataset.tier='L0')
    await waitPaint(page)
    const state = await read()
    assert(!state.moving && Math.abs(state.y)<.2,JSON.stringify({released,state}))
    if (!released) await page.mouse.up()
    await waitPaint(page)
    assert.equal(await page.locator('[data-vq-reset]').count(),0)
  }
}

async function rebound(page) {
  const epoch = new Date()
  await page.clock.install({time:epoch})
  await page.clock.pauseAt(new Date(+epoch+1500))
  await page.reload()
  const button = page.locator('#C01 [aria-pressed]')
  await button.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  const read = async ms => {
    await page.clock.runFor(ms)
    return button.evaluate(el=>{
      const value = getComputedStyle(el,'::before').transform
      const m = new DOMMatrixReadOnly(value === 'none' ? undefined : value)
      const ink = parseFloat(getComputedStyle(el.querySelector('svg')).translate) || 0
      return {x:m.e,ink,a:m.a,d:m.d}
    })
  }
  await read(64)
  const b = await button.boundingBox(), x=b.x+b.width/2, y=b.y+b.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+76,y)
  const held = await read(272)
  assert(held.x>8 && held.x<14 && held.a>1.18 && held.d<1.14,JSON.stringify(held))
  assert.deepEqual(await read(400),held,'Stationary contact holds the strain')
  await page.mouse.up()
  const returning = await read(64), crossed = await read(144)
  assert(returning.x>0 && returning.x<held.x && crossed.x < -1 && crossed.a < 1,JSON.stringify({returning,crossed}))
  for (const frame of [held,returning,crossed]) assert(Math.abs(frame.x-frame.ink)<.05,JSON.stringify(frame))
  await page.mouse.move(x,y)
  await page.mouse.down()
  assert(Math.abs((await read(80)).x-crossed.x)<.1,'A new contact must catch the returning glass')
  await page.mouse.move(x-85,y)
  assert((await read(144)).x < -8)
  await page.mouse.move(x,y)
  await page.mouse.up()
  await read(640)
  assert.equal(await button.getAttribute('aria-pressed'),'false','A pull ending inside must not click')
  assert.equal(await button.getAttribute('data-vq-flex'),null)
  // A queued hover with no pressed buttons has no drag intent. A real
  // displacement while held, even back to the start, was checked above.
  await button.evaluate(el=>window.addEventListener('pointerdown',event=>{
    el.dispatchEvent(new PointerEvent('pointermove',{pointerId:event.pointerId, pointerType:'mouse',
      clientX:event.clientX-18,clientY:event.clientY,buttons:0,bubbles:true}))
  },{once:true}))
  await page.mouse.click(x,y)
  assert.equal(await button.getAttribute('aria-pressed'),'true','A fresh tap still activates the control')
  await page.mouse.down()
  await page.mouse.move(x-55,y)
  await read(64)
  await page.keyboard.press('Escape')
  assert.equal(await button.getAttribute('data-vq-flex'),null)
  await page.mouse.up()
  assert.equal(await button.getAttribute('aria-pressed'),'true')
}

async function lens(page) {
  await page.locator('#lab-options').click()
  await page.locator('#lab-specimen').check()
  await page.waitForSelector('#lab-hero:not([hidden]) .lab-zoom[data-warp]')
  await page.locator('#lab-settings').waitFor({state:'hidden'})
  const glass = page.locator('#lab-lens')
  await glass.click({trial:true})
  const box = await glass.boundingBox()
  const x = box.x+box.width/2, y = box.y+box.height/2
  assert.equal(await page.locator('#lab-free').getAttribute('aria-pressed'),'false')
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-118,y+26,{steps:4})
  await waitPaint(page)
  const pulled = await glass.boundingBox()
  assert(pulled.x < box.x-20 && pulled.x > box.x-64,JSON.stringify({pulled,box}))
  const held = await glass.evaluate(el=>el.style.getPropertyValue('--vq-strain'))
  assert.match(held,/^matrix\(/)
  await page.waitForFunction(()=>!document.querySelector('#lab-lens').hasAttribute('data-lifting'))
  assert.equal(await glass.evaluate(el=>el.style.getPropertyValue('--vq-strain')),held)
  await page.mouse.up()
  await page.waitForFunction(()=>!document.querySelector('#lab-lens').style.getPropertyValue('--vq-strain'))
  assert(Math.abs((await glass.boundingBox()).x-box.x)<.5)
  await selectTier(page,'L1','free lens pull')
  await page.locator('#lab-free').click()
  await page.mouse.move(x,y)
  await page.mouse.down()
  // Sample the actual paints of this drag. A slow remote mouse command
  // may return after the free lens has already sprung back to rest.
  await glass.evaluate(el=>{
    const frames = []
    const skin = el.querySelector('.lab-lens-skin')
    const sample = () => requestAnimationFrame(() => {
      const { x,width } = el.getBoundingClientRect()
      frames.push({ x,width,matrix:getComputedStyle(skin).transform })
    })
    el.addEventListener('pointermove',sample)
    el.readDrag = () => {
      el.removeEventListener('pointermove',sample)
      delete el.readDrag
      return frames
    }
  })
  await page.mouse.move(x-118,y+26,{steps:4})
  await waitPaint(page)
  const frames = await glass.evaluate(el=>el.readDrag())
  const moved = frames.filter(frame=>Math.abs(frame.x-box.x)>20)
  assert(moved.length > 0, JSON.stringify(frames))
  assert.match(moved.at(-1).matrix,/^matrix\(/)
  assert(moved.every(frame=>Math.abs(frame.width-box.width)<.5))
  await page.waitForFunction(()=>!document.getElementById('lab-lens').style.getPropertyValue('--vq-strain'))
  const floating = await glass.boundingBox()
  assert(Math.abs(floating.x-box.x+118)<1.5 && Math.abs(floating.width-box.width)<1)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.waitForFunction(()=>!document.getElementById('lab-lens').style.getPropertyValue('--vq-strain'))
  const final = await glass.boundingBox()
  assert(Math.abs(final.x-box.x)<1.5 && Math.abs(final.y-box.y)<1.5)
}

export async function check(page) {
  const button = page.locator('#C01 [data-clear]')
  const status = page.locator('#C01 output')
  const before = await status.textContent()
  assert.equal(before,'待导入照片 · 0 项')
  const tool = page.locator('#C12 [data-tool=edit]')
  const step = page.locator('#C06 [data-action=up]')
  const chip = page.locator('#C02 .vq-chip').first()
  const bold = page.locator('#C36 [data-command=bold]')
  for (const [target,surface,pseudo] of [[button,button,'::before'],[chip.locator('button').first(),chip,'::before'],
    [step,page.locator('#C06 .vq-step'),'::before'],[tool,page.locator('#C12 .vq-toolgroup').first(),null],
    [bold,page.locator('#C36 .vq-format'),null]]) {
    await flex(page,target,surface,pseudo)
  }
  assert.equal(await page.locator('#C06 input').inputValue(),'3')
  assert.equal(await bold.getAttribute('aria-pressed'),'false')
  assert.equal(await status.textContent(),before,'Pulling must leave the import count unchanged')
  await lens(page)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-tier=L0]')
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  await page.mouse.move(box.x+8,box.y+16)
  await page.mouse.down()
  await page.mouse.move(box.x+23,box.y+16)
  await waitPaint(page)
  assert.equal(await page.locator('[data-vq-flex]').count(),0)
  await page.mouse.up()
  await page.emulateMedia({reducedMotion:'no-preference'})
  await rebound(page)
}
