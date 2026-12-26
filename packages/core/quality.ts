export interface FrameLimits {
  windowFrames: number
  lateRatio: number
  lateCount: number
  emergencyPeriods: number
}

// Estimate cadence from active callbacks only. Ignore coarse timers and missed frames.
// Only tighten the estimate when a consistent cadence dominates the window.
export function framePeriod(samples: readonly number[]) {
  const valid = samples.filter(ms => ms >= 5 && ms < 20).sort((a,b) => a-b)
  const period = valid[Math.floor(valid.length / 2)]
  if (!period || valid.length < 6 ||
      valid.filter(ms => Math.abs(ms - period) < period * .08).length < valid.length * .75) return 1000 / 60
  // A 16 ms quantized tick on a 60 Hz display is not evidence of a
  // faster refresh rate. Do not turn a 49 ms interval into three frames.
  return period >= 16 ? 1000 / 60 : period
}

// Only compare consecutive intervals of actual work. The lab never promotes
// the result automatically, since presentation and thermal data are absent.
export class Pressure {
  private cursor = 0
  private late = 0
  private readonly history: Uint8Array
  constructor(private readonly limits: FrameLimits) {
    if (!Number.isInteger(limits.windowFrames) || limits.windowFrames < 1 ||
      limits.windowFrames > 1024 || !Number.isInteger(limits.lateCount) ||
      limits.lateCount < 1 || limits.lateCount > limits.windowFrames ||
      !Number.isFinite(limits.emergencyPeriods) || !(limits.lateRatio > 1 &&
        limits.lateRatio < limits.emergencyPeriods)) throw new RangeError('Invalid frame limits')
    this.history = new Uint8Array(limits.windowFrames)
  }

  reset() {
    this.cursor = this.late = 0
    this.history.fill(0)
  }

  sample(ms: number, period: number) {
    if (!Number.isFinite(ms) || !Number.isFinite(period) || period <= 0 || ms <= 0) {
      this.reset()
      return 'unknown'
    }
    const ratio = ms / period
    if (ratio >= this.limits.emergencyPeriods) {
      this.reset()
      return 'base'
    }
    const late = Number(ratio > this.limits.lateRatio)
    this.late += late - this.history[this.cursor]!
    this.history[this.cursor] = late
    this.cursor = (this.cursor + 1) % this.history.length
    if (this.late >= this.limits.lateCount) {
      this.reset()
      return 'lower'
    }
    return 'keep'
  }
}
