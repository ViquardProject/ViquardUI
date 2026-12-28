import assert from 'node:assert/strict'

const center = async target=>{
  const r=await target.boundingBox()
  return [r.x+r.width/2,r.y+r.height/2]
}

async function grab(page,control,dx) {
  const thumb=control.locator('.vq-adjust-thumb')
  const [x,y]=await center(thumb)
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.clock.runFor(225)
  await page.mouse.move(x+dx,y+1)
  await page.clock.runFor(50)
  const sample=await thumb.evaluate(el=>{
    const canvas=el.querySelector('canvas')
    const gl=canvas?.getContext('webgl2')
    const stage=el.closest('[data-field]')
    const axis=el.closest('.vq-adjust-axis').getBoundingClientRect()
    const panel=el.closest('dialog')
    const program=gl?.getParameter(gl.CURRENT_PROGRAM)
    const region=program && gl.getUniform(program,gl.getUniformLocation(program,'paperRegion'))
    const box=panel.getBoundingClientRect()
    // During a scroll the registered plane is still the live canvas. Check
    // its pixels here and the hand-off to a PNG separately after release.
    const live=panel.querySelector(':scope > canvas[data-pane-glass]')
    const painted=live && live.offsetWidth && live.offsetHeight &&
      getComputedStyle(live).visibility==='visible' && Number(getComputedStyle(live).opacity)>.4 &&
      live.getContext('2d').getImageData(0,0,live.width,live.height).data.some((v,i)=>i%4===3 && v>4)
    const png=panel.style.getPropertyValue('--vq-environment').includes('data:image/png') &&
      getComputedStyle(panel).backgroundImage.includes('data:image/png')
    return {
      source:png || !!painted,
      alpha:canvas&&Number(getComputedStyle(canvas).opacity),
      geometry:region && Array.from(region),width:box.width,x:axis.left-box.left,
      value:+stage.querySelector('input[type=range]').value, entry:+stage.querySelector('input[type=number]').value,
      r:parseFloat(panel.querySelector('[data-example]').style.borderRadius),
      filter:panel.querySelector('[data-example] img').style.filter
    }
  })
  assert(sample.source && sample.alpha>.4 && sample.geometry,JSON.stringify(sample))
  assert(Math.abs(sample.geometry[2]*sample.width-1)<.002,'use the inspector plane, not the card behind it')
  assert(Math.abs(sample.geometry[0]*sample.width-sample.x)<.5)
  assert.equal(sample.value,sample.entry)
  await page.mouse.up()
  return sample
}

export async function check(page) {
  const time=Date.now()
  await page.clock.install({time:new Date(time)})
  await page.clock.pauseAt(new Date(time+2500))
  const url=new URL(page.url())
  url.searchParams.set('glass','1')
  await page.goto(url.href)
  await page.clock.runFor(950)
  const root=page.locator('html')
  if(await root.getAttribute('data-tier')!=='L2') {
    assert.match(await page.locator('#lab-state').textContent(),/不可用|辅助显示/)
    return
  }
  const card=page.locator('#C61')
  await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(350)
  const open=async()=>{
    await card.locator('[data-open]').evaluate(el=>el.click())
    await card.locator('dialog').evaluate(el=>el.getAnimations().forEach(a=>a.finish()))
    await page.clock.runFor(310)
  }
  await open()
  assert.equal(await card.locator('dialog [data-adjust=slider][data-bound=true]').count(),2)
  const radius=await grab(page,card.locator('[data-field=radius]'),70)
  assert(radius.r>18 && radius.r===radius.entry)
  const tint=await grab(page,card.locator('[data-field=saturation]'),-85)
  assert(tint.entry<100 && tint.filter==='saturate('+tint.value+'%)')
  assert.equal(await page.locator('.vq-adjust-thumb canvas').count(),1)
  await page.clock.runFor(1420)
  assert.equal(await card.locator('canvas').count(),0)
  assert.match(await card.locator('dialog').evaluate(el=>getComputedStyle(el).backgroundImage),/data:image\/png/)
  await card.locator('[data-apply]').evaluate(el=>el.click())
  await card.locator('dialog').evaluate(el=>el.getAnimations().forEach(a=>a.finish()))
  await page.clock.runFor(260)
  await open()
  assert.equal(await card.locator('input[type=range]').first().inputValue(),String(radius.entry))
  assert.equal(await root.getAttribute('data-tier'),'L2')
  await page.keyboard.press('Escape')
}
