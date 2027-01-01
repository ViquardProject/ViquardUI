import { releaseSurface, surface } from '../../dom/surface.js'
import { fieldMotion } from '../../dom/transitions.js'
import { cancelFrame, observeLayout, requestFrame } from '../../dom/scheduler.js'

export type SearchMode = 'auto' | 'bar' | 'field' | 'icon' | 'panel'

export interface SearchOptions {
  /** Without a mode the original disclosure and its dimensions are preserved. */
  mode?: SearchMode
  /** Tab into the editor directly. Restoring focus after cancel never reopens it. */
  openOnFocus?: boolean
  submit?: (query: string) => void
}

type Parts = {
  host: HTMLElement, trigger: HTMLButtonElement, form: HTMLElement,
  input: HTMLInputElement, clear: HTMLButtonElement, cancel: HTMLButtonElement
}

function parts(root: HTMLElement): Parts | undefined {
  const trigger = root.querySelector<HTMLButtonElement>('button[aria-expanded]')
  const form = root.querySelector<HTMLElement>('[role="search"]')
  const input = form?.querySelector('input')
  const clear = form?.querySelector<HTMLButtonElement>('[data-clear]')
  const cancel = form?.querySelector<HTMLButtonElement>('[data-cancel]')
  if (!trigger || !form || !input || !clear || !cancel) return
  return { host: form.closest<HTMLElement>('.vq-nav-search') ?? root, trigger, form, input, clear, cancel }
}

// A manual popover escapes a clipping sidebar without moving the real form,
// replacing the input, or interrupting a composition with a second focus.
function floating({form,trigger}: Parts, signal: AbortSignal) {
  let session: AbortController | undefined, frame = 0
  const view = window.visualViewport
  function place() {
    frame = 0
    const width = view?.width ?? innerWidth
    const size = Math.max(1, Math.min(480, width - 24))
    const rect = trigger.getBoundingClientRect()
    const left = view?.offsetLeft ?? 0, top = view?.offsetTop ?? 0
    const x = Math.max(left + 12, Math.min(rect.left + (rect.width - size) / 2, left + width - size - 12))
    // Reserve room for suggestions when a soft keyboard shortens the viewport.
    const y = Math.max(top, Math.min(rect.top - 16, top + (view?.height ?? innerHeight) - 284))
    form.style.setProperty('--vq-find-x', x + 'px')
    form.style.setProperty('--vq-find-y', y + 'px')
    form.style.setProperty('--vq-find-width', size + 'px')
    surface(form)
  }
  function schedule() {
    if (!frame) frame = requestFrame(place)
  }
  function hide() {
    if (!session) return
    session.abort()
    session = undefined
    cancelFrame(frame)
    frame = 0
    if (form.isConnected && form.hasAttribute('popover')) form.hidePopover?.()
    form.removeAttribute('popover')
    form.removeAttribute('data-search-panel')
    releaseSurface(form)
    for (const prop of ['x','y','width']) form.style.removeProperty('--vq-find-' + prop)
  }
  signal.addEventListener('abort', hide, { once:true })
  return (show: boolean) => {
    if (!show) return hide()
    if (session || !form.isConnected || signal.aborted) return
    session = new AbortController()
    const opts = { signal: session.signal, passive:true }
    window.addEventListener('resize', schedule, opts)
    view?.addEventListener('resize', schedule, opts)
    view?.addEventListener('scroll', schedule, opts)
    form.setAttribute('data-search-panel','')
    if (form.showPopover) {
      form.setAttribute('popover','manual')
      form.showPopover()
    }
    place()
    if (typeof ResizeObserver !== 'undefined') {
      let initial = true
      const size = new ResizeObserver(()=>{
        if (!initial) schedule()
        initial = false
      })
      size.observe(form)
      session.signal.addEventListener('abort',()=>size.disconnect(),{once:true})
    }
  }
}

function presentation(p: Parts, signal: AbortSignal, initial?: SearchMode) {
  const { host, trigger, form, input, cancel } = p
  const move = fieldMotion(signal), float = floating(p,signal)
  const face = input.parentElement ?? form
  let active = false, mode = initial, field = false, overlay = false
  function render() {
    const panel = active && overlay
    trigger.setAttribute('aria-expanded',String(active))
    trigger.hidden = !panel && (field || active)
    form.hidden = !field && !active
    cancel.hidden = !active
    if (input.getAttribute('role') === 'combobox') {
      if (form.hidden) input.removeAttribute('aria-expanded')
      else if (!input.hasAttribute('aria-expanded')) input.setAttribute('aria-expanded','false')
    }
    float(panel)
    host.toggleAttribute('data-search-active',active)
  }
  function measure() {
    if (signal.aborted || !mode) return
    const width = host.clientWidth
    if (!width) return
    const em = parseFloat(getComputedStyle(host).fontSize)
    const small = width < Math.max(240, 148 + 6 * em)
    const layout = small ? 'icon' : mode === 'auto' ? width >= 28 * em ? 'field' : 'bar' : mode
    if (host.dataset.searchLayout === layout && overlay === (small || mode === 'panel')) return
    const focused = form.contains(document.activeElement) || document.activeElement === trigger
    move.stop()
    field = layout === 'field'
    overlay = small || mode === 'panel'
    host.dataset.searchLayout = layout
    render()
    if (focused && (active ? !form.contains(document.activeElement) : !host.contains(document.activeElement))) {
      const target = active || field ? input : trigger
      target.focus({ preventScroll:true })
    }
  }
  function setMode(next: SearchMode) {
    mode = next
    host.dataset.searchMode = mode
    measure()
  }
  if (mode) setMode(mode)
  observeLayout(signal, measure, host)
  window.addEventListener('resize',measure,{signal})
  function toggle(open: boolean, notify: () => void) {
    active = open
    // Detached forms keep the trigger on screen. Never stretch a live
    // input from that icon or replay a second entrance on the trigger.
    if (overlay && !open) { move.stop(); render(); return notify() }
    const from = open ? trigger : face, to = open ? face : trigger
    move(field ? face : from, field ? face : to, () => { render(); notify() }, overlay)
  }
  return { toggle, setMode, measure, stop:move.stop, open:()=>active, field:()=>field }
}

function connect(p: Parts, signal: AbortSignal, view: ReturnType<typeof presentation>,
  options: SearchOptions, report: (query:string)=>void, onClose?:()=>void) {
  const { host, form, trigger, input, clear, cancel } = p
  let composing = false, restoring = false
  function update() {
    clear.hidden = !input.value
    host.toggleAttribute('data-search-value',!!input.value)
    report(input.value)
  }
  function open() {
    if (signal.aborted || restoring || trigger.matches(':disabled') || input.matches(':disabled')) return
    view.measure()
    if (!view.open()) view.toggle(true,update)
    if (!signal.aborted) input.focus({ preventScroll:true })
  }
  function close(focus = true) {
    if (signal.aborted || !view.open()) return
    composing = false
    restoring = true
    view.toggle(false,()=>{})
    if (focus && !signal.aborted) (view.field() ? input : trigger).focus({ preventScroll:true })
    onClose?.()
    restoring = false
  }
  trigger.addEventListener('click',()=>view.open() ? close() : open(),{signal})
  trigger.addEventListener('focus',()=>{
    if (options.openOnFocus && trigger.matches(':focus-visible') && !trigger.matches(':active')) open()
  },{signal})
  input.addEventListener('focus',()=>{ if (view.field() && !view.open()) open() },{signal})
  input.addEventListener('click',()=>{ if (!view.open()) open() },{signal})
  // Keep the live field focused until activation. A blur on mouse-down
  // can dismiss suggestions and move the cancel target before mouse-up.
  cancel.addEventListener('mousedown',event=>{ if (document.activeElement===input) event.preventDefault() },{signal})
  cancel.addEventListener('click',()=>close(),{signal})
  clear.addEventListener('click',()=>{
    input.value = ''
    input.focus({preventScroll:true})
    update()
  },{signal})
  input.addEventListener('compositionstart',()=>{ composing=true; view.stop() },{signal})
  input.addEventListener('compositionend',()=>{ composing=false; if (view.open()) update() },{signal})
  input.addEventListener('input',event=>{
    view.stop()
    if (composing || (event as InputEvent).isComposing) return
    if (!view.open()) open()
    else update()
  },{signal})
  form.addEventListener('submit',event=>{
    event.preventDefault()
    if (!composing && view.open()) options.submit?.(input.value)
  },{signal})
  form.addEventListener('keydown',event=>{
    if (event.defaultPrevented || event.key !== 'Escape' || event.isComposing || composing || event.keyCode === 229) return
    event.preventDefault()
    close()
  },{signal})
  return { open, close, setMode:view.setMode, expanded:view.open }
}

/** Bind one existing search form. The browser owns the query and selection. */
export function searchBar(root: HTMLElement, signal: AbortSignal, report: (query: string) => void,
  onClose?: () => void, options: SearchOptions = {}) {
  const p = parts(root)
  if (!p || signal.aborted) return
  const view = presentation(p, signal, options.mode)
  const actions = connect(p, signal, view, options, report, onClose)
  const outside = (event: Event) => {
    if (!view.open() || !p.form.hasAttribute('data-search-panel')) return
    if (event.target instanceof Node && !p.host.contains(event.target)) actions.close(false)
  }
  document.addEventListener('pointerdown', outside, {signal})
  document.addEventListener('focusin', outside, {signal})
  return actions
}
