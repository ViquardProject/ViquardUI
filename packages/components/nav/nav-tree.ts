import { word } from '../shared/copy.js'
import { folderMotion } from './nav-disclosure.js'

/** Keys are unique across the entire tree, including lazily supplied subtrees. */
export interface TreeItem {
  readonly key: string
  readonly label: string
  readonly children?: readonly TreeItem[] | ((signal: AbortSignal) => Promise<readonly TreeItem[]>)
}
export interface TreeOptions {
  readonly selected?: string
  readonly expanded?: readonly string[]
  readonly activate: (key: string) => void
}

type Item = {
  source: TreeItem
  el: HTMLElement
  children?: HTMLElement
  move?: (expanded: boolean) => void
  request?: AbortController
}

function treeKeys(root: HTMLElement, signal: AbortSignal, active: () => HTMLElement | undefined,
  expand: (el: HTMLElement, open: boolean) => void, choose: (el: HTMLElement) => void) {
  let prefix = '', last = 0
  root.addEventListener('keydown', e => {
    const row = active()
    if (!row || e.target !== row || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    const rows = Array.from(root.querySelectorAll<HTMLElement>('[role=treeitem]'))
      .filter(el => !el.closest('[hidden],[inert]'))
    const i = rows.indexOf(row)
    if (i < 0) return
    const rtl = getComputedStyle(root).direction === 'rtl'
    const open = row.getAttribute('aria-expanded')
    let next: HTMLElement | undefined | null
    switch (e.key) {
      case 'ArrowUp': next = rows[i - 1]; break
      case 'ArrowDown': next = rows[i + 1]; break
      case 'Home': next = rows[0]; break
      case 'End': next = rows[rows.length - 1]; break
      case 'Enter':
      case ' ': choose(row); break
      case rtl ? 'ArrowLeft' : 'ArrowRight':
        if (open === 'false') expand(row, true)
        else if (open) next = row.querySelector('[role=treeitem]')
        break
      case rtl ? 'ArrowRight' : 'ArrowLeft':
        if (open === 'true') expand(row, false)
        else next = row.parentElement?.closest('[role=treeitem]')
        break
      default: {
        if (e.key.length !== 1) return
        const key = e.key.toLocaleLowerCase()
        prefix = (e.timeStamp - last < 500 && prefix !== key ? prefix : '') + key
        last = e.timeStamp
        next = rows.slice(i+1).concat(rows.slice(0,i+1)).find(item =>
          item.getAttribute('aria-label')?.toLocaleLowerCase().startsWith(prefix))
      }
    }
    e.preventDefault()
    if (next) {
      next.focus({preventScroll:true})
      next.firstElementChild?.scrollIntoView({block:'nearest',inline:'nearest'})
    }
  }, { signal })
}

function treeRow(item: TreeItem, selected: boolean, level: number) {
  const row = document.createElement('div')
  row.setAttribute('role', 'treeitem')
  row.dataset.key = item.key
  row.setAttribute('aria-label', item.label)
  row.setAttribute('aria-level', String(level))
  row.setAttribute('aria-selected', String(selected))
  row.tabIndex = -1
  const label = document.createElement('span')
  label.textContent = item.label
  label.dataset.vqTip = item.label
  row.append(label)
  return row
}

/** A visible item owns DOM focus. Closed branches never retain a second tab stop. */
export function bindTree(tree: HTMLElement, data: readonly TreeItem[], signal: AbortSignal, options: TreeOptions) {
  const view = new TreeView(tree,signal,options)
  view.replace(data)
  return { replace: (next: readonly TreeItem[]) => view.replace(next),
    expand: (key:string, open:boolean) => view.setExpanded(key,open) }
}

class TreeView {
  private items = new Map<string, Item>()
  private opened: Set<string>
  private selected: string | undefined
  private focus: HTMLElement | undefined
  private lifetime = new AbortController()

  constructor(private tree: HTMLElement, private signal: AbortSignal, private options: TreeOptions) {
    this.opened = new Set(options.expanded)
    this.selected = options.selected
    tree.setAttribute('role','tree')
    tree.classList.add('vq-tree')
    tree.addEventListener('focusin', e => {
      if (e.target instanceof HTMLElement && e.target.matches('[role=treeitem]')) this.tab(e.target)
    }, { signal })
    tree.addEventListener('click', e => {
      const row = e.target instanceof Element && e.target.closest<HTMLElement>('[role=treeitem]')
      if (!row || row.closest('[inert],[hidden]')) return
      row.focus({preventScroll:true})
      this.choose(row)
    }, { signal })
    treeKeys(tree,signal,() => this.focus,this.expand.bind(this),this.choose.bind(this))
    signal.addEventListener('abort',() => this.release(),{ once:true })
  }
  setExpanded(key: string, value:boolean) {
    const item = this.items.get(key)
    if (item) this.expand(item.el,value)
  }
  private tab(row: HTMLElement | undefined) {
    if (this.focus) this.focus.tabIndex = -1
    this.focus = row
    if (row) row.tabIndex = 0
  }
  private add(parent: HTMLElement, nodes: readonly TreeItem[], level: number) {
    for (const [index,source] of nodes.entries()) {
      if (this.items.has(source.key)) throw new Error('Duplicate tree key ' + source.key)
      const el = treeRow(source, this.selected === source.key, level)
      el.setAttribute('aria-posinset',String(index+1))
      el.setAttribute('aria-setsize',String(nodes.length))
      const item: Item = { el, source }
      parent.append(el)
      this.items.set(source.key,item)
      if (!source.children || typeof source.children !== 'function' && !source.children.length) continue
      const group = document.createElement('div')
      group.setAttribute('role','group')
      group.hidden = !this.opened.has(source.key)
      el.setAttribute('aria-expanded',String(!group.hidden))
      el.append(group)
      item.children = group
      if (typeof source.children !== 'function') this.add(group,source.children,level+1)
      else if (!group.hidden && !el.closest('[role=group][hidden]')) void this.load(item,level+1)
    }
  }
  private reveal(item: Item, open: boolean) {
    if (!item.move) item.move = folderMotion(item.el,item.children!,this.lifetime.signal)
    item.move(open)
  }
  private async load(item: Item, level: number) {
    const children = item.source.children
    const group = item.children
    if (typeof children !== 'function' || !group || group.firstChild || item.request) return
    const request = item.request = new AbortController()
    group.hidden = true
    item.el.setAttribute('aria-expanded','true')
    item.el.firstElementChild!.setAttribute('data-vq-status',word(item.el,'loadingTree'))
    item.el.setAttribute('aria-busy','true')
    item.el.removeAttribute('aria-description')
    try {
      const nodes = await children(request.signal)
      if (request.signal.aborted || item.request !== request) return
      this.add(group,nodes,level)
      if (!nodes.length) item.el.removeAttribute('aria-expanded')
      else {
        this.reveal(item,true)
        this.resume(item)
      }
    } catch {
      if (request.signal.aborted) return
      this.expand(item.el,false)
      const message=word(item.el,'failedTree')
      item.el.firstElementChild!.setAttribute('data-vq-status',message)
      item.el.setAttribute('aria-description',message)
    } finally {
      if (item.request === request) {
        delete item.request
        item.el.removeAttribute('aria-busy')
      }
    }
  }
  private resume(item: Item) {
    for (const row of item.children!.querySelectorAll<HTMLElement>('[aria-expanded=true]')) {
      if (row.closest('[role=group][hidden],[inert]')) continue
      const entry = this.items.get(row.dataset.key!)
      if (entry) void this.load(entry,Number(row.getAttribute('aria-level'))+1)
    }
  }
  private stop(item: Item) {
    item.request?.abort()
    delete item.request
    item.el.removeAttribute('aria-busy')
  }
  private expand(row: HTMLElement, open: boolean) {
    const item = this.items.get(row.dataset.key!)
    if (!item?.children || !row.hasAttribute('aria-expanded')) return
    if (open) {
      this.opened.add(item.source.key)
      if (!item.children.firstChild && typeof item.source.children === 'function') {
        void this.load(item,Number(row.getAttribute('aria-level'))+1)
        return
      }
      this.reveal(item,true)
      this.resume(item)
    } else {
      if (this.focus && item.children.contains(this.focus)) this.tab(row)
      if (item.children.contains(document.activeElement)) row.focus({preventScroll:true})
      this.opened.delete(item.source.key)
      for (const node of item.children.querySelectorAll<HTMLElement>('[aria-busy=true]')) {
        const child = this.items.get(node.dataset.key!)
        if (child) this.stop(child)
      }
      this.stop(item)
      if (item.children.hidden) row.setAttribute('aria-expanded','false')
      else this.reveal(item,false)
    }
  }
  private choose(row: HTMLElement) {
    if (row.hasAttribute('aria-expanded')) return this.expand(row,row.getAttribute('aria-expanded') !== 'true')
    if (this.selected !== undefined) this.items.get(this.selected)?.el.setAttribute('aria-selected','false')
    this.selected = row.dataset.key!
    row.setAttribute('aria-selected','true')
    this.options.activate(this.selected)
  }
  private release() {
    this.lifetime.abort()
    for (const item of this.items.values()) item.request?.abort()
    this.items.clear()
  }
  replace(nodes: readonly TreeItem[]) {
    if (this.signal.aborted) return
    const focused = this.tree.contains(document.activeElement)
    const keys: string[] = []
    for (let el = this.focus; el; el = el.parentElement?.closest<HTMLElement>('[role=treeitem]') ?? undefined) {
      keys.push(el.dataset.key!)
    }
    if (this.selected !== undefined) keys.push(this.selected)
    // Transfer focus before removing any child. An empty replacement also
    // retains a single Tab entry until the next batch of rows arrives.
    const scroll = this.tree.scrollTop
    this.tree.tabIndex = -1
    if (focused) this.tree.focus({preventScroll:true})
    this.release()
    this.tree.replaceChildren()
    this.lifetime = new AbortController()
    this.add(this.tree,nodes,1)
    const target = keys.map(k => this.items.get(k)?.el).find(el => el && !el.closest('[role=group][hidden]'))
    this.tab(target ?? this.tree.querySelector<HTMLElement>('[role=treeitem]') ?? undefined)
    if (!this.focus) this.tree.tabIndex = 0
    this.tree.scrollTop = scroll
    if (focused) this.focus?.focus({preventScroll:true})
  }
}
