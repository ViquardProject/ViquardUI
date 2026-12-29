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

// Read the backing at the raised knob, before the shader adds the rail,
// fill and highlights. WebGL uploads the first scanline at texture y=0.
function backing(thumb) {
  const gl=thumb.querySelector('canvas').getContext('webgl2')
  const program=gl.getParameter(gl.CURRENT_PROGRAM)
  const uniform=name=>gl.getUniform(program,gl.getUniformLocation(program,name))
  const [u,v,du,dv]=uniform('paperRegion')
  if(!(du>0 && dv>0))throw Error('Missing slider backing')
  const box=thumb.getBoundingClientRect()
  const axis=thumb.closest('.vq-adjust-axis').getBoundingClientRect()
  const x=Math.floor((u+(box.left+box.width/2-axis.left)*du)*320)
  const y=Math.floor(v*160)
  const unit=gl.getParameter(gl.ACTIVE_TEXTURE)
  const previous=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
  const frame=gl.createFramebuffer()
  try {
    gl.activeTexture(gl.TEXTURE0+uniform('paperImage'))
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,frame)
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,gl.getParameter(gl.TEXTURE_BINDING_2D),0)
    // Two real photos can share a colour directly under the knob. Keep
    // that exact pixel and also compare the row crossing the whole rail.
    const row=new Uint8Array(320*4)
    gl.readPixels(0,y,320,1,gl.RGBA,gl.UNSIGNED_BYTE,row)
    function rgb(col) {
      if(row[4*col+3]!==255)throw Error('Expected an opaque registered plane')
      return Array.from(row.subarray(4*col,4*col+3))
    }
    const rail=Array.from({length:17},(_,i)=>Math.floor((u+axis.width*du*i/16)*320))
    return {center:rgb(x),strip:rail.flatMap(rgb)}
  } finally {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,previous)
    gl.deleteFramebuffer(frame)
    gl.activeTexture(unit)
  }
}

const distance=(a,b)=>Math.max(...a.map((c,i)=>Math.abs(c-b[i])))

async function previewSlider(page,id) {
  await page.locator('#lab-sidebar .lab-directory a[href="#'+id+'"]').evaluate(el=>el.click())
  const stage=page.locator('#lab-example #'+id+' .lab-stage')
  const thumb=stage.locator('.vq-adjust-thumb').first()
  const value=stage.locator('input[type=range]').first()
  const initial=await value.inputValue()
  const paper=name=>page.locator('#lab-backgrounds [data-paper='+name+']').evaluate(el=>el.click())
  const sample=async()=>{
    await page.clock.runFor(64)
    return thumb.evaluate(backing)
  }
  await paper('soft')
  await page.clock.runFor(160)
  const [x,y]=await center(thumb)
  await page.mouse.move(x,y)
  await page.mouse.down()
  try {
    await page.clock.runFor(240)
    await page.mouse.move(x+(id==='C04'?-48:48),y)
    const {center:clear,strip:softStrip}=await sample()
    assert.notEqual(await value.inputValue(),initial)
    const background=await stage.evaluate(el=>({
      overlay:getComputedStyle(el,'::before').content,
      color:getComputedStyle(el).backgroundColor,
      ink:el.closest('.lab-viewport').dataset.ink
    }))
    assert.equal(background.overlay,'none')
    assert.equal(background.color,'rgba(0, 0, 0, 0)')
    assert.equal(background.ink,'black','Light gradient needs dark labels')
    // The default optical path sees the unfiltered image. A custom
    // component background must still composite over the sampled pixels.
    await stage.evaluate(el=>{ el.style.backgroundColor='rgb(37 52 73 / 50%)' })
    const {center:normal}=await sample()
    const expected=clear.map((c,i)=>(c+[37,52,73][i])/2)
    assert(distance(normal,expected)<18,id+' panel '+normal+', expected '+expected+' over '+clear)
    await stage.evaluate(el=>el.style.removeProperty('background-color'))
    await paper('plain')
    const {center:plain,strip:plainStrip}=await sample()
    assert.equal(await stage.evaluate(el=>el.closest('.lab-viewport').hasAttribute('data-ink')),false)
    // The matching gallery print can be almost as light as the plain
    // surface. Check against the actual solid colour and a distinct photo.
    const plainRGB=await stage.evaluate(el=>{
      const css=getComputedStyle(el.closest('.lab-viewport'))
      return css.backgroundColor.match(/\d+/g).slice(0,3).map(Number)
    })
    assert(distance(plain,plainRGB)<3,id+' held slider must match the plain backing')
    await paper('coast')
    await page.locator('#lab-example .lab-viewport[data-ink]').waitFor()
    const {center:coast,strip:coastStrip}=await sample()
    assert(distance(coast,plain)>20 && distance(coastStrip,softStrip)>20 &&
      distance(coastStrip,plainStrip)>20,id+' held slider must follow the new background')
    await paper('soft')
    assert(distance((await sample()).strip,softStrip)<3,id+' held slider must restore its original crop')
    await paper('coast')
    assert(distance((await sample()).strip,coastStrip)<3,id+' held slider must restore the same photograph')
    await stage.evaluate(el=>{ el.style.backgroundColor='#253449' })
    assert(distance((await sample()).center,[37,52,73])<5,id+' opaque panel must block the wallpaper')
  } finally {
    await page.mouse.up()
    await stage.evaluate(el=>el.style.removeProperty('background-color'))
  }
  await page.clock.runFor(1050)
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
  await card.locator('dialog').evaluate(el=>el.getAnimations().forEach(a=>a.finish()))
  await page.clock.runFor(300)
  await card.locator('dialog').waitFor({state:'hidden'})
  for(const id of ['C04','C05'])await previewSlider(page,id)
}
