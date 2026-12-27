import { clamp, project, scale } from '../../core/adjust.js';
import { lens } from './adjust-lens.js';
import { pointer, notify, onReset, type Session } from './adjust-pointer.js';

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
function limits({ pair, handles, domain }: State) {
  if (pair) return;
  const { input, entry } = handles[0]!;
  const { min, max, step } = input;
  if (+min === domain.min && +max === domain.max && +step === domain.step) return;
  Object.assign(domain, scale({ min: +min, max: +max, step: +step }));
  if (entry !== input) Object.assign(entry, { min, max, step });
}

function sync(state: State) {
  const { handles, pair, host } = state;
  const first = handles[0]!, last = handles[handles.length - 1]!;
  if (pair) {
    if (first.input.max !== last.input.value) first.input.max = first.entry.max = last.input.value;
    if (last.input.min !== first.input.value) last.input.min = last.entry.min = first.input.value;
  }
  for (const { input, entry, ratio, slide } of handles) {
    // 方向由浏览器映射，祖先在绑定之后切换 dir 也能同步命中位置。
    slide.style.insetInlineStart = ratio() * 100 + '%';
    if (entry.value !== input.value) entry.value = input.value;
    const label = input.value + host.dataset.unit;
    if (input.getAttribute('aria-valuetext') !== label) input.setAttribute('aria-valuetext', label);
  }
  const low = pair ? first.ratio() : 0, high = last.ratio();
  if (pair && host.dataset.equal !== String(low === high)) host.dataset.equal = String(low === high);
  if (pair) {
    state.fill.style.insetInlineStart = low * 100 + '%';
    state.fill.style.transform = 'scaleX(' + (high - low) + ')';
  } else {
    // The painted rail has two end caps outside the thumb's travel. Keep
    // the colour boundary under its centre even through a raised lens.
    state.fill.style.setProperty('--vq-progress', high * 100 + '%');
    state.fill.style.setProperty('--vq-cap-shift', String(2 * high - 1));
  }
}

function restore(state: State) {
  // 动态上下界可能排除另一端的初始值，先重开整个区间，再由默认值恢复互相约束。
  if (state.pair) {
    for (const { input, entry } of state.handles) {
      input.min = entry.min = String(state.domain.min);
      input.max = entry.max = String(state.domain.max);
      input.value = input.defaultValue;
    }
  }
  sync(state);
}

function write(state: State, input: HTMLInputElement, value: number) {
  input.valueAsNumber = clamp(value, +input.min, +input.max);
  sync(state);
  state.writes = true;
  notify(input, 'input');
  state.writes = false;
}

function nearest(state: State, ratio: number) {
  const [low, high] = state.handles;
  if (!low || !high) return low;
  if (low.ratio() === high.ratio()) {
    if (low.input.matches(':disabled')) return high;
    if (high.input.matches(':disabled')) return low;
    if (ratio === low.ratio()) return high.slide.dataset.top ? high : low;
    return ratio < low.ratio() ? low : high;
  }
  return ratio <= (low.ratio() + high.ratio()) / 2 ? low : high;
}

function bendLimits(state: State, handle: State['handles'][number], bounds: DOMRect, reversed: boolean, at?: number) {
  // 镜内以着色侧为起点。物理端帽和相邻把手是两个独立的边界。
  const lower = state.pair && state.handles[0] === handle;
  const position = lower ? 1 - handle.ratio() : handle.ratio();
  const other = state.pair ? state.handles[lower ? 1 : 0] : undefined;
  const { width, left, right } = bounds;
  const gap = other ? Math.abs(handle.ratio() - other.ratio()) * width : undefined;
  const beyond = at === undefined ? undefined : at - clamp(at, left, right);
  // A paired thumb may pull past its own outer end, never past its peer.
  const blocked = other && beyond !== undefined && (beyond < 0) !== reversed;
  handle.light.bounds(position * width, (1 - position) * width, gap, blocked ? 0 : beyond);
}

function start(state: State, x: number, ms: number): Session | undefined {
  const rtl = getComputedStyle(state.host).direction === 'rtl';
  const { domain, pair } = state;
  let bounds = state.path.getBoundingClientRect();
  const raw = project(x, 0, rtl ? bounds.right : bounds.left, rtl ? bounds.left : bounds.right);
  if (raw === null) return;
  const handle = nearest(state, raw);
  if (!handle || handle.input.matches(':disabled')) return;
  const { input, slide, light, ratio } = handle;
  const original = input.valueAsNumber;
  const reversed = (pair && handle === state.handles[0]) !== rtl;
  const center = () => bounds.left + (rtl ? 1 - ratio() : ratio()) * bounds.width;
  const hit = handle.thumb.getBoundingClientRect();
  const thumbOnly = state.host.dataset.trackAction === 'thumb';
  if (thumbOnly && Math.abs(x - (hit.left + hit.right) / 2) > Math.max(22, hit.width / 2)) return;
  let grab = thumbOnly || x >= hit.left && x <= hit.right ? x - center() : 0;
  let preview = original;
  for (const slot of state.handles) delete slot.slide.dataset.top;
  slide.dataset.top = 'true';
  handle.thumb.dataset.reversed = String(reversed);
  const updateBend = (at?: number) => bendLimits(state, handle, bounds, reversed, at);
  updateBend();
  light(true, center(), ms, ratio(), reversed);

  function move(point: number, time: number) {
    const next = project(point, grab, rtl ? bounds.right : bounds.left, rtl ? bounds.left : bounds.right);
    if (next === null || input.valueAsNumber !== preview) return;
    const value = clamp(domain.fromRatio(next), +input.min, +input.max);
    if (preview !== value) {
      preview = value;
      write(state, input, value);
    }
    updateBend(point - grab);
    light(true, center(), time, ratio(), reversed);
  }

  return {
    input, move,
    rebase() {
      // Preserve the initial grip and compensate only for horizontal layout movement.
      // A delayed vertical scroll must not turn a rail tap into a thumb grab.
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
      updateBend();
      light(false, 0, ms, ratio(), reversed, action === 'tap');
    },
  };
}

export function bindRange(host: HTMLElement, signal: AbortSignal) {
  const state = read(host, signal);
  const cancel = pointer(state.axis, signal, (x, ms) => start(state, x, ms));
  onReset(state.handles[0]!.input, signal, cancel, () => restore(state));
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
    const show = () => {
      for (const slot of state.handles) delete slot.slide.dataset.top;
      slide.dataset.top = 'true';
    };
    input.addEventListener('focus', show, { signal });
    for (const type of ['input', 'change', 'vq-sync']) input.addEventListener(type, native, { signal });
    if (entry === input) continue;
    for (const type of ['input', 'change']) entry.addEventListener(type, edit, { signal });
    // The numeric editor is an alternative input for the same handle.
    const disabled = entry.disabled && !input.disabled;
    const mirror = () => { entry.disabled = disabled || input.disabled; };
    const observer = new MutationObserver(mirror);
    observer.observe(input, { attributeFilter: ['disabled'] });
    signal.addEventListener('abort', () => {
      observer.disconnect();
      entry.disabled = disabled;
    }, { once: true });
    mirror();
  }
  sync(state);
}
