// Media queries are created lazily so importing the library remains safe during SSR.
const reduceQuery = '(prefers-reduced-motion: reduce)'
function queries() {
  return {
    reduce: matchMedia(reduceQuery),
    solid: matchMedia('(prefers-reduced-transparency: reduce)'),
    contrast: matchMedia('(prefers-contrast: more)'),
    forced: matchMedia('(forced-colors: active)'),
    dark: matchMedia('(prefers-color-scheme: dark)')
  }
}
let system: ReturnType<typeof queries> | undefined
export const preferences = () => system ||= queries()

// Reading a live MediaQueryList during style recalculation may consume
// its pending change. Keep the event sources separate from synchronous reads.
let events: ReturnType<typeof queries> | undefined
export function watchSystem(listener: () => void, signal?: AbortSignal) {
  const channels = Object.values(events ||= queries())
  for (const query of channels) query.addEventListener('change',listener,signal ? {signal} : undefined)
  return () => {
    for (const query of channels) query.removeEventListener('change',listener)
  }
}

// WebKit can report the new media policy before updating a previously
// registered MediaQueryList. Resolve at gesture boundaries, never per frame.
export function reduced(fresh = false) {
  return document.documentElement.dataset.motion === 'reduce' ||
    (fresh ? matchMedia(reduceQuery) : preferences().reduce).matches
}

export function motionAllowed(fade = false, fresh = false) {
  const { tier } = document.documentElement.dataset
  return !document.hidden && !reduced(fresh) && (tier === 'L1' || tier === 'L2' || fade && tier === 'L0')
}

export function glassAllowed(fade = false) {
  const { solid, contrast } = document.documentElement.dataset
  const flags = preferences()
  return motionAllowed(fade) && solid !== 'true' && contrast !== 'true' &&
    !flags.forced.matches && !flags.contrast.matches && !flags.solid.matches
}

// One observer for all active surfaces. Subscribe only for the lifetime of a binding or transition.
const subscribers = new Set<() => void>()
let observer: MutationObserver
let stopSystem: () => void
function notify() {
  for (const update of [...subscribers]) if (subscribers.has(update)) update()
}
export function watchPreferences(update: () => void, signal?: AbortSignal) {
  if (!subscribers.size) {
    observer = new MutationObserver(notify)
    observer.observe(document.documentElement, { attributeFilter: ['data-tier','data-motion','data-solid','data-contrast'] })
    document.addEventListener('visibilitychange', notify)
    stopSystem = watchSystem(notify)
  }
  subscribers.add(update)
  function stop() {
    if (!subscribers.delete(update) || subscribers.size) return
    observer.disconnect()
    document.removeEventListener('visibilitychange', notify)
    stopSystem()
  }
  if (!signal) return stop
  if (signal.aborted) stop()
  else signal.addEventListener('abort',stop,{once:true})
  return () => {
    signal.removeEventListener('abort', stop)
    stop()
  }
}

export function watchMotion(animation: Animation) {
  const stop = watchPreferences(() => { if (animation.playState !== 'idle' && !motionAllowed()) animation.finish() })
  void animation.finished.then(stop, stop)
}

// The standalone dock and player follow the system. A product can provide its own theme.
export function systemAppearance(signal: AbortSignal, theme?: string | null) {
  const flags = preferences()
  let limited = false
  const apply = () => {
    const root = document.documentElement.dataset
    root.theme = theme === 'light' || theme === 'dark' ? theme : flags.dark.matches ? 'dark' : 'light'
    root.motion = flags.reduce.matches ? 'reduce' : 'full'
    root.solid = String(flags.solid.matches)
    root.contrast = String(flags.contrast.matches || flags.forced.matches)
    root.tier = limited || flags.reduce.matches || flags.solid.matches || root.contrast === 'true' ? 'L0' : 'L1'
  }
  watchSystem(apply,signal)
  apply()
  return () => { limited = true; apply() }
}

/** Share subscription lifetime across a group of animations, including reversals. */
export function interruption(settle: () => void, allowed = motionAllowed) {
  let stop: (() => void) | undefined
  return {
    start() { stop ||= watchPreferences(() => { if (!allowed()) settle() }) },
    disconnect() { if (stop) stop(); stop = undefined }
  }
}
