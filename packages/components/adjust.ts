import { escape } from '../core/markup.js'
import { scale, type Limits } from '../core/adjust.js';
import { bindRange } from './adjust/adjust-range.js';
import { bindSegments, bindSwitch } from './adjust/adjust-select.js';
export { readRail } from '../dom/rail.js';

interface Field {
  label: string;
  name?: string;
  disabled?: boolean;
}
interface Track extends Field, Partial<Limits> {
  unit?: string;
  entryLabel?: string;
}
interface Segments {
  label: string;
  items: readonly string[];
  index?: number;
  name?: string;
  disabled?: readonly number[];
}

function attr(name: string | undefined, disabled?: boolean) {
  return (name ? ' name="' + escape(name) + '"' : '') + (disabled ? ' disabled' : '');
}

function thumb(toggle = false) {
  const edge = toggle ? '<span class="vq-adjust-arc"></span>' : '';
  return `<span class="vq-adjust-slide"><span class="vq-adjust-thumb"><span class="vq-adjust-bend">${edge}</span></span></span>`;
}

export function switchMarkup({ label, checked, disabled, name }: Field & { checked?: boolean }) {
  return `<label class="vq-adjust vq-adjust-switch" data-adjust="switch">
    <span>${escape(label)}</span>
    <span class="vq-adjust-axis">
      <input type="checkbox" role="switch"${attr(name, disabled)}${checked ? ' checked' : ''}>
      <span class="vq-adjust-path" aria-hidden="true">${thumb(true)}</span>
    </span>
  </label>`;
}

function markup(options: Track, initial: number[], labels: string[], thumbOnly = false, compact = false) {
  const { min = 0, max = 100, step = 1, label, name, disabled, unit = '' } = options;
  const domain = scale({ min, max, step });
  if (!initial.every(Number.isFinite)) throw new RangeError('Invalid value');
  const values = initial.map(domain.snap);
  const pair = values.length === 2;
  if (pair && values[0]! > values[1]!) throw new RangeError('Inverted range');
  const names = values.map((_,i)=>escape(labels[i] ?? label));
  const limits = values.map((value, i) => `min="${i ? values[0] : min}" max="${pair && !i ? values[1] : domain.max}"
    step="${step}" value="${value}"`);
  const inputs = names.map((text, i) => `<input type="range" ${limits[i]} aria-label="${text}"
    ${attr(name, disabled)}>`);
  const editors = names.map((text, i) => `<span class="vq-adjust-number"><input type="number" ${limits[i]}
    aria-label="${text}${escape(options.entryLabel || '')}"
    ${attr(undefined, disabled)}>${escape(unit)}</span>`);
  return `<div class="vq-adjust vq-adjust-range" data-adjust="${pair ? 'range' : 'slider'}"
    ${thumbOnly ? 'data-track-action="thumb"' : ''} data-unit="${escape(unit)}" role="group" aria-label="${escape(label)}">
    ${compact ? '' : `<div class="vq-adjust-header"><span>${escape(label)}</span>
      <span class="vq-adjust-edit">${editors.join('<span aria-hidden="true">–</span>')}</span>
    </div>`}
    <div class="vq-adjust-axis">${inputs.join('')}
      <div class="vq-adjust-path" aria-hidden="true"><span class="vq-adjust-fill"></span>${thumb().repeat(values.length)}</div>
    </div>
  </div>`;
}

/** A volume slider accepts direct manipulation of the thumb. A seek bar also accepts a track tap. */
export function sliderMarkup(options: Track & { value: number; compact?: boolean; trackAction?: 'thumb' | 'seek' }) {
  return markup(options, [options.value], [options.label], options.trackAction === 'thumb', options.compact);
}

export function rangeMarkup(options: Track & { low: number; high: number; labels?: [string, string] }) {
  return markup(options, [options.low, options.high],
    options.labels ?? [options.label + ' 1', options.label + ' 2']);
}

// 同一表单内组名需唯一，未提供 name 时以组标签命名。
export function segmentsMarkup({ items, label, name, index = 0, disabled = [] }: Segments) {
  if (items.length === 0) throw new RangeError('Empty segments');
  const enabled = (i: number) => !disabled.includes(i);
  const selected = items[index] !== undefined && enabled(index) ? index : items.findIndex((_, i) => enabled(i));
  const slots = items.map((item, i) => `<label class="vq-adjust-slot">
    <input type="radio" value="${escape(item)}"${attr(name || label, !enabled(i))}${i === selected ? ' checked' : ''}>
    <span>${escape(item)}</span></label>`);
  return `<div class="vq-adjust vq-adjust-segments" data-adjust="segments" role="radiogroup"
    aria-label="${escape(label)}"><span class="vq-adjust-slide" aria-hidden="true">
      <span class="vq-adjust-thumb"></span></span>${slots.join('')}</div>`;
}

export function bindAdjust(root: HTMLElement, signal: AbortSignal): void {
  if (signal.aborted || !window.PointerEvent || !root.setPointerCapture) return;
  const controls = Array.from(root.querySelectorAll<HTMLElement>('[data-adjust]'));
  if (root.matches('[data-adjust]')) controls.push(root);
  for (const host of controls) {
    if (host.dataset.bound) continue;
    const kind = host.dataset.adjust;
    host.dataset.bound = 'true';
    if (kind === 'switch') bindSwitch(host, signal);
    else if (kind === 'segments') bindSegments(host, signal);
    else bindRange(host, signal);
    signal.addEventListener('abort', () => { delete host.dataset.bound; }, { once: true });
  }
}
