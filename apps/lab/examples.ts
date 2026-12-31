import type { Design, Words } from '../../packages/tokens/config.js'
import { copyEdit } from './copy-edit.js'
import { tabMotion } from '../../packages/dom/transitions.js'
import { collections, notesPrefix } from './alt-collections.js'
import { controls } from './alt-controls.js'
import { feedback } from './alt-feedback.js'
import { layers } from './alt-layers.js'
import type { Demo } from './types.js'

const variantCopy:Record<string,Words> = {
  C33:{
  page:'第 {n} 页', position:'第 {page} / {total} 页', invalidPage:'页码须在 1 到 {total} 之间',
  loadingPage:'正在读取第 {page} 页…',failedPage:'未能读取第 {page} 页，当前内容已保留',cancelPage:'已取消跳转'},
  C31:{
  selectItem:'选择{name}',openItem:'打开{name}',moreItem:'更多操作，{name}'},
  C14:{loadingTree:'正在加载…',failedTree:'加载失败，展开重试'},
  C23:{collapse:'收起',expand:'展开'},
  C34:{expandDirectory:'展开目录',collapseDirectory:'收起目录'},
  C22:{later:'稍后查看'}, C19:{later:'稍后查看'}
}

export const alternatives = new Map([...collections, ...controls, ...feedback, ...layers].map(item => [item.id, item]))
const linked = new Set(['C01', 'C15', 'C19', 'C25', 'C27', 'C30'])
const kind = (id: string) => linked.has(id) ? '联动' : '变体'

export function exampleKeywords(id: string) {
  const item = alternatives.get(id)
  return item ? ' ' + kind(id) + ' ' + item.title : ''
}

function translateLabels(labels:Words,words:Words={}) {
  return JSON.stringify(Object.fromEntries(Object.entries(labels).map(([key,value])=>[key,words[value] ?? value])))
}

type ChangeReason = 'initial' | 'batch' | 'edit' | 'manual' | 'route'

// Both pagers share a card. Resolve its hash before binding either pager,
// and only remount when navigation crosses from one variant to the other.
function initialDemo(base: Demo, extra: Demo | undefined, initial: string | null, signal: AbortSignal,
  navigate: (next: Demo) => void) {
  const preferred = extra && (initial === 'all' || initial === base.id) ? extra : base
  if (base.id !== 'C33' || !extra) return preferred
  const route = () => {
    const hash = location.hash
    if (hash.startsWith('#' + notesPrefix) && /^\d+$/.test(hash.slice(notesPrefix.length + 1))) return extra
    if (/^#C33-\d+$/.test(hash)) return base
    return undefined
  }
  window.addEventListener('hashchange', () => {
    const next = route()
    if (next) navigate(next)
  }, {signal})
  return route() ?? preferred
}

function mountDemo(base: Demo, initial: string | null, signal: AbortSignal, design:Design) {
  const card = document.getElementById(base.id)!
  const stage = card.querySelector<HTMLElement>('.lab-stage')!
  const heading = card.querySelector<HTMLElement>('h3 span')!
  const reset = card.querySelector<HTMLButtonElement>('.lab-reset')!
  const extra = alternatives.get(base.id)
  const toggle = document.createElement('button')
  let active = base
  let session = new AbortController()
  const labels=variantCopy[base.id] ?? {}
  const copy=copyEdit(()=>active,card,signal,body=>change(active,'manual',body),base,design,labels)
  function change(next: Demo, reason: ChangeReason = 'manual', body?: DocumentFragment) {
    const first = reason === 'initial'
    const other = next !== base
    if (!first) {
      session.abort()
      if (reason !== 'route' && location.hash.startsWith('#' + base.id + '-')) history.replaceState(null, '', '#' + base.id)
      session = new AbortController()
    }
    active = next
    card.toggleAttribute('data-edited', reason === 'edit' && !!body)
    if (extra) {
      toggle.toggleAttribute('data-active', other)
      toggle.textContent = other ? '基础' : kind(base.id)
      toggle.dataset.vqTip = other ? '返回基础示例' : extra.title
      toggle.setAttribute('aria-label', other ? '基础示例 · ' + base.title : kind(base.id) + ' · ' + extra.title)
      heading.textContent = other ? next.title : base.name
      heading.lang = other ? 'zh' : 'en'
      stage.toggleAttribute('data-private', other)
      stage.toggleAttribute('data-example', other)
      card.classList.toggle('lab-wide', !!next.wide)
    }
    if (other) stage.dataset.vqCopy=translateLabels(labels,design.components?.[base.id]?.variant)
    else delete stage.dataset.vqCopy
    const fragment=body ?? copy(next)
    if (fragment) stage.replaceChildren(fragment)
    else if (!first || other) stage.innerHTML = next.html
    next.mount?.(stage, session.signal)
    if (!first && reason !== 'edit') card.dispatchEvent(new Event('vq-surface-change',{bubbles:true}))
    if (reason === 'manual') tabMotion(session.signal)(stage)
  }
  if (extra) {
    stage.id = base.id + '-stage'
    toggle.type = 'button'
    toggle.className = 'lab-example vq-action'
    toggle.setAttribute('data-vq-elastic', 'inline')
    reset.parentElement!.append(toggle)
    card.addEventListener('lab-example', () => { if (active !== extra) change(extra, 'batch') }, { signal })
    toggle.addEventListener('click', () => {
      const before = toggle.getBoundingClientRect().top
      change(active === base ? extra : base)
      const delta = toggle.getBoundingClientRect().top - before
      if (delta) window.scrollBy({ top: delta, behavior: 'instant' })
    }, { signal })
  }
  const start = initialDemo(base, extra, initial, signal, next => { if (next !== active) change(next, 'route') })
  change(start, 'initial')
  signal.addEventListener('abort', () => session.abort(), { once: true })
  return bindPreview(base, card, reset, signal, () => active, change)
}

function bindPreview(base: Demo, card: HTMLElement, reset: HTMLElement, signal: AbortSignal,
  active: () => Demo, change: (next:Demo, reason?:ChangeReason, body?:DocumentFragment)=>void) {
  // Validate and build the next example before interrupting the current one.
  const edit = (apply?: (root: HTMLElement) => void) => {
    const holder = document.createElement('div')
    holder.innerHTML = base.html
    apply?.(holder)
    const body = document.createDocumentFragment()
    body.append(...holder.childNodes)
    change(base, 'edit', body)
  }
  reset.addEventListener('click', () => {
    if (card.closest('#lab-example')) edit()
    else change(active())
  }, { signal })
  // Keep live gestures on normal cards. Restore personalised copy and
  // variants separately when the user returns to the gallery.
  const enter = (draft?: (root: HTMLElement) => void) => {
    const previous = active()
    if (previous === base && !card.hasAttribute('data-personal')) {
      if (draft && !card.hasAttribute('data-edited')) edit(draft)
      return
    }
    edit(draft)
    return () => change(previous, 'edit')
  }
  return { edit, enter }
}

export function mountGallery(demos: Demo[], search: HTMLInputElement, signal: AbortSignal, design:Design) {
  const initial = new URLSearchParams(location.search).get('example') ?? document.documentElement.dataset.initialExample ?? null
  const gallery = new Map(demos.map(demo => [demo.id,mountDemo(demo, initial, signal, design)]))
  if (initial === 'all') document.querySelector<HTMLButtonElement>('[data-group="-2"]')!.click()
  else if (initial && alternatives.has(initial)) {
    search.value = initial
    search.dispatchEvent(new Event('input'))
  }
  return gallery
}
