// Compact consumers do not load the optional navigation and scroll curves.
export const controlMotion = {
  press: { ms: 80, omega: 82, damping: 1 },
  lift: { ms: 120, omega: 29.5, damping: 0.605 },
  settle: { ms: 150, omega: 33, damping: 0.72 },
  select: { ms: 160, omega: 29, damping: 0.70 },
  deform: { ms: 170, omega: 36, damping: 0.57 },
  railDeform: { ms: 300, omega: 17, damping: 0.36 },
  sliderLower: { ms: 240, omega: 16.6, damping: 0.81 },
  segmentTrack: { ms: 90, omega: 48, damping: 0.89 },
  segmentTravel: { ms: 230, omega: 17.2, damping: 0.88 },
  // A quick thumb tap leaves the rail readable for about 310ms including
  // the start of the return spring. Drag releases bypass this minimum.
  tapLift: { ms: 220, omega: 29.5, damping: 0.605 },
  switchLift: { ms: 145, omega: 25.75, damping: 0.50 },
  switchLiftOn: { ms: 168, omega: 22.05, damping: 0.52 },
  switchTravel: { ms: 170, omega: 18, damping: 0.96 },
  switchTrack: { ms: 120, omega: 20.5, damping: 0.92 },
  switchFlick: { ms: 140, omega: 15, damping: 0.86 },
  switchGlide: { ms: 180, omega: 15.8, damping: 0.84 },
  switchSnap: { ms: 190, omega: 28, damping: 0.83 },
  switchDeform: { ms: 540, omega: 12.25, damping: 0.16 },
  switchLower: { ms: 230, omega: 14.65, damping: 0.76 },
  switchTint: { ms: 440, omega: 9, damping: 0.77 },
  switchFade: { ms: 285, omega: 14, damping: 0.78 },
  morph: { ms: 210, omega: 32, damping: 0.97 },
  present: { ms: 220, omega: 34, damping: 1 },
  fade: { ms: 100, omega: 0, damping: 1 },
} as const

export const motion = /* @__PURE__ */ Object.assign({},controlMotion,{
  track: { ms: 0, omega: 0, damping: 1 },
  tabTrack: { ms: 105, omega: 43, damping: 0.9 },
  tabTravel: { ms: 240, omega: 18.9, damping: 0.78 },
  tabLift: { ms: 135, omega: 31.5, damping: 0.76 },
  dockTrack: { ms: 110, omega: 39, damping: 0.88 },
  dockTravel: { ms: 210, omega: 20.5, damping: 0.96 },
  scroll: { ms: 160, omega: 38, damping: 1 },
  focus: { ms: 0, omega: 0, damping: 1 }
} as const)

// Wider rails keep the measured sweep and lower envelopes.
export const wideRail = {
  tabTrack: { ms: 75, omega: 72, damping: 0.96 },
  tabTravel: { ms: 220, omega: 22.5, damping: 0.8 },
  tabLift: { ms: 115, omega: 39, damping: 0.86 },
  tabLower: { ms: 165, omega: 31, damping: 0.94 },
  dockTrack: { ms: 80, omega: 66, damping: 0.96 },
  dockTravel: { ms: 220, omega: 19.1, damping: 0.87 },
} as const
