import { feedback } from './motion.js'
import { reflow } from './reflow.js'
import { selectLens } from './selection.js'
import { cursor, morphLabel } from './ink.js'
import { word, type Copy } from '../shared/copy.js'
import { clicks, commit, esc, icon, isColor, output, panel, radio, type FieldOptions } from './model.js'

const star=icon('M12 2.2 15.2 8.5 22.2 9.5 17.1 14.5 18.3 21.6 12 18.2 5.7 21.6 6.9 14.5 1.8 9.5 8.8 8.5Z',30)
const eye=icon('M2 12Q12 -2 22 12Q12 26 2 12ZM15.5 12a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0')
const hide=icon('M3 3 21 21 M9.5 5.5Q16 3.5 22 12L19 15 M5.1 8Q3 10 2 12Q8 21 16 18 M9 9a4 4 0 0 0 6 6')
const plus=icon('M5 12H19 M12 5V19')
const cross=icon('M6 6 18 18 M18 6 6 18',15)
const pipette=icon('M14 3 21 10M16 5 19 2Q22 1 22 4L19 7M17 9 6 20 2 21 3 17 14 6M7 13H13')
export function basicMarkup(o:FieldOptions,formKey:string,copy:Copy) {
  const label=(key:string)=>esc(word(copy,key,{label:o.label},'{label}'))
  if(o.kind==='code'){
    const n=o.length ?? 6
    return `<div class="vf-code" dir="ltr">
      ${'<span aria-hidden="true"></span>'.repeat(n)}
      <input ${formKey} type="text" inputmode="numeric" autocomplete="one-time-code" aria-label="${esc(o.label)}" pattern="[0-9]{${n}}"></div>
      <output></output>`
  }
  if(o.kind==='tags') return `<div class="vf-tags"><div></div><div class="vf-tag-slot"><div class="vf-tag-editor">
    <input type="text" aria-label="${esc(o.label)}" autocomplete="off" maxlength="36" placeholder="${esc(word(copy,'add'))}">
    <button type="button" aria-label="${label('add')}">${plus}</button></div></div></div><output></output>`
  if(o.kind==='rating') return `<div class="vf-stars" dir="ltr" role="radiogroup" aria-label="${esc(o.label)}">
    ${[1,2,3,4,5].map(i=>radio(i-1,word(copy,'star',{count:i},'{count}'),star)).join('')}</div><output></output>`
  if(o.kind==='color') return `<div class="vf-pigments" role="radiogroup" aria-label="${esc(o.label)}">
    ${o.colors.map((v,i)=>radio(i,v,`<i style="background-color:${v}"></i>`)).join('')}</div>
    <div class="vf-mix">
    <label><span ${panel}>${pipette}</span><input type="color" aria-label="${label('custom')}"></label>
    <label ${panel}><i></i><input spellcheck="false" autocapitalize="characters" aria-label="${label('hex')}" maxlength="7" dir="ltr"></label>
    </div><output></output>`
  if(o.kind==='password') return `<div class="vf-password">
    <input type="password" autocomplete="new-password" ${formKey} aria-label="${esc(o.label)}" placeholder="${esc(word(copy,'placeholder'))}">
    <button type="button" aria-label="${label('show')}" aria-pressed="false">${eye}${hide}</button></div>
    <div class="vf-meter" role="meter" aria-label="${label('strength')}" aria-valuemin="0" aria-valuemax="4" aria-valuenow="0">
    ${'<i></i>'.repeat(4)}</div><output></output>`
  return undefined
}

export function code(root: HTMLElement, signal: AbortSignal, length:number) {
  const play=feedback(signal)
  const cells=root.querySelectorAll<HTMLElement>('.vf-code > span')
  const input=root.querySelector('input')!
  const point=cursor(input.parentElement!,signal)
  function sync() {
    const clean=(v:string)=>v.normalize('NFKC').replace(/[^0-9]/g,'').slice(0,length)
    const at=clean(input.value.slice(0,input.selectionStart ?? length)).length
    const value=clean(input.value)
    if(value!==input.value) {
      input.value=value
      input.setSelectionRange(at,at)
    }
    point(cells[Math.min(at,length-1)]!)
    cells.forEach((node,i)=>{
      const next=value[i] ?? ''
      if(node.textContent!==next){
        // Only the digit springs in. The cell remains the cursor's target
        // when a paste is interrupted by Backspace or a selection change.
        node.replaceChildren()
        if(next) {
          const glyph=document.createElement('b')
          glyph.textContent=next
          node.append(glyph)
          play(glyph,[{scale:'.91'},{scale:'1'}],187)
        }
      }
      node.toggleAttribute('data-caret',i===Math.min(at,length-1))
      node.toggleAttribute('data-highlight',i>=at && i<(input.selectionEnd ?? at))
    })
    output(root,word(root,value.length===length?'complete':'remaining',{count:length-value.length,length}))
  }
  for(const type of ['input','keyup','select','focus','compositionend']) {
    input.addEventListener(type,e=>{ if(!('isComposing' in e && e.isComposing)) sync() },{signal})
  }
  input.addEventListener('click',e=>{
    if(e.detail && input.selectionStart===input.selectionEnd) {
      const box=input.getBoundingClientRect()
      const i=Math.max(0,Math.min(length-1,Math.floor((e.clientX-box.left)*length/box.width)))
      input.setSelectionRange(i,i+1)
    }
    sync()
  },{signal})
  sync()
}

function tagButton(root:HTMLElement,s:string,index:number) {
  return `<button type="button" data-remove-tag="${index}" aria-label="${esc(word(root,'remove',{name:s},'{name}'))}">
    <span>${esc(s)}</span>${cross}</button>`
}

export function tags(root:HTMLElement,signal:AbortSignal,initial:readonly string[],limit:number) {
  const list=[...initial],input=root.querySelector('input')!
  const arrange=reflow(root,signal)
  const items=root.querySelector<HTMLElement>('.vf-tags > div')!
  const add=root.querySelector<HTMLButtonElement>('.vf-tag-editor button')!
  function sync(msg='',notify=true) {
    arrange(()=>{
      items.innerHTML=list.map((s,i)=>tagButton(root,s,i)).join('')
      output(root,word(root,msg||'count',{count:list.length,limit}))
    },notify)
    add.disabled=list.length>=limit
    input.placeholder=word(root,add.disabled?'full':'add')
    commit(root,JSON.stringify(list),notify)
  }
  function insert() {
    const parts=input.value.split(/[,，、\n]/).map(t=>t.trim()).filter(Boolean)
    const pending:string[]=[]
    let duplicate=false
    for(const t of parts) {
      if(list.includes(t)) duplicate=true
      else if(list.length<limit) list.push(t)
      else pending.push(t)
    }
    input.value=pending.join(word(root,'separator',{},','))
    sync(pending.length?'full':duplicate?'duplicate':'')
    input.focus()
  }
  input.addEventListener('keydown',e=>{
    if(e.isComposing) return
    if(['Enter',',','，'].includes(e.key)) {e.preventDefault();insert()}
    if(e.key==='Backspace' && !input.value && list.length){list.pop();sync()}
  },{signal})
  clicks(root,signal,b=>{
    if(b===add) return insert()
    const i=Number(b.dataset.removeTag)
    if(!Number.isInteger(i)) return
    const focus=b.matches(':focus-visible')
    list.splice(i,1)
    sync()
    const neighbor=items.querySelectorAll('button')[Math.min(i,list.length-1)]
    if(focus) (neighbor ?? input).focus()
    else input.focus({preventScroll:true})
  })
  sync('',false)
}

export function rating(root:HTMLElement,signal:AbortSignal,initial:number) {
  const play=feedback(signal)
  let score=initial
  const stars=Array.from(root.querySelectorAll('button'))
  function paint(n:number) {
    stars.forEach((b,i)=>b.toggleAttribute('data-gold',i<n))
  }
  function sync(notify=true) {
    paint(score)
    select(score-1,notify)
    output(root,word(root,score?'score':'empty',{count:score}))
    commit(root,score?String(score):'',notify)
  }
  clicks(root,signal,b=>{
    score=stars.indexOf(b)+1
    sync()
    play(b.querySelector('svg')!,[{scale:'.94'},{scale:'1.13',offset:.5},{scale:'1'}],222)
  })
  const row=root.querySelector<HTMLElement>('.vf-stars')!
  const select=selectLens(row,signal,true,b=>paint(b?stars.indexOf(b)+1:score))
  stars.forEach((b,i)=>b.addEventListener('pointerenter',e=>{
    if(e.pointerType==='mouse' && !e.buttons) paint(i+1)
  },{signal}))
  row.addEventListener('pointerleave',()=>{if(!row.hasAttribute('data-vf-scrub')) paint(score)},{signal})
  sync(false)
}

export function color(root:HTMLElement,signal:AbortSignal,initial:string,colors:readonly string[]) {
  const select=selectLens(root.querySelector<HTMLElement>('.vf-pigments')!,signal,true)
  const native=root.querySelector<HTMLInputElement>('input[type=color]')!
  const hex=root.querySelector<HTMLInputElement>('.vf-mix input:not([type=color])')!
  const swatches=Array.from(root.querySelectorAll('button'))
  const choice=(b:HTMLButtonElement)=>colors[Number(b.dataset.vfAt)]!.toLowerCase()
  let value=initial.toLowerCase()
  function preview(next:string,animate=true) {
    root.querySelector<HTMLElement>('.vf-mix i')!.style.backgroundColor=next
    select(swatches.findIndex(b=>choice(b)===next),animate)
    hex.setAttribute('aria-invalid','false')
    hex.value=next.toUpperCase()
    output(root,'')
  }
  function choose(next:string,notify=true) {
    value=next
    native.value=value
    preview(value,notify)
    commit(root,value,notify)
  }
  clicks(root,signal,b=>choose(choice(b)))
  native.addEventListener('input',()=>preview(native.value),{signal})
  native.addEventListener('change',()=>choose(native.value),{signal})
  function accept() {
    const s=hex.value.trim().toLowerCase()
    const next=s.startsWith('#')?s:'#'+s
    if(isColor(next)) choose(next)
    else {
      hex.setAttribute('aria-invalid','true')
      output(root,word(root,'invalid'))
    }
  }
  hex.addEventListener('change',accept,{signal})
  hex.addEventListener('keydown',e=>{
    if(e.key==='Enter' || e.key==='Escape'){
      e.preventDefault()
      if(e.key==='Enter') accept()
      else choose(value)
    }
  },{signal})
  choose(value,false)
}

export function password(root:HTMLElement,signal:AbortSignal) {
  const input=root.querySelector('input')!
  const toggle=root.querySelector('button')!
  const bar=root.querySelector<HTMLElement>('.vf-meter')!
  const strength=morphLabel(root.querySelector('output')!,signal)
  function reveal(on:boolean) {
    toggle.setAttribute('aria-pressed',String(on))
    const {selectionStart:start,selectionEnd:end,selectionDirection:dir}=input
    input.type=on?'text':'password'
    void input.offsetWidth
    if(start!==null && end!==null) input.setSelectionRange(start,end,dir??'none')
  }
  function sync() {
    // Only the four-level estimate leaves the input. The value is never copied to attributes.
    const s=input.value,n=Array.from(s).length
    const kinds=[/[a-z]/,/[A-Z]/,/[0-9]/,/[^a-zA-Z0-9]/].filter(re=>re.test(s)).length
    let level=n?1:0
    if(n>=8 && kinds>=2) level=2
    if(n>=12 && kinds>=3) level=3
    if(n>=16 && kinds>=3) level=4
    const phrase=word(root,'level'+level,{level})
    bar.setAttribute('aria-valuenow',String(level))
    if(phrase) bar.setAttribute('aria-valuetext',phrase)
    else bar.removeAttribute('aria-valuetext')
    bar.querySelectorAll('i').forEach((dot,i)=>dot.toggleAttribute('data-filled',i<level))
    strength(phrase)
  }
  reveal(false)
  input.addEventListener('input',sync,{signal})
  toggle.addEventListener('pointerdown',e=>{if(e.isPrimary&&!e.button&&input.matches(':focus')) e.preventDefault()},{signal})
  toggle.addEventListener('click',()=>{if(!input.disabled)reveal(input.type==='password')},{signal})
  signal.addEventListener('abort',()=>reveal(false),{once:true})
  sync()
}
