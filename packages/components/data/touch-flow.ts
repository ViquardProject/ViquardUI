import { listen } from './data-events.js'
import { glassAllowed } from '../../dom/preferences.js'
import { dragStrain } from '../../dom/strain.js'

type Bounds={handle:HTMLElement,min:number,max:number,initial:number}

export function setLimits({handle,min,max,initial}:Bounds) {
  if (![min, max, initial].every(Number.isFinite) || initial < min || initial > max || min < 0 || max > 100) {
    throw new RangeError('Invalid divider bounds')
  }
  handle.setAttribute('aria-valuemin', String(min))
  handle.setAttribute('aria-valuemax', String(max))
}

export function dividerKeys({ handle, min, max, initial }: Bounds, signal: AbortSignal, direction: () => number,
  read: () => number, set: (value: number) => void) {
  listen(signal, handle, 'keydown', event => {
    if (event.key === 'Home') set(min)
    else if (event.key === 'End') set(max)
    else if (event.key === 'ArrowLeft') set(read() - direction() * 5)
    else if (event.key === 'ArrowRight') set(read() + direction() * 5)
    else if (event.key === 'Enter') set(initial)
    else return
    event.preventDefault()
  })
}

// Lift only the moving row's backing. Text and touch targets retain their
// sizes, and the backing remains occlusive until the labels have cleared.
const plates=new WeakMap<HTMLElement,ReturnType<typeof dragStrain>>()
export function holdRow(item:HTMLElement,offset:number,signal:AbortSignal) {
  if(Math.abs(offset)>.02) {
    item.style.setProperty('--vq-row-shift',offset+'px')
    item.setAttribute('data-dragging','')
  }
  if(!glassAllowed()||signal.aborted)return
  let strain=plates.get(item)
  if(!strain){
    strain=dragStrain(item,signal,(xx,_xy,yy)=>{
      if(xx===1&&yy===1)item.style.removeProperty('--vq-row-stretch')
      else item.style.setProperty('--vq-row-stretch',(1+(xx-1)*.18)+' '+(1+(yy-1)*.5))
    })
    plates.set(item,strain)
    signal.addEventListener('abort',()=>{plates.delete(item)},{once:true})
  }
  strain.start(0,offset)
  return {
    move(y:number) {
      item.setAttribute('data-lift','')
      strain.move(0,y)
    },
    release(){item.removeAttribute('data-lift')}
  }
}
