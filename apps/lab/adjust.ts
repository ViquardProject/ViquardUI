import { selectionRail } from './selection-rail.js';
import type { Demo } from './types.js';
import { icon } from './icons.js';
import {
  bindAdjust, rangeMarkup, segmentsMarkup, sliderMarkup, switchMarkup,
} from '../../packages/components/adjust.js';

export function volumeMarkup(label: string, value: number, unit: string, trackAction: 'thumb' | 'seek') {
  return sliderMarkup({ label, entryLabel: '数值', value, unit, trackAction })
    .replace('<span>', '<span>' + icon('volume'));
}

export function brightnessMarkup(label: string, low: number, high: number, unit: string) {
  return rangeMarkup({ label, labels: [label + '下限', label + '上限'], entryLabel: '数值', low, high, unit });
}

// Sample imports in successive time intervals. The visible total is computed
// from the same series that supplies the bars.
const imports = {
  日: ['今天', [0, 0, 1, 3, 2, 2, 1, 0]],
  周: ['本周', [3, 6, 2, 4, 7, 5, 9]],
  月: ['本月', [25, 38, 17, 36]],
  年: ['今年', [92, 75, 105, 68, 87, 92, 60, 116]],
} as const

function period(root: HTMLElement, signal: AbortSignal) {
  bindAdjust(root, signal)
  const output = root.querySelector('output')
  if (!output) return
  const bars = root.querySelector('.lab-period-bars')!
  const reveal = selectionRail(root, signal)
  function summarize() {
    reveal()
    const key = root.querySelector<HTMLInputElement>('input:checked')!.value as keyof typeof imports
    if (!Object.hasOwn(imports,key)) {
      output!.textContent = key
      bars.replaceChildren()
      return
    }
    const [label, values] = imports[key]
    const peak = Math.max(...values)
    const total = Array.from<number>(values).reduce((a, b) => a + b, 0)
    output!.textContent = label + '导入 ' + total + ' 张照片'
    bars.replaceChildren(...values.map(n => {
      const bar = document.createElement('i')
      bar.style.height = n / peak * 100 + '%'
      return bar
    }))
  }
  root.addEventListener('change', summarize, { signal })
  summarize()
}

export function periodMarkup(items: string[], index: number) {
  return `<div class="lab-period vq-stack">
    <div class="lab-selection-rail">${segmentsMarkup({ label:'查看周期', name:'period', items, index })}</div>
    <div><output></output><div class="lab-period-bars" aria-hidden="true"></div></div>
  </div>`
}

export const adjust: Demo[] = [
  {
    id: 'C03', title: '开关', name: 'Switch',
    html: `<div class="vq-adjust-stack">
      ${switchMarkup({ label: '消息通知', checked: true })}
      ${switchMarkup({ label: '勿扰模式' })}
    </div>`,
    mount: bindAdjust,
  },
  {
    id: 'C04', title: '滑块', name: 'Slider',
    html: volumeMarkup('音量', 62, '%', 'thumb'),
    mount: bindAdjust,
  },
  {
    id: 'C05', title: '双端范围', name: 'Range',
    html: brightnessMarkup('亮度范围', 24, 76, '%'),
    mount: bindAdjust,
  },
  {
    id: 'C08', title: '分段选择', name: 'Segmented Control',
    html: periodMarkup(['日', '周', '月', '年'], 1),
    mount: period,
  },
];
