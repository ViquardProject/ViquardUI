import { lensEvent, type Thumb } from '../../dom/rail.js'
import { rail as dimensions } from '../../tokens/geometry.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { motionAllowed as animated, glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { strainFor } from '../../core/geometry.js'
import { edgePull } from '../../core/elastic.js'
import { clamp } from '../../core/adjust.js';
import { filteredSpeed, springChannel, switchMotion, type SwitchPhase } from '../../core/adjust-motion.js';
import { limitDetail } from '../../dom/pressure.js'
import { switchProjection } from './adjust-optics.js';
import { motion } from '../../tokens/index.js';

type Kind = 'slider' | 'range' | 'switch' | 'segments';
type Position = (x: number, size: number) => void;
type Decorate = (strength: number, scaleX: number, scaleY: number, settled: boolean) => void;

function frames(signal: AbortSignal, paint: (now: number) => void) {
  let frame = 0;
  signal.addEventListener('abort', () => cancelFrame(frame), { once: true });
  return () => {
    if (frame || signal.aborted) return;
    frame = requestFrame(now => {
      frame = 0;
      paint(now);
    });
  };
}

type Aim = 'direct' | 'drag' | 'select' | 'settle';

// Draft selection uses pointer coordinates. The visible shell and the two
// refracted glyph bands share one spring, including on reversal and release.
export function selection(shell: HTMLElement, update: Position) {
  const position = springChannel(50), width = springChannel(50);
  let goal = 0, direction = 0;
  function set(x: number, size: number, mode: Aim, now: number) {
    // A closer target may still be ahead of the moving lens. Comparing
    // targets would mistake the entire remaining distance for overshoot.
    const center = x + size / 2;
    if (goal !== center) direction = Math.sign(center - position.tick(now));
    goal = center;
    const curve = mode === 'drag' ? 'segmentTrack' : mode === 'select' ? 'segmentTravel' : mode;
    position.set(center, curve, now);
    width.set(size, curve, now);
    shell.dataset.direct = String(mode === 'direct' || mode === 'drag');
  }
  function tick(now: number, pull: number) {
    const skip = !animated();
    const center = position.tick(now, skip), size = Math.max(0, width.tick(now, skip));
    const delta = center - goal;
    const overshoot = delta * direction > 0 ? delta / (1 + Math.abs(delta) / 3) : delta;
    const offset = pull + goal + overshoot - size / 2;
    shell.style.transform = 'translateX(' + offset + 'px)';
    shell.style.width = size + 'px';
    update(offset, size);
    return position.speed();
  }
  return { set, tick, busy: () => position.busy() || width.busy() };
}

function lighting(element: HTMLElement, kind: Kind) {
  return { element, kind, large: false, value: 0, active: false, claim: false, reversed: false,
    thin: 1, shift: 0, tip: 0, lift: 0, focus: 1, fill: 0, scaleX: 1, scaleY: 1 };
}
type Light = ReturnType<typeof lighting>;

function emit(light: Light, active: boolean, lift: number) {
  if (light.kind === 'segments') return;
  const optical = document.documentElement.dataset.tier === 'L2' && glassAllowed();
  if (!light.active && !(active && optical)) return;
  light.lift = lift;
  light.active = active && optical;
  light.element.dispatchEvent(new CustomEvent<Thumb>(lensEvent, { bubbles: true, detail: { ...light, kind:light.kind } }));
  light.claim = false;
}

function property(element: HTMLElement, name: string, value: string | number) {
  element.style.setProperty('--vq-' + name, String(value));
}

function shade(light: Light, lift: number, strain: number, speed: number, decorate?: Decorate, settled = false) {
  const { element, value, kind } = light;
  // Keep the lift amplitude until the shell has returned to rest. The
  // optical layer may be released immediately without resizing the thumb.
  if (light.scaleX === 1) light.large = glassAllowed()
  const segment = kind === 'segments', toggle = kind === 'switch', full = light.large;
  // Finish the base tint before the last small spring oscillations. Only
  // the shell should rebound. The background must not pulse during a hold.
  const progress = clamp(lift / (toggle || !full ? .95 : 1));
  const blend = progress * progress * (3 - 2 * progress);
  // Opacity is bounded. The physical shell is allowed to overshoot.
  const heightGain = clamp(lift, toggle ? -.035 : 0, 1.19);
  const stretch = 1 + clamp(strain, -.116, .13) * blend;
  const width = (1 + heightGain * (!full ? .1 : segment ? .32 : dimensions.width - 1)) * stretch;
  const height = (1 + heightGain * (!full ? .1 : segment ? .45 : dimensions.height - 1)) / (segment ? Math.pow(stretch, .76) : stretch);
  light.scaleX = width;
  light.scaleY = height;
  element.style.transform = 'scale(' + width + ',' + height + ')';

  property(element, 'lens-base', 1 - blend);
  property(element, 'lens-glow', blend);
  // The switch's glint is baked into its projection and the cap uses only a shadow.
  if (!toggle) property(element, 'lens-ray', (20 + 48 * value + 11 * clamp(speed / 1200, -1, 1)) + '%');
  if (decorate) decorate(blend, width, height, settled);
  return blend;
}

export function switchLens(path: HTMLElement, shell: HTMLElement, thumb: HTMLElement, signal: AbortSignal) {
  const state = switchMotion(), light = lighting(thumb, 'switch');
  const request = frames(signal, paint);
  const projection = switchProjection(thumb, signal, request);
  let previous = -1;
  watchPreferences(() => { if (light.active || previous !== -1) paint(performance.now()) }, signal);
  function paint(now: number) {
    const full = animated();
    const { x, h, fill, busy, speed, held, stretch, focus } = state.sample(now, !full);
    const height = full ? h : Number(held);
    const active = (held || height > .02) && glassAllowed();
    // After a pressure warning keep the CSS projection in motion and
    // refine the stable hold once, rather than racing every new position.
    // Resolve inherited colors before changing the shell's inline styles.
    const project = projection(active && !(busy && limitDetail()), focus);
    light.value = light.reversed ? 1 - x : x;
    light.fill = fill;
    shell.style.transform = 'translateX(' + x * 100 + '%)';
    if (full && fill !== previous) property(path, 'switch-fill', fill);
    if (!full) path.style.removeProperty('--vq-switch-fill');
    previous = full ? fill : -1;
    light.focus = focus;
    const blend = shade(light, height, stretch, speed * dimensions.travel);
    const projected = project?.(x, light.scaleX, light.scaleY, fill, focus);
    // WebGL can move to a different thumb or reject a non-opaque
    // palette without a new input. Keep the CSS path ready for handoff.
    if (height > 0 && active && !projected) {
      // The inner rail reaches both curved ends only near the middle of travel.
      const overlap = 1 - clamp(Math.abs(2 * x - 1));
      property(thumb, 'arc-left', clamp((x - .15) * 4));
      property(thumb, 'arc-right', clamp((.85 - x) * 4));
      const zoom = 'scale(' + (1 + .115 * overlap) / light.scaleX + ',' + (1 + .15 * overlap) / light.scaleY + ')';
      property(thumb, 'projection', zoom + ' translateX(' + (0.5 - x) * dimensions.travel + 'px)');
    }
    emit(light, active, blend);
    if (busy && full) request();
  }
  signal.addEventListener('abort', () => emit(light, false, 0), { once: true });
  return (phase: SwitchPhase, x: number, checked: boolean, rtl: boolean) => {
    if (signal.aborted) return;
    const now = performance.now();
    light.reversed = rtl;
    if (phase === 'press' || phase === 'tap') light.claim = true;
    shell.dataset.direct = String(phase === 'drag' || phase === 'sync');
    const full = animated(phase !== 'drag' && phase !== 'sync');
    state.update(phase, x, checked, now, !full);
    if (phase === 'drag' && full) request();
    else paint(now);
  };
}

// The projected rail stays on the same anchor as the moving shell.
// A stopped pointer has no residual velocity. Neither value nor the hit
// region uses this offset.
function rail(light: Light, shift: number, focus: number) {
  light.focus = focus;
  light.shift = shift;
  const target = light.element.parentElement;
  if (light.kind === 'slider' && target && target.parentElement) {
    const path = target.parentElement;
    if (light.thin !== 1) property(path, 'thin', light.thin);
    else if (path.style.getPropertyValue('--vq-thin')) path.style.removeProperty('--vq-thin');
  }
  if (target) target.style.transform = shift ? 'translateX(' + shift + 'px)' : '';
}

// Invert the shell transform once, never measure a moving thumb in layout.
function projectRail(light: Light, start: number, end: number) {
  const { element, scaleX, scaleY, reversed, shift, fill } = light;
  const dx = reversed ? -shift : shift;
  property(element, 'from', (start + dx) / scaleX + 'px');
  property(element, 'to', (end - dx) / scaleX + 'px');
  property(element, 'ink-span', Math.max(0, fill + dx) / scaleX + 'px');
  property(element, 'tip', light.tip / scaleX + 'px');
  property(element, 'track-r', 3 * light.thin / scaleY + 'px');
}

function contact() {
  let x = 0, time = 0, speed = 0;
  function move(point: number, ms: number, pressed: boolean) {
    const dt = ms - time;
    speed = pressed ? filteredSpeed(dt > 70 ? 0 : speed, point - x, Math.min(dt, 40)) : 0;
    time = ms;
    x = point;
    return speed;
  }
  return { move, offset: (v: number) => clamp(-v * .015, -15, 15) };
}

function railGeometry(light: Light, stretch?: ReturnType<typeof edgePull>) {
  const edge = springChannel(12);
  const geometry = { start: 0, end: 0, margin: 1, tip: 0, bounds, paintTrack, busy: edge.busy };
  function bounds(before: number, after: number, gap?: number, beyond?: number) {
    // Keep intentional overtravel separate from the value and its velocity.
    if (stretch) stretch.set(beyond, 13, performance.now());
    else {
      const offset = beyond || 0;
      const extra = Math.max(0, Math.abs(offset) - 1);
      const rubber = Math.sign(offset) * 14 * extra / (extra + 29);
      edge.set(rubber, animated() ? 'segmentTrack' : 'direct', performance.now());
    }
    geometry.start = Math.min(54, before + dimensions.cap);
    geometry.end = Math.min(54, after + dimensions.cap);
    light.fill = Math.min(54, gap ?? geometry.start);
    const t = clamp(Math.min(before, after, gap ?? Infinity) / 30);
    geometry.margin = t * t * (3 - 2 * t);
    // The centre of a full-width fill travels the last 18px inside the
    // lens. At min/max it must coincide exactly with the physical cap.
    geometry.tip = gap === undefined ? Math.sign(before - after) * dimensions.cap * (1 - geometry.margin) : 0;
  }
  function paintTrack(now: number, glow: number, lag: number, focus: number, full: boolean, extra = 0) {
    const { start, end, margin, tip } = geometry;
    const pull = edge.tick(now, !full) * (1 - margin);
    // During an interrupted return the two handles can already be touching.
    const rebound = light.reversed ? Math.min(extra, light.fill) : Math.max(extra, -light.fill);
    const shift = full ? (lag * margin + pull) * glow + rebound : 0;
    light.tip = tip - (light.reversed ? -shift : shift) * (1 - margin);
    light.thin = full ? 1 - Math.min(.32, Math.abs(pull) * glow / 36) : 1;
    rail(light, shift, focus);
    if (full && glow && glassAllowed()) projectRail(light, start, end);
  }
  return geometry;
}

function clearLens(light: Light, geometry: ReturnType<typeof railGeometry>, segment: boolean) {
  emit(light, false, 0)
  if (!segment) geometry.paintTrack(performance.now(), 0, 0, 0, false)
  shade(light, 0, 0, 0)
}

export function lens(element: HTMLElement, signal: AbortSignal, kind: Exclude<Kind, 'switch'>,
  decorate?: Decorate, travel?: ReturnType<typeof selection>) {
  const lift = springChannel(), shape = springChannel();
  const light = lighting(element, kind), edge = kind === 'slider' ? undefined : edgePull();
  const pointer = contact(), geometry = railGeometry(light, edge);
  let speed = 0, time = 0, pressed = false, settleAt = 0, release = -Infinity;
  const request = frames(signal, now => {
    speed = filteredSpeed(speed, 0, now - time)
    time = Math.max(time, now)
    paint(now)
  })
  const pending = () => settleAt || lift.busy() || (travel && travel.busy()) || (edge && edge.busy())
  watchPreferences(() => { if (pressed || light.active || pending()) paint(performance.now()) }, signal)
  function paint(now: number) {
    const full = animated();
    if (settleAt && (now >= settleAt || !full)) {
      lift.set(0, travel ? 'settle' : 'sliderLower', Math.min(now, settleAt));
      settleAt = 0;
    }
    const pull = edge ? edge.tick(now, !full) : 0;
    const velocity = travel ? travel.tick(now, pull) : 0;
    const height = lift.tick(now, !full);
    if (!full) speed = 0;
    const projected = Math.abs(velocity) > Math.abs(speed) ? velocity : speed;
    shape.set(strainFor(projected, !!travel), full ? 'deform' : 'direct', now);
    const strain = shape.tick(now, !full) * geometry.margin + .105 * (edge ? edge.strain() : 0);
    const active = pressed || !!pending();
    const glow = shade(light, height, strain, projected, decorate, !active);
    if (!travel) {
      const focus = pressed || settleAt ? clamp((height - .22) / .72) : clamp(1 - (now - release) / 117);
      geometry.paintTrack(now, glow, pointer.offset(speed), focus, full, pull);
    }
    emit(light, active, glow);
    if (full && (pending() || speed || shape.busy() || geometry.busy())) request();
  }
  function update(active: boolean, point: number, ms: number, value: number, reversed = false, crossing = false) {
    if (signal.aborted) return;
    const now = performance.now();
    if (active && !pressed) light.claim = true;
    if (active) speed = pointer.move(point, ms, pressed);
    time = now;
    pressed = active;
    light.value = value;
    light.reversed = reversed;
    const end = travel ? now + motion.select.ms : ms + motion.tapLift.ms;
    settleAt = crossing && !active && end > now && animated() ? end : 0;
    if (!active) release = settleAt || now;
    const target = travel && settleAt ? .62 : Number(active || !!settleAt);
    lift.set(target, target ? 'lift' : 'sliderLower', now);
    paint(now);
  }
  function position(x: number, size: number, mode: Aim, beyond?: number) {
    const now = performance.now();
    if (edge) edge.set(beyond, Math.min(16, size * .22), now);
    if (travel) travel.set(x, size, mode, now);
    paint(now);
  }
  signal.addEventListener('abort', () => clearLens(light, geometry, !!travel), { once:true })
  return Object.assign(update, { position, bounds: geometry.bounds });
}
