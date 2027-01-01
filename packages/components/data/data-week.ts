import { observeFieldsets } from '../shared/disabled.js'
import { afterControlReset } from '../shared/field-reset.js'

/** ISO weekdays, starting with Monday. The rule covers the dates only.
 * A calendar host supplies DTSTART and time zone when saving an event. */
export const weekCodes = ['MO','TU','WE','TH','FR','SA','SU'] as const
export type Weekday = typeof weekCodes[number]

export function weeklySchedule(selection: readonly Weekday[], from = new Date()) {
  if (!Number.isFinite(from.getTime()) || selection.some(day => !weekCodes.includes(day))) {
    throw new RangeError('Expected weekdays and a valid date')
  }
  const days = weekCodes.filter(day => selection.includes(day))
  const dates: Date[] = []
  if (days.length) {
    const date = new Date(from)
    // Step by local dates, not 24-hour durations across daylight-saving changes.
    date.setHours(12,0,0,0)
    while (dates.length < 3 && Number.isFinite(date.getTime())) {
      if (days.includes(weekCodes[(date.getDay() + 6) % 7]!)) dates.push(new Date(date))
      date.setDate(date.getDate() + 1)
    }
  }
  return { days, dates, rule: days.length ? 'RRULE:FREQ=WEEKLY;BYDAY=' + days.join(',') : '' }
}

export type WeeklySchedule = ReturnType<typeof weeklySchedule>

/** Bind a row of native checkboxes plus optional space-separated preset buttons.
 * The checkboxes remain the source of form values. Empty selection means no repeat. */
export function bindWeekdays(root: HTMLElement, signal: AbortSignal, update: (state:WeeklySchedule) => void) {
  if (signal.aborted) return
  const fields = Array.from(root.querySelectorAll<HTMLInputElement>('input[data-weekday]'))
  const presets = root.querySelectorAll<HTMLButtonElement>('button[data-weekdays]')
  const read = () => fields.filter(f => f.checked && !f.matches(':disabled')).map(f => f.value as Weekday)
  function render() {
    if (signal.aborted) return
    const state = weeklySchedule(read())
    for (const button of presets) {
      const selected = button.dataset.weekdays!.split(' ')
      button.setAttribute('aria-pressed', String(state.days.length === selected.length &&
        state.days.every(day => selected.includes(day))))
    }
    update(state)
  }
  let applying = false
  for (const button of presets) button.addEventListener('click', () => {
    const days = button.dataset.weekdays!.split(' ')
    const changed = fields.filter(f => !f.matches(':disabled') && f.checked !== days.includes(f.value))
    if (!changed.length || applying) return
    applying = true
    try {
      for (const field of changed) field.checked = !field.checked
      // Publish once before observers read the rule in the first input event.
      render()
      for (const field of changed) {
        field.dispatchEvent(new Event('input', { bubbles:true }))
        field.dispatchEvent(new Event('change', { bubbles:true }))
      }
    } finally {
      applying = false
    }
  }, {signal})
  for (const field of fields) field.addEventListener('change',() => { if (!applying) render() },{signal})
  root.addEventListener('vq-sync',render,{signal})
  afterControlReset(fields, signal, render)
  const observer = new MutationObserver(records => {
    if (records.some(({ target }) => fields.some(field => target.contains(field)))) render()
  })
  observeFieldsets(root, observer)
  observer.observe(root,{subtree:true,attributeFilter:['disabled']})
  signal.addEventListener('abort', () => observer.disconnect(), {once:true})
  render()
}
