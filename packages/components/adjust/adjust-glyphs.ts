import { localPixels } from '../../tokens/budget.js'
import { watchPreferences, glassAllowed as permitted } from '../../dom/preferences.js'
// 只重排分段控件自己声明的单行字形。外部节点、输入值与宿主图像不进入字稿。
interface Sheet {
  source: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  density: number;
  trackHeight: number;
  occupied: Uint8Array;
  bent?: boolean;
  red: HTMLCanvasElement;
  blue: HTMLCanvasElement;
}
interface LensShape {
  x: number;
  size: number;
  stretch: number;
  height: number;
  strength: number;
}

function channel(source: HTMLCanvasElement, color: string) {
  const layer = document.createElement('canvas');
  layer.width = source.width;
  layer.height = source.height;
  const pen = layer.getContext('2d');
  if (pen) {
    pen.drawImage(source, 0, 0);
    pen.globalCompositeOperation = 'source-in';
    pen.fillStyle = color;
    pen.fillRect(0, 0, layer.width, layer.height);
  }
  return layer;
}

function lettering(host: HTMLElement, width: number, height: number): Sheet | undefined {
  const density = Math.min(Math.sqrt((localPixels.glyph - 100) / (width * height)), window.devicePixelRatio > 2 ? 2.25 : Math.max(1.5, window.devicePixelRatio || 1));
  if (density < 1.5) return;
  const w = Math.round(width * density), h = Math.round(height * density);
  if (w * h > localPixels.glyph || w < 1 || h < 1) return;
  const captions = host.querySelectorAll<HTMLElement>('.vq-adjust-slot > span');
  if (!captions.length || captions.length > 12) return;
  const source = document.createElement('canvas');
  source.width = w;
  source.height = h;
  const ink = source.getContext('2d');
  if (!ink) return;
  const origin = host.getBoundingClientRect();
  const trackHeight = host.querySelector('.vq-adjust-slide')!.getBoundingClientRect().height;
  const occupied = new Uint8Array(w);
  const base = getComputedStyle(host);
  ink.scale(density, density);
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  for (const node of captions) {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    const text = node.textContent ?? '';
    if (node.childElementCount || !text || text.length > 96 || box.height > parseFloat(style.lineHeight) + 1) return;
    ink.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    ink.direction = style.direction === 'rtl' ? 'rtl' : 'ltr';
    const metrics = ink.measureText(text);
    if (Math.abs(metrics.width - box.width) > 2) return;
    const center = box.left - origin.left + box.width / 2;
    // Account for overhang and bilinear filtering without reading back the canvas.
    const start = center - Math.max(metrics.width / 2, metrics.actualBoundingBoxLeft) - 2;
    const end = center + Math.max(metrics.width / 2, metrics.actualBoundingBoxRight) + 2;
    if (!Number.isFinite(start + end)) occupied.fill(1);
    else occupied.fill(1, Math.max(0, Math.floor(start * density)), Math.ceil(end * density));
    ink.fillStyle = base.color;
    ink.globalAlpha = Number(style.opacity);
    ink.fillText(text, center, box.top - origin.top + box.height / 2);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.className = 'vq-adjust-glyphs';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  return context ? { context, source, density, occupied, trackHeight,
    red: channel(source, '#ff653e'), blue: channel(source, '#209fff') } : undefined;
}

function capsule(c: CanvasRenderingContext2D, x: number, y: number, half: number, radius: number) {
  c.beginPath();
  c.arc(x - half + radius, y, radius, Math.PI / 2, Math.PI * 1.5);
  c.arc(x + half - radius, y, radius, -Math.PI / 2, Math.PI / 2);
  c.closePath();
  c.clip();
}

// Both displacement and slope vanish where the glass meets the original
// text. A nonzero offset at that seam cuts through strokes during a drag.
const arcWidth = .58;

function edgeBend(x: number, half: number, r: number) {
  const u = Math.max(0, Math.min(1, 1 - (half - Math.abs(x)) / (r * arcWidth)));
  const arc = 4 * u * (1 - u);
  return arc * arc;
}

// Split the two grazing samples in the outer arc only. The central copy
// stays sharp. No repeated line of glyphs above or below the label.
function refract(sheet: Sheet, x: number, w: number, left: number, right: number, strength: number) {
  const { context: c, source, density } = sheet;
  const height = source.height;
  const h = height * (1 + .14 * strength);
  const y = (height - h) * .5;
  const sw = right - left;
  if (strength > .05) {
    const split = .52 * density * strength;
    c.globalAlpha = .38 * strength;
    c.drawImage(sheet.red, left, 0, sw, height, x, y - split, w, h);
    c.drawImage(sheet.blue, left, 0, sw, height, x, y + split, w, h);
    c.globalAlpha = 1;
  }
  c.drawImage(source, left, 0, sw, height, x, y, w, h);
}

function stamp(sheet: Sheet, shape: LensShape) {
  const { context: c, source, density } = sheet;
  const { width, height } = source;
  const { size, strength } = shape;
  const center = (shape.x + size / 2) * density;
  const half = (size - 4) * shape.stretch * density / 2;
  const r = Math.min(half, sheet.trackHeight * density * shape.height / 2);
  const y = height / 2;
  const from = Math.floor(center - half);
  const to = Math.ceil(center + half);
  // 中间保留原字稿。每端最多 24 个采样条，成本不随标签长度增加。
  const band = Math.min(Math.floor(half), Math.ceil(r * arcWidth) + 1);
  const ink = (start: number, end = start + band) =>
    sheet.occupied.subarray(Math.max(0, start), Math.max(0, end)).includes(1);
  const leftCap = ink(from), rightCap = ink(to - band);
  if (!leftCap && !rightCap && sheet.bent === false) return;
  sheet.bent = leftCap || rightCap;
  c.clearRect(0, 0, width, height);
  c.drawImage(source, 0, 0);
  if (!sheet.bent) return;
  c.save();
  capsule(c, center, y, half, r);
  const step = Math.max(1, Math.ceil(band / 24));
  function sample(pixel: number) {
    const delta = pixel - center;
    // The derivative of the quartic peaks below 3.1. At .075 / .58
    // the source interval stays positive, including at subpixel offsets.
    const bend = Math.sign(delta) * r * .075 * edgeBend(delta, half, r);
    return pixel - strength * bend;
  }
  function paintArc(start: number) {
    const end = start + band;
    c.clearRect(start, 0, band, height);
    let left = sample(start);
    for (let x = start; x < end; x += step) {
      const stop = Math.min(end, x + step);
      const arc = edgeBend((x + stop) / 2 - center, half, r);
      const right = sample(stop);
      // The source bounds already include the overhang and sampling margin.
      if (ink(left, Math.ceil(right))) refract(sheet, x, stop - x, left, right, arc * strength);
      left = right;
    }
  }
  if (leftCap) paintArc(from);
  if (rightCap) paintArc(to - band);
  c.restore();
}

export function glyphLens(host: HTMLElement, signal: AbortSignal) {
  let sheet: Sheet | undefined;
  let moved = true;
  const shape: LensShape = { x: 0, size: 0, stretch: 1, height: 1, strength: 0 };
  function release() {
    if (!sheet) return;
    const { context, source, red, blue } = sheet;
    sheet = undefined;
    delete host.dataset.glyphs;
    context.canvas.remove();
    context.canvas.width = source.width = red.width = blue.width = 0;
    preferences.disconnect();
  }
  const preferences = new MutationObserver(release);
  watchPreferences(() => { if (!permitted()) release() }, signal)
  signal.addEventListener('abort', release, { once: true });
  function begin(remeasure = false) {
    if (sheet && !remeasure) return;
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
    if (settled) return release();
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
