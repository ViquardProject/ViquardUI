export function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value))
}

export function strainFor(speed: number, segment: boolean) {
  const energy = Math.min(Math.abs(speed) / 720, 1)
  return segment ? .035 * Math.min(1, energy * 2) : energy * (.19 - .34 * energy)
}
