// 在 CSS 像素空间取样。起点可以在右边，保留点击把手的偏移量。
export function dragPercent(
  initial: number, start: number, end: number, length: number, min: number, max: number,
): number {
  if (!length || min > max || ![initial, start, end, length, min, max].every(Number.isFinite)) {
    return initial
  }
  const value = initial + (end - start) * 100 / length
  return Math.max(min, Math.min(max, Math.round(value)))
}

// 行中心须按视口内的纵坐标升序提供。目标索引为移动后的位置。
export function dropIndex(centers: readonly number[], y: number, origin: number): number {
  if (!Number.isFinite(y) || !centers.every(Number.isFinite) || centers[origin] === undefined) {
    return origin
  }
  let index = origin
  for (let i = 0; i < centers.length; i++) {
    const center = centers[i]
    if (center === undefined) continue
    if (i < origin && y < center) return i
    if (i > origin && y > center) index = i
  }
  return index
}

// 输入来自 datetime-local 的规范值。省略的秒按零处理，不经过时区或夏令时换算。
function parts(input: string) {
  const match = /^(\d{4,})-(\d\d)-(\d\d)T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d(?:\.\d{1,3})?))?$/.exec(input)
  if (!match) return
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3])
  if (year < 1 || !Number.isSafeInteger(year)) return
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const limit = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  if (!limit || day < 1 || day > limit) return
  return [year, month, day, Number(match[4]), Number(match[5]), Number(match[6] ?? 0)]
}

export function orderedLocalTimes(start: string, end: string): boolean {
  const a = parts(start)
  const b = parts(end)
  if (!a || !b) return false
  for (let i = 0; i < a.length; i++) {
    const left = a[i]
    const right = b[i]
    if (left === undefined || right === undefined) return false
    if (left !== right) return left < right
  }
  return true
}
