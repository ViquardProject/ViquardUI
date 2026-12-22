import { orderedLocalTimes } from '../../core/data.js'
import { choicePanel } from './data-picker.js'
import { listen } from './data-events.js'

/** Fallback for engines without field-sizing. Preserve the native value and
 * caret and leave overflow scrolling to the textarea at its CSS maximum. */
export function bindAutoSize(field: HTMLTextAreaElement, signal: AbortSignal) {
  if (CSS.supports('field-sizing', 'content')) return
  const original = field.style.height
  let width = 0
  function fit() {
    if (signal.aborted || !field.clientWidth) return
    width = field.clientWidth
    const scroll = field.scrollTop
    const border = field.offsetHeight - field.clientHeight
    field.style.height = 'auto'
    field.style.height = field.scrollHeight + border + 'px'
    field.scrollTop = scroll
  }
  listen(signal, field, 'input', fit)
  field.form?.addEventListener('reset', () => queueMicrotask(fit), { signal })
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (width !== field.clientWidth) fit()
  })
  size?.observe(field)
  const style = new MutationObserver(fit)
  style.observe(field, { attributeFilter: ['class', 'rows'] })
  signal.addEventListener('abort', () => {
    size?.disconnect()
    style.disconnect()
    field.style.height = original
  }, { once: true })
  fit()
}

export function bindPassword(input: HTMLInputElement, button: HTMLButtonElement, signal: AbortSignal): void {
  // Preserve the range before the browser moves focus to the eye button.
  // Keyboard activation keeps its native button focus.
  listen(signal, button, 'pointerdown', event => {
    if (event.isPrimary && !event.button && document.activeElement === input) event.preventDefault()
  })
  function setVisible(visible: boolean): void {
    input.type = visible ? 'text' : 'password'
    button.setAttribute('aria-pressed', String(visible))
  }
  listen(signal, button, 'click', () => {
    if (input.disabled) return
    const start = input.selectionStart
    const end = input.selectionEnd
    const direction = input.selectionDirection
    setVisible(input.type === 'password')
    // Chromium rebuilds its internal edit control on type change. Finish
    // that one-time layout before restoring the selection.
    void input.offsetWidth
    input.setSelectionRange(start, end, direction || 'none')
  })
  signal.addEventListener('abort', () => setVisible(false), { once: true })
}

interface LocalRange {
  start: HTMLInputElement
  end: HTMLInputElement
  form: HTMLFormElement
  status: HTMLElement
  messages: { saved: string, invalid: string, cancelled: string, dirty: string }
}

export function bindLocalRange(fields: LocalRange, signal: AbortSignal): void {
  const { start, end, form, status, messages } = fields
  function report(message: string, invalid = false): void {
    status.textContent = message
    end.setAttribute('aria-invalid', String(invalid))
  }
  listen(signal, form, 'input', () => report(messages.dirty))
  listen(signal, form, 'reset', () => report(messages.cancelled))
  listen(signal, form, 'submit', event => {
    event.preventDefault()
    if (!form.reportValidity()) return
    if (!orderedLocalTimes(start.value, end.value)) {
      report(messages.invalid, true)
      end.focus()
      return
    }
    start.defaultValue = start.value
    end.defaultValue = end.value
    report(messages.saved)
  })
}

interface Suggestions {
  input: HTMLInputElement
  list: HTMLElement
  status: HTMLElement
  empty: string
  failed: string
  query: (term: string) => Promise<readonly string[]>
  commit: (name: string) => void
}

function markOption({ list, input }: Suggestions, active: HTMLElement): void {
  active.setAttribute('aria-selected', 'true')
  input.setAttribute('aria-activedescendant', active.id)
  const top = active.offsetTop, bottom = top + active.offsetHeight
  if (top < list.scrollTop) list.scrollTop = top
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
}

export function bindSuggestions(config: Suggestions, signal: AbortSignal): void {
  const { input, list, status } = config
  const panel = choicePanel(input, list, signal, () => close())
  let items: HTMLElement[] = []
  let generation = 0, selected = -1
  let composing = false
  // 输入法提交会连续触发 compositionend 和 input。一次候选会话只入场一次。
  let presented = false
  function close(refresh = false): void {
    if (!refresh && !composing) presented = false
    generation++
    // Keep the surface in place during filtering, but retire its old choices
    // immediately. A late click must not commit a previous query's result.
    items[selected]?.setAttribute('aria-selected', 'false')
    items = []
    selected = -1
    if (!refresh) panel.close()
    input.removeAttribute('aria-activedescendant')
    status.textContent = ''
  }
  function select(item: Element | null): void {
    if (!(item instanceof HTMLElement) || !items.includes(item) || input.disabled || input.readOnly) return
    input.value = item.textContent || ''
    close()
    config.commit(input.value)
  }
  function move(direction: number): void {
    if (!items.length) return
    items[selected]?.setAttribute('aria-selected', 'false')
    if (selected < 0 && direction < 0) selected = 0
    selected = (selected + direction + items.length) % items.length
    markOption(config, items[selected]!)
  }
  function search(direction = 0): void {
    close(true)
    if (signal.aborted || composing || input.disabled || input.readOnly) return
    const current = generation
    const valid = () => !signal.aborted && current === generation
    const report = (message: string) => {
      if (!valid()) return
      close()
      status.textContent = message
    }
    config.query(input.value).then(names => {
      if (!valid()) return
      if (!names.length) return report(config.empty)
      items = fillOptions(list, names)
      list.toggleAttribute('data-enter', !presented)
      panel.open()
      presented = true
      list.scrollTop = 0
      if (direction) move(direction)
    }, () => report(config.failed))
  }
  connectSuggestions(config, signal, { close: () => close(), search, move, select, active: () => items[selected],
    compose: state => { composing = state }, composing: () => composing })
}

interface SuggestionActions {
  close: () => void
  search: (direction?: number) => void
  move: (direction: number) => void
  select: (option: Element | null) => void
  active: () => HTMLElement | undefined
  compose: (state: boolean) => void
  composing: () => boolean
}

function connectSuggestions(
  { input, list }: Suggestions, signal: AbortSignal, actions: SuggestionActions,
): void {
  const { close, search, move, select, compose, active } = actions
  listen(signal, input, 'compositionstart', () => { compose(true); close() })
  listen(signal, input, 'compositionend', () => { compose(false); search() })
  listen(signal, input, 'input', () => search())
  listen(signal, input, 'focus', () => search())
  listen(signal, input, 'click', () => { if (input.getAttribute('aria-expanded') !== 'true') search() })
  listen(signal, input, 'blur', close)
  listen(signal, input, 'keydown', event => {
    if (actions.composing() || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape') close()
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const direction = event.key === 'ArrowDown' ? 1 : -1
      if (input.getAttribute('aria-expanded') !== 'true') search(direction)
      else move(direction)
    } else if (event.key === 'Enter' && active()) select(active()!)
    else return
    event.preventDefault()
  })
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

interface FileSelection {
  zone: HTMLElement
  input: HTMLInputElement
  accept: (file: File) => string | undefined
  accepted: (file: File) => void
  rejected: (message: string) => void
  multiple: string
}

export function bindFileSelection(config: FileSelection, signal: AbortSignal): void {
  const { input, zone } = config
  function choose(files: FileList | null): void {
    if (input.disabled || !files || !files.length) return
    const file = files.item(0)
    if (!file || files.length !== 1) return config.rejected(config.multiple)
    const error = config.accept(file)
    if (error) config.rejected(error)
    else config.accepted(file)
  }
  function leave(): void {
    zone.removeAttribute('data-over')
  }
  listen(signal, input, 'change', () => {
    choose(input.files)
    input.value = ''
  })
  listen(signal, zone, 'dragover', event => {
    event.preventDefault()
    if (!input.disabled && !zone.hasAttribute('data-over')) zone.setAttribute('data-over', '')
  })
  listen(signal, zone, 'dragleave', event => {
    if (!(event.relatedTarget instanceof Node && zone.contains(event.relatedTarget))) leave()
  })
  listen(signal, zone, 'drop', event => {
    event.preventDefault()
    leave()
    choose(event.dataTransfer?.files || null)
  })
  signal.addEventListener('abort', leave, { once: true })
}
