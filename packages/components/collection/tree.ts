import { stackRows } from '../shared/stack-rows.js'
import { word } from '../shared/copy.js'
import { select } from './motion.js'
import { unfold } from './handoff.js'

const one = (el:HTMLElement,sel:string) => el.querySelector<HTMLElement>(sel)!
const all = (el:HTMLElement,sel:string) => Array.from(el.querySelectorAll<HTMLElement>(sel))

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
function keyboard(el:HTMLElement,rows:()=>HTMLElement[],signal:AbortSignal) {
  const search=el.querySelector('input')!, clear=one(el,'[data-clear-search]')
  clear.addEventListener('click',()=>{
    search.value=''
    search.dispatchEvent(new Event('input',{bubbles:true}))
    search.focus()
  },{signal})
  el.addEventListener('keydown',e=>{
    if(e.isComposing||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
    if(e.key==='Escape'&&search.value){
      e.preventDefault()
      clear.click()
      return
    }
    if(!(e.target instanceof HTMLElement)||e.target===clear)return
    const row=e.target, list=rows(), i=list.indexOf(row)
    if(row===search){
      if(!['ArrowDown','Enter'].includes(e.key))return
      const hit=list.find(r=>r.matches('button'))??list[0]
      if(!hit)return
      e.preventDefault()
      if(e.key==='Enter')hit.click()
      else hit.focus()
    }else if(i!==-1){
      const folder=row.closest('details')!, header=one(folder,'summary')
      const forward=e.key===(getComputedStyle(row).direction==='rtl'?'ArrowLeft':'ArrowRight')
      if(e.key==='ArrowDown')list[i+1]?.focus()
      else if(e.key==='ArrowUp')(list[i-1]??search).focus()
      else if(e.key==='Home')list[0]?.focus()
      else if(e.key==='End')list[list.length-1]?.focus()
      else if(forward&&row===header){
        if(!folder.open)header.click()
        else one(folder,'button:not([hidden])').focus()
      }else if(!forward&&['ArrowLeft','ArrowRight'].includes(e.key)){
        if(row!==header)header.focus()
        else if(folder.open)header.click()
      }else return
      e.preventDefault()
    }
  },{signal})
}
export function tree(el:HTMLElement,signal:AbortSignal,change:(value:string)=>void) {
  const search=el.querySelector('input')!, output=one(el,'output')
  const nodes=Array.from(el.querySelectorAll('details')), buttons=all(el,'.vc-directory button')
  let expanded:Set<HTMLDetailsElement>|undefined, selection=output.textContent!, scroll=0
  const directory=one(el,'.vc-directory')
  const visible=()=>all(directory,'details:not([hidden]) > summary,details[open]:not([hidden]) > button:not([hidden])')
  const arrange=stackRows(directory,visible,signal)
  for(const b of buttons)b.addEventListener('click',()=>{
    const changed=select(buttons,buttons.indexOf(b),signal)
    const parent=b.closest('details')!.querySelector('summary')!.textContent!, item=b.textContent!
    output.textContent=selection=word(el,'path',{parent,item},item)
    if(changed)unfold(output,b,signal)
    change(selection)
  },{signal})
  function filter(){
    directory.setAttribute('data-filter','')
    const query=search.value.trim().toLowerCase()
    one(el,'[data-clear-search]').hidden=!search.value
    if(query&&!expanded){
      expanded=new Set(nodes.filter(n=>n.open))
      scroll=directory.scrollTop
    }
    for(const node of nodes){
      const whole=node.querySelector('summary')!.textContent!.toLowerCase().includes(query)
      for(const b of all(node,'button'))b.hidden=!whole&&!b.textContent!.toLowerCase().includes(query)
      node.hidden=!node.querySelector('button:not([hidden])')
      if(query)node.open=!node.hidden
      else if(expanded)node.open=expanded.has(node)
    }
    if(!query&&expanded){directory.scrollTop=scroll;expanded=undefined}
    output.textContent=nodes.every(n=>n.hidden)?word(el,'empty'):selection
  }
  directory.addEventListener('click',e=>{
    const folder=e.target instanceof Element&&e.target.closest('summary')?.parentElement
    if(!(folder instanceof HTMLDetailsElement))return
    directory.removeAttribute('data-filter')
    if(!folder.open)folder.addEventListener('toggle',()=>revealFolder(directory,folder,signal),{once:true,signal})
  },{signal})
  search.addEventListener('input',()=>arrange.layout(filter),{signal})
  keyboard(el,visible,signal)
}
