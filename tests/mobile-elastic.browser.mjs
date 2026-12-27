import assert from 'node:assert/strict'

export async function measureTouch(page) {
  const epoch=Date.now()
  await page.clock.install({time:new Date(epoch)})
  await page.clock.pauseAt(new Date(epoch+3300))
  const url=new URL(page.url())
  url.searchParams.set('glass','1')
  await page.goto(url.href,{timeout:58000})
  await page.clock.runFor(1200)
  const driver=await page.context().newCDPSession(page)
  const send=(type,x,y)=>driver.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{x,y,id:1}]})
  const tick=dt=>page.clock.runFor(dt)
  const list=[]
  const center=async el=>{
    const {x,y,width,height}=await el.boundingBox()
    return [x+width/2,y+height/2]
  }
  const stage=async (kind,selector,face=false)=>{
    const node=page.locator(selector).first()
    await node.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await tick(810)
    const snapshots=[]
    list.push({kind,snapshots})
    async function sample(ms){
      if(ms)await tick(ms)
      snapshots.push(await node.evaluate((n,face)=>{
        const s=getComputedStyle(n,face?'::before':null)
        const m=new DOMMatrixReadOnly(s.transform==='none'?undefined:s.transform)
        const r=n.getBoundingClientRect()
        return {x:r.x+r.width/2+(face?m.e:0),width:face?r.width*m.a:r.width,
          height:face?r.height*m.d:r.height,ray:parseFloat(s.getPropertyValue('--vq-lens-ray')),
          tier:document.documentElement.dataset.tier,time:performance.now()}
      },face))
    }
    return {node,sample}
  }
  try{
    for (const id of ['C08','C04','C05']){
      const {node,sample}=await stage(id,'#'+id+' .vq-adjust-thumb')
      const [x,y]=await center(node)
      const stop=id==='C05'?3:387
      await send('touchStart',x,y)
      await tick(164)
      for(const t of [.2,.48,.73,.95,1]){
        await send('touchMove',x+(stop-x)*t,y)
        await tick(21)
      }
      await sample(110)
      await send('touchEnd')
      await sample(0)
      await sample(32)
      const [p,q]=await center(node)
      await send('touchStart',p,q)
      await sample(0)
      for(let i=0;i<7;i++)await sample(16)
      await send('touchMove',p+(id==='C05'?29:-29),q)
      await sample(32)
      await send('touchEnd')
      await sample(760)
    }
    const {node,sample}=await stage('C01','#C01 .vq-nav-icon',true)
    const [x,y]=await center(node)
    await send('touchStart',x,y)
    await tick(160)
    await send('touchMove',x-82,y)
    await sample(128)
    await send('touchEnd')
    await sample(38)
    await send('touchStart',...await center(page.locator('#C01 .vq-primary').first()))
    await sample(0)
    for(let i=0;i<6;i++)await sample(16)
    await send('touchEnd')
    await sample(730)
  }finally{await driver.detach()}
  return list
}

export async function check(page) {
  if(page.context().browser()?.browserType().name()!=='chromium')return
  const phone=await page.context().browser().newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  try{
    await phone.goto(page.url())
    const series=await measureTouch(phone)
    for(const {kind,snapshots:s} of series){
      assert(s.every(q=>q.tier==='L2'&&Number.isFinite(q.x)&&q.width>1),kind)
      if(kind==='C01')assert(Math.abs(s[2].x-s[1].x)<.5,'Previous button snapped to rest')
      else for(const snap of s.slice(3,11))assert(Math.abs(snap.x-s[2].x)<.75,kind+' slipped under a new contact')
    }
  }finally{await phone.close()}
}
