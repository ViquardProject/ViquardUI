import { placeholders, type Design, type Words } from '../../packages/tokens/config.js'
import { anchorMorph } from '../../packages/dom/morph.js'
import type { Demo } from './types.js'
import { surface } from '../../packages/dom/surface.js'
import { dismissModal, modalExit, travel } from '../../packages/dom/presence.js'
import { icon } from './icons.js'

// Only visit the host's authored copy. Keys, colour values, names of controls,
// URLs, form data, opaque values and all live input (including OTPs) stay out.
type Translate = (original:string)=>string
const readable=/[\p{L}]/u
function remap(value:unknown,t:Translate,key=''):unknown {
  if (Array.isArray(value)) return value.map(entry=>remap(entry,t,key))
  if (value && typeof value==='object') {
    const mapped=key==='regions'||key==='cities'
    const pairs=Object.entries(value).map(([name,v])=>[mapped ? t(name) : name,remap(v,t,key==='regions'?'cities':name)])
    if(mapped && Object.keys(Object.fromEntries(pairs)).length!==pairs.length) throw new RangeError('Duplicate entry')
    return Object.fromEntries(pairs)
  }
  if (typeof value!=='string' || !readable.test(value) || value.startsWith('#') || value.startsWith('data:')) return value
  if (['image','icon','kind','value','url','href','type','id','format','shortcut'].includes(key)) return value
  if (key==='name' && /^C\d+$/.test(value)) return value
  return key==='note' ? value.split('|').map(t).join('|') : t(value)
}

/** Keep example data in the application. Re-run the actual public factory
 * so dynamic labels and aria names are rebuilt with the same vocabulary. */
export function authored<T>(options:T,copy:Readonly<Record<string,string>>,
  render:(o:T,c:Readonly<Record<string,string>>)=>string) {
  return {
    html:render(options,copy),
    translate:(t:Translate)=>render(remap(options,t) as T,remap(copy,t) as Record<string,string>)
  }
}

// Static examples use text nodes and a strict allowlist of text attributes.
// No token replacement in HTML, SVG, selectors, URLs or event handlers.
function template(demo:Demo,t:Translate) {
  const temp=document.createElement('template')
  temp.innerHTML=demo.translate ? demo.translate(t) : demo.html
  if (demo.translate) return temp.content
  const walk=document.createTreeWalker(temp.content,NodeFilter.SHOW_TEXT)
  for(let n=walk.nextNode();n;n=walk.nextNode()) {
    const value=n.textContent || '', label=value.trim()
    if (!readable.test(label) || n.parentElement?.closest('svg,output,style,script,textarea,[data-private],code')) continue
    n.textContent=value.replace(label,()=>t(label))
  }
  const names = ['placeholder','aria-label','data-vq-tip','aria-description','alt','data-expand']
  const colorNames = [...names,'data-preset','data-hex']
  for (const el of temp.content.querySelectorAll<HTMLElement>('*:not(svg *)')) {
    for (const name of el.matches('.vq-color-field input[type=color]') ? colorNames : names) {
      const value=el.getAttribute(name)
      if (value && readable.test(value)) el.setAttribute(name,t(value))
    }
    if (el.dataset.vqCopy) el.dataset.vqCopy=JSON.stringify(remap(JSON.parse(el.dataset.vqCopy),t))
    if(el.matches('.vq-adjust-slot input[type=radio]')) {
      el.setAttribute('value',el.nextElementSibling!.textContent!)
    }
  }
  return temp.content
}

function dialog(title:string) {
  const modal=document.createElement('dialog')
  modal.className='lab-copy vq-crystal'
  modal.dataset.private=''
  modal.setAttribute('aria-labelledby','lab-copy-heading')
  modal.innerHTML=`<form><header>
    <button type="button" class="vq-action" data-dismiss aria-label="关闭">${icon('x',19)}</button>
    <h2 id="lab-copy-heading"></h2>
    <button class="vq-action" type="submit">完成</button></header>
    <div class="lab-copy-items"></div>
    <footer><button type="button" class="vq-action" data-default>恢复原文</button>
    <output role="status"></output></footer></form>`
  modal.querySelector('h2')!.textContent=title
  return modal
}

function formFields(modal:HTMLDialogElement,words:Map<string,string>,saved:Map<string,string>,code:boolean) {
  const host=modal.querySelector('.lab-copy-items')!
  const fields=new Map<string,HTMLInputElement|HTMLTextAreaElement>()
  for(const [key,original] of words) {
    const label=document.createElement('label')
    const text=document.createElement('span')
    const multi=key.includes('\n')
    text.textContent=multi ? (code ? '代码' : key.split('\n')[0] || '正文') : key || '附注'
    label.append(text)
    const field=multi ? document.createElement('textarea') : document.createElement('input')
    field.className='vq-field'
    if (field instanceof HTMLInputElement) field.type='text'
    else field.rows=5
    field.autocomplete='off'
    field.required=!!key
    field.maxLength=Math.max(multi ? 8192 : 100,original.length)
    field.value=saved.get(key) ?? original
    field.placeholder=key || '选填'
    label.append(field)
    host.append(label)
    fields.set(key,field)
  }
  modal.querySelector('[data-default]')!.addEventListener('click',()=>{
    for (const [key,field] of fields) field.value=key
  })
  return fields
}

function edit(demo:Demo,trigger:HTMLElement,saved:Map<string,string>,apply:(values:Map<string,string>,body:DocumentFragment)=>void,
  signal:AbortSignal,labels:Words) {
  const modal=dialog(demo.title)
  const words=new Map<string,string>()
  template(demo,s=>{if (s.trim()) words.set(s,s);return s})
  for(const value of Object.values(labels)) words.set(value,value)
  words.set('','')
  const fields=formFields(modal,words,saved,demo.id === 'C70')
  const scope=new AbortController()
  modalExit(modal,scope.signal)
  const stop=()=>{scope.abort();modal.remove()}
  signal.addEventListener('abort',stop,{once:true,signal:scope.signal})
  modal.querySelector('[data-dismiss]')!.addEventListener('click',()=>dismissModal(modal))
  modal.addEventListener('close',()=>{
    stop()
    if(trigger.isConnected) trigger.focus({preventScroll:true})
  })
  modal.querySelector('form')!.addEventListener('submit',e=>{
    e.preventDefault()
    if(modal.hasAttribute('data-leaving'))return
    const changed=new Map<string,string>()
    const tokens=placeholders
    for (const [key,field] of fields) {
      if ((key && !field.value.trim()) || (key && tokens(key)!==tokens(field.value)) || demo.id==='C65' && field.value.includes('|')) {
        modal.querySelector('output')!.textContent=tokens(key) ? '请保留 '+tokens(key) : '请检查输入'
        field.focus()
        return
      }
      if (field.value!==key) changed.set(key,field.value)
    }
    let body:DocumentFragment
    try {body=template(demo,s=>changed.get(s) ?? s)}
    catch {
      modal.querySelector('output')!.textContent='请检查重复或空白选项'
      return
    }
    apply(changed,body)
    dismissModal(modal)
  })
  document.getElementById('lab-main')!.append(modal)
  anchorMorph(modal,trigger)
  modal.showModal()
  surface(modal)
  travel(modal,'panel',true)
}

export function copyEdit(active:()=>Demo,card:HTMLElement,signal:AbortSignal,mount:(body:DocumentFragment)=>void,
  base:Demo,design:Design,labels:Words) {
  const trigger=card.querySelector<HTMLElement>('.lab-write')!
  const caption=card.querySelector<HTMLElement>('.lab-caption')!
  const bucket=(demo:Demo)=>demo===base ? 'copy' : 'variant'
  const saved=(demo:Demo)=>new Map(Object.entries(design.components?.[base.id]?.[bucket(demo)] ?? {}))
  function display(words?:Map<string,string>) {
    card.toggleAttribute('data-personal',!!words?.size)
    caption.textContent=words?.get('') || ''
    caption.hidden=!caption.textContent
  }
  trigger.addEventListener('click',()=>{
    const demo=active()
    edit(demo,trigger,saved(demo),(next,body)=>{
      if (demo!==active()) return
      const item={...design.components?.[base.id]}
      if(next.size) item[bucket(demo)]=Object.fromEntries(next)
      else delete item[bucket(demo)]
      design.components={...design.components,[base.id]:item}
      display(next)
      mount(body)
      card.dispatchEvent(new Event('vq-surface-change',{bubbles:true}))
    },signal,demo===base ? {} : labels)
  },{signal})
  return (demo:Demo)=>{
    const words=saved(demo)
    display(words)
    return words?.size ? template(demo,s=>words.get(s) ?? s) : undefined
  }
}
