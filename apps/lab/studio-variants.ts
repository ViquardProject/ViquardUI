import { anchorMorph, flipGroup } from '../../packages/dom/morph.js'
import { previewPixels } from '../../packages/tokens/budget.js'
import { bindSelectField } from '../../packages/components/data.js'
import { bindStepper } from '../../packages/components/basic.js'
import { bindAdjust } from '../../packages/components/adjust.js'
import { contentMotion, contextMenu, dismissModal, layoutMotion, modal, toolbar, travel } from '../../packages/components/nav.js'
import { glyph } from './icons.js'
import { part } from './nav-parts.js'
import { artwork, bindStrip, pressed } from './studio-parts.js'
import type { Scene } from './studio-parts.js'
import { photoGlass } from './studio-var-glass.js'
import { scaleCover } from './scenery.js'
import { defaults, header, initial, markup, photos, sizes } from './studio-var-view.js'
import type { Options, Sample } from './studio-var-view.js'

function picker(root: HTMLElement, signal: AbortSignal, change: (i: number) => void) {
  const field = part<HTMLSelectElement>(root,'.var-select select')
  bindSelectField(field,field.dataset.menu!,signal)
  field.addEventListener('input', () => change(field.selectedIndex), {signal})
  return (index: number) => {
    field.selectedIndex = index
    field.dispatchEvent(new Event('vq-sync'))
  }
}

const input = (node: HTMLElement, type: string) => part<HTMLInputElement>(node,'input[type=' + type + ']')

function paintCaption(node: HTMLElement, item: Sample) {
  const text = part(node,'.var-caption')
  text.textContent = item.title
  text.style.textAlign = ['left','center','right'][item.align]!
  text.style.fontSize = item.font / 16 + 'rem'
  if (node instanceof HTMLDialogElement) text.hidden = !item.shown
  else text.style.visibility = item.shown ? '' : 'hidden'
}

function paintPhoto(node: HTMLElement, item: Sample) {
  const img = part<HTMLImageElement>(node,'img')
  const photo = photos[item.photo]!
  if (img.dataset.art !== photo.id) {
    img.src = artwork(photo.id)
    img.alt = photo.desc
    img.dataset.art = photo.id
  }
  if (img.dataset.tone !== String(item.tone)) img.dataset.tone = String(item.tone)
  scaleCover(img,item.zoom / 100)
}

function enlarge(node: HTMLElement, item: Sample, signal: AbortSignal) {
  const preview = part<HTMLDialogElement>(node,'dialog')
  const open = part(node,'.vq-primary')
  modal(open,preview,signal)
  open.addEventListener('click', () => {
    paintPhoto(preview,item)
    paintCaption(preview,item)
    anchorMorph(preview,node.querySelector('.var-photo')||open)
    travel(preview,'panel',true)
  }, {signal})
  part(preview,'button').addEventListener('click', () => dismissModal(preview), { signal })
  preview.addEventListener('click', e => {
    if (e.target !== preview) return
    const rect = preview.getBoundingClientRect()
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      dismissModal(preview)
    }
  }, {signal})
  return () => open.click()
}

function selection(host: HTMLElement, index: number) {
  const radio = host.querySelectorAll<HTMLInputElement>('.vq-adjust-slot input')[index]!
  if (radio.checked) return
  radio.checked = true
  radio.dispatchEvent(new Event('change',{bubbles:true}))
}

function controls(node: HTMLElement, item: Sample, signal: AbortSignal) {
  const title = input(node,'text')
  const font = input(node,'number')
  const shown = input(node,'checkbox')
  const zoom = input(node,'range')
  const tone = part(node,'.vq-adjust-segments')
  const caption = () => paintCaption(node,item)
  const placement = picker(node,signal,index => { item.align = index; caption() })
  const size = () => {
    item.zoom = zoom.valueAsNumber
    part(node,'.var-zoom > span').textContent = item.zoom + '%'
    paintPhoto(node,item)
  }
  bindStepper(part(node,'.vq-step'),signal)
  title.addEventListener('input', () => { item.title = title.value; caption() }, {signal})
  // bindStepper may restore the committed value on blur after an invalid edit.
  const typeset = () => {
    if (!font.validity.valid || item.font === font.valueAsNumber) return
    item.font = font.valueAsNumber
    caption()
  }
  for (const event of ['input','change','blur']) font.addEventListener(event,typeset,{signal})
  shown.addEventListener('change', () => { item.shown = shown.checked; caption() }, {signal})
  zoom.addEventListener('input',size,{signal})
  tone.addEventListener('change', () => {
    item.tone = Array.from(tone.querySelectorAll('input')).findIndex(it => it.checked)
    paintPhoto(node,item)
  }, {signal})
  return () => {
    title.value = item.title
    shown.checked = item.shown
    font.valueAsNumber = item.font
    font.dispatchEvent(new Event('change'))
    zoom.valueAsNumber = item.zoom
    zoom.dispatchEvent(new Event('input',{ bubbles:true }))
    selection(tone,item.tone)
    placement(item.align)
    caption()
  }
}

function favorite(node: HTMLElement, on: boolean) {
  const button = part(node,'[data-tool=star]')
  const label = on ? '取消收藏' : '收藏'
  pressed(node,'star',on)
  button.innerHTML = glyph(on ? 'heart-fill' : 'heart')
  button.setAttribute('aria-label', label)
  button.dataset.vqTip = label
  part(node,'[data-value=star]').innerHTML = glyph(on ? 'heart-fill' : 'heart',18) + label
}

function example(node: HTMLElement, state: Options, i: number, signal: AbortSignal, stars: () => void) {
  const item = state.items[i]!
  const refresh = controls(node,item,signal)
  const preview = enlarge(node,item,signal)
  const frame = part(node,'.var-frame')
  const move = contentMotion(signal)
  const reset = () => {
    Object.assign(item,initial(i))
    refresh()
    stars()
  }
  const bar = part(node,'.vq-tools')
  toolbar(bar,signal)
  photoGlass(part(node,'.var-photo'),signal)
  function choose(key: string) {
    if (state.disabled) return
    if (key === 'preview') return preview()
    if (key === 'restore') return reset()
    if (key === 'star') {
      if (state.stars.has(item.photo)) state.stars.delete(item.photo)
      else state.stars.add(item.photo)
      stars()
    }
    if (key !== 'next' && key !== 'prev') return
    const step = key === 'next' ? 1 : -1
    item.photo = (item.photo + photos.length + step) % photos.length
    item.title = photos[item.photo]!.name
    input(node,'text').value = item.title
    paintCaption(node,item)
    paintPhoto(node,item)
    stars()
    move(frame,step,5)
  }
  bar.addEventListener('click', e => {
    if (e.target instanceof Element) choose(e.target.closest<HTMLButtonElement>('button')?.dataset.tool ?? '')
  }, {signal})
  part(node,'[data-restore]').addEventListener('click',reset,{signal})
  contextMenu(part(node,'.var-photo'),part(bar,'[data-tool=more]'),part(node,'[id^=var-menu-]'),signal,choose)
  const animate = layoutMotion(part(node,'.var-actions'),signal)
  refresh()
  return {
    setLabels: () => animate(() => { node.dataset.labels = String(state.label) }),
    reset,
  }
}

function settings(root: HTMLElement, state: Options, signal: AbortSignal, render: () => void) {
  const style = part(root,'.var-material')
  const check = input(part(root,'.var-enable'),'checkbox')
  const colors = part(root,'.var-tints')
  const caption = picker(part(root,'.var-labels'),signal,index => {
    state.label = index
    render()
  })
  style.addEventListener('change', () => {
    state.style = Array.from(style.querySelectorAll('input')).findIndex(it => it.checked)
    render()
  }, {signal})
  colors.addEventListener('change', e => {
    if (e.target instanceof HTMLInputElement) {
      state.tint = e.target.value
      render()
    }
  }, {signal})
  check.addEventListener('change', () => {
    state.disabled = check.checked
    render()
  }, {signal})
  return () => {
    selection(style,state.style)
    part<HTMLInputElement>(colors,'[value="' + state.tint + '"]').checked = true
    if (check.checked !== state.disabled) {
      check.checked = state.disabled
      check.dispatchEvent(new Event('change'))
    }
    caption(state.label)
  }
}

// Only the visible photo toolbars share a small blur footprint, never the whole matrix.
function budget(host: HTMLElement, signal: AbortSignal) {
  const plates = Array.from(host.querySelectorAll<HTMLElement>('.var-photo .vq-toolgroup'))
  function measure() {
    const area = plates.reduce((area, plate) => !plate.offsetWidth ? area :
      area + (plate.offsetWidth + 30) * (plate.offsetHeight + 30), 0) * (devicePixelRatio || 1) ** 2
    for (const plate of plates) plate.parentElement!.toggleAttribute('data-live',area <= previewPixels.photoToolbar)
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined
  if (observer) for (const plate of plates) observer.observe(plate)
  window.addEventListener('resize',measure,{signal})
  signal.addEventListener('abort', () => observer?.disconnect(),{once:true})
  return measure
}

function bind(root: HTMLElement, state: Options, signal: AbortSignal) {
  const host = part(root,'.var-studio')
  const columns = Array.from(host.querySelectorAll<HTMLElement>('.var-example'))
  const matrix = part(host,'.var-matrix')
  const motion = flipGroup(matrix,signal)
  const stars = () => columns.forEach((node,i) => favorite(node,state.stars.has(state.items[i]!.photo)))
  bindAdjust(host,signal)
  const live = columns.map((node,i) => example(node,state,i,signal,stars))
  const restore = settings(host,state,signal,render)
  const fit = budget(host,signal)
  function render() {
    if (host.dataset.view && host.dataset.view !== state.focus) motion(()=>columns,update)
    else update()
  }
  function update() {
    host.dataset.view = state.focus
    host.dataset.hue = state.tint
    const bar = part(root,'#var-tools')
    for (const key of ['all',...sizes.map(s => s.key)]) pressed(bar,key,key === state.focus)
    const style = ['glass','inset','plain'][state.style]!
    columns.forEach((node,i) => {
      node.hidden = state.focus !== 'all' && node.dataset.size !== state.focus
      node.dataset.style = style
      part(node,'.vq-tools').dataset.style = style
      if (node.dataset.labels === undefined) node.dataset.labels = String(state.label)
      else if (node.dataset.labels !== String(state.label)) live[i]!.setLabels()
      if (node.inert !== state.disabled) {
        node.inert = state.disabled
        node.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>('input,button,select')
          .forEach(el => { el.disabled = state.disabled })
      }
    })
  }
  bindStrip(root,'var-tools',signal,key => {
    if (key === 'reset') {
      const {items,...options} = defaults()
      Object.assign(state,options)
      for (const sample of live) sample.reset()
      restore()
    } else state.focus = key
    render()
  })
  stars()
  restore()
  render()
  fit()
}

export function variants(): () => Scene {
  const state = defaults()
  return () => ({
    title: '尺寸与样式', tools: header(), html: markup(),
    bind: (root,signal) => bind(root,state,signal),
  })
}
