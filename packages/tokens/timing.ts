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
