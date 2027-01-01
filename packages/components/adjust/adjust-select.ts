import { arrowFocus } from '../shared/arrow-focus.js';
import { clamp, toggleDraft } from '../../core/adjust.js';
import { afterControlReset } from '../shared/field-reset.js';
import { lens, selection, switchLens } from './adjust-lens.js';
import { glyphLens } from './adjust-glyphs.js';
import { focus, notify, pointer, type Session } from './adjust-pointer.js';

function choose(input: HTMLInputElement, checked: boolean) {
  if (input.checked === checked || input.matches(':disabled')) return;
  input.checked = checked;
  notify(input, 'input');
  notify(input, 'change');
}

export function bindSwitch(host: HTMLElement, signal: AbortSignal) {
  const axis = host.querySelector<HTMLElement>('.vq-adjust-axis')!;
  const path = host.querySelector<HTMLElement>('.vq-adjust-path')!;
  const input = host.querySelector('input')!;
  const shell = host.querySelector<HTMLElement>('.vq-adjust-slide')!;
  const thumb = host.querySelector<HTMLElement>('.vq-adjust-thumb')!;
  const render = switchLens(path, shell, thumb, signal);
  let writing = false;
  function sync(phase: 'tap' | 'sync' | 'cancel' | 'release') {
    const rtl = getComputedStyle(host).direction === 'rtl';
    render(phase, Number(input.checked !== rtl), input.checked, rtl);
  }
  const cancel = pointer(axis, signal, (x,ms,y) => {
    if (input.matches(':disabled')) return;
    const original = input.checked, rtl = getComputedStyle(host).direction === 'rtl';
    let draft = original, bounds = path.getBoundingClientRect();
    if (!bounds.width) return;
    const rect = shell.getBoundingClientRect();
    let grab = x - rect.left;
    render.touch(x,y,thumb.getBoundingClientRect());
    // Grab the displayed knob, including an interrupted tap or return.
    render('press', (rect.left-bounds.left)/bounds.width, original, rtl);
    return {
      input,
      move(point) {
        if (bounds.width <= 0) return;
        const fraction = (point - grab - bounds.left) / bounds.width;
        const physical = clamp(fraction);
        draft = toggleDraft(draft, rtl ? 1 - physical : physical);
        // Only the shell can travel up to 1.4 CSS px beyond the endpoint.
        const edge = .06 * Math.tanh((fraction - physical) * 11);
        render('drag', physical + edge, original, rtl);
      },
      rebase(point) {
        bounds = path.getBoundingClientRect();
        grab = point - shell.getBoundingClientRect().left;
      },
      finish(action) {
        if (input.checked === original && action !== 'cancel') {
          writing = true;
          try { choose(input, action === 'tap' ? !original : draft); }
          finally { writing = false; }
        }
        sync(action === 'drag' ? 'release' : action);
      },
    };
  });
  const change = () => {
    if (writing) return;
    cancel();
    sync('tap');
  };
  input.addEventListener('change', change, { signal });
  afterControlReset([input], signal, () => sync('sync'), cancel);
  sync('sync');
}

function measure(host: HTMLElement) {
  const rect = host.getBoundingClientRect();
  const slots = Array.from(host.querySelectorAll<HTMLInputElement>('input'), input => {
    const { left, right, width } = input.parentElement!.getBoundingClientRect();
    return { input, left, right, width, x: left - rect.left };
  });
  const inset = slots.length ? Math.min(slots[0]!.x, slots[slots.length - 1]!.x) : 0;
  return { slots, left: rect.left, width: rect.width, inset };
}

interface Selector {
  host: HTMLElement;
  shell: HTMLElement;
  light: ReturnType<typeof lens>;
  glyphs: ReturnType<typeof glyphLens>;
}

function begin({ host, shell, light, glyphs }: Selector, x: number, ms: number, y: number): Session | undefined {
  let layout = measure(host);
  const pressed = layout.slots.find(slot => slot.left <= x && x <= slot.right);
  if (!pressed || pressed.input.matches(':disabled')) return;
  const initial = (layout.slots.find(slot => slot.input.checked) || pressed).input;
  const input = initial.matches(':disabled') ? pressed.input : initial;
  const rect = shell.getBoundingClientRect();
  let grab = x - (rect.left + rect.right) / 2;
  let transfer = x < rect.left || x > rect.right;
  if (transfer) grab = 0;
  light.touch(x,y,rect);
  let candidate = pressed;
  // A second press may land on the travelling shell, several slots away
  // from the committed value. Park it under the pointer until the first drag.
  if (!transfer) {
    light.catchUp!(0,ms);
    const raw = rect.left - layout.left;
    const left = clamp(raw, layout.inset, layout.width - rect.width - layout.inset);
    light.position(left,rect.width,'grab',raw-left);
  }
  // A key can commit a new label before the shell arrives. Holding that
  // destination must lift the incoming lens even with no pointermove.
  if (!transfer || pressed.input === input) light(true, ms, 0.5);

  return {
    input, pause: light.pause, sample: light.sample,
    move(point, time) {
      const value = clamp(point - grab, layout.left + 7, layout.left + layout.width - 7);
      const next = layout.slots.find(slot => value > slot.left + 3 && value < slot.right - 3);
      if (next && !next.input.matches(':disabled')) candidate = next;
      const width = candidate.width;
      const raw = point - grab - layout.left - width / 2;
      const offset = clamp(raw, layout.inset, layout.width - width - layout.inset);
      if (transfer) {
        const live = shell.getBoundingClientRect();
        light.catchUp!((live.left + live.right - width) / 2 - layout.left - offset, time);
        transfer = false;
      }
      light.position(offset, width, 'drag', raw - offset);
      light(true, time, (offset + width / 2) / layout.width);
    },
    rebase(point) {
      layout = measure(host);
      glyphs.refresh();
      const current = shell.getBoundingClientRect();
      grab = point - (current.left + current.right) / 2;
    },
    finish(action) {
      const changed = action !== 'cancel' && candidate.input !== initial;
      light(false, 0, 0.5, false, action === 'tap' && changed);
      if (action !== 'cancel' && candidate.input.isConnected && !candidate.input.matches(':disabled')) {
        if (host.contains(document.activeElement)) focus(candidate.input);
        // change remeasures after the label weights swap. Avoid retargeting to stale slots.
        if (!candidate.input.checked) return choose(candidate.input, true);
      }
      const selected = layout.slots.find(slot => slot.input.checked);
      if (selected) light.position(selected.x, selected.width, action === 'tap' ? 'select' : 'settle');
    },
  };
}

export function bindSegments(host: HTMLElement, signal: AbortSignal) {
  const shell = host.querySelector<HTMLElement>('.vq-adjust-slide')!;
  const glyphs = glyphLens(host, signal);
  const travel = selection(shell, glyphs.position);
  const light = lens(host.querySelector<HTMLElement>('.vq-adjust-thumb')!, signal, 'segments', glyphs.paint, travel);
  const cancel = pointer(host, signal, begin.bind(null, { shell, host, light, glyphs }));
  function sync(mode: 'direct' | 'select') {
    const selected = measure(host).slots.find(slot => slot.input.checked);
    shell.hidden = !selected;
    if (selected) light.position(selected.x, selected.width, mode);
  }
  const change = () => { cancel(); glyphs.release(); sync('select'); };
  // A late font load can resize labels during a selection.
  // Retarget the spring without snapping it to the destination.
  const resize = () => { if (!host.dataset.holding) sync(travel.busy() ? 'select' : 'direct'); };
  const observer = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (observer) {
    for (const item of host.querySelectorAll('label')) observer.observe(item);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  } else window.addEventListener('resize', resize, { signal });
  // A consumer may handle change on the radio and stop it from bubbling.
  host.addEventListener('change', change, { capture: true, signal });
  arrowFocus(host, signal, () => Array.from(host.querySelectorAll<HTMLInputElement>('input:enabled')));
  afterControlReset(Array.from(host.querySelectorAll('input')), signal, resize, cancel);
  resize();
}
