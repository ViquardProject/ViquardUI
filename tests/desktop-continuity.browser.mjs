import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// Sample in the same browser task on both sides of the interruption. The
// thresholds measure a discontinuity, independent of the refresh rate.
export function measureDesktop() {
  const results=[]
  const root=id=>{
    const stage=document.querySelector('#C'+id+' .lab-stage')
    stage.scrollIntoView({block:'center',behavior:'instant'})
    return s=>stage.querySelector(s)
  }
  function pose(el) {
    const {x,y,width,height}=el.getBoundingClientRect()
    const {opacity}=getComputedStyle(el)
    return [x,y,width,height,Number(opacity)]
  }
  function gap(label,from,to){
    const deltas=from.map((v,i)=>Math.abs(v-to[i]))
    results.push({label,px:Math.max(...deltas.slice(0,4)),opacity:deltas[4]})
  }
  function seek(el,p,match){
    const a=el.getAnimations().find(a=>!match||a.id===match)
    if(!a)throw new Error('Missing '+match+' on '+el.outerHTML.slice(0,90))
    a.pause()
    a.currentTime=a.effect.getTiming().duration*p
  }
  function finish(el){
    for(const a of el.getAnimations({subtree:true})){
      if(Number.isFinite(a.effect.getComputedTiming().endTime))a.finish()
    }
  }
  const counter=root('06'),value=counter('input')
  counter('[data-action=up]').click()
  for(const [i,p] of [.17,.38,.52,.08].entries()){
    seek(value,p,'vq-value')
    const before=pose(value)
    counter(i%2?'[data-action=up]':'[data-action=down]').click()
    seek(value,0,'vq-value')
    gap('C06 '+i,before,pose(value))
  }
  finish(value)
  const radio=root('07')
  radio('[role=radiogroup] label:last-of-type input').click()
  for(const [i,p] of [.19,.51,.28,.69].entries()){
    const dot=radio('.vq-transfer')
    seek(dot,p,'vq-value')
    const before=pose(dot)
    radio('input[type=radio]:not(:checked)').click()
    seek(radio('.vq-transfer'),0,'vq-value')
    gap('C07 '+i,before,pose(radio('.vq-transfer')))
  }
  finish(radio('[role=radiogroup]'))
  const tool=root('12')
  const row=tool('.vq-toolgroup')
  const button=tool('[role=toolbar] button')
  button.click()
  for(const [i,p] of [.18,.27,.42,.28].entries()){
    for(const a of row.getAnimations({subtree:true}))if(!('transitionProperty' in a)){
      a.pause()
      a.currentTime=a.effect.getTiming().duration*p
    }
    const before=pose(button)
    button.click()
    gap('C12 '+i,before,pose(button))
  }
  finish(row)
  const info=root('20'),trigger=info('.vq-glass-source'),panel=info('#vq-info')
  trigger.click()
  for(const [i,p] of [.246,.116,.213,.18,.43,.77,.21].entries()){
    seek(panel,p,'vq-morph')
    const before=pose(panel)
    trigger.click()
    seek(panel,0,'vq-morph')
    gap('C20 '+i,before,pose(panel))
  }
  finish(panel)
  return results
}

async function dockGrab(page) {
  const bar=page.locator('#C58 [role=toolbar]')
  await bar.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await selectTier(page,'L1','dock regrab')
  const {x,y}=await bar.evaluate(el=>{
    const last=el.querySelector('button:last-child')
    last.click()
    const lens=el.querySelector('[data-cursor]')
    const a=lens.getAnimations().find(run=>run.effect.getKeyframes().some(k=>k.transform))
    if(!a)throw new Error('Missing selection motion')
    a.pause()
    for(const t of [.206,.258,.305,.36]){
      a.currentTime=a.effect.getTiming().duration*t
      const r=lens.getBoundingClientRect()
      const x=r.x+r.width/2,y=r.y+r.height/2
      const hit=document.elementFromPoint(x,y)?.closest('button')
      if(hit&&hit!==last)return {x,y}
    }
    throw new Error('No intermediate button under the moving dock')
  })
  const cursor=bar.locator('[data-cursor]')
  const position=()=>cursor.evaluate(el=>{const r=el.getBoundingClientRect();return r.x+r.width/2})
  await page.mouse.move(x,y)
  await page.mouse.down()
  assert(Math.abs(await position()-x)<1,'Dock jumped on contact')
  await page.mouse.move(x-10,y)
  assert(Math.abs(await position()-x+10)<1.1,'Dock lost the contact offset')
  await page.mouse.up()
  assert.equal(await bar.locator('[data-cursor]').count(),1)
  assert.equal(await bar.locator('[aria-pressed=true]').count(),1)
}

export async function check(page) {
  await page.setViewportSize({width:1360,height:880})
  await selectTier(page,'L1','desktop continuity')
  const joins=await page.evaluate(measureDesktop)
  assert.equal(joins.length,19)
  for(const sample of joins){
    assert(sample.px<.5&&sample.opacity<.01,JSON.stringify(sample))
  }
  await page.waitForFunction(()=>!document.querySelector('#C07 .vq-transfer') && document.querySelector('#vq-info').hidden)
  assert.equal(await page.locator('#C07 input[type=radio]:checked').count(),1)
  const residual=await page.locator('#vq-info').evaluate(el=>el.getAnimations({subtree:true}).filter(a=>a.id.startsWith('vq-morph')).length)
  assert.equal(residual,0)
  await dockGrab(page)
}
