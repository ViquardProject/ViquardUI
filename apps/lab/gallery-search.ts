import { galleryMatches, type GalleryMatch } from './gallery-matches.js'
import { cancelFrame, requestFrame } from '../../packages/dom/scheduler.js'
import { searchMotion } from './reflow.js'
import { icon } from './icons.js'
import type { Demo } from './types.js'

const get = (name: string) => document.getElementById('lab-' + name)!

function option(entry: GalleryMatch) {
  const scene = entry.kind === 'scene'
  const row = document.createElement(scene ? 'a' : 'button')
  if (row instanceof HTMLAnchorElement) row.href = '#' + entry.id
  else row.type = 'button'
  row.id = 'lab-result-' + entry.id
  row.tabIndex = -1
  row.className = 'vq-action'
  row.setAttribute('role', 'option')
  row.setAttribute('aria-selected', 'false')
  row.innerHTML = '<small></small><span></span><em></em>' + icon('chevron-right', 15)
  row.querySelector('small')!.textContent = scene ? '场景' : entry.id
  row.querySelector('span')!.textContent = entry.title
  row.querySelector('em')!.textContent = scene ? '' : entry.detail
  if (entry.kind === 'component') row.querySelector('em')!.lang = 'en'
  return row
}

function activate(entry: GalleryMatch) {
  const card = document.getElementById(entry.id)!
  if (entry.kind === 'component') return card.querySelector<HTMLAnchorElement>('.lab-source')!.click()
  // The code editor shows the base component. Open a matching example in
  // its existing card, without remounting it on every partial query.
  card.dispatchEvent(new Event('lab-example'))
  card.focus({preventScroll:true})
  card.scrollIntoView({block:'start', behavior:'instant'})
}

function summary(matches: GalleryMatch[]) {
  const scenes = matches.filter(entry => entry.kind === 'scene').length
  const cards = matches.length - scenes
  const totals = []
  if (cards || !scenes) totals.push(cards + ' 个组件')
  if (scenes) totals.push(scenes + ' 个场景')
  return '找到 ' + totals.join('、')
}

// Keep the selected row visible when the keyboard or a new line changes
// the available space. Only the results list may scroll during a resize.
function followOption(list: HTMLElement, search: HTMLInputElement, signal: AbortSignal) {
  const viewport = window.visualViewport
  const results = get('results')
  // An on-screen keyboard can resize only the visual viewport. WebKit can
  // also leave a height media query on the previous orientation for a frame.
  function fit() {
    const height = Math.min(innerHeight, viewport?.height ?? innerHeight)
    const short = !list.hidden && height <= 300
    results.toggleAttribute('data-short', short)
    if (short) list.style.setProperty('--lab-option-space', height / 2 + 'px')
    else list.style.removeProperty('--lab-option-space')
  }
  let frame = 0
  function reveal() {
    frame = 0
    if (list.hidden) return
    fit()
    if (document.activeElement !== search) return
    const row = list.querySelector('[aria-selected=true]')?.getBoundingClientRect()
    if (!row) return
    const box = list.getBoundingClientRect()
    const room = box.height - row.height
    const inset = Math.min(parseFloat(getComputedStyle(list).paddingTop), Math.max(0,room / 2))
    if (row.top < box.top || room < 0) list.scrollTop += row.top - box.top - inset
    else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom + inset
  }
  // A viewport change may rewrap preceding options without resizing the
  // list itself. In that case ResizeObserver alone won't get a delivery.
  const schedule = () => { if (!frame && !list.hidden) frame = requestFrame(reveal) }
  window.addEventListener('resize', schedule, { signal })
  viewport?.addEventListener('resize', schedule, { signal })
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : undefined
  observer?.observe(list)
  signal.addEventListener('abort', () => { cancelFrame(frame); observer?.disconnect() }, { once:true })
  return fit
}

function resultList(search: HTMLInputElement, signal: AbortSignal) {
  const list = get('matches')
  const fit = followOption(list, search, signal)
  let rows: HTMLElement[] = []
  let current = -1
  let entries: GalleryMatch[] = []
  function select(index: number, scroll = false) {
    if (index === current) return
    rows[current]?.setAttribute('aria-selected', 'false')
    current = index
    const selected = rows[index]
    if (!selected) return search.removeAttribute('aria-activedescendant')
    selected.setAttribute('aria-selected', 'true')
    search.setAttribute('aria-activedescendant', selected.id)
    if (scroll) selected.scrollIntoView({ block:'nearest', behavior:'instant' })
  }
  const target = (event: Event) => event.target instanceof Element && event.target.closest<HTMLElement>('[role=option]')
  list.addEventListener('pointerdown', event => {
    // Keep the toolbar expanded until click, including after a long title rewraps.
    if (!event.button && target(event)) event.preventDefault()
  }, { signal })
  list.addEventListener('click', event => {
    const item = target(event)
    if (!item) return
    const index = rows.indexOf(item)
    const entry = entries[index]
    if (!entry || entry.kind === 'scene') return
    select(index)
    activate(entry)
  }, { signal })
  function key(event: KeyboardEvent) {
    const selected = rows[current]
    if (!selected || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!event.repeat) selected.click()
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      select((current + delta + entries.length) % entries.length, true)
    }
  }
  function render(next: GalleryMatch[]) {
    entries = next
    rows = entries.map(option)
    current = -1
    list.replaceChildren(...rows)
    list.hidden = get('search-help').hidden = !entries.length
    fit()
    search.setAttribute('aria-expanded', String(!list.hidden))
    select(0)
    if (!list.hidden) list.scrollTop = 0
  }
  return { render, key, first: () => select(0, true) }
}

function searchView(search: HTMLInputElement, demos: Demo[], signal: AbortSignal) {
  const lookup = galleryMatches(demos)
  let draft = ''
  let matches: GalleryMatch[] = []
  function find(query: string) {
    if (query !== draft) {
      draft = query
      matches = query ? lookup(query) : []
    }
    return matches
  }
  const list = resultList(search, signal)
  const results = get('results')
  let value = ''
  let entries: GalleryMatch[] = []
  const clear = () => { search.value = ''; render() }
  function render() {
    value = search.value
    const query = value.trim()
    entries = find(query)
    search.parentElement!.classList.toggle('has-query', !!query)
    get('erase').hidden = !value
    results.hidden = !query
    get('empty').hidden = !query || !!entries.length
    get('count').textContent = query ? summary(entries) : ''
    list.render(entries)
    return query ? new Set(entries.map(entry => entry.id)) : undefined
  }
  function changed() {
    if (value === search.value) return false
    const query = search.value.trim()
    if (!query || results.hidden || query === '变体与联动' || value.trim() === '变体与联动') return true
    // If only the spelling changed, retain both the live controls and their
    // layout. No gallery measurements, repeated announcements or scroll jumps.
    const next = find(query)
    if (entries.length !== next.length || entries.some((entry, i) => entry !== next[i])) return true
    value = search.value
    list.first()
    return false
  }
  return { render, changed, clear, key:list.key }
}

function shortcuts(search: HTMLInputElement, signal: AbortSignal, close: () => void, leave: () => void) {
  let origin: HTMLElement | undefined
  function exit() {
    const previous = origin
    leave()
    if (previous?.isConnected) previous.focus()
    if (!previous || document.activeElement !== previous) {
      get(matchMedia('(max-width:900px)').matches ? 'open' : 'rail').focus({ preventScroll:true })
    }
    origin = undefined
  }
  function handle(event: KeyboardEvent) {
    if (get('workbench').hasAttribute('data-zoom')) return
    if (event.key === 'Escape' && [search, get('cancel-search'), get('erase')].includes(event.target as HTMLElement)) {
      event.preventDefault()
      return exit()
    }
    if (event.key !== '/' || event.altKey || event.metaKey || event.ctrlKey) return
    if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable]')) return
    if (document.querySelector('dialog[open],[aria-modal=true]')) return
    event.preventDefault()
    close()
    if (get('main').dataset.scene) get('sidebar').querySelector<HTMLElement>('[data-group="-1"]')!.click()
    if (event.target instanceof HTMLElement && event.target !== document.body) origin = event.target
    search.focus()
    search.select()
  }
  get('cancel-search').addEventListener('click', exit, {signal})
  return { handle, forget: () => { origin = undefined } }
}

export function gallerySearch(search: HTMLInputElement, demos: Demo[], signal: AbortSignal,
  close: () => void, update: () => void) {
  const toolbar = search.closest<HTMLElement>('.lab-toolbar')!
  const shape = searchMotion(toolbar,signal)
  const view = searchView(search, demos, signal)
  const cancel = get('cancel-search'), erase = get('erase')
  let composing = false
  const change = () => { if (!composing && view.changed()) update() }
  function clear() {
    composing = false
    search.value = ''
    change()
  }
  const shortcut = shortcuts(search,signal,close,() => { clear(); shape(false) })
  search.parentElement!.addEventListener('click', event => {
    if (event.target instanceof Element && !event.target.closest('input,button')) search.focus()
  }, { signal })
  for (const button of [erase, cancel]) button.addEventListener('pointerdown', e => e.preventDefault(), { signal })
  for (const button of [erase, get('clear')]) button.addEventListener('click', () => {
    clear()
    search.focus()
  }, { signal })
  search.addEventListener('focus', () => shape(true), { signal })
  toolbar.addEventListener('focusout', event => {
    if (event.relatedTarget === search || event.relatedTarget === cancel || event.relatedTarget === erase) return
    shortcut.forget()
    shape(false)
  }, { signal })
  search.addEventListener('compositionstart', () => { composing = true }, { signal })
  search.addEventListener('compositionend', () => { composing = false; change() }, { signal })
  search.addEventListener('input', event => {
    if (!(event instanceof InputEvent && event.isComposing)) change()
  }, { signal })
  document.addEventListener('keydown', event => {
    if (composing || event.isComposing || event.keyCode === 229 || event.defaultPrevented) return
    if (event.target === search) view.key(event)
    if (!event.defaultPrevented) shortcut.handle(event)
  }, {signal})
  return { render:view.render, clear:view.clear }
}
