import { readRail } from '../../dom/rail.js'
import { rail } from '../../tokens/geometry.js'
import { glassAllowed } from '../../dom/preferences.js'
import { clamp } from '../../core/adjust.js';

// The declared rail is the only source. No page capture or pixel readback.
// The cap's normals, grazing directions and highlight profile are immutable.
const fields = 12;
function ramp(t: number) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

function field(density: number) {
  const w = 58 * density, h = 38 * density;
  return { w, h, table: new Float32Array(w * h * fields), row: 0 };
}

// Populate the field during lift while the resting white cap is still
// visible. Reuse the motion clock, never enqueue a separate idle loop.
function prepare(map: ReturnType<typeof field>) {
  const { w, h, table, row } = map;
  // A late frame may jump straight to full focus. Keep the same amount
  // of work per slice even then, and bound it in pixels at higher DPR.
  const end = Math.min(h, row + Math.floor(1280 / w));
  const until = performance.now() + 1;
  for (let j = row, k = w * row * fields; j < end; j++) {
    // A DPR 3 slice holds only seven rows. Check halfway through the
    // pixel budget and again at each row instead of waiting for row 8.
    if ((j - row) * w >= 640 && performance.now() >= until) { map.row = j; return; }
    const y = ((j + .5) / h - .5) * 36.96;
    for (let i = 0; i < w; i++) {
      const x = ((i + .5) / w - .5) * 57.24;
      const dx = x - clamp(x, -10.14, 10.14);
      const length = Math.max(.001, Math.sqrt(dx * dx + y * y));
      const nx = dx / length, ny = y / length;
      const depth = Math.max(0, 18.48 - length);
      const grazing = ramp(1 - depth / 7.4);
      table[k++] = x;
      table[k++] = y;
      table[k++] = nx * grazing * 3.9;
      table[k++] = ny * grazing * 4.8;
      table[k++] = grazing;
      table[k++] = (.036 + ramp(1 - depth / 11) * Math.max(0, -ny) * .12);
      if (depth >= 3.5) {
        k += 6;
        continue;
      }
      const illumination = ramp(.32 - nx * .88 - ny * 1.2);
      // The outgoing and returning spectral bands exchange sides in
      // opposite quadrants. Compute their angular offsets once per table.
      const cross = nx * ny;
      const incidence = -.85 * ny + .42 * nx - 3.5 * Math.max(nx, 0) * Math.max(-ny, 0);
      const bounce = -Math.abs(ny) + .36 * nx + 2.8 * Math.min(0, cross) * Math.sign(nx);
      // Keep the outgoing band distinct after the small projection is
      // filtered into the scaled cap. The centre of the rail is unchanged.
      for (let channel = -1; channel <= 1; channel++) {
        const d = depth - (channel === 0 ? .09 : channel * .14) * incidence;
        const edge = ramp(1 - (d - .24) / .95);
        const secondary = .15 * ramp(1 - Math.abs(depth - 1.21 + channel * .34 * bounce) / 1.08);
        table[k++] = illumination * .99 * edge + secondary;
      }
      // The compressed return from the colored rail crosses the highlight
      // at different radii by wavelength. Its footprint follows the normal.
      const phase = (.56 * nx - .42 * Math.abs(ny)) * (1 - 2 * Math.abs(cross)) - 1.65 * cross;
      const wash = .67 - .22 * nx + .22 * Math.abs(cross);
      for (let channel = -1; channel <= 1; channel++) {
        table[k++] = wash * ramp(1 - Math.abs(depth - .72 - channel * phase) / 1.34);
      }
    }
  }
  map.row = end;
}

let lookup: ReturnType<typeof field> | undefined;
function cachedField() {
  const density = window.devicePixelRatio > 2 ? 3 : 2;
  if (!lookup || lookup.w !== 58 * density) lookup = field(density);
  if (lookup.row >= lookup.h) return lookup;
  prepare(lookup);
  return undefined;
}

function create(bend: HTMLElement, { w, h, table }: ReturnType<typeof field>) {
  const colors = readRail(bend);
  if (!colors) return;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;
  canvas.width = w;
  canvas.height = h;
  const pixels = ctx.createImageData(w, h);
  return { ctx, canvas, cursor: 0, pixels, table, ...colors, ink: [] as number[], reflection: [] as number[] };
}
type Projection = NonNullable<ReturnType<typeof create>>;

function draw(p: Projection, x: number, sx: number, sy: number, fill: number, focus: number) {
  const { table: t, pixels, paper, ink, reflection, on, off } = p;
  const output = pixels.data, offset = (x - .5) * 23;
  const softness = 1 - focus;
  const softnessWidth = .72 + 19 * softness;
  const radius = 10.54 - 4.95 * softness;
  // Dark glass returns room light even over the neutral off rail.
  const ambient = Math.max(0, 118 - (paper[0]! + 2 * paper[1]! + paper[2]!) / 4) * (1 - fill);
  const tint = (.055 + .74 * fill + .0042 * ambient) * focus;
  const span = 18.2 - 1.18 * ramp(1 - Math.abs(offset) / 10);
  const haze = .029 * fill + .17 * softness;
  for (let c = 0; c < 3; c++) {
    const color = off[c]! + (on[c]! - off[c]!) * fill;
    ink[c] = color * (.992 - haze) + paper[c]! * haze;
    // The curved surface reflects the surrounding paper as well as the
    // committed pigment. Keep this contribution out of the flat centre.
    reflection[c] = paper[c]! * (.1 + .004 * ambient) + color * fill * .57;
  }
  const dispersion = .54 * focus;
  // A cold raster can outlast the lift on a slow CPU. Yield with the
  // pixels still private. Resume only for the same optical state.
  const until = performance.now() + 1;
  for (let i = p.cursor, k = i * fields / 4; i < output.length; k += fields) {
    if (i % 1024 === 0 && i > p.cursor && performance.now() >= until) {
      p.cursor = i;
      return false;
    }
    const u = t[k]! * sx, v = t[k + 1]! * sy;
    const edge = t[k + 4]!, shade = 1 - t[k + 5]! * focus;
    // The incoming side carries the rail past the cap. The far tip stays round.
    const side = ramp((Math.abs(u) - 8) / 14);
    const reach = side * focus * ramp((6.3 - offset * clamp(u / 14, -1, 1)) / 6);
    const blur = 1 / (softnessWidth + 3.4 * reach + 2.3 * edge);
    const px = Math.max(0, Math.abs(u + offset - t[k + 2]! * reach) - span);
    const py = v - t[k + 3]! * reach;
    const distance = radius - Math.sqrt(px * px + py * py);
    const split = (edge + reach * .58) * dispersion * clamp(u * v / 160, -1, 1);
    const center = ramp(.5 + distance * blur);
    for (let c = 0; c < 3; c++) {
      const weight = split && c !== 1 ? ramp(.5 + (distance + (1 - c) * split) * blur) : center;
      const channel = ink[c]!, bg = paper[c]! * shade;
      const transmitted = bg + (channel - bg) * weight;
      const spec = t[k + 6 + c]! * focus;
      const reflected = reflection[c]!;
      const halo = t[k + 9 + c]! * tint;
      output[i++] = transmitted + (reflected - transmitted) * spec + (channel + ambient - transmitted) * halo;
    }
    output[i++] = 255;
  }
  p.ctx.putImageData(pixels, 0, 0);
  p.cursor = 0;
  return true;
}

// Attach once per gesture. Removing the node on every partial raster
// invalidates ancestor selectors throughout the gallery. Keep the CSS
// rail visible and the previous pixels hidden until the next full frame.
function present(bend: HTMLElement, canvas: HTMLCanvasElement, ready: boolean) {
  bend.toggleAttribute('data-projected', ready);
  if (ready && !canvas.parentNode) bend.append(canvas);
  canvas.style.display = ready ? '' : 'none';
}

// A 3x image can require many small slices. Nested timers are clamped,
// so prefer a browser task boundary that doesn't add a delay per slice.
// Only the latest pose may resume after a yield.
function rasterTasks() {
  let timer = 0, current: (() => void) | undefined;
  return (next?: () => void) => {
    clearTimeout(timer);
    timer = 0;
    current = next;
    if (!next) return;
    if (window.scheduler && 'yield' in window.scheduler) {
      void window.scheduler.yield().then(() => { if (current === next) next(); });
    } else timer = setTimeout(next);
  };
}

// When the spring rests, finish the private raster in short tasks. Do not
// wait a full display interval or repaint the shell for each slice. A new
// pose, palette, context loss or release supersedes the remaining work.
// Ignore unrelated ancestor mutations so a stationary hold stays asleep
// and pending slices keep their progress when resolved colors still match.
export function switchProjection(thumb: HTMLElement, signal: AbortSignal, request: () => void) {
  const bend = thumb.querySelector<HTMLElement>('.vq-adjust-bend')!;
  let p: Projection | undefined;
  let skipped = false, dirty = false;
  const schedule = rasterTasks();
  let lastX = -1, lastW: number, lastH: number, lastFill: number, lastFocus: number;
  function release() {
    if (!p && !skipped) return;
    schedule();
    if (p) {
      present(bend, p.canvas, false);
      p.canvas.remove();
      p.canvas.width = p.canvas.height = 0;
      p = undefined;
    }
    skipped = false;
    observer.disconnect();
  }
  const observer = new MutationObserver(() => { dirty = true; request(); });
  signal.addEventListener('abort', release, { once: true });
  return (active: boolean, focus: number) => {
    if (!active || document.documentElement.dataset.tier !== 'L1' || !glassAllowed()) return release();
    if (skipped) return;
    if (!p) {
      const map = cachedField();
      if (!map) return void request();
      if (focus <= 0) return;
      p = create(bend, map);
      if (!p) { skipped = true; return; }
      lastX = -1;
      p.canvas.addEventListener('contextlost', release, { once: true });
      for (let el = thumb.closest('[data-adjust]'); el; el = el.parentElement)
        observer.observe(el, { attributes: true });
      return void request(); // Give canvas allocation its own slice.
    }
    if (dirty) {
      const colors = readRail(bend);
      if (!colors) return release();
      dirty = p.key !== colors.key;
      if (dirty) Object.assign(p, colors);
    }
    return project;
  };
  function project(x: number, width: number, height: number, fill: number, focus: number, settled?: boolean): boolean | undefined {
    schedule();
    if (!p) return;
    if (dirty || Math.abs(x - lastX) >= .001 || Math.abs(width - lastW) >= .002
      || Math.abs(height - lastH) >= .002 || Math.abs(fill - lastFill) >= .002
      || Math.abs(focus - lastFocus) >= .003) {
      p.cursor = 0; dirty = false;
      lastX = x; lastW = width; lastH = height;
      lastFill = fill; lastFocus = focus;
    } else if (!p.cursor && p.canvas.parentNode) return true;
    const ready = draw(p, lastX, lastW / rail.width, lastH / rail.height, lastFill, lastFocus);
    present(bend, p.canvas, ready);
    if (!ready && settled) schedule(() => !dirty && project(lastX, lastW, lastH, lastFill, lastFocus, true));
    else if (!ready) request();
    return ready;
  }
}
