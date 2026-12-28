import { instrument, type CollectionBinding } from './collection/instruments.js'
import { select, navigate, play, stop } from './collection/motion.js'
import { word } from './shared/copy.js'
import { motionAllowed, watchPreferences } from '../dom/preferences.js'
import { handoff, resumeCount, unfold, glyph, meterMotion } from './collection/handoff.js'
import { anchorMorph } from '../dom/morph.js'
import { stackRows } from './shared/stack-rows.js'
import { travel, stopSurface } from '../dom/presence.js'
export { collectionMarkup, type CollectionOptions, type Entry } from './collection/views.js'

export interface CollectionEvent { kind:string; value:string }
export type { CollectionBinding }
const active = new WeakSet<HTMLElement>()
const one = (el:HTMLElement,sel:string) => el.querySelector<HTMLElement>(sel)!
const all = (el:HTMLElement,sel:string) => Array.from(el.querySelectorAll<HTMLElement>(sel))
function change(el:HTMLElement,value:string) {
  el.dispatchEvent(new CustomEvent<CollectionEvent>('vq-collection',{
    bubbles:true, detail:{kind:el.dataset.collection!,value}
  }))
}
function cmd(el:HTMLElement,key:string,signal:AbortSignal,fn:()=>void) {
  one(el,`[data-cmd="${key}"]`).addEventListener('click',fn,{signal})
}
function menu(el:HTMLElement,signal:AbortSignal) {
  const items=all(el,'[data-item]'), rail=el.dataset.collection==='sidebar'
  if(rail) {
    const button=one(el,'[data-cmd=fold]')
    button.setAttribute('aria-expanded',String(!el.hasAttribute('data-folded')))
    cmd(el,'fold',signal,()=>{
      const folded=el.toggleAttribute('data-folded')
      button.setAttribute('aria-expanded',String(!folded))
      button.setAttribute('aria-label',word(el,folded?'expand':'collapse'))
    })
  }
  navigate(items,signal,rail)
  items.forEach((item,i)=>{
    item.setAttribute('aria-label',item.textContent!)
    item.title=item.textContent!
    item.addEventListener('click',()=>{
      if(!select(items,i,signal))return
      const heading=el.querySelector('strong')
      if(heading)heading.textContent=item.textContent!
      one(el,'output,p').textContent=item.dataset.note!
      unfold(one(el,'section,output'),item,signal)
      change(el,item.textContent!)
    },{signal})
  })
}
function tour(el:HTMLElement,signal:AbortSignal) {
  let step=-1
  const list=all(el,'[data-item]'), next=one(el,'[data-cmd=advance]'), exit=one(el,'[data-cmd=end]')
  const hint=one(el,'.vc-explain'), note=one(hint,'p')
  const panel=one(el,'.vc-guide-panel')
  function close(){panel.hidden=true;panel.style.removeProperty('height')}
  signal.addEventListener('abort',()=>{stopSurface(panel);if(hint.hidden)close()},{once:true})
  function show(i:number,origin=next) {
    const previous=step
    step=i===list.length?-1:i
    const visible=step>=0
    const source=list[step] ?? next
    if(visible&&previous<0){
      anchorMorph(panel,origin)
      panel.hidden=false
      panel.style.removeProperty('height')
    }else if(!visible&&previous>=0){
      panel.style.height=panel.offsetHeight+'px'
      anchorMorph(panel,next)
    }
    select(list,step,signal)
    exit.hidden=hint.hidden=!visible
    one(hint,'small').textContent=visible?word(el,'progress',{step:step+1,count:list.length},String(step+1)):''
    note.textContent=list[step]?.dataset.note??''
    next.textContent=word(el,visible?step===list.length-1?'finish':'next':'start')
    next.setAttribute('aria-label',next.textContent)
    if(!visible){
      stop(note)
      if(previous>=0)travel(panel,'panel',false,close)
    } else if(previous<0)travel(panel,'panel',true)
    else if(previous!==step)unfold(note,source,signal)
    // Take the marker's interrupted pose before focus can flush layout.
    // Pointer activation in WebKit still needs focus for Escape.
    if(visible)origin.focus({preventScroll:true})
    if(i>=0&&previous!==step)change(el,i===list.length?'done':String(i))
  }
  navigate(list,signal)
  list.forEach((b,i)=>b.addEventListener('click',()=>show(i,b),{signal}))
  cmd(el,'advance',signal,()=>show(step+1))
  const dismiss=()=>{show(-1);next.focus({preventScroll:true})}
  cmd(el,'end',signal,dismiss)
  el.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&step>=0){e.preventDefault();dismiss()}
  },{signal})
  show(-1)
}
// Scroll only far enough to expose the first available file. Let the user
// decide when to scroll through the rest of a long folder.
function revealFolder(directory:HTMLElement,folder:HTMLDetailsElement,signal:AbortSignal) {
  const first=folder.querySelector('button:not([hidden])')
  if(!first)return
  const fit=()=> {
    if(signal.aborted||!folder.open||directory.hasAttribute('data-filter'))return
    const view=directory.getBoundingClientRect(), row=folder.getBoundingClientRect()
    const overflow=Math.min(row.top-view.top,row.bottom-view.bottom,first.getBoundingClientRect().bottom-view.bottom)
    if(overflow>.5)directory.scrollTop+=overflow
  }
  fit()
  const runs=folder.getAnimations?.({subtree:true}).filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime))
  if(!runs?.length||!window.ResizeObserver)return
  const observer=new ResizeObserver(fit)
  observer.observe(folder)
  const stop=()=>observer.disconnect()
  signal.addEventListener('abort',stop,{once:true})
  void Promise.allSettled(runs.map(a=>a.finished)).then(()=>{
    stop()
    signal.removeEventListener('abort',stop)
    fit()
  })
}
function tree(el:HTMLElement,signal:AbortSignal) {
  const search=el.querySelector('input')!, output=one(el,'output')
  const nodes=Array.from(el.querySelectorAll('details')), buttons=all(el,'button')
  let expanded:Set<HTMLDetailsElement>|undefined, selection=output.textContent!
  const directory=one(el,'.vc-directory')
  const visible=()=>all(directory,'details:not([hidden]) > summary,details[open]:not([hidden]) > button:not([hidden])')
  const arrange=stackRows(directory,visible,signal)
  for(const b of buttons)b.addEventListener('click',()=>{
    select(buttons,buttons.indexOf(b),signal)
    const parent=b.closest('details')!.querySelector('summary')!.textContent!, item=b.textContent!
    output.textContent=selection=word(el,'path',{parent,item},item)
    unfold(output,b,signal)
    change(el,selection)
  },{signal})
  function filter(){
    directory.setAttribute('data-filter','')
    const query=search.value.trim().toLowerCase()
    if(query)expanded??=new Set(nodes.filter(n=>n.open))
    for(const node of nodes){
      const whole=node.querySelector('summary')!.textContent!.toLowerCase().includes(query)
      for(const b of all(node,'button'))b.hidden=!whole&&!b.textContent!.toLowerCase().includes(query)
      node.hidden=!node.querySelector('button:not([hidden])')
      if(query)node.open=!node.hidden
      else if(expanded)node.open=expanded.has(node)
    }
    if(!query)expanded=undefined
    output.textContent=nodes.every(n=>n.hidden)?word(el,'empty'):selection
  }
  directory.addEventListener('click',e=>{
    const folder=e.target instanceof Element&&e.target.closest('summary')?.parentElement
    if(!(folder instanceof HTMLDetailsElement))return
    directory.removeAttribute('data-filter')
    if(!folder.open)folder.addEventListener('toggle',()=>revealFolder(directory,folder,signal),{once:true,signal})
  },{signal})
  search.addEventListener('input',()=>arrange.layout(filter),{signal})
  search.addEventListener('keydown',e=>{
    if(e.key!=='ArrowDown'||e.isComposing)return
    const first=buttons.find(b=>!b.hidden&&b.closest('details')!.open)
    if(first){e.preventDefault();first.focus()}
  },{signal})
}
function badge(el:HTMLElement,signal:AbortSignal) {
  const out=one(el,'output'), icon=one(el,'.vc-badge svg')
  const read=one(el,'[data-cmd=read]') as HTMLButtonElement
  const add=one(el,'[data-cmd=add]') as HTMLButtonElement
  function state(){read.disabled=!!out.hidden;add.disabled=Number(out.textContent)>=999}
  const pass=handoff(el,signal)
  function update(count:number) {
    const from=pass.current()??out
    const box=from.getBoundingClientRect(),opacity=getComputedStyle(from).opacity
    if(count)pass.stop()
    else if(!out.hidden)pass(box,icon.getBoundingClientRect(),'count',Number(opacity))
    out.textContent=String(count)
    out.hidden=!count
    one(el,'[role=status]').textContent=count?word(el,'count',{count},out.textContent):word(el,'cleared')
    state()
    const start=getComputedStyle(icon).transform
    stop(out)
    if(count){
      play(icon,signal,[{transform:start},{transform:'rotate(-13deg)'},{transform:'rotate(7deg)'},
        {transform:'rotate(-3deg)'},{transform:'none'}],354,'cubic-bezier(.3,.11,.34,1)')
      play(out,signal,[resumeCount(out,box,opacity),{transform:'scale(1.11)',opacity:1},{transform:'none',opacity:1}],
        265,'cubic-bezier(.25,.67,.32,1)')
    }else play(icon,signal,[{transform:start},{transform:'scale(.9)'},{transform:'none'}],215,'cubic-bezier(.28,.16,.34,1)')
    change(el,out.textContent)
  }
  cmd(el,'read',signal,()=>update(0))
  cmd(el,'add',signal,()=>update(Number(out.textContent)+1))
  state()
}
// Measure only the visible tail. Existing bubbles retain their displayed
// position even when two sends arrive before the first entrance has ended.
function appendMessage(list:HTMLElement,line:HTMLElement,signal:AbortSignal,emit:ReturnType<typeof handoff>) {
  const rows:{node:Element,box:DOMRect,opacity:string,clipPath:string}[]=[]
  if(motionAllowed()){
    const top=list.getBoundingClientRect().top
    for(let node=list.lastElementChild;node;node=node.previousElementSibling){
      const box=node.getBoundingClientRect()
      if(box.bottom<top)break
      const {opacity,clipPath}=getComputedStyle(node)
      rows.push({node,box,opacity,clipPath})
    }
  }
  for(const {node} of rows)stop(node)
  list.append(line)
  list.scrollTop=list.scrollHeight
  const moves=rows.map(({node,box,opacity,clipPath})=>{
    const next=node.getBoundingClientRect()
    const x=box.left-next.left,y=box.top-next.top
    const scale=next.width?box.width/next.width:1
    const transform=`translate(${x}px,${y}px) scale(${scale})`
    return {node,frame:{transform,opacity,clipPath,transformOrigin:'0 0'}}
  })
  const clear='inset(-16px -16px -16px -16px round 0px)'
  for(const {node,frame} of moves){
    const end={transform:'none',opacity:1,transformOrigin:'0 0',clipPath:frame.clipPath==='none'?'none':clear}
    play(node,signal,[frame,end],230,'cubic-bezier(.23,.62,.28,1)')
  }
  const box=line.getBoundingClientRect(),top=Math.max(box.top,list.getBoundingClientRect().top)
  emit(list.parentElement!.querySelector('[data-cmd=send]')!.getBoundingClientRect(),
    new DOMRect(box.x,top,box.width,box.bottom-top),'message')
  const rtl=getComputedStyle(line).direction==='rtl'
  const mask=rtl?'0% 55% 0% 0%':'0% 0% 0% 55%'
  const start={transform:'translateY(7px)',opacity:0,clipPath:'inset('+mask+' round 22px)'}
  play(line,signal,[start,{...start,offset:.4},{transform:'none',opacity:1,clipPath:clear}],
    325,'cubic-bezier(.264,0,.337,1)')
}
function compose(el:HTMLElement,signal:AbortSignal) {
  const input=el.querySelector('input')!, list=one(el,'.vc-thread')
  const button=one(el,'[data-cmd=send]') as HTMLButtonElement
  const state=()=>{button.disabled=!input.value.trim()}
  const pass=handoff(el,signal)
  function send(){
    const value=input.value.trim()
    if(!value)return
    const line=document.createElement('p')
    line.className='vq-crystal'
    line.dataset.glass='accent'
    line.textContent=value
    appendMessage(list,line,signal,pass)
    input.value=''
    state()
    input.focus({preventScroll:true})
    change(el,value)
  }
  cmd(el,'send',signal,send)
  input.addEventListener('input',state,{signal})
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();send()}
  },{signal})
  state()
}
function clock(el:HTMLElement,signal:AbortSignal){
  const box=one(el,'.vc-clock'), base=Math.max(1,Number(box.dataset.seconds))*1000
  const toggle=one(el,'[data-cmd=play]'), status=one(el,'[role=status]'), meter=one(el,'.vc-meter i')
  const extend=one(el,'[data-cmd=extend]') as HTMLButtonElement
  let remaining=base, total=base, end=0, timer=0
  function sync(resume=true,source?:HTMLElement){
    clearTimeout(timer)
    if(end)remaining=Math.max(0,end-performance.now())
    const finished=!remaining&&end
    if(finished){end=0;status.textContent=word(el,'done')}
    const n=Math.ceil(remaining/1000)
    const minutes=String(Math.floor(n/60)).padStart(2,'0'), seconds=String(n%60).padStart(2,'0')
    const time=one(el,'[role=timer]')
    time.textContent=word(el,'time',{minutes,seconds},String(n))
    if(source)unfold(time,source,signal)
    meterMotion(meter,signal,remaining,total,!!end,resume,!!source)
    if(end)timer=window.setTimeout(()=>sync(false),(remaining%1000||1000)+6)
    const key=end?'pause':'play'
    if(toggle.dataset.icon!==key){
      if(toggle.dataset.icon)glyph(toggle,signal,key==='play'?'pause':'play',key)
      toggle.dataset.icon=key
      toggle.setAttribute('aria-label',word(el,key))
    }
    extend.disabled=total>=5999000
    if(finished)change(el,'done')
  }
  cmd(el,'play',signal,()=>{
    if(end){remaining=Math.max(0,end-performance.now());end=0}
    else{if(!remaining)remaining=total=base;end=performance.now()+remaining}
    status.textContent=''
    sync()
  })
  cmd(el,'reset',signal,()=>{
    remaining=total=base;end=0;status.textContent=''
    sync(true,one(el,'[data-cmd=reset]'))
  })
  cmd(el,'extend',signal,()=>{
    const extra=Math.min(10000,5999000-total)
    if(end)end+=extra
    remaining+=extra;total+=extra;status.textContent='';sync(true,extend)
  })
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
  watchPreferences(()=>{if(end)sync()},signal)
  sync()
}
function code(el:HTMLElement,signal:AbortSignal){
  const source=one(el,'code'), status=one(el,'[role=status]'), button=one(el,'[data-cmd=copy]')
  let timer=0, request=0
  function icon(done:boolean){
    if(done!==button.hasAttribute('data-done'))glyph(button,signal,done?'copy':'check',done?'check':'copy')
    button.toggleAttribute('data-done',done)
  }
  cmd(el,'copy',signal,async()=>{
    const id=++request
    clearTimeout(timer)
    try{
      await navigator.clipboard.writeText(source.textContent!)
      if(signal.aborted||id!==request)return
      icon(true)
      status.textContent=word(el,'copied')
      timer=window.setTimeout(()=>{icon(false);status.textContent=''},1550)
    }catch{
      if(signal.aborted||id!==request)return
      icon(false)
      const range=document.createRange()
      range.selectNodeContents(source)
      const selection=window.getSelection()
      selection?.removeAllRanges();selection?.addRange(range)
      status.textContent=word(el,'selected')
    }
    unfold(status,button,signal)
  })
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
}
export function bindCollection(root:HTMLElement,signal:AbortSignal,opts:CollectionBinding={}) {
  if(signal.aborted)return
  const nodes=root.matches('.vq-collection')?[root]:all(root,'.vq-collection')
  for(const el of nodes){
    if(active.has(el))continue
    active.add(el)
    signal.addEventListener('abort',()=>active.delete(el),{once:true})
    switch(el.dataset.collection){
      case 'badge':badge(el,signal);break
      case 'composer':compose(el,signal);break
      case 'timer':clock(el,signal);break
      case 'tree':tree(el,signal);break
      case 'tour':tour(el,signal);break
      case 'code':code(el,signal);break
      case 'sidebar':case 'timeline':menu(el,signal);break
      default:instrument(el,signal,opts,value=>change(el,value))
    }
  }
}
