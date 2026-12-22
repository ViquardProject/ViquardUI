import { readRail } from '../../dom/rail.js'
import { rail } from '../../tokens/geometry.js'
import { glassAllowed } from '../../dom/preferences.js'
import { limitDetail } from '../../dom/pressure.js'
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
function prepare(map: ReturnType<typeof field>, focus: number) {
  const { w, h, table, row } = map;
  const end = focus > .27 ? h : Math.min(h, row + Math.ceil(h / 5));
  for (let j = row, k = w * row * fields; j < end; j++) {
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
      // Sample the same directional light at three different depths.
      for (let channel = -1; channel <= 1; channel++) {
        const d = depth - (channel === 0 ? .09 : channel * .119) * incidence;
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
  const ink = [0, 0, 0], reflection = [0, 0, 0];
  bend.append(canvas);
  return { ctx, canvas, pixels, table, ...colors, ink, reflection };
}
type Projection = NonNullable<ReturnType<typeof create>>;

function draw(p: Projection, x: number, sx: number, sy: number, fill: number, focus: number) {
  const { table: t, pixels, paper, ink, reflection, on, off } = p;
  const output = pixels.data, offset = (x - .5) * 23;
  const softness = 1 - focus;
  const softnessWidth = .72 + 19 * softness;
  const radius = 10.54 - 4.95 * softness;
  // Dark glass returns room light even over the neutral off rail.
  const ambient = p.dark ? 94 * (1 - fill) : 0;
  const tint = (.055 + .74 * fill + .0042 * ambient) * focus;
  const span = 18.2 - 1.18 * ramp(1 - Math.abs(offset) / 10);
  const haze = .029 * fill + .17 * softness;
  for (let c = 0; c < 3; c++) {
    const color = off[c]! + (on[c]! - off[c]!) * fill;
    ink[c] = color * (.992 - haze) + paper[c]! * haze;
    reflection[c] = p.dark ? color * fill * .88 + 65 * (1 - fill) :
      color * fill * .68 + paper[c]! * (1 - fill) * .024;
  }
  const dispersion = limitDetail() ? 0 : focus * .54;
  for (let i = 0, k = 0; i < output.length; k += fields) {
    const u = t[k]! * sx, v = t[k + 1]! * sy;
    const edge = t[k + 4]!, shade = 1 - t[k + 5]! * focus;
    // The incoming side carries the rail past the cap. The far tip stays round.
    const side = ramp((Math.abs(u) - 8) / 14);
    const reach = side * focus * ramp((6.3 - offset * clamp(u / 14, -1, 1)) / 6);
    const blur = 1 / (softnessWidth + 3.4 * reach + 2.3 * edge);
    const px = Math.max(0, Math.abs(u + offset - t[k + 2]! * reach) - span);
    const py = v - t[k + 3]! * reach;
    const distance = radius - Math.sqrt(px * px + py * py);
    const split = dispersion && (edge + reach * .58) * dispersion * clamp(u * v / 160, -1, 1);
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
}

export function switchProjection(thumb: HTMLElement, signal: AbortSignal, request: () => void) {
  const bend = thumb.querySelector<HTMLElement>('.vq-adjust-bend')!;
  let p: Projection | undefined;
  let skipped = false, dirty = false;
  let lastX = -1, lastW = 0, lastH = 0, lastFill = 0, lastFocus = 0;
  function release() {
    if (p) {
      p.canvas.remove();
      p.canvas.width = p.canvas.height = 0;
      delete bend.dataset.projected;
      p = undefined;
    }
    skipped = false;
    observer.disconnect();
  }
  // Coalesce changes to the inherited palette on the existing motion clock.
  const observer = new MutationObserver(() => { dirty = true; request(); });
  signal.addEventListener('abort', release, { once: true });
  return (active: boolean, x: number, width: number, height: number, fill: number, focus: number) => {
    if (!active || document.documentElement.dataset.tier !== 'L1' || !glassAllowed()) {
      if (p || skipped) release();
      return;
    }
    if (skipped) return;
    if (!p) {
      const density = window.devicePixelRatio > 2 ? 3 : 2;
      if (lookup?.w !== 58 * density) lookup = field(density);
      if (lookup.row < lookup.h) prepare(lookup, focus);
      if (lookup.row < lookup.h || focus <= 0) return;
      p = create(bend, lookup);
      if (!p) { skipped = true; return; }
      bend.dataset.projected = '';
      p.canvas.addEventListener('contextlost', release, { once: true });
      for (let el = thumb.closest('[data-adjust]'); el; el = el.parentElement) {
        observer.observe(el, { attributes: true });
      }
    } else if (dirty) {
      const colors = readRail(bend);
      if (!colors) return release();
      Object.assign(p, colors);
    } else if (Math.abs(x - lastX) < .001 && Math.abs(width - lastW) < .002
      && Math.abs(height - lastH) < .002 && Math.abs(fill - lastFill) < .002
      && Math.abs(focus - lastFocus) < .003) return true;
    draw(p, x, width / rail.width, height / rail.height, fill, focus);
    dirty = false;
    lastX = x;
    lastW = width;
    lastH = height;
    lastFill = fill;
    lastFocus = focus;
    return true;
  };
}
