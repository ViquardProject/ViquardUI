import { cancelFrame, observeLayout, requestFrame } from '../../packages/dom/scheduler.js'

// Measure before changing any style. Fonts, filters or column widths may
// have changed since the previous gesture, so never reuse its heights.
function holdDistantSections(sections: HTMLElement[], owner: Element) {
  const edge = window.innerHeight + 320
  const boxes = sections.map(section => section.getBoundingClientRect())
  return sections.filter((section, index) => {
    const box = boxes[index]!
    if (!box.height || (box.bottom >= -320 && box.top <= edge) || section.contains(owner)) return false
    section.style.setProperty('--lab-distant-size', box.height + 'px')
    section.setAttribute('data-distant', '')
    return true
  })
}

// The heading can move onto its own line at large text sizes. Reserve
// its actual height for anchors and the settings panel. Neither property
// affects the measured toolbar, including when search takes over the row.
function toolbarInset(main: HTMLElement, signal: AbortSignal) {
  const bar = main.querySelector<HTMLElement>('.lab-toolbar')
  const settings = main.querySelector<HTMLElement>('#lab-settings')
  if (!bar || !settings || typeof ResizeObserver === 'undefined') return
  // Updating the root during ResizeObserver delivery can invalidate the
  // active preview in WebKit. Leave these writes to the next layout frame.
  function reserve() {
    if (!bar || !settings || !bar.offsetHeight) return
    const height = bar.offsetHeight + 'px'
    if (document.documentElement.style.scrollPaddingBlockStart === height) return
    document.documentElement.style.scrollPaddingBlockStart = height
    settings.style.setProperty('--lab-scroll-top', height)
  }
  reserve()
  observeLayout(signal,reserve,bar)
  signal.addEventListener('abort', () => {
    document.documentElement.style.removeProperty('scroll-padding-block-start')
    settings.style.removeProperty('--lab-scroll-top')
  }, { once:true })
}

// Keep normal layout for scrolling, text access, keyboard focus and the
// very first press after a long jump. Only a captured drag has a stable
// target and a stationary viewport. Never skip the visible glass.
export function galleryViewport(main: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  toolbarInset(main,signal)
  if (!CSS.supports('contain-intrinsic-block-size', '1px')) return
  const sections = [...main.querySelectorAll<HTMLElement>('.lab-section')]
  let distant: HTMLElement[] = []
  let frame = 0
  let captured: Element | undefined
  let stage: Element | null = null
  function restore() {
    if (!captured) return
    window.removeEventListener('pointerup', restore)
    window.removeEventListener('pointerup', restore, true)
    captured = undefined
    stage?.removeAttribute('data-lab-drag')
    stage = null
    cancelFrame(frame)
    frame = 0
    for (const section of distant) {
      section.removeAttribute('data-distant')
      section.style.removeProperty('--lab-distant-size')
    }
    distant = []
  }
  function capture(event: PointerEvent) {
    const owner = event.target
    if (!(owner instanceof Element) || !event.isPrimary ||
        !owner.closest('[data-adjust],.vq-nav-rail') || !owner.closest('.lab-section')) return
    restore()
    captured = owner
    frame = requestFrame(() => {
      frame = 0
      if (!owner.hasPointerCapture(event.pointerId)) return
      distant = holdDistantSections(sections, owner)
      stage = owner.closest('.lab-stage')
      stage?.setAttribute('data-lab-drag', '')
    })
    // A segment hands focus to another radio in its pointerup handler.
    // Rejoin layout before focus forces each skipped section to unlock.
    // The dock still needs its final measurements before we restore.
    const segments = !!owner.closest('[data-adjust="segments"]')
    window.addEventListener('pointerup', restore, { signal, once:true, passive:true, capture:segments })
  }
  main.addEventListener('gotpointercapture', capture, { signal, capture:true })
  for (const type of ['pointerdown','pointercancel','keydown','scroll','resize','pagehide']) {
    window.addEventListener(type, restore, { signal, capture:true, passive:true })
  }
  window.addEventListener('lostpointercapture', event => {
    if (event.target === captured || event.target === document) restore()
  }, { signal, capture:true })
  window.addEventListener('blur', restore, { signal })
  document.addEventListener('visibilitychange', restore, { signal })
  document.fonts?.addEventListener('loadingdone', restore, { signal })
  signal.addEventListener('abort', restore, { once:true })
}
