import { lensEvent, type Thumb } from '../../dom/rail.js'
import { rail as dimensions } from '../../tokens/geometry.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { motionAllowed as animated, glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { segmentStrain } from '../../core/geometry.js'
import { edgePull } from '../../core/elastic.js'
import { clamp } from '../../core/adjust.js';
import { filteredSpeed, controlChannel as springChannel, switchMotion, type SwitchPhase } from '../../core/adjust-motion.js';
import { switchProjection } from './adjust-optics.js';
import { controlMotion as motion } from '../../tokens/index.js';

type Kind = 'slider' | 'range' | 'switch' | 'segments';
type Position = (x: number, size: number) => void;
type Decorate = (strength: number, scaleX: number, scaleY: number, settled: boolean) => void;

function frames(signal: AbortSignal, paint: (now: number) => void) {
  let frame = 0;
  const pause = () => { cancelFrame(frame); frame = 0; };
  signal.addEventListener('abort', pause, { once: true });
  function request() {
    if (frame || signal.aborted) return;
    frame = requestFrame(now => {
      frame = 0;
      paint(now);
    });
  }
  return Object.assign(request, { pause });
}

type Aim = 'direct' | 'drag' | 'grab' | 'select' | 'settle';

// The captured centre is a constraint, not a spring target. Width can
// still ease between unequal slots without moving the centre off the finger.
export function selection(shell: HTMLElement, update: Position) {
  const center = springChannel(50), width = springChannel(50), handoff = springChannel(50);
  function set(x: number, size: number, mode: Aim, now: number) {
    const curve = mode === 'drag' || mode === 'grab' ? 'direct' : mode === 'select' ? 'segmentTravel' : mode;
    center.set(x + size / 2, curve, now);
    width.set(size, mode === 'drag' ? 'segmentTrack' : curve, now);
    shell.dataset.direct = String(curve === 'direct');
  }
  function tick(now: number, pull: number, light: Light) {
    const skip = !animated();
    const x = center.tick(now, skip) + pull + handoff.tick(now, skip), size = width.tick(now, skip);
    const offset = x - size / 2;
    shell.style.transform = 'translateX(' + offset + 'px)';
    shell.style.width = size + 'px';
    update(offset, size);
    light.value = x;
    light.fill = size - 4;
    return center.speed();
  }
  // A gesture can start on an unselected label. Transfer the existing
  // shell across the gap once, without making later samples chase a spring.
  function catchUp(gap: number, now: number) {
    handoff.set(gap, 'direct', now);
    handoff.set(0, 'segmentTrack', now);
  }
  return { set, tick, catchUp, busy: () => center.busy() || width.busy() || handoff.busy() };
}

function contactPoint({contact}: Light) {
  return (x: number, y: number, box: DOMRect) => {
    contact[0] = clamp((x - box.left) * 2 / box.width - 1,-1,1)
    contact[1] = clamp((y - box.top) * 2 / box.height - 1,-1,1)
  }
}
function lighting(element: HTMLElement, kind: Kind) {
  const contact: [number,number] = [0,0]
  return { element, kind, contact, light: 0, value: 0, active: false, claim: false, reversed: false,
    thin: 1, shift: 0, tip: 0, lift: 0, focus: 1, fill: 0, scaleX: 1, scaleY: 1 };
}
type Light = ReturnType<typeof lighting>;

function emit(light: Light, active: boolean, lift: number) {
  const optical = (light.kind === 'segments' || document.documentElement.dataset.tier === 'L2') && glassAllowed();
  if (!light.active && !(active && optical)) return;
  light.lift = lift;
  light.active = active && optical;
  light.element.dispatchEvent(new CustomEvent<Thumb>(lensEvent, { bubbles: true, detail: { ...light } }));
  light.claim = false;
}

function shade(light: Light, lift: number, strain: number, speed: number, decorate?: Decorate, settled = false) {
  const { element, contact, kind } = light;
  const segment = kind === 'segments', toggle = kind === 'switch', compact = toggle && !animated();
  const progress = clamp(lift / (toggle ? .95 : 1));
  const blend = progress * progress * (3 - 2 * progress);
  // Opacity is bounded. The physical shell is allowed to overshoot.
  const heightGain = clamp(lift, toggle ? -.035 : 0, 1.19);
  // Preserve area when the material stretches in the direction of travel.
  const stretch = 1 + clamp(strain, -.164, .172) * blend;
  // A quality change can remove the optical plane mid-drag. Keep the
  // captured silhouette in place even when only the CSS light remains.
  const width = (1 + heightGain * (compact ? .1 : segment ? .32 : dimensions.width - 1)) * stretch;
  const height = (1 + heightGain * (compact ? .1 : segment ? .40 : dimensions.height - 1)) / (segment ? Math.pow(stretch, .76) : stretch);
  light.scaleX = width;
  light.scaleY = height;
  element.style.transform = 'scale(' + width + ',' + height + ')';

  element.style.setProperty('--vq-lens-base', String(1 - blend));
  element.style.setProperty('--vq-lens-glow', String(blend));
  // Position in display space, independent of an RTL rail's logical value.
  // Saturating the signed speed keeps the light continuous when reversing.
  light.light = -.46 + .54 * contact[0] + .1 * contact[1] + .64 * Math.tanh(speed / (toggle ? 145 : 460));
  element.style.setProperty('--vq-lens-ray', (50 + 28 * light.light) + '%');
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
    light.value = light.reversed ? 1 - x : x;
    light.fill = fill;
    shell.style.transform = 'translateX(' + x * 100 + '%)';
    if (full && fill !== previous) path.style.setProperty('--vq-switch-fill', String(fill));
    if (!full) path.style.removeProperty('--vq-switch-fill');
    previous = full ? fill : -1;
    light.focus = focus;
    const blend = shade(light, height, stretch, speed * dimensions.travel);
    const active = (held || height > .02) && full;
    const project = projection(active,focus);
    const projected = project && project(x,light.scaleX,light.scaleY,fill,focus,!busy);
    if (height > 0 && full && !projected) {
      // The inner rail reaches both curved ends only near the middle of travel.
      const overlap = 1 - clamp(Math.abs(2 * x - 1));
      thumb.style.setProperty('--vq-arc-left', String(clamp((x - .15) * 4)));
      thumb.style.setProperty('--vq-arc-right', String(clamp((.85 - x) * 4)));
      const zoom = 'scale(' + (1 + .115 * overlap) / light.scaleX + ',' + (1 + .15 * overlap) / light.scaleY + ')';
      thumb.style.setProperty('--vq-projection', zoom + ' translateX(' + (0.5 - x) * dimensions.travel + 'px)');
    }
    emit(light, active, blend);
    if (busy && full) request();
  }
  signal.addEventListener('abort', () => emit(light, false, 0), { once: true });
  function update(phase: SwitchPhase, x: number, checked: boolean, rtl: boolean) {
    if (signal.aborted) return;
    const now = performance.now();
    light.reversed = rtl;
    if (phase === 'press' || phase === 'tap') light.claim = true;
    const direct = phase === 'drag' || phase === 'sync';
    shell.dataset.direct = String(direct);
    const full = animated(false, !direct);
    state.update(phase, x, checked, now, !full);
    if (phase === 'drag' && full) request();
    else paint(now);
  }
  return Object.assign(update, {touch: contactPoint(light)})
}

// The projected rail stays on the same anchor as the moving shell.
// A stopped pointer has no residual velocity. Neither value nor the hit
// region uses this offset.
function rail(light: Light, shift: number, focus: number) {
  light.focus = focus;
  light.shift = shift;
  const target = light.element.parentElement;
  if (light.kind === 'slider') {
    const path = target && target.parentElement;
    if (path) path.style.setProperty('--vq-thin', light.thin === 1 ? '' : String(light.thin));
  }
  if (target) target.style.transform = shift ? 'translateX(' + shift + 'px)' : '';
  light.element.style.setProperty('--vq-rail-blur', (1 - focus) * 2.4 + 'px');
}

// Invert the shell transform once, never measure a moving thumb in layout.
function projectRail(light: Light, start: number, end: number) {
  const { element, scaleX, scaleY, reversed, shift, fill } = light;
  const dx = reversed ? -shift : shift;
  const style = element.style;
  style.setProperty('--vq-from', (start + dx) / scaleX + 'px');
  style.setProperty('--vq-to', (end - dx) / scaleX + 'px');
  style.setProperty('--vq-ink-span', Math.max(0, fill + dx) / scaleX + 'px');
  style.setProperty('--vq-tip', light.tip / scaleX + 'px');
  style.setProperty('--vq-track-r', 3 * light.thin / scaleY + 'px');
}

function contact() {
  let x = 0, time = 0, speed = 0;
  return function move(point: number, ms: number, pressed: boolean) {
    const dt = ms - time;
    speed = pressed ? filteredSpeed(dt > 70 ? 0 : speed, point - x, Math.min(dt, 40)) : 0;
    time = ms;
    x = point;
    return speed;
  }
}

function railGeometry(light: Light, stretch: ReturnType<typeof edgePull>) {
  const edge = springChannel(12);
  const geometry = { start: 0, end: 0, margin: 1, tip: 0, touch: false, pickup, bounds, paintTrack, busy: edge.busy };
  function pickup(touch: boolean, offset: number) {
    if (touch) edge.set(0, 'direct', 0);
    if (touch || geometry.touch) stretch.hold(touch ? offset : 0, 13);
    geometry.touch = touch;
  }
  function bounds(before: number, after: number, gap?: number, beyond?: number) {
    // A mouse pulls the single rail with the thumb. Touch contacts and
    // paired handles stretch the lens independently of the bounded rail.
    const now = performance.now();
    if (light.kind === 'slider' && !geometry.touch) {
      const extra = Math.max(0, Math.abs(beyond || 0) - 1);
      edge.set(Math.sign(beyond || 0) * 14 * extra / (extra + 29), animated() ? 'segmentTrack' : 'direct', now);
    } else stretch.set(beyond, 13, now);
    geometry.start = Math.min(54, before + dimensions.cap);
    geometry.end = Math.min(54, after + dimensions.cap);
    light.fill = Math.min(54, gap ?? geometry.start);
    const t = clamp(Math.min(before, after, gap ?? Infinity) / 30);
    geometry.margin = t * t * (3 - 2 * t);
    // The centre of a full-width fill travels the last 18px inside the
    // lens. At min/max it must coincide exactly with the physical cap.
    geometry.tip = gap === undefined ? Math.sign(before - after) * dimensions.cap * (1 - geometry.margin) : 0;
    return geometry.tip / dimensions.cap;
  }
  function paintTrack(now: number, glow: number, lag: number, focus: number, full: boolean, extra = 0) {
    const { start, end, margin, tip } = geometry;
    const pull = edge.tick(now, !full) * (1 - margin);
    // During an interrupted return the two handles can already be touching.
    const rebound = light.reversed ? Math.min(extra, light.fill) : Math.max(extra, -light.fill);
    const shift = full ? (lag * margin + pull) * glow + rebound : 0;
    light.tip = tip - (light.reversed ? -shift : shift);
    light.thin = full ? 1 - Math.min(.32, Math.abs(geometry.touch ? rebound : pull) * glow / 36) : 1;
    rail(light, shift, focus);
    if (full && glow) projectRail(light, start, end);
  }
  return geometry;
}

function clearLens(light: Light, geometry: ReturnType<typeof railGeometry>, segment: boolean) {
  emit(light, false, 0)
  if (!segment) geometry.paintTrack(performance.now(), 0, 0, 0, false)
  shade(light, 0, 0, 0)
}

function stretchTarget(speed: number, segment: boolean, touch: boolean) {
  if (segment) return segmentStrain(speed);
  return touch ? .088 * Math.tanh((speed / 735) ** 2) : .18 * Math.tanh((speed / 810) ** 5);
}

// Segment release is immediately followed by the final slot position.
// Queue a free tick in case the selection has been removed during the gesture.
export function lens(element: HTMLElement, signal: AbortSignal, kind: Exclude<Kind, 'switch'>,
  decorate?: Decorate, travel?: ReturnType<typeof selection>) {
  const lift = springChannel(), shape = springChannel(), edge = edgePull();
  const light = lighting(element, kind), move = contact(), geometry = railGeometry(light, edge);
  let speed = 0, time = 0, pressed = false, settleAt = 0, release = -Infinity, selectAt = 0;
  const request = frames(signal, now => {
    selectAt = 0; // Only selections in the same frame share the spring timestamp.
    speed = filteredSpeed(speed, 0, now - time)
    time = Math.max(time, now)
    paint(now)
  })
  const pending = () => settleAt || lift.busy() || (travel && travel.busy()) || edge.busy()
  watchPreferences(() => { if (pressed || light.active || pending()) paint(performance.now()) }, signal)
  function paint(now: number) {
    const full = animated();
    if (settleAt && (now >= settleAt || !full)) {
      lift.set(0, travel ? 'settle' : 'sliderLower', Math.min(now, settleAt));
      settleAt = 0;
    }
    const pull = edge.tick(now, !glassAllowed());
    const projected = speed + (travel ? travel.tick(now, pull, light) : 0), height = lift.tick(now, !full);
    if (!full) speed = 0;
    shape.set(full ? stretchTarget(projected, !!travel, geometry.touch) : 0, !full ? 'direct' : travel ? 'deform' : 'railDeform', now);
    const strain = shape.tick(now, !full) * geometry.margin + .105 * edge.strain();
    const active = pressed || !!pending();
    const glow = shade(light, height, strain, projected, decorate, !active);
    if (!travel) {
      const focus = pressed || settleAt ? clamp((height - .22) / .72) : clamp(1 - (now - release) / 117);
      geometry.paintTrack(now, glow, clamp(-speed * .0016, -1.8, 1.8), focus, full, pull);
    }
    emit(light, active, glow);
    if (full && (pending() || speed || shape.busy() || geometry.busy())) request();
  }
  function update(active: boolean, point: number, ms: number, value: number, reversed = false, crossing = false) {
    if (signal.aborted) return;
    const now = performance.now();
    if (active && !pressed) light.claim = true;
    if (active) speed = move(point, ms, pressed);
    time = now;
    pressed = active;
    light.value = value;
    light.reversed = reversed;
    const end = travel ? now + motion.select.ms : ms + motion.tapLift.ms;
    settleAt = crossing && !active && end > now && animated() ? end : 0;
    if (!active) release = settleAt || now;
    lift.set(active || settleAt ? 1 : 0, active || settleAt ? 'lift' : 'sliderLower', now);
    travel && !active ? request() : paint(now);
  }
  function position(x: number, size: number, mode: Aim, beyond?: number) {
    if (signal.aborted || !travel) return;
    const now = (mode === 'select' && selectAt) || performance.now(), limit = Math.min(16, size * .22);
    if (mode === 'grab') edge.hold(beyond || 0,limit);
    else edge.set(beyond, limit, now);
    travel.set(x, size, mode, now);
    if (mode !== 'drag' && mode !== 'grab') paint(now);
    selectAt = mode === 'select' && travel.busy() ? now : 0;
  }
  signal.addEventListener('abort', () => clearLens(light, geometry, !!travel), { once:true })
  return Object.assign(update, { position, bounds: geometry.bounds, pickup: geometry.pickup, touch: contactPoint(light), pause: request.pause, catchUp: travel && travel.catchUp });
}
