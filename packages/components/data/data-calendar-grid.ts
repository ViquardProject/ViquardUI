import { word } from '../shared/copy.js'
import { listen } from './data-events.js'
import { monthMotion, trackCalendar } from './data-calendar-motion.js'
import { bindClock } from './data-clock.js'
import { localKind, localValue } from './data-local.js'

/** 只对年月日做历法运算。datetime-local 的时分从不进入时区转换。 */
function dayOf(year: number, month: number, day: number): Date {
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return date
}

function dateOf(key: string): Date {
  const [year, month, day] = key.split('-')
  return dayOf(Number(year), Number(month), Number(day))
}

function keyOf(date: Date): string {
  if (date.getUTCFullYear() < 1) return '0001-01-01'
  if (date.getUTCFullYear() > 9999) return '9999-12-31'
  return date.toISOString().slice(0, 10)
}

function shift(key: string, months: number, days = 0): string {
  const date = dateOf(key)
  if (months) {
    const wanted = date.getUTCDate()
    date.setUTCMonth(date.getUTCMonth() + months + 1, 0)
    date.setUTCDate(Math.min(wanted, date.getUTCDate()))
  }
  date.setUTCDate(date.getUTCDate() + days)
  return keyOf(date)
}

function group(role: string) {
  const row = document.createElement('div')
  row.setAttribute('role', role)
  return row
}

function weekday(grid:HTMLElement,i:number) {
  return word(grid,'day'+i,{},String(i+1))
}
function makeCells(grid: HTMLElement, months: boolean, touch: boolean) {
  const fragment = document.createDocumentFragment()
  if (!months) {
    const header = group('row')
    header.className = 'vq-calendar-week'
    for (let i=0;i<7;i++) {
      const day=weekday(grid,i)
      const heading = group('columnheader')
      const label = document.createElement('span')
      label.textContent = touch ? word(grid,'shortDay',{day},day) : day
      heading.dataset.compact = day
      heading.append(label)
      heading.setAttribute('aria-label', word(grid,'weekday',{day},day))
      header.append(heading)
    }
    fragment.append(header)
  }
  const cells: HTMLButtonElement[] = []
  for (let y = 0; y < (months ? 4 : 6); y++) {
    const row = group('row')
    for (let x = 0; x < (months ? 3 : 7); x++) {
      const cell = group('gridcell')
      const button = document.createElement('button')
      button.type = 'button'
      if (touch && !months) {
        const day = weekday(grid,x)
        button.dataset.weekday = word(grid,'shortDay',{day},day)
      }
      cell.append(button)
      row.append(cell)
      cells.push(button)
    }
    fragment.append(row)
  }
  grid.replaceChildren(fragment)
  return cells
}

interface CalendarModel {
  panel: HTMLDialogElement
  field: HTMLInputElement
  other: HTMLInputElement | undefined
  isStart: boolean
  touch: boolean
  apply: () => void
}

export class CalendarGrid {
  private readonly grid: HTMLElement
  private readonly title: HTMLButtonElement
  private readonly earlier: HTMLButtonElement
  private readonly later: HTMLButtonElement
  private readonly preview: HTMLElement
  private readonly min: string
  private readonly max: string
  private readonly peer: string
  private readonly role: string
  private time: string
  private readonly today: string
  private readonly rtl: number
  private readonly animate: ReturnType<typeof monthMotion>
  private selected: string
  private cursor: string
  private months = false
  private cells: HTMLButtonElement[] = []
  private active: HTMLButtonElement | undefined
  constructor(private readonly model: CalendarModel, signal: AbortSignal) {
    const { panel, field, other, touch } = model
    const grid = this.grid = panel.querySelector<HTMLElement>('[role=grid]')!
    const title = this.title = panel.querySelector<HTMLButtonElement>('[data-period]')!
    const earlier = this.earlier = panel.querySelector<HTMLButtonElement>('[data-earlier]')!
    const later = this.later = panel.querySelector<HTMLButtonElement>('[data-later]')!
    const todayButton = panel.querySelector<HTMLButtonElement>('[data-today]')!
    this.preview = panel.querySelector<HTMLElement>('[data-preview]')!
    const now = new Date()
    const today = this.today = keyOf(dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate()))
    this.min = (field.dataset.min || field.min).slice(0, 10) || '0001-01-01'
    this.max = (field.dataset.max || field.max).slice(0, 10) || '9999-12-31'
    this.peer = other ? localValue(other).slice(0, 10) : ''
    this.role = word(panel,model.isStart ? 'peerEnd' : 'peerStart')
    const value = localValue(field)
    this.time = localKind(field) === 'date' ? '' : value.slice(11) || localValue(field, field.defaultValue).slice(11) || '00:00'
    this.rtl = getComputedStyle(panel).direction === 'rtl' ? -1 : 1
    this.animate = monthMotion(grid, signal)
    this.cursor = this.selected = this.limit(value.slice(0, 10) || today)
    const label = word(panel,model.isStart ? 'startTime' : 'endTime')
    if (this.time) bindClock(panel, this.time, label, signal, next => {
      this.time = next
      this.readout()
    }, model.apply)
    todayButton.disabled = this.limit(today) !== today
    listen(signal, todayButton, 'click', () => {
      this.months = false
      this.pick(today)
      if (touch) this.focus()
    })
    listen(signal, earlier, 'click', () => this.turn(-1))
    listen(signal, later, 'click', () => this.turn(1))
    listen(signal, title, 'click', () => this.toggle())
    listen(signal, grid, 'keydown', event => this.keydown(event))
    trackCalendar(grid, signal, key => this.pick(key), step => this.turn(step * this.rtl))
    this.render()
  }
  value() { return this.time ? this.selected + 'T' + this.time : this.selected }
  focus() {
    this.active?.focus({ preventScroll: true })
    if (this.model.touch) this.active?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
  private limit(value: string) { return value < this.min ? this.min : value > this.max ? this.max : value }
  private fill(button: HTMLButtonElement, index: number, first: Date) {
    const year = first.getUTCFullYear()
    const month = first.getUTCMonth() + 1
    const day = index + 1 - first.getUTCDay()
    const date = this.months ? dayOf(year, index + 1, 1) : dayOf(year, month, day)
    const key = keyOf(date)
    const outside = !this.months && date.getUTCMonth() !== first.getUTCMonth()
    button.hidden = (outside && this.model.touch) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999
    button.toggleAttribute('data-outside', outside)
    button.tabIndex = -1
    const cell = button.parentElement!
    if (button.hidden) {
      delete button.dataset.date
      cell.removeAttribute('aria-selected')
      cell.removeAttribute('data-between')
      return
    }
    const matches = (value: string) => this.months ? key.slice(0, 7) === value.slice(0, 7) : key === value
    const values={year:date.getUTCFullYear(),month:date.getUTCMonth()+1,day:date.getUTCDate(),weekday:weekday(this.grid,date.getUTCDay())}
    const endpoint = !this.months && matches(this.peer)
    const suffix = endpoint ? this.role : ''
    const full = word(this.grid,this.months ? 'period' : 'fullDate',values,this.months ? key.slice(0,7) : key) + suffix
    button.disabled = this.months ? key.slice(0, 7) !== this.limit(key).slice(0, 7) : key !== this.limit(key)
    button.dataset.date = key
    button.setAttribute('aria-label', full)
    button.textContent = this.months ? word(this.grid,'month',{month:index+1},String(index+1)) : String(date.getUTCDate())
    if (!this.months && key === this.today) button.setAttribute('aria-current', 'date')
    else button.removeAttribute('aria-current')
    button.toggleAttribute('data-endpoint', endpoint)
    this.mark(cell, key, matches(this.selected))
    if (matches(this.cursor)) {
      button.tabIndex = 0
      this.active = button
    }
  }
  private mark(cell: HTMLElement, key: string, selected: boolean) {
    cell.toggleAttribute('data-between', !this.months && !!this.peer &&
      ((this.peer < key && key < this.selected) || (this.selected < key && key < this.peer)))
    if (cell.getAttribute('aria-selected') !== String(selected)) cell.setAttribute('aria-selected', String(selected))
  }
  private readout() {
    const text = this.value().replace('T', ' ')
    if (this.preview.textContent !== text) this.preview.textContent = text
  }
  private render() {
    const date = dateOf(this.cursor)
    const year = date.getUTCFullYear()
    const month = date.getUTCMonth() + 1
    const heading = word(this.grid,this.months ? 'year' : 'period',{year,month},this.cursor.slice(0,this.months?4:7))
    this.title.querySelector('span')!.textContent = heading
    this.title.setAttribute('aria-expanded', String(this.months))
    this.grid.setAttribute('aria-label', heading)
    this.grid.toggleAttribute('data-months', this.months)
    const size = this.months ? 4 : 7
    this.earlier.disabled = this.cursor.slice(0, size) === this.min.slice(0, size)
    this.later.disabled = this.cursor.slice(0, size) === this.max.slice(0, size)
    this.earlier.setAttribute('aria-label', word(this.grid,this.months ? 'prevYear' : 'prevMonth',{},'−'))
    this.later.setAttribute('aria-label', word(this.grid,this.months ? 'nextYear' : 'nextMonth',{},'+'))
    if (this.cells.length !== (this.months ? 12 : 42)) {
      this.cells = makeCells(this.grid, this.months, this.model.touch)
    }
    const first = dayOf(year, month, 1)
    this.cells.forEach((button, index) => this.fill(button, index, first))
    this.readout()
  }
  private move(target: string, restore: boolean) {
    const old = this.cursor
    this.cursor = this.limit(target)
    const span = this.months ? 4 : 7
    if (this.cursor.slice(0, span) !== old.slice(0, span)) {
      this.render()
      this.animate((this.cursor > old ? 1 : -1) * this.rtl)
    } else {
      if (this.active) this.active.tabIndex = -1
      this.active = this.cells.find(item => item.dataset.date?.slice(0, this.months ? 7 : 10) === this.cursor.slice(0, this.months ? 7 : 10))
      if (this.active) this.active.tabIndex = 0
    }
    if (restore) this.active?.focus()
  }
  private turn(amount: number) {
    this.move(shift(this.cursor, amount * (this.months ? 12 : 1)), false)
  }
  private toggle() {
    this.months = !this.months
    this.render()
    this.animate(0)
  }
  private pick(key: string) {
    if (this.months) {
      this.cursor = this.limit(shift(this.cursor, Number(key.slice(5, 7)) - Number(this.cursor.slice(5, 7))))
      this.toggle()
      this.focus()
    } else {
      this.selected = this.limit(key)
      if (this.grid.hasAttribute('data-months') || this.selected.slice(0,7) !== this.cursor.slice(0,7)) {
        this.cursor = this.selected
        this.render()
      } else if (this.selected !== this.cursor || this.active?.parentElement?.getAttribute('aria-selected') !== 'true') {
        // Keep the date labels and focused node intact within the same month.
        this.move(this.selected, false)
        for (const button of this.cells) {
          const day = button.dataset.date
          if (day) this.mark(button.parentElement!, day, day === this.selected)
        }
        this.readout()
      }
      if (!this.model.touch && (!this.time || this.model.other)) this.model.apply()
    }
  }
  private keydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    const column = this.months ? 3 : 7
    const offset = this.months ? (Number(this.cursor.slice(5, 7)) - 1) % 3 : dateOf(this.cursor).getUTCDay()
    const delta: Record<string, number> = {
      ArrowLeft: -this.rtl, ArrowRight: this.rtl, ArrowUp: -column, ArrowDown: column, Home: -offset, End: column - offset - 1,
    }
    let target: string
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      const step = this.months || event.shiftKey ? 12 : 1
      target = shift(this.cursor, event.key === 'PageUp' ? -step : step)
    } else if (typeof delta[event.key] === 'number') {
      const n = delta[event.key]!
      target = this.months ? shift(this.cursor, n) : shift(this.cursor, 0, n)
    } else return
    event.preventDefault()
    this.move(target, true)
  }
}
