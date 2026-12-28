/** sRGB 编辑的中间值。H 以度计，S、B 以百分比计，直到写回 HEX 才量化。 */
export interface Tone { h: number, s: number, b: number }

function rgb(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new RangeError('Expected a six-digit sRGB hex color')
  const channel = (i: number) => parseInt(hex.slice(i,i+2),16) / 255
  return [channel(1),channel(3),channel(5)] as const
}

function luminance(hex: string) {
  const linear = (n: number) => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4
  const [r,g,b] = rgb(hex)
  return .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b)
}

/** 两个不透明 sRGB 色的 WCAG 对比度。按原值判断阈值，仅在显示时取舍小数。 */
export function contrastRatio(a: string, b: string) {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x,y) + .05) / (Math.min(x,y) + .05)
}

export function onAccent(hex: string) {
  return (luminance(hex) + .05) ** 2 > .0525 ? '#000000' : '#ffffff'
}

/** 无彩色没有唯一的色相。拖到灰阶再返回时，继续沿用用户最近选定的色相。 */
export function toneOf(hex: string, lastHue = 0): Tone {
  const [r,g,b] = rgb(hex)
  const peak = Math.max(r,g,b), spread = peak - Math.min(r,g,b)
  if (!spread) return { h: lastHue, s: 0, b: peak * 100 }
  const sector = peak === r ? (g-b)/spread : peak === g ? (b-r)/spread + 2 : (r-g)/spread + 4
  return { h: (sector * 60 + 360) % 360, s: spread / peak * 100, b: peak * 100 }
}

export function toHex({h,s,b}: Tone) {
  const peak = b / 100
  const delta = peak * s / 100
  function channel(phase: number) {
    const position = (h / 60 + phase) % 6
    const value = peak - delta * Math.max(0,Math.min(1,position,4-position))
    return Math.round(value * 255).toString(16).padStart(2,'0')
  }
  return '#' + channel(5) + channel(3) + channel(1)
}
