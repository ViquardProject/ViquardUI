import {
  bindAutoSize, bindFileSelection, bindLocalRange, bindPassword, bindSuggestions, bindTask, listen,
} from '../../packages/components/data.js'
import { choiceField, mountField, statusLine } from './data-picker.js'
import { icon } from './icons.js'
import { copyAttr } from '../../packages/components/shared/copy.js'
import { bindCalendar } from '../../packages/components/data.js'
import type { Demo } from './types.js'

const inputs: Demo = {
  id: 'C24', title: '文本输入', name: 'Text Fields',
  html: `<div class="vq-stack vq-data">
    <label class="vq-data-field">昵称<input class="vq-field" autocomplete="nickname"
      aria-describedby="vq-name-hint" placeholder="输入昵称" maxlength="20" value="Lin"></label>
    <div class="vq-data-field"><label for="vq-password">密码</label>
      <div class="vq-password">
        <input type="password" id="vq-password" class="vq-field" autocomplete="new-password" placeholder="仅作演示">
        <button class="vq-data-icon" data-vq-elastic="inline" type="button" aria-label="显示密码" aria-pressed="false">
          ${icon('eye')}${icon('eyeOff')}
        </button>
      </div>
    </div>
    <label class="vq-data-field">备注<textarea rows="1" class="vq-field" placeholder="可输入多行文字"></textarea></label>
    <small id="vq-name-hint" role="status" class="vq-muted">昵称最多 20 个字符</small>
  </div>`,
  mount(root, signal) {
    const name = root.querySelector('input')!
    const hint = root.querySelector('small')!
    const limit = hint.textContent!
    const password = root.querySelector<HTMLInputElement>('input[type=password]')!
    bindPassword(password, root.querySelector('button')!, signal)
    bindAutoSize(root.querySelector('textarea')!, signal)
    const validate = () => {
      const valid = Boolean(name.value.trim())
      name.setAttribute('aria-invalid', String(!valid))
      hint.textContent = valid ? limit : '请填写昵称'
    }
    listen(signal, name, 'blur', validate)
    listen(signal, name, 'input', () => {
      if (name.getAttribute('aria-invalid') === 'true' && name.value.trim()) validate()
    })
  },
}

const cities: Record<string, readonly string[]> = {
  east: ['上海', '杭州', '南京', '苏州'], south: ['广州', '深圳', '珠海', '厦门'],
  north: ['北京', '天津', '石家庄', '太原'], southwest: ['成都', '重庆', '昆明', '贵阳'],
}

const combo: Demo = {
  id: 'C25', title: '选择与补全', name: 'Combobox',
  html: `<div class="vq-stack vq-data">
    ${choiceField('region', '地区', `
      <option value="east">华东</option><option value="south">华南</option>
      <option value="north">华北</option><option value="southwest">西南</option>
    `)}
    <label class="vq-data-field">城市<input class="vq-field" role="combobox" aria-expanded="false"
      aria-autocomplete="list" aria-controls="vq-cities" autocomplete="off" placeholder="输入或选择城市"></label>
    <ul role="listbox" id="vq-cities" aria-label="城市建议" hidden></ul>
    <small class="vq-muted" role="status"></small>
    <output>尚未选择城市</output>
  </div>`,
  mount(root, signal) {
    const region = mountField(root, signal)
    const input = root.querySelector('input')!
    const output = root.querySelector('output')!
    listen(signal, input, 'input', () => {
      if (output.value !== '尚未选择城市') output.value = '尚未选择城市'
    })
    const suggestions = bindSuggestions({
      input, list: root.querySelector('ul')!, status: root.querySelector('small')!,
      empty: '没有匹配的城市', failed: '建议加载失败',
      query: async term => (cities[region.value] || []).filter(city => city.includes(term.trim())),
      commit: value => { output.value = '已选 · ' + value },
    }, signal)
    listen(signal, region, 'change', () => {
      input.value = ''
      output.value = '尚未选择城市'
      suggestions.refresh()
    })
  },
}

function localField(part: string, label: string, value: string) {
  return `<div class="vq-calendar-line">
    <label class="vq-data-field">${label}<span class="vq-local-time">
      <input class="vq-field" type="datetime-local" min="2024-01-01T00:00" required
        aria-describedby="vq-range-status" value="${value}"><span aria-hidden="true"></span>
    </span></label>
    <button type="button" class="vq-calendar-open" data-vq-elastic="inline" data-calendar="${part}" aria-expanded="false"
      aria-haspopup="dialog" aria-controls="vq-range-calendar" aria-label="选择${label}日期"
      aria-keyshortcuts="Alt+ArrowDown">${icon('calendar', 20)}</button>
  </div>`
}

const dates: Demo = {
  id: 'C26', title: '日期与时间', name: 'Date Range',
  html: `<form class="vq-stack vq-data">
    ${localField('start', '开始', '2028-02-29T09:00')}
    ${localField('end', '结束', '2028-03-01T10:00')}
    <div class="vq-row">
      <button class="vq-btn" type="reset">取消</button>
      <button class="vq-btn vq-primary" type="submit">确认</button>
    </div>
    <small role="status" id="vq-range-status" class="vq-muted">使用本地时间</small>
  </form>
  <dialog ${copyAttr({
    today:'今天',start:'开始日期',end:'结束日期',peerStart:'，开始日期',peerEnd:'，结束日期',
    day0:'日',day1:'一',day2:'二',day3:'三',day4:'四',day5:'五',day6:'六',
    shortDay:'周{day}',weekday:'星期{day}',year:'{year}年',period:'{year}年{month}月',month:'{month}月',
    fullDate:'{year}年{month}月{day}日 星期{weekday}',prevYear:'上一年',nextYear:'下一年',prevMonth:'上个月',nextMonth:'下个月'
  })} class="vq-calendar" id="vq-range-calendar" aria-labelledby="vq-range-title">
    <div class="vq-calendar-head">
      <button type="button" data-period aria-expanded="false" aria-controls="vq-range-days">
        <span aria-live="polite"></span>${icon('chevron-right', 15)}
      </button>
      <button type="button" data-vq-elastic="inline" data-earlier aria-label="上个月">${icon('chevron-left', 18)}</button>
      <button type="button" data-vq-elastic="inline" data-later aria-label="下个月">${icon('chevron-right', 18)}</button>
    </div>
    <div class="vq-calendar-window">
      <div class="vq-calendar-body" id="vq-range-days" role="grid"></div>
    </div>
    <div class="vq-calendar-caption">
      <strong id="vq-range-title"></strong>
      <span data-preview aria-live="polite"></span>
    </div>
    <div class="vq-calendar-actions">
      <button type="button" data-today>今天</button>
      <button type="button" data-dismiss>取消</button>
      <button type="button" data-accept>完成</button>
    </div>
  </dialog>`,
  mount(root, signal) {
    const form = root.querySelector('form')!
    for (const field of form.querySelectorAll('input')) {
      const readout = field.nextElementSibling!
      const update = () => { readout.textContent = field.value.replace('T', ' ') }
      update()
      listen(signal, field, 'input', update)
      listen(signal, form, 'reset', event => {
        if (!event.defaultPrevented) readout.textContent = field.defaultValue.replace('T', ' ')
      })
    }
    const start = form.querySelector('input')!
    const end = form.querySelector<HTMLInputElement>('.vq-calendar-line:nth-child(2) input')!
    bindCalendar({ form, start, end, panel: root.querySelector('dialog')! }, signal)
    bindLocalRange({
      form, start, end,
      status: root.querySelector('small')!,
      messages: { saved: '时间已确认', invalid: '结束时间不能早于开始时间', cancelled: '已还原时间', dirty: '待确认' },
    }, signal)
  },
}

const files: Demo = {
  id: 'C27', title: '文件与拖放', name: 'File Drop',
  html: `<div class="vq-stack vq-data">
    <label class="vq-drop">
      ${icon('upload')} 选择或拖入图片
      <small class="vq-muted">PNG / JPEG · 最大 2 MB</small>
      <input type="file" aria-label="选择图片" accept="image/png,image/jpeg">
    </label>
    <div class="vq-data-file">${icon('file')}<span>尚未选择</span></div>
    <div class="vq-row">
      <button class="vq-btn" disabled>模拟上传</button>
      <button class="vq-btn" aria-disabled="true">取消</button>
    </div>
    <small role="status" class="vq-muted">仅本地演示，不传输文件</small>
  </div>`,
  mount(root, signal) {
    const input = root.querySelector('input')!
    const status = statusLine(root.querySelector<HTMLElement>('[role=status]')!, signal)
    const upload = root.querySelector('button')!
    const cancel = root.querySelector<HTMLButtonElement>('button:last-child')!
    const filename = root.querySelector<HTMLSpanElement>('.vq-data-file span')!
    const showFile = statusLine(filename, signal)
    const types = input.accept.split(',')
    const max = Number(input.dataset.maxMb ?? 2)
    bindFileSelection({
      input, zone: root.querySelector('label')!, multiple: '一次仅可选一张图片',
      accept: file => {
        if (!types.includes(file.type)) return '仅支持 ' + types.map(type => type.slice(6).toUpperCase()).join(' 和 ')
        if (file.size > max * 1024 * 1024) return '文件大于 ' + max + ' MB'
        return undefined
      },
      accepted: file => {
        showFile(file.name)
        upload.disabled = false
        status('已选择 · 仅本地演示')
      },
      rejected: message => status(message, -1),
    }, signal)
    const stop = bindTask(filename, upload, signal, (task, done) => {
      input.disabled = true
      status('模拟上传中…')
      cancel.setAttribute('aria-disabled', 'false')
      const timer = window.setTimeout(() => {
        done()
        status('模拟完成，文件仍仅在本地')
      }, 1600)
      task.addEventListener('abort', () => {
        window.clearTimeout(timer)
        input.disabled = false
        cancel.setAttribute('aria-disabled', 'true')
      }, { once: true })
    })
    listen(signal, cancel, 'click', () => {
      if (!input.disabled) return
      stop()
      status('已取消，保留已选图片', -1)
    })
  },
}

export const fieldExamples: Demo[] = [inputs, combo, dates, files]
