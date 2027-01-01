import { bindSteps } from '../../packages/components/data.js'
import { escape } from '../../packages/core/markup.js'
import { icon } from './icons.js'
import { checkIndex, recipe, type Recipe } from './recipe.js'
import type { Demo } from './types.js'

const defaults = { labels:['选择文件', '检查内容', '确认发布', '完成'], index:1 }

function row(label: string, i: number) {
  return `<li><button type="button" data-step="${i}">
    <span class="vq-steps-mark vq-crystal" data-glass="control" aria-hidden="true">
      <i class="vq-steps-ring"></i><span>${i+1}</span>${icon('check',16)}
    </span>
    <span data-step-label>${escape(label)}</span><span data-step-done>已完成</span>
  </button></li>`
}

export const steps: Demo = {
  id:'C76', title:'步骤条', name:'Steps',
  html:`<div class="vq-data vq-steps" data-index="${defaults.index}">
    <ol role="list" aria-label="发布步骤">${defaults.labels.map(row).join('')}</ol>
    <div class="vq-steps-controls">
      <button type="button" class="vq-btn" data-step-prev>上一步</button>
      <output aria-atomic="true"><bdi dir="ltr"></bdi> <span></span></output>
      <button type="button" class="vq-btn vq-primary" data-step-next>下一步</button>
    </div>
  </div>`,
  mount(stage, signal) {
    const root = stage.querySelector<HTMLElement>('.vq-steps')!
    const labels = root.querySelectorAll('[data-step-label]')
    const count = root.querySelector('output bdi')!
    const summary = root.querySelector('output span')!
    bindSteps({
      root, index:Number(root.dataset.index),
      change(index) {
        count.textContent = (index + 1) + ' / ' + labels.length
        summary.textContent = labels[index]!.textContent
      }
    }, signal)
  }
}

export const stepsRecipe: Recipe = recipe(
  '用「下一步」推进。点击已到达的步骤或用方向键来回查看，Home 和 End 跳到首步和最远到达的一步。',
  defaults, {
    labels:'按顺序填写 2 到 64 个步骤名。空间不足时会纵向排列。',
    index:'当前步骤从 0 开始编号，前面的步骤标为已完成。'
  }, (root, { labels, index }) => {
    if (labels.length < 2) throw new Error('请填写至少两个步骤')
    checkIndex(index, labels.length)
    const view = root.querySelector<HTMLElement>('.vq-steps')!
    view.dataset.index = String(index)
    view.querySelector('ol')!.innerHTML = labels.map(row).join('')
  })
