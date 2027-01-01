import { escape } from '../../core/markup.js'
import { copyAttr, word, type Copy } from '../shared/copy.js'
import { listen } from './data-events.js'

export interface DescriptionItem {
  label: string
  value: string
  copyable?: boolean
}

export interface DescriptionsOptions {
  title: string
  items: readonly DescriptionItem[]
  secondary?: readonly DescriptionItem[]
  expanded?: boolean
}

const messages = {
  copy: 'Copy {label}', copied: 'Copied {label}', failed: 'Copy failed. Select the value to copy it manually.',
  expand: 'Show more', collapse: 'Show less',
}

function copyButton(label: string, copy: Copy) {
  const name = escape(word(copy,'copy',{ label }))
  return `<button type="button" data-copy data-vq-elastic="inline" aria-label="${name}" title="${name}">
    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
      <g><rect x="8" y="8" width="12" height="13" rx="3"/><path d="M15.5 5V4a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2h.5"/></g>
      <path d="m4.5 12.5 5 5 10-11"/>
    </svg></button>`
}

function rows(items: readonly DescriptionItem[], copy: Copy) {
  return `<dl>${items.map(({ label, value, copyable }) => {
    if (!label.trim() || !value.trim() || (copyable !== undefined && typeof copyable !== 'boolean')) {
      throw new TypeError('Invalid description item')
    }
    return `<div><dt>${escape(label)}</dt><dd><bdi>${escape(value)}</bdi>${copyable ? copyButton(label,copy) : ''}</dd></div>`
  }).join('')}</dl>`
}

/** Text and copy templates are escaped. Only explicitly marked values have a copy action. */
export function descriptionsMarkup(options: DescriptionsOptions, labels: Copy = {}) {
  const { title, items, secondary = [], expanded = false } = options
  if (!title.trim() || !items.length || typeof expanded !== 'boolean') throw new TypeError('Invalid descriptions')
  const copy = { ...messages, ...labels }
  const toggle = secondary.length ? `<button type="button" data-fold data-vq-elastic="inline" aria-expanded="${expanded}">
    <span>${escape(expanded ? copy.collapse : copy.expand)}</span>
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="m3 6 5 5 5-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg></button>` : ''
  return `<section class="vq-descriptions vq-crystal" data-glass="panel" aria-label="${escape(title)}" ${copyAttr(copy)}>
    <h4>${escape(title)}</h4>
    ${rows(items,copy)}
    <div data-actions><span role="status" aria-atomic="true"></span>${toggle}</div>
    ${secondary.length ? `<div data-extra${expanded ? '' : ' inert'}>${rows(secondary,copy)}</div>` : ''}
  </section>`
}

let serial = 0
function disclosure(button: HTMLButtonElement, extra: HTMLElement, signal: AbortSignal, clear: () => void) {
  if (!extra.id) {
    const scope = extra.getRootNode()
    const tree = scope instanceof ShadowRoot ? scope : extra.ownerDocument
    let id: string
    do { id = 'vq-details-' + ++serial } while (tree.getElementById(id))
    extra.id = id
  }
  button.setAttribute('aria-controls', extra.id)
  listen(signal,button,'click',() => {
    const open = button.getAttribute('aria-expanded') !== 'true'
    if (!open && extra.contains(extra.ownerDocument.activeElement)) button.focus({preventScroll:true})
    clear()
    extra.inert = !open
    button.setAttribute('aria-expanded', String(open))
    button.querySelector('span')!.textContent = word(button, open ? 'collapse' : 'expand')
  })
}

const mounted = new WeakSet<HTMLElement>()
function mount(root: HTMLElement, signal: AbortSignal) {
  const status = root.querySelector<HTMLElement>('[role=status]')
  if (!status || mounted.has(root)) return
  mounted.add(root)
  let active: HTMLButtonElement | undefined
  let revision = 0
  function clear() {
    revision++
    active?.removeAttribute('aria-busy')
    active?.removeAttribute('data-copied')
    active = undefined
    status!.textContent = ''
  }
  const toggle = root.querySelector<HTMLButtonElement>('[data-fold]')
  const extra = root.querySelector<HTMLElement>('[data-extra]')
  if (toggle && extra) disclosure(toggle,extra,signal,clear)
  listen(signal,root,'click',async event => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>('button[data-copy]')
    if (!button || button.closest('[inert]') || button.hasAttribute('aria-busy')) return
    const value = button.parentElement?.querySelector('bdi')?.textContent
    const label = button.closest('dd')?.previousElementSibling?.textContent
    if (!value || !label) return
    clear()
    const current = revision
    active = button
    button.setAttribute('aria-busy','true')
    let success = true
    try { await navigator.clipboard.writeText(value) }
    catch { success = false }
    // A later action, collapse or unmount owns the feedback even if the
    // platform completes two clipboard requests in the opposite order.
    if (current !== revision) return
    button.removeAttribute('aria-busy')
    button.toggleAttribute('data-copied',success)
    status.textContent = word(root,success ? 'copied' : 'failed',{ label })
  })
  signal.addEventListener('abort',() => {
    clear()
    mounted.delete(root)
  },{once:true})
}

/** Bind a descriptions section or every instance inside a host. */
export function bindDescriptions(root: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  if (root.matches('.vq-descriptions')) mount(root,signal)
  for (const section of root.querySelectorAll<HTMLElement>('.vq-descriptions')) mount(section,signal)
}
