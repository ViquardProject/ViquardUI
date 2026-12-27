import { limitDetail } from '../../dom/pressure.js'
import { localPixels } from '../../tokens/budget.js'
import { watchPreferences, glassAllowed as permitted } from '../../dom/preferences.js'
// 只重排分段控件自己声明的单行字形。外部节点、输入值与宿主图像不进入字稿。
type Sheet = NonNullable<ReturnType<typeof lettering>>;
interface LensShape {
  x: number;
  size: number;
  stretch: number;
  height: number;
  strength: number;
}

function lettering(host: HTMLElement, width: number, height: number) {
  const density = Math.min(Math.sqrt((localPixels.glyph - 100) / (width * height)), window.devicePixelRatio > 2 ? 2.25 : Math.max(1.5, window.devicePixelRatio || 1));
  if (density < 1.5) return;
  const w = Math.round(width * density), h = Math.round(height * density);
  if (w * h > localPixels.glyph || w < 1 || h < 1) return;
  const captions = host.querySelectorAll<HTMLElement>('.vq-adjust-slot > span');
  if (!captions.length || captions.length > 12) return;
  const source = document.createElement('canvas');
  source.width = w;
  source.height = h;
  const ink = source.getContext('2d', { willReadFrequently: true });
  if (!ink) return;
  const origin = host.getBoundingClientRect();
  const base = getComputedStyle(host);
  ink.scale(density, density);
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  for (const node of captions) {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    const text = node.textContent || '';
    if (node.childElementCount || !text || text.length > 96 || box.height > parseFloat(style.lineHeight) + 1) return;
    ink.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    ink.direction = style.direction === 'rtl' ? 'rtl' : 'ltr';
    const metrics = ink.measureText(text);
    if (Math.abs(metrics.width - box.width) > 2) return;
    const center = box.left - origin.left + box.width / 2;
    ink.fillStyle = base.color;
    ink.globalAlpha = Number(style.opacity);
    ink.fillText(text, center, box.top - origin.top + box.height / 2);
  }
  source.className = 'vq-adjust-glyphs';
  source.setAttribute('aria-hidden', 'true');
  // Read this locally painted CPU sheet once. Keep it immutable across
  // frames so successive passes can never magnify a previous pass.
  try {
    const src = ink.getImageData(0, 0, w, h).data;
    for (let i = 0; i < src.length; i += 4) {
      if (src[i + 3]! > 160) return { context: ink, src, target: ink.createImageData(w, h), density, color: i };
    }
  } catch { return undefined; }
  return undefined;
}

// Only a small strip at either end carries a curved image. Trace through
// the actual alpha field, preserving the original hue at normal incidence.
function stamp({ context, src, target, density, color }: Sheet, shape: LensShape) {
  const { width, height, data } = target;
  const { size, strength } = shape;
  const center = (shape.x + size / 2) * density;
  // CSS rounds before applying scale. Trace in that ellipse, including
  // the part above and below the glyph sheet during lift.
  const half = (size - 4) * shape.stretch * density / 2;
  const rx = Math.min(half, (height / 2 - 6 * density) * shape.stretch);
  const ry = rx * shape.height / shape.stretch;
  const paper = src[color]! < 128 ? 235 : 52;
  const disperse = limitDetail() ? 0 : .39 * density * strength;
  data.set(src);
  function sample(x: number, y: number) {
    if (x < .5 || x >= width - .5 || y < .5 || y >= height - .5) return 0;
    const i = Math.floor(x - .5), j = Math.floor(y - .5);
    const a = x - .5 - i, b = y - .5 - j;
    const k = (j * width + i) * 4 + 3, l = k + width * 4;
    return (1-b) * ((1-a)*src[k]! + a*src[k+4]!) + b * ((1-a)*src[l]! + a*src[l+4]!);
  }
  function arc(start: number) {
    const end = Math.min(width, start + .64 * rx);
    for (let i = Math.max(0, Math.floor(start)); i < end; i++) {
      const x = i + .5, dx = x - center;
      const px = Math.sign(dx) * (Math.abs(dx) - half + rx) / rx;
      for (let j = 0; j < height; j++) {
        const y = j + .5, py = (y - height / 2) / ry;
        const d = Math.sqrt(px * px + py * py);
        if (d > 1 || d < .36) continue;
        // The finite footprint at the lip must meet the unwarped label.
        // A hard jump here clips a whole stroke as it crosses the cap.
        const u = (d - .36) / .64;
        const rim = Math.min(1, (1 - d) * 9);
        const weight = strength * rim * rim * (3 - 2 * rim);
        const m = 1.42 * u * u, eta = 1 / 1.49;
        const ct = Math.sqrt(1 + (1 - eta * eta) * m * m);
        const travel = weight * .51 * m * (ct - eta) / (ct + eta * m * m);
        const nx = px / d, ny = py / d;
        const split = disperse * u * rim;
        const qx = x - nx * rx * travel, qy = y - ny * ry * travel;
        const f = m > 1 ? weight * .07 : 0;
        const returned = f && f * sample(x + nx * rx * m / (m*m-1), y + ny * ry * m / (m*m-1));
        const red = returned + (1-f) * sample(qx + nx * split, qy + ny * split);
        const green = returned + (1-f) * sample(qx, qy);
        const blue = returned + (1-f) * sample(qx - nx * split, qy - ny * split);
        const a = Math.max(red, green, blue), k = (j * width + i) * 4;
        data[k + 3] = a;
        if (!a) continue;
        data[k] = paper + (src[color]! - paper) * red / a;
        data[k + 1] = paper + (src[color + 1]! - paper) * green / a;
        data[k + 2] = paper + (src[color + 2]! - paper) * blue / a;
      }
    }
  }
  arc(center - half);
  arc(center + half - .64 * rx);
  context.putImageData(target, 0, 0);
}

export function glyphLens(host: HTMLElement, signal: AbortSignal) {
  let sheet: Sheet | undefined;
  let moved = true;
  const shape: LensShape = { x: 0, size: 0, stretch: 1, height: 1, strength: 0 };
  function release() {
    if (!sheet) return;
    const { context } = sheet;
    sheet = undefined;
    delete host.dataset.glyphs;
    context.canvas.remove();
    context.canvas.width = 0;
    preferences.disconnect();
  }
  const preferences = new MutationObserver(release);
  watchPreferences(() => { if (!permitted()) release() }, signal)
  signal.addEventListener('abort', release, { once: true });
  function begin() {
    release();
    if (!permitted() || signal.aborted) return;
    const { width, height } = host.getBoundingClientRect();
    sheet = lettering(host, width, height);
    if (!sheet) return;
    moved = true;
    sheet.context.canvas.addEventListener('contextlost', release, { once: true });
    preferences.observe(document.documentElement, {
      attributes: true, attributeFilter: ['data-theme', 'data-accent'],
    });
  }
  function position(x: number, size: number) {
    if (x !== shape.x || size !== shape.size) moved = true;
    shape.x = x;
    shape.size = size;
  }
  function paint(strength: number, stretch: number, height: number, settled: boolean) {
    if (settled || (strength < .01 && sheet && sheet.context.canvas.parentElement)) return release();
    if (!sheet || strength < 0.01 || !shape.size) return;
    if (signal.aborted || !permitted()) return release();
    if (!moved && Math.abs(shape.strength - strength) < 0.003
      && Math.abs(shape.stretch - stretch) * shape.size < 0.15 && Math.abs(shape.height - height) < 0.003) return;
    shape.strength = strength;
    shape.stretch = stretch;
    shape.height = height;
    stamp(sheet, shape);
    moved = false;
    if (!sheet.context.canvas.parentElement) {
      host.append(sheet.context.canvas);
      host.dataset.glyphs = 'true';
    }
  }
  return { begin, position, paint, release };
}
