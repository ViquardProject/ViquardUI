import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { glassAllowed, watchPreferences } from '../../packages/dom/preferences.js'
import { available } from '../../packages/dom/surface.js'

// Price the face, never its label. A pseudo-element uses its owner's box.
// Registered prints and the ink/contrast response remain when a face cannot
// afford live diffusion. An open menu has priority over gallery decoration.
const faces = [
  '.vq-glass-source', '.vq-order', '.vq-data-list', '.vq-toolgroup', '.vq-nav-work .vq-field',
  '.vq-sf > [data-glass=panel]:not(dialog)', '.vq-collection > [data-glass=panel]',
  '.lab-stage > .vq-vf', '.lab-stage > .vq-step', '.vq-nav-route', '.vq-nav-album',
  '.vq-files', '.vq-table-frame:not(.vq-files *)', '.vq-nav-split [data-dock]',
  'th[data-vq-pin]', '.vq-nav-table thead', '.vq-table thead th:not([data-vq-pin])',
  '.vq-notice', '.vq-field', '.vq-playing', '.vq-color', '.vq-drop', '.vq-select',
  '.vq-search-field', '.vq-calendar-open', '.vq-local-time', '.vq-nav-dock', '.vq-nav-search form > div',
  '.vq-nav-folders .vq-nav-list', '.vq-data-strip', '.vc-work nav.vq-crystal', '.vc-thread > p.vq-crystal',
  '.vq-btn', '.vq-chip', '.vq-step', '.vq-split > div', '.vq-format', 'button.vq-crystal[data-glass=accent]'
].join(',')

function candidates(cards:Set<HTMLElement>) {
  const list = []
  for (const card of cards) {
    const rect = card.getBoundingClientRect()
    if (rect.bottom<=0 || rect.top>=innerHeight || !rect.width) continue
    const distance = Math.abs((rect.top+rect.bottom-innerHeight)/2)
    // Before horizontal scrolling, the whole file table reads through one
    // continuous sheet. Charging the three transparent headers first
    // can starve the only layer that is actually visible.
    const sheet = card.querySelector('.vq-files [data-vq-reflect]')
    const shared = sheet && !sheet.querySelector('tbody th[data-vq-pin]')
    for (const face of card.querySelectorAll<HTMLElement>(faces)) {
      if (face.closest('[hidden],[data-vq-pane]') || !face.closest('.lab-stage')) continue
      if (face.tagName==='THEAD' && face.querySelector('[data-vq-pin]')) continue
      if (shared && face.tagName==='TH' && sheet.contains(face)) continue
      const box = face.getBoundingClientRect()
      // A sticky heading can leave the viewport while its table remains
      // visible. Keep its reservation until the card itself leaves so a
      // reverse scroll does not expose unfiltered cells for one frame.
      const heading = face.matches('thead th[data-vq-pin]')
      if (!box.width || !box.height || (!heading && (box.bottom<=0 || box.top>=innerHeight))) continue
      const priority = heading || face.matches('.vq-glass-source') || (shared && face.classList.contains('vq-files'))
      const score = priority ? distance-innerHeight : distance
      list.push({face,score,width:Math.ceil(box.width),height:Math.ceil(box.height)})
    }
  }
  return list.sort((a,b)=>a.score-b.score)
}

function allocate(cards:Set<HTMLElement>) {
  const active = new Map<HTMLElement,number>()
  if (!glassAllowed() || !cards.size) return active
  const enhanced = document.documentElement.dataset.tier==='L2'
  const {soft,frost} = available()
  let remaining = (enhanced ? frost : soft) / (window.devicePixelRatio || 1)**2
  const visible = candidates(cards)
  const tables = new Set<Element>()
  const radii = enhanced ? [6,3,1] : [3,1]
  for (const candidate of visible) {
    const {face,height} = candidate
    let batch = [candidate]
    // Adjacent pinned cells form a continuous sheet. Pick one radius
    // for all of them, even when the corner and the last row overlap.
    if (face.matches('th[data-vq-pin]')) {
      const table = face.closest('table')
      if (!table || tables.has(table)) continue
      tables.add(table)
      batch = visible.filter(item=>item.face.matches('th[data-vq-pin]') && table.contains(item.face))
    }
    // A long scrolling list in L1 keeps its cached image and solid text.
    if (!enhanced && height>180 && !face.closest('.lab-viewport')) continue
    for (const radius of radii) {
      const price = batch.reduce((sum,b)=>sum+(b.width+radius*6)*(b.height+radius*6),0)
      if (price>remaining) continue
      remaining-=price
      for (const item of batch) active.set(item.face,radius)
      break
    }
  }
  return active
}

export function previewBudget(signal:AbortSignal) {
  if (!window.IntersectionObserver || !window.ResizeObserver || signal.aborted) return
  const cards = new Set<HTMLElement>()
  let live = new Map<HTMLElement,number>()
  let frame = 0
  function schedule() {
    if (!frame && !signal.aborted) frame = requestFrame(refresh)
  }
  const size = new ResizeObserver(schedule)
  function refresh() {
    cancelFrame(frame)
    frame = 0
    const next = allocate(cards)
    for (const face of live.keys()) if (!next.has(face)) {
      size.unobserve(face)
      face.removeAttribute('data-lab-blur')
    }
    for (const [face,radius] of next) {
      if (!live.has(face)) size.observe(face)
      if (radius!==live.get(face)) face.dataset.labBlur = String(radius)
    }
    live = next
  }
  const visibility = new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) {
      const card = target as HTMLElement
      if (isIntersecting) cards.add(card)
      else cards.delete(card)
    }
    schedule()
  })
  document.querySelectorAll('.lab-card').forEach(el=>visibility.observe(el))
  const panels = new MutationObserver(records=>{
    // Registration can replace a shared header with pinned cells at idle,
    // after this frame's allocation. Transfer its reservation before paint.
    if (records.some(record=>record.attributeName==='data-vq-pin')) return refresh()
    if (records.some(record=>record.attributeName!=='hidden' ||
      (record.target as Element).matches('[data-vq-pane],.lab-card,.lab-section,.lab-viewport'))) schedule()
  })
  panels.observe(document.body,{subtree:true,attributeFilter:['data-vq-pane','hidden','data-ink','data-vq-pin','open']})
  watchPreferences(schedule,signal)
  window.addEventListener('resize',schedule,{signal})
  document.addEventListener('scrollend',schedule,{signal})
  document.addEventListener('vq-surface-settled',schedule,{signal})
  signal.addEventListener('abort',()=>{
    cancelFrame(frame)
    panels.disconnect()
    visibility.disconnect()
    size.disconnect()
    live.forEach((_,face)=>face.removeAttribute('data-lab-blur'))
  },{once:true})
}
