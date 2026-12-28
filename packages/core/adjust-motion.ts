import { controlMotion, motion } from '../tokens/index.js';
import { clamp } from './adjust.js';

// 位移单位与调用方相同，速度为每秒，入参时间为毫秒。无效动力学参数直接落到终态。
export function spring(x: number, v: number, target: number, dtMs: number, omega: number, damping: number) {
  if (!Number.isFinite(target)) return { x: Number.isFinite(x) ? x : 0, v: 0 };
  if (![x, v, dtMs, omega, damping].every(Number.isFinite)
    || omega <= 0 || damping <= 0 || damping > 1) return { x: target, v: 0 };
  if (dtMs <= 0) return { x, v };

  const t = dtMs / 1000;
  const a = damping * omega;
  const b = omega * Math.sqrt(1 - damping * damping);
  const decay = Math.exp(-a * t);
  if (decay === 0) return { x: target, v: 0 };
  const d = x - target;
  const cos = Math.cos(b * t);
  const sin = b === 0 ? t : Math.sin(b * t) / b;
  const position = target + decay * (d * cos + (v + a * d) * sin);
  const speed = decay * (v * cos - (a * v + omega * omega * d) * sin);
  return Number.isFinite(position) && Number.isFinite(speed)
    ? { x: position, v: speed } : { x: target, v: 0 };
}

export function filteredSpeed(previous: number, distancePx: number, dtMs: number): number {
  if (![previous, distancePx, dtMs].every(Number.isFinite)) return 0;
  if (dtMs <= 0) return previous;
  const speed = previous + (1000 * distancePx / dtMs - previous) * -Math.expm1(-dtMs / 35);
  return Math.abs(speed) < 1 ? 0 : speed;
}

type Curve = Exclude<keyof typeof motion, 'track' | 'focus' | 'fade'>;

// A new goal starts at the current position and velocity. A direct update
// can carry the velocity of a captured pointer into the next free motion.
export function springChannel(unit = 1) {
  return channel<Curve>(unit,motion)
}

export function controlChannel(unit = 1) {
  return channel<Exclude<keyof typeof controlMotion,'fade'>>(unit,controlMotion)
}

function channel<K extends Curve>(unit: number, curves: Record<K | 'select',{omega:number, damping:number}>) {
  let x = 0, v = 0, target = 0, time = 0, started = 0, stable = 2;
  let crest = 0, pose = 0;
  let token: K | 'select' = 'select';
  function tick(now: number, skip = false, present = true) {
    if (stable >= 2) return x;
    if (now <= time && !skip) return pose;
    const { omega, damping } = curves[token];
    // If an entire rise and the start of its return fall between two
    // frames, show the analytical turning point once. Continue resolving
    // position and velocity at wall time, including during reversals.
    // A regular cadence (at least three samples before the peak) and
    // a stall spanning the entire first oscillation use the live sample.
    const span = crest - started;
    const peak = present && !skip && time < crest && now >= crest && now - time > span / 3 && now - crest < span
      ? spring(x, v, target, crest - time, omega, damping).x : 0;
    const sample = spring(x, v, target, now - time, omega, damping);
    x = sample.x;
    v = sample.v;
    if (now > time) {
      time = now;
      stable = Math.abs(x - target) < .002 * unit && Math.abs(v) < .02 * unit ? stable + 1 : 0;
    }
    if (skip || now - started >= 600 || stable >= 2) {
      stable = 2;
      x = target;
      v = 0;
    }
    pose = peak || x;
    return pose;
  }
  function set(next: number, type: K | 'direct', now: number, velocity = 0) {
    if (type === 'direct') {
      stable = 2;
      target = x = next;
      time = now;
      v = velocity;
    } else if (next !== target || (v && stable >= 2)) {
      pose = tick(now, false, false);
      stable = 0;
      time = started = now;
      const { omega, damping } = curves[type];
      crest = !x && !v && (type === 'lift' || type === 'switchLift' || type === 'switchLiftOn')
        ? now + Math.PI * 1000 / (omega * Math.sqrt(1 - damping * damping)) : 0;
      token = type;
      target = next;
    }
  }
  return { set, tick, speed: () => v, busy: () => stable < 2 };
}

export type SwitchPhase = 'sync' | 'press' | 'drag' | 'tap' | 'release' | 'cancel';

// Drive strain with distance actually travelled. The shell can elongate
// after the pointer has stopped, then compress once before settling.
function switchStrain() {
  let previous = 0, time = 0, lastMove = 0, stretch = 0, rate = 0;
  let returning = false;
  function tick(x: number, now: number, instant: boolean) {
    const dt = now - time;
    if (dt <= 0 && !instant) return stretch;
    const dx = Math.abs(x - previous);
    const drive = dt > 0 ? Math.min(.032, 3.7 * dx / dt) : 0;
    if (dx > .001) {
      lastMove = now;
      returning = false;
    }
    if (instant || dt > 250 || now - lastMove > 650) {
      stretch = rate = 0;
      returning = false;
    } else {
      const { omega, damping } = controlMotion.switchDeform;
      const next = spring(stretch, rate, drive, dt, returning ? 23 : omega, returning ? 1 : damping);
      stretch = clamp(next.x, -.023, .038);
      if (stretch < -.001 && rate < 0 && next.v >= 0) returning = true;
      rate = next.v;
    }
    time = now;
    previous = x;
    return stretch;
  }
  return { tick, busy: () => Math.abs(stretch) > .0005 || Math.abs(rate) > .008 };
}

// The position follows the visible knob in screen coordinates. Tint follows
// the committed checkbox only. Lifting and lowering have their own timing.
export function switchMotion() {
  const position = controlChannel(), lift = controlChannel(), tint = controlChannel();
  const strain = switchStrain();
  let lowering = -Infinity, lastX = 0, lastTime = 0;
  let tintedAt = -Infinity;
  let lowerAt = 0, downAt: number | undefined, held = false;
  function update(phase: SwitchPhase, point: number, checked: boolean, now: number, instant = false) {
    const direct = instant || phase === 'sync';
    // The opaque cap over a tinted rail clears a little later. Keep the
    // onset continuous when a second touch interrupts the first lift.
    if (direct) tintedAt = -Infinity;
    else if (phase === 'press' && !lift.busy()) tintedAt = checked ? now : -Infinity;
    held = phase === 'press' || phase === 'drag';
    if (phase === 'press') downAt = now;
    const start = downAt ?? now;
    lowerAt = phase === 'tap' && !direct ? Math.max(start + 190, now + 135) : 0;
    const glide = !direct && phase === 'release' && Math.abs(point - position.tick(now)) > .4;
    // A quick swipe can end during the first lift. Let the cap clear the
    // middle of the track before it loses focus, without delaying the value.
    if (glide) lowerAt = now + clamp(start + 268 - now, 18, 66);
    if (!held) downAt = undefined;
    const raised = held || lowerAt > 0;
    lowering = raised ? Infinity : now;
    const flick = Math.abs(point - lastX) > Math.max(.185, (now - lastTime) * .008);
    const lifting = downAt !== undefined && now - downAt < 230;
    // After the clear cap has lifted on an empty rail it follows the
    // finger directly. A filled rail still resists a sudden reversal.
    const tracking = (flick && checked) || lifting ? 'switchFlick' : 'switchTrack';
    const landing = phase === 'tap' ? 'switchTravel' : glide ? 'switchGlide' : 'switchSnap';
    // A regrab takes ownership of the displayed position immediately. Keep
    // the independent lift and tint springs running through the reversal.
    position.set(point, direct || phase === 'press' ? 'direct' : held ? tracking : landing, now);
    lastX = point;
    lastTime = now;
    const rising = tintedAt > -Infinity ? 'switchLiftOn' : 'switchLift';
    lift.set(Number(raised), direct ? 'direct' : raised ? rising : 'switchLower', now);
    tint.set(Number(checked), direct ? 'direct' : checked ? 'switchTint' : 'switchFade', now);
  }
  function sample(now: number, instant = false) {
    if (lowerAt && (instant || now >= lowerAt)) {
      lowering = Math.min(now, lowerAt);
      lift.set(0, 'switchLower', lowering);
      lowerAt = 0;
    }
    const x = clamp(position.tick(now, instant), -.065, 1.065);
    const height = clamp(lift.tick(now, instant), -.035, 1.19);
    const onset = clamp((now - tintedAt) / 106);
    const h = height * onset * (2 - onset);
    const stretch = strain.tick(x, now, instant || h <= 0);
    const remaining = clamp(1 - (now - lowering) / 126);
    const focus = lowering === Infinity ? clamp((h - .36) / .64) : remaining * remaining * (3 - 2 * remaining);
    const fill = clamp(tint.tick(now, instant));
    const speed = position.speed();
    const busy = strain.busy() || position.busy() || tint.busy() || lift.busy() || lowerAt > 0;
    return { x, h, fill, speed, busy, held, stretch, focus };
  }
  return { update, sample };
}
