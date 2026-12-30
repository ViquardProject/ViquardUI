import { preparePullLight } from '../shared/panel-pull.js'
import { seatCurve, expandCurve, contactCurve, revealCurve } from '../../tokens/timing.js'
import { desktopMenu } from './nav-menu-trail.js'
import { desktopFlight } from './nav-menu-desktop.js'
import { menuCurves, type Box, type MenuPoint } from './nav-menu.js'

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
  menuCurves.open = (trigger,at,end,compact,panel,before) => entry(before || source(trigger,at),end,compact,panel)
  menuCurves.dismiss = (trigger,at,start,compact,panel) => exitFrames(start,source(trigger,at),compact)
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

const carried = new WeakMap<Box, { x:number, y:number, opacity:number, ink:string }>()

// A computed radius may be an interpolated CSS calc(% + px). Resolve
// both axes against the live shell before it loses its transform.
function sample(node:HTMLElement) {
  const box=node.getBoundingClientRect()
  if (!box.width || !box.height || node.hasAttribute('data-fine')) return box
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
    opacity:Number(css.opacity),ink:ink ? getComputedStyle(ink).opacity : ''})
  return box
}

function pose(box: Box, dest: Box) {
  const x = box.left - dest.left + (box.width - dest.width) / 2
  const y = box.top - dest.top + (box.height - dest.height) / 2
  return `translate(${x}px,${y}px) scale(${box.width / dest.width},${box.height / dest.height})`
}

function entry(start: Box, end: Box, contract: boolean, panel:HTMLElement): Keyframe[] {
  const previous=carried.get(start)
  panel.style.setProperty('--vq-menu-start-ink',previous?.ink || '')
  const frames: Keyframe[] = [{ transform: pose(start, end), easing: 'cubic-bezier(.36,.04,.88,.69)' }]
  if (contract) {
    const width = Math.min(75, start.width)
    const height = Math.min(66, start.height * 1.22)
    const left = start.left + (start.width - width) / 2
    const sign = end.top >= start.top - 1 ? 1 : -1
    const top = start.top + (start.height - height) / 2 + sign * 12
    // The reference menu reaches its full width at ~160 ms, expands
    // another 2.7% and settles. Preserve the existing compact press phase.
    frames.push(
      { transform: pose({ left, top, width, height }, end), offset: .075, easing: 'cubic-bezier(.3,.38,.61,.78)' },
      { transform: 'translateY(' + 8 * sign + 'px) scale(.65, .99)', offset: .16 },
      { transform: 'translateY(' + 9 * sign + 'px) scale(.85, 1.05)', offset: .285 },
      { transform: 'translateY(' + 4 * sign + 'px) scale(1, 1.026)', offset: .425, easing: expandCurve },
      { transform: 'scale(1.027, 1.015)', offset: .58, easing: seatCurve },
    )
  } else {
    frames[0]!.easing = 'cubic-bezier(.18,.7,.36,1)'
    // A drill-down or reversal continues the visible shell. Only a fresh
    // presentation needs a crest, especially when both levels are as wide.
    if(previous) {
      const { x, y, opacity }=previous
      Object.assign(frames[0]!,{opacity,borderRadius:`${x*end.width/start.width}px / ${y*end.height/start.height}px`})
      frames.push({ transform:'none',opacity:1,borderRadius:getComputedStyle(panel).borderTopLeftRadius })
      return frames
    }
    if (panel.dataset.flow === 'open') frames.push({ transform: 'scale(1.018, 1.015)', offset: .68, easing: seatCurve })
  }
  frames.push({ transform: 'none' })
  return frames
}


function exitFrames(start: Box, end: Box, compact: boolean): Keyframe[] {
  if (!compact || !end.width || end.top + end.height < 0 || end.top >= innerHeight) {
    return [{ opacity: 1 }, { opacity: 1, offset: .08 }, { opacity: .86, offset: .22 },
      { opacity: .54, offset: .36 }, { opacity: .3, offset: .5 }, { opacity: .09, offset: .71 },
      { opacity: .03, offset: .88 }, { opacity: 0 }]
  }
  const bead = { left: end.left + (end.width - 104) / 2, top: end.top + 4, width: 104, height: 94 }
  const stem = { left: end.left + (end.width - 85) / 2, top: end.top - 3, width: 85, height: 76 }
  const previous=carried.get(start)
  const alpha=previous?.opacity ?? 1
  const borderRadius=previous ? `${previous.x}px / ${previous.y}px` : '34px'
  return [
    { transform: 'none', opacity: alpha, borderRadius, easing: seatCurve },
    { transform: 'scale(.972)', opacity: alpha*.99, offset: .33, easing: 'cubic-bezier(.34,0,.73,.52)' },
    { transform: 'scale(.94)', opacity: alpha*.99, offset: .409, borderRadius, easing: 'cubic-bezier(.54,.01,.32,1)' },
    { transform: pose(bead, start), opacity: alpha*.94, offset: .53, borderRadius:'50%', easing: contactCurve },
    { transform: pose(stem, start), opacity: alpha*.88, offset: .593, easing: 'cubic-bezier(.18,.52,.32,1)' },
    { transform: pose(end, start), opacity: alpha*.21, offset: .844, easing: revealCurve },
    { transform: pose(end, start), opacity: 0, borderRadius:'50%' },
  ]
}
