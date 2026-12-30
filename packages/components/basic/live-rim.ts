import { lensEvent, type Thumb } from '../../dom/rail.js'
import { segmentProjection } from '../shared/segment-seam.js'
import { cancelFrame, requestFrame } from '../../dom/scheduler.js'
import { glassAllowed } from '../../dom/preferences.js'

// A button keeps its native hit box while only its ::before moves.
// Sample at that face, including the shear of a diagonal pull.
export function paintedBounds(node:HTMLElement,box:DOMRect) {
  if (node.dataset.vqFlex!=='' || !box.width || !box.height) return box
  const matrix=node.style.getPropertyValue('--vq-pull')
  if (!matrix) return box
  const m=new DOMMatrixReadOnly(matrix)
  const w=Math.abs(m.a*box.width)+Math.abs(m.c*box.height)
  const h=Math.abs(m.b*box.width)+Math.abs(m.d*box.height)
  return new DOMRect(box.left+m.e+(box.width-w)/2,box.top+m.f+(box.height-h)/2,w,h)
}

// Only cards with a finite transition stay on the frame clock. A held
// finger that has stopped moving does not start a polling loop.
export function trackMaterial(root:HTMLElement,signal:AbortSignal,projected:(card:HTMLElement)=>boolean,
  draw:(card:HTMLElement)=>void) {
  const active=new Set<HTMLElement>(), samples=new Set<HTMLElement>()
  let frame=0,queued=false
  function flush() {
    queued=false
    if(!signal.aborted && glassAllowed()){
      for(const card of samples)if(projected(card)&&card.isConnected)draw(card)
    }
    samples.clear()
  }
  function enqueue(card:HTMLElement) {
    samples.add(card)
    if(!queued){queued=true;queueMicrotask(flush)}
  }
  function sample() {
    frame=0
    if(!glassAllowed())active.clear()
    for(const card of active) {
      if(!projected(card)||!card.isConnected){active.delete(card);continue}
      enqueue(card)
      const running=card.getAnimations({subtree:true}).some(a=>{
        if(a.playState!=='running'&&!a.pending)return false
        const end=a.effect?.getComputedTiming().endTime
        return typeof end==='number'&&end>0&&end<2400
      })
      if(!running)active.delete(card)
    }
    if(active.size)frame=requestFrame(sample)
  }
  function wake(e:Event) {
    if(!(e.target instanceof Element))return
    const card=e.target.closest<HTMLElement>('.vq-glass-host')
    if(!card||!projected(card)||!glassAllowed())return
    // Direct springs publish after writing the transform. Coalesce
    // simultaneous controls and read their registered artwork before paint.
    if(e.type==='vq-material-frame'){enqueue(card);return}
    active.add(card)
    if(!frame)frame=requestFrame(sample)
  }
  for(const name of ['click','input','pointerdown','pointerup','pointercancel','keydown','keyup','toggle','transitionrun',
    'animationstart','vq-surface-change','vq-collection','vq-material-frame']){
    root.addEventListener(name,wake,{signal,passive:true,capture:true})
  }
  signal.addEventListener('abort',()=>{cancelFrame(frame);active.clear();samples.clear()},{once:true})
}

export function segmentSeam(root: HTMLElement, signal: AbortSignal) {
  const active = new WeakMap<HTMLElement,ReturnType<typeof segmentProjection>>()
  root.addEventListener(lensEvent, event => {
    const t = (event as CustomEvent<Thumb>).detail
    if (t?.kind !== 'segments' || t.element !== event.target) return
    const node = t.element
    if (!t.active || t.lift < .03 || document.documentElement.dataset.tier !== 'L1') {
      active.get(node)?.clear()
      active.delete(node)
      return
    }
    if (!active.has(node)) {
      const rail = node.closest<HTMLElement>('.vq-glass-host .vq-adjust-segments')
      if (!rail) return
      active.set(node,segmentProjection(node,rail.offsetWidth,node.offsetWidth,node.offsetHeight))
    }
    active.get(node)?.draw(t)
  }, {signal})
  signal.addEventListener('abort',()=>{
    for (const canvas of root.querySelectorAll('canvas.vq-segment-seam')) canvas.remove()
  },{once:true})
}
