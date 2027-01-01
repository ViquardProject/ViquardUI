// Exercise the normal, unfiltered gallery at touch size. A virtual clock
// controls the springs. Finite WAAPI effects share the same sample points.
import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import scenes from '../tests/fixtures/mobile.json' with {type:'json'}

const width=Number(process.env.MOBILE_WIDTH||390)
const height=Number(process.env.MOBILE_HEIGHT||844)
const colorScheme=process.env.MOBILE_THEME||'dark'
const only=process.argv.slice(2)
assert.deepEqual(scenes.map(s=>s.id),Array.from({length:78},(_,i)=>'C'+String(i+1).padStart(2,'0')))
assert(only.every(id=>scenes.some(s=>s.id===id)))
const origin='http://localhost:3000/'
const page=await readFile('dist/Liquid-Glass-Components.html')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--disable-gpu-compositing','--disable-smooth-scrolling']})
const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,colorScheme})
const driver=await p.context().newCDPSession(p)
const errors=[],results=[],failures=[]
p.on('pageerror',e=>errors.push(e.message))

function hooks(){
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text.length}}})
  const times=new WeakMap()
  function freeze(a){
    const end=a.effect?.getComputedTiming().endTime
    if(end>4 && Number.isFinite(end) && a.playState!=='idle' && a.playState!=='finished'){
      a.playbackRate=0
      a.currentTime=0
      times.set(a,0)
    }
  }
  const native=Element.prototype.animate
  Element.prototype.animate=function(...args){const a=native.apply(this,args);freeze(a);return a}
  window.contacts=[]
  for(const type of ['pointerdown','pointercancel','pointerup'])document.addEventListener(type,e=>{
    if(e.pointerType==='touch')window.contacts.push([e.target.closest('.lab-card')?.id,type])
  },true)
  window.advance=dt=>{
    for(const a of document.getAnimations()){
      if(!times.has(a))freeze(a)
      if(!times.has(a)||a.playState==='idle'||a.playState==='finished')continue
      const time=times.get(a)+dt
      times.set(a,time)
      if(time>=a.effect.getComputedTiming().endTime){a.playbackRate=1;a.finish()}
      else a.currentTime=time
    }
  }
}

async function tick(ms) {
  await p.evaluate(ms=>window.advance(ms),ms)
  if(ms)await p.clock.runFor(ms)
  const tier=await p.getAttribute('html','data-tier')
  assert.equal(tier,'L2')
}
async function release(){
  for(let i=0;i<6;i++){
    if(!await p.locator('dialog[open],:popover-open').count())break
    await p.keyboard.press('Escape')
    await tick(720)
  }
  await p.evaluate(()=>{document.activeElement?.blur();window.contacts=[]})
  await tick(510)
}
function state(el){
  const keys=['aria-checked','aria-pressed','aria-selected','aria-current','aria-label','aria-expanded','aria-sort',
    'aria-valuenow','data-active','data-leaving','data-icon','data-vq-flex','data-grab','data-holding','data-full']
  return [el.innerText,...Array.from(el.querySelectorAll('*'),n=>[n.value,n.checked,n.hidden,n.open,
    n.scrollTop,n.scrollLeft,n.style?.getPropertyValue('--vq-pull'),n.style?.getPropertyValue('--vq-union-travel'),...keys.map(k=>n.getAttribute(k))].join(':'))].join('|')
}
// CDP otherwise uses wall time and can suppress a tap after a virtual pan.
const send=async(type,x,y)=>driver.send('Input.dispatchTouchEvent',{
  type,timestamp:await p.evaluate(()=>Date.now()/1000),
  touchPoints:x==null?[]:[{x,y,id:1,radiusX:3,radiusY:3}]
})
async function play(ms,move){
  const count=Math.round(ms*24/1000)
  for(let i=1;i<=count;i++){
    const t=i/count
    await move(t*t*(3-2*t))
    await tick(Math.round(i*1000/24)-Math.round((i-1)*1000/24))
  }
}
const png={name:'Coast.png',mimeType:'image/png',buffer:Buffer.from(
'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')}
async function action(id,slot,[kind,selector,arg,after,hold,stop]){
  const item=slot.locator(selector).first()
  const before=await slot.evaluate(state)
  if(kind==='file')await item.setInputFiles(png)
  else if(kind==='fill')await item.fill(arg)
  else if(kind==='press')await item.press(arg)
  else if(kind==='select')await item.selectOption({index:arg})
  else if(kind==='scroll'){
    const start=await item.evaluate(el=>el.scrollTop)
    await play(456,t=>item.evaluate((el,v)=>el.scrollTop=v,start+(arg-start)*t))
  }else{
    const [ox,oy,owner]=await item.evaluate(el=>{
      const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
      if(!r.width||!r.height)throw Error('Hidden '+el.outerHTML.slice(0,100))
      return [x,y,document.elementFromPoint(x,y)?.closest('.lab-card')?.id]
    })
    assert.equal(owner,id,selector+' at '+ox+','+oy+' covered by '+owner)
    await send('touchStart',ox,oy)
    let motion=false
    await tick(kind==='pan'?hold:68)
    if(kind==='pan'){
      let a=0,b=0
      for(const [x,y,ms] of arg){
        await play(ms,q=>send('touchMove',Math.max(2,Math.min(width-2,ox+a+(x-a)*q)),Math.max(2,Math.min(height-2,oy+b+(y-b)*q))))
        a=x;b=y
      }
      motion=before!==await slot.evaluate(state)
    }
    await send(stop?'touchCancel':'touchEnd')
    await tick(kind==='pan'?after:arg)
    if(motion)return 'moved'
    if(before!==await slot.evaluate(state))return 'changed'
  }
  await tick(369)
  return before!==await slot.evaluate(state)?'changed':'idle'
}

try{
  const epoch=Date.now()
  await p.clock.install({time:new Date(epoch)})
  await p.clock.pauseAt(new Date(epoch+5000))
  await p.addInitScript(hooks)
  await p.route('**/*',r=>r.request().url().startsWith(origin+'?')?
    r.fulfill({body:page,contentType:'text/html;charset=utf-8'}):r.abort())
  await p.goto(origin+'?theme='+colorScheme,{timeout:85000})
  await p.clock.runFor(1490)
  await p.waitForSelector('html[data-ready=true][data-tier=L2]')
  await p.context().setOffline(true)
  for(const {id,steps} of scenes.filter(s=>!only.length||only.includes(s.id))){
    try{
      await release()
      const stage=p.locator('#'+id+' .lab-stage')
      await stage.evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}))
      await tick(880)
      const changes=[]
      for(const step of steps)changes.push(await action(id,stage,step))
      await tick(610)
      const stats=await p.evaluate(()=>({contacts:window.contacts,tier:document.documentElement.dataset.tier,
        overflow:document.documentElement.scrollWidth-innerWidth,coarse:matchMedia('(pointer:coarse)').matches,copied:window.copied}))
      assert(stats.coarse&&stats.overflow<=1&&stats.tier==='L2',JSON.stringify(stats))
      assert.equal(stats.contacts.filter(([owner,t])=>owner===id&&t==='pointerdown').length,steps.filter(s=>['pan','tap'].includes(s[0])).length)
      if(id==='C70')assert(stats.copied>0)
      assert(!changes.includes('idle'),JSON.stringify(changes))
      results.push({id,steps,changes,...stats})
      console.log('PASS',id,changes.join(' '))
    }catch(e){
      failures.push({id,error:e.message.slice(0,350)})
      console.log('FAIL',id,e.message.slice(0,280))
      await send('touchCancel').catch(()=>{})
    }
  }
  console.log({width,height,colorScheme,groups:results.length,steps:results.reduce((n,r)=>n+r.steps.length,0),failures,errors})
  if(process.env.MOBILE_REPORT)await writeFile(process.env.MOBILE_REPORT,JSON.stringify({width,height,colorScheme,results,failures,errors},null,2))
  assert.deepEqual({failures,errors},{failures:[],errors:[]})
}finally{await browser.close()}
