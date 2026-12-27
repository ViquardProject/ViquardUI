import { restingRadius } from '../../packages/dom/morph.js'
import { glassAllowed as enabled } from '../../packages/dom/preferences.js'

export type Layer = 'setting' | 'player' | 'tool' | 'pane'
export const projecting=(panel:HTMLElement)=>panel.matches('.vq-sf dialog,.vq-callout,.vq-nav-confirm,.vq-nav-modal,.vq-nav-sheet')

// A stationary finger does not require polling. Style changes on a grabbed
// panel wake the projection. WAAPI owns the continuous clock after release.
export function moving(panel:HTMLElement,again:()=>void) {
  const active=panel.getAnimations().some(a=>{
    const end=a.effect?.getComputedTiming().endTime
    return Number.isFinite(end)&&(a.playState==='running'||a.pending||a.playState==='paused')
  })
  if(active)again()
  return active || panel.matches('[data-tracking],[data-grab],[data-landing],[data-enter]') ||
    !!(panel.style.translate || panel.style.scale)
}

export function bounds(panel: HTMLElement, layer: Layer, projected:boolean) {
  if (projected) {
    const r=panel.getBoundingClientRect()
    return {x:r.x+scrollX,y:r.y+scrollY,w:r.width,h:r.height}
  }
  const parent = panel.offsetParent
  const w = panel.offsetWidth, h = panel.offsetHeight
  if (layer === 'pane' || layer === 'player') return { x:panel.offsetLeft + scrollX,y:panel.offsetTop + scrollY,w,h }
  const r = (parent || panel).getBoundingClientRect()
  return { x:r.left + scrollX + (parent ? panel.offsetLeft : 0), y:r.top + scrollY + (parent ? panel.offsetTop : 0),w,h }
}

// Moving panes use the live canvas. Lists keep their option children intact
// and wait for scrolling to stop before encoding a fresh background.
export function expose(panel: HTMLElement, canvas: HTMLCanvasElement, pane: boolean, scroll: boolean, flight: boolean) {
  function settle() {
    if (!enabled() || !panel.isConnected) return
    panel.style.setProperty('--vq-environment','url("' + canvas.toDataURL() + '")')
    canvas.remove()
  }
  if (pane && scroll && panel.matches('.vq-choices,[role=listbox],ul,ol')) return window.setTimeout(settle,125)
  if (pane && !scroll) { settle(); return 0 }
  if (!canvas.isConnected) {
    panel.prepend(canvas)
  }
  if (pane) {
    canvas.style.transform = panel.scrollTop ? 'translateY(' + panel.scrollTop + 'px)' : ''
    panel.style.removeProperty('--vq-environment')
    return flight ? 0 : window.setTimeout(settle,125)
  }
  return 0
}

export function paneRadius(panel:HTMLElement,height:number,scale?:number) {
  const style=getComputedStyle(panel)
  if(scale)return Math.min(height/2,(parseFloat(style.borderTopLeftRadius)||0)*scale)
  const rest=restingRadius(panel)
  if(rest!==undefined)return rest
  const curve=panel.classList.contains('vq-union-menu') ? style.getPropertyValue('--vq-panel-radius') : style.borderTopLeftRadius
  return Math.min(height/2,parseFloat(curve)||0)
}
