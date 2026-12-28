import { placement } from './nav-popup.js'
import { stopSurface, travel } from '../../dom/presence.js'

// A hint under the HSB row would intercept a preset or the Done button.
// Keep it outside the entire editor. Under magnification there may be no
// free edge, in which case the input still has its own accessible name.
function placeHint(target: HTMLElement, panel: HTMLElement) {
  const editor = target.closest<HTMLElement>('.vq-palette,.vf-color-editor')
  if (!editor) {
    placement(target,panel)
    return true
  }
  const view = window.visualViewport
  const left = view?.offsetLeft ?? 0, top = view?.offsetTop ?? 0
  const right = left + (view?.width ?? innerWidth), bottom = top + (view?.height ?? innerHeight)
  const box = editor.getBoundingClientRect()
  const width = panel.offsetWidth, height = panel.offsetHeight
  const room = Math.max(right - box.right,box.left - left)
  if (width + 16 <= room && height + 16 <= bottom - top) {
    const edge = right - box.right >= box.left - left ? box.right + 8 : box.left - width - 8
    const anchor = target.getBoundingClientRect()
    const x = edge + (getComputedStyle(panel).direction === 'rtl' ? width : 0)
    const y = Math.max(top + 8,Math.min(bottom - height - 8,anchor.top + (anchor.height - height) / 2))
    placement(target,panel,{x,y})
  } else if (height + 16 <= Math.max(bottom - box.bottom,box.top - top)) {
    placement(editor,panel)
  } else return false
  return true
}

function createHint(root: HTMLElement) {
  const panel = document.createElement('div')
  panel.setAttribute('role','tooltip')
  panel.setAttribute('popover','manual')
  panel.className = 'vq-float vq-quick-hint'
  panel.hidden = true
  root.append(panel)
  return panel
}

const openingPalette = (target: Element) =>
  target.closest('.vq-palette')?.getAnimations().find(a => a.id === 'vq-morph')

/** One transient hint per host, including controls created after mount.
 * Accessible names and persistent descriptions stay on the controls. */
export function bindHints(root: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  const panel = createHint(root)
  let active: HTMLElement | null = null
  let timer = 0
  const watch = new ResizeObserver(() => {
    if (active && !active.getClientRects().length) hide()
  })
  const clear = () => window.clearTimeout(timer)
  function hide() {
    clear()
    watch.disconnect()
    active = null
    if (panel.hidden) return
    stopSurface(panel)
    if (panel.isConnected) panel.hidePopover?.()
    panel.hidden = true
  }
  function show(target: HTMLElement, wait: number) {
    if (active === target && !panel.hidden) return clear()
    hide()
    active = target
    const reveal = async () => {
      // Tab may arrive while the palette is still the size of its trigger.
      const opening = openingPalette(target)
      if (opening) await opening.finished.catch(() => {})
      if (active !== target || !panel.hidden) return
      if (!target.dataset.vqTip || !target.getClientRects().length ||
        target.matches(':disabled,:active,[aria-haspopup][aria-expanded=true],[data-vq-open]')) return hide()
      panel.textContent = target.dataset.vqTip
      panel.hidden = false
      panel.showPopover?.()
      if (!placeHint(target,panel)) return hide()
      watch.observe(target)
      travel(panel,'hint',true)
    }
    if (wait) timer = window.setTimeout(reveal,wait)
    else reveal()
  }
  const trigger = (event: Event) => event.target instanceof Element &&
    event.target.closest<HTMLElement>('[data-vq-tip]')
  root.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch' || e.buttons) return
    if (panel.contains(e.target as Node)) return clear()
    const el = trigger(e)
    if (el && !openingPalette(el) && !(e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) show(el,400)
  }, {signal})
  root.addEventListener('pointerout', e => {
    if (!active || e.relatedTarget instanceof Node && active.contains(e.relatedTarget)) return
    if (!active.matches(':focus-visible') && !active.querySelector(':focus-visible')) {
      clear()
      timer = window.setTimeout(hide,120)
    }
  }, {signal})
  events(root,signal,show,hide)
  signal.addEventListener('abort', () => { hide(); panel.remove() }, {once:true})
}

function events(root: HTMLElement, signal: AbortSignal, show: (el:HTMLElement, ms:number) => void, hide: () => void) {
  root.addEventListener('focusin', e => {
    if (!(e.target instanceof Element) || !e.target.matches(':focus-visible')) return
    const el = e.target.closest<HTMLElement>('[data-vq-tip]')
    if (el) show(el,0)
  }, {signal})
  root.addEventListener('focusout',hide,{signal})
  root.addEventListener('pointerdown',hide,{signal,capture:true})
  root.addEventListener('keydown', e => {
    if (['Escape','Enter',' '].includes(e.key)) hide()
  }, {signal,capture:true})
  window.addEventListener('scroll',hide,{signal,capture:true,passive:true})
  window.addEventListener('resize',hide,{signal})
  window.addEventListener('blur',hide,{signal})
}
