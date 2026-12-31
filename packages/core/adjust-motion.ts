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
    // Keep a regular cadence on the live curve. A sparse hold can miss
    // both the crest and the trough, but never replay the first crest
    // once its successor (one full period later) is due.
    const span = crest - started;
    const peak = present && !skip && time < crest && now >= crest && now - time > span / 3 && now - crest < 2 * span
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

// One axial capillary mode. Input is signed screen speed relative to a
// fast swipe. Dynamic pressure stretches the drop in either direction.
// A change in velocity transfers momentum to the leading edge: braking
// compresses the drop, reversal more strongly than simply stopping.
export function dropMode(toggle = false) {
  let strain = 0, rate = 0, previous = 0, quiet = 0;
  function reset() {
    return strain = rate = previous = quiet = 0;
  }
  function tick(speed: number, dt: number) {
    if (dt > 250 || !Number.isFinite(speed + dt)) return reset();
    if (dt <= 0) return strain;
    const u = toggle ? clamp(speed, -.84, .84) : Math.tanh(speed);
    quiet = Math.abs(u) < .001 ? quiet + dt : 0;
    if (quiet && (quiet > (toggle ? 650 : 490) || Math.hypot(strain, rate / 31) < .002)) return reset();
    // A stretched drop can absorb a stronger reversal. Reduce the impulse
    // as it compresses, so successive flicks cannot pin it at the trough.
    const impulse = (u - previous) * previous;
    if (!toggle) rate += Math.max(Math.min(0, -14 - 34 * strain), 24 * impulse);
    else if (previous*u < 0) rate += 5 * impulse;
    previous = u;
    const { omega, damping } = controlMotion.switchDeform;
    const target = toggle ? Math.abs(u) : .72 * u*u;
    const returning = quiet && strain < 0 && rate > 0;
    const next = spring(strain, rate, target, dt, !toggle ? 31 : returning ? 23 : omega,
      !toggle ? .32 : returning ? 1 : damping);
    strain = clamp(next.x, -1, 1);
    rate = clamp(next.v, -40, 40);
    return strain;
  }
  return { tick, reset, busy: () => !!(previous || strain || rate) };
}

// The position follows the visible knob in screen coordinates. Tint follows
// the committed checkbox only. Lifting and lowering have their own timing.
// If no frame caught a short tap at full lift, show its turnaround once
// during the lowering interval. Travel and tint still follow wall time.
export function switchMotion() {
  const position = controlChannel(), lift = controlChannel(), tint = controlChannel();
  const strain = dropMode(true);
  let at = 0, prior = 0, lastX = 0, lastTime = 0;
  let lowering = -Infinity, tintedAt = -Infinity;
  let lowerAt = 0, downAt: number | undefined, held = false, pendingTap = false;
  function update(phase: SwitchPhase, point: number, checked: boolean, now: number, instant = false) {
    const direct = instant || phase === 'sync';
    // Re-grabbing a tinted rail must not restart its delayed lift.
    if (direct) tintedAt = -Infinity;
    else if (phase === 'press' && !lift.busy()) tintedAt = checked ? now : -Infinity;
    held = phase === 'press' || phase === 'drag';
    if (phase === 'press') downAt = now;
    const start = downAt ?? now;
    pendingTap = phase === 'tap' && !direct;
    lowerAt = pendingTap ? Math.max(start + 190, now + 135) : 0;
    const glide = !direct && phase === 'release' && Math.abs(point - position.tick(now)) > .4;
    // Let a flick clear the midpoint without delaying its committed value.
    if (glide) lowerAt = now + clamp(start + 268 - now, 18, 66);
    if (!held) downAt = undefined;
    const raised = held || lowerAt > 0;
    lowering = raised ? Infinity : now;
    const flick = Math.abs(point - lastX) > Math.max(.185, (now - lastTime) * .008);
    const lifting = downAt !== undefined && now - downAt < 230;
    // A filled rail still resists sudden reversal after pickup.
    const tracking = (flick && checked) || lifting ? 'switchFlick' : 'switchTrack';
    const landing = phase === 'tap' ? 'switchTravel' : glide ? 'switchGlide' : 'switchSnap';
    // A regrab takes ownership of the displayed position immediately. Keep
    // the independent lift and tint springs running through the reversal.
    position.set(point, direct || phase === 'press' ? 'direct' : held ? tracking : landing, now);
    lastX = point; lastTime = now;
    const rising = tintedAt > -Infinity ? 'switchLiftOn' : 'switchLift';
    lift.set(Number(raised), direct ? 'direct' : raised ? rising : 'switchLower', now);
    tint.set(Number(checked), direct ? 'direct' : checked ? 'switchTint' : 'switchFade', now);
  }
  function sample(now: number, instant = false) {
    let poseAt = now;
    if (lowerAt && (instant || now >= lowerAt)) {
      lowering = Math.min(now, lowerAt);
      if (pendingTap && !instant && now - lowering < controlMotion.switchLower.ms) poseAt = lowering;
      lift.set(0, 'switchLower', lowering);
      lowerAt = 0;
    }
    const x = clamp(position.tick(now, instant), -.065, 1.065);
    const height = clamp(lift.tick(poseAt, instant), -.035, 1.19);
    const onset = clamp((now - tintedAt) / 106);
    const h = height * onset * (2 - onset);
    if (h >= .95) pendingTap = false;
    const dt = now - at;
    const stretch = instant || h <= 0 ? strain.reset() : .038 * strain.tick(97 * (x - prior) / (dt || 1), dt);
    at = now; prior = x;
    const remaining = clamp(1 - (poseAt - lowering) / 126);
    const focus = lowering === Infinity ? clamp((h - .36) / .64) : remaining * remaining * (3 - 2 * remaining);
    const fill = clamp(tint.tick(now, instant));
    const busy = strain.busy() || position.busy() || tint.busy() || lift.busy() || lowerAt > 0;
    return { x, h, fill, speed: position.speed(), busy, held, stretch, focus };
  }
  return { update, sample };
}
