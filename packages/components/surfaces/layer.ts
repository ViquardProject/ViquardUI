import { word } from '../shared/copy.js'
import { surface } from '../../dom/surface.js'
import { anchorMorph } from '../../dom/morph.js'
import { stackRows } from '../shared/stack-rows.js'
import { caption } from './exchange.js'
import { playback } from './motion.js'
import { dismissModal, modalExit, stopSurface, travel } from '../../dom/presence.js'
import { emit, part, listen } from './model.js'

function prepareExit(modal:HTMLDialogElement) {
  if(modal.open&&!modal.hasAttribute('data-leaving'))modal.dispatchEvent(new Event('vq-surface-hide'))
}

export function dismiss(modal:HTMLDialogElement,result=''){
  prepareExit(modal)
  dismissModal(modal,result)
}

/** Native dialogs isolate the open view and restore focus even on cancellation. */
export function layer(root:HTMLElement, signal:AbortSignal) {
  const modal=part<HTMLDialogElement>(root,'dialog')
  const source=part<HTMLButtonElement>(root,'[data-open]')
  const sheet=modal.matches('[data-sheet]') || root.dataset.vqSurface==='actions'
  modal.addEventListener('cancel',()=>prepareExit(modal),{signal})
  modalExit(modal,signal)
  modal.toggleAttribute('data-compact',sheet)
  let previous:number|undefined
  function outside(e:PointerEvent) {
    if(e.target!==modal) return false
    const r=modal.getBoundingClientRect()
    return e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom
  }
  modal.addEventListener('pointerdown',e=>{ previous=e.isPrimary&&e.button===0&&outside(e)?e.pointerId:undefined },{signal})
  modal.addEventListener('pointerup',e=>{
    if(previous===e.pointerId && outside(e)) dismiss(modal)
    previous=undefined
  },{signal})
  modal.addEventListener('pointercancel',()=>{ previous=undefined },{signal})
  source.addEventListener('click',()=>{
    if(modal.open || !modal.isConnected) return
    modal.returnValue=''
    const card=source.closest('.vq-sf-postcard'),target=modal.querySelector(':scope > [data-viewport]')
    if(card && target) anchorMorph(modal,card,{source:card,target})
    else anchorMorph(modal,source)
    modal.showModal()
    source.setAttribute('aria-expanded','true')
    root.dispatchEvent(new Event('vq-surface-show'))
    surface(modal)
    const first=modal.querySelector<HTMLElement>('input[type=search], [data-drag], [data-viewport]')
    first?.focus({preventScroll:true})
    travel(modal,sheet?'sheet':'panel',true)
  },{signal})
  listen(modal,'[data-close]',signal,()=>dismiss(modal))
  modal.addEventListener('close',()=>{
    if(modal.open) return
    source.setAttribute('aria-expanded','false')
    if(source.isConnected && !document.querySelector('dialog[open]:modal')) source.focus({preventScroll:true})
  },{signal})
  signal.addEventListener('abort',()=>{
    stopSurface(modal)
    if(modal.open) modal.close()
    source.setAttribute('aria-expanded','false')
  },{once:true})
  return modal
}

function commandShortcut(root:HTMLElement, signal:AbortSignal) {
  const source=part<HTMLButtonElement>(root,'[data-open]')
  const key=word(root,'shortcut',{},'K').trim()
  const keycap=part(source,'kbd')
  if(!/^[a-z0-9]$/i.test(key)){keycap.hidden=true;return}
  if(!/Mac|iPhone|iPad/i.test(navigator.platform))keycap.textContent=word(root,'control',{},'Ctrl')+' '+key
  source.setAttribute('aria-keyshortcuts','Meta+'+key+' Control+'+key)
  source.addEventListener('keydown',e=>{
    if(e.key.toLowerCase()===key.toLowerCase() && (e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey) {
      e.preventDefault()
      source.click()
    }
  },{signal})
}
function commandKeys(root:HTMLElement, modal:HTMLDialogElement, signal:AbortSignal) {
  const input=part<HTMLInputElement>(modal,'input')
  const clear=part(modal,'[data-clear-search]')
  commandShortcut(root,signal)
  const buttons=[...modal.querySelectorAll<HTMLButtonElement>('[data-pick]')]
  const visible=()=>buttons.filter(b=>!b.hidden)
  const size=playback(signal)
  const list=part(modal,'.vq-sf-results')
  const empty=part(list,'p[role=status]')
  const reorder=stackRows(list,()=>empty.hidden?visible():[empty],signal)
  function filter() {
    const query=input.value.trim().toLocaleLowerCase()
    clear.hidden=!input.value
    for(const button of buttons) button.hidden=!(button.textContent ?? '').toLocaleLowerCase().includes(query)
    empty.hidden=!!visible().length
  }
  clear.addEventListener('click',()=>{
    input.value=''
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.focus()
  },{signal})
  function reset(){size.stop();reorder.stop();list.style.removeProperty('height')}
  root.addEventListener('vq-surface-show',()=>{reset();input.value='';filter()},{signal})
  modal.addEventListener('close',()=>{if(!modal.open)reset()},{signal})
  signal.addEventListener('abort',reset,{once:true})
  modal.addEventListener('vq-surface-hide',()=>{
    if(!size.active())return
    list.style.height=getComputedStyle(list).height
    size.stop()
  },{signal})
  input.addEventListener('input',()=>{
    if(modal.hasAttribute('data-leaving'))return
    const height=getComputedStyle(list).height
    const timing=reorder.layout(()=>{size.stop();filter()})
    const target=getComputedStyle(list).height
    if(target!==height)size.start(list,[{height},{height:target}],timing,()=>surface(modal))
  },{signal})
  modal.addEventListener('keydown',e=>{
    if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey) return
    if(e.key==='Escape'&&input.value){e.preventDefault();clear.click();return}
    const list=visible()
    if(!list.length) return
    if(e.key==='Enter' && e.target===input) { e.preventDefault(); list[0]!.click() }
    if(!['ArrowDown','ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const choices=[input,...list]
    const index=choices.findIndex(el=>el===document.activeElement)
    choices[(index+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length]!.focus()
  },{signal})
}

export function actions(root:HTMLElement,modal:HTMLDialogElement,signal:AbortSignal) {
  if(root.dataset.vqSurface==='commands') commandKeys(root,modal,signal)
  listen(modal,'[data-pick]',signal,button=>{
    if(modal.hasAttribute('data-leaving')) return
    const label=part(button,'strong').textContent ?? ''
    const code=button.dataset.value ?? label
    part(root,'[data-report]').textContent=label
    dismiss(modal,code)
    emit(root,'select',code)
  })
}

// Sharing requires an explicit action. Keep a selectable copy in restricted contexts.
export function share(root:HTMLElement,modal:HTMLDialogElement,signal:AbortSignal) {
  const input=part<HTMLTextAreaElement>(modal,'textarea')
  const report=part(modal,'[data-result]')
  const update=caption(report,signal)
  let request=0
  root.addEventListener('vq-surface-show',()=>{ request++; update('',input) },{signal})
  listen(modal,'[data-copy]',signal,async button=>{
    const task=++request
    try {
      await navigator.clipboard.writeText(input.value)
      if(signal.aborted||!modal.open||modal.hasAttribute('data-leaving')||task!==request) return
      update(word(root,'copied'),button)
      emit(root,'copy',input.value)
    } catch {
      if(signal.aborted||!modal.open||modal.hasAttribute('data-leaving')||task!==request) return
      input.select()
      update(word(root,'select'),button)
    }
  })
  listen(modal,'[data-download]',signal,button=>{
    if(modal.hasAttribute('data-leaving'))return
    request++
    const link=document.createElement('a')
    link.download=(root.getAttribute('aria-label')||'')+'.txt'
    link.href='data:text/plain;charset=utf-8,'+encodeURIComponent(input.value)
    link.click()
    update(word(root,'downloaded'),button)
    emit(root,'download',input.value)
  })
  modal.addEventListener('close',()=>{part(root,'[data-report]').textContent=report.textContent},{signal})
}
