import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { intent } from '../../core/adjust.js';

export interface Session {
  input: HTMLInputElement;
  move(x: number, timeMs: number): void;
  rebase(x: number): void;
  finish(action: 'tap' | 'drag' | 'cancel'): void;
}

type Start = (x: number, timeMs: number) => Session | undefined;

export function notify(input: HTMLInputElement, type: 'input' | 'change') {
  input.dispatchEvent(new Event(type, { bubbles: true }));
}

export function focus(input: HTMLInputElement) {
  if (input !== document.activeElement) input.focus({ preventScroll: true });
}

// reset 事件早于浏览器恢复默认值，取消本次拖动，等原生事务完成后再同步装饰层。
export function onReset(input: HTMLInputElement, signal: AbortSignal, cancel: () => void, sync: () => void) {
  const form = input.form;
  if (!form) return;
  function reset(event: Event) {
    cancel();
    void Promise.resolve().then(() => {
      if (!event.defaultPrevented && !signal.aborted) sync();
    });
  }
  form.addEventListener('reset', reset, { signal });
}

// 仅拖动期间绑定环境事件。输入所属的指针不随装饰层位置、材质或档位变化。
function watch(host: HTMLElement, session: Session, cancel: () => void, invalidate: () => void) {
  const visibility = () => { if (document.hidden) cancel(); };
  const keyboard = (event: KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab' || event.key.startsWith('Arrow')
      || [' ', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) cancel();
  };
  const observer = new MutationObserver(() => {
    if (!session.input.isConnected || session.input.matches(':disabled')) cancel();
  });
  observer.observe(host, { attributes: true, subtree: true, attributeFilter: ['disabled'], childList: true });
  window.addEventListener('blur', cancel);
  window.addEventListener('pagehide', cancel);
  window.addEventListener('resize', invalidate);
  window.addEventListener('scroll', invalidate, true);
  document.addEventListener('visibilitychange', visibility);
  document.addEventListener('keydown', keyboard, true);
  host.addEventListener('focusout', cancel);
  return () => {
    observer.disconnect();
    window.removeEventListener('blur', cancel);
    window.removeEventListener('pagehide', cancel);
    window.removeEventListener('resize', invalidate);
    window.removeEventListener('scroll', invalidate, true);
    document.removeEventListener('visibilitychange', visibility);
    document.removeEventListener('keydown', keyboard, true);
    host.removeEventListener('focusout', cancel);
  };
}

function gesture(host: HTMLElement, start: PointerEvent, session: Session, release: () => void) {
  host.dataset.holding = 'true';
  let frame = 0;
  let ended = false;
  let dragging = false;
  let previous = start.clientX;
  let invalidated = false;
  let pending: PointerEvent | undefined;

  function paint() {
    frame = 0;
    if (!host.isConnected || session.input.matches(':disabled')) return finish('cancel');
    if (invalidated) session.rebase(previous);
    invalidated = false;
    if (!pending || !dragging) return;
    previous = pending.clientX;
    pending = undefined;
    // WebKit pointer timestamps may have a different epoch from rAF. Use
    // the local monotonic clock for both input samples and speed decay.
    session.move(previous, performance.now());
  }

  const cleanup = watch(host, session, () => finish('cancel'), () => {
    invalidated = true;
    if (!frame) frame = requestFrame(paint);
  });

  function finish(action: 'tap' | 'drag' | 'cancel') {
    if (ended) return;
    ended = true;
    delete host.dataset.holding;
    cleanup();
    release();
    if (frame) cancelFrame(frame);
    if (host.hasPointerCapture(start.pointerId)) host.releasePointerCapture(start.pointerId);
    session.finish(action);
  }

  function update(event: PointerEvent) {
    if (event.pointerId !== start.pointerId) return;
    const decision = dragging ? 'drag' : intent(
      event.clientX - start.clientX, event.clientY - start.clientY, start.pointerType === 'touch',
    );
    if (decision === 'cancel' || !host.isConnected || session.input.matches(':disabled')) return finish('cancel');
    dragging = decision === 'drag';
    pending = event;
    if (event.type === 'pointerup') {
      if (frame) cancelFrame(frame);
      paint();
      finish(dragging ? 'drag' : 'tap');
    } else if (dragging && !frame) frame = requestFrame(paint);
  }

  return { id: start.pointerId, update, cancel: () => finish('cancel') };
}

function trackFocus(host: HTMLElement, signal: AbortSignal) {
  const keyboard = () => { delete host.dataset.pointing; };
  const leave = (event: FocusEvent) => {
    if (!(event.relatedTarget instanceof Node) || !host.contains(event.relatedTarget)) keyboard();
  };
  host.addEventListener('keydown', keyboard, { capture: true, signal });
  host.addEventListener('focusout', leave, { signal });
  signal.addEventListener('abort', keyboard, { once: true });
}

export function pointer(host: HTMLElement, signal: AbortSignal, begin: Start) {
  let active: ReturnType<typeof gesture> | undefined;
  let suppress = false;
  const owner = host.closest('label') || host;
  const reset = () => { suppress = false; };
  trackFocus(host, signal);
  function down(event: PointerEvent) {
    if (active || !event.isPrimary || event.button !== 0) return;
    suppress = false;
    const session = begin(event.clientX, performance.now());
    if (!session) return;
    suppress = true;
    event.preventDefault();
    // Programmatic focus after preventing the pointer default can still
    // match :focus-visible. Hand the ring back on the first keyboard event.
    host.dataset.pointing = 'true';
    focus(session.input);
    try {
      host.setPointerCapture(event.pointerId);
    } catch {
      session.finish('cancel');
      return;
    }
    active = gesture(host, event, session, () => { active = undefined; });
  }

  function click(event: MouseEvent) {
    // Chromium 触摸的合成 click 也可能 detail=0，用指针来源与键盘激活区分。
    const pointerClick = event instanceof PointerEvent && Boolean(event.pointerType);
    if (suppress && (event.detail > 0 || pointerClick)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      suppress = false;
    }
  }
  const update = (event: PointerEvent) => active && active.update(event);
  const lost = (event: PointerEvent) => { if (active && event.pointerId === active.id) active.cancel(); };
  const cancel = () => active && active.cancel();
  host.addEventListener('pointerdown', down, { signal });
  host.addEventListener('pointermove', update, { signal });
  host.addEventListener('pointerup', update, { signal });
  host.addEventListener('pointercancel', lost, { signal });
  host.addEventListener('lostpointercapture', lost, { signal });
  owner.addEventListener('pointerdown', reset, { capture: true, signal });
  owner.addEventListener('click', click, { capture: true, signal });
  signal.addEventListener('abort', cancel, { once: true });
  return cancel;
}
