import { segmentsMarkup, sliderMarkup, switchMarkup } from '../../packages/components/adjust.js'
import { stepperMarkup } from '../../packages/components/basic.js'
import { swatchMarkup } from '../../packages/components/nav.js'
import { glyph } from './icons.js'
import { commands, disclosure, group, row, strip, tool } from './studio-parts.js'

export const sizes = [
  { key: 'small', name: '小号', height: 28 },
  { key: 'regular', name: '标准', height: 36 },
  { key: 'large', name: '大号', height: 46 },
] as const
export const photos = [
  { id: 'coast', name: '海岸线', desc: '蓝色海面上一道弧形的白色船迹' },
  { id: 'sun', name: '夏至', desc: '橙红色的太阳与山脊' },
  { id: 'night', name: '蓝调时刻', desc: '紫色轮廓光下的人物侧影' },
]
export const alignments = ['左对齐','居中','右对齐']
export const styles = ['玻璃','实色','轻量']
export const tones = ['原色','鲜明','黑白']
export const labels = ['图标与文字','仅图标','仅文字']
const tints = [['blue','蓝色'],['orange','橙色'],['rose','玫红色'],['violet','紫色']] as const
const rows = ['工具栏','按钮','文本框','分段选择','弹出菜单','步进器','滑块','复选框']
type Size = typeof sizes[number]

export function initial(i: number) {
  return { photo: i, title: photos[i]!.name, align: 1, tone: 0, font: 15, shown: true, zoom: 100 }
}

export function defaults() {
  return { focus: 'all', style: 0, tint: 'blue', label: 0, disabled: false,
    stars: new Set<number>(), items: sizes.map((_,i) => initial(i)) }
}

export type Options = ReturnType<typeof defaults>
export type Sample = ReturnType<typeof initial>

export function header() {
  const toggle = (size: string, name: string, title: string) =>
    tool(size,name,'','aria-pressed="false"',title)
  return strip('var-tools','预览尺寸',
    group(2,tool('all','对比全部尺寸','squares-four','aria-pressed="true"'),
      toggle('small','仅小号','小'),toggle('regular','仅标准','中'),toggle('large','仅大号','大')) +
    group(1,tool('reset','重置全部样式','arrow-counter-clockwise')))
}

function picker(key: string, title: string, values: string[]) {
  const choices = values.map((name,i) => `<option value="${i}">${name}</option>`)
  return `<div class="var-select vq-select-field">
    <select data-menu="${key}" aria-label="${title}">${choices.join('')}</select>
    </div>`
}

function settings() {
  return `<div class="var-settings">
    <div class="var-material">${segmentsMarkup({ items: styles, label:'控件样式', name:'var-material' })}</div>
    <div class="var-tints" role="radiogroup" aria-label="强调色">
      ${tints.map(([value,label]) => swatchMarkup({name:'var-tint',value,label})).join('')}
    </div>
    <div class="var-labels">${picker('var-labels','按钮内容',labels)}</div>
    <div class="var-enable">${switchMarkup({label:'停用'})}</div>
    </div>`
}

function preview({ key, name }: Size) {
  const menu = 'var-menu-' + key
  const controls = group(1,
    tool('prev','上一张封面','caret-left'),tool('next','下一张封面','caret-right'),
    tool('star','收藏','heart','aria-pressed="false"'),tool('more',name + '封面菜单','dots-three',disclosure(menu)))
  return `<div class="var-photo">
      <div class="var-frame"><img alt="" draggable="false"></div>
      <div class="vq-tools" data-size="${key}" role="toolbar" aria-label="${name}图片工具栏">${controls}</div>
    </div>
    <div class="var-caption" dir="auto"></div>
    ${commands(menu,name + '封面操作',
      row('preview','预览','eye') + row('star','收藏','heart') +
      row('next','下一张封面','caret-right','data-section') + row('restore','还原设置','arrow-counter-clockwise'))}`
}

function actions({ key, name }: Size) {
  return `<div class="var-actions">
    <button type="button" class="vq-btn vq-primary" aria-haspopup="dialog" aria-expanded="false"
      aria-label="预览${name}封面" aria-controls="var-preview-${key}">${glyph('eye')}<span>预览</span></button>
    <button type="button" class="vq-btn" data-restore aria-label="还原${name}设置">
      ${glyph('arrow-counter-clockwise')}<span>还原</span></button>
    </div>
    <dialog class="var-preview vq-nav-modal" id="var-preview-${key}" aria-label="${name}封面预览">
      <div class="var-frame"><img alt=""></div>
      <div class="var-caption" dir="auto"></div>
      <button type="button" class="vq-action vq-inline-icon" aria-label="关闭预览" data-safe>${glyph('x',17)}</button>
    </dialog>`
}

function sample(size: Size) {
  const { name, key, height } = size
  const controls = [
    preview(size), actions(size),
    `<input class="vq-field" type="text" maxlength="36" autocomplete="off" aria-label="${name}封面标题" placeholder="输入标题">`,
    segmentsMarkup({ label:name + '滤镜', name:'var-tone-' + key, items:tones }),
    picker('var-placement-' + key,name + '标题对齐方式',alignments),
    stepperMarkup({label:name+'字号',min:11,max:24,value:15,decrease:'减小字号',increase:'增大字号'}),
    `<div class="var-zoom">${sliderMarkup({ label:name + '缩放', entryLabel:'数值', value:100, min:100, max:200,
      unit:'%', compact:true, trackAction:'seek' })}<span>100%</span></div>`,
    `<div class="vq-checks"><label><input type="checkbox" class="vq-choice" checked>显示标题</label></div>`,
  ]
  return `<section class="var-example vq-variant" data-size="${key}" aria-labelledby="var-${key}">
    <h2 id="var-${key}">${name} <small>${height} px</small></h2>
    ${controls.map((content,i) => `<div class="var-cell"><span class="var-row" aria-hidden="true">${rows[i]}</span>
      <div class="var-item">${content}</div></div>`).join('')}
    </section>`
}

export function markup() {
  return `<div class="var-studio">${settings()}
    <div class="var-matrix">
      <div class="var-ruler" aria-hidden="true"><span>控件</span>${rows.map(text => `<span>${text}</span>`).join('')}</div>
      ${sizes.map(sample).join('')}
    </div>
    <p class="var-hint">右键点按或长按封面可打开菜单。每组设置单独保留。</p>
    </div>`
}
