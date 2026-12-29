import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

async function stage(page,id){
  const root=page.locator('#C'+id+' .lab-stage')
  await root.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await selectTier(page,'L1','C'+id+' interruption')
  return root
}

// Scrub the live timelines in a single task. A click can resize the panel
// during expansion or dismissal, before the glass has reached either end.
async function panel(page,id,early){
  const root=await stage(page,id)
  const gaps=await root.evaluate(async(el,{id,early})=>{
    const button=el.querySelector('[data-open]'),dialog=el.querySelector('dialog')
    const origin=id===59?el.querySelector('.vq-sf-postcard'):button
    const image=dialog.querySelector('[data-viewport] img')
    const box=node=>node.getBoundingClientRect()
    const gap=(a,b)=>Math.max(...['x','y','width','height'].map(k=>Math.abs(a[k]-b[k])))
    const animations=()=>dialog.getAnimations({subtree:true}).filter(a=>!a.transitionProperty)
    function seek(t){
      for(const a of animations()){a.pause();a.currentTime=a.effect.getTiming().duration*t}
    }
    button.click()
    if(early)seek(.28)
    else{
      const opening=animations()
      for(const a of opening)a.finish()
      await Promise.allSettled(opening.map(a=>a.finished))
    }
    const start=box(dialog)
    if(id===50)dialog.querySelector('[data-expand]').click()
    if(id===52){
      const input=dialog.querySelector('input')
      input.value='无匹配';input.dispatchEvent(new Event('input'))
    }
    if(id===59)for(let i=0;i<2;i++)dialog.querySelector('[data-in]').click()
    const resize=gap(start,box(dialog))
    seek(.36)
    const before=box(dialog),photo=image&&box(image)
    if(early)dialog.dispatchEvent(new Event('cancel',{cancelable:true}))
    else dialog.querySelector('[data-close]').click()
    const reverse=gap(before,box(dialog)),zoom=image?gap(photo,box(image)):0
    seek(.99999)
    const source=box(origin),end=gap(box(dialog),source)
    const crop=image?Math.min(Math.abs(box(image).width-source.width),Math.abs(box(image).height-source.height)):0
    for(const a of animations())a.finish()
    return {resize,reverse,zoom,end,crop}
  },{id,early})
  assert(Object.values(gaps).every(g=>g<1.5),'C'+id+' early='+early+' '+JSON.stringify(gaps))
  await root.locator('dialog').waitFor({state:'hidden'})
  await root.locator('[data-open][aria-expanded=false]:focus').waitFor()
}

// A returning row never paints over a neighbour while the list grows.
// The same result must retain both its position and its partially open mask.
async function filter(page,id){
  const root=await stage(page,id)
  const gaps=await root.evaluate(async(el,id)=>{
    const q=s=>el.querySelector(s)
    if(id===52){
      q('[data-open]').click()
      const entry=q('dialog').getAnimations({subtree:true})
      for(const a of entry)a.finish()
      await Promise.allSettled(entry.map(a=>a.finished))
    }
    const input=q('input[type=search]'),list=q('.vq-sf-results,.vc-directory')
    const row=id===52?q('[data-value=reset]'):q('details:last-child button:last-child')
    const title=id===52?row:q('details:last-child summary')
    const hit=v=>{input.value=v;input.dispatchEvent(new Event('input'))}
    const rect=n=>n.getBoundingClientRect()
    const read=n=>[rect(n).top,Number(getComputedStyle(n).opacity)*100]
    function seek(t){
      for(const a of list.getAnimations({subtree:true}))if(!a.transitionProperty){
        a.pause();a.currentTime=t*a.effect.getTiming().duration
      }
    }
    const y=rect(title).y
    hit(id===52?'重置':'发布')
    const jump=Math.abs(y-rect(title).y)
    seek(.27)
    const mid=read(row)
    hit(id===52?'':'开发')
    const join=read(row).map((n,i)=>Math.abs(n-mid[i]))
    let overlap=0
    for(const t of [.04,.15,.3,.5,.8,.98]){
      seek(t)
      const rows=list.querySelectorAll('summary,button:not([hidden])')
      let edge=-Infinity
      for(const node of rows){
        if(node.closest('details:not([open]),[hidden]'))continue
        const r=rect(node)
        overlap=Math.max(overlap,edge-r.top)
        edge=r.top+r.height*Number(getComputedStyle(node).opacity)
      }
    }
    for(const a of list.getAnimations({subtree:true}))a.finish()
    input.focus({preventScroll:true})
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}))
    const focused=list.contains(document.activeElement)
    if(id===52)q('[data-close]').click()
    return {jump,overlap,join,focused}
  },id)
  assert(gaps.jump<1&&gaps.overlap<1&&gaps.join.every(v=>v<1)&&gaps.focused,'C'+id+' '+JSON.stringify(gaps))
  await root.locator('dialog').waitFor({state:'hidden'})
}

async function transfers(page,id){
  const root=await stage(page,id)
  const report=await root.evaluate((el,id)=>{
    const q=s=>el.querySelector(s),click=s=>q(s).click()
    const pose=sel=>{
      const node=q(sel),r=node.getBoundingClientRect()
      let alpha=1
      for(let n=node;n&&n!==el;n=n.parentElement)alpha*=Number(getComputedStyle(n).opacity)
      return [r.x,r.y,r.width,r.height,alpha*100]
    }
    function seek(t){
      for(const a of el.getAnimations({subtree:true}))if(!a.transitionProperty){
        a.pause();a.currentTime=t*a.effect.getTiming().duration
      }
    }
    const gaps=[]
    function reverse(before,perform,after=before){
      const prior=pose(before)
      perform()
      pose(after).forEach((v,i)=>gaps.push(Math.abs(prior[i]-v)))
    }
    if(id===55){
      click('[data-choice]:last-child')
      seek(.67)
      reverse('.vq-sf-selection',()=>click('[data-next]'))
      seek(.24)
      reverse('.vq-sf-selection',()=>click('[data-prev]'))
    }
    if(id===63){
      click('[data-cmd=read]')
      seek(.42)
      reverse('.vc-transfer-count',()=>click('[data-cmd=add]'),'output')
    }
    if(id===66){
      function send(text){
        const input=q('input')
        input.value=text;input.dispatchEvent(new Event('input'));click('[data-cmd=send]')
      }
      send('第一条')
      seek(.37)
      const mask=()=>getComputedStyle(q('[role=log] p:nth-child(2)')).clipPath
      const before=mask()
      reverse('.vc-transfer-message',()=>reverse('.vc-compose',()=>send('新的长消息'.repeat(12))))
      if(before!=='none'&&mask()==='none')throw Error('Lost partial bubble mask')
    }
    if(id===72){
      click('[data-cmd=advance]')
      seek(.43)
      reverse('.vc-guide-panel',()=>click('[data-cmd=end]'))
      seek(.37)
      reverse('.vc-guide-panel',()=>click('[data-cmd=advance]'))
    }
    for(const a of el.getAnimations({subtree:true}))if(!a.transitionProperty)a.finish()
    return {max:Math.max(...gaps)}
  },id)
  assert(report.max<1,'C'+id+' gap '+JSON.stringify(report))
}

// A registered outer panel alone does not prove the expanding row or
// the travelling selection still paints its own independent face.
async function inlineGlass(page) {
  // Only visible choices travel. Bring the wizard into view before sampling its moving face.
  await stage(page,55)
  const result=await page.evaluate(()=>{
    const lit=node=>{
      const face=getComputedStyle(node,'::before')
      return face.content!=='none'&&Number(face.opacity)>0&&face.boxShadow!=='none'
    }
    const rows=[54,60,65].map(id=>{
      const [first,second]=document.querySelectorAll('#C'+id+' .lab-stage details')
      first.open=true
      first.getAnimations({subtree:true}).forEach(a=>a.finish())
      // The outer shell retains its refracting rim. No second moving
      // highlight may cross the newly revealed label.
      return lit(first)&&!lit(second)&&getComputedStyle(first,'::before').backgroundImage==='none'&&
        getComputedStyle(first,'::after').display==='none'
    })
    const wizard=document.querySelector('#C55 section:not([hidden])')
    const seated=wizard.querySelector('[aria-pressed=true] i')
    const tint=getComputedStyle(seated).backgroundColor
    const selected=lit(seated)
    wizard.querySelector('[aria-pressed=false]').click()
    const moving=document.querySelector('#C55 .vq-sf-selection')
    const carried=lit(moving)&&getComputedStyle(moving).backgroundColor===tint&&!seated.offsetWidth
    return {rows,selected,carried}
  })
  assert.deepEqual(result,{rows:[true,true,true],selected:true,carried:true})
  await page.locator('#C55 .vq-sf-selection').waitFor({state:'detached'})
  await page.locator('#C55 .lab-reset').evaluate(el=>el.click())
}

export async function check(page){
  await inlineGlass(page)
  for(const id of [50,52,59])for(const early of [false,true])await panel(page,id,early)
  for(const id of [52,65])await filter(page,id)
  for(const id of [55,63,66,72])await transfers(page,id)
  await page.locator('[data-grade=L0]').evaluate(el=>el.click())
  const live=await page.evaluate(()=>{
    document.querySelector('#C72 [data-cmd=end]').click()
    document.querySelector('#C65 input').dispatchEvent(new Event('input'))
    return document.querySelectorAll('.vc-transfer,.vq-sf-selection,.vc-guide-panel:not([hidden])').length
  })
  assert.equal(live,0)
  assert.equal(await page.locator('#C54 details[open]').evaluate(el=>getComputedStyle(el,'::before').content),'none')
}
