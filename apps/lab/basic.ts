import { bindChecks, bindChips, bindStepper, bindToggle, stepperMarkup } from '../../packages/components/basic.js'
import { motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { tabMotion } from '../../packages/dom/transitions.js'
import { contactCurve, seatCurve } from '../../packages/tokens/timing.js'
import { motion } from '../../packages/tokens/index.js'
import { navIconMarkup } from '../../packages/components/nav.js'
import { icon } from './icons.js'
import type { Demo } from './types.js'

export function reminderMarkup(options: { min: number, max: number, value: number, step?: number }) {
  return `<div class="vq-row"><span>提前提醒</span>
    <div class="vq-row">
      ${stepperMarkup({ ...options, label: '提前提醒分钟数', decrease: '减少时间', increase: '增加时间' })}
      <span>分钟</span>
    </div>
  </div>`
}

function buttons(root: HTMLElement, signal: AbortSignal) {
  bindToggle(root, signal)
  const heart=root.querySelector<HTMLButtonElement>('button[aria-pressed]')!
  const shape=heart.querySelector('svg')!
  let change:Animation|undefined
  heart.addEventListener('click',()=>{
    if(!shape.animate || !motionAllowed())return
    const on=heart.getAttribute('aria-pressed')==='true'
    const from=getComputedStyle(shape).scale
    change?.cancel()
    change=shape.animate([{scale:from==='none'? '1':from,easing:contactCurve},
      {scale:on?'1.19 1.12':'.79 .86',offset:.4,easing:seatCurve},{scale:'1'}],
      {duration:on?282:208})
    change.id='vq-favorite'
    watchMotion(change)
  },{signal})
  signal.addEventListener('abort',()=>change?.cancel(),{once:true})
  const add = root.querySelector<HTMLButtonElement>('.vq-primary')!
  const clear = root.querySelector<HTMLButtonElement>('[data-clear]')!
  const action = add.querySelector('span')!.textContent
  const status = root.querySelector('output')!
  const arrival=tabMotion(signal)
  function feedback(message:string){
    if (status.textContent === message) return
    status.textContent=message
    arrival(status)
  }
  let count = 0
  let timer = 0
  add.addEventListener('click', () => {
    if (add.getAttribute('aria-busy') === 'true') return
    add.setAttribute('aria-busy', 'true')
    feedback('正在' + action)
    timer = window.setTimeout(() => {
      add.removeAttribute('aria-busy')
      feedback(`已${action} ${++count} 项`)
    }, motion.present.ms)
  }, { signal })
  clear.addEventListener('click', () => {
    window.clearTimeout(timer)
    add.removeAttribute('aria-busy')
    count = 0
    feedback('已' + clear.textContent)
  }, { signal })
  signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
}

function filter(root: HTMLElement, signal: AbortSignal) {
  bindChips(root, signal)
  const output = root.querySelector('output')!
  const papers = [
    ['图标网格', '036'], ['动效草图', '025'], ['接口约定', '14'],
    ['导出规范', '014'], ['海岸采风', '237'], ['发布清单', '1567'],
  ] as const
  function update() {
    const selected = Array.from(root.querySelectorAll<HTMLElement>('.vq-chip:has([aria-pressed=true])'))
    const matches = papers.filter(([,tags]) => selected.every(el => tags.includes(el.dataset.tag!)))
    output.textContent = !matches.length ? '没有同时包含这些标签的文档' :
      matches.length + ' 份文档 · ' + matches.slice(0,2).map(([title]) => title).join('、') +
      (matches.length > 2 ? '等' : '')
  }
  root.addEventListener('click', update, {signal})
  update()
}

function chip(name: string, checked: boolean, index: number) {
  return `<span class="vq-chip" data-tag="${index}">
    <button type="button" aria-pressed="${checked}">${icon('check', 15)}<span>${name}</span></button>
    <button type="button" data-remove aria-label="移除${name}">${icon('x', 14)}</button>
  </span>`
}

export const basic: Demo[] = [
  {
    id: 'C01', title: '按钮', name: 'Button', mount: buttons,
    html: `<div class="lab-buttons vq-stack">
      <div class="vq-row vq-actions">
        <button class="vq-btn vq-primary" type="button">${icon('plus', 17)}<span>添加</span></button>
        <button class="vq-btn" type="button" data-clear><span>清空</span></button>
        ${navIconMarkup({ icon: 'heart', label: '收藏', pressed: false })}
      </div>
      <output aria-live="polite">待导入照片 · 0 项</output>
    </div>`
  },
  {
    id: 'C02', title: '筛选标签', name: 'Chips', mount: filter,
    html: `<div class="lab-filter vq-stack"><div class="vq-row" role="group" aria-label="内容筛选" tabindex="-1">
      ${chip('设计', true, 0)}${chip('开发', false, 1)}${chip('灵感', false, 2)}
    </div><output class="vq-muted"></output></div>`
  },
  {
    id: 'C06', title: '步进器', name: 'Stepper', mount: bindStepper,
    html: reminderMarkup({ min: 0, max: 99, value: 3 })
  },
  {
    id: 'C07', title: '选择框', name: 'Checkbox & Radio', mount: bindChecks,
    html: `<div class="vq-checks vq-stack">
      <div class="vq-check-set" role="group" aria-labelledby="vq-sync-label">
        <span id="vq-sync-label">同步内容</span>
        <div class="vq-row">
          <label data-vq-elastic="row"><input class="vq-choice" type="checkbox" data-all>全选</label>
          <label data-vq-elastic="row"><input class="vq-choice" type="checkbox" data-choice checked>图片</label>
          <label data-vq-elastic="row"><input class="vq-choice" type="checkbox" data-choice>视频</label>
        </div>
      </div>
      <div class="vq-check-set" role="radiogroup" aria-labelledby="vq-quality-label">
        <span id="vq-quality-label">画质</span>
        <div class="vq-row">
          <label data-vq-elastic="row"><input class="vq-choice" type="radio" name="quality" checked>原图</label>
          <label data-vq-elastic="row"><input class="vq-choice" type="radio" name="quality">压缩</label>
        </div>
      </div>
    </div>`
  }
]
