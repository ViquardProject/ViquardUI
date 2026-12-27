import { moveRows } from '../../dom/rows.js'
import { listen } from './data-events.js'

export function bindSort(
  table: HTMLTableElement, signal: AbortSignal,
  compare: (left: HTMLTableRowElement, right: HTMLTableRowElement, column: number) => number,
): void {
  const body = table.tBodies.item(0)
  if (!body) return
  const headings = table.querySelectorAll<HTMLElement>('th[scope=col]')
  headings.forEach((header, column) => {
    const trigger = header.querySelector('button')
    if (!trigger) return
    listen(signal, trigger, 'click', () => {
      if (trigger.closest(':disabled,[aria-disabled=true]')) return
      const asc = header.getAttribute('aria-sort') !== 'ascending'
      const rows = Array.from(body.rows)
      rows.sort((a, b) => (asc ? 1 : -1) * compare(a, b, column))
      headings.forEach(th => th.removeAttribute('aria-sort'))
      header.setAttribute('aria-sort', asc ? 'ascending' : 'descending')
      moveRows(rows, () => {
        table.classList.toggle('vq-live-sort', rows.length <= 8)
        const batch = document.createDocumentFragment()
        for (const row of rows) batch.appendChild(row)
        body.appendChild(batch)
      })
    })
  })
}

export interface CommandHost {
  active: (command: string) => boolean
  run: (command: string) => void
  close: () => void
  keepFocus?: () => boolean
}

// 命令与布尔状态是桥接层唯一的数据。正文、选区、键盘快捷键仍归编辑器。
export function bindToolbar(toolbar: HTMLElement, host: CommandHost, signal: AbortSignal): () => void {
  const buttons = Array.from(toolbar.querySelectorAll('button'))
  const available = (button: HTMLButtonElement) => toolbar.contains(button) && !button.closest(':disabled,[hidden],[inert],[aria-disabled=true]')
  let remembered = 0
  function sync(): void {
    if (signal.aborted) return
    buttons.forEach(button => {
      const command = button.dataset.command
      if (command) button.setAttribute('aria-pressed', String(host.active(command)))
    })
  }
  function choose(index: number): void {
    const candidate = buttons[index]
    if (!candidate || !available(candidate)) index = buttons.findIndex(available)
    if (buttons[index]?.dataset.command) remembered = index
    buttons.forEach((button, i) => { button.tabIndex = i === index ? 0 : -1 })
  }
  function close() {
    choose(remembered)
    host.close()
  }
  buttons.forEach((button, i) => {
    listen(signal, button, 'focus', () => choose(i))
    listen(signal, button, 'pointerdown', event => {
      if (available(button) && button.dataset.command && event.isPrimary && !event.button && host.keepFocus?.()) event.preventDefault()
    })
    listen(signal, button, 'click', () => {
      if (!available(button)) return
      const command = button.dataset.command
      if (!command) return close()
      choose(i)
      host.run(command)
      sync()
    })
    listen(signal, button, 'keydown', event => {
      const rtl = getComputedStyle(toolbar).direction === 'rtl'
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
      const items = buttons.filter(available)
      let index = items.indexOf(button)
      if (index < 0) return
      if (event.key === 'Home') index = 0
      else if (event.key === 'End') index = items.length - 1
      else if (event.key === 'ArrowRight') index += rtl ? -1 : 1
      else if (event.key === 'ArrowLeft') index += rtl ? 1 : -1
      else if (event.key === 'Escape') close()
      else return
      event.preventDefault()
      if (event.key !== 'Escape') items[(index + items.length) % items.length]?.focus()
    })
  })
  choose(0)
  sync()
  return sync
}
