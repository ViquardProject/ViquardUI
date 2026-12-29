import { bindColor, bindContrast } from '../../packages/components/nav.js'
import { bindWeekdays, weekCodes, weeklySchedule, type Weekday } from '../../packages/components/data.js'
import { copyAttr, word } from '../../packages/components/shared/copy.js'
import { colorEditorCopy } from './fields-copy.js'
import { part } from './nav-parts.js'
import { recipe, type Recipe } from './recipe.js'
import type { Demo } from './types.js'

function chip(name: 'text' | 'background', label: string, value: string) {
  return `<div class="vq-color-field"><input type="color" name="${name}" aria-label="${label}" value="${value}"
    data-preset="预设颜色" data-hex="十六进制颜色" data-format="HEX" data-example="#007AFF"
    ${copyAttr(colorEditorCopy)}></div>`
}

function bindChip(input: HTMLInputElement, id: string, signal: AbortSignal) {
  bindColor(input,id,signal)
  const caption = document.createElement('span')
  caption.textContent = input.getAttribute('aria-label')
  const hex = document.createElement('span')
  hex.dir = 'ltr'
  caption.append(hex)
  input.nextElementSibling!.append(caption)
  return () => { hex.textContent = input.value.toUpperCase() }
}

const contrast: Demo = {
  id:'C73', title:'文字配色对比度', name:'Contrast Checker',
  html:`<form class="vq-stack lab-contrast"
    ${copyAttr({aaa:'正文 AAA',aa:'正文 AA',large:'仅大字 AA',low:'对比度不足'})}>
    <div class="lab-contrast-proof">沿着海岸，向南</div>
    <div class="lab-contrast-pair">
      ${chip('text','文字','#126383')}
      <button type="button" class="vq-action vq-inline-icon" aria-label="交换文字与背景颜色" data-vq-tip="交换颜色">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor"
          stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <path d="M4 8h16l-4-4M20 16H4l4 4"/>
        </svg>
      </button>
      ${chip('background','背景','#e0f2f5')}
    </div>
    <div class="lab-contrast-result">
      <output></output><button type="button" class="vq-action"
        aria-description="在黑、白之间选择对比度更高的字色" data-vq-tip="在黑、白之间选择对比度更高的字色">自动选字色</button>
    </div>
  </form>`,
  mount(root,signal) {
    const result = part(root,'output')
    const text = part<HTMLInputElement>(root,'input[name=text]')
    const background = part<HTMLInputElement>(root,'input[name=background]')
    const ink = bindChip(text,'vq-ink-picker',signal)
    const paper = bindChip(background,'vq-paper-picker',signal)
    bindContrast({
      text, background, sample:part(root,'.lab-contrast-proof'),
      swap:part(root,'.lab-contrast-pair > button'), match:part(root,'.lab-contrast-result button'),
      report(ratio) {
        ink()
        paper()
        const key = ratio >= 7 ? 'aaa' : ratio >= 4.5 ? 'aa' : ratio >= 3 ? 'large' : 'low'
        result.textContent = (Math.floor(ratio * 100) / 100).toFixed(2) + '∶1 · ' + word(result,key)
      }
    },signal)
  },
}

const dayNames = Array.from('一二三四五六日')
const repeat:Demo = {
  id:'C74', title:'每周重复', name:'Weekday Picker',
  html:`<form class="vq-week" ${copyAttr({none:'不重复',next:'从今天起的三次日程'})}>
    <div class="vq-row" role="group" aria-label="重复日期预设">
      <button type="button" data-weekdays="MO TU WE TH FR">周一至周五</button>
      <button type="button" data-weekdays="SA SU">周末</button>
      <button type="button" data-weekdays="${weekCodes.join(' ')}">每天</button>
    </div>
    <div role="group" aria-label="每周重复的日期">
      ${weekCodes.map((day,i) => `<label>
        <input type="checkbox" name="weekday" value="${day}" data-weekday aria-label="周${dayNames[i]}"
          ${[0,2,4].includes(i) ? 'checked' : ''}><span>${dayNames[i]}</span>
      </label>`).join('')}
    </div>
    <output></output><input type="hidden" name="rrule" disabled>
  </form>`,
  mount(root,signal) {
    const form = part<HTMLFormElement>(root,'form')
    const result = part(root,'output')
    const rule = part<HTMLInputElement>(form,'[name=rrule]')
    const format = new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric'})
    bindWeekdays(form,signal,state => {
      if (rule.disabled !== !state.rule) rule.disabled = !state.rule
      rule.value = state.rule
      const label = document.createElement('span')
      label.textContent = word(form,state.rule ? 'next' : 'none')
      result.replaceChildren(label,state.dates.map(date => format.format(date)).join('、'))
    })
    // form.reset(); new FormData(form) can run before the reset listener's
    // microtask. Serialize the same checked days that the browser just read.
    form.addEventListener('formdata', event => {
      const data = event.formData
      const {rule} = weeklySchedule(data.getAll('weekday') as Weekday[])
      if (rule) data.set('rrule', rule)
      else data.delete('rrule')
    }, {signal})
  }
}

export const utilities = [contrast, repeat]
export const utilityRecipes:Record<string,Recipe> = {
  C73:recipe('预览文字和背景的对比度，检查普通正文是否达到 4.5∶1。', {
    text:'#126383', background:'#e0f2f5', sample:'沿着海岸，向南'
  }, {text:'六位 HEX 字色。',background:'六位 HEX 底色。',sample:'用于预览的一行文字。'},
  (root,{text,background,sample}) => {
    for (const hex of [text,background]) {
      if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error('请填写六位色值，例如 #126383')
    }
    part(root,'.lab-contrast-proof').textContent = sample
    for (const [name,value] of Object.entries({text,background})) {
      const field = part<HTMLInputElement>(root,'input[name='+name+']')
      field.defaultValue = field.value = value
    }
  }),
  C74:recipe('选择每周重复的日期。预览从今天开始，表单可读取 iCalendar 的 RRULE。',{
    days:['MO','WE','FR'], weekdays:'周一至周五'
  },{days:'用 MO、TU、WE、TH、FR、SA、SU 表示周一到周日。空数组表示不重复。',weekdays:'周一到周五的快捷按钮名称。'},
  (root,{days,weekdays}) => {
    if (days.some(d => !weekCodes.includes(d as Weekday)) || new Set(days).size !== days.length) {
      throw new Error('请使用不重复的两位英文星期代码')
    }
    part(root,'[data-weekdays]').textContent = weekdays
    for (const el of root.querySelectorAll<HTMLInputElement>('[data-weekday]')) el.defaultChecked = days.includes(el.value)
  },['days'])
}
