import { exchange, choiceTravel, branch, caption } from './exchange.js'
import { word } from '../shared/copy.js'
import { playback } from './motion.js'
import { emit, listen, part, settled } from './model.js'

export function disclosures(root:HTMLElement,signal:AbortSignal) {
  const rows=[...root.querySelectorAll('details')]
  const notices=root.dataset.vqSurface==='notifications'
  const count=notices ? caption(part(root,'output'),signal) : undefined
  function report(origin:HTMLElement) {
    const left=rows.filter(row=>!row.hasAttribute('data-read')).length
    count?.(String(left),origin)
    part<HTMLButtonElement>(root,'button[data-read]').disabled=!left
  }
  if(notices) listen(root,'button[data-read]',signal,b=>{
    const unread=rows.filter(row=>!row.hasAttribute('data-read'))
    unread.forEach(row=>row.setAttribute('data-read',''))
    report(b)
    emit(root,'read-all',String(unread.length))
  })
  root.addEventListener('transitionend',e=>{
    if(e.propertyName==='grid-template-rows') settled(root,signal)
  },{signal})
  let active=rows.find(row=>row.open)
  for(const row of rows) {
    const summary=part(row,'summary')
    if(!notices) summary.addEventListener('click',()=>{
      if(!row.open) for(const sibling of rows) if(row!==sibling) sibling.open=false
    },{signal})
    row.addEventListener('toggle',()=>{
      if(!row.open) {
        if(active===row) active=undefined
        return
      }
      if(notices) {
        if(row.hasAttribute('data-read'))return
        row.setAttribute('data-read','')
        report(summary)
      }
      else {
        if(active===row) return
        active=row
        for(const sibling of rows) if(row!==sibling) sibling.open=false
      }
      emit(root,notices?'read':'expand',row.dataset.value ?? '')
    },{signal})
    summary.addEventListener('keydown',e=>{
      const i=rows.indexOf(row)
      const dest={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:rows.length-1}[e.key]
      if(dest===undefined) return
      e.preventDefault()
      part(rows[(dest+rows.length)%rows.length]!,'summary').focus()
    },{signal})
  }
}

function selectChoice(step:HTMLElement,selected?:HTMLElement) {
  step.querySelectorAll<HTMLElement>('[data-choice]').forEach((b,i)=>{
    const on=selected?b===selected:i===0
    b.setAttribute('aria-pressed',String(on))
    b.tabIndex=on?0:-1
  })
}
function choiceKeys(wrap:HTMLElement,signal:AbortSignal) {
  wrap.addEventListener('keydown',event=>{
    const choice=event.target
    if(!(choice instanceof HTMLButtonElement)||!choice.hasAttribute('data-choice'))return
    if(event.altKey||event.metaKey||event.ctrlKey||event.isComposing)return
    const choices=[...choice.parentElement!.querySelectorAll('button')]
    const i=choices.indexOf(choice), n=choices.length
    const dir=getComputedStyle(choice).direction==='rtl'?-1:1
    const to={ArrowLeft:i-dir,ArrowRight:i+dir,ArrowDown:i+1,ArrowUp:i-1,Home:0,End:n-1}[event.key]
    if(to===undefined)return
    event.preventDefault()
    const next=choices[(to+n)%n]!
    next.focus()
    next.click()
  },{signal})
}
export function wizard(root:HTMLElement,signal:AbortSignal) {
  const wrap=part(root,'[data-steps]')
  choiceKeys(wrap,signal)
  const steps=[...wrap.querySelectorAll('section')]
  const dots=[...root.querySelectorAll<HTMLElement>('.vq-sf-track i')]
  const back=part<HTMLButtonElement>(root,'[data-prev]')
  const next=part<HTMLButtonElement>(root,'[data-next]')
  const output=part(root,'output')
  const swap=exchange(signal,true),size=playback(signal),cursor=choiceTravel(wrap,signal)
  let index=steps.findIndex(step=>!step.hidden)
  function show(i:number) {
    const n=steps.length-1, done=i===n,delta=i-index
    if(i<0||i>n||!delta) return
    const from=wrap.offsetHeight
    size.stop()
    const old=steps[index]!
    index=i
    back.disabled=i===0
    dots.forEach((item,k)=>item.toggleAttribute('data-done',k<=i))
    output.textContent=word(root,done?'check':'count',{index:Math.min(i+1,n),total:n},String(Math.min(i+1,n)))
    next.textContent=word(root,done?'restart':i===n-1?'finish':'next',{},root.getAttribute('aria-label') ?? '')
    if(done) {
      const choices=[...root.querySelectorAll('[data-choice][aria-pressed=true]')].map(el=>el.textContent)
      part(steps[i]!,'p').textContent=choices.join(word(root,'separator',{},' '))
      emit(root,'finish',JSON.stringify(choices))
    }
    const selected=(el:HTMLElement)=>el.querySelector<HTMLElement>('[data-choice][aria-pressed=true]')??undefined
    cursor.move(selected(old),selected(steps[i]!),()=>{
      swap(old,steps[i]!,delta)
      const to=wrap.offsetHeight
      if(from!==to) size.start(wrap,[{height:from+'px'},{height:to+'px'}],undefined,()=>settled(root,signal))
    })
    if(!i) selected(steps[i]!)?.focus({preventScroll:true})
  }
  for(const step of steps) listen(step,'[data-choice]',signal,button=>{
    const prior=step.querySelector<HTMLElement>('[aria-pressed=true]')??undefined
    cursor.move(prior,button,()=>{
      selectChoice(step,button)
    })
  })
  back.addEventListener('click',()=>show(index-1),{signal})
  next.addEventListener('click',()=>{
    if(index===steps.length-1) {
      steps.forEach(step=>selectChoice(step))
      show(0)
    } else show(index+1)
  },{signal})
}

function fan(group:HTMLElement,trigger:HTMLElement,buttons:HTMLButtonElement[],signal:AbortSignal) {
  const players=buttons.map(()=>playback(signal))
  function expand(on:boolean) {
    if(on===(trigger.getAttribute('aria-expanded')==='true')) return
    const hidden=!!group.hidden
    trigger.setAttribute('aria-expanded',String(on))
    group.hidden=false
    group.inert=!on
    const origin=trigger.getBoundingClientRect()
    const branches=buttons.map(button=>branch(button,origin,hidden,on))
    let remaining=buttons.length
    players.forEach((player,i)=>{
      const button=buttons[i]!
      const {frames,timing,closed}=branches[i]!
      // Hold each branch in its last pose while the others land.
      button.style.opacity=on?'':'0'
      button.style.transform=on?'':closed
      player.start(button,frames,timing,()=>{
        if(--remaining) return
        if(!on) group.hidden=true
        settled(group,signal)
      })
    })
  }
  signal.addEventListener('abort',()=>{
    group.hidden=true
    group.inert=true
    trigger.setAttribute('aria-expanded','false')
  },{once:true})
  return expand
}

export function dial(root:HTMLElement,signal:AbortSignal) {
  const trigger=part<HTMLButtonElement>(root,'[data-trigger]')
  const group=part(root,'[data-quick]')
  const output=part(root,'output')
  const empty=output.textContent??''
  const announce=caption(output,signal)
  const buttons=[...group.querySelectorAll('button')]
  const expanded=fan(group,trigger,buttons,signal)
  const open=()=>trigger.getAttribute('aria-expanded')==='true'
  // Keep focus inside the dial as a pointer moves between its controls.
  // In WebKit the default mouse action can focus an outer container,
  // closing the group on focusout before the choice receives its click.
  for(const button of [trigger,...buttons]) button.addEventListener('mousedown',e=>{
    if(e.button!==0)return
    e.preventDefault()
    button.focus({preventScroll:true})
  },{signal})
  trigger.addEventListener('click',e=>{
    expanded(!open())
    if(!e.detail&&open()) buttons[0]?.focus()
  },{signal})
  listen(group,'button',signal,button=>{
    const on=button.getAttribute('aria-pressed')!=='true'
    button.setAttribute('aria-pressed',String(on))
    const labels=buttons.filter(b=>b.matches('[aria-pressed=true]')).map(b=>b.getAttribute('aria-label'))
    announce(labels.join(word(root,'separator',{},' '))||empty,button)
    emit(root,on?'enable':'disable',button.dataset.value ?? '')
  })
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&open()) {
      e.preventDefault()
      expanded(false)
      trigger.focus()
    } else if(open()) {
      const i=buttons.indexOf(document.activeElement as HTMLButtonElement)
      const dir=getComputedStyle(root).direction==='rtl'?-1:1
      const to={ArrowLeft:i-dir,ArrowRight:i+dir,Home:0,End:buttons.length-1}[e.key]
      if(to===undefined) return
      e.preventDefault()
      buttons[(to+buttons.length)%buttons.length]!.focus()
    }
  },{signal})
  root.addEventListener('focusout',e=>{
    if(!root.contains(e.relatedTarget as Node | null)) expanded(false)
  },{signal})
  document.addEventListener('pointerdown',e=>{
    if(open()&&!root.contains(e.target as Node)) expanded(false)
  },{signal,passive:true})
}
