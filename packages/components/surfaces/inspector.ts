import { dismiss } from './layer.js'
import { playback } from './motion.js'
import { emit, part, listen } from './model.js'

function adjustment(modal:HTMLDialogElement,name:string) {
  const host=part(modal,'[data-field='+name+']')
  const input=part<HTMLInputElement>(host,'input[type=range]')
  function write(value:string) {
    // End a pending drag first, then sync without generating user input.
    if(input.closest('[data-holding]')) input.dispatchEvent(new Event('vq-sync'))
    input.value=value
    input.dispatchEvent(new Event('vq-sync'))
  }
  return {read:()=>input.value,write,initial:input.defaultValue}
}

export function inspector(root:HTMLElement,modal:HTMLDialogElement,signal:AbortSignal) {
  const title=part<HTMLInputElement>(modal,'input[type=text]')
  const radius=adjustment(modal,'radius')
  const saturation=adjustment(modal,'saturation')
  const example=part(modal,'[data-example]')
  const picture=part(root,'.vq-sf-postcard')
  const caption=part(root,'[data-open] span')
  const defaults={name:title.defaultValue,radius:radius.initial,saturation:saturation.initial}
  const corners=playback(signal), color=playback(signal)
  let state={...defaults}
  function paint(target:HTMLElement,animate=false) {
    const img=part(target,'img')
    const from=animate ? {borderRadius:getComputedStyle(target).borderRadius,filter:getComputedStyle(img).filter} : null
    corners.stop()
    color.stop()
    const borderRadius=target.style.borderRadius=radius.read()+'px'
    const filter=img.style.filter='saturate('+saturation.read()+'%)'
    if(from) {
      corners.start(target,[{borderRadius:from.borderRadius},{borderRadius}])
      color.start(img,[{filter:from.filter},{filter}])
    }
  }
  function restore(values:typeof defaults,animate=false) {
    title.value=values.name
    radius.write(values.radius)
    saturation.write(values.saturation)
    paint(example,animate)
  }
  paint(picture)
  root.addEventListener('vq-surface-show',()=>restore(state),{signal})
  modal.addEventListener('input',e=>{
    if(e.target instanceof HTMLInputElement && e.target.closest('[data-field]')) paint(example)
  },{signal})
  listen(modal,'[data-revert]',signal,()=>restore(defaults,true))
  listen(modal,'[data-apply]',signal,()=>{
    if(modal.hasAttribute('data-leaving')) return
    const name=title.value.trim()||defaults.name
    state={name,radius:radius.read(),saturation:saturation.read()}
    caption.textContent=name
    root.setAttribute('aria-label',name)
    paint(picture,true)
    dismiss(modal,'apply')
    emit(root,'apply',JSON.stringify({title:name,radius:+state.radius,saturation:+state.saturation}))
  })
  modal.addEventListener('close',()=>{ if(!modal.open) restore(state) },{signal})
}
