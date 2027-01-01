import assert from 'node:assert/strict'
import { build } from 'esbuild'

// On macOS WebKit, Option+Tab includes buttons in keyboard navigation.
function tabKey(page) {
  const webkit=page.context().browser().browserType().name()==='webkit'
  return webkit && process.platform==='darwin' ? 'Alt+Tab' : 'Tab'
}

// Mount public APIs without the gallery's reset buttons or example handlers.
// Each test owns a real form and keeps the same document for the whole interaction.
async function setup(page) {
  const {outputFiles} = await build({
    stdin: { resolveDir:process.cwd(), contents: `
      export * as adjust from './dist/packages/components/adjust.js'
      export * as nav from './dist/packages/components/nav.js'
      export * as data from './dist/packages/components/data.js'
      export * as fields from './dist/packages/components/fields.js'
      export * as collection from './dist/packages/components/collection.js'
    ` },
    bundle:true, write:false, format:'iife', globalName:'ui'
  })
  // Load the isolated fixture in one navigation. Firefox can interrupt a
  // transition from a file URL to about:blank with its own blank document.
  const html='<!doctype html><html data-tier="L0"><body><main></main></body></html>'
  await page.goto('data:text/html;charset=utf-8,'+encodeURIComponent(html))
  await page.addStyleTag({path:'dist/viquard.css'})
  await page.addScriptTag({content:outputFiles[0].text})
  await page.evaluate(()=>{
    const root=document.querySelector('main')
    let lifetime
    window.mount = html => {
      lifetime?.abort()
      lifetime = new AbortController()
      root.innerHTML=html
      const events=[]
      const {signal}=lifetime
      for (const type of ['input','change']) root.addEventListener(type,e=>events.push([type,e.target.value]),{signal})
      return {root,signal,events,dispose:()=>lifetime.abort()}
    }
    window.frame = ()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
}

async function range(page) {
  const result = await page.evaluate(async()=>{
    const {root,signal,events}=mount('<form>'+ui.adjust.rangeMarkup({label:'Range',name:'x',low:20,high:80})+'</form>')
    ui.adjust.bindAdjust(root,signal)
    const [lo,hi]=root.querySelectorAll('[type=range]')
    const form=root.querySelector('form'), submissions=[]
    form.onsubmit=e=>{e.preventDefault(); submissions.push(new FormData(form).getAll('x'))}
    const read=()=>({
      positions:[...root.querySelectorAll('.vq-adjust-slide')].map(n=>n.style.insetInlineStart),
      editors:[...root.querySelectorAll('[type=number]')].map(n=>[n.min,n.value,n.max,n.step])
    })
    hi.max='200'
    hi.value='160'
    hi.dispatchEvent(new Event('vq-sync'))
    const expanded=read()
    form.requestSubmit()
    lo.min='10'
    hi.max='60'
    hi.step='5'
    lo.dispatchEvent(new Event('vq-sync'))
    const narrowed=read()
    form.requestSubmit()
    lo.value='40'
    lo.dispatchEvent(new Event('vq-sync'))
    form.reset()
    await frame()
    form.requestSubmit()
    return {expanded,narrowed,reset:read(),submissions,events}
  })
  assert.deepEqual(result.expanded,{positions:['10%','80%'],editors:[['0','20','160','1'],['20','160','200','1']]})
  assert.deepEqual(result.narrowed,{positions:['20%','100%'],editors:[['10','20','60','5'],['20','60','60','5']]})
  assert.deepEqual(result.reset,result.narrowed)
  assert.deepEqual(result.submissions,[['20','160'],['20','60'],['20','60']])
  assert.deepEqual(result.events,[])
}

async function reassignedControls(page) {
  await page.evaluate(()=>{
    const {sliderMarkup,rangeMarkup,bindAdjust}=ui.adjust
    const {root,signal,events,dispose}=mount('<form id="old">'+
      sliderMarkup({name:'level',label:'Level',value:25,unit:'%'})+
      rangeMarkup({name:'span',label:'Span',low:20,high:80,unit:'%'})+
      '</form><form id="owner"><button type="reset">Reset</button></form>')
    bindAdjust(root,signal)
    const owner=root.querySelector('#owner')
    owner.append(root.querySelector('[data-adjust=slider]'))
    for (const field of root.querySelectorAll('[data-adjust=range] input')) field.setAttribute('form',owner.id)
    window.resetState=async()=>{
      await frame()
      const read=selector=>{
        const host=root.querySelector(selector)
        const values=[...host.querySelectorAll('[type=range]')]
        const entries=host.querySelectorAll('[type=number]')
        const slides=host.querySelectorAll('.vq-adjust-slide')
        return values.map((el,i)=>[el.value,entries[i].value,el.getAttribute('aria-valuetext'),slides[i].style.insetInlineStart])
      }
      const data=new FormData(owner)
      return [data.get('level'),data.getAll('span'),...read('[data-adjust=slider]'),...read('[data-adjust=range]'),events.length]
    }
    window.dispose=dispose
    window.clearEvents=()=>{events.length=0}
  })
  const slider=page.locator('[data-adjust=slider] [type=range]')
  const handles=page.locator('[data-adjust=range] [type=range]')
  const read=()=>page.evaluate(()=>resetState())
  const value=n=>[String(n),String(n),n+'%',n+'%']
  await slider.press('End')
  await handles.first().press('Home')
  await handles.last().press('Home')
  await page.evaluate(()=>{
    clearEvents()
    document.querySelector('#old').reset()
    document.querySelector('#owner').addEventListener('reset',e=>e.preventDefault(),{once:true})
  })
  const moved=['100',['0','0'],value(100),value(0),value(0),0]
  assert.deepEqual(await read(),moved)
  const reset=page.locator('#owner button')
  await reset.click()
  assert.deepEqual(await read(),moved)
  await reset.click()
  assert.deepEqual(await read(),['25',['20','80'],value(25),value(20),value(80),0])
  await splitOwners(page,read,value)
  await slider.press('End')
  await page.evaluate(()=>{document.querySelector('#owner').reset(); dispose()})
  assert.deepEqual((await read())[2],['25','25','100%','100%'])
}

async function splitOwners(page,read,value) {
  // Only move the named slider and upper range input. Their editors stay in #owner.
  await page.evaluate(()=>{
    const slider=document.querySelector('[data-adjust=slider] [type=range]')
    const [lo,hi]=document.querySelectorAll('[data-adjust=range] [type=range]')
    for (const field of [slider,hi]) field.setAttribute('form','old')
    for (const [field,n] of [[slider,90],[lo,40],[hi,60]]) {
      field.value=n
      field.dispatchEvent(new Event('vq-sync'))
    }
    document.querySelector('#owner').reset()
  })
  assert.deepEqual(await read(),[null,['20'],value(90),value(20),value(60),0])
  await page.evaluate(()=>document.querySelector('#old').reset())
  assert.deepEqual(await read(),[null,['20'],value(25),value(20),value(80),0])
  await page.evaluate(()=>{
    for (const field of document.querySelectorAll('[form=old]')) field.setAttribute('form','owner')
  })
}

async function disabledWeekdays(page) {
  const {snapshots,native}=await page.evaluate(async()=>{
    const {root,signal,dispose}=mount('<form><fieldset id="outer"><fieldset id="week">'+
      '<legend><input type="checkbox" name="day" data-weekday value="MO" checked></legend>'+
      '<input type="checkbox" name="day" data-weekday value="FR" checked>'+
      '<button type="button" data-weekdays="MO FR">Both</button></fieldset></fieldset></form>')
    const week=root.querySelector('#week'), outer=root.querySelector('#outer')
    const preset=week.querySelector('button'), form=root.querySelector('form')
    // Engines differ on a checkbox in the first legend when both fieldsets
    // are disabled. Capture the browser's submission before binding anything.
    week.disabled=true
    outer.disabled=true
    const native=new FormData(form).getAll('day')
    outer.disabled=false
    week.disabled=false
    let preview
    const results=[]
    ui.data.bindWeekdays(week,signal,state=>{preview=state})
    const record=async()=>{
      await Promise.resolve()
      results.push([new FormData(form).getAll('day'),preview.days,preview.rule,preview.dates.length,
        preset.getAttribute('aria-pressed')])
    }
    await record()
    week.disabled=true
    await record()
    outer.disabled=true
    await record()
    outer.disabled=false
    await record()
    week.disabled=false
    await record()
    week.querySelector('input').disabled=true
    await record()
    // The outer fieldset alone must remove Friday and restore it on enable.
    outer.disabled=true
    await record()
    outer.disabled=false
    await record()
    dispose()
    outer.disabled=true
    await record()
    return {snapshots:results,native}
  })
  const both=[['MO','FR'],['MO','FR'],'RRULE:FREQ=WEEKLY;BYDAY=MO,FR',3,'true']
  const first=[['MO'],['MO'],'RRULE:FREQ=WEEKLY;BYDAY=MO',3,'false']
  const friday=[['FR'],['FR'],'RRULE:FREQ=WEEKLY;BYDAY=FR',3,'false']
  const none=[[],[],'',0,'false']
  const nested=native.length ? first : none
  assert.deepEqual(native,nested[0])
  assert.deepEqual(snapshots,[both,first,nested,first,both,friday,none,friday,[[],...friday.slice(1)]])
}

async function instruments(page) {
  for (const action of ['cancel','commit','host-cancel','host-release','host-change','host-blur','host-dispose',
    'host-same','disable','disabled']) {
    await page.evaluate(disabled=>{
      const chart=ui.collection.collectionMarkup({kind:'chart',label:'Chart',values:[1,4,9,16,25],labels:['A','B','C','D','E']})
      const {root,signal,events,dispose}=mount('<fieldset style="width:400px">'+chart+'</fieldset>')
      window.dispose=dispose
      root.querySelector('fieldset').disabled=disabled
      ui.collection.bindCollection(root,signal)
      window.changes=()=>events.filter(([type])=>type==='change').map(([,value])=>value)
    },action==='disabled')
    const input=page.locator('input[type=range]')
    const box=await input.boundingBox()
    await page.mouse.move(box.x+box.width*.25,box.y+box.height*.5)
    await page.mouse.down()
    assert.equal(await input.inputValue(),action==='disabled'?'4':'1',action)
    const external=action.startsWith('host-')
    if (external) await input.evaluate((node,action)=>{
      if (action!=='host-same') node.value='2'
      if (action!=='host-change') node.dispatchEvent(new Event('input',{bubbles:true}))
      node.dispatchEvent(new Event('change',{bubbles:true}))
      if (action==='host-blur') node.blur()
      if (action==='host-dispose') window.dispose()
    },action)
    if (action==='disable') await page.locator('fieldset').evaluate(el=>{el.disabled=true})
    if (action.endsWith('cancel')||action==='host-same') await page.keyboard.press('Escape')
    await page.mouse.up()
    const index=action==='commit'||action==='host-same'?1:external?2:4
    assert.equal(await input.inputValue(),String(index),action)
    assert.equal(await page.locator('output').textContent(),String((index+1)**2),action)
    assert.deepEqual(await page.evaluate(()=>changes()),index===4?[]:[String(index)],action)
  }
}

async function sharedGesture(page) {
  for (const options of [{kind:'dial',label:'Dial',value:65},{kind:'compare',before:'A',after:'B',position:52}]) {
    await page.evaluate(options=>{
      const {root,signal,events}=mount(ui.collection.collectionMarkup(options))
      ui.collection.bindCollection(root,signal)
      window.changes=()=>events.filter(([type])=>type==='change')
      // A host listener may commit synchronously inside the preview dispatch.
      const input=root.querySelector('input')
      input.addEventListener('input',()=>{
        input.value='39'
        input.dispatchEvent(new Event('input',{bubbles:true}))
        input.dispatchEvent(new Event('change',{bubbles:true}))
      },{signal,once:true})
    },options)
    const input=page.locator('input[type=range]')
    const box=await input.boundingBox()
    await page.mouse.click(box.x+box.width*.25,box.y+box.height*.5)
    assert.equal(await input.inputValue(),'39',options.kind)
    assert.deepEqual(await page.evaluate(()=>changes()),[['change','39']],options.kind)
  }
}

async function slider(page) {
  const results=await page.evaluate(()=>{
    const {root,signal,events}=mount(ui.adjust.sliderMarkup({name:'volume',label:'Volume',value:25}))
    ui.adjust.bindAdjust(root,signal)
    const input=root.querySelector('[type=range]'), editor=root.querySelector('[type=number]')
    input.disabled=true
    input.dispatchEvent(new Event('vq-sync'))
    const disabled=editor.disabled
    // Also exercise a pending change delivered after the field was disabled.
    editor.value='80'
    editor.dispatchEvent(new Event('change',{bubbles:true}))
    const blocked=[input.value,editor.value,...events]
    input.disabled=false
    input.dispatchEvent(new Event('vq-sync'))
    editor.value='75'
    editor.dispatchEvent(new Event('change',{bubbles:true}))
    return {disabled,blocked,enabled:!editor.disabled,value:input.value,events}
  })
  assert.deepEqual(results,{disabled:true,blocked:['25','25'],enabled:true,value:'75',events:[['input','75'],['change','75']]})
}

async function wheel(page) {
  await page.evaluate(()=>{
    const html=ui.fields.fieldMarkup({kind:'time',label:'Time',name:'time',time:'09:30',step:5})
    const {root,signal,events}=mount('<form><button id="before">Start</button><fieldset disabled>'+html+
      '</fieldset><button id="after">End</button></form>')
    ui.fields.bindFields(root,signal)
    window.changes=()=>events.filter(([type])=>type==='change')
    root.querySelector('#before').focus()
  })
  const clock=page.locator('[role=spinbutton]').last()
  const disable=off=>page.locator('fieldset').evaluate((el,disabled)=>{el.disabled=disabled},off)
  const read=()=>page.evaluate(()=>[new FormData(document.querySelector('form')).get('time'),changes()])
  await page.keyboard.press(tabKey(page))
  assert.equal(await page.evaluate(()=>document.activeElement.id),'after')
  assert.equal(await clock.getAttribute('aria-disabled'),'true')
  await clock.evaluate(el=>{
    el.focus()
    el.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown'}))
    el.dispatchEvent(new WheelEvent('wheel',{deltaY:40,cancelable:true}))
  })
  await disable(false)
  assert.deepEqual(await read(),['09:30',[]])
  assert.equal(await clock.getAttribute('tabindex'),'0')
  const box=await clock.boundingBox()
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await page.mouse.down()
  await page.mouse.move(box.x+box.width/2,box.y+box.height/6)
  await disable(true)
  await page.mouse.up()
  await disable(false)
  assert.deepEqual(await read(),['09:30',[]])
  await clock.press('ArrowDown')
  assert.deepEqual(await read(),['09:35',[['change','09:35']]])
}

async function selectAndDrop(page) {
  const actual=await page.evaluate(async()=>{
    const {root,signal}=mount('<fieldset disabled><fieldset><select name="country"><option>A</option><option>B</option></select>'+
      '<div id="zone"><input type="file"></div></fieldset></fieldset>')
    const [outer,inner]=root.querySelectorAll('fieldset')
    const select=root.querySelector('select'), input=root.querySelector('input'), zone=input.parentElement
    ui.data.bindSelectField(select,'country',signal)
    const button=root.querySelector('button')
    let accepted=0, rejected=0
    ui.data.bindFileSelection({input,zone,accept:()=>undefined,accepted:()=>accepted++,rejected:()=>rejected++,multiple:'one'},signal)
    const dataTransfer=new DataTransfer()
    dataTransfer.items.add(new File(['test'],'test.txt',{type:'text/plain'}))
    const drag=type=>zone.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}))
    const state=()=>[button.matches(':disabled'),button.getAttribute('aria-expanded'),zone.hasAttribute('data-over'),accepted,rejected]
    drag('dragover')
    const blocked=state()
    drag('drop')
    outer.disabled=false
    await frame()
    button.click()
    drag('dragover')
    const opened=state()
    inner.disabled=true
    await frame()
    drag('drop')
    const closed=state()
    inner.disabled=false
    await frame()
    drag('drop')
    select.disabled=true
    await frame()
    return {blocked,opened,closed,own:state()}
  })
  assert.deepEqual(actual,{
    blocked:[true,'false',false,0,0],opened:[false,'true',true,0,0],
    closed:[true,'false',false,0,0],own:[true,'false',false,1,0]
  })
}

async function rowReset(page) {
  const rows=await page.evaluate(async()=>{
    const {root,signal,dispose}=mount('<form><i></i><ul><li><label><input type="radio" name="doc" value="a" checked>A</label></li>'+
      '<li><label><input type="radio" name="doc" value="b">B</label></li></ul></form>')
    const form=root.querySelector('form'), marker=root.querySelector('i')
    ui.data.bindRowMarker(root.querySelector('ul'),marker,signal)
    const read=()=>[new FormData(form).get('doc'),marker.style.transform]
    root.querySelector('[value=b]').click()
    form.addEventListener('reset',e=>e.preventDefault(),{once:true})
    form.reset()
    await frame()
    const cancelled=read()
    form.reset()
    await frame()
    const reset=read()
    root.querySelector('[value=b]').click()
    form.reset()
    dispose()
    await frame()
    return {cancelled,reset,disposed:read()}
  })
  assert.deepEqual(rows,{cancelled:['b','translateY(100%)'],reset:['a','translateY(0%)'],disposed:['a','translateY(100%)']})
}

async function nestedTabs(page) {
  for (const bind of ['baseTabs','tabs']) {
    const actual=await page.evaluate(bind=>{
      const bar=id=>'<div role="tablist"><button role="tab" aria-selected="true" aria-controls="'+id+'a">A</button>'+
        '<button role="tab" aria-selected="false" aria-controls="'+id+'b">B</button></div>'
      const {root,signal}=mount(bar('outer')+'<section role="tabpanel" id="outera"><div id="nested">'+bar('inner')+
        '<div role="tabpanel" id="innera">a</div><div role="tabpanel" id="innerb">b</div></div></section>'+
        '<section role="tabpanel" id="outerb">other</section>')
      const nested=root.querySelector('#nested')
      ui.nav[bind](root,signal)
      ui.nav[bind](nested,signal)
      for(const id of ['innerb','outerb','outera'])root.querySelector('[aria-controls='+id+']').click()
      return [nested.querySelector('[aria-selected=true]').getAttribute('aria-controls'),
        ...[...nested.querySelectorAll('[role=tabpanel]:not([hidden])')].map(node=>node.id)]
    },bind)
    assert.deepEqual(actual,['innerb','innerb'],bind)
  }
}

async function toolbar(page) {
  await page.evaluate(()=>{
    const {root,signal}=mount('<button id="before">Start</button><div role="toolbar">'+
      '<button disabled>A</button><button id="b" data-command="bold">B</button><button disabled>C</button>'+
      '<button id="d" data-command="italic">D</button><button disabled>E</button></div><button id="after">End</button>')
    ui.data.bindToolbar(root.querySelector('[role=toolbar]'),{active:()=>false,run:()=>{},close:()=>{}},signal)
    root.querySelector('#before').focus()
  })
  const key=async (name,expected)=>{
    await page.keyboard.press(name)
    assert.equal(await page.evaluate(()=>document.activeElement.id),expected,name)
  }
  await key(tabKey(page),'b')
  await key('ArrowRight','d')
  await key('Home','b')
  await key('End','d')
  await page.locator('[role=toolbar]').evaluate(bar=>bar.dir='rtl')
  await key('ArrowRight','b')
  await page.locator('#b').evaluate(b=>b.disabled=true)
  await page.locator('#before').focus()
  await key(tabKey(page),'d')
  await page.locator('#d').evaluate(b=>b.disabled=true)
  await page.locator('#before').focus()
  await key(tabKey(page),'after')
}

async function collection(page) {
  await page.evaluate(()=>{
    const {root,signal}=mount('<div id="view" tabindex="0" style="height:400px;overflow:auto"><i data-height></i><ol></ol></div>')
    const items=Array.from({length:5},(_,i)=>({key:String(i),title:'Row '+i,detail:'Info',disabled:i===0||i===4}))
    window.rows=ui.data.bindCollection(root.querySelector('#view'),signal,{
      items,open:item=>{window.opened=item.title},more:()=>{},changed:keys=>{window.selected=[...keys]}
    })
  })
  for (const [key,target] of [['Home','1'],['End','3'],['PageUp','1'],['PageDown','3']]) {
    await page.evaluate(()=>rows.focus(2))
    await page.keyboard.press(key)
    assert.equal(await page.evaluate(()=>document.activeElement.closest('li')?.dataset.key),target,key)
  }
  await page.evaluate(()=>rows.focus(2))
  await page.keyboard.press('Shift+End')
  assert.deepEqual(await page.evaluate(()=>window.selected),['2','3'])
  const actual=await page.evaluate(()=>{
    rows.replace([{key:'1',title:'Row',detail:'1 Info'}])
    document.querySelector('[data-open]').click()
    return [document.querySelector('li span').textContent,document.querySelector('li small').textContent,window.opened]
  })
  assert.deepEqual(actual,['Row','1 Info','Row'])
  await page.evaluate(()=>{
    rows.replace([{key:'1',title:'Row',detail:'All disabled',disabled:true}])
    rows.focus(0)
  })
  await page.keyboard.press('Home')
  await page.keyboard.press('End')
  assert.deepEqual(await page.evaluate(()=>[document.activeElement.id,window.selected]),['view',[]])
}

async function popover(page) {
  const states=await page.evaluate(async()=>{
    const {root,signal}=mount('<div style="margin-top:200px;width:120px;height:70px;overflow:auto;border:8px solid">'+
      '<button style="display:block;height:40px;width:100px" aria-expanded="false">Open</button><div style="height:400px;width:500px"></div></div>'+
      '<section hidden><button>Action</button></section>')
    const port=root.firstElementChild, button=port.firstElementChild, panel=root.querySelector('section')
    ui.nav.popover(button,panel,signal)
    const read=()=>[button.getAttribute('aria-expanded'),panel.hidden]
    button.click()
    port.scrollTop=36
    await frame()
    const partial=read()
    port.scrollTop=40
    await frame()
    const vertical=read()
    port.scrollTop=0
    await frame()
    button.click()
    port.scrollLeft=100
    await frame()
    return [partial,vertical,read()]
  })
  assert.deepEqual(states,[['true',false],['false',true],['false',true]])
}

export async function check(page) {
  await setup(page)
  await range(page)
  await reassignedControls(page)
  await disabledWeekdays(page)
  await instruments(page)
  await sharedGesture(page)
  await slider(page)
  await wheel(page)
  await selectAndDrop(page)
  await rowReset(page)
  await nestedTabs(page)
  await toolbar(page)
  await collection(page)
  await popover(page)
}
