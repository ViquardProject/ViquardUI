export { tagMarkup, tagsMarkup, bindTags, type TagOptions, type TagGroupOptions, type TagState } from './data/tags.js'
export { bindSteps, type StepsView } from './data/steps.js'
export { alertMarkup, bindAlert, type AlertOptions, type AlertCopy } from './data/alert.js'
export { descriptionsMarkup, bindDescriptions, type DescriptionsOptions, type DescriptionItem } from './data/descriptions.js'
export { bindWeekdays, weeklySchedule, weekCodes, type Weekday, type WeeklySchedule } from "./data/data-week.js"
import { symbolTransfer } from './data/data-transfer.js'
import { listen } from './data/data-events.js'
import { layoutMotion } from '../dom/transitions.js'
import { afterFormReset } from './shared/field-reset.js'

export { listen } from './data/data-events.js'
export { bindAutoSize, bindFileSelection, bindLocalRange, bindPassword } from './data/data-fields.js'
export { bindSuggestions, type Suggestions } from './data/data-suggestions.js'
export { bindDivider, bindReorder } from './data/data-drag.js'
export { bindSort, bindToolbar } from './data/data-navigation.js'
export { bindPager } from './data/data-pager.js'
export { bindSelect } from './data/data-picker.js'
export { bindSelectField } from './data/data-select.js'
export { bindCollection, type CollectionItem } from './data/data-collections.js'
export { bindPageWindow } from './data/data-pages.js'
export { bindCollapsible } from './data/data-split.js'
export { bindBoardTools, type BoardHost } from './data/data-board.js'
export { bindProgress, type ProgressView } from './data/data-progress.js'
export { bindNotices } from './data/data-notices.js'
export { bindRecovery, type RecoveryView } from './data/data-recovery.js'
export { bindCalendar } from './data/data-calendar.js'

/** 同一时间只允许一个任务。操作取消时先使旧回调失效，再通知宿主释放任务。 */
export function bindTask(
  region: HTMLElement, trigger: HTMLButtonElement, signal: AbortSignal,
  start: (signal: AbortSignal, done: () => void) => void,
): () => void {
  let active: AbortController | undefined
  function stop(): void {
    const task = active
    if (!task) return
    active = undefined
    region.setAttribute('aria-busy', 'false')
    trigger.setAttribute('aria-disabled', 'false')
    task.abort()
  }
  listen(signal, trigger, 'click', () => {
    if (active || trigger.disabled || trigger.getAttribute('aria-disabled') === 'true') return
    const task = new AbortController()
    active = task
    region.setAttribute('aria-busy', 'true')
    trigger.setAttribute('aria-disabled', 'true')
    try {
      start(task.signal, () => { if (active === task) stop() })
    } catch (error) {
      if (active === task) stop()
      throw error
    }
  })
  signal.addEventListener('abort', stop, { once: true })
  return stop
}

export function bindUndo(
  button: HTMLButtonElement, undo: HTMLButtonElement, status: HTMLElement,
  signal: AbortSignal, apply: (applied: boolean) => string,
): void {
  let applied = false
  const notice = status.closest<HTMLElement>('.vq-notice')
  const layout = notice && layoutMotion(notice, signal)
  function set(next: boolean): void {
    if (next === applied) return
    applied = next
    button.setAttribute('aria-disabled', String(next))
    undo.setAttribute('aria-disabled', String(!next))
    if (!next && document.activeElement === undo) button.focus({ preventScroll: true })
    const change = () => {
      status.textContent = apply(next)
      status.setAttribute('data-applied', String(next))
      if (notice) undo.hidden = !next
    }
    if (layout) layout(change)
    else change()
  }
  listen(signal, button, 'click', () => set(true))
  listen(signal, undo, 'click', () => set(false))
  undo.setAttribute('aria-disabled', 'true')
  if (notice) undo.hidden = true
}

/** 适用于相同高度的静态列表。选区装饰不持有值，键盘次序由原生单选项决定。 */
export function bindRowMarker(list: HTMLElement, marker: HTMLElement, signal: AbortSignal): void {
  const radios = Array.from(list.querySelectorAll<HTMLInputElement>('input[type=radio]'))
  const transfer = symbolTransfer(signal, marker)
  let previous: Element | null | undefined
  marker.style.height = radios.length ? 100 / radios.length + '%' : '0'
  function update(): void {
    const index = radios.findIndex(radio => radio.checked)
    const next = radios[index]?.parentElement?.querySelector('svg:last-child')
    marker.hidden = index < 0
    marker.style.transform = 'translateY(' + index * 100 + '%)'
    transfer(previous, next)
    previous = next
  }
  listen(signal, list, 'change', update)
  afterFormReset(radios[0]?.form ?? null, signal, update)
  update()
}

export interface RetryAction {
  trigger: HTMLButtonElement
  cancel: HTMLButtonElement
  label: HTMLElement
  status: HTMLElement
  run: (signal: AbortSignal) => Promise<void>
  text: { idle: string, retry: string, pending: string, failed: string, done: string, cancelled: string }
}

/** Retry in place. Keep the trigger in the tab order while one request owns it. */
export function bindRetryAction(view: RetryAction, signal: AbortSignal) {
  const { trigger, cancel, status, label, text } = view
  function update(state: 'pending' | 'failed' | 'done' | 'cancelled') {
    const busy = state === 'pending'
    if (!busy && document.activeElement === cancel) trigger.focus({ preventScroll: true })
    cancel.setAttribute('aria-disabled', String(!busy))
    if (!busy) label.textContent = state === 'failed' ? text.retry : text.idle
    status.textContent = text[state]
  }
  label.textContent = text.idle
  cancel.setAttribute('aria-disabled', 'true')
  const stop = bindTask(trigger, trigger, signal, async (task, done) => {
    update('pending')
    let state: 'failed' | 'done' = 'done'
    try {
      await view.run(task)
    } catch {
      state = 'failed'
    }
    if (task.aborted) return
    done()
    update(state)
  })
  listen(signal, cancel, 'click', () => {
    if (cancel.getAttribute('aria-disabled') !== 'false') return
    stop()
    update('cancelled')
  })
}
