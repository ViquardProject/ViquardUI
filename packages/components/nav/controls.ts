import { escape } from '../../core/markup.js'
import { attach } from '../shared/field-control.js'
import { bindValue } from '../shared/field-value.js'
import { popover } from './nav-popup.js'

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
  return `<label class="vq-swatch" data-hue="${escape(value)}" title="${escape(label)}">
    <input type="radio" name="${escape(name)}" value="${escape(value)}" aria-label="${escape(label)}"
      ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>${check}</label>`
}

/** Pick the higher contrast of the black and white foregrounds for an opaque sRGB color. */
export function onAccent(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new RangeError('Expected a six-digit sRGB hex color')
  const channel = (i: number) => {
    const n = parseInt(hex.slice(i,i+2),16) / 255
    return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4
  }
  const luma = .2126 * channel(1) + .7152 * channel(3) + .0722 * channel(5)
  return (luma + .05) ** 2 > .0525 ? '#000000' : '#ffffff'
}

const palette = ['#007aff','#6250d3','#be39ab','#ce2251','#ec5228','#ff9f0a',
  '#059668','#0e9c93','#ffffff','#b4b4bb','#626268','#1c1c1e']

function paletteContent(id: string, field: HTMLElement) {
  const {preset,hex,format,example}=field.dataset
  const rows = palette.map(value => swatchMarkup({name:id,value,label:value.toUpperCase()}))
  return `<div>
    <div role="radiogroup" aria-label="${escape(preset || field.getAttribute('aria-label') || id)}">${rows.join('')}</div>
    <label><span>${escape(format ?? '#')}</span><input class="vq-field" type="text" maxlength="7" dir="ltr" autocomplete="off"
      spellcheck="false" aria-label="${escape(hex || format || '#')}" placeholder="${escape(example || '')}"></label>
  </div>`
}

function bindHex(hex: HTMLInputElement, signal: AbortSignal, choose: (value: string) => void) {
  let composing = false
  function apply() {
    if (composing) return false
    const value = hex.value.trim().replace(/^#/,'')
    if (!/^[0-9a-f]{6}$/i.test(value)) {
      hex.setAttribute('aria-invalid','true')
      return false
    }
    hex.removeAttribute('aria-invalid')
    choose('#' + value.toLowerCase())
    return true
  }
  function edit() {
    hex.removeAttribute('aria-invalid')
    if (/^#?[0-9a-f]{6}$/i.test(hex.value)) apply()
  }
  hex.addEventListener('compositionstart', () => { composing = true },{signal})
  hex.addEventListener('compositionend', () => { composing = false; edit() },{signal})
  hex.addEventListener('input', e => {
    if (!composing && !(e instanceof InputEvent && e.isComposing)) edit()
  },{signal})
  hex.addEventListener('change',apply,{signal})
  return apply
}

/** The color control accepts a swatch or an exact hex value. Partial edits never enter the form. */
export function bindColor(field: HTMLInputElement, id: string, signal: AbortSignal) {
  if (signal.aborted || field.type !== 'color' || field.classList.contains('vq-form-value')) return
  const { button,panel,label } = attach(field,id,signal,'color')
  panel.innerHTML = paletteContent(id,field)
  const hex = panel.querySelector<HTMLInputElement>('input[type=text]')!
  const colors = panel.querySelectorAll<HTMLInputElement>('input[type=radio]')
  // Keep the radio group and its keyboard behaviour, but disassociate
  // all internal editors from any surrounding form, including on reparent.
  for (const editor of panel.querySelectorAll('input')) editor.setAttribute('form','')
  for (const color of colors) {
    color.parentElement!.style.setProperty('--vq-color',color.value)
    color.parentElement!.style.setProperty('--vq-on-color',onAccent(color.value))
  }
  const layer = popover(button,panel,signal)
  const display = () => {
    if (button.disabled) layer.close()
    button.setAttribute('aria-label',label + '，' + field.value.toUpperCase())
    button.style.setProperty('--vq-color',field.value)
    for (const color of colors) color.checked = color.value === field.value
    if (hex !== document.activeElement) hex.value = field.value.toUpperCase()
    hex.removeAttribute('aria-invalid')
  }
  const choose = bindValue(field,button,signal,display)
  const apply = bindHex(hex,signal,choose)
  button.addEventListener('click', () => {
    if (!layer.isOpen()) return
    display()
    panel.querySelector<HTMLInputElement>('input:checked')?.focus({preventScroll:true})
  },{signal})
  // Only the original input emits value changes to the host.
  panel.addEventListener('input', e => e.stopPropagation(),{signal})
  panel.addEventListener('change', e => {
    e.stopPropagation()
    if (e.target instanceof HTMLInputElement && e.target.type === 'radio') choose(e.target.value)
  },{signal})
  panel.addEventListener('keydown', e => {
    if (e.isComposing || e.key !== 'Enter') return
    e.preventDefault()
    if (e.target !== hex || apply()) layer.close(true)
  },{signal})
}
