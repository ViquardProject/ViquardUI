/** CSS 像素。传入钳制过回弹的滚动位置，换向时保留微小抖动的累计。 */
export class ScrollDensity {
  private origin = 0
  private edge = 0
  private sign = 1
  private compact = false

  reset(position: number, compact: boolean): boolean {
    this.origin = this.edge = Number.isFinite(position) ? position : 0
    this.sign = compact ? -1 : 1
    this.compact = compact
    return compact
  }

  update(position: number, max: number, locked: boolean, reduced: boolean): boolean {
    if (!Number.isFinite(position) || !Number.isFinite(max)) return this.compact
    const y = Math.max(0, Math.min(position, max))
    if (reduced || y <= 8) return this.reset(y, false)
    if (locked) return this.reset(y, this.compact)
    const travel = (y - this.edge) * this.sign
    if (travel < -3) {
      this.origin = this.edge
      this.sign *= -1
    } else if (travel <= 0) return this.compact
    this.edge = y
    if (!this.compact && y >= 48 && y - this.origin >= 32) return this.reset(y, true)
    if (this.compact && this.origin - y >= 16) return this.reset(y, false)
    return this.compact
  }
}

/** 高度以 CSS px 表示，向下的速度以 CSS px/ms 表示。没有隐式关闭锚点。 */
export function expandSheet(height: number, available: number, velocity: number): boolean {
  if (!(available > 0) || !Number.isFinite(available) || !Number.isFinite(height)) return false
  const projected = Number.isFinite(velocity) ? velocity * 120 : 0
  const bound = 0.2 * available
  return height - Math.min(bound, Math.max(-bound, projected)) >= 0.75 * available
}
