import { grip, momentum, recoilMs, releaseSkin, type Skin } from '../../packages/core/elastic.js'
import { round } from '../../packages/core/fusion.js'
import { glassAllowed, interruption } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import type { Snapshot } from './bridge.js'

// The optical renderer needs the moving centre in image coordinates. Only
// the perimeter strain is applied to the skin, so the image never travels
// with the finger. Re-grabbing retains the original resting coordinates.
export function lensPull(scene: Snapshot, draw: (x:number,y:number) => void, park: () => void, signal: AbortSignal) {
  const host = scene.host
  const prefs = interruption(reset,glassAllowed)
  let frame = 0, pose: Skin | undefined, homeX = 0, homeY = 0, unit = 1
  function render(next: Skin) {
    pose = next
    const {xx,xy,yy,x,y} = next
    if (glassAllowed()) {
      scene.strain = [xx,xy,yy]
      host.style.setProperty('--vq-strain','matrix(' + [xx,xy,xy,yy,0,0].map(round).join(',') + ')')
      host.style.setProperty('--vq-tilt',round((x + y*.5)*1.6)+'deg')
    }
    draw(homeX + x*unit,homeY + y*unit)
  }
  function reset() {
    cancelFrame(frame)
    prefs.disconnect()
    if (!pose) return
    pose = undefined
    scene.strain = [1,0,1]
    host.style.removeProperty('--vq-strain')
    host.style.removeProperty('--vq-tilt')
    if (!signal.aborted) { draw(homeX,homeY); park() }
  }
  function start() {
    cancelFrame(frame)
    if (!pose) {
      homeX = scene.x
      homeY = scene.y
      unit = Math.max(1,scene.diameter/64)
    }
    const stretch = grip(64,64,false,pose)
    const velocity = momentum(performance.now(),pose,125)
    prefs.start()
    function move(dx: number,dy: number) {
      if (!dx && !dy && !pose) return
      const next = stretch(dx/unit,dy/unit,.28)
      if (pose && next.x === pose.x && next.y === pose.y) return
      velocity.track(next,performance.now())
      render(next)
    }
    function end(cancel: boolean) {
      if (!pose || cancel || !glassAllowed()) return reset()
      const from = pose, time = performance.now()
      const {vx,vy} = velocity.lift(time)
      function step(now: number) {
        const dt = Math.max(0,now-time)
        if (dt >= recoilMs || scene.image.parentElement!.hidden) return reset()
        render(releaseSkin(from,vx,vy,dt))
        frame = requestFrame(step)
      }
      frame = requestFrame(step)
    }
    return {move,end}
  }
  window.addEventListener('resize',reset,{signal})
  signal.addEventListener('abort',reset,{once:true})
  return {start,reset}
}
