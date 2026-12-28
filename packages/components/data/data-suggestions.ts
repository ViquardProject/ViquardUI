import { flipGroup } from '../../dom/morph.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { seatCurve } from '../../tokens/timing.js'
import { choicePanel } from './data-picker.js'
import { listen } from './data-events.js'

export interface Suggestions {
  input: HTMLInputElement
  list: HTMLElement
  status: HTMLElement
  empty: string
  failed: string
  retry?: HTMLButtonElement
  pending?: string
  skipEmpty?: boolean
  query: (term: string, signal: AbortSignal) => Promise<readonly string[]>
  commit: (name: string) => void
}

function markOption({ list, input }: Suggestions, active: HTMLElement): void {
  active.setAttribute('aria-selected', 'true')
  input.setAttribute('aria-activedescendant', active.id)
  const top = active.offsetTop, bottom = top + active.offsetHeight
  if (top < list.scrollTop) list.scrollTop = top
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
}

function move(config: Suggestions, items: HTMLElement[], selected: number, direction: number) {
  if (!items.length) return -1
  items[selected]?.setAttribute('aria-selected', 'false')
  if (selected < 0 && direction < 0) selected = 0
  const next = (selected + direction + items.length) % items.length
  markOption(config, items[next]!)
  return next
}

// Keep the opening edge fixed. The matched rows measure in the old port,
// including when the popover is above its anchor and grows upwards.
function suggestionMotion(list: HTMLElement, signal: AbortSignal) {
  const reorder = flipGroup(list, signal)
  let resizing: Animation | undefined
  signal.addEventListener('abort', () => resizing?.cancel(), { once: true })
  return (render: () => void, refresh: boolean) => {
    const height = refresh ? parseFloat(getComputedStyle(list).height) : 0
    resizing?.cancel()
    if (!refresh || !motionAllowed() || !list.animate) return render()
    const initial = list.style.height
    if (height) list.style.height = height + 'px'
    reorder(() => [...list.querySelectorAll('[role=option]')], render)
    list.style.height = initial
    const end = parseFloat(getComputedStyle(list).height)
    if (!height || !end || height === end) return
    resizing = list.animate([height, end].map(n => ({ height: n + 'px', overflow: 'hidden' })), {
      duration: Math.min(305, 165 + Math.sqrt(Math.abs(end - height)) * 10), easing: seatCurve,
    })
    resizing.id = 'vq-suggestions'
    watchMotion(resizing)
  }
}

export function bindSuggestions(config: Suggestions, signal: AbortSignal) {
  const { input, list, status, retry } = config
  const resize = suggestionMotion(list,signal)
  const panel = choicePanel(input, list, signal, () => close())
  let items: HTMLElement[] = [], selected = -1, queued = 0
  let request: AbortController | undefined
  let term: string | undefined
  let composing = false
  const blocked = () => signal.aborted || composing || input.matches(':disabled') || input.readOnly
  function close(refresh = false) {
    const pending = request
    request = term = undefined
    pending?.abort()
    items[selected]?.setAttribute('aria-selected', 'false')
    items = []
    selected = -1
    queued = 0
    if (!refresh || config.pending) panel.close()
    if (retry) retry.hidden = true
    input.removeAttribute('aria-activedescendant')
    input.removeAttribute('aria-busy')
    status.textContent = ''
  }
  function search(direction = 0) {
    if (blocked() || !input.matches(':focus') || config.skipEmpty && !input.value.trim()) return close()
    if (term === input.value) {
      if (request) queued = direction || queued
      else if (direction) selected = move(config, items, selected, direction)
      return
    }
    close(true)
    term = input.value
    queued = direction
    const task = request = new AbortController()
    lookup(config, term, task.signal, names => {
      if (task !== request) return
      if (blocked() || term !== input.value || !input.matches(':focus')) return close()
      request = undefined
      items = present(config, names, panel, resize)
      if (queued) selected = move(config, items, selected, queued)
    })
  }
  connectSuggestions(config, signal, {
    close: () => close(), search, active: () => items[selected],
    select: item => {
      if (blocked() || term !== input.value || !(item instanceof HTMLElement) || !items.includes(item)) return
      input.value = item.textContent ?? ''
      close()
      config.commit(input.value)
    },
    compose: state => { composing = state }, composing: () => composing,
    hasResults: () => term !== undefined,
  })
  return { close: () => close(), refresh: () => { close(); search() } }
}

function lookup(config: Suggestions, term: string, signal: AbortSignal, accept: (names?: readonly string[]) => void) {
  config.input.setAttribute('aria-busy', 'true')
  config.status.textContent = config.pending ?? ''
  try {
    config.query(term, signal).then(accept, () => accept())
  } catch {
    accept()
  }
}

function present({ input, list, status, empty, failed, retry }: Suggestions,
  names: readonly string[] | undefined, panel: ReturnType<typeof choicePanel>, resize: ReturnType<typeof suggestionMotion>) {
  input.removeAttribute('aria-busy')
  if (!names?.length) {
    panel.close()
    status.textContent = names ? empty : failed
    if (retry) retry.hidden = !!names
    return []
  }
  status.textContent = ''
  let items:HTMLElement[]=[]
  resize(()=>{ items=fillOptions(list,names) },panel.visible())
  // An IME commit may reverse a close while the list is still on screen.
  // Only a fully hidden list needs a fresh entrance.
  list.toggleAttribute('data-enter', !!list.hidden)
  panel.open()
  list.scrollTop = 0
  return items
}

interface Actions {
  close: () => void
  search: (direction?: number) => void
  select: (option: Element | null) => void
  active: () => HTMLElement | undefined
  compose: (state: boolean) => void
  composing: () => boolean
  hasResults: () => boolean
}

function connectSuggestions({ input, list, retry }: Suggestions, signal: AbortSignal, actions: Actions) {
  const { close, search, select, compose, active } = actions
  listen(signal, input, 'compositionstart', () => { compose(true); close() })
  listen(signal, input, 'compositionend', () => { compose(false); search() })
  listen(signal, input, 'input', event => { if (!event.isComposing) search() })
  listen(signal, input, 'focus', () => search())
  listen(signal, input, 'click', () => { if (!actions.hasResults()) search() })
  listen(signal, input, 'blur', () => {
    compose(false)
    if (!retry || retry.hidden) close()
  })
  listen(signal, input, 'keydown', event => {
    if (actions.composing() || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey) return
    if (event.altKey && event.key === 'ArrowDown') search()
    else if (event.altKey && event.key === 'ArrowUp' && actions.hasResults()) close()
    else if (event.altKey) return
    else if (event.key === 'Escape' && actions.hasResults()) close()
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') search(event.key === 'ArrowDown' ? 1 : -1)
    else if (event.key === 'Enter' && active()) select(active()!)
    else return
    event.preventDefault()
  })
  if (retry) {
    listen(signal, retry, 'mousedown', event => event.preventDefault())
    listen(signal, retry, 'click', () => {
      if (retry.hidden) return
      input.focus({ preventScroll: true })
      close()
      search()
    })
    listen(signal, retry, 'blur', event => { if (event.relatedTarget !== input) close() })
    listen(signal, retry, 'keydown', event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      input.focus({ preventScroll: true })
      close()
    })
  }
  listen(signal, list, 'mousedown', event => event.preventDefault())
  listen(signal, list, 'click', event => {
    if (input.getAttribute('aria-expanded') === 'true' && event.target instanceof Element) select(event.target.closest('[role=option]'))
  })
  signal.addEventListener('abort', close, { once: true })
}

function fillOptions(list: HTMLElement, names: readonly string[]) {
  const items = names.map((name, i) => {
    const node = document.createElement('li')
    node.setAttribute('role', 'option')
    node.setAttribute('aria-selected', 'false')
    node.id = list.id + '-' + i
    node.textContent = name
    return node
  })
  list.replaceChildren(...items)
  return items
}
