import type { Demo } from './types.js';
import { icon } from './icons.js';
import {
  bindAdjust, rangeMarkup, segmentsMarkup, sliderMarkup, switchMarkup,
} from '../../packages/components/adjust.js';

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
    html: sliderMarkup({ label: '音量', entryLabel:'数值', value: 62, unit: '%', trackAction: 'thumb' })
      .replace('<span>音量', '<span>' + icon('volume') + '音量'),
    mount: bindAdjust,
  },
  {
    id: 'C05', title: '双端范围', name: 'Range',
    html: rangeMarkup({ label: '亮度范围', labels:['亮度范围下限','亮度范围上限'], entryLabel:'数值', low: 24, high: 76, unit: '%' }),
    mount: bindAdjust,
  },
  {
    id: 'C08', title: '分段选择', name: 'Segmented Control',
    html: segmentsMarkup({ label: '查看周期', name: 'period', items: ['日', '周', '月', '年'], index: 1 }),
    mount: bindAdjust,
  },
];
