import { clamp, project, scale } from '../../core/adjust.js';
import { afterControlReset } from '../shared/field-reset.js';
import { lens } from './adjust-lens.js';
import { pointer, notify, type Session } from './adjust-pointer.js';

function read(host: HTMLElement, signal: AbortSignal) {
  const inputs = Array.from(host.querySelectorAll<HTMLInputElement>('input[type="range"]'));
  const pair = inputs.length === 2;
  const first = inputs[0]!;
  const domain = scale({ min: +first.min, max: +inputs[inputs.length - 1]!.max, step: +first.step });
  const slots = host.querySelectorAll<HTMLElement>('.vq-adjust-slide');
  const entries = host.querySelectorAll<HTMLInputElement>('input[type="number"]');
  const handles = inputs.map((input, i) => {
    const slide = slots[i]!;
    const thumb = slide.querySelector<HTMLElement>('.vq-adjust-thumb')!;
    return {
      input, slide, thumb, entry: entries[i] || input, ratio: () => domain.ratio(input.valueAsNumber),
      light: lens(thumb, signal, pair ? 'range' : 'slider'),
    };
  });
  return {
    host, handles, domain, pair, writes: false,
    path: host.querySelector<HTMLElement>('.vq-adjust-path')!,
    fill: host.querySelector<HTMLElement>('.vq-adjust-fill')!,
    axis: host.querySelector<HTMLElement>('.vq-adjust-axis')!,
  };
}

type State = ReturnType<typeof read>;

// The player can replace a track in place. Keep the same scale object
// captured by the handles and avoid rebuilding it on every playback tick.
function limits({ handles, domain, pair }: State, reset = false) {
  const [low, high = low] = handles;
  const first = low!.input, last = high!.input;
  const min = +first.min, max = +last.max;
  const step = +first.step === domain.step ? +last.step : +first.step;
  if (min !== domain.min || max !== domain.max || step !== domain.step) {
    Object.assign(domain, scale({ min, max, step }));
  } else if (!reset) return;
  // Temporarily lift the peer constraints. Changing min or step can otherwise
  // snap one endpoint against the other endpoint's previous value.
  const bounds = { min, max, step };
  for (const { input, entry } of handles) {
    if (entry !== input) Object.assign(entry, bounds);
    if (!pair) continue;
    const value = reset ? +input.defaultValue : input.valueAsNumber;
    Object.assign(input, bounds);
    input.valueAsNumber = domain.snap(value);
  }
}

// Decouple subpixel travel from the native step. Values, keyboard input
// and change events always remain on the declared numeric scale.
function draw(state: State, active?: State['handles'][number], at?: number, cap = 0) {
  const [a, b] = state.handles;
  const start = active === a ? at! : a!.ratio(), fill = state.fill.style;
  a!.slide.style.insetInlineStart = start * 100 + '%';
  if (b) {
    const end = active === b ? at! : b.ratio();
    fill.insetInlineStart = start * 100 + '%';
    b.slide.style.insetInlineStart = end * 100 + '%';
    fill.transform = 'scaleX(' + (end - start) + ')';
  } else {
    // WebKit can round the two edges of a zero-width projection apart.
    // Suppress both ink layers when the raised cap reaches the minimum.
    state.path.toggleAttribute('data-vq-empty', !start && cap === -1);
    fill.setProperty('--vq-progress', start * 100 + '%');
    fill.setProperty('--vq-cap-shift', String(2 * start - 1 - cap));
  }
}

function sync(state: State, moving = false) {
  const { handles, host } = state;
  const first = handles[0]!, last = handles[1];
  if (last) {
    if (first.input.max !== last.input.value) first.input.max = first.entry.max = last.input.value;
    if (last.input.min !== first.input.value) last.input.min = last.entry.min = first.input.value;
    const equal = String(first.input.value === last.input.value);
    if (host.dataset.equal !== equal) host.dataset.equal = equal;
  }
  for (const { input, entry } of handles) {
    if (entry.disabled !== input.disabled) entry.disabled = input.disabled;
    if (entry.value !== input.value) entry.value = input.value;
    const label = input.value + host.dataset.unit;
    if (input.getAttribute('aria-valuetext') !== label) input.setAttribute('aria-valuetext', label);
  }
  if (!moving) draw(state);
}

function write(state: State, input: HTMLInputElement, value: number, moving = false) {
  input.valueAsNumber = clamp(value, +input.min, +input.max);
  sync(state, moving);
  state.writes = true;
  notify(input, 'input');
  state.writes = false;
}

function nearest(state: State, ratio: number) {
  const [low, high] = state.handles;
  if (!low || !high) return low;
  const a = low.ratio(), b = high.ratio();
  if (a === b && ratio === a && high.slide.dataset.top) return high;
  return ratio <= (a + b) / 2 ? low : high;
}

function bendLimits(state: State, handle: State['handles'][number], bounds: DOMRect, reversed: boolean, ratio: number, at?: number) {
  // 镜内以着色侧为起点。物理端帽和相邻把手是两个独立的边界。
  const lower = state.pair && state.handles[0] === handle;
  const position = lower ? 1 - ratio : ratio;
  const other = state.pair ? state.handles[lower ? 1 : 0] : undefined;
  const { width, left, right } = bounds;
  const gap = other ? Math.abs(ratio - other.ratio()) * width : undefined;
  const beyond = at === undefined ? undefined : at - clamp(at, left, right);
  // A paired thumb may pull past its own outer end, never past its peer.
  const blocked = other && beyond !== undefined && (beyond < 0) !== reversed;
  const cap = handle.light.bounds(position * width, (1 - position) * width, gap, blocked ? 0 : beyond);
  draw(state, handle, ratio, cap);
}

function raise(state: State, slide: HTMLElement) {
  for (const slot of state.handles) delete slot.slide.dataset.top;
  slide.dataset.top = 'true';
}

// A finger catches the visible return. The mouse keeps its offset
// from the value on the rail, including during an end-stop rebound.
// A thumb crossing a seek target after a keypress must not intercept
// the next mouse click there.
// Subpixel tracking is limited to the interior, leaving both end caps flush.
// On layout changes keep the initial grip, adjusting for horizontal shifts only.
function start(state: State, x: number, ms: number, y: number, touch: boolean): Session | undefined {
  const rtl = getComputedStyle(state.host).direction === 'rtl';
  const { domain, pair } = state;
  let bounds = state.path.getBoundingClientRect();
  const locate = (x: number, grab = 0) => project(x, grab, rtl ? bounds.right : bounds.left, rtl ? bounds.left : bounds.right);
  const raw = locate(x);
  if (raw === null) return;
  const handle = nearest(state, raw);
  if (!handle || handle.input.matches(':disabled')) return;
  const { input, slide, light, ratio } = handle;
  const original = input.valueAsNumber;
  let preview = original;
  const reversed = (pair && handle === state.handles[0]) !== rtl;
  const hit = handle.thumb.getBoundingClientRect(), at = hit.left + hit.width / 2;
  const thumbOnly = state.host.dataset.trackAction === 'thumb';
  if (thumbOnly && Math.abs(x - at) > Math.max(22, hit.width / 2)) return;
  const caught = thumbOnly || (touch ? Math.abs(x-at) : Math.abs(raw-ratio())*bounds.width) <= hit.width / 2;
  let physical = touch && caught ? clamp(locate(at)!,domain.ratio(+input.min),domain.ratio(+input.max)) : ratio();
  const center = () => bounds.left + (rtl ? 1 - physical : physical) * bounds.width;
  let grab = caught ? x - (touch ? at : center()) : 0;
  light.touch(touch ? x : grab + at, y, hit);
  raise(state, slide);
  handle.thumb.dataset.reversed = String(reversed);
  const updateBend = (at?: number) => bendLimits(state, handle, bounds, reversed, physical, at);
  updateBend();
  light.pickup(touch, caught ? at - center() : 0);
  light(true, ms, physical, reversed);
  function move(point: number, time: number) {
    const next = locate(point, grab);
    if (next === null || input.valueAsNumber !== preview) return;
    const last = preview;
    preview = clamp(domain.fromRatio(next), +input.min, +input.max);
    if (preview !== last) write(state, input, preview, true);
    physical = preview > +input.min && preview < +input.max &&
      domain.step * bounds.width <= 5 * (domain.max - domain.min) ? next : ratio();
    updateBend(point - grab);
    light(true, time, physical, reversed);
  }
  return {
    input, move, pause: light.pause, sample: light.sample,
    rebase() {
      const before = center();
      bounds = state.path.getBoundingClientRect();
      grab += before - center();
      updateBend();
    },
    finish(action) {
      if (action === 'tap' && !thumbOnly) move(x, ms);
      const current = input.valueAsNumber;
      if (current !== preview) sync(state);
      else if (original !== preview) {
        if (action === 'cancel') write(state, input, original);
        else notify(input, 'change');
      }
      physical = ratio();
      updateBend();
      light(false, ms, physical, reversed, action === 'tap');
    },
  };
}

export function bindRange(host: HTMLElement, signal: AbortSignal) {
  const state = read(host, signal);
  const cancel = pointer(state.axis, signal, start.bind(null, state));
  // The named controls and their number editors may have different form owners.
  // Only lift the peer limits and restore both defaults on a joint reset.
  afterControlReset(Array.from(host.querySelectorAll('input')), signal, form => {
    limits(state, state.handles.every(h => h.input.form === form));
    sync(state);
  }, cancel);
  const native = (event: Event) => {
    if (!state.writes) {
      cancel();
      if (event.type === 'vq-sync') limits(state);
      sync(state);
    }
  };
  for (const { input, entry, slide } of state.handles) {
    const edit = (event: Event) => {
      event.stopPropagation();
      if (event.type !== 'change') return;
      if (!input.matches(':disabled') && Number.isFinite(entry.valueAsNumber)) {
        const next = clamp(state.domain.snap(entry.valueAsNumber), +input.min, +input.max);
        if (next !== input.valueAsNumber) {
          write(state, input, next);
          notify(input, 'change');
        }
      }
      sync(state);
    };
    input.addEventListener('focus', () => raise(state, slide), { signal });
    for (const type of ['input', 'change', 'vq-sync']) input.addEventListener(type, native, { signal });
    if (entry !== input) for (const type of ['input', 'change']) entry.addEventListener(type, edit, { signal });
  }
  sync(state);
}
