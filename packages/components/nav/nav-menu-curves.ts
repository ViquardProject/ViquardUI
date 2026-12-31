import { preparePullLight } from '../shared/panel-pull.js'
import { controlMotion as motion } from '../../tokens/index.js'
import { handoff, mobileFrames, pose } from './nav-menu-mobile.js'
import { menu, union, seatCurve, expandCurve, contactCurve, revealCurve } from '../../tokens/timing.js'
import { desktopMenu, motionAllowed } from './nav-menu-trail.js'
import { desktopFlight } from './nav-menu-desktop.js'
import { menuCurves, type Box, type MenuPoint } from './nav-menu.js'

const ellipsis = '[data-vq-icon=more],[data-vq-ellipsis],[data-overflow]'

function source(trigger: HTMLElement, at?: MenuPoint): Box {
  if (at) return { left: at.x - 12, top: at.y - 12, width: 24, height: 24 }
  return trigger.getBoundingClientRect()
}

// Installed with the full material. A consumer of base.css only needs
// ordinary transitions and the keyboard/pointer routing for nested commands.
export function prepareMenuCurves() {
  preparePullLight()
  desktopMenu.enter = desktopMenu.leave = desktopFlight
  desktopMenu.copySurface = copySurface
  menuCurves.open = open
  menuCurves.dismiss = dismiss
  menuCurves.read = sample
}

// The body has a different foreground from a menu over a photograph.
// Keep that ink until the entire column has faded out.
function copySurface(panel: HTMLElement, ghost: HTMLElement, fine: boolean) {
  ghost.style.setProperty('--vq-environment', panel.style.getPropertyValue('--vq-environment'))
  const css = getComputedStyle(panel)
  ghost.style.color = css.color
  if (!fine) {
    const live = panel.querySelector(':scope > .vq-menu-outline')
    const face = live ? getComputedStyle(live) : css
    ghost.style.backgroundColor = face.backgroundColor
    ghost.style.backdropFilter = face.backdropFilter
  }
  // While scrolling, the registered projection is still a live canvas.
  // Carry only that backing into the inert copy before the popup closes.
  const source = panel.querySelector<HTMLCanvasElement>(':scope > canvas[data-pane-glass]')
  if (!source?.width || !source.height) return
  const copy = document.createElement('canvas')
  copy.width = source.width
  copy.height = source.height
  copy.style.cssText = 'position:absolute;inset:-1px;width:calc(100% + 2px);height:calc(100% + 2px);z-index:-1;border-radius:inherit'
  copy.getContext('2d')?.drawImage(source,0,0)
  ghost.append(copy)
}

const carried = new WeakMap<Box, { x:number, y:number, opacity:number, ink:string, source:number }>()

// A computed radius may be an interpolated CSS calc(% + px). Resolve
// both axes against the live shell before it loses its transform.
function sample(node:HTMLElement,trigger?:HTMLElement) {
  const box=node.getBoundingClientRect()
  if (!box.width || !box.height || node.hasAttribute('data-fine') || !motionAllowed()) return box
  const css=getComputedStyle(node)
  const [a,b=a] = css.borderTopLeftRadius.match(/calc\([^)]+\)|[\d.]+(?:%|px)/g) ?? []
  function radius(value:string|undefined,size:number,layout:number) {
    if(!value || !layout)return 0
    const pc=Number(value.match(/([\d.]+)%/)?.[1] || 0)
    const px=Number(value.match(/([\d.]+)px/)?.[1] || 0)
    return Math.min(size/2,size*(pc/100+px/layout))
  }
  const ink=!node.hasAttribute('data-stack') && node.querySelector('.vq-menu-ink')
  carried.set(box,{x:radius(a,box.width,node.offsetWidth),y:radius(b,box.height,node.offsetHeight),
    opacity:Number(css.opacity),source:trigger ? Number(getComputedStyle(trigger).opacity) : 0,ink:ink ? getComputedStyle(ink).opacity : ''})
  return box
}

// A context press belongs to its viewport point, even when the same
// command list also has an ellipsis button. Nested levels keep the shell.
function open(trigger: HTMLElement, at: MenuPoint | undefined, end: Box, panel: HTMLElement, before?: Box) {
  const start = before || source(trigger, at)
  if (!start.width || !start.height) return { frames:[{ opacity:0 },{ opacity:1 }], ms:motion.fade.ms }
  const fresh = !before && !at
  const previous = carried.get(start)
  panel.style.setProperty('--vq-menu-start-ink', previous?.ink || '')
  if (fresh && trigger.matches(ellipsis)) {
    panel.dataset.flow = 'bead'
    const ms = union.touchEnter
    const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius)
    const frames = mobileFrames(start, start, end, radius, true, panel.dataset.side === 'above')
    return { frames, ms, handoff: trigger.animate(handoff(true, 1), ms) }
  }
  const contract = fresh && trigger.classList.contains('vq-menu-source')
  panel.toggleAttribute('data-contract', contract)
  const ms = contract ? motion.present.ms + motion.select.ms : motion.morph.ms
  const frames = entry(start, end, contract, panel)
  if (previous?.source && !at && trigger.matches('.vq-menu-source,' + ellipsis)) {
    return { frames, ms, handoff:trigger.animate(handoff(true, previous.source), ms) }
  }
  return { frames, ms }
}

function entry(start: Box, end: Box, contract: boolean, panel: HTMLElement): Keyframe[] {
  const previous = carried.get(start)
  const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius)
  const first = pose(start, end, Math.min(start.width, start.height) / 2, 0, 'cubic-bezier(.18,.7,.36,1)')
  const last = pose(end, end, radius, 1)
  // A drill-down or reversal continues the visible shell without a new crest.
  if (previous) {
    const { x, y, opacity } = previous
    first.borderRadius = `${x*end.width/start.width}px / ${y*end.height/start.height}px`
    return [{ ...first, opacity }, { ...last, opacity:1 }]
  }
  if (!contract) return [first, { transform: 'scale(1.018, 1.015)', offset: .68, easing: seatCurve }, last]
  const width = Math.min(75, start.width)
  const height = Math.min(66, start.height * 1.22)
  const left = start.left + (start.width - width) / 2
  const sign = panel.dataset.side === 'above' ? -1 : 1
  const top = start.top + (start.height - height) / 2 + sign * 12
  const stretch = (x:number, y:number, shift:number, r:number, t:number, curve?:string) =>
    pose({ width:end.width*x, height:end.height*y, left:end.left+end.width*(1-x)/2,
      top:end.top+end.height*(1-y)/2+shift*sign },end,r,t,curve)
  // The wide control first contracts into a bead. Preserve its measured
  // 160 ms rise and 2.7% crest while compensating the two corner axes.
  return [
    { ...first, easing: 'cubic-bezier(.36,.04,.88,.69)' },
    pose({left,top,width,height},end,Math.min(width,height)/2,.075,'cubic-bezier(.3,.38,.61,.78)'),
    stretch(.65,.99,8,42,.16),
    stretch(.85,1.05,9,39,.285),
    stretch(1,1.026,4,radius,.425,expandCurve),
    stretch(1.027,1.015,0,radius,.58,seatCurve),
    last
  ]
}

function dismiss(trigger: HTMLElement, point: MenuPoint | undefined, start: Box, panel: HTMLElement) {
  // The base tier only needs the panel bounds. The trail owns its fade.
  if (!motionAllowed()) return { frames: [], ms: 0 }
  const end = source(trigger, point)
  const previous = carried.get(start)
  const alpha = previous?.opacity ?? 1
  const borderRadius = previous ? `${previous.x}px / ${previous.y}px` : '34px'
  const visible = end.width && end.height && end.top + end.height > 0 && end.top < innerHeight &&
    end.left + end.width > 0 && end.left < innerWidth
  if (visible && !point && !panel.hasAttribute('data-fine')) {
    const up = panel.dataset.side === 'above'
    const opacity = Number(getComputedStyle(trigger).opacity)
    if (trigger.matches(ellipsis)) {
      // Releasing during the first few frames should never inflate a
      // barely separated button to a full bead on the way back.
      if (alpha < 1 && start.width < end.height * 1.69) {
        const ms = motion.fade.ms
        const frames = [
          { transform:'none', opacity:alpha, borderRadius, easing:seatCurve },
          { ...pose(end,start,Math.min(end.width,end.height)/2,1), opacity:0 }
        ]
        return { frames, ms, inkMs:ms, handoff:trigger.animate([{ opacity },{}], { duration:ms, id:'vq-menu-return' }) }
      }
      const ms = union.touchExit
      const frames = mobileFrames(end, end, start, previous?.x ?? 34, false, up)
      Object.assign(frames[0]!, { opacity:alpha, borderRadius })
      return { frames, ms, inkMs:ms * .31, handoff:trigger.animate(handoff(false, opacity), { duration:ms, id:'vq-menu-return' }) }
    }
    if (trigger.classList.contains('vq-menu-source')) {
      const ms = menu.touchExit
      const frames = exitFrames(start, end, up, alpha, borderRadius)
      const recover = trigger.animate([
        { opacity }, { opacity:0, offset:.52 }, { opacity:.88, offset:.756, easing:revealCurve }, { opacity:1 }
      ], ms)
      return { frames, ms, inkMs:ms * .409, handoff:recover }
    }
  }
  const frames = [{ opacity: 1 }, { opacity: 1, offset: .08 }, { opacity: .86, offset: .22 },
    { opacity: .54, offset: .36 }, { opacity: .3, offset: .5 }, { opacity: .09, offset: .71 },
    { opacity: .03, offset: .88 }, { opacity: 0 }]
  return { frames, ms: menu.exit }
}

function exitFrames(start: Box, end: Box, up: boolean, alpha: number, borderRadius: string): Keyframe[] {
  const sign = up ? -1 : 1
  const bead = { left: end.left + (end.width - 104) / 2, top: end.top + (end.height - 94) / 2 + 24*sign, width: 104, height: 94 }
  const stem = { left: end.left + (end.width - 85) / 2, top: end.top + (end.height - 76) / 2 + 8*sign, width: 85, height: 76 }
  const radius = Math.min(end.width,end.height)/2
  return [
    { transform: 'none', opacity: alpha, borderRadius, easing: seatCurve },
    { transform: 'scale(.972)', opacity: alpha*.99, offset: .33, easing: 'cubic-bezier(.34,0,.73,.52)' },
    { transform: 'scale(.94)', opacity: alpha*.99, offset: .409, borderRadius, easing: 'cubic-bezier(.54,.01,.32,1)' },
    { ...pose(bead,start,47,.53,contactCurve), opacity: alpha*.94 },
    { ...pose(stem,start,38,.593,'cubic-bezier(.18,.52,.32,1)'), opacity: alpha*.88 },
    { ...pose(end,start,radius,.844,revealCurve), opacity: alpha*.21 },
    { ...pose(end,start,radius,1), opacity: 0 },
  ]
}
