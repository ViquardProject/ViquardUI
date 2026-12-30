export function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value))
}

export function segmentStrain(speed: number) {
  return .035 * Math.min(1, Math.abs(speed) / 360)
}

export function strainFor(speed: number, segment: boolean) {
  if (segment) return segmentStrain(speed)
  const energy = Math.min(Math.abs(speed) / 720, 1)
  return energy * (.19 - .34 * energy)
}
