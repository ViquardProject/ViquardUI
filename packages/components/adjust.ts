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
      <span class="vq-adjust-path" aria-hidden="true">${thumb(true)}</span></span></label>`;
}

function trackScale({ min = 0, max = 100, step = 1 }: Track) {
  return scale({ min, max, step });
}

function trackField(options: Track, limits: Limits, label: string, value: number, min = limits.min, max = limits.max) {
  const bounds = `min="${min}" max="${max}" step="${limits.step}" value="${value}"`;
  const text = escape(label);
  return {
    input: `<input type="range" ${bounds} aria-label="${text}"${attr(options.name, options.disabled)}>`,
    editor: `<span class="vq-adjust-number"><input type="number" ${bounds} ` +
      `aria-label="${text}${escape(options.entryLabel || '')}"${attr(undefined, options.disabled)}>${escape(options.unit || '')}</span>`,
  };
}

interface Slider extends Track {
  value: number;
  compact?: boolean;
  trackAction?: 'thumb' | 'seek';
}

function markup({ label, unit = '', compact, trackAction }: Omit<Slider, 'value'>,
  { input, editor }: ReturnType<typeof trackField>, pair = false) {
  return `<div class="vq-adjust vq-adjust-range" data-adjust="${pair ? 'range' : 'slider'}" ` +
    `${trackAction === 'thumb' ? 'data-track-action="thumb"' : ''} data-unit="${escape(unit)}" role="group" aria-label="${escape(label)}">
    ${compact ? '' : `<div class="vq-adjust-header"><span>${escape(label)}</span>
      <span class="vq-adjust-edit">${editor}</span></div>`}
    <div class="vq-adjust-axis">${input}
      <div class="vq-adjust-path" aria-hidden="true"><span class="vq-adjust-fill"></span>${thumb().repeat(pair ? 2 : 1)}</div></div></div>`;
}

/** A volume slider accepts direct manipulation of the thumb. A seek bar also accepts a track tap. */
export function sliderMarkup(options: Slider) {
  if (!Number.isFinite(options.value)) throw new RangeError('Invalid value');
  const limits = trackScale(options);
  return markup(options, trackField(options, limits, options.label, limits.snap(options.value)));
}

export function rangeMarkup(options: Track & { low: number; high: number; labels?: [string, string] }) {
  if (![options.low, options.high].every(Number.isFinite)) throw new RangeError('Invalid value');
  const limits = trackScale(options);
  const low = limits.snap(options.low), high = limits.snap(options.high);
  if (low > high) throw new RangeError('Inverted range');
  const [a,b] = options.labels ?? [options.label + ' 1', options.label + ' 2'];
  const first = trackField(options, limits, a, low, limits.min, high);
  const last = trackField(options, limits, b, high, low);
  return markup(options, {
    input: first.input + last.input,
    editor: first.editor + '<span aria-hidden="true">–</span>' + last.editor,
  }, true);
}

// 同一表单内组名需唯一，未提供 name 时以组标签命名。
export function segmentsMarkup({ items, label, name, index = 0, disabled = [] }: Segments) {
  if (items.length === 0) throw new RangeError('Empty segments');
  const enabled = (i: number) => !disabled.includes(i);
  const selected = items[index] !== undefined && enabled(index) ? index : items.findIndex((_, i) => enabled(i));
  const slots = items.map((item, i) => `<label class="vq-adjust-slot">
    <input type="radio" value="${escape(item)}"${attr(name || label, !enabled(i))}${i === selected ? ' checked' : ''}>
    <span>${escape(item)}</span></label>`);
  return `<div class="vq-adjust vq-adjust-segments" data-adjust="segments" role="radiogroup" aria-label="${escape(label)}">` +
    `<span class="vq-adjust-slide" aria-hidden="true">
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
