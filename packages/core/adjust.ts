export interface Limits { min: number; max: number; step: number }

import { clamp } from './geometry.js'
export { clamp }

// 将十进制步长和原点对齐到整数刻度，避免 0.1 + 0.2 的误差泄露到表单。
function precision(value: number) {
  const [base = '', exponent = '0'] = String(value).split('e');
  return (base.split('.')[1] || '').length - Number(exponent);
}

export function scale({ min, max, step }: Limits) {
  const unit = 10 ** Math.max(0, precision(min), precision(max), precision(step));
  const left = Math.round(min * unit);
  const right = Math.round(max * unit);
  const stride = Math.round(step * unit);
  if (![left, right, right - left, stride].every(Number.isSafeInteger) || left >= right || stride <= 0) {
    throw new RangeError('Invalid range limits');
  }
  const count = Math.floor((right - left) / stride);
  if (count === 0) throw new RangeError('Step exceeds range');
  function at(index: number) {
    return (left + stride * clamp(Math.round(index), 0, count)) / unit;
  }
  return {
    min, max: at(count), step,
    fromRatio: (ratio: number) => at(count * ratio),
    ratio: (value: number) => clamp((Math.round(value * unit) - left) / (stride * count)),
    snap: (value: number) => at((value * unit - left) / stride),
  };
}

export type Gesture = 'wait' | 'drag' | 'cancel';

export function intent(dx: number, dy: number, touch: boolean): Gesture {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 'cancel';
  const size = touch ? 6 : 3;
  const distance = dx * dx + dy * dy;
  if (distance <= size * size) return 'wait';
  if (Math.abs(dx) > 1.25 * Math.abs(dy)) return 'drag';
  return Math.abs(dy) > 1.25 * Math.abs(dx) || distance >= 4 * size * size ? 'cancel' : 'wait';
}

// a、b 为最小/最大值的视口横坐标（CSS px），RTL 时 b < a。
export function project(x: number, grab: number, a: number, b: number) {
  const ratio = (x - grab - a) / (b - a);
  return Number.isFinite(ratio) ? clamp(ratio) : null;
}

export function toggleDraft(previous: boolean, ratio: number) {
  return previous ? ratio >= 0.45 : ratio > 0.55;
}
