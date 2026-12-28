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
    html: segmentsMarkup({ label: '查看周期', name: 'period', items: ['日', '周', '月', '年'], index: 1 }),
    mount: bindAdjust,
  },
];
