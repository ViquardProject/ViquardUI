import { parseDesign,resolveTokens, type Design, type Scope } from '../tokens/config.js'
import { tab,dock } from '../tokens/geometry.js'
import { preferences,watchSystem } from './preferences.js'
export { parseDesign,resolveTokens }
export type { Design, DesignTokens, ComponentDesign, Words, Scope } from '../tokens/config.js'

const owners=new WeakMap<HTMLElement,()=>void>()
type Original = [string,string]
function apply(node:HTMLElement) {
  const saved=new Map<string,Original>(), style=node.style
  function restore(name:string) {
    const value=saved.get(name)!
    if(value[0]) style.setProperty(name,...value)
    else style.removeProperty(name)
    saved.delete(name)
  }
  return (values:Record<string,string>)=>{
    for(const name of saved.keys()) if (!(name in values)) restore(name)
    for(const [name,value] of Object.entries(values)) {
      if (!saved.has(name)) saved.set(name,[style.getPropertyValue(name),style.getPropertyPriority(name)])
      if(style.getPropertyValue(name)!==value) style.setProperty(name,value)
    }
  }
}

function railProfile(root:HTMLElement, design:Design) {
  const before=root.getAttribute('data-vq-navigation')
  const vars:Record<string,string>={}
  if(design.navigation)root.dataset.vqNavigation=design.navigation
  if(design.navigation==='wide')for(const [rail,model] of Object.entries({dock,tab})) {
    for (const [name,value] of Object.entries(model)) vars['--vq-'+rail+'-'+name]=String(value)
  }
  return { vars, restore() {
    if (!design.navigation) return
    if (before===null) root.removeAttribute('data-vq-navigation')
    else root.setAttribute('data-vq-navigation',before)
  }}
}

/** Design only. The host owns renderer availability, form values and the choice to re-render copy. */
export function applyDesign(root:HTMLElement, input:Design, signal?:AbortSignal) {
  const design=parseDesign(input)
  if(signal?.aborted) return ()=>{}
  owners.get(root)?.()
  const profile=railProfile(root,design)
  const before=root.dataset.theme
  const setTheme=root===root.ownerDocument.documentElement && design.theme!==undefined
  const general=apply(root), doc=root.ownerDocument.documentElement
  const local=new Map<HTMLElement,ReturnType<typeof apply>>()
  const refresh=()=>{
    const flags=preferences()
    const theme=design.theme==='system' ? (flags.dark.matches ? 'dark' : 'light') :
      design.theme ?? doc.dataset.theme ?? (flags.dark.matches ? 'dark' : 'light')
    if(setTheme && root.dataset.theme!==theme) root.dataset.theme=theme
    const dark=theme==='dark'
    const high=doc.dataset.contrast==='true' || flags.contrast.matches || flags.forced.matches
    const plain=high || doc.dataset.solid==='true' || flags.solid.matches
    const tokens=(s:Scope)=>{
      const result=high ? {} : resolveTokens(s,dark)
      if(plain) for(const name of ['--vq-panel','--vq-glass-tint','--vq-edge','--vq-depth']) delete result[name]
      return result
    }
    const base=tokens(design)
    if(!plain && design.tint!==undefined) base['--vq-glass-tint']??=String(design.tint/100)
    const self=design.components?.[root.dataset.vqComponent || '']
    general({...profile.vars,...base,...(self ? tokens(self) : {})})
    for(const [node,update] of local) {
      const layer=design.components?.[node.dataset.vqComponent!]
      update(layer ? tokens(layer) : {})
    }
  }
  if(design.components) for(const el of root.querySelectorAll<HTMLElement>('[data-vq-component]')) {
    if(Object.hasOwn(design.components,el.dataset.vqComponent!))local.set(el,apply(el))
  }
  const observer=new MutationObserver(refresh)
  observer.observe(doc,{attributeFilter:['data-theme','data-solid','data-contrast']})
  const stop=watchSystem(refresh)
  function dispose() {
    if(owners.get(root)!==dispose)return
    owners.delete(root)
    signal?.removeEventListener('abort',dispose)
    observer.disconnect()
    stop()
    general({})
    local.forEach(update=>update({}))
    profile.restore()
    if(setTheme) {
      if(before===undefined) delete root.dataset.theme
      else root.dataset.theme=before
    }
  }
  owners.set(root,dispose)
  signal?.addEventListener('abort',dispose,{once:true})
  refresh()
  return dispose
}
