import { escape } from '../../core/markup.js'
import { bindPull } from '../../dom/point.js'
import { word, type Copy } from './copy.js'
import { toneOf, toHex, type Tone } from './color.js'

const channels = [
  ['h','hue','°',360], ['s','saturation','%',100], ['b','brightness','%',100],
] as const

// The three number fields provide a keyboard and screen-reader equivalent
// for every point on both tracks, including the ends of the hue strip.
export function colorArea(copy:Copy|Element) {
  const fields = channels.map(([key,name,unit,max]) => {
    const label=escape(word(copy,name,{},key.toUpperCase()+' ('+unit+')'))
    return `<label class="vq-action" data-vq-tip="${label}"><span>${key.toUpperCase()}</span>
      <input type="number" form="" inputmode="numeric" min="0" max="${max}" step="1" data-channel="${key}"
        dir="ltr" aria-label="${label}" autocomplete="off"><span>${unit}</span></label>`
  })
  return `<div class="vq-color-plane" aria-hidden="true"></div>
    <div class="vq-color-hue" aria-hidden="true"></div>
    <div class="vq-color-channels" role="group" aria-label="HSB" dir="ltr">${fields.join('')}</div>`
}

export function colorActions(copy:Copy|Element, field='') {
  return `<button type="button" class="vq-action" data-original>${escape(word(copy,'restore',{},'Restore'))}</button>${field}
    <button type="button" class="vq-action" data-accept>${escape(word(copy,'done',{},'Done'))}</button>`
}

let noteId=0
function colorView(root:HTMLElement) {
  const hex = root.querySelector<HTMLInputElement>('[data-hex-editor]')!
  const numbers = Array.from(root.querySelectorAll<HTMLInputElement>('[data-channel]'))
  const note = root.querySelector<HTMLElement>('.vq-color-note')!
  if (!note.id) note.id='vq-color-note-'+(++noteId)
  function error(field?: HTMLInputElement, message = '') {
    for (const input of [hex,...numbers]) {
      if (input === field) {
        input.setAttribute('aria-invalid','true')
        input.setAttribute('aria-describedby',note.id)
      } else if (input.hasAttribute('aria-invalid')) {
        input.removeAttribute('aria-invalid')
        input.removeAttribute('aria-describedby')
      }
    }
    if (note.textContent !== message) note.textContent = message
  }
  function draw(tone: Tone, editing?: HTMLInputElement) {
    const value = toHex(tone)
    root.style.setProperty('--vq-picked',value)
    root.style.setProperty('--vq-hue',String(tone.h))
    root.style.setProperty('--vq-saturation',tone.s + '%')
    root.style.setProperty('--vq-darkness',100 - tone.b + '%')
    if (hex !== editing) hex.value = value.toUpperCase()
    numbers.forEach((input,i) => {
      if (input !== editing) input.value = String(Math.round(tone[channels[i]![0]]))
    })
    error()
  }
  return { hex,numbers,error,draw }
}

type Commit = (next: Tone) => void

/** 取色时只更新面板。拖动沿用共享帧时钟，松手提交一次，捕获中断恢复原值。 */
function bindSpectrum(panel: HTMLElement, signal: AbortSignal, current: () => Tone,
  draw: (tone: Tone) => void, commit: Commit) {
  const clamp = (n: number) => Math.max(0,Math.min(1,n))
  for (const name of ['plane','hue']) {
    const track = panel.querySelector<HTMLElement>('.vq-color-' + name)!
    bindPull(track,event => {
      const box = track.getBoundingClientRect()
      if (!box.width || !box.height || panel.querySelector('[data-hex-editor]:disabled')) return
      event.stopPropagation()
      event.preventDefault()
      const saved = current()
      let sample = saved
      function move(dx: number, dy: number) {
        const x = clamp((event.clientX + dx - box.left) / box.width)
        const y = clamp((event.clientY + dy - box.top) / box.height)
        sample = name === 'hue' ? { ...saved,h: x * 360 } : { ...saved,s: x * 100,b: (1 - y) * 100 }
        draw(sample)
      }
      move(0,0)
      return {
        move,
        end(cancelled) {
          if (cancelled || saved !== current() || panel.hidden || panel.inert || !track.getClientRects().length) draw(current())
          else commit(sample)
        },
      }
    },signal)
  }
}

function readTone(input:HTMLInputElement, current:Tone) {
  if (input.type==='number') {
    if (!/^\d{1,3}$/.test(input.value) || input.valueAsNumber>Number(input.max)) return undefined
    return { ...current,[input.dataset.channel!]:input.valueAsNumber }
  }
  const value=input.value.trim()
  if (!/^#?[0-9a-f]{6}$/i.test(value)) return undefined
  const next='#'+value.slice(-6).toLowerCase()
  return toHex(current)===next ? current : toneOf(next,current.h)
}

function channelKeys(view: ReturnType<typeof colorView>, signal: AbortSignal,
  current: () => Tone, commit: Commit) {
  view.numbers.forEach((input,i) => {
    const [channel,,,max] = channels[i]!
    input.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode===229 || e.ctrlKey || e.altKey || e.metaKey) return
      const step = Math.round(current()[channel])
      const values: Record<string,number> = {
        Home:0,End:max,PageUp:step+10,PageDown:step-10,ArrowUp:step+1,ArrowDown:step-1,
      }
      const n = values[e.key]
      if (typeof n !== 'number') return
      e.preventDefault()
      commit({ ...current(),[channel]: Math.max(0,Math.min(max,n)) })
    },{signal})
  })
}

// A typed prefix may itself be a valid color (e.g. 112233 in 11223344).
// Preview it locally. Only an explicit replacement, blur or confirmation
// can publish it to the form. Escape discards the draft before focus moves.
function bindInputs(view: ReturnType<typeof colorView>, signal: AbortSignal, copy: Copy|Element,
  current: () => Tone, commit: Commit) {
  let draft: { field:HTMLInputElement, tone:Tone|undefined } | undefined
  const preview=()=>draft?.tone ?? current()
  const reset=()=>{ draft=undefined }
  function invalid(input:HTMLInputElement) {
    view.error(input,input===view.hex ? word(copy,'invalid',{},'#RRGGBB')
      : word(copy,'range',{max:input.max},'0–{max}'))
  }
  function apply() {
    if(!draft) return true
    if(draft.tone) { commit(draft.tone); return true }
    invalid(draft.field)
    return false
  }
  function edit(field:HTMLInputElement,replacement:boolean) {
    const tone=readTone(field,current())
    if (tone && replacement) return commit(tone)
    draft={field,tone}
    view.draw(preview(),field)
    if(!tone && (field!==view.hex || !/^#?[0-9a-f]{0,5}$/i.test(field.value.trim()))) invalid(field)
  }
  for(const input of [view.hex,...view.numbers]) {
    let composing=false
    input.addEventListener('compositionstart',()=>{ composing=true },{signal})
    input.addEventListener('compositionend',()=>{ composing=false; edit(input,true) },{signal})
    input.addEventListener('keydown',e=>{
      // Escape and Enter belong to the IME until the composition has ended.
      if ((composing || e.isComposing || e.keyCode===229) && (e.key==='Escape' || e.key==='Enter')) e.stopPropagation()
    },{signal})
    input.addEventListener('input',e=>{
      e.stopPropagation()
      if(composing || (e instanceof InputEvent && e.isComposing)) return
      const replace=e instanceof InputEvent && (e.inputType==='insertFromPaste' ||
        (e.data===input.value && e.data.length>1))
      edit(input,replace)
    },{signal})
    input.addEventListener('change',e=>{
      e.stopPropagation()
      if(!composing && draft?.field===input) apply()
    },{signal})
    input.addEventListener('blur',()=>{
      if(!composing && draft?.field===input) apply()
    },{signal})
  }
  channelKeys(view,signal,preview,commit)
  return { apply, reset, preview, pending:()=>draft?.field }
}

/** Commit once per gesture. Keep the unrounded HSB values across display
 * updates, even for black or grey, where the HEX string loses the hue. */
export function colorEditor(root:HTMLElement, signal:AbortSignal, initial:string, copy:Copy|Element,
  choose:(value:string)=>void, finish:()=>void, expanded:()=>boolean = () => true) {
  const view=colorView(root)
  const restore=root.querySelector<HTMLButtonElement>('[data-original]')!
  let tone=toneOf(initial), original=tone
  function sync(value:string) {
    if(toHex(tone)!==value) tone=toneOf(value,tone.h)
    clear()
  }
  const commit:Commit=next=>{
    if(signal.aborted || view.hex.matches(':disabled')) return
    tone=next
    clear()
    choose(toHex(next))
  }
  const inputs=bindInputs(view,signal,copy,()=>tone,commit)
  function clear() {
    inputs.reset()
    view.draw(tone)
  }
  function begin() {
    original=tone
    const value=toHex(original).toUpperCase()
    root.style.setProperty('--vq-original',value)
    restore.setAttribute('aria-label',word(copy,'restoreTo',{value},restore.textContent+' {value}'))
    clear()
  }
  bindSpectrum(root,signal,inputs.preview,view.draw,commit)
  function done() {
    if (!inputs.apply()) return inputs.pending()?.focus()
    finish()
  }
  root.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode===229 || e.defaultPrevented) return
    if (e.key === 'Escape') {
      if (!inputs.pending() && !expanded()) return
      e.preventDefault()
      clear()
      return finish()
    }
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    done()
  },{signal})
  // Do not commit a draft on the way to restoring or replacing it.
  root.addEventListener('pointerdown',e=>{
    if (inputs.pending() && e.isPrimary && e.button===0 && e.target instanceof Element &&
      e.target.closest('[data-original],[data-accept],[role=radio],.vq-swatch')) e.preventDefault()
  },{signal})
  restore.addEventListener('click',()=>commit(original),{signal})
  root.querySelector('[data-accept]')!.addEventListener('click',done,{signal})
  begin()
  return { begin, sync, select:(value:string)=>commit(toneOf(value,tone.h)), clear }
}
