import { clamp, toggleDraft } from '../../core/adjust.js';
import { lens, selection, switchLens } from './adjust-lens.js';
import { glyphLens } from './adjust-glyphs.js';
import { focus, notify, onReset, pointer, type Session } from './adjust-pointer.js';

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
  const cancel = pointer(axis, signal, x => {
    if (input.matches(':disabled')) return;
    const original = input.checked, rtl = getComputedStyle(host).direction === 'rtl';
    let draft = original, bounds = path.getBoundingClientRect();
    const rect = shell.getBoundingClientRect();
    let grab = x - rect.left;
    render('press', Number(original !== rtl), original, rtl);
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
  onReset(input, signal, cancel, () => sync('sync'));
  sync('sync');
}

function measure(host: HTMLElement) {
  const rect = host.getBoundingClientRect();
  const slots = Array.from(host.querySelectorAll<HTMLInputElement>('input')).map(input => {
    const { left, right, width } = input.parentElement!.getBoundingClientRect();
    return { input, left, right, width, x: left - rect.left, center: (left + right) / 2 };
  });
  const inset = slots.length ? Math.min(slots[0]!.x, slots[slots.length - 1]!.x) : 0;
  return { slots, left: rect.left, width: rect.width, inset };
}

interface Selector {
  host: HTMLElement;
  shell: HTMLElement;
  light: ReturnType<typeof lens>;
  glyphs: ReturnType<typeof glyphLens>;
  finish: (choice: HTMLInputElement | undefined, crossing: boolean) => void;
}

function begin({ host, shell, light, glyphs, finish }: Selector, x: number, ms: number): Session | undefined {
  let layout = measure(host);
  const pressed = layout.slots.find(slot => slot.left <= x && x <= slot.right);
  if (!pressed || pressed.input.matches(':disabled')) return;
  const initial = layout.slots.find(slot => slot.input.checked)?.input ?? pressed.input;
  const input = initial.matches(':disabled') ? pressed.input : initial;
  const rect = shell.getBoundingClientRect();
  let grab = x - (rect.left + rect.right) / 2;
  if (x < rect.left || x > rect.right) grab = 0;
  let candidate = pressed;
  let tracking = pressed.input === initial;
  if (tracking) {
    glyphs.begin();
    light(true, x, ms, 0.5);
  }

  return {
    input,
    move(point, time) {
      if (!tracking) glyphs.begin();
      tracking = true;
      const value = clamp(point - grab, layout.left + 7, layout.left + layout.width - 7);
      const next = layout.slots.find(slot => value > slot.left + 3 && value < slot.right - 3);
      if (next && !next.input.matches(':disabled')) candidate = next;
      const width = candidate.width;
      const raw = point - grab - layout.left - width / 2;
      const offset = clamp(raw, layout.inset, layout.width - width - layout.inset);
      light.position(offset, width, 'drag', raw - offset);
      light(true, point, time, (offset + width / 2) / layout.width);
    },
    rebase(point) {
      layout = measure(host);
      if (tracking) glyphs.begin(true);
      const current = shell.getBoundingClientRect();
      grab = point - (current.left + current.right) / 2;
    },
    finish(action) {
      const choice = candidate.input;
      const accept = action !== 'cancel' && choice.isConnected && !choice.matches(':disabled');
      finish(accept ? choice : undefined, accept && action === 'tap' && choice !== initial);
    },
  };
}

export function bindSegments(host: HTMLElement, signal: AbortSignal) {
  const shell = host.querySelector<HTMLElement>('.vq-adjust-slide')!;
  const glyphs = glyphLens(host, signal);
  const travel = selection(shell, glyphs.position);
  const light = lens(host.querySelector<HTMLElement>('.vq-adjust-thumb')!, signal, 'segments', glyphs.paint, travel);
  let writing = false;
  const cancel = pointer(host, signal, (x, ms) => begin({ shell, host, light, glyphs, finish }, x, ms));
  function sync(mode: 'direct' | 'select' | 'settle') {
    const selected = measure(host).slots.find(slot => slot.input.checked);
    shell.hidden = !selected;
    if (selected) light.position(selected.x, selected.width, mode);
  }
  // Commit once, then target the actual post-change slot. A checked label
  // can change width and move its neighbours before the next frame.
  function finish(choice: HTMLInputElement | undefined, crossing: boolean) {
    if (signal.aborted) return;
    if (choice) {
      if (host.contains(document.activeElement)) focus(choice);
      writing = true;
      try { choose(choice, true); }
      finally { writing = false; }
    }
    if (crossing) glyphs.begin();
    light(false, 0, 0, 0.5, false, crossing);
    sync(crossing ? 'select' : 'settle');
  }
  const change = () => {
    if (writing) return;
    cancel();
    finish(undefined, true);
  };
  const resize = () => {
    if (host.hasAttribute('data-holding')) return;
    if (travel.busy()) glyphs.begin(true);
    sync(travel.busy() ? 'select' : 'direct');
  };
  const observer = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (observer) {
    for (const item of host.querySelectorAll('label')) observer.observe(item);
  } else window.addEventListener('resize', resize, { signal });
  host.addEventListener('change', change, { signal });
  onReset(host.querySelector('input')!, signal, cancel, () => sync('direct'));
  signal.addEventListener('abort', () => observer?.disconnect(), { once: true });
  resize();
}
