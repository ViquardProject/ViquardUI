import { tabMotion } from '../../packages/dom/transitions.js'
import { collections } from './alt-collections.js'
import { controls } from './alt-controls.js'
import { feedback } from './alt-feedback.js'
import { layers } from './alt-layers.js'
import type { Demo } from './types.js'

const alternatives = new Map([...collections, ...controls, ...feedback, ...layers].map(item => [item.id, item]))
const linked = new Set(['C01', 'C15', 'C19', 'C25', 'C27', 'C30'])
const kind = (id: string) => linked.has(id) ? '联动' : '变体'

export function exampleKeywords(id: string) {
  const item = alternatives.get(id)
  return item ? ' ' + kind(id) + ' ' + item.title : ''
}

function mountDemo(base: Demo, initial: string | null, signal: AbortSignal) {
  const card = document.getElementById(base.id)!
  const stage = card.querySelector<HTMLElement>('.lab-stage')!
  const heading = card.querySelector<HTMLElement>('h3 span')!
  const reset = card.querySelector<HTMLButtonElement>('.lab-reset')!
  const extra = alternatives.get(base.id)
  const toggle = document.createElement('button')
  const transition = tabMotion(signal)
  let active = base
  let session = new AbortController()
  function change(next: Demo, first = false) {
    const other = next !== base
    if (!first) {
      session.abort()
      if (location.hash.startsWith('#' + base.id + '-')) history.replaceState(null, '', '#' + base.id)
      session = new AbortController()
    }
    active = next
    if (extra) {
      toggle.toggleAttribute('data-active', other)
      toggle.textContent = other ? '基础' : kind(base.id)
      toggle.title = other ? '返回基础示例' : extra.title
      toggle.setAttribute('aria-label', other ? '基础示例 · ' + base.title : kind(base.id) + ' · ' + extra.title)
      heading.textContent = other ? next.title : base.name
      heading.lang = other ? 'zh' : 'en'
      stage.toggleAttribute('data-private', other)
      stage.toggleAttribute('data-example', other)
      card.classList.toggle('lab-wide', !!next.wide)
    }
    if (!first || other) stage.innerHTML = next.html
    next.mount?.(stage, session.signal)
    if (!first) transition(stage)
  }
  if (extra) {
    stage.id = base.id + '-stage'
    toggle.type = 'button'
    toggle.className = 'lab-example vq-action'
    toggle.setAttribute('data-vq-elastic', 'inline')
    reset.parentElement!.append(toggle)
    card.addEventListener('lab-example', () => { if (active !== extra) change(extra) }, { signal })
    toggle.addEventListener('click', () => {
      const before = toggle.getBoundingClientRect().top
      change(active === base ? extra : base)
      const delta = toggle.getBoundingClientRect().top - before
      if (delta) window.scrollBy({ top: delta, behavior: 'instant' })
    }, { signal })
  }
  change(extra && (initial === 'all' || initial === base.id) ? extra : base, true)
  reset.addEventListener('click', () => change(active), { signal })
  signal.addEventListener('abort', () => session.abort(), { once: true })
}

export function mountGallery(demos: Demo[], search: HTMLInputElement, signal: AbortSignal) {
  const initial = new URLSearchParams(location.search).get('example') ?? document.documentElement.dataset.initialExample ?? null
  for (const demo of demos) mountDemo(demo, initial, signal)
  if (initial === 'all') document.querySelector<HTMLButtonElement>('[data-group="-2"]')!.click()
  else if (initial && alternatives.has(initial)) {
    search.value = initial
    search.dispatchEvent(new Event('input'))
  }
}
