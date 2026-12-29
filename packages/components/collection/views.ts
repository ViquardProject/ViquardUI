import { copyAttr, word, type Copy } from '../shared/copy.js'
import { escape as esc } from '../../core/markup.js'

export interface Entry { label:string; note?:string }
type Group = {kind:'sidebar'|'timeline'|'tree'|'tour'; items:readonly Entry[]}
export type CollectionOptions =
 | Group
 | {kind:'badge'; count:number}
 | {kind:'composer'; placeholder:string; initial:string}
 | {kind:'dial'; label:string; value:number}
 | {kind:'chart'; label:string; values:readonly number[]; labels:readonly string[]}
 | {kind:'timer'; seconds:number}
 | {kind:'code'; language:string; text:string}
 | {kind:'compare'; before:string; after:string; position?:number}

const paths = {
 rail:'M4 3h16q2 0 2 2v14q0 2-2 2H4q-2 0-2-2V5q0-2 2-2Zm5 0v18M5 7h1m-1 4h1',
 folder:'M3 7V4h6l2 3h10v13H3zm0 3h18', box:'M4 4h16l2 10v6H2v-6zm-2 10h6l1 3h6l1-3h6',
 star:'m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z',
 bell:'M4 17h16c-3-4-1-8-3-11a6 6 0 0 0-10 0c-2 3 0 7-3 11Zm6 3q2 3 4 0M12 2v1',
 send:'M12 20V4m-7 7 7-7 7 7',
 copy:'M8 8h12v13H8zM4 16V3h11',
 play:'M6 3l14 9-14 9z',pause:'M8 4v16m8-16v16',
 reset:'M4 9a8.5 8.5 0 1 1 1 9M4 3v6h6',
 check:'m4 13 5 5L20 6',chevron:'m9 6 6 6-6 6',compare:'m7 7-5 5 5 5m10-10 5 5-5 5M12 3v18',
 file:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zM15 15l6 6',close:'M6 6l12 12M6 18 18 6'
}
export function symbol(key:keyof typeof paths,n=18) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" width="${n}" height="${n}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85"><path d="${paths[key]}"/></svg>`
}
const plate='class="vq-crystal" data-glass="panel"'
function button(key:string,label:string,inner=esc(label),accent=false) {
  const hint=inner===esc(label)?'':` data-vq-tip="${esc(label)}"`
  return `<button type="button" class="vq-crystal" data-glass="${accent?'accent':'control'}" data-cmd="${key}" aria-label="${esc(label)}"${hint}>${inner}</button>`
}
const marker = '<b class="vq-crystal vc-selection" aria-hidden="true"></b>'
function menu(entries:readonly Entry[],kind:Group['kind']) {
  return entries.map(({label,note},i)=>{
    const icon=kind==='sidebar' ? symbol((['box','star','folder'] as const)[i%3]!) : kind==='timeline'?'<i></i>':''
    const message=kind==='tour'?'':` data-note="${esc(note??'')}"`
    return `<button type="button" data-item="${i}" aria-pressed="${!i && kind!=='tour'}"${message}>${marker}${icon}<span>${esc(label)}</span></button>`
  }).join('')
}
function lists({kind,items}:Group,copy:Copy) {
  const label=(key:string)=>word(copy,key)
  if(!items.length)throw new RangeError('Provide at least one entry')
  const first=items[0]!
  if(kind==='sidebar') return `<div class="vc-work"><nav ${plate} aria-label="${esc(label('navigation'))}">
    ${button('fold',label('collapse'),symbol('rail'))}${menu(items,kind)}</nav>
    <section aria-live="polite"><strong>${esc(first.label)}</strong><p dir="auto">${esc(first.note??'')}</p></section></div>`
  if(kind==='timeline') return `<div class="vc-steps">${menu(items,kind)}</div><output ${plate} dir="auto">${esc(first.note??'')}</output>`
  if(kind==='tour') return `<div class="vc-guide">${menu(items,kind)}</div>
    <div class="vq-crystal vc-guide-panel" data-glass="panel" hidden>
      <div class="vc-explain" hidden><small></small>
        <div class="vc-notes" aria-live="polite" aria-atomic="true">
          ${items.map(({note})=>`<p dir="auto" aria-hidden="true">${esc(note??'')}</p>`).join('')}
        </div>
      </div>
    </div>
    <div class="vc-guide-actions">${button('previous',word(copy,'previous',{},label('start')),symbol('chevron',17))}
      ${button('advance',label('start'),undefined,true)}${button('end',label('skip'))}</div>`
  const find=esc(label('search'))
  const clear=esc(word(copy,'clear',{},label('search')))
  return `<div ${plate}><div class="vc-search">${symbol('search',17)}
    <input type="search" placeholder="${find}" aria-label="${find}" autocomplete="off">
    <button type="button" data-clear-search aria-label="${clear}" data-vq-tip="${clear}" hidden>${symbol('close',16)}</button>
    </div><div class="vc-directory">${items.map(({label,note},i)=>
    `<details class="vq-crystal" data-glass="row" ${i?'':'open'}><summary>${symbol('chevron',15)}${esc(label)}</summary>${(note||label).split('|').map(n=>`<button type="button" data-item="" aria-pressed="false">${marker}${symbol('file',16)}<span>${esc(n.trim())}</span></button>`).join('')}</details>`).join('')}</div></div>
    <output>${esc(label('unselected'))}</output>`
}
function chart(o:Extract<CollectionOptions,{kind:'chart'}>,copy:Copy) {
  const {labels,values}=o
  if(values.length<2 || labels.length!==values.length || !values.every(Number.isFinite)) throw new RangeError('Invalid series')
  const a=Math.min(...values), h=Math.max(...values)-a
  if(!Number.isFinite(h))throw new RangeError('Invalid chart scale')
  const p=values.map((v,i)=>[i*300/(values.length-1),h?70-55*((v-a)/h):42])
  const points=p.map(q=>q.join(',')).join(' ')
  const k=values.length-1
  return `<div ${plate}><header><span>${esc(o.label)}</span><output>${esc(word(copy,'point',{label:labels[k]!,value:values[k]!},String(values[k])))}</output></header>
    <div class="vc-plot"><svg viewBox="0 0 300 84" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="0,84 ${points} 300,84" fill="currentColor" opacity=".11"/>
      <polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg><i class="vq-crystal" data-glass="control" aria-hidden="true" style="left:100%;top:${p[k]![1]!/84*100}%"><b></b></i>
    <input type="range" aria-label="${esc(o.label)}" min="0" max="${k}" value="${k}"></div>
    <div class="vc-years">${labels.map((t,i)=>`<span style="left:${100*i/k}%" data-y="${p[i]![1]!/84*100}" data-val="${values[i]}">${esc(t)}</span>`).join('')}</div></div>`
}
function number(n:number,max=100) {
  if(!Number.isSafeInteger(n)||n<0||n>max) throw new RangeError('Out of range')
  return n
}

function content(o:CollectionOptions,copy:Copy) {
  const label=(key:string)=>word(copy,key)
  switch(o.kind){
    case 'badge':return `<div class="vc-badge"><div class="vq-crystal" data-glass="control">${symbol('bell',30)}<output class="vq-crystal" data-glass="accent" aria-label="${esc(label('unread'))}" ${o.count?'':'hidden'}>${number(o.count,999)}</output></div></div>
      <div>${button('add',label('add'))}${button('read',label('read'))}</div><span role="status"></span>`
    case 'composer':return `<div class="vc-thread" role="log" aria-label="${esc(label('log'))}"><p dir="auto" class="vq-crystal" data-glass="control">${esc(o.initial)}</p></div>
      <div class="vq-crystal vc-compose" data-glass="panel"><input dir="auto" maxlength="160" aria-label="${esc(word(copy,'message',{},o.placeholder))}" placeholder="${esc(o.placeholder)}">
      <small hidden aria-live="polite"></small>${button('send',label('send'),symbol('send'),true)}</div>`
    case 'dial':return `<div class="vc-wheel" data-vq-shell style="--angle:${number(o.value)*2.7-135}deg"><div ${plate}></div><i></i>
      <div class="vc-reading" dir="ltr"><output>${o.value}</output><small aria-hidden="true">${esc(word(copy,'unit'))}</small></div>
      <input aria-label="${esc(o.label)}" type="range" min="0" max="100" value="${o.value}"></div><span>${esc(o.label)}</span>`
    case 'chart':return chart(o,copy)
    case 'timer':return `<div class="vc-clock vq-crystal" data-glass="panel" data-seconds="${number(o.seconds,5999)}">
      <div role="timer"></div><div class="vc-meter"><i></i></div>
      <footer>${button('reset',label('reset'),symbol('reset'))}${button('play',label('play'),symbol('play'),true)}${button('extend',label('extend'),esc(label('increment')))}</footer><span role="status"></span></div>`
    case 'code':return `<div ${plate}><header><span>${esc(o.language)}</span>${button('copy',label('copyLabel'),symbol('copy',15)+`<span>${esc(label('copy'))}</span>`)}</header>
      <pre tabindex="0" dir="ltr" aria-label="${esc(word(copy,'code',{},o.language))}"><code>${esc(o.text)}</code></pre><span role="status"></span></div>`
    case 'compare':return `<div class="vc-compare" data-vq-shell style="--cut:${number(o.position??52)}%">
      <img alt="" draggable="false"><img alt="" draggable="false">
      <span>${esc(o.before)}</span><span>${esc(o.after)}</span>
      <i class="vq-crystal" data-glass="control">${symbol('compare',20)}</i>
      <input type="range" min="0" max="100" aria-label="${esc(label('position'))}" value="${o.position??52}"></div>`
    default:return lists(o,copy)
  }
}
export function collectionMarkup(options:CollectionOptions,copy:Copy={}) {
  return `<div class="vq-collection" data-collection="${esc(options.kind)}" ${copyAttr(copy)}>${content(options,copy)}</div>`
}
