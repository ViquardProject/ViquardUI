import { bindCalendar, bindLocalRange, listen } from '../../packages/components/data.js'
import { copyAttr, word } from '../../packages/components/shared/copy.js'
import { orderedLocalTimes } from '../../packages/core/data.js'
import { escape } from '../../packages/core/markup.js'
import { icon } from './icons.js'
import { recipe } from './recipe.js'
import type { Demo } from './types.js'

const fields = {
  date: { name: '日期', format: '年-月-日', hint: '选择日期或直接输入', min: '2024-01-01' },
  time: { name: '时间', format: '时:分', hint: '24 小时制', min: '' },
  datetime: { name: '日期与时间', format: '年-月-日 时:分', hint: '本地时间，24 小时制', min: '2024-01-01T00:00' },
}

type Kind = keyof typeof fields
const defaults = { kind: 'datetime', range: true, start: '2028-02-29 09:00', end: '2028-03-01 10:00' }
type Values = typeof defaults

function localField(kind: Kind, part: 'start' | 'end', range: boolean, value: string) {
  const { name, format, min } = fields[kind]
  const label = range ? part === 'start' ? '开始' : '结束' : kind === 'datetime' ? '日程' : name
  const title = range ? label + name : name
  return `<div class="vq-calendar-line">
    <label class="vq-data-field">${label}<span class="vq-local-time" dir="ltr">
      <input class="vq-field" type="text" name="${part}" data-local="${kind}" ${min ? `data-min="${min}"` : ''} required
        autocomplete="off" placeholder="${format}" aria-keyshortcuts="Alt+ArrowDown"
        aria-describedby="vq-range-format vq-range-status" value="${escape(value)}">
    </span></label>
    <button type="button" class="vq-calendar-open" data-vq-elastic="inline" data-calendar="${part}" aria-expanded="false"
      aria-haspopup="dialog" aria-controls="vq-range-calendar" aria-label="选择${title}">${icon(kind === 'time' ? 'clock' : 'calendar')}</button>
  </div>`
}

const calendar = `    <div class="vq-calendar-head">
      <button type="button" data-period aria-expanded="false" aria-controls="vq-range-days">
        <span aria-live="polite"></span>${icon('chevron-right', 15)}
      </button>
      <button type="button" data-vq-elastic="inline" data-earlier aria-label="上个月">${icon('chevron-left', 18)}</button>
      <button type="button" data-vq-elastic="inline" data-later aria-label="下个月">${icon('chevron-right', 18)}</button>
    </div>
    <div class="vq-calendar-window">
      <div class="vq-calendar-body" id="vq-range-days" role="grid"></div>
    </div>
`
const clock = `    <template data-clock>
      <div class="vq-clock">
        <span data-time-label aria-live="polite"></span>
        <div dir="ltr">
          <input aria-label="小时" role="spinbutton" aria-valuemin="0" aria-valuemax="23" inputmode="numeric"
            maxlength="2" autocomplete="off"><span aria-hidden="true">:</span>
          <input aria-label="分钟" role="spinbutton" aria-valuemin="0" aria-valuemax="59" inputmode="numeric"
            maxlength="2" autocomplete="off">
        </div>
        <div>
          <button type="button" tabindex="-1" data-decrease>${icon('minus', 16)}</button>
          <button type="button" tabindex="-1" data-increase>${icon('plus', 16)}</button>
        </div>
      </div>
    </template>
`

function panel(kind: Kind, range: boolean) {
  const { name } = fields[kind]
  return `<dialog ${copyAttr({
    today:'今天',start:range ? '开始' + name : name,end:'结束' + name,peerStart:'，开始日期',peerEnd:'，结束日期',
    startTime:range ? '开始时间' : '时间',endTime:'结束时间',hour:'小时',minute:'分钟',decreaseUnit:'减少一{unit}',increaseUnit:'增加一{unit}',
    day0:'日',day1:'一',day2:'二',day3:'三',day4:'四',day5:'五',day6:'六',
    shortDay:'周{day}',weekday:'星期{day}',year:'{year}年',period:'{year}年{month}月',month:'{month}月',
    fullDate:'{year}年{month}月{day}日 星期{weekday}',prevYear:'上一年',nextYear:'下一年',prevMonth:'上个月',nextMonth:'下个月'
  })} class="vq-calendar" id="vq-range-calendar" data-kind="${kind}" aria-labelledby="vq-range-title">
    ${kind === 'time' ? '' : calendar}
    <div class="vq-calendar-caption">
      <strong id="vq-range-title"></strong>
      <span data-preview aria-live="polite"></span>
    </div>
    ${kind === 'date' ? '' : clock}
    <div class="vq-calendar-actions">
      ${kind === 'time' ? '' : '<button type="button" data-today>今天</button>'}
      <button type="button" data-dismiss>取消</button>
      <button type="button" data-accept>完成</button>
    </div>
  </dialog>`
}

function formMarkup(kind: Kind, range: boolean, start: string, end: string) {
  const { format, hint } = fields[kind]
  const label = kind === 'date' ? '日期' : '时间'
  return `<form class="vq-stack vq-data" novalidate ${copyAttr({
    saved:label + '已确认', invalid:'结束' + label + '不能早于开始' + label, cancelled:'已还原' + label, dirty:'待确认',
    invalidFormat:'请按' + format + '填写有效' + label, outside:'请选择 2024 年及以后的日期'
  })}>
    ${localField(kind,'start',range,start)}
    ${range ? localField(kind,'end',true,end) : ''}
    <div class="vq-row">
      <button class="vq-btn" type="reset">取消</button>
      <button class="vq-btn vq-primary" type="submit">确认</button>
    </div>
    <span id="vq-range-format" class="vq-calendar-caption">格式为${format}。轻点输入框旁的按钮或按 Alt 加下方向键打开选择器。</span>
    <small role="status" id="vq-range-status" class="vq-muted">${hint}</small>
  </form><div class="vq-calendar-layer">${panel(kind,range)}</div>`
}

function bind(root: HTMLElement, signal: AbortSignal) {
  const form = root.querySelector('form')!
  const start = form.querySelector('input')!
  const end = form.querySelector<HTMLInputElement>('[name=end]')
  const inputs = end ? { form, start, end } : { form, start }
  bindCalendar({ ...inputs, panel: root.querySelector('dialog')! }, signal)
  bindLocalRange({
    ...inputs, status: form.querySelector('small')!,
    messages: {
      saved: word(form,'saved'), invalid: word(form,'invalid'), cancelled: word(form,'cancelled'),
      dirty: word(form,'dirty'), format: word(form,'invalidFormat'), outside: word(form,'outside'),
    },
  }, signal)
}

function display(value: string, kind: Kind) {
  const normal = value.trim().replace(/[Tt]/g, ' ')
  if (normal.length !== 16 || kind === 'datetime' || !orderedLocalTimes('2024-01-01T00:00',normal.replace(' ','T'))) return normal
  return kind === 'date' ? normal.slice(0, 10) : normal.slice(11)
}

function options(kind: Kind, range: boolean) {
  return `<div class="lab-date-modes">
    <label>
      <select class="vq-field" data-date-kind aria-label="选择内容">
        ${Object.entries(fields).map(([id, field]) =>
          `<option value="${id}" ${id === kind ? 'selected' : ''}>${field.name}</option>`).join('')}
      </select>${icon('chevron-down', 15)}
    </label>
    <button class="vq-btn" type="button" data-date-range aria-pressed="${range}"><span aria-hidden="true"></span>范围</button>
  </div>`
}

function picker(kind: Kind, range: boolean, values: Values = defaults) {
  return `<div class="lab-date-picker vq-stack">${options(kind,range)}
    <div data-picker-fields>${formMarkup(kind,range,display(values.start,kind),display(values.end,kind))}</div>
  </div>`
}

function mountPicker(root: HTMLElement, signal: AbortSignal) {
  const mode = root.querySelector<HTMLSelectElement>('[data-date-kind]')!
  const toggle = root.querySelector<HTMLButtonElement>('[data-date-range]')!
  const body = root.querySelector<HTMLElement>('[data-picker-fields]')!
  const range = () => toggle.getAttribute('aria-pressed') === 'true'
  // The single and range versions share their first field. Keep text and
  // reset values separately, without holding onto detached dialogs.
  const saved = new Map<string, { value: string, defaultValue: string }>()
  const inputs = () => body.querySelectorAll<HTMLInputElement>('form [data-local]')
  const key = (input: HTMLInputElement) => input.dataset.local + '-' + input.name
  let session = new AbortController()
  function change() {
    const kind = mode.value as Kind
    if (!Object.hasOwn(fields,kind)) return
    session.abort()
    for (const input of inputs()) saved.set(key(input), { value: input.value, defaultValue: input.defaultValue })
    body.innerHTML = formMarkup(kind,range(),display(defaults.start,kind),display(defaults.end,kind))
    for (const input of inputs()) {
      const draft = saved.get(key(input))
      if (draft) Object.assign(input,draft)
    }
    session = new AbortController()
    bind(body,session.signal)
    root.dispatchEvent(new Event('vq-surface-change',{bubbles:true}))
  }
  listen(signal,mode,'change',change)
  listen(signal,toggle,'click',() => {
    toggle.setAttribute('aria-pressed', String(!range()))
    change()
  })
  signal.addEventListener('abort', () => session.abort(), { once:true })
  bind(body,session.signal)
}

function initial() {
  const value = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('picker') || ''
  const match = /^(date|time|datetime)(-range)?$/.exec(value)
  const kind = (match?.[1] ?? 'datetime') as Kind
  const range = match ? !!match[2] : true
  return { kind, range, start: display(defaults.start,kind), end: display(defaults.end,kind) }
}

const preset = initial()
export const dates: Demo = {
  id: 'C26', title: '日期与时间', name: 'Date & Time',
  html: picker(preset.kind,preset.range),
  mount(root, signal) {
    // The server-built document starts with a date-time range.
    if ((preset.kind !== 'datetime' || !preset.range) && !root.querySelector('[data-picker-config]')) root.innerHTML = dates.html
    mountPicker(root,signal)
  },
}

function check(value: string, kind: Kind) {
  const text = display(value,kind)
  const canonical = kind === 'time' ? '2024-01-01T' + text : kind === 'date' ? text + 'T00:00' : text.replace(' ','T')
  if (canonical.length !== 16 || !orderedLocalTimes('2024-01-01T00:00',canonical)) {
    throw new Error('请填写有效的' + fields[kind].name + '，例如 ' + display(defaults.start,kind))
  }
  return canonical
}

export const dateRecipe = recipe(
  '选择日期、时间或两者，打开「范围」可分别设置起止值。轻点输入框旁的按钮或按 Alt 加下方向键打开选择器。',
  { ...preset } as Values,
  { kind:'date 只选日期，time 只选时间，datetime 同时选择日期和时间。', range:'开启后选择开始与结束，关闭后只使用 start。',
    start:'填写日期、24 小时时间或用空格分隔的日期与时间。', end:'范围的结束值，不能早于开始值。' },
  (root, config) => {
    if (!Object.hasOwn(fields,config.kind)) throw new Error('kind 可填 date、time 或 datetime')
    const kind = config.kind as Kind
    const start = check(config.start,kind)
    if (config.range && !orderedLocalTimes(start,check(config.end,kind))) throw new Error('结束值不能早于开始值')
    root.innerHTML = picker(kind,config.range,config)
    root.querySelector('.lab-date-picker')!.setAttribute('data-picker-config','')
  },
)
