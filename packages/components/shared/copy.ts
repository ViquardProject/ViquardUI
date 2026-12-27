import { escape } from '../../core/markup.js'

/** Local to a component instance. Plain text only, including substitutions. */
export type Copy = Readonly<Record<string,string>>
export type Values = Readonly<Record<string,string|number>>
const cache=new WeakMap<Element,{raw:string,values:Copy}>()

export function copyAttr(copy:Copy) {
  return 'data-vq-copy="' + escape(JSON.stringify(copy)) + '"'
}

function fromElement(node:Element):Copy {
  const el=node.closest('[data-vq-copy]')
  if(!el)return {}
  const raw=el.getAttribute('data-vq-copy')||'{}'
  const previous=cache.get(el)
  if(previous?.raw===raw)return previous.values
  try {
    const values:Copy=JSON.parse(raw)??{}
    cache.set(el,{raw,values})
    return values
  } catch { return {} }
}

export function word(source:Copy|Element,key:string,vars:Values={},fallback='') {
  const words=typeof Element!=='undefined' && source instanceof Element ? fromElement(source) : source as Copy
  const value=Object.hasOwn(words,key) && typeof words[key]==='string' ? words[key]! : fallback
  return value.replace(/\{([a-zA-Z0-9_]+)\}/g,(_,name:string)=>Object.hasOwn(vars,name) ? String(vars[name]) : '')
}
