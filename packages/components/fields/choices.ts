import { contentMotion } from '../../dom/transitions.js'
import { rowChange, morphLabel } from './ink.js'
import { reflow } from './reflow.js'
import { selectLens } from './selection.js'
import { word, type Copy } from '../shared/copy.js'
import { commit, esc, icon, output, radio, clicks, type VisitDay, type Regions,
  type Member, type FieldOptions } from './model.js'

const check=icon('M4 12 9.2 17.2 20 6',15)
const right=icon('M4 12H20M13.5 5.5 20 12 13.5 18.5',16)
const left=icon('M20 12H4 M10.5 5.5 4 12 10.5 18.5',16)
function side(label:string,selected:boolean,all:string) {
  return `<section class="vf-column" aria-label="${label}"><div><strong>${label}</strong>
    <button type="button" aria-label="${all}" data-vq-tip="${all}" data-vf-side="${Number(selected)}">${selected?left:right}</button>
    </div><div class="vf-list"></div></section>`
}
function memberTiles(people:readonly Member[]) {
  return people.map((m,i)=>{
    const initial=Array.from(m.name.trim())[0]!
    return radio(i,m.name,`<span aria-hidden="true">${esc(initial)}</span>`)
  }).join('')
}

export function choicesMarkup(o:FieldOptions,copy:Copy) {
  const label=(key:string)=>esc(word(copy,key,{label:o.label},'{label}'))
  const clear=esc(word(copy,'clear')) || icon('M6 6 18 18 M18 6 6 18')
  if(o.kind==='filters') return `<div class="vf-options">
    ${o.items.map((s,i)=>`<button type="button" data-vf-at="${i}" aria-pressed="false">${check}${esc(s)}</button>`).join('')}
    </div><div class="vf-total"><output></output><button type="button" data-clear-filters aria-label="${label('clear')}">${clear}</button></div>`
  if(o.kind==='transfer') return `<div class="vf-transfer">${side(label('options'),false,label('addAll'))}${side(label('selected'),true,label('removeAll'))}</div><output></output>`
  if(o.kind==='members') return `<div class="vf-people" role="radiogroup" aria-label="${esc(o.label)}">
    ${memberTiles(o.members)}</div><div class="vf-contact">
    <button type="button" aria-label="${label('previous')}">${left}</button><output></output>
    <button type="button" aria-label="${label('next')}">${right}</button></div>`
  if(o.kind==='slots') return `<div class="vf-days" role="radiogroup" aria-label="${label('day')}">
    ${o.days.map((d,i)=>radio(i,d.day)).join('')}</div>
    <div class="vf-times" role="radiogroup" aria-label="${label('time')}"></div><output></output>`
  if(o.kind==='address') return `<div class="vf-address">
    ${['region','city','district'].map(k=>`<div role="radiogroup" aria-label="${label(k)}"></div>`).join('')}</div><output></output>`
  return undefined
}

export function filters(root:HTMLElement,signal:AbortSignal,items:readonly string[],selected:readonly string[]) {
  const values=new Set(selected)
  const count=morphLabel(root.querySelector('output')!,signal)
  const options=root.querySelectorAll<HTMLButtonElement>('.vf-options button')
  const clear=root.querySelector<HTMLButtonElement>('[data-clear-filters]')!
  function update(notify=true) {
    options.forEach((b,i)=>b.setAttribute('aria-pressed',String(values.has(items[i]!))))
    clear.disabled=!values.size
    count(word(root,values.size?'count':'empty',{count:values.size}))
    commit(root,JSON.stringify(items.filter(s=>values.has(s))),notify)
  }
  clicks(root,signal,b=>{
    if(b===clear) {values.clear();options[0]!.focus({preventScroll:true})}
    else {
      const s=items[Number(b.dataset.vfAt)]!
      if(values.has(s)) values.delete(s)
      else values.add(s)
    }
    update()
  })
  update(false)
}

// Resolve focus and scrolling before measuring the destination of a moving row.
function revealRow(side:HTMLElement,index:number,keyboard:boolean) {
  const single=Number.isInteger(index)
  const selector=single ? `[data-vf-at="${index}"]` : '[data-vf-side]'
  const target=side.querySelector<HTMLButtonElement>(selector)!
  if(single){
    const list=target.parentElement!,row=target.getBoundingClientRect(),port=list.getBoundingClientRect()
    if(row.top<port.top+4)list.scrollTop+=row.top-port.top-4
    else if(row.bottom>port.bottom-4)list.scrollTop+=row.bottom-port.bottom+4
  }
  if(keyboard)target.focus({preventScroll:true})
}

export function transfer(root:HTMLElement,signal:AbortSignal,items:readonly string[],selected:readonly string[]) {
  const values=new Set(selected)
  const arrange=reflow(root,signal)
  const sides=root.querySelectorAll<HTMLElement>('.vf-column')
  function sync(notify=true,index=NaN,keyboard=false,toLeft=false){
    arrange(()=>sides.forEach((side,i)=>{
      const labels=items.map((s,n)=>{
        if(values.has(s)!==Boolean(i)) return ''
        const title=word(root,i?'remove':'add',{name:s},'{name}')
        return `<button type="button" data-vf-at="${n}" aria-label="${esc(title)}">
          ${i?left:''}<span>${esc(s)}</span>${i?'':right}</button>`
      }).join('')
      side.querySelector('button')!.disabled=!labels
      side.querySelector('.vf-list')!.innerHTML=labels||`<span>${esc(word(root,'empty'))}</span>`
      if(notify&&i===(toLeft?0:1))revealRow(side,index,keyboard)
    }),notify)
    output(root,word(root,'count',{count:values.size,total:items.length}))
    commit(root,JSON.stringify(items.filter(i=>values.has(i))),notify)
  }
  clicks(root,signal,b=>{
    const index=Number(b.dataset.vfAt)
    const toLeft=b.closest('.vf-column')===sides[1]
    if(Number.isInteger(index)){
      const k=items[index]!
      if(toLeft) values.delete(k)
      else values.add(k)
    } else if(toLeft) values.clear()
    else items.forEach(k=>values.add(k))
    sync(true,index,b.matches(':focus-visible'),toLeft)
  })
  sync(false)
}

export function members(root:HTMLElement,signal:AbortSignal,people:readonly Member[]) {
  let active=0
  const names=root.querySelector<HTMLElement>('.vf-people')!
  const select=selectLens(names,signal,true)
  const change=contentMotion(signal)
  const [previous,next]=Array.from(root.querySelectorAll<HTMLButtonElement>('.vf-contact button'))
  function sync(notify=true){
    const m=people[active]!
    select(active,notify)
    const result=root.querySelector('output')!
    result.innerHTML=`<strong>${esc(m.name)}</strong><span>${esc(m.role)}</span>`
    commit(root,m.name,notify)
  }
  clicks(root,signal,b=>{
    const from=active
    if(b===previous || b===next) active=(active+(b===next?1:-1)+people.length)%people.length
    else active=Number(b.dataset.vfAt)
    sync()
    if(active!==from) change(root.querySelector('output')!,b===previous?-1:b===next?1:active-from,9)
  })
  sync(false)
}

export function slots(root:HTMLElement,signal:AbortSignal,days:readonly VisitDay[]) {
  let day=0,time=-1
  const dates=root.querySelector<HTMLElement>('.vf-days')!
  const times=root.querySelector<HTMLElement>('.vf-times')!
  const selectDay=selectLens(dates,signal,true)
  const selectTime=selectLens(times,signal)
  const change=rowChange(signal)
  function renderTimes(delta=0) {
    const current=days[day]!
    const previous=times.querySelector('[aria-checked=true]')?.textContent
    time=previous && !current.unavailable?.includes(previous) ? current.times.indexOf(previous) : -1
    selectTime(time,!!delta,()=>change(times,()=>{
      times.innerHTML=current.times.map((s,i)=>radio(i,s,`<span>${esc(s)}</span>`,current.unavailable?.includes(s))).join('')
    },delta))
    selectDay(day,!!delta)
  }
  function sync(notify=true) {
    const current=days[day]!
    const status=times.querySelector('button:enabled')?'pending':'full'
    const value=time<0?'':current.day+' '+current.times[time]
    output(root,word(root,value?'selected':status,{value}))
    root.toggleAttribute('data-vf-full',status==='full')
    commit(root,value,notify)
  }
  clicks(root,signal,b=>{
    if(dates.contains(b)){
      const next=Number(b.dataset.vfAt)
      if(day===next) return selectDay(day)
      const delta=next-day
      day=next
      renderTimes(delta)
    } else {
      time=Number(b.dataset.vfAt)
      selectTime(time)
    }
    sync()
  })
  times.replaceChildren()
  renderTimes()
  sync(false)
}

export function address(root:HTMLElement,signal:AbortSignal,regions:Regions) {
  const columns=Array.from(root.querySelectorAll<HTMLElement>('[role=radiogroup]'))
  const active=[0,0,0]
  const selectors=columns.map(column=>selectLens(column,signal))
  const change=rowChange(signal)
  function sync(start:number,notify=true) {
    const states=Object.keys(regions)
    const province=states[active[0]!]!
    const cities=Object.keys(regions[province]!)
    const city=cities[active[1]!]!
    const districts=regions[province]![city]!
    const result=[province,city,districts[active[2]!]!]
    const all=[states,cities,districts]
    columns.forEach((column,i)=>{
      const replace=()=>change(column,()=>{
        column.innerHTML=all[i]!.map((name,j)=>radio(j,name,`<span>${esc(name)}</span>`)).join('')
        column.scrollTop=0
      },Number(notify),i-start)
      selectors[i]!(active[i]!,notify,i>=start?replace:undefined)
    })
    output(root,result.join(word(root,'separator',{},' ')))
    commit(root,JSON.stringify(result),notify)
  }
  clicks(root,signal,b=>{
    const column=columns.indexOf(b.parentElement!)
    if(column<0 || active[column]===Number(b.dataset.vfAt)) return
    active[column]=Number(b.dataset.vfAt)
    active.fill(0,column+1)
    sync(column+1)
  })
  sync(0,false)
}
