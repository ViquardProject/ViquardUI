import { cancelFrame, requestFrame } from '../../packages/dom/scheduler.js'

// Keep scroll offsets from the real layout, including translated labels and
// expanded examples. Only distant sections can skip rendering. The browser
// still owns find-in-page, focus navigation and fragment scrolling.
export function galleryViewport(main: HTMLElement, signal: AbortSignal) {
  if (!('IntersectionObserver' in window) || !('ResizeObserver' in window) ||
      !CSS.supports('contain-intrinsic-block-size', 'auto 1px')) return
  const sections = [...main.querySelectorAll<HTMLElement>('.lab-section')]
  const clear = (section: HTMLElement) => {
    section.removeAttribute('data-distant')
    section.style.removeProperty('contain-intrinsic-block-size')
  }
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const section = entry.target as HTMLElement
      const height = entry.boundingClientRect.height
      if (entry.isIntersecting || !height || section.hidden) clear(section)
      else {
        section.style.setProperty('contain-intrinsic-block-size', 'auto ' + height + 'px')
        section.setAttribute('data-distant', '')
      }
    }
  }, { rootMargin: '320px 0px' })
  // Relearn sizes after a column, rail, filter or typography change. Never
  // carry a desktop estimate to the compact layout or a different example.
  // Removing containment can change the height of main. Batch invalidations
  // outside ResizeObserver delivery, including ones from nested observers.
  let pending = 0
  function refresh() {
    if (pending || signal.aborted) return
    pending = requestFrame(() => {
      pending = 0
      visibility.disconnect()
      for (const section of sections) {
        clear(section)
        visibility.observe(section)
      }
    })
  }
  let width = -1
  const size = new ResizeObserver(([entry]) => {
    if (entry && entry.contentRect.width !== width) {
      width = entry.contentRect.width
      refresh()
    }
  })
  size.observe(main)
  const changes = new MutationObserver(records => {
    if (records.some(r => r.attributeName !== 'hidden' ||
        (r.target as Element).matches('.lab-card,.lab-section'))) refresh()
  })
  changes.observe(main, { subtree:true, attributeFilter:['data-example','data-scene','data-examples','hidden'] })
  document.fonts?.addEventListener('loadingdone', refresh, { signal })
  signal.addEventListener('abort', () => {
    cancelFrame(pending)
    changes.disconnect()
    visibility.disconnect()
    size.disconnect()
    sections.forEach(clear)
  }, { once:true })
}
