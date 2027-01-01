import { escape } from '../../core/markup.js'
import { contentMotion } from '../../dom/transitions.js'
import { listen } from './data-events.js'

const symbols = {
  info: 'M12 11v5m0-9v.5M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  success: 'm7 12 3 3 7-7M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  warning: 'M12 9v4m0 3v.5M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3Z',
  error: 'M12 7v6m0 3v.5M8 2h8l6 6v8l-6 6H8l-6-6V8Z',
}

export interface AlertOptions {
  tone: keyof typeof symbols
  title: string
  message: string
  details?: string
  expanded?: boolean
  dismissible?: boolean
}

export type AlertCopy = Readonly<Record<AlertOptions['tone'] | 'details' | 'dismiss' | 'restore', string>>

function icon(path: string, size: number) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"
    fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <path d="${path}"></path></svg>`
}

function text(value: string) {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError('Expected alert text')
  return escape(value)
}

/** Static HTML keeps the disclosure usable before the dismiss action is bound. */
export function alertMarkup(options: AlertOptions, copy: AlertCopy) {
  const { tone, title, message, details, expanded = false, dismissible = true } = options
  if (typeof tone !== 'string' || !Object.hasOwn(symbols, tone)) throw new RangeError('Unknown alert tone')
  if (typeof expanded !== 'boolean' || typeof dismissible !== 'boolean') throw new TypeError('Expected alert flags')
  const role = tone === 'error' || tone === 'warning' ? 'alert' : 'status'
  const disclosure = details === undefined ? '' : `<details${expanded ? ' open' : ''}>
    <summary data-alert-details>${text(copy.details)}${icon('m6 9 6 6 6-6', 16)}</summary>
    <p>${text(details)}</p>
  </details>`
  const dismiss = dismissible ? `<button type="button" data-alert-dismiss hidden
    aria-label="${text(copy.dismiss)}">${icon('m6 6 12 12M6 18 18 6', 18)}</button>` : ''
  const restore = dismissible ? `<button type="button" class="vq-crystal" data-glass="control"
    data-alert-restore hidden>${icon('M3 4v6h6M3 10a9 9 0 1 1 1 7', 17)}${text(copy.restore)}</button>` : ''
  return `<div class="vq-alert" role="group" aria-label="${text(title)}" data-alert-tone="${tone}">
    <div class="vq-crystal" data-glass="panel" data-alert-body>
      <div role="${role}" aria-atomic="true">
        <span class="vq-alert-state">${icon(symbols[tone], 20)}${text(copy[tone])}</span>
        <strong>${text(title)}</strong>
        <p>${text(message)}</p>
      </div>
      ${dismiss}${disclosure}
    </div>
    ${restore}
  </div>`
}

function bindMessage(root: HTMLElement, signal: AbortSignal) {
  const details = root.querySelector('details')
  if (details) listen(signal, details, 'keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || !details.open) return
    event.preventDefault()
    event.stopPropagation()
    details.open = false
    details.querySelector('summary')?.focus()
  })
  const body = root.querySelector<HTMLElement>('[data-alert-body]')
  const dismiss = root.querySelector<HTMLButtonElement>('[data-alert-dismiss]')
  const restore = root.querySelector<HTMLButtonElement>('[data-alert-restore]')
  if (!body || !dismiss || !restore) return
  const arrive = contentMotion(signal)
  const show = (visible: boolean) => {
    if (body.hidden !== visible) return
    body.hidden = !visible
    restore.hidden = visible
    const next = visible ? dismiss : restore
    next.focus()
    arrive(visible ? body : restore, visible ? 1 : -1, 0)
  }
  dismiss.hidden = false
  listen(signal, dismiss, 'click', () => show(false))
  listen(signal, restore, 'click', () => show(true))
  signal.addEventListener('abort', () => {
    dismiss.hidden = true
    restore.hidden = true
    body.hidden = false
  }, { once: true })
}

/** Each message keeps its own native disclosure state across dismiss and restore. */
export function bindAlert(root: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  if (root.matches('.vq-alert')) bindMessage(root, signal)
  else for (const item of root.querySelectorAll<HTMLElement>('.vq-alert')) bindMessage(item, signal)
}
