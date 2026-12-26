import { stackMotion, tabMotion } from '../../dom/transitions.js'

export interface DetailOptions {
  /** Supply one immutable request per route, keeping fetching and decoding in the host. */
  readonly load: (key: string, signal: AbortSignal) => Promise<string>
  readonly pending: string
  readonly error: string
  readonly empty: string
}

function field(root: HTMLElement, name: string) {
  const el = root.querySelector<HTMLElement>('[data-'+name+']')
  if (!el) throw new Error('Missing detail element: '+name)
  return el
}

function detailView(root: HTMLElement, signal: AbortSignal, empty: () => void) {
  const list = field(root,'master'), detail = field(root,'detail')
  const back = field(detail,'back'), body = field(detail,'detail-body')
  const stack = stackMotion(list,detail,signal)
  let wide: boolean | undefined, open = false
  const read = (width: number) => {
    if (!width) return
    const next = width >= 32 * parseFloat(getComputedStyle(root).fontSize)
    if (wide === next) return
    const moveFocus = !next && (open ? list : detail).contains(document.activeElement)
    wide = next
    root.toggleAttribute('data-parallel',wide)
    stack(open,false)
    if (wide) {
      list.hidden = detail.hidden = list.inert = detail.inert = false
      if (!open) empty()
    } else if (moveFocus) {
      const target = open ? back : field(list,'master-title')
      target.focus({preventScroll:true})
    }
  }
  const measure = () => read(root.offsetWidth)
  // The gallery can change all columns on resize. Use its completed layout
  // instead of forcing another synchronous document layout in window.resize.
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) read(Math.round(entry.borderBoxSize?.[0]?.inlineSize ?? root.offsetWidth))
    })
    observer.observe(root)
    signal.addEventListener('abort',() => observer.disconnect(),{once:true})
  } else window.addEventListener('resize',measure,{signal})
  measure()
  let departure: Animation | undefined
  return (next: boolean, focus: boolean) => {
    const change = next !== open
    open = next
    if (next && back.hidden) back.hidden = false
    if (!wide && change) stack(next,focus)
    if (next) departure = undefined
    if (!next) {
      body.setAttribute('aria-busy','false')
      const departing = departure = wide ? undefined : detail.getAnimations?.()[0]
      if (!departing) empty()
      else {
        const clear = () => {
          if (departure !== departing || signal.aborted) return
          departure = undefined
          empty()
        }
        void departing.finished.then(clear,clear)
      }
    }
    if (next && focus) back.focus({preventScroll:true})
  }
}

function detailContent(root: HTMLElement, signal: AbortSignal) {
  const body = field(root,'detail-body'), retry = field(root,'retry')
  const enter = tabMotion(signal)
  return (message: string, pending: boolean, failed = false) => {
    // Back-to-back selections may share the same pending text and animation.
    if (body.textContent === message && body.getAttribute('aria-busy') === String(pending) &&
      retry.hidden === !failed) return
    body.textContent = message
    body.setAttribute('aria-busy',String(pending))
    if (retry.hidden === failed) retry.hidden = !failed
    if (message) enter(body)
  }
}

function markCurrent(list: HTMLElement, id: string) {
  const rows = list.querySelectorAll<HTMLElement>('[data-key]')
  const entries = Array.from(rows).filter(el => !el.matches(':disabled,[aria-disabled=true],[hidden]'))
  const target = entries.find(el => el.dataset.key === id)
  for (const el of rows) if (el !== target) el.removeAttribute('aria-current')
  if (target && target.getAttribute('aria-current') !== 'page') target.setAttribute('aria-current','page')
  return {entries,target}
}

/** Pair the host route with a unique request. Re-entering the same route after
 * returning, or retrying it, must still invalidate a late result. */
export function bindDetails(root: HTMLElement, signal: AbortSignal, options: DetailOptions) {
  const list = field(root,'master'), title = field(root,'detail-title')
  const retry = field(root,'retry')
  const render = detailContent(root,signal)
  const display = detailView(root,signal,() => {
    if (title.textContent !== options.empty) title.textContent = options.empty
    const back = field(root,'back')
    if (!back.hidden) back.hidden = true
    render('',false)
  })
  let key: string | undefined, active: AbortController | undefined, top = 0, index = 0
  list.addEventListener('scroll',() => {
    if (!list.hidden && !list.inert) top = list.scrollTop
  },{signal})
  async function load(id: string) {
    active?.abort()
    const job = active = new AbortController()
    render(options.pending,true)
    const current = () => active === job && !job.signal.aborted && key === id
    try {
      const message = await options.load(id,job.signal)
      if (current()) render(message,false)
    } catch {
      if (current()) render(options.error,false,true)
    } finally {
      if (active === job) active = undefined
    }
  }
  const show = (id: string, focus = true) => {
    if (signal.aborted) return
    if (id && id !== key && !list.hidden && !list.inert) top = list.scrollTop
    const {entries,target} = markCurrent(list,id)
    if (!target) {
      display(false,focus)
      active?.abort()
      if (key) list.scrollTop = top
      if (key && focus) {
        const prior = entries.find(row => row.dataset.key === key) ?? entries[Math.min(index,entries.length-1)]
        const fallback = prior ?? field(list,'master-title')
        fallback.focus({preventScroll:true})
      }
      key = undefined
      return
    }
    if (key === id) return display(true,focus)
    index = entries.indexOf(target)
    key = id
    title.textContent = target.textContent
    void load(id)
    display(true,focus)
  }
  retry.addEventListener('click',() => {
    if (!key || active) return
    field(root,'back').focus({preventScroll:true})
    void load(key)
  },{signal})
  signal.addEventListener('abort',() => active?.abort(),{once:true})
  return show
}
