import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// Observe both sides of each switch in one task. A slow compositor must
// not change the sampled fraction or the presence of the opening marker.
export async function measureData() {
  const samples=[]
  const stage=id=>{
    const root=document.querySelector('#C'+id+' .lab-stage')
    root.scrollIntoView({block:'center',behavior:'instant'})
    return selector=>root.querySelector(selector)
  }
  const pose=el=>{
    const {left,top,width,height}=el.getBoundingClientRect()
    return [left,top,width,height,Number(getComputedStyle(el).opacity)]
  }
  function gap(label,before,after) {
    const delta=before.map((v,i)=>Math.abs(v-after[i]))
    samples.push({label,px:Math.max(...delta.slice(0,4)),opacity:delta[4]})
  }
  const seek=(el,progress)=>{
    for(const a of el.getAnimations({subtree:true})){
      a.pause()
      a.currentTime=a.effect.getTiming().duration*progress
    }
  }
  async function finish(el) {
    for(const a of el.getAnimations({subtree:true}))a.finish()
    await Promise.resolve()
  }
  const fill=(input,value)=>{
    input.value=value
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  const require=(ok,message)=>{ if(!ok)throw Error(message) }

  const city=stage(25),input=city('input'),list=city('[role=listbox]')
  input.focus()
  await Promise.resolve()
  require(list.hasAttribute('data-enter'),'Missing combobox entry')
  await finish(list)
  const whole=pose(list)
  fill(input,'杭')
  await Promise.resolve()
  require(!list.hasAttribute('data-enter'),'Filtering replayed the entry')
  gap('C25 filter',whole,pose(list))
  seek(list,.42)
  const narrow=pose(list)
  require(narrow[3]<whole[3]-5,'List did not resize')
  fill(input,'')
  await Promise.resolve()
  gap('C25 reverse',narrow,pose(list))
  await finish(list)
  const field=pose(input)
  fill(input,'none')
  await Promise.resolve()
  gap('C25 empty',field,pose(input))
  input.blur()
  await finish(list)

  const calendar=stage(26),trigger=calendar('[data-calendar=start]'),dialog=calendar('dialog')
  trigger.click()
  await finish(dialog)
  trigger.click()
  seek(dialog,.53)
  const fading=pose(dialog)
  trigger.click()
  gap('C26 reopen',fading,pose(dialog))
  trigger.click()
  await finish(dialog)

  const rows=stage(31),marker=rows('.vq-list-marker'),panel=rows('.vq-data-choices')
  const check=()=>rows('input:checked ~ svg:last-child')
  rows('li:last-child input').click()
  for(const [i,p] of [.16,.42,.55].entries()){
    seek(panel,p)
    const selected=pose(check()),plate=pose(marker)
    require(Math.abs(selected[1]+selected[3]/2-plate[1]-plate[3]/2)<.5,'Check drift')
    require([...panel.querySelectorAll('label svg:last-child')].filter(node=>
      getComputedStyle(node).visibility!=='hidden'&&Number(getComputedStyle(node).opacity)>0).length===1,'Two checks')
    rows('li:nth-child('+(i+1)+') input').click()
    gap('C31 plate '+i,plate,pose(marker))
    gap('C31 check '+i,selected,pose(check()))
  }
  await finish(panel)

  const sort=stage(32),table=sort('table'),arrow=()=>sort('[aria-sort] svg')
  sort('thead th:last-child button').click()
  seek(table,.34)
  const before=new Map([...table.tBodies[0].rows].map(row=>[row,pose(row)]))
  const heading=pose(arrow())
  require([...before.keys()].every(row=>getComputedStyle(row).backgroundColor!=='rgba(0, 0, 0, 0)'),'Unmasked rows')
  sort('thead th:first-child button').click()
  gap('C32 sort arrow',heading,pose(arrow()))
  for(const [row,prior] of before)gap('C32 '+row.cells[0].textContent,prior,pose(row))
  const transfers=table.getAnimations({subtree:true}).filter(a=>a.id==='vq-sort')
  require(transfers.length>0,'Missing row transfer')
  require(transfers.every(a=>a.effect.getKeyframes().every(frame=>!('backgroundColor' in frame))),'Row material flashed')
  const centerOf=box=>box[0]+box[2]/2
  seek(table,.9999)
  const destination=centerOf(pose(arrow()))
  for(const phase of [.07,.16,.24,.315,.40,.54,.65,.76,.89]){
    seek(table,phase)
    const indicator=pose(arrow()),x=centerOf(indicator)
    require(indicator[4]<.01||Math.min(Math.abs(x-centerOf(heading)),Math.abs(x-destination))<1,'Arrow swept through header text')
    const ink=[...before.keys()].map(pose).filter(p=>p[3]&&p[4]>.01).sort((a,b)=>a[1]-b[1])
    for(let i=1;i<ink.length;i++){
      require(ink[i][1]-ink[i-1][1]>.65*ink[i-1][3],'C32 overlapping rows at '+phase)
    }
  }
  await finish(table)

  const editor=stage(36),bar=editor('.vq-format'),button=editor('[data-vq-reopen]')
  const initial=pose(bar)
  bar.lastElementChild.click()
  gap('C36 collapse',initial,pose(button))
  seek(button,.38)
  const closing=pose(button)
  button.click()
  gap('C36 expand',closing,pose(bar))
  await finish(bar)

  const code=stage(38),otp=code('input')
  otp.focus()
  fill(otp,'12345')
  seek(code('.vf-code'),.27)
  const cursor=pose(code('.vf-cursor'))
  fill(otp,'12')
  gap('C38 cursor',cursor,pose(code('.vf-cursor')))
  seek(code('.vf-code'),.9999)
  gap('C38 target',pose(code('[data-caret]')),pose(code('.vf-cursor')))
  await finish(code('.vf-code'))

  const tags=stage(39),text=tags('.vf-tags input'),card=tags('.vq-vf')
  const entry=()=>[card,text,tags('.vf-tag-editor button'),tags('output')].map(pose)
  text.focus()
  text.value='new-tag'
  const first=entry()
  text.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))
  entry().forEach((item,i)=>gap('C39 wrap '+i,first[i],item))
  seek(card,.42)
  const middle=entry()
  tags('[data-remove-tag="2"]').click()
  entry().forEach((item,i)=>gap('C39 undo '+i,middle[i],item))
  require(document.activeElement===text,'Tag editor lost focus')
  await finish(card)

  const columns=stage(45),person=columns('[data-vf-at="0"]')
  const title=pose(person.querySelector('span'))
  person.click()
  const flight=()=>[...columns('.vq-vf').querySelectorAll('.vf-flight')].find(el=>el.textContent==='相册')
  gap('C45 label',title,pose(flight().firstElementChild))
  seek(columns('.vq-vf'),.26)
  const mid=pose(flight())
  columns('[data-vf-at="1"]').click()
  gap('C45 redirect',mid,pose(flight()))
  await finish(columns('.vq-vf'))

  function hasAccentRing(el){
    const before=getComputedStyle(el).boxShadow
    const saved=el.style.getPropertyValue('--vq-accent')
    el.style.setProperty('--vq-accent','#ab01cd')
    const after=getComputedStyle(el).boxShadow
    el.style.setProperty('--vq-accent',saved)
    return before!==after
  }
  for(const [id,selector] of [[41,'.vf-pigments'],[46,'.vf-days'],[47,'.vf-people'],[48,'.vf-address > div:nth-child(2)']]){
    const field=stage(id),group=field(selector),buttons=group.querySelectorAll('button')
    const lens=()=>group.querySelector('.vf-lens')
    buttons[buttons.length-1].click()
    seek(group,.34)
    const moving=pose(lens())
    if(id===46 || id===48){
      require(Number(getComputedStyle(lens()).zIndex)<0,'Lens must stay behind the labels in C'+id)
      require(hasAccentRing(lens()) && !hasAccentRing(group.querySelector('[aria-checked=true]')),
        'Only the moving lens should carry the selection ring in C'+id)
    }
    if(id===47)require(hasAccentRing(lens()),'Avatar selection lost its ring while moving')
    if(id===48)field('.vf-address > div:first-child button:nth-child(2)').click()
    else buttons[0].click()
    gap('C'+id+' selection',moving,pose(lens()))
    await finish(field('.vq-vf'))
    require(!lens()&&!group.hasAttribute('data-vf-slide'),'Lingering lens in C'+id)
    if(id===46 || id===48){
      const chosen=group.querySelector('[aria-checked=true]')
      require(hasAccentRing(chosen),'Selection ring missing after landing in C'+id)
      require(!chosen.getAnimations().some(a=>a.transitionProperty==='background-color'),'Second fade in C'+id)
    }
  }
  const password=stage(49),meter=password('.vf-meter'),secret=password('input')
  const empty=pose(meter)
  fill(secret,'a')
  gap('C49 start',empty,pose(meter))
  fill(secret,'DemoOnly!0123456789')
  gap('C49 strong',empty,pose(meter))
  fill(secret,'')
  return samples
}

async function selectedHover(page) {
  const color=node=>node.evaluate(async el=>{
    // A newly chosen province may still own the moving lens. Compare the
    // stationary button on each side of hover, after that lens lands.
    el.closest('.vq-vf').getAnimations({subtree:true}).forEach(a=>a.finish())
    await Promise.resolve()
    return getComputedStyle(el).backgroundColor
  })
  for(const selector of ['#C43 .vf-options','#C46 .vf-times','#C46 .vf-days','#C48 .vf-address']){
    const button=page.locator(selector+' button').first()
    await page.mouse.move(0,0)
    await button.evaluate(el=>{
      el.scrollIntoView({block:'center',behavior:'instant'})
      if(!el.matches('[aria-pressed=true],[aria-checked=true]'))el.click()
    })
    const selected=await color(button)
    await button.hover()
    assert.equal(await color(button),selected,selector+' lost its selected fill on hover')
  }
}

// Include the keyboard focus ring. A shared diagonal between rows can
// have perfect endpoints while the editor runs through the final label.
export function tagClearance(direction) {
  const card=document.querySelector('#C39 .vq-vf')
  card.dir=direction
  const input=card.querySelector('.vf-tag-editor input')
  input.focus({preventScroll:true})
  function sweep() {
    const runs=card.getAnimations({subtree:true}).filter(a=>!('transitionProperty' in a))
    const end=Math.max(0,...runs.map(a=>a.effect.getTiming().duration))
    if(!end)throw new Error('No wrapping animation')
    let clearance=Infinity
    for(let frame=0;frame<=36;frame++) {
      for(const a of runs){a.pause();a.currentTime=end*frame/36}
      const r=input.getBoundingClientRect()
      for(const chip of card.querySelectorAll('[data-remove-tag],output')){
        if(Number(getComputedStyle(chip).opacity)<.05)continue
        const c=chip.getBoundingClientRect()
        clearance=Math.min(clearance,Math.max(c.top-r.bottom,r.top-c.bottom,c.left-r.right,r.left-c.right)-4)
      }
    }
    for(const a of runs)a.finish()
    return clearance
  }
  input.value='草稿'
  input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))
  const add=sweep()
  card.querySelector('[data-remove-tag="0"]').click()
  return {direction,add,remove:sweep(),focus:document.activeElement===input}
}

export async function check(page) {
  await page.setViewportSize({width:1360,height:880})
  await selectTier(page,'L1','desktop data and fields')
  const result=await page.evaluate(measureData)
  for(const item of result)assert(item.px<1&&item.opacity<.01,JSON.stringify(item))
  const flow=await page.evaluate(tagClearance,'ltr')
  assert(flow.focus&&flow.add>=0&&flow.remove>=0,JSON.stringify(flow))
  await page.waitForFunction(()=>!document.querySelector('.vf-lens,.vf-cursor,.vf-flight,#C26 dialog[open]'))
  await selectedHover(page)
  for (const selector of ['#vq-region-trigger','#C44 .vq-select']) {
    const kept = await page.locator(selector).evaluate(button => {
      button.scrollIntoView({block:'center',behavior:'instant'})
      const menu = document.getElementById(button.getAttribute('aria-controls'))
      button.click()
      const row = menu.querySelector('[aria-checked=true]')
      menu.getAnimations().forEach(a => a.finish())
      button.click()
      button.click()
      const stable = row === document.activeElement && row === menu.querySelector('[aria-checked=true]')
      button.click()
      return stable
    })
    assert(kept, selector + ' replaced the focused row while reversing')
  }
}
