import assert from 'node:assert/strict'

// Count different actual PNG buffers at the moving faces, not callbacks or
// writes of the same image. Use a running clock at rate zero to sample a rail
// before it can settle on slow machines.
export async function measureMaterial(page) {
  const root=page.locator('html')
  if(await root.getAttribute('data-tier')!=='L2')await page.locator('[data-grade=L2]').first().evaluate(el=>el.click())
  await page.waitForSelector('html[data-tier=L2]')
  await page.locator('#lab-scenery').evaluate(el=>{if(!el.checked)el.click()})
  const center=async selector=>{
    const node=page.locator(selector).first()
    await node.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await page.waitForFunction(s=>document.querySelector(s).style.getPropertyValue('--vq-ray-image').includes('data:image'),selector)
    return node
  }
  const button=await center('#C01 .vq-nav-icon')
  const b=await button.boundingBox(), x=b.x+b.width/2, y=b.y+b.height/2
  const tick=el=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    r(el.style.getPropertyValue('--vq-ray-image'))
  })))
  const frames=[]
  await page.mouse.move(x,y)
  await page.mouse.down()
  for(const dx of [0,4,9,17,27,41,61,52,34,12,-4,-16]){
    await page.mouse.move(x+dx,y+dx*.38)
    frames.push(await button.evaluate(tick))
  }
  await page.mouse.up()
  const rail=await center('#C13 [data-dock]')
  const stats=await rail.evaluate(async el=>{
    const trigger=el.parentElement.querySelector('[data-fold-rail]')
    const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    const sample=async values=>{
      trigger.click()
      const all=el.parentElement.getAnimations({subtree:true}).filter(a=>a.id==='vq-rail')
      // A competing CSS transition can hide the new layout so railMotion
      // sees zero displacement. In that case the clock below controls nothing.
      if(!all.some(a=>a.effect.target===el))throw new Error('The dock did not start its rail animation')
      for(const a of all)a.playbackRate=0
      const buffers=new Set(), poses=new Set()
      for (const t of values){
        for(const a of all)a.currentTime=t*a.effect.getTiming().duration
        await frame()
        const image=el.style.getPropertyValue('--vq-ray-image')
        if(image)buffers.add(image)
        poses.add(el.getBoundingClientRect().x.toFixed(1))
      }
      return {poses:poses.size,images:buffers.size}
    }
    const out=await sample([0,.04,.08,.12,.16,.2,.24,.28,.32,.36,.4,.44])
    const back=await sample([0,.06,.12,.18,.24,.3,.36,.42,.48,.54,.6,.68])
    for(const a of el.parentElement.getAnimations({subtree:true}))if(a.id==='vq-rail'){a.playbackRate=1;a.finish()}
    await frame()
    const observer=new MutationObserver(changes=>writes+=changes.length)
    let writes=0
    observer.observe(el,{attributes:true,attributeFilter:['style']})
    for(let n=0;n<5;n++)await frame()
    observer.disconnect()
    return {out,back,writes}
  })
  return {pull:new Set(frames.filter(Boolean)).size,...stats,tier:await root.getAttribute('data-tier')}
}

export async function check(page) {
  const result=await measureMaterial(page)
  const why=JSON.stringify(result)
  assert.equal(result.tier,'L2',why)
  assert(result.pull>=10,why)
  for(const cycle of [result.out,result.back])assert(cycle.poses>=10 && cycle.images>=cycle.poses-1,why)
  assert.equal(result.writes,0,why)
}
