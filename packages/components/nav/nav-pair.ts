import { followAnchor } from '../../dom/anchor.js'
import { clamp } from '../../core/geometry.js'
import { anchor } from './nav-popup.js'
import { menuMotion } from './nav-menu.js'
import { bindMenu } from './nav-menu-directory.js'
import { pairMotion } from './nav-pair-motion.js'
import { surface } from '../../dom/surface.js'



/** Align the trailing glass edge in the visual viewport. A split leading
 * control keeps its own space. A mouse menu always leaves the toolbar visible. */
function align(pair: HTMLElement, trigger: HTMLElement, panel: HTMLElement) {
  const view = window.visualViewport
  const left = (view?.offsetLeft ?? 0) + 8
  const top = (view?.offsetTop ?? 0) + 8
  const available = (view?.height ?? innerHeight) - 16
  const width = (view?.width ?? innerWidth) - 16
  const right = left + width, bottom = top + available
  const box = pair.getBoundingClientRect()
  const desk = matchMedia('(pointer:fine) and (min-width:701px)').matches
  const apart = desk || pair.hasAttribute('data-split')
  const rtl = getComputedStyle(pair).direction === 'rtl'
  const gap = desk ? -2 : 7
  const below = apart ? box.bottom + gap : box.top
  const above = apart ? box.top - gap : box.bottom
  panel.toggleAttribute('data-desktop',desk)
  panel.style.maxWidth = Math.max(0,width) + 'px'
  const room = Math.max(above - top, bottom - below)
  panel.style.maxHeight = clamp(apart ? room : available,Math.min(156,available),available) + 'px'
  const w = panel.offsetWidth, h = panel.offsetHeight
  panel.toggleAttribute('data-fits',panel.scrollHeight <= panel.clientHeight)
  const up = h > bottom - below + .5 && above - top > bottom - below
  panel.dataset.side = up ? 'above' : 'below'
  const button = trigger.getBoundingClientRect()
  const origin = desk ? (rtl ? button.right + 5 - w : button.left - 5) : (rtl ? box.left : box.right - w)
  const x = clamp(origin,left,right - w)
  panel.style.left = x + 'px'
  panel.style.top = clamp(up ? above - h : below,top,bottom - h) + 'px'
  const hotspot = clamp(button.left + button.width / 2 - x, 0, w)
  panel.style.transformOrigin = desk ? hotspot + 'px ' + (up ? 'bottom' : 'top') : '0 0'
  surface(panel,w,h)
}

/** Bind a command list inside a top-layer surface to the trailing union button.
 * Both toolbar actions and all command labels remain real DOM controls. */
export function unionMenu(pair: HTMLElement, panel: HTMLElement, signal: AbortSignal, action: (key:string)=>void) {
  const trigger = pair.querySelector<HTMLElement>('[aria-haspopup=menu]')
  const menu = panel.querySelector<HTMLElement>('[role=menu]')
  if (!trigger || !menu) throw new Error('Missing union trigger or menu')
  const movement = pairMotion(pair,trigger,panel,menu,signal)
  const position = () => align(pair,trigger,panel)
  const layer = anchor(trigger,panel,signal,undefined,{
    watch: followAnchor,
    place: position,
    draw(enter,done) {
      if (!enter) panel.inert = true
      movement.run(enter,done)
    }
  })
  const shared = menuMotion(trigger,menu,signal)
  const controls = { ...shared, reveal: () => {}, stop:movement.finish }
  bindMenu(trigger,menu,signal,action,controls,layer)
  const relayout = () => {
    if (panel.hidden) return
    movement.finish()
    if (!layer.isOpen()) return
    position()
    pair.toggleAttribute('data-menu-origin', !panel.hasAttribute('data-desktop'))
  }
  window.addEventListener('resize',relayout,{signal})
  window.visualViewport?.addEventListener('resize',relayout,{signal})
  window.visualViewport?.addEventListener('scroll',relayout,{signal})
  const release = () => { if (layer.isOpen()) layer.close() }
  signal.addEventListener('abort',release,{once:true})
  return { close:layer.close, isOpen:layer.isOpen }
}
