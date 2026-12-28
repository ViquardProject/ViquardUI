import { filteredSpeed, spring } from '../core/adjust-motion.js'
import { stretchMatrix, round } from '../core/fusion.js'
import { motion } from '../tokens/index.js'
import { glassAllowed, watchPreferences } from './preferences.js'
import { requestFrame, cancelFrame } from './scheduler.js'

/** Decorate a freely translated glass surface. The host owns translation and
 * hit testing. The strain matrix follows movement, not the pointer-down timer. */
export function dragStrain(host: HTMLElement, signal: AbortSignal, project?: (a:number,b:number,c:number) => void) {
  let x = 0, y = 0, vx = 0, vy = 0, time = 0, frame = 0
  function clear() {
    cancelFrame(frame)
    frame = vx = vy = 0
    project?.(1,0,1)
    host.style.removeProperty('--vq-strain')
    host.style.removeProperty('--vq-tilt')
  }
  function render(decay: number) {
    const { xx,xy,yy } = stretchMatrix(vx,vy,690,.15)
    const along = (v: number) => round(1 + (v - 1)*decay)
    project?.(along(xx),round(xy*decay),along(yy))
    host.style.setProperty('--vq-strain','matrix(' + [along(xx),round(xy*decay),round(xy*decay),along(yy),0,0].join(',') + ')')
    host.style.setProperty('--vq-tilt',round(Math.tanh((vx + vy*.5)/660)*26*decay) + 'deg')
  }
  function settle(now: number) {
    frame = 0
    const dt = Math.max(0,now-time)
    if (dt >= 215 || !host.isConnected) return clear()
    render(spring(1,0,0,dt,motion.deform.omega,motion.deform.damping).x)
    frame = requestFrame(settle)
  }
  function start(left: number, top: number) {
    clear()
    x = left
    y = top
    time = performance.now()
  }
  function move(left: number, top: number) {
    if (left === x && top === y) return
    const now = performance.now(), dt = Math.max(1,now-time)
    vx = filteredSpeed(vx,left-x,dt)
    vy = filteredSpeed(vy,top-y,dt)
    x = left
    y = top
    time = now
    if (!glassAllowed() || vx*vx+vy*vy<900) return clear()
    render(1)
    if (!frame) frame = requestFrame(settle)
  }
  watchPreferences(() => { if (!glassAllowed()) clear() },signal)
  signal.addEventListener('abort',clear,{once:true})
  return {start,move,clear}
}
