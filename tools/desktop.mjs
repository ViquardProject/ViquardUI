import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import scenes from '../tests/fixtures/desktop.json' with { type:'json' }

// Run against the standalone entry. Route only that file, even for file
// input and copy tests. No machine file dialogs or clipboard writes.
const width=Number(process.env.DESKTOP_WIDTH||1360)
const colorScheme=process.env.DESKTOP_THEME||'dark'
const origin='http://localhost:3000/'
const png={name:'Coast.png',mimeType:'image/png',buffer:Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')}
const expected=Array.from({length:78},(_,i)=>'C'+String(i+1).padStart(2,'0'))
assert.deepEqual(scenes.map(c=>c.id),expected)
assert(['light','dark'].includes(colorScheme)&&width>=960)
const request=process.argv.slice(2)
assert(request.every(key=>expected.includes(key)),'Use component IDs such as C08 C19')
const cases=scenes.filter(({id})=>!request.length||request.includes(id))
const documentHTML=await readFile('dist/Liquid-Glass-Components.html')
const errors=[],report=[]
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-gpu-compositing']
})

function instrument() {
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text.length}}})
  window.readState=stage=>{
    const properties=['aria-pressed','aria-expanded','aria-current','aria-selected','aria-checked','aria-valuenow','aria-sort','data-active','aria-label','data-leaving','data-icon']
    return JSON.stringify([stage.innerText,...Array.from(stage.querySelectorAll('*'),node=>[
      node.hidden,node.checked,node.value,node.open,node.selectedIndex,node.scrollTop,node.scrollLeft,
      ...properties.map(key=>node.getAttribute(key))
    ])])
  }
}
async function action(page,stage,[type,selector,x,y]){
  const item=selector==='.'?stage:stage.locator(selector).first()
  if(type==='drag'){
    await item.waitFor({state:'visible'})
    const rect=await item.boundingBox()
    const a=rect.x+rect.width/2,b=rect.y+rect.height/2
    await page.mouse.move(a,b)
    await page.mouse.down()
    try{
      await page.waitForTimeout(75)
      await page.mouse.move(a+x,b+y,{steps:7})
      await page.waitForTimeout(45)
    }finally{await page.mouse.up()}
  }else if(type==='file')await item.setInputFiles(png)
  else if(type==='press')await item.press(x)
  else if(type==='fill')await item.fill(x)
  else if(type==='hover')await item.hover()
  else{assert.equal(type,'click');await item.click()}
  await page.waitForTimeout(type==='hover'?480:145)
}
async function release(page) {
  await page.mouse.move(8,8)
  for(let i=0;i<5;i++) {
    if(!await page.locator('dialog[open],:popover-open').count())break
    await page.keyboard.press('Escape')
    await page.waitForTimeout(320)
  }
  await page.evaluate(()=>document.activeElement?.blur())
  await page.locator('dialog[open],:popover-open').first().waitFor({state:'hidden'})
}
async function check(page,{id,steps}){
  const stage=page.locator('#'+id+' .lab-stage')
  await stage.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.waitForTimeout(126)
  const title=await page.locator('#title-'+id).innerText()
  const read=()=>stage.evaluate(el=>window.readState(el))
  let before=await read()
  const changed=[]
  for(const step of steps){
    await action(page,stage,step)
    // Modal close and delayed hover may commit after the first sample.
    // Continue observing this action without repeating the input.
    let now=await read()
    for(let n=0;n<10&&now===before;n++){
      await page.waitForTimeout(85)
      now=await read()
    }
    assert(now!==before,'No change after step '+(changed.length+1)+' '+step.join(' '))
    changed.push(now!==before)
    before=now
  }
  const state=await page.evaluate(()=>({
    tier:document.documentElement.dataset.tier,overflow:document.documentElement.scrollWidth-innerWidth
  }))
  assert.equal(state.tier,'L2')
  assert(state.overflow<=1,'horizontal spill '+state.overflow)
  assert(changed.length>0,'Missing steps')
  if(id==='C70')assert(await page.evaluate(()=>window.copied>0))
  return {id,title,steps,changed,...state}
}

try{
  const page=await browser.newPage({viewport:{width,height:880},colorScheme,hasTouch:false})
  page.setDefaultTimeout(9500)
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(instrument)
  await page.route('**/*',route=>route.request().url().startsWith(origin+'?')?
    route.fulfill({status:200,body:documentHTML,contentType:'text/html; charset=utf-8'}):route.abort())
  await page.goto(origin+'?theme='+colorScheme,{timeout:45000})
  await page.waitForSelector('html[data-ready=true][data-tier=L2]')
  await page.context().setOffline(true)
  for(const scene of cases){
    try {
      await release(page)
      const entry=await check(page,scene)
      report.push(entry)
      console.log('PASS',entry.id,entry.title,entry.steps.length,entry.tier)
    }catch(e){
      console.error('FAIL',scene.id,e.message.slice(0,450))
      report.push({...scene,fail:e.message.slice(0,450)})
    }
  }
  await release(page)
  const steps=report.reduce((n,r)=>n+r.steps.length,0)
  const failed=report.filter(x=>x.fail).map(x=>x.id)
  const summary={width,height:880,colorScheme,groups:report.length,steps,failed,errors}
  console.log(summary)
  if(process.env.DESKTOP_REPORT)await writeFile(process.env.DESKTOP_REPORT,JSON.stringify({summary,report},null,2))
  assert.deepEqual({failed,errors},{failed:[],errors:[]})
}finally{await browser.close()}
