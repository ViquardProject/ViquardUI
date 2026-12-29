import { copyAttr } from '../../packages/components/shared/copy.js'
import { colorEditorCopy } from './fields-copy.js'
import { sectionMotion } from './reflow.js'
import { bindSelectField } from '../../packages/components/data.js'
import { bindStepper, stepperMarkup } from '../../packages/components/basic.js'
import { bindColor, navigationLens, roving, toolbar } from '../../packages/components/nav.js'
import { glyph } from './icons.js'
import { part } from './nav-parts.js'
import { faces, format, type Notebook, type Inspector, type Block, type Flag } from './studio-doc-model.js'

const formatTabs = [['style','样式'],['layout','布局'],['extra','更多']] as const
const styles = [
  ['bold','粗体','text-b'], ['italic','斜体','text-italic'],
  ['underline','下划线','text-underline'], ['strike','删除线','text-strikethrough'],
] as const
const alignments = [
  ['left','左对齐','text-align-left'],['center','居中对齐','text-align-center'],
  ['right','右对齐','text-align-right'],['justify','两端对齐','text-align-justify'],
] as const
const ranges = { size: [7,72], tracking: [-.1,.3], indent: [0,5], margin: [3,20] } as const

function options(values: ReadonlyArray<readonly [string | number,string]>) {
  return values.map(([key,label]) => `<option value="${key}">${label}</option>`).join('')
}

function select(key: string, name: string, items: Parameters<typeof options>[0]) {
  return `<div class="vq-select-field">
    <select data-setting="${key}" aria-label="${name}">${options(items)}</select>
  </div>`
}

function palette(key: string, name: string) {
  return `<div class="doc-pair">${name}
    <div class="vq-color-field"><input data-setting="${key}" type="color" ${copyAttr(colorEditorCopy)} data-preset="预设颜色" data-hex="十六进制颜色" data-format="HEX" data-example="#007AFF" aria-label="${name}"></div></div>`
}

function field(key: keyof typeof ranges, label: string, step = 1) {
  const [min,max] = ranges[key]
  return stepperMarkup({name:key,label,min,max,step,value:min,decrease:"减少"+label,increase:"增加"+label})
}

function toggles(name: string, items: ReadonlyArray<readonly [string,string,string]>) {
  const controls = items.map(([id,label,symbol]) =>
    `<button type="button" class="vq-action" data-vq-tip="${label}" aria-label="${label}" data-doc-action="${id}">${glyph(symbol,17)}</button>`)
  return `<div class="doc-buttons vq-tools" data-size="small" role="toolbar" aria-label="${name}">
    <div class="vq-toolgroup">${controls.join('')}</div></div>`
}

function lineSpacing() {
  return `<div class="doc-pair">行距${select('line','行距', [
    [1,'单倍'], [1.15,'1.15 倍'], [1.32,'1.32 倍'], [1.5,'1.5 倍'], [1.8,'1.8 倍'], [2,'双倍'],
  ])}</div>`
}

function stylePanel() {
  return `<div class="doc-settings" data-section-name="style" role="tabpanel" id="doc-style" aria-labelledby="doc-tab-style">
    <section>
      <strong>字体</strong>
      ${select('face','字体',faces.map(([name],i) => [i,name]))}
      <div class="doc-pair">${select('weight','字重',[[400,'常规'],[500,'中等'],[600,'半粗体'],[700,'粗体']])}
        ${field('size','字号，磅')}</div>
      ${toggles('字符外观',styles)}
    </section>
    <section>
      ${palette('color','文字颜色')}
      ${toggles('段落对齐',alignments)}
    </section>
    <section>
      ${lineSpacing()}
      <div class="vq-checks"><label class="doc-pair">首字下沉<input type="checkbox" data-setting="drop" class="vq-choice"></label></div>
    </section>
  </div>`
}

function otherPanels() {
  return `<div class="doc-settings" data-section-name="layout" role="tabpanel" id="doc-layout" aria-labelledby="doc-tab-layout">
    <section><strong>间距与缩进</strong>
      <div class="doc-pair">字符间距（em）${field('tracking','字符间距',.01)}</div>
      <div class="doc-pair">首行缩进（字）${field('indent','首行缩进')}</div>
    </section>
  </div>
  <div class="doc-settings" data-section-name="extra" id="doc-extra" role="tabpanel" aria-labelledby="doc-tab-extra">
    <section>
      <button type="button" class="doc-reset vq-btn" data-doc-action="reset">${glyph('arrow-counter-clockwise',16)}还原当前文字样式</button>
      <div class="vq-checks"><label class="doc-pair">显示字数<input type="checkbox" data-setting="count" class="vq-choice"></label></div>
    </section>
  </div>
  <div class="doc-settings" data-section-name="page">
    <section><strong>页面</strong>
      <div class="doc-pair">方向${select('landscape','页面方向',[['no','纵向'],['yes','横向']])}</div>
      <div class="doc-pair">页边距（%）${field('margin','页边距')}</div>
      ${palette('paper','纸张颜色')}
    </section>
    <section><strong>插图</strong>
      ${select('image','文稿插图',[['','无'],['coast','海岸'],['sun','夏至'],['night','夜曲']])}
    </section>
  </div>`
}

export function panelHTML() {
  const tabs = formatTabs.map(([key,label]) => `<button type="button" id="doc-tab-${key}" data-tab="${key}"
    role="tab" aria-controls="doc-${key}"><span data-vq-sample>${label}</span></button>`)
  return `<aside id="doc-inspector" class="vq-drawer" aria-label="文稿检查器">
    <header data-vq-shell><strong>文本</strong><button type="button" class="vq-action vq-inline-icon" data-vq-elastic="inline" aria-label="收起检查器" id="doc-close">${glyph('x',16)}</button></header>
    <div class="doc-inside">
      <div id="doc-block">${select('target','编辑对象',[['title','标题'],['body','正文']])}</div>
      <div class="vq-nav"><div class="vq-nav-rail" role="tablist" aria-label="文字格式">${tabs.join('')}</div></div>
      ${stylePanel()}${otherPanels()}
    </div>
  </aside>`
}

function setTabs(panel: HTMLElement, tab: Inspector) {
  const page = tab === 'page'
  const list = part(panel,'[role=tablist]')
  part(panel,'header strong').textContent = page ? '文稿' : '文本'
  list.hidden = part(panel,'#doc-block').hidden = page
  list.querySelectorAll<HTMLButtonElement>('[role=tab]').forEach(button => {
    const selected = button.dataset.tab === tab
    button.setAttribute('aria-selected',String(selected))
    button.tabIndex = selected ? 0 : -1
    if (selected && list.dataset.selected !== tab) {
      list.dataset.selected = tab
      list.dispatchEvent(new Event('vq-sync'))
    }
  })
  panel.querySelectorAll<HTMLElement>('[data-section-name]').forEach(el => {
    el.hidden = el.dataset.sectionName !== tab
  })
}

type Entry = HTMLInputElement | HTMLSelectElement
export function paintSettings(panel: HTMLElement, state: Notebook, skip?: Entry) {
  const doc = state.read()
  const current = doc.format[state.target]
  const settings: Record<string,string | number | boolean> = { ...current, target: state.target, count: state.count,
    image: doc.image, landscape: doc.landscape ? 'yes' : 'no', margin: doc.margin, paper: doc.paper }
  panel.querySelectorAll<Entry>('[data-setting]').forEach(el => {
    if (el === skip) return
    const value = settings[el.dataset.setting!]
    if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = !!value
    else if (el.value !== String(value)) {
      el.value = String(value)
      el.dispatchEvent(new Event(el.type === 'number' ? 'change' : 'vq-sync'))
    }
  })
  for (const [id] of [...styles,...alignments]) {
    const on = id === 'bold' ? current.weight >= 600 : settings[id] ?? current.align === id
    part(panel,'[data-doc-action="' + id + '"]').setAttribute('aria-pressed',String(on))
  }
  setTabs(panel,state.tab)
}

function updateSetting(el: Entry, state: Notebook) {
  const key = el.dataset.setting!
  if (key === 'target') { state.target = el.value as Block; return }
  if (key === 'count') { state.count = (el as HTMLInputElement).checked; return }
  if (el instanceof HTMLInputElement && el.type === 'number' && (!el.value || !el.validity.valid)) return
  state.change(doc => {
    const f = doc.format[state.target]
    if (key === 'margin') doc.margin = Number(el.value)
    if (key === 'landscape') doc.landscape = el.value === 'yes'
    if (key === 'paper' || key === 'image') doc[key] = el.value
    if (key === 'color') f.color = el.value
    if (key === 'drop') f.drop = (el as HTMLInputElement).checked
    if (key === 'weight' || key === 'size' || key === 'face' || key === 'tracking' || key === 'indent' ||
      key === 'line') f[key] = Number(el.value)
  }, el.type === 'number' || el.type === 'color' ? key + state.target : '')
}

export function toggleFormat(state: Notebook, id: string) {
  state.change(doc => {
    const f = doc.format[state.target]
    if (id === 'reset') doc.format[state.target] = format(state.target === 'title',doc.index)
    else if (id === 'bold') f.weight = f.weight >= 600 ? 400 : 700
    else if (alignments.some(([name]) => name === id)) f.align = id
    else f[id as Flag] = !f[id as Flag]
  })
}

function bindFields(panel: HTMLElement, signal: AbortSignal) {
  for (const el of panel.querySelectorAll<HTMLSelectElement>('select')) {
    bindSelectField(el,'doc-choice-' + el.dataset.setting,signal)
  }
  for (const el of panel.querySelectorAll<HTMLInputElement>('input[type=color]')) {
    bindColor(el,'doc-choice-' + el.dataset.setting,signal)
  }
  for (const node of panel.querySelectorAll<HTMLElement>('.vq-step')) {
    const el = part<HTMLInputElement>(node,'input')
    el.dataset.setting = el.name
    bindStepper(node,signal)
  }
  for (const bar of panel.querySelectorAll<HTMLElement>('.doc-buttons')) toolbar(bar,signal)
}

export function bindSettings(panel: HTMLElement, state: Notebook, signal: AbortSignal,
  refresh: (skip?: Entry) => void, reveal: () => void) {
  const enter = sectionMotion(signal)
  const list = part(panel,'[role=tablist]')
  bindFields(panel,signal)
  roving(list,signal)
  const tabs = Array.from(list.querySelectorAll<HTMLElement>('[role=tab]'))
  const move = navigationLens(list,tabs,signal)
  const slide = () => move(Math.max(0,formatTabs.findIndex(([key]) => key === state.tab)))
  list.addEventListener('vq-sync',slide,{signal})
  slide()
  function setMode(el: HTMLElement) {
    if (state.tab === el.dataset.tab) return
    state.tab = el.dataset.tab as Inspector
    setTabs(panel,state.tab)
    enter(part(panel,'[data-section-name="' + state.tab + '"]'), el)
  }
  list.addEventListener('keydown', e => {
    if (e.defaultPrevented && document.activeElement instanceof HTMLButtonElement) setMode(document.activeElement)
  }, {signal})
  panel.addEventListener('click', e => {
    const button = e.target instanceof Element ? e.target.closest('button') : null
    if (button?.dataset.tab) setMode(button)
    if (!button?.dataset.docAction) return
    toggleFormat(state, button.dataset.docAction)
    refresh()
  }, { signal })
  panel.addEventListener('input', e => {
    const el = e.target
    if (!(el instanceof HTMLSelectElement || el instanceof HTMLInputElement) || !el.dataset.setting) return
    updateSetting(el,state)
    refresh(el)
    if (el.dataset.setting === 'target') reveal()
  }, { signal })
  panel.addEventListener('focusout', e => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'number') paintSettings(panel,state)
  }, { signal })
}
