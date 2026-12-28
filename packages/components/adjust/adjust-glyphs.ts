import { localPixels } from '../../tokens/budget.js'
import { glassAllowed as permitted } from '../../dom/preferences.js'
// 只重排分段控件自己声明的单行字形。外部节点、输入值与宿主图像不进入字稿。
type Sheet = NonNullable<ReturnType<typeof lettering>>;

function lettering(host: HTMLElement) {
  const { width, height, left, top } = host.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const density = Math.min(Math.sqrt((localPixels.glyph - 100) / (width * height)), ratio > 2 ? 2.25 : Math.max(1.5, ratio));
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
  ink.fillStyle = getComputedStyle(host).color;
  ink.scale(density, density);
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  for (const node of captions) {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    const text = node.textContent;
    if (node.childElementCount || !text || text.length > 96 || box.height > parseFloat(style.lineHeight) + 1) return;
    ink.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    ink.direction = style.direction as CanvasDirection;
    const metrics = ink.measureText(text);
    if (Math.abs(metrics.width - box.width) > 2) return;
    const center = box.left - left + box.width / 2;
    ink.globalAlpha = Number(style.opacity);
    ink.fillText(text, center, box.top - top + box.height / 2);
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
// CSS rounds before scaling. Trace the ellipse past the sheet on lift,
// tapering the lip smoothly and limiting dispersion to .22 CSS px.
// Opposite rows have identical ray lengths and opposite vertical normals.
// Share the geometry, but sample both rows independently (including reflections).
function stamp({ context, src, target, density, color }: Sheet, offset: number, size: number,
  strength: number, stretch: number, rise: number) {
  const { width, height, data } = target;
  const center = (offset + size / 2) * density;
  const half = (size - 4) * stretch * density / 2;
  const rx = Math.min(half, (height / 2 - 6 * density) * stretch);
  const ry = rx * rise / stretch;
  const paper = src[color]! < 128 ? 235 : 52;
  const disperse = .26 * density * strength;
  data.set(src);
  function sample(x: number, y: number) {
    if (x < .5 || x >= width - .5 || y < .5 || y >= height - .5) return 0;
    const i = (x - .5) | 0, j = (y - .5) | 0;
    const a = x - .5 - i, b = y - .5 - j;
    const k = (j * width + i) * 4 + 3, l = k + width * 4;
    if (!(src[k]! | src[k+4]! | src[l]! | src[l+4]!)) return 0;
    return (1-b) * ((1-a)*src[k]! + a*src[k+4]!) + b * ((1-a)*src[l]! + a*src[l+4]!);
  }
  function arc(start: number) {
    const end = Math.min(width, start + .64 * rx);
    for (let i = Math.max(0, Math.floor(start)); i < end; i++) {
      const x = i + .5, dx = x - center;
      const px = Math.sign(dx) * (Math.abs(dx) - half + rx) / rx;
      for (let row = 0; row < height / 2; row++) {
        const py = (row + .5 - height / 2) / ry;
        const d = Math.sqrt(px * px + py * py);
        if (d > 1 || d < .36) continue;
        const u = (d - .36) / .64;
        const rim = Math.min(1, (1 - d) * 9);
        const weight = strength * rim * rim * (3 - 2 * rim);
        const m = 1.42 * u * u, eta = 1 / 1.49;
        const ct = Math.sqrt(1 + (1 - eta * eta) * m * m);
        const travel = weight * .51 * m * (ct - eta) / (ct + eta * m * m);
        const nx = px / d;
        const split = disperse * u * rim;
        const qx = x - nx * rx * travel;
        const opposite = height - 1 - row;
        for (let j = row; j <= opposite; j += opposite - row || 1) {
          const y = j + .5, ny = (j === row ? py : -py) / d;
          const qy = y - ny * ry * travel;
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
  }
  arc(center - half);
  arc(center + half - .64 * rx);
  context.putImageData(target, 0, 0);
}

export function glyphLens(host: HTMLElement, signal: AbortSignal) {
  let sheet: Sheet | null | undefined;
  let x = 0, size = 0, power = 0, stretch = 1, rise = 1;
  function release() {
    if (sheet) {
      const { canvas } = sheet.context;
      delete host.dataset.glyphs;
      canvas.remove();
      canvas.width = 0;
      preferences.disconnect();
    }
    sheet = undefined;
  }
  const preferences = new MutationObserver(refresh);
  signal.addEventListener('abort', release, { once: true });
  function refresh() {
    if (!sheet) return;
    release();
    paint(power, stretch, rise, false);
  }
  // Zero lies outside the visible lift range, invalidating the cached pose.
  function position(offset: number, width: number) {
    if (offset !== x || width !== size) power = 0;
    x = offset;
    size = width;
  }
  function paint(strength: number, scale: number, height: number, settled: boolean) {
    if (settled || strength < .01 || !size || signal.aborted || !permitted()) return release();
    // Prepare the sheet only when it first becomes visible. A rejected
    // label set (null) uses native text until the next interaction.
    if (sheet === undefined) {
      sheet = lettering(host) || null;
      if (!sheet) return;
      const { canvas } = sheet.context;
      canvas.addEventListener('contextlost', release, { once: true });
      preferences.observe(document.documentElement, { attributeFilter: ['data-theme', 'data-accent'] });
      host.append(canvas);
      host.dataset.glyphs = 'true';
    } else if (!sheet || (Math.abs(power - strength) < .003
      && Math.abs(stretch - scale) * size < .15 && Math.abs(rise - height) < .003)) return;
    power = strength;
    stretch = scale;
    rise = height;
    stamp(sheet, x, size, power, stretch, rise);
  }
  return { release, refresh, position, paint };
}
