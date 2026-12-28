import { bindChecks, bindChips, bindStepper, bindToggle, stepperMarkup } from '../../packages/components/basic.js'
import { motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { contentMotion } from '../../packages/dom/transitions.js'
import { contactCurve, seatCurve } from '../../packages/tokens/timing.js'
import { motion } from '../../packages/tokens/index.js'
import { navIconMarkup } from '../../packages/components/nav.js'
import { icon } from './icons.js'
import type { Demo } from './types.js'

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
  const arrival=contentMotion(signal)
  function feedback(message:string,direction=1){
    status.textContent=message
    arrival(status,direction,6)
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
    feedback('已' + clear.textContent, -1)
  }, { signal })
  signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
}

function chip(name: string, checked: boolean) {
  return `<span class="vq-chip">
    <button type="button" aria-pressed="${checked}">${icon('check', 15)}<span>${name}</span></button>
    <button type="button" data-remove aria-label="移除${name}">${icon('x', 14)}</button>
  </span>`
}

export const basic: Demo[] = [
  {
    id: 'C01', title: '按钮', name: 'Button', mount: buttons,
    html: `<div class="vq-row vq-actions">
      <button class="vq-btn vq-primary" type="button">${icon('plus', 17)}<span>添加</span></button>
      <button class="vq-btn" type="button" data-clear><span>清空</span></button>
      ${navIconMarkup({ icon: 'heart', label: '收藏', pressed: false })}
      <output aria-live="polite"></output>
    </div>`
  },
  {
    id: 'C02', title: '筛选标签', name: 'Chips', mount: bindChips,
    html: `<div class="vq-row" role="group" aria-label="内容筛选" tabindex="-1">
      ${chip('设计', true)}${chip('开发', false)}${chip('灵感', false)}
    </div>`
  },
  {
    id: 'C06', title: '步进器', name: 'Stepper', mount: bindStepper,
    html: stepperMarkup({ label: '数量', min: 0, max: 99, value: 3, decrease: '减少', increase: '增加' })
  },
  {
    id: 'C07', title: '选择框', name: 'Checkbox & Radio', mount: bindChecks,
    html: `<div class="vq-checks vq-stack">
      <div class="vq-row" role="group" aria-label="同步内容">
        <label data-vq-elastic="row"><input class="vq-choice" type="checkbox" data-all>全选</label>
        <label data-vq-elastic="row"><input class="vq-choice" type="checkbox" data-choice checked>图片</label>
        <label data-vq-elastic="row"><input class="vq-choice" type="checkbox" data-choice>视频</label>
      </div>
      <div class="vq-row" role="radiogroup" aria-label="质量">
        <label data-vq-elastic="row"><input class="vq-choice" type="radio" name="quality" checked>原图</label>
        <label data-vq-elastic="row"><input class="vq-choice" type="radio" name="quality">压缩</label>
      </div>
    </div>`
  }
]
