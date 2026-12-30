import { grip, momentum, recoilMs, releaseSkin, type Skin } from '../../core/elastic.js'
import { bindPull } from '../../dom/point.js'
import { glassAllowed, interruption } from '../../dom/preferences.js'
import { cancelFrame, requestFrame } from '../../dom/scheduler.js'

// The optional material is the only menu style with a graze layer.
// Base menus share the complete drag, recoil and cancellation path.
let light: typeof contact | undefined
export function preparePullLight() { light = contact }

// Paint the contact once on the glass. Only transforms change while pulling.
function contact(pane: HTMLElement, event: PointerEvent) {
  const {left,top} = pane.getBoundingClientRect()
  const x = Math.round(event.clientX-left), y = Math.round(event.clientY-top)
  const key = '--vq-graze', saved = pane.style.getPropertyValue(key)
  const rim = getComputedStyle(pane).getPropertyValue(key) || 'none'
  const edge = y < pane.offsetHeight/2 ? '0%' : '100%'
  if (document.documentElement.dataset.theme!=='dark')
    pane.style.setProperty(key,'radial-gradient(ellipse 65px 3px at ' + x + 'px ' + edge + ',#ffffff5e,transparent),' + rim)
  return () => pane.style.setProperty(key,saved)
}

function eligible(target: EventTarget | null, panel: HTMLElement) {
  // Submenus stay in their parent's event tree even in the top layer.
  // Only the surface that owns the row may capture this pull.
  if (!(target instanceof Element) || panel.matches('dialog:not([data-fine]),[inert]') ||
    target.closest(':disabled,[aria-disabled=true],input,textarea,select,[contenteditable]')) return false
  if (target.closest('.vq-nav-menu,.vq-union-menu,.vq-nav-sheet,.vq-choices,.vq-callout') !== panel) return false
  // Padding and headings are handles too. Embedded controls keep their own gestures.
  if (panel.matches('.vq-callout')) return !target.closest('button,label,a,[role=button]')
  return (target === panel && !panel.matches('dialog')) ||
    !!target.closest('[role=menuitem],[role=menuitemradio],[role=option],.vq-nav-list button')
}

// Each open surface keeps its own pose and spring, including on regrabs.
export function menuFlex(panel: HTMLElement, signal: AbortSignal) {
  let pose: Skin | undefined, frame = 0
  const prefs = interruption(reset, glassAllowed)
  function draw(next: Skin) {
    pose = next
    const {x,y,xx,yy} = next
    panel.style.translate = x + 'px ' + y + 'px'
    panel.style.scale = (1 + (xx-1)*.32) + ' ' + (1 + (yy-1)*.32)
  }
  function clear() {
    cancelFrame(frame)
    prefs.disconnect()
    if (pose) panel.style.translate = panel.style.scale = ''
    pose = undefined
  }
  function release(cancelled: boolean, moved: boolean, velocity: ReturnType<typeof momentum>) {
    if (!pose || !glassAllowed()) return clear()
    const from = pose, start = performance.now()
    const {vx,vy} = cancelled || !moved ? {vx:0,vy:0} : velocity.lift(start)
    function step(now: number) {
      const dt = Math.max(0,now - start)
      if (dt >= recoilMs || !panel.isConnected) return clear()
      draw(releaseSkin(from,vx,vy,dt))
      frame = requestFrame(step)
    }
    frame = requestFrame(step)
  }
  const cancel = bindPull(panel, event => {
    if (!eligible(event.target,panel)) return
    // Keep the drag threshold without scheduling decorative frames in L0.
    if (!glassAllowed()) return { end: clear }
    cancelFrame(frame)
    const strain = grip(panel.offsetWidth,panel.offsetHeight,false,pose)
    const velocity = momentum(performance.now(),pose)
    let fade: (()=>void) | undefined
    prefs.start()
    return {
      move(dx,dy) {
        if (panel.hasAttribute('data-flow')) return
        if (light && !fade) fade = light(panel,event)
        const next = strain(dx,dy,0)
        velocity.track(next,performance.now())
        draw(next)
      },
      end(cancelled,moved) { fade?.(); release(cancelled,moved,velocity) },
    }
  },signal)
  function reset() { cancel(); clear() }
  signal.addEventListener('abort',clear,{once:true})
  return reset
}
