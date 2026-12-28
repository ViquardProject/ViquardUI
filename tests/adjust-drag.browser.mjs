import assert from 'node:assert/strict'

// Replay sampled moves in presentation order. Check the actual gallery,
// including its colour plane, rather than a detached slider on white.
async function prepare(page,id) {
  const thumb = page.locator('#'+id+' .vq-adjust-thumb').first()
  await thumb.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(420)
  const rect = await thumb.boundingBox()
  const x = rect.x+rect.width/2, y = rect.y+rect.height/2
  await thumb.evaluate(el=>{
    el.draws=0
    el.addEventListener('vq-lens', e=>{
      el.draws++
      el.sample=e.detail
    })
  })
  async function step(point,ms=16) {
    await page.mouse.move(point,y)
    await page.clock.runFor(ms)
    return thumb.evaluate((el,point)=>{
      const {x,width,height} = el.getBoundingClientRect()
      const {draws,sample} = el
      el.draws=0
      const rail=el.closest('.vq-adjust-range')
      const fill=rail?.querySelector('.vq-adjust-fill')?.style
      const cap=fill && 18*(2*parseFloat(fill.getPropertyValue('--vq-progress'))/100-1 -
        parseFloat(fill.getPropertyValue('--vq-cap-shift')))
      return {x:x+width/2,err:x+width/2-point,width,height,draws,
        ray:parseFloat(el.style.getPropertyValue('--vq-lens-ray')),
        mismatch:sample && cap!==undefined ? cap-sample.tip-(sample.reversed?-1:1)*sample.shift : 0}
    },point)
  }
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.clock.runFor(600)
  await step(x)
  assert.equal(await thumb.locator('canvas').count(),1, id+' needs its registered optical plane')
  return {thumb, x, y, step}
}

async function release(page,thumb) {
  await page.mouse.up()
  const draws=await thumb.evaluate(el=>el.draws)
  await page.clock.runFor(760)
  assert.equal(await thumb.locator('canvas').count(),0)
  assert.equal(await thumb.evaluate(e=>e.style.getPropertyValue('--vq-lens-glow')),'0')
  return draws
}

async function segments(page){
  const {thumb,x,step} = await prepare(page,'C08')
  const group=page.locator('#C08 .vq-adjust-segments')
  const selected=group.locator('input:checked')
  const w=(await group.locator('label').first().boundingBox()).width
  const theme=()=>page.locator('#lab-theme').evaluate(el=>el.click())
  const ink=()=>group.evaluate(el=>{
    const canvas=el.querySelector('canvas.vq-adjust-glyphs')
    if(!canvas)return
    const {width,height}=canvas
    const {data}=canvas.getContext('2d').getImageData(0,0,width,height)
    for(let i=3;i<data.length;i+=4)if(data[i]>160)return data[i-3]
  })
  const before=await ink()
  await theme()
  assert(Math.abs(await ink()-before)>128,'A held lens must immediately show the new theme’s ink')
  assert.equal(await thumb.locator('canvas').count(),1)
  await thumb.evaluate(el=>{el.draws=0})
  const pixels=()=>group.evaluate(el=>{
    const canvas=el.querySelector('canvas.vq-adjust-glyphs')
    const {width,height}=canvas
    const data=canvas.getContext('2d').getImageData(Math.round(width/4),0,Math.floor(width/4),height).data
    let area=0
    for(let i=3;i<data.length;i+=4) area+=data[i]/255
    return area
  })
  const base=await pixels()
  let min=base,last=37
  for(const pos of [.16,.29,.39,.49,.60,.69,.76,.84,1,1.31,1.7,1.37,1.01,.58,.13,-.26,.1,.6,.82]){
    const sample=await step(Math.round(x+pos*w))
    assert(Math.abs(sample.err)<1.4,'Lost contact on reversal '+JSON.stringify(sample))
    assert(Math.abs(last-sample.ray)<30,'Discontinuous glint on reversal')
    last=sample.ray
    assert(sample.draws===1,'Duplicate optical pass: '+sample.draws)
    min=Math.min(min,await pixels())
  }
  assert(min/base>.67,'A label disappeared at the rim')
  assert.equal(await selected.inputValue(),'周')
  const target=group.locator('label').nth(2)
  await target.locator('input').evaluate(el=>{
    el.addEventListener('change',event=>event.stopPropagation(),{once:true})
  })
  assert.equal(await release(page,thumb),1,'Repeated lens projection at the last sampled point')
  await theme()
  assert.equal(await selected.inputValue(),'月')
  const slot=await target.boundingBox(),slide=await group.locator('.vq-adjust-slide').boundingBox()
  assert(Math.abs(slot.x-slide.x)<1 && Math.abs(slot.width-slide.width)<1,
    'Stopped change propagation must leave the glass aligned with the selected radio')
  assert.equal(await group.locator('canvas').count(),0)
  console.log('C08 lowest integrated glyph alpha',min/base)
}

async function slider(page){
  const {thumb,x,step}=await prepare(page,'C04')
  const path=await page.locator('#C04 .vq-adjust-path').boundingBox()
  const stride=Math.min(10,path.width*.03)
  const widths=[]
  let err=0
  for(const i of [...Array.from({length:14},(_,i)=>-1-i),...Array.from({length:21},(_,i)=>i-13)]){
    const sample=await step(x+stride*i)
    assert.equal(sample.draws,1)
    err=Math.max(err,Math.abs(sample.err))
    widths.push(sample.width)
  }
  assert(err<2.35,'Thumb slipped off the pointer')
  assert(Math.max(...widths)-Math.min(...widths)<5,'Direction changed the shape too much')
  const positions=[]
  for(let i=1;i<16;i++) positions.push((await step(x+stride*7+i)).x)
  assert(positions.every((v,i)=>!i || v>positions[i-1]),'Slow motion stuck on a numeric step')
  for(const ratio of [.04,0,.02,.96,1]){
    const {mismatch}=await step(path.x+path.width*ratio,100)
    assert(Math.abs(mismatch)<.04,'Double painted endpoint '+mismatch)
  }
  await release(page,thumb)
  assert.equal(await page.locator('#C04 input[type=range]').inputValue(),'100')
  console.log('C04 max centre error',err,'width',Math.min(...widths),Math.max(...widths))
}

// Follow the same change of quality as the pressure monitor. A held
// control must keep its size after the expensive sampling plane is gone.
async function fallback(page,id) {
  const {thumb,x,y} = await prepare(page,id)
  const held=await thumb.boundingBox()
  await page.locator('[data-grade=L0]').evaluate(el=>el.click())
  await page.clock.runFor(320)
  await page.waitForTimeout(210)
  assert.equal(await thumb.locator('canvas').count(),0)
  await page.mouse.move(x-27,y)
  await page.clock.runFor(80)
  const lite=await thumb.boundingBox()
  assert(Math.abs(lite.width-held.width)<1, id+' shrank mid-gesture')
  assert(Math.abs(lite.x+lite.width/2-(x-27))<1, id+' detached on fallback')
  console.log(id,'held width, L2 to L0',held.width,lite.width)
  await page.keyboard.press('Escape')
  await release(page,thumb)
  await page.locator('[data-grade=L2]').evaluate(el=>el.click())
  await page.clock.runFor(420)
}

async function regrab(page,id) {
  const root=page.locator('#'+id),thumb=root.locator('.vq-adjust-thumb').first()
  const center=async el=>{
    const {x,y,width,height}=await el.boundingBox()
    return [x+width/2,y+height/2]
  }
  await thumb.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(460)
  const destination=id==='C08'?root.locator('label').last():thumb
  await page.mouse.click(...await center(destination))
  await page.clock.runFor(81)
  const [x,y]=await center(thumb)
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.clock.runFor(105)
  const [held]=await center(thumb)
  assert(Math.abs(held-x)<1,id+' continued to move under a stationary pointer')
  await page.mouse.move(x-13,y)
  await page.clock.runFor(18)
  if(id==='C08')assert(Math.abs((await center(thumb))[0]-held+13)<1,'First reversal lost the grab offset')
  await release(page,thumb)
}

async function pressAhead(page) {
  const host=page.locator('#C08 [data-adjust=segments]')
  const labels=host.locator('label')
  await host.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await labels.nth(2).locator('input').evaluate(el=>{el.click();el.focus()})
  await page.clock.runFor(700)
  const b=await labels.nth(1).boundingBox()
  const x=b.x+b.width/2, y=b.y+b.height/2
  await page.keyboard.press('ArrowLeft')
  assert(await labels.nth(1).locator('input').isChecked())
  // Press the logical selection while its painted shell is still a slot away.
  const slide=host.locator('.vq-adjust-slide')
  assert((await slide.boundingBox()).x>x)
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.clock.runFor(550)
  assert.equal(await host.locator('.vq-adjust-glyphs').count(),1)
  const arrived=await slide.boundingBox()
  assert(Math.abs(arrived.x+arrived.width/2-x)<1)
  await page.mouse.move(x-12,y)
  await page.clock.runFor(40)
  const moved=await slide.boundingBox()
  assert(moved.x<arrived.x && moved.x>arrived.x-13)
  await page.mouse.up()
  await page.clock.runFor(900)
  assert.equal(await host.locator('.vq-adjust-glyphs').count(),0)
}

export async function check(page) {
  const epoch=Date.now()
  await page.clock.install({time:new Date(epoch)})
  await page.clock.pauseAt(new Date(epoch+1800))
  const url=new URL(page.url())
  url.searchParams.set('glass','1')
  await page.goto(url.href)
  await page.clock.runFor(680)
  await segments(page)
  await slider(page)
  await fallback(page,'C08')
  await fallback(page,'C04')
  await regrab(page,'C08')
  await regrab(page,'C03')
  await pressAhead(page)
  assert.equal(await page.locator('html').getAttribute('data-tier'),'L2')
}
