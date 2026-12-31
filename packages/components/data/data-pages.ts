import { word } from '../shared/copy.js'
import { contentMotion } from '../../dom/transitions.js'
import { listen } from './data-events.js'

interface PageWindow<T> {
  total: number
  initial: number
  prefix: string
  load: (page: number, signal: AbortSignal) => Promise<T>
  show: (page: number, data: T) => void
}

function pageView(root: HTMLElement, signal: AbortSignal, prefix: string, total: number) {
  const numbers = root.querySelector<HTMLElement>('[data-numbers]')!
  const previous = root.querySelector<HTMLAnchorElement>('[data-previous]')!
  const next = root.querySelector<HTMLAnchorElement>('[data-next]')!
  const position = root.querySelector('output')!
  const slide = contentMotion(signal)
  function link(item: HTMLAnchorElement, n: number) {
    const valid = n >= 1 && n <= total
    item.dataset.page = String(n)
    item.setAttribute('aria-disabled',String(!valid))
    if (valid) {
      item.href = '#' + prefix + n
      item.removeAttribute('role')
    } else {
      item.removeAttribute('href')
      item.setAttribute('role','link')
    }
  }
  return (page: number, direction: number) => {
    const replaceFocus = numbers.contains(document.activeElement)
    const controls: HTMLElement[] = []
    let prior = 0
    for (const n of new Set([1,page-1,page,page+1,total])) {
      if (n < 1 || n > total) continue
      if (n - prior > 1) {
        const dots = document.createElement('span')
        dots.textContent = '…'
        controls.push(dots)
      }
      const item = document.createElement('a')
      item.textContent = String(n)
      item.setAttribute('aria-label',word(root,'page',{n},String(n)))
      link(item,n)
      if (n === page) item.setAttribute('aria-current','page')
      controls.push(item)
      prior = n
    }
    numbers.replaceChildren(...controls)
    link(previous,page-1)
    link(next,page+1)
    position.value = word(root,'position',{page,total},'{page} / {total}')
    if (replaceFocus) numbers.querySelector<HTMLAnchorElement>('[aria-current]')?.focus({preventScroll:true})
    slide(root.querySelector<HTMLElement>('[data-results]')!, direction)
  }
}

function pageHistory(root: HTMLElement, prefix: string, initial: number) {
  function current() {
    const hash = location.hash
    return hash.startsWith('#'+prefix) ? Number(hash.slice(prefix.length + 1)) : initial
  }
  function origin() {
    const source = document.activeElement
    return source instanceof HTMLElement && root.contains(source) ?
      source.dataset.origin ?? source.dataset.page : undefined
  }
  function append(page: number, key: string | undefined) {
    if (current() === page) return
    const hash = '#' + prefix + page
    try {
      history.replaceState({...history.state, vqPage:{prefix,key}},'')
      history.pushState(null,'',hash)
    } catch {
      location.hash = hash
    }
  }
  function restore() {
    const saved = history.state?.vqPage
    if (!saved || saved.prefix !== prefix || !saved.key) return
    const controls = root.querySelectorAll<HTMLElement>('[data-origin],[data-page]')
    for (const element of controls) {
      if ((element.dataset.origin ?? element.dataset.page) === saved.key && element.offsetWidth) {
        element.focus({preventScroll:true})
        break
      }
    }
  }
  // Other gallery cards own their anchors. A popstate for a different
  // control must not cancel this pager's request or reset its page.
  function target() {
    if (location.hash.startsWith('#'+prefix) || history.state?.vqPage?.prefix === prefix) return current()
    return 0
  }
  // A failed traversal has already moved the browser. Keep its focus
  // metadata and forward entries, and reuse this same slot on retry.
  function align(page: number) {
    const route = target()
    if (!page || !route || route === page) return
    const hash = '#' + prefix + page
    try { history.replaceState(history.state, '', hash) }
    catch { location.replace(hash) }
  }
  return {current, origin, append, restore, target, align}
}

function pageEvents(root: HTMLElement, input: HTMLInputElement, go: (value: number, back?: boolean, key?: string) => void,
  error: (message: string) => void, total: number, signal: AbortSignal) {
  listen(signal,root,'click',e => {
    if (e.button || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
    const link = e.target instanceof Element && e.target.closest<HTMLAnchorElement>('a[data-page]')
    if (!link || !link.hasAttribute('href')) return
    e.preventDefault()
    go(Number(link.dataset.page), false, link.dataset.origin ?? link.dataset.page)
  })
  listen(signal,root,'submit',event => {
    event.preventDefault()
    const value = input.value.trim()
    if (!/^\d+$/.test(value) || Number(value)<1 || Number(value)>total) {
      input.setAttribute('aria-invalid','true')
      input.focus({preventScroll:true})
      error(word(root,'invalidPage',{total},'1–{total}'))
    } else go(Number(value))
  })
}

function validWindow<T>(config: PageWindow<T>) {
  const {total, initial} = config
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(initial) || initial < 1 || initial > total) {
    throw new RangeError('Invalid page window')
  }
  return config
}

function pageElements(root: HTMLElement) {
  return {
    input: root.querySelector<HTMLInputElement>('input[data-jump]')!,
    status: root.querySelector<HTMLElement>('[role=status]')!,
    retry: root.querySelector<HTMLButtonElement>('[data-retry]')!,
    content: root.querySelector<HTMLElement>('[data-results]')!,
  }
}

/** Only a successful, current response changes the visible page and browser
 * history. The host owns data. No business content goes into history.state. */
export function bindPageWindow<T>(root: HTMLElement, signal: AbortSignal, config: PageWindow<T>) {
  const {total,initial,prefix,load,show} = validWindow(config)
  const pages = pageView(root,signal,prefix,total)
  const history = pageHistory(root,prefix,initial)
  const {input,status,retry,content} = pageElements(root)
  let current = 0, edits = 0, restoring = false
  let retryRequest: (() => void) | undefined
  let active: AbortController | undefined
  const cancel = () => {
    active?.abort()
    active = undefined
    content.removeAttribute('aria-busy')
  }
  const error = (message:string, repair = true) => {
    if (repair && active && restoring) history.align(current)
    cancel()
    status.textContent = message
    retryRequest = undefined
    if (document.activeElement === retry) input.focus({preventScroll:true})
    retry.hidden = true
  }
  // Capture the initiating control before the asynchronous load. WebKit
  // can clear focus when a pointer activates a retry button.
  async function go(page: number, back = false, key = history.origin()) {
    if (signal.aborted || !Number.isSafeInteger(page) || page < 1 || page > total) return
    input.removeAttribute('aria-invalid')
    error('', !back)
    if (page === current) return
    restoring = back
    const draft = edits
    const task = active = new AbortController()
    content.setAttribute('aria-busy','true')
    status.textContent = word(root,'loadingPage',{page},'{page}…')
    let data: T
    try { data = await load(page, task.signal) }
    catch {
      if (task.signal.aborted) return
      error(word(root,'failedPage',{page}))
      retryRequest = () => void go(page, back, key)
      retry.hidden = false
      return
    }
    if (task.signal.aborted || signal.aborted) return
    active = undefined
    if (back) history.align(page)
    else history.append(page,key)
    show(page,data)
    pages(page,current ? page-current : 0)
    current = page
    if (edits === draft) input.value = String(page)
    error('')
    if (back) history.restore()
  }
  wirePages(root,signal,{input,retry,total,go,error,cancel,repeat:()=>retryRequest?.(),current:history.target,
    edit() { edits++; if (!active || !restoring) error('') }})
  const start = history.current()
  void go(Number.isSafeInteger(start) && start > 0 && start <= total ? start : initial,true)
  return { go: (page: number, back = false) => go(page,back), current: () => current }
}

interface PageActions {
  input: HTMLInputElement
  retry: HTMLButtonElement
  total: number
  go: (page:number, back?:boolean, key?:string)=>Promise<void>
  error: (message:string)=>void
  edit: ()=>void
  cancel: ()=>void
  repeat: ()=>void
  current: ()=>number
}
function wirePages(root: HTMLElement, signal:AbortSignal, actions: PageActions) {
  const {input,retry,total,go,error,cancel,repeat,current} = actions
  pageEvents(root,input,go,error,total,signal)
  // Editing supersedes an outstanding jump before the next Enter. A history
  // restore still owns the results, but must leave the new draft untouched.
  listen(signal,input,'input',()=>{
    input.removeAttribute('aria-invalid')
    actions.edit()
  })
  listen(signal,retry,'click',repeat)
  listen(signal,window,'popstate',()=>void go(current(),true))
  listen(signal,root,'keydown',e=>{
    if (!e.isComposing && e.key === 'Escape') {
      error(word(root,'cancelPage'))
      input.removeAttribute('aria-invalid')
    }
  })
  signal.addEventListener('abort',cancel,{once:true})
}
