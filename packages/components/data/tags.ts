import { escape } from '../../core/markup.js'
import { observeLayout } from '../../dom/scheduler.js'
import { flipGroup } from '../../dom/morph.js'
import { shrinkChip } from '../shared/value-motion.js'
import { copyAttr, word, type Copy } from '../shared/copy.js'

const symbols = {
  neutral: '', info: 'M8 7v5M8 4v.3', success: 'm3 8 3 3 7-7',
  warning: 'M8 3v6m0 3v.2', error: 'm4 4 8 8m0-8-8 8',
}
export interface TagOptions {
  label: string
  value?: string
  tone?: keyof typeof symbols
  /** Omit selected for a static label. */
  selected?: boolean
  removable?: boolean
  disabled?: boolean
}
export interface TagGroupOptions {
  label: string
  items: readonly TagOptions[]
  /** Upper bound on visible items before disclosure. Omit to wrap all. */
  limit?: number
}
export interface TagState {
  values: string[]
  selected: string[]
}
const defaults = { remove:'Remove {label}', more:'{count} more', less:'Show less', undo:'Undo removal',
  removed:'Removed {label}', restored:'Restored {label}' }

function glyph(path:string) {
  return '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor"' +
    ' stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>'
}

export function tagMarkup(item:TagOptions, copy:Copy = {}) {
  const {label, selected, disabled, removable} = item
  const tone = item.tone ?? 'neutral'
  if (!Object.hasOwn(symbols,tone) || !label.trim()) throw new TypeError('Invalid tag')
  const attr = disabled ? ' disabled' : ''
  const icon = symbols[tone] ? '<i>' + glyph(symbols[tone]) + '</i>' : ''
  const text = '<bdi data-tag-text>' + escape(label) + '</bdi>'
  const content = selected === undefined ? '<span>' + icon + text + '</span>' :
    '<button type="button" aria-pressed="' + !!selected + '"' + attr + '>' +
      '<i>' + glyph(symbols.success) + '</i>' + text + '</button>'
  const name = word(copy,'remove',{label},defaults.remove)
  const close = removable ? '<button type="button" data-tag-remove aria-label="' + escape(name) + '"' +
    attr + '>' + glyph(symbols.error) + '</button>' : ''
  return '<span class="vq-tag" data-tone="' + tone + '" data-value="' + escape(item.value ?? label) + '"' +
    (disabled ? ' data-disabled' : selected !== undefined || removable ? ' data-vq-rim' : '') + '>' + content + close + '</span>'
}

export function tagsMarkup(options:TagGroupOptions, copy:Copy = {}) {
  const { items, label, limit } = options
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) throw new RangeError('Invalid tag limit')
  const words = {...defaults,...copy}
  const more = limit ? '<button type="button" data-tag-more data-vq-rim aria-expanded="false" hidden></button>' : ''
  const history = items.some(item=>item.removable) ?
    '<button type="button" data-tag-undo data-vq-rim hidden>' + escape(words.undo) + '</button>' +
    '<span role="status" class="vq-tag-status"></span>' : ''
  return '<div class="vq-tags" role="group" aria-label="' + escape(label) + '" ' + copyAttr(words) +
    (limit ? ' data-limit="' + limit + '"' : '') + (history || limit ? ' tabindex="-1"' : '') + '>' +
    items.map(item => tagMarkup(item,words)).join('') + more + history + '</div>'
}

type Tag = HTMLElement

// Reserve a hit target for the disclosure before fitting labels. Measuring
// only the first 'limit' candidates also handles translation and font scaling.
function visibleCount(root:HTMLElement, items:Tag[], cap:number, more:HTMLButtonElement) {
  if (items.length<2) return cap
  const candidates = items.slice(0,cap)
  // Commit visibility and count together before the single layout read.
  for (const tag of candidates) if (tag.hidden) tag.hidden = false
  if (more.hidden) more.hidden = false
  const label = '+' + (items.length-1)
  if (more.textContent!==label) more.textContent = label
  const width = root.clientWidth
  if (!width) return cap
  const gap = parseFloat(getComputedStyle(root).columnGap) || 0
  const sizes = candidates.map(tag=>tag.offsetWidth)
  const total = sizes.reduce((sum,w)=>sum+w,0)+gap*(sizes.length-1)
  if (items.length<=cap && total<=width) return items.length
  let space = width-more.offsetWidth
  const end = sizes.findIndex(size=>(space-=gap+size)<0)
  return end===-1 ? candidates.length : Math.max(1,end)
}

function disclosure(root:HTMLElement, tags:()=>Tag[], signal:AbortSignal) {
  const cap = Number(root.dataset.limit)
  const more = root.querySelector<HTMLButtonElement>('[data-tag-more]')
  let expanded = false
  function layout() {
    if (!more || !cap) return
    const items = tags()
    const count = expanded && items.length>cap ? cap : visibleCount(root,items,cap,more)
    if (items.length <= count) expanded = false
    else if (items.slice(count).some(tag => tag.contains(document.activeElement))) expanded = true
    for (const [i,tag] of items.entries()) {
      const hide = !expanded && i>=count
      if (tag.hidden!==hide) tag.hidden = hide
    }
    const hidden = Math.max(0,items.length - count)
    const focus = !hidden && document.activeElement === more
    if (more.hidden !== !hidden) more.hidden = !hidden
    more.setAttribute('aria-expanded',String(expanded))
    const label = expanded ? word(root,'less') : '+' + hidden
    if (more.textContent!==label) more.textContent = label
    more.setAttribute('aria-label',word(root,expanded ? 'less' : 'more',{count:hidden}))
    if (focus) (items.at(-1)?.querySelector<HTMLButtonElement>('button:enabled') ?? root).focus({preventScroll:true})
  }
  let width = -1, font = ''
  if (cap) {
    observeLayout(signal,()=>{
      const size = root.clientWidth
      const text = getComputedStyle(root).fontSize
      if (size===width && text===font) return
      width = size
      font = text
      layout()
    },root)
    document.fonts?.addEventListener('loadingdone',layout,{signal})
  }
  function toggle() {
    if (!more) return
    const next = !expanded && tags().find(tag=>tag.hidden)
    const source = more.getBoundingClientRect()
    const visible = source.bottom > 0 && source.top < innerHeight
    const focused = root.contains(root.ownerDocument.activeElement)
    if (expanded && focused) more.focus({preventScroll:true})
    expanded = !expanded
    layout()
    // The disclosure follows the last tag. On a short screen, following
    // it during expansion would skip the newly revealed rows. On collapse
    // the same control can end up above the entire scrollport.
    if (!visible || more.hidden) return
    const target = next || more
    if (focused && next) next.querySelector<HTMLButtonElement>('button:enabled')?.focus({preventScroll:true})
    target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
  return { layout, toggle }
}

function commands(root:HTMLElement, signal:AbortSignal, order:Tag[], remove:(tag:Tag)=>void,
  restore:()=>void, toggle:()=>void, notify:()=>void) {
  function action(event:Event) {
    const button = event.target instanceof Element && event.target.closest('button')
    if (!button || button.matches(':disabled') || !root.contains(button)) return
    if (button.hasAttribute('data-tag-more')) return toggle()
    if (button.hasAttribute('data-tag-undo')) return restore()
    const tag = button.closest<Tag>('.vq-tag')
    if (!tag || !order.includes(tag)) return
    if (button.hasAttribute('data-tag-remove')) return remove(tag)
    button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed') !== 'true'))
    notify()
  }
  root.addEventListener('click',action,{signal})
  root.addEventListener('keydown',event=>{
    if (event.isComposing || event.repeat || (event.key !== 'Delete' && event.key !== 'Backspace')) return
    const tag = event.target instanceof HTMLElement && event.target.closest<Tag>('.vq-tag')
    if (!tag || !order.includes(tag) || !tag.querySelector('[data-tag-remove]:enabled')) return
    event.preventDefault()
    remove(tag)
  },{signal})
}

// WebKit may defer rejection of finished until after the next paint.
// Restore the chip and retire its outgoing rim in the same task.
function retire(exit?: Animation) {
  if (!exit) return
  const rim = (exit.effect as KeyframeEffect | null)?.target
  exit.cancel()
  if (rim?.classList.contains('vq-chip-retreat')) rim.remove()
}

/** Each button owns a single action. Hidden overflow remains part of the
 * selection. Restoring an item reuses its original node, value and state. */
export function bindTags(root:HTMLElement, signal:AbortSignal, change?:(state:TagState)=>void) {
  const order = root.matches('.vq-tag') ? [root] : Array.from(root.querySelectorAll<Tag>('.vq-tag'))
  const history: Tag[] = []
  const departures = new WeakMap<Tag,Animation>()
  const tags = () => order.filter(tag => !history.includes(tag))
  const state = ():TagState => {
    const all = tags(), value = (el:Tag) => el.dataset.value!
    return {values:all.map(value), selected:all.filter(el=>el.querySelector('[aria-pressed=true]')).map(value)}
  }
  if (signal.aborted) return state
  const chips = disclosure(root,tags,signal), move = flipGroup(root,signal)
  const more = root.querySelector<HTMLButtonElement>('[data-tag-more]')
  const undo = root.querySelector<HTMLButtonElement>('[data-tag-undo]')
  const status = root.querySelector<HTMLElement>('.vq-tag-status')
  const visible = () => [...tags(),more,undo].filter((el):el is HTMLElement=>!!el && !el.hidden)
  function announce(tag:Tag, key:string) {
    if (status) status.textContent = word(root,key,{label:tag.querySelector('[data-tag-text]')!.textContent!})
    change?.(state())
  }
  function restore() {
    const tag = history.at(-1)
    if (!tag || !undo) return
    retire(departures.get(tag))
    move(visible,()=>{
      history.pop()
      const next = order.slice(order.indexOf(tag)+1).find(item=>item.parentNode === root)
      root.insertBefore(tag,next ?? more ?? undo)
      undo.hidden = !history.length
      chips.layout()
    })
    const target = tag.hidden ? more : tag.querySelector<HTMLButtonElement>('[data-tag-remove]')
    target?.focus({preventScroll:true})
    announce(tag,'restored')
  }
  function remove(tag:Tag) {
    const index = tags().indexOf(tag)
    if (index < 0) return
    const exit = shrinkChip(tag,signal,root===tag ? undefined : root)
    if (exit) {
      departures.set(tag,exit)
      const clear = () => { if (departures.get(tag)===exit) departures.delete(tag) }
      void exit.finished.then(clear,clear)
    }
    move(visible,()=>{
      history.push(tag)
      tag.remove()
      if (undo) undo.hidden = false
      chips.layout()
    })
    const rest = tags().filter(item=>!item.hidden)
    const next = [...rest.slice(index),...rest.slice(0,index).reverse()]
      .find(item=>item.querySelector('button:enabled'))
    const target = next?.querySelector<HTMLButtonElement>('button:enabled') ?? undo ?? root
    if (target.isConnected) target.focus({preventScroll:true})
    announce(tag,'removed')
  }
  commands(root,signal,order,remove,restore,()=>move(visible,chips.toggle),()=>change?.(state()))
  chips.layout()
  return state
}
