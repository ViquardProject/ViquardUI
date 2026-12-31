import { word } from '../shared/copy.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { listen } from './data-events.js'

export interface CollectionItem {
  key: string
  title: string
  detail: string
  disabled?: boolean
}

interface CollectionOptions {
  items: readonly CollectionItem[]
  open: (item: CollectionItem) => void
  more: (item: CollectionItem, trigger: HTMLButtonElement) => void
  changed: (keys: ReadonlySet<string>, eligible: number, hidden: number) => void
}

class Collection {
  values: readonly CollectionItem[] = []
  visible: readonly CollectionItem[] = []
  selected = new Set<string>()
  anchor: string | undefined
  predicate = (_: CollectionItem) => true

  constructor(readonly options: CollectionOptions) {
    this.replace(options.items)
  }
  replace(items: readonly CollectionItem[]) {
    const keys = new Set(items.map(item => item.key))
    if (keys.size !== items.length) throw new RangeError('Collection keys must be unique')
    this.values = items
    this.visible = items.filter(this.predicate)
    this.selected = new Set(items.filter(i => !i.disabled && this.selected.has(i.key)).map(i=>i.key))
    if (!this.visible.some(item=>item.key===this.anchor && !item.disabled)) this.anchor = undefined
  }
  choose(index: number, checked: boolean, shift: boolean) {
    const target = this.visible[index]
    if (!target || target.disabled) return
    const start = shift ? this.visible.findIndex(item=>item.key===this.anchor) : -1
    if (start < 0) this.anchor = target.key
    const lo = start < 0 ? index : Math.min(start,index)
    for (let i = lo; i <= Math.max(index,start); i++) {
      const item = this.visible[i]!
      if (item.disabled) continue
      if (checked) this.selected.add(item.key)
      else this.selected.delete(item.key)
    }
  }
  notify() {
    let eligible = 0, hidden = this.selected.size
    for (const item of this.visible) {
      if (!item.disabled) eligible++
      if (this.selected.has(item.key)) hidden--
    }
    this.options.changed(new Set(this.selected), eligible, hidden)
  }
}

function line() {
  const row = document.createElement('li')
  row.innerHTML = '<label><input type="checkbox"></label><button type="button" data-open>' +
    '<span></span><small></small></button><button type="button" data-more>•••</button>'
  return row
}

function write(node: Element, text: string) {
  const child = node.firstChild
  if (child instanceof Text) {
    if (child.data !== text) child.data = text
  } else node.textContent = text
}

function update(view:HTMLElement, row: HTMLLIElement, item: CollectionItem, index: number, model: Collection) {
  const checked = model.selected.has(item.key)
  const input = row.querySelector('input')!
  if (input.checked !== checked) input.checked = checked
  const same = row.dataset.key === item.key
  // Animate a user selection, never a recycled slot's previous selection.
  if (!same) row.removeAttribute('data-selecting')
  if (checked !== row.hasAttribute('data-selected')) {
    if (same) row.toggleAttribute('data-selecting',true)
    row.toggleAttribute('data-selected',checked)
  }
  const count = String(model.visible.length), pos = String(index+1)
  if (row.getAttribute('aria-setsize') !== count) row.setAttribute('aria-setsize',count)
  if (row.getAttribute('aria-posinset') !== pos) {
    row.setAttribute('aria-posinset',pos)
    row.style.top = 'calc(var(--vq-card-height) * ' + index + ')'
  }
  if (!same) row.dataset.key = item.key
  const name = item.title + ' ' + item.detail
  const disabled = !!item.disabled
  const label=word(view,'selectItem',{name},name)
  // The same accessible name can come from different title/detail pairs.
  write(row.querySelector('span')!,item.title)
  write(row.querySelector('small')!,item.detail)
  if (same && input.disabled === disabled && input.getAttribute('aria-label') === label) return
  const main = row.querySelector<HTMLButtonElement>('[data-open]')!
  const more = row.querySelector<HTMLButtonElement>('[data-more]')!
  if (input.disabled !== disabled) {
    row.toggleAttribute('data-disabled',disabled)
    input.disabled = more.disabled = main.disabled = disabled
  }
  input.setAttribute('aria-label',label)
  main.setAttribute('aria-label',word(view,'openItem',{name},name))
  more.setAttribute('aria-label',word(view,'moreItem',{name},name))
}

function reconcile(view: HTMLElement, list: HTMLOListElement, model: Collection, first: number, count: number) {
  const items = model.visible.slice(first,first + count)
  const wanted = new Set(items.map(item=>item.key))
  const mounted = new Map<string,HTMLLIElement>(), pool: HTMLLIElement[] = []
  const active = document.activeElement
  for (const row of list.querySelectorAll('li')) {
    const key = row.dataset.key!
    if (wanted.has(key)) mounted.set(key,row)
    else {
      if (row.contains(active)) view.focus({preventScroll:true})
      pool.push(row)
    }
  }
  // Home/End rebind the entire window in place. On a small scroll move
  // only exiting slots, leaving the focused, retained row connected.
  if (mounted.size) for (const row of pool) row.remove()
  let before = list.firstElementChild, used = 0
  for (const [offset,item] of items.entries()) {
    const row = mounted.get(item.key) ?? pool[used++] ?? line()
    update(view,row,item,first + offset,model)
    if (before !== row) list.insertBefore(row,before)
    before = row.nextElementSibling
  }
  while (before) {
    const extra = before
    before = before.nextElementSibling
    extra.remove()
  }
}

function windowedList(view: HTMLElement, model: Collection, signal: AbortSignal) {
  const list = view.querySelector('ol')!
  const metric = view.querySelector<HTMLElement>('[data-height]')!
  let height = 56, frame = 0, painted = -1
  const index = () => Math.floor(view.scrollTop / height)
  function paint(scroll = view.scrollTop, size = view.clientHeight) {
    cancelFrame(frame)
    frame = 0
    if (signal.aborted) return
    painted = Math.floor(scroll / height)
    const count = Math.ceil(size / height) + 3
    const first = Math.max(0,Math.min(painted-1,model.visible.length - count))
    const extent = model.visible.length * height + 'px'
    if (list.style.height !== extent) list.style.height = extent
    reconcile(view,list,model,first,count)
  }
  function resize() {
    const start = index()
    const size = parseFloat(getComputedStyle(metric).height)
    if (size && size !== height) {
      height = size
      list.style.height = model.visible.length * height + 'px'
      view.scrollTop = start * height
    }
    paint()
  }
  // Keyboard jumps paint synchronously to hand focus to the new row.
  // Skip the deferred scroll notification for the very same window.
  listen(signal,view,'scroll',()=>{
    if (!frame && index() !== painted) frame = requestFrame(()=>paint())
  })
  const observer = typeof ResizeObserver==='undefined' ? null : new ResizeObserver(resize)
  observer?.observe(view)
  observer?.observe(metric)
  if (!observer) listen(signal,window,'resize',resize)
  signal.addEventListener('abort',()=>{ observer?.disconnect(); cancelFrame(frame) },{once:true})
  resize()
  return {paint,index,step:()=>height}
}

function focusIndex(view: HTMLElement, list: ReturnType<typeof windowedList>, model: Collection, next: number) {
  const count = model.visible.length
  const start = Math.min(Math.max(next,0),count-1)
  let index = start
  while (model.visible[index]?.disabled) index++
  if (index >= count) {
    index = start
    while (model.visible[index]?.disabled) index--
  }
  if (index < 0) return view.focus({preventScroll:true})
  const top = index * list.step(), scroll = view.scrollTop, size = view.clientHeight
  const target = top < scroll ? top : Math.max(scroll,top + list.step() - size)
  list.paint(target,size)
  if (target !== scroll) view.scrollTop = target
  view.querySelector<HTMLInputElement>('li[aria-posinset="' + (index+1) + '"] input')?.focus({preventScroll:true})
}

function selectionEvents(view: HTMLElement, list: ReturnType<typeof windowedList>, model: Collection, signal: AbortSignal) {
  listen(signal,view,'click',event=>{
    if (!(event.target instanceof HTMLElement)) return
    const row = event.target.closest('li')
    if (!row) return
    const index = Number(row.getAttribute('aria-posinset')) - 1
    const item = model.visible[index]
    if (!item || item.disabled) return
    const button = event.target.closest('button')
    if (button?.hasAttribute('data-more')) model.options.more(item,button)
    else if (button) model.options.open(item)
    else if (event.target instanceof HTMLInputElement) {
      model.choose(index,event.target.checked,event.shiftKey)
      model.notify()
      list.paint()
    }
  })
  listen(signal,view,'keydown',event=>{
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const row = event.target instanceof HTMLElement ? event.target.closest('li') : null
    const from = row ? Number(row.getAttribute('aria-posinset')) - 1 : list.index()
    const last = model.visible.length - 1
    const size = Math.max(1,Math.floor(view.clientHeight / list.step()))
    const targets:Record<string,number> = {
      Home:0, End:last, ArrowUp:from-1, ArrowDown:from+1, PageUp:from-size, PageDown:from+size
    }
    let next = targets[event.key]
    if (event.key === ' ' && event.shiftKey && event.target instanceof HTMLInputElement) next = from
    if (typeof next !== 'number') return
    event.preventDefault()
    // At a boundary, search inward. Preserve the travel direction for
    // interior targets and the anchor for Shift+Home / Shift+End.
    const dir = next <= 0 ? 1 : next >= last ? -1 : next < from ? -1 : 1
    next = Math.min(last,Math.max(0,next))
    while (model.visible[next]?.disabled) next += dir
    if (!model.visible[next]) return
    if (event.shiftKey) {
      model.anchor ??= model.visible[from]?.key
      model.choose(next,true,true)
      model.notify()
    }
    focusIndex(view,list,model,next)
  })
}

/** A fixed-height window with stable business keys. No labels or selected
 * markup are cloned into an off-screen optical layer. */
export function bindCollection(view: HTMLElement, signal: AbortSignal, options: CollectionOptions) {
  const model = new Collection(options)
  const list = windowedList(view,model,signal)
  selectionEvents(view,list,model,signal)
  function render() {
    if (signal.aborted) return
    list.paint()
    model.notify()
  }
  function replace(items: readonly CollectionItem[]) {
    if (signal.aborted) return
    const row = document.activeElement?.closest('li')
    const focused = row && view.contains(row) ? Number(row.getAttribute('aria-posinset'))-1 : -1
    const active = model.visible[focused]?.key
    const start = list.index(), key = model.visible[start]?.key
    const offset = view.scrollTop - start * list.step()
    model.replace(items)
    view.querySelector('ol')!.style.height = model.visible.length * list.step() + 'px'
    const match = model.visible.findIndex(item=>item.key===key)
    const top = match < 0 ? Math.min(start,model.visible.length-1) : match
    view.scrollTop = top * list.step() + offset
    render()
    if (focused >= 0 && !row?.contains(document.activeElement)) {
      const same = model.visible.findIndex(item=>item.key===active)
      focusIndex(view,list,model,same < 0 ? focused : same)
    }
  }
  if (!signal.aborted) model.notify()
  return {
    replace,
    indexOf(keys: ReadonlySet<string>) { return model.visible.findIndex(item=>keys.has(item.key)) },
    filter(predicate: (item:CollectionItem)=>boolean) {
      if (signal.aborted) return
      model.predicate = predicate
      model.visible = model.values.filter(predicate)
      model.anchor = undefined
      view.scrollTop = 0
      render()
    },
    selectAll() {
      for (const item of model.visible) if (!item.disabled) model.selected.add(item.key)
      render()
    },
    clear() { model.selected.clear(); model.anchor = undefined; render() },
    focus(index:number) { if (!signal.aborted) focusIndex(view,list,model,index) }
  }
}
