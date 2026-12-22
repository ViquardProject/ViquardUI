import { fusionField, fusionPath, round, stretchMatrix } from '../../core/fusion.js'
import { clamp } from '../../core/geometry.js'
import { glassAllowed } from '../../dom/preferences.js'
import { unionGlass, type Projection } from './nav-union-glass.js'

export interface Frame {
  radius: number
  joined: number
  apart: number
  sign: number
}

export interface Pose {
  progress: number
  x: number
  y: number
  vx: number
  vy: number
}

function plate(name: string) {
  const el = document.createElement('span')
  el.className = 'vq-union-' + name
  el.setAttribute('aria-hidden','true')
  return el
}

function matrix(view: Projection, sign: number) {
  const {width,field:{radius:r},xx,xy,yx,yy} = view
  // The local right disc always lands on the trigger, including RTL and tilt.
  const dx = view.x + (sign > 0 ? width-r : r) - (width-r)*xx - r*xy
  const dy = view.y + r - (width-r)*yx - r*yy
  return 'matrix(' + [xx,yx,xy,yy,dx,dy].map(round).join(',') + ')'
}

function joined(frame: Frame, pose: Pose, active: boolean): Projection {
  const {radius:r,joined,apart,sign} = frame
  const {x,y,progress} = pose
  const distance = Math.hypot(x,y)
  const width = 2*r + (active ? Math.max(joined+1.5*r,apart) : joined)
  return {field:fusionField(r,distance,progress), width, x:0, y:0,
    xx:sign*x/distance, xy:sign*y/distance, yx:-y/distance, yy:x/distance}
}

function separated(frame: Frame, pose: Pose) {
  const {radius:r,sign} = frame
  // Match the undistorted round ends of the shared film at the handoff.
  const free = Math.max(frame.apart,frame.joined+1.25*r)
  // Tension persists under a stationary finger. Only the velocity boost
  // relaxes. The stretch fades out before reconnecting to the shared rim.
  const gain = glassAllowed() ? clamp((Math.hypot(pose.x,pose.y)-free)/(.85*r)) : 0
  const speed = clamp(Math.hypot(pose.vx,pose.vy)/600)
  const {xx,xy,yy} = stretchMatrix(pose.x-frame.joined,pose.y,r*1.4,gain*(.15+.04*speed))
  const cap = {field:fusionField(r,0,1),width:2*r,x:0,y:0,xx:sign,xy:0,yx:0,yy:1}
  const moving = {...cap,x:-sign*pose.x,y:pose.y,xx:sign*xx,xy:-sign*xy,yx:-xy,yy}
  return {moving,cap}
}

function blend(film: HTMLElement, edge: HTMLElement, view: Projection, sign: number) {
  const { field,width } = view
  const shape = fusionPath(field,width)
  const rim = fusionPath(field,width,.85)
  const transform = matrix(view,sign)
  film.style.transform = edge.style.transform = transform
  film.style.width = edge.style.width = width + 'px'
  film.style.clipPath = 'path("' + shape + '")'
  edge.style.clipPath = 'path(evenodd,"' + shape + rim + '")'
}

export function surfaces(pair: HTMLElement, first: HTMLElement, second: HTMLElement,
  signal: AbortSignal, image?: HTMLImageElement) {
  const film = plate('film'), edge = plate('edge'), other = plate('film')
  second.setAttribute('data-union-end','')
  other.setAttribute('data-union-end','')
  pair.append(film,other,edge)
  const optics = image && unionGlass(pair,film,other,image,signal)
  function reset() {
    if (!pair.hasAttribute('data-union-blend') && !pair.hasAttribute('data-union-free')) return
    pair.removeAttribute('data-union-blend')
    pair.removeAttribute('data-union-free')
    first.style.removeProperty('--vq-union-travel')
    first.style.removeProperty('--vq-union-deform')
    film.removeAttribute('style')
    edge.removeAttribute('style')
  }
  function paint(frame: Frame, pose: Pose, active: boolean) {
    const { joined:home,sign } = frame
    const { progress:p,x,y } = pose
    const free = p >= 1
    if (!active || pair.hasAttribute('data-menu-origin')) {
      reset()
      if (!optics) return
      if (pair.hasAttribute('data-split')) {
        const {moving,cap} = separated(frame,{progress:1,x:frame.apart,y:0,vx:0,vy:0})
        return optics.show(moving,cap)
      }
      return optics.show(joined(frame,{progress:0,x:home,y:0,vx:0,vy:0},false))
    }
    pair.toggleAttribute('data-union-blend',!free)
    pair.toggleAttribute('data-union-free',free)
    first.style.setProperty('--vq-union-travel',round(sign*(home-x)) + 'px,' + round(y) + 'px')
    if (free) {
      const {moving,cap} = separated(frame,pose)
      const warp = [moving.xx*sign,moving.yx*sign,moving.xy,moving.yy].map(round)
      first.style.setProperty('--vq-union-deform','matrix(' + warp.join(',') + ',0,0)')
      film.style.removeProperty('clip-path')
      film.style.removeProperty('width')
      film.style.transform = matrix(moving,sign)
      return optics?.show(moving,cap)
    }
    first.style.removeProperty('--vq-union-deform')
    const view = joined(frame,pose,true)
    blend(film,edge,view,sign)
    optics?.show(view)
  }
  signal.addEventListener('abort', () => {
    reset()
    second.removeAttribute('data-union-end')
    film.remove()
    other.remove()
    edge.remove()
  },{once:true})
  return {paint,reset,invalidate:optics?.invalidate}
}
