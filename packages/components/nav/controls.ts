import { escape } from '../../core/markup.js'
import { attach } from '../shared/field-control.js'
import { bindValue } from '../shared/field-value.js'
import { anchorMorph } from '../../dom/morph.js'
import { travel } from '../../dom/presence.js'
import { anchor, placement } from './nav-popup.js'
import { colorActions, colorArea, colorEditor } from '../shared/color-editor.js'
import { onAccent } from '../shared/color.js'
export { onAccent } from '../shared/color.js'

interface Swatch {
  name: string
  value: string
  label: string
  checked?: boolean
  disabled?: boolean
}

const check = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"' +
  ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5 6.2 12 13 4.5"/></svg>'

/** Define --vq-color and --vq-on-color on the label. The radio owns selection, focus and arrow keys. */
export function swatchMarkup({ name, value, label, checked, disabled }: Swatch) {
  return `<label class="vq-swatch" data-hue="${escape(value)}" data-vq-tip="${escape(label)}">
    <input type="radio" name="${escape(name)}" value="${escape(value)}" aria-label="${escape(label)}"
      ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>${check}</label>`
}

const palette = ['#007aff','#6250d3','#be39ab','#ce2251','#ec5228','#ff9f0a',
  '#059668','#0e9c93','#ffffff','#b4b4bb','#626268','#1c1c1e']

function paletteContent(id:string, field:HTMLElement) {
  const {preset,hex,format,example}=field.dataset
  const rows = palette.map(value => swatchMarkup({name:id,value,label:value.toUpperCase()}))
  const input = `<label><input class="vq-field" type="text" dir="ltr" data-hex-editor autocomplete="off"
    spellcheck="false" aria-label="${escape(hex || format || 'HEX')}" placeholder="${escape(example || '#RRGGBB')}"></label>`
  return `<div>
    <div class="vq-color-head">${colorActions(field,input)}</div>
    <div class="vq-color-note" role="status"></div>
    ${colorArea(field)}
    <div role="radiogroup" aria-label="${escape(preset || field.getAttribute('aria-label') || id)}">${rows.join('')}</div>
  </div>`
}

function positionColor(button: HTMLElement, panel: HTMLElement) {
  const box = button.getBoundingClientRect()
  const view = window.visualViewport
  const top = view?.offsetTop ?? 0, height = view?.height ?? innerHeight
  const available = Math.max(box.top - top,top + height - box.bottom) - 26
  // Reserve space for five rows of touch targets and their gaps. Under
  // magnification the controls can wrap and cover the anchor if necessary.
  const rows = 272, shortest = 96
  const limit = available < rows + shortest ? height - 20 : available
  panel.style.maxHeight = Math.max(0,height - 20) + 'px'
  panel.style.maxWidth = Math.max(0,(view?.width ?? innerWidth) - 16) + 'px'
  panel.style.setProperty('--vq-plane-limit',Math.max(shortest,limit - rows) + 'px')
  placement(button,panel)
  panel.toggleAttribute('data-cover',panel.offsetHeight > available)
}

function colorPanel(button: HTMLButtonElement, panel: HTMLElement, signal: AbortSignal) {
  const layer = anchor(button,panel,signal,undefined,(el,kind,opening,done)=>{
    if (opening) anchorMorph(el,button)
    travel(el,kind,opening,done)
  },() => positionColor(button,panel))
  const body = panel.firstElementChild!
  const resize = new ResizeObserver(() => { if (layer.isOpen()) layer.place() })
  resize.observe(body)
  signal.addEventListener('abort', () => resize.disconnect(),{once:true})
  function toggle() {
    if (layer.isOpen()) return layer.close(true)
    layer.open()
    body.scrollTop = 0
    const selected = body.scrollHeight <= body.clientHeight && panel.querySelector<HTMLInputElement>('input:checked')
    const target = selected || panel.querySelector<HTMLButtonElement>('[data-original]')!
    target.focus({ preventScroll: true })
  }
  return { toggle,close:layer.close }
}

/** Native input owns form data and reset. Only committed colors reach the
 * host. Intermediate drag positions and incomplete values stay local. */
export function bindColor(field: HTMLInputElement, id: string, signal: AbortSignal) {
  if (signal.aborted || field.type !== 'color' || field.classList.contains('vq-form-value')) return
  const { button,panel,label } = attach(field,id,signal,'color')
  panel.innerHTML = paletteContent(id,field)
  const colors = panel.querySelectorAll<HTMLInputElement>('input[type=radio]')
  for (const input of panel.querySelectorAll('input')) input.setAttribute('form','')
  for (const color of colors) {
    color.parentElement!.style.setProperty('--vq-color',color.value)
    color.parentElement!.style.setProperty('--vq-on-color',onAccent(color.value))
  }
  const layer = colorPanel(button,panel,signal)
  const editor = colorEditor(panel,signal,field.value,field,next=>choose(next),()=>layer.close(true))
  function display() {
    if (button.disabled) layer.close()
    const name = field.getAttribute('aria-label') || field.name || label || 'HEX'
    panel.setAttribute('aria-label',name)
    button.setAttribute('aria-label',name + '，' + field.value.toUpperCase())
    button.style.setProperty('--vq-color',field.value)
    for(const color of colors) color.checked=color.value===field.value
    editor.sync(field.value)
  }
  const choose = bindValue(field,button,signal,display)
  field.addEventListener('click',event => {
    event.preventDefault()
    button.click()
  },{signal})
  button.addEventListener('click', () => {
    display()
    editor.begin()
    layer.toggle()
  },{signal})
  panel.addEventListener('input', e => e.stopPropagation(),{signal})
  panel.addEventListener('change', e => {
    e.stopPropagation()
    if (e.target instanceof HTMLInputElement && e.target.type === 'radio') editor.select(e.target.value)
  },{signal})
}
