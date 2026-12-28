import { word, type Copy } from '../shared/copy.js'
import { colorActions, colorArea, colorEditor } from '../shared/color-editor.js'
import { clicks, commit, esc, icon, panel, radio, type FieldOptions } from './model.js'
import { selectLens } from './selection.js'

const tune=icon('M3 7H7 M13 7H21 M3 17H11 M17 17H21 M13 7a3 3 0 1 1-6 0a3 3 0 1 1 6 0 M17 17a3 3 0 1 1-6 0a3 3 0 1 1 6 0')

export function colorMarkup(o:Extract<FieldOptions,{kind:'color'}>,copy:Copy) {
  const label=(key:string,fallback:string)=>esc(word(copy,key,{label:o.label},fallback))
  return `<div class="vf-pigments" role="radiogroup" aria-label="${esc(o.label)}">
    ${o.colors.map((v,i)=>radio(i,v,`<i style="background-color:${v}"></i>`)).join('')}</div>
    <div class="vf-mix">
      <label ${panel}><i></i><input type="text" form="" data-hex-editor spellcheck="false" autocomplete="off"
        autocapitalize="characters" aria-label="${label('hex','HEX')}" dir="ltr"></label>
      <button ${panel} type="button" aria-expanded="false" aria-label="${label('edit','Edit')} · ${label('custom','Color')}">
        ${tune}${label('edit','Edit')}</button>
    </div>
    <div class="vq-color-note" role="status"></div>
    <div class="vf-color-editor" hidden>
      ${colorArea(copy)}
      <div class="vq-color-head">${colorActions(copy)}</div>
    </div>`
}

export function color(root:HTMLElement,signal:AbortSignal,initial:string,colors:readonly string[]) {
  const row=root.querySelector<HTMLElement>('.vf-pigments')!
  const select=selectLens(row,signal,true)
  const toggle=root.querySelector<HTMLButtonElement>('.vf-mix button')!
  const panel=root.querySelector<HTMLElement>('.vf-color-editor')!
  const swatches=colors.map(value=>value.toLowerCase())
  const original=initial.toLowerCase()
  function choose(value:string) {
    select(swatches.indexOf(value))
    commit(root,value)
  }
  function close() {
    if(panel.hidden) return
    panel.hidden=true
    toggle.setAttribute('aria-expanded','false')
    toggle.focus({preventScroll:true})
  }
  const editor=colorEditor(root,signal,original,root,choose,close)
  toggle.addEventListener('click',()=>{
    editor.begin()
    if(!panel.hidden) return close()
    panel.hidden=false
    toggle.setAttribute('aria-expanded','true')
    // Keep the bottom action reachable after opening from the middle of a short screen.
    const viewport=window.visualViewport
    const height=viewport?.height ?? innerHeight
    if(root.offsetHeight<=height && panel.getBoundingClientRect().bottom>height+(viewport?.offsetTop ?? 0)) {
      root.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
    }
  },{signal})
  root.addEventListener('keydown',e=>{
    if(e.isComposing || e.defaultPrevented || e.key!=='Escape') return
    if(panel.hidden && !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    editor.clear()
    close()
  },{signal})
  clicks(row,signal,b=>editor.select(swatches[Number(b.dataset.vfAt)]!))
  close()
  select(swatches.indexOf(original),false)
  commit(root,original,false)
}
