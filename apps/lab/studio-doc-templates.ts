import { anchorMorph, flipGroup } from '../../packages/dom/morph.js'
import { fileLens } from './studio-file-lens.js'
import { dismissModal, modal, travel } from '../../packages/components/nav.js'
import { glyph } from './icons.js'
import { part } from './nav-parts.js'
import { artwork } from './studio-parts.js'
import { templates } from './studio-doc-model.js'

const filters = [['全部模板','squares-four'],['图文','image'],['基本','file-text']] as const

function option(i: number) {
  const item = templates[i]!
  const preview = item.mark ? `<small>${item.mark}</small><strong>${item.title}</strong>
    ${item.image ? `<img alt="" data-cover="${item.image}">` : ''}<span>${item.body}</span>` : ''
  return `<button class="vq-action" type="button" data-template="${i}" aria-label="${item.name}">
    <span class="doc-mini" aria-hidden="true" style="color:${item.color}">${preview}</span><span>${item.name}</span>
  </button>`
}

export function chooserHTML() {
  const categories = filters.map(([label,icon]) =>
    `<button class="vq-action" type="button" data-vq-elastic="row" data-filter="${label}">${glyph(icon,18)}${label}</button>`)
  const sections = filters.slice(1).map(([label]) => {
    const rows = templates.map((item,i) => item.type === label ? option(i) : '')
    return `<section data-shelf="${label}"><h3>${label}</h3><div>${rows.join('')}</div></section>`
  })
  return `<dialog class="vq-nav-modal" id="doc-chooser" aria-labelledby="doc-choose-title">
    <div class="doc-choice">
      <nav aria-label="模板类别">${categories.join('')}</nav>
      <div class="doc-shelves"><h2 id="doc-choose-title">选择模板</h2>${sections.join('')}</div>
      <footer data-vq-shell><button class="vq-btn" type="button" data-cancel>取消</button><button class="vq-btn vq-primary" type="button" data-create>创建</button></footer>
    </div>
  </dialog>`
}

function browse(panel: HTMLDialogElement, selected: () => number, set: (i: number) => void, signal: AbortSignal) {
  panel.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Enter' && (e.target as Element).matches('[data-template]')) {
      e.preventDefault()
      dismissModal(panel,String(selected()))
      return
    }
    const options = Array.from(panel.querySelectorAll<HTMLElement>('[data-shelf]:not([hidden]) [data-template]'))
    const start = options.findIndex(el => el === e.target)
    if (start < 0) return
    const direction = getComputedStyle(panel).direction === 'rtl' ? -1 : 1
    const first = options[0]!.offsetTop
    const span = options.filter(el => el.offsetTop === first).length
    const shift: Record<string,number> = {
      ArrowLeft: -direction, ArrowRight: direction, ArrowUp: -span, ArrowDown: span,
      Home: -start, End: options.length - start - 1,
    }
    const delta = shift[e.key]
    if (typeof delta !== 'number') return
    e.preventDefault()
    const choice = options[start + delta]
    if (choice) { set(Number(choice.dataset.template)); choice.focus() }
  }, { signal })
}

export function bindChooser(root: HTMLElement, signal: AbortSignal, current: () => number, create: (i: number) => void) {
  const panel = part<HTMLDialogElement>(root,'#doc-chooser')
  const trigger = part(root,'[data-tool=templates]')
  const change=flipGroup(panel,signal)
  const categories=Array.from(panel.querySelectorAll<HTMLElement>('[data-filter]'))
  const selection=fileLens(part(panel,'.doc-choice nav'),signal)
  let selected = current()
  function set(i: number) {
    selected = i
    panel.querySelectorAll<HTMLElement>('[data-template]').forEach(el => {
      const on = Number(el.dataset.template) === i
      el.tabIndex = on ? 0 : -1
      el.setAttribute('aria-pressed',String(on))
    })
  }
  function filter(type: string,animated=false) {
    const indexOf=categories.findIndex(el=>el.dataset.filter===type)
    const before=categories.findIndex(el=>el.getAttribute('aria-pressed')==='true')
    if(indexOf<0 || (animated && indexOf===before)) return
    const move=selection.begin(categories[indexOf]!,animated)
    categories.forEach(el => {
      el.setAttribute('aria-pressed',String(el.dataset.filter === type))
    })
    const shelves=()=>Array.from(panel.querySelectorAll<HTMLElement>('[data-shelf]'))
    const show=()=>shelves().forEach(el=>{el.hidden = type !== filters[0][0] && el.dataset.shelf !== type})
    if(animated) change(shelves,show)
    else show()
    const index = templates.findIndex(t => t.type === type)
    set(index !== -1 && templates[selected]!.type !== type ? index : selected)
    part(panel,'.doc-shelves').scrollTop = 0
    move?.()
  }
  modal(trigger,panel,signal)
  trigger.addEventListener('click', () => {
    panel.querySelectorAll<HTMLImageElement>('img:not([src])').forEach(img => { img.src = artwork(img.dataset.cover!) })
    selected = current()
    filter(filters[0][0])
    const selectedButton = part(panel,'[data-template][aria-pressed=true]')
    selectedButton.focus({preventScroll:true})
    selectedButton.scrollIntoView({block:'nearest'})
    anchorMorph(panel,trigger.closest('[hidden]')?root.querySelector('#doc-toolbar [data-overflow]'):trigger)
    travel(panel,'alert',true)
  }, {signal})
  browse(panel, () => selected, set, signal)
  panel.addEventListener('click', e => {
    const button = e.target instanceof Element ? e.target.closest('button') : null
    if (button?.dataset.template) set(Number(button.dataset.template))
    if (button?.dataset.filter) filter(button.dataset.filter,true)
    if (button?.hasAttribute('data-cancel') || panel === e.target) dismissModal(panel)
    if (button?.hasAttribute('data-create')) dismissModal(panel,String(selected))
  }, {signal})
  panel.addEventListener('dblclick', e => {
    if (e.target instanceof Element && e.target.closest('[data-template]')) dismissModal(panel,String(selected))
  }, {signal})
  panel.addEventListener('close', () => {
    selection.clear()
    if (panel.returnValue !== '') create(Number(panel.returnValue))
    if (trigger.closest('[hidden]')) part(root,'#doc-toolbar [data-overflow]').focus({preventScroll:true})
  }, {signal})
}
