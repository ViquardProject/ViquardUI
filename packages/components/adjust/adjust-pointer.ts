import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { intent } from '../../core/adjust.js';

export interface Session {
  input: HTMLInputElement;
  move(x: number, timeMs: number): void;
  pause?(): void;
  sample?(event: PointerEvent): void;
  rebase(x: number): void;
  finish(action: 'tap' | 'drag' | 'cancel'): void;
}

type Start = (x: number, timeMs: number, y: number, touch: boolean) => Session | undefined;

export function notify(input: HTMLInputElement, type: 'input' | 'change') {
  input.dispatchEvent(new Event(type, { bubbles: true }));
}

export function focus(input: HTMLInputElement) {
  if (input !== document.activeElement) input.focus({ preventScroll: true });
}

// reset 事件早于浏览器恢复默认值，取消本次拖动，等原生事务完成后再同步装饰层。
export function onReset(input: HTMLInputElement, signal: AbortSignal, cancel: () => void, sync: () => void) {
  input.form?.addEventListener('reset', event => {
    cancel();
    const restore = () => {
      if (!event.defaultPrevented && !signal.aborted && input.form === event.target) sync();
    };
    queueMicrotask(() => event.eventPhase ? setTimeout(restore, 0) : restore());
  }, { signal });
}

// 仅拖动期间绑定环境事件。输入所属的指针不随装饰层位置、材质或档位变化。
function watch(host: HTMLElement, input: HTMLInputElement, id: number, update: (event: PointerEvent) => void,
  cancel: () => void, invalidate: () => void) {
  const scope = new AbortController(), { signal } = scope;
  const options = { signal };
  const observer = new MutationObserver(() => {
    if (!input.isConnected || input.matches(':disabled')) cancel();
  });
  observer.observe(host, { subtree: true, attributeFilter: ['disabled'], childList: true });
  // A touch target below the rail can lose its implicit capture to us.
  const lost = (event: PointerEvent) => {
    if (event.pointerId === id && (event.target === host || event.type === 'pointercancel')) cancel();
  };
  host.addEventListener('pointermove', update, options);
  host.addEventListener('pointerup', update, options);
  host.addEventListener('pointercancel', lost, options);
  host.addEventListener('lostpointercapture', lost, options);
  window.addEventListener('blur', cancel, options);
  window.addEventListener('pagehide', cancel, options);
  window.addEventListener('resize', invalidate, options);
  window.addEventListener('scroll', invalidate, {capture:true,signal});
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel() }, {signal});
  document.addEventListener('keydown', event => {
    if (/^(Escape|Tab|Arrow.*| |Home|End|PageUp|PageDown)$/.test(event.key)) cancel();
  }, {capture:true,signal});
  host.addEventListener('focusout', cancel, options);
  return () => {
    observer.disconnect();
    scope.abort();
  };
}

function gesture(host: HTMLElement, start: PointerEvent, session: Session, release: () => void) {
  host.dataset.holding = 'true';
  const { pointerId, clientX, clientY, pointerType } = start;
  let frame = 0, previous = clientX;
  let ended = false, dragging = false, invalidated = false;
  let pending: number | undefined;

  function paint() {
    frame = 0;
    if (!host.isConnected || session.input.matches(':disabled')) return finish('cancel');
    if (invalidated) session.rebase(previous);
    invalidated = false;
    if (pending === undefined || !dragging) return;
    previous = pending;
    pending = undefined;
    // WebKit pointer timestamps may have a different epoch from rAF. Use
    // the local monotonic clock for both input samples and speed decay.
    session.move(previous, performance.now());
  }

  const cancel = () => finish('cancel');
  const cleanup = watch(host, session.input, pointerId, update, cancel, () => {
    invalidated = true;
    if (!frame) frame = requestFrame(paint);
  });

  function finish(action: 'tap' | 'drag' | 'cancel') {
    if (ended) return;
    ended = true;
    delete host.dataset.holding;
    cleanup();
    release();
    cancelFrame(frame);
    if (host.hasPointerCapture(pointerId)) host.releasePointerCapture(pointerId);
    session.finish(action);
  }

  function update(event: PointerEvent) {
    if (event.pointerId !== pointerId) return;
    const decision = dragging ? 'drag' : intent(event.clientX - clientX, event.clientY - clientY, pointerType === 'touch');
    if (decision === 'cancel' || !host.isConnected || session.input.matches(':disabled')) return finish('cancel');
    dragging = decision === 'drag';
    if (dragging) session.sample?.(event);
    pending = event.clientX;
    if (event.type === 'pointerup') {
      cancelFrame(frame);
      // A delivered move already sampled this point. Keep pending moves,
      // rebases and releases arriving at a different coordinate.
      if (frame || event.clientX !== previous) paint();
      finish(dragging ? 'drag' : 'tap');
    } else if (dragging && !frame) {
      // A live sample owns this frame. Its draw also advances the lift
      // and deformation, superseding any queued free-running spring tick.
      frame = requestFrame(paint);
      if (session.pause) session.pause();
    }
  }

  return cancel;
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
    const session = begin(event.clientX, performance.now(), event.clientY, event.pointerType === 'touch');
    if (!session) return;
    suppress = true;
    event.preventDefault();
    // Programmatic focus after preventing the pointer default can still
    // match :focus-visible. Hand the ring back on the first keyboard event.
    host.dataset.pointing = 'true';
    focus(session.input);
    // A synchronous focus listener can unmount the binding.
    if (signal.aborted) return;
    try {
      host.setPointerCapture(event.pointerId);
    } catch {
      session.finish('cancel');
      return;
    }
    session.sample?.(event);
    active = gesture(host, event, session, () => { active = undefined; });
  }

  function click(event: MouseEvent) {
    // Chromium 触摸的合成 click 也可能 detail=0，用指针来源与键盘激活区分。
    if (suppress && (event.detail > 0 || (event as PointerEvent).pointerType)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      suppress = false;
    }
  }
  const cancel = () => { if (active) active(); };
  host.addEventListener('pointerdown', down, { signal });
  owner.addEventListener('pointerdown', reset, { capture: true, signal });
  owner.addEventListener('click', click, { capture: true, signal });
  signal.addEventListener('abort', cancel, { once: true });
  return cancel;
}
