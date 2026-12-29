// Milliseconds for the independently calibrated touch and fine-pointer paths.
export const presence = {
  enter: 224, touchEnter: 320, exit: 164, touchExit: 255, sheetExit: 376,
  alertExit: 188, touchAlertExit: 318, calloutExit: 172, touchCalloutExit: 365
} as const
export const calendar = { month: 226, enter: 183, exit: 30, sheetEnter: 318, sheetExit: 250 } as const
export const picker = { enter: 55, exit: 215 } as const
export const menu = { column: 98, reveal: 109, exit: 238, touchExit: 508 } as const
export const union = { split: 298, join: 322, enter: 119, exit: 244, touchEnter: 418, touchExit: 321 } as const
export const folder = { enter: 285, exit: 295, expand: 219, touchExpand: 298 } as const
export const stack = { base: 150, distance: 245 } as const

export const adaptive = { fade: 140, exit: 100, change: 180 } as const

// Normalised displacement fits. See docs/research/glass-curves.md for the
// source frames, held-out points and the distinction between light and travel.
export const rimCurve = 'cubic-bezier(.697,0,.345,1)'
export const seatCurve = 'cubic-bezier(.264,0,.337,1)'
export const expandCurve = 'cubic-bezier(.305,.93,.716,1)'
export const morphCurve = 'cubic-bezier(.19,0,.106,1)'
export const glideCurve = 'cubic-bezier(.188,0,.14,1)'
export const revealCurve = 'cubic-bezier(.169,0,.214,1)'
export const contactCurve = 'cubic-bezier(.183,0,.316,1)'
