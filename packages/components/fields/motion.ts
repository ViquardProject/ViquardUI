import { glassAllowed, interruption, motionAllowed, watchMotion, watchPreferences } from '../../dom/preferences.js'
import { localPixels, opticsLimits } from '../../tokens/budget.js'
import { backdropLens } from '../shared/facet.js'

// Normalized tap centre (70–375 ms) and press width (18–295 ms) fitted to
// tests/fixtures/switch-motion.json. Durations scale with travel on these fields.
export const travel='cubic-bezier(.374,.205,.196,1)'

// Keep one local map per moving surface. The outer panel has its own lighting.
// Do not read or clone inputs: only the compositor can see the live backdrop.
const lenses = new Map<HTMLElement,number>()
export function illuminate(node:HTMLElement) {
  let release:(()=>void) | undefined
  function clear() {
    if(!release)return
    release()
    release=undefined
    lenses.delete(node)
  }
  function sync() {
    if(!glassAllowed() || document.documentElement.dataset.tier!=='L2') return clear()
    if(release || lenses.has(node) || !node.isConnected || lenses.size>=opticsLimits.maxShapes-1)return
    const box=node.getBoundingClientRect()
    const cost=box.width*box.height*devicePixelRatio**2
    const busy=Array.from(lenses.values()).reduce((sum,px)=>sum+px,0)
    if(!cost || busy+cost>localPixels.highlight)return
    release=backdropLens(node,box)
    if(release)lenses.set(node,cost)
  }
  const stop=watchPreferences(sync)
  sync()
  return ()=>{ stop(); clear() }
}

/** Interrupt on a preference change or abort. Taps never wait behind a previous tap. */
export function feedback(signal:AbortSignal) {
  const animations=new Map<Element, Animation>()
  const stop=()=>{
    for(const active of animations.values()) active.cancel()
    animations.clear()
  }
  signal.addEventListener('abort',stop,{once:true})
  function play(el:Element, frames:Keyframe[], duration=180, easing=travel){
    animations.get(el)?.cancel()
    if(signal.aborted || !motionAllowed() || !el.animate) return
    const active=el.animate(frames,{duration,easing})
    animations.set(el,active)
    watchMotion(active)
    const done=()=>{if(animations.get(el)===active) animations.delete(el)}
    void active.finished.then(done,done)
    return active
  }
  return Object.assign(play,{clear:stop,stop:(node:Element)=>animations.get(node)?.cancel()})
}

export function lightBand(wheel:HTMLElement,signal:AbortSignal) {
  const lens=wheel.querySelector<HTMLElement>('i')!
  let owner:HTMLElement|undefined, release:(()=>void)|undefined
  const clear=()=>{
    delete lens.dataset.lit
    lens.style.removeProperty('--vf-contact')
    lens.style.removeProperty('--vf-speed')
    lens.style.removeProperty('scale')
    release?.()
    owner=release=undefined
    guard.disconnect()
  }
  const guard=interruption(clear,glassAllowed)
  signal.addEventListener('abort',clear,{once:true})
  return {
    start(el:HTMLElement,index:number) {
      if(signal.aborted || !glassAllowed()) return
      owner=el
      lens.style.setProperty('--vf-contact',index?'74%':'26%')
      lens.dataset.lit=''
      release ??= illuminate(lens)
      guard.start()
    },
    speed(el:HTMLElement,v:number) {
      if(owner!==el)return
      const u=Math.tanh(v/11),gain=Math.abs(u)
      lens.style.setProperty('--vf-speed',u.toFixed(3))
      lens.style.scale=(1-.012*gain)+' '+(1+.096*gain)
    },
    end(el:HTMLElement) { if(el===owner) clear() }
  }
}
