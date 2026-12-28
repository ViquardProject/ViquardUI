import { calendar as msFor, revealCurve } from '../../tokens/timing.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { motionAllowed as calendarMotion, watchMotion } from '../../dom/preferences.js'
import { rubber } from '../../core/elastic.js'
import { intent } from '../../core/adjust.js'
import { listen } from './data-events.js'
export { watchMotion, calendarMotion }

// Anchor the year/month switch to the focused day or tapped month.
// Fractions remain valid when four taller rows replace the month grid.
export function cellClip(grid: HTMLElement, button?: HTMLElement) {
  if (!button || !calendarMotion()) return
  const r = grid.getBoundingClientRect(), cell = button.getBoundingClientRect()
  if (!cell.width || !r.width || !r.height) return
  const insets = [(cell.top - r.top) / r.height, (r.right - cell.right) / r.width,
    (r.bottom - cell.bottom) / r.height, (cell.left - r.left) / r.width]
  return 'inset(' + insets.map(n => 100 * Math.max(0, n) + '%').join(' ') + ' round 14px)'
}

export function monthMotion(grid: HTMLElement, signal: AbortSignal) {
  let active: Animation | undefined
  const stop = () => active?.cancel()
  signal.addEventListener('abort', stop, { once: true })
  return (direction: number, origin?: string) => {
    if(swapping.has(grid))return
    sweeps.get(grid)?.clear()
    // Reused grid slots are different dates. Resolve their new styles
    // before introducing the new month, without carrying old cell fades.
    grid.setAttribute('data-turn','')
    void grid.offsetWidth
    grid.removeAttribute('data-turn')
    const previous = active && active.playState !== 'finished' && active.playState !== 'idle'
    const style = getComputedStyle(grid)
    const full = 'inset(0% 0% 0% 0% round 0px)'
    const first = previous ? { opacity: Number(style.opacity), transform: style.transform, clipPath: style.clipPath } :
      { opacity: direction ? .52 : .34, transform: 'translateX(' + direction * 18 + '%)', clipPath: origin ?? full }
    stop()
    if (!calendarMotion() || !grid.animate || signal.aborted) return
    active = grid.animate([first,
      { opacity: 1, transform: 'none', clipPath: full },
    ], { duration: msFor.month + (direction ? 0 : 57), easing: direction ? 'cubic-bezier(.18,.77,.25,1)' : revealCurve })
    active.id = direction ? 'vq-month' : 'vq-period'
    watchMotion(active)
  }
}

// The painted month follows the finger until release. A month change
// replaces the interactive grid synchronously but keeps the old ink for
// one moving seam. Move entire weeks together so a date never repeats
// inside a week while two months have different weekday offsets.
const swapping = new WeakSet<HTMLElement>()
const sweeps = new WeakMap<HTMLElement,{clear:()=>void,before:string|null,old:HTMLElement}>()
function turnTouch(grid:HTMLElement,signal:AbortSignal,step:number,turn:(step:number)=>void) {
  if(!calendarMotion()||!grid.animate||!grid.parentElement)return turn(step)
  const previous=sweeps.get(grid)
  // A reverse swipe may arrive while both months are still visible.
  // Exchange their offsets along with their roles at the handoff.
  const nextPosition=previous&&getComputedStyle(previous.old).translate
  const priorPosition=previous&&getComputedStyle(grid).translate
  const old=grid.cloneNode(true) as HTMLElement
  old.removeAttribute('id')
  old.removeAttribute('data-dragging')
  old.removeAttribute('role')
  old.removeAttribute('aria-label')
  old.toggleAttribute('inert',true)
  old.setAttribute('aria-hidden','true')
  old.setAttribute('data-sweep','')
  for(const cell of old.querySelectorAll('[data-date],[id]')){
    cell.removeAttribute('data-date')
    cell.removeAttribute('id')
  }
  const before=grid.getAttribute('aria-label')
  swapping.add(grid)
  try{turn(step)}finally{swapping.delete(grid)}
  if(before===grid.getAttribute('aria-label'))return
  const reversing=previous?.before===grid.getAttribute('aria-label')
  previous?.clear()
  grid.after(old)
  void old.offsetWidth
  const options={duration:268,easing:'cubic-bezier(.24,.04,.21,1)'}
  const start=reversing&&nextPosition?nextPosition:step*105+'%'
  const out=reversing&&priorPosition?priorPosition:'0%'
  const a=grid.animate([{translate:start},{translate:'0%'}],options)
  const b=old.animate([{translate:out},{translate:-step*105+'%'}],{...options,fill:'forwards'})
  a.id=b.id='vq-month-seam'
  const clear=()=>{
    if(sweeps.get(grid)?.clear!==clear)return
    sweeps.delete(grid)
    signal.removeEventListener('abort',clear)
    a.cancel()
    b.cancel()
    old.remove()
  }
  sweeps.set(grid,{clear,before,old})
  signal.addEventListener('abort',clear,{once:true})
  watchMotion(a)
  watchMotion(b)
  void a.finished.then(clear,clear)
}

function followTouch(grid:HTMLElement,down:PointerEvent) {
  const port=grid.parentElement!
  const runs=grid.getAnimations().filter(a=>a.id==='vq-month'||'transitionProperty' in a&&a.transitionProperty==='transform')
  const seam=[grid,sweeps.get(grid)?.old].flatMap(node=>node?.getAnimations()??[]).filter(a=>a.id==='vq-month-seam')
  for(const a of seam)a.pause()
  const matrix=getComputedStyle(grid).transform
  const base=matrix==='none'?0:new DOMMatrixReadOnly(matrix).m41
  function lock(){
    port.setAttribute('data-travel','')
    port.style.setProperty('--vq-cal-drag',base+'px')
    for(const a of runs)a.cancel()
  }
  if(runs.length)lock()
  return {
    lock,
    move(x:number){
      port.style.setProperty('--vq-cal-drag',base+rubber(x-down.clientX,65,.51)+'px')
    },
    end(){
      for(const a of seam)if(a.playState==='paused')a.play()
      port.removeAttribute('data-travel')
      port.style.removeProperty('--vq-cal-drag')
    }
  }
}

function day(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLButtonElement>('button[data-date]:enabled') : null
}

function follow(grid: HTMLElement, down: PointerEvent) {
  const touch = down.pointerType === 'touch'
  const drag = touch && calendarMotion() ? followTouch(grid,down) : undefined
  const scope = new AbortController()
  let locked = false
  let frame: number | undefined
  let latest = down
  let aim = day(down.target)
  aim?.setAttribute('data-aim', '')
  function show() {
    frame = undefined
    if (touch) {
      drag?.move(latest.clientX)
    } else {
      const target = day(document.elementFromPoint(latest.clientX, latest.clientY))
      aim?.removeAttribute('data-aim')
      aim = target && grid.contains(target) ? target : null
      aim?.setAttribute('data-aim', '')
    }
  }
  function move(event: PointerEvent) {
    latest = event
    if (!locked) {
      const dx = latest.clientX - down.clientX, dy = latest.clientY - down.clientY
      const decision = touch ? intent(dx, dy, true) : Math.hypot(dx, dy) > 4 ? 'drag' : 'wait'
      if (decision !== 'drag') return decision
      locked = true
      if (touch) {
        aim?.removeAttribute('data-aim')
        grid.toggleAttribute('data-dragging', true)
        drag?.lock()
      }
      if (event.type === 'pointermove' && grid.setPointerCapture) {
        try { grid.setPointerCapture(down.pointerId) } catch { return 'cancel' }
      }
    }
    if (touch) show()
    else if (event.type === 'pointermove' && frame === undefined) frame = requestFrame(show)
    return 'drag'
  }
  function end() {
    scope.abort()
    if (frame !== undefined) cancelFrame(frame)
    aim?.removeAttribute('data-aim')
    grid.removeAttribute('data-dragging')
    drag?.end()
    if (grid.hasPointerCapture?.(down.pointerId)) grid.releasePointerCapture(down.pointerId)
  }
  return { move, end, signal: scope.signal }
}

export function trackCalendar(
  grid: HTMLElement, signal: AbortSignal, pick: (value: string) => void, turn: (step: number) => void,
) {
  let stop: (() => void) | undefined
  let suppress = false
  listen(signal, grid.parentElement!, 'pointerdown', down => {
    if(!(down.target instanceof Node && grid.contains(down.target)) && down.pointerType!=='touch')return
    if (!down.isPrimary || down.button || stop) return
    suppress = false
    const drag = follow(grid, down)
    const cancel = () => {
      suppress = true
      drag.end()
      stop = undefined
    }
    stop = cancel
    function sample(event: PointerEvent) {
      if (event.pointerId !== down.pointerId) return
      const state = drag.move(event)
      if (state === 'cancel') return cancel()
      if (event.type !== 'pointerup') return
      const touch=down.pointerType==='touch'
      const dx=down.clientX-event.clientX
      if(state==='drag'&&touch&&Math.abs(dx)>38)turnTouch(grid,signal,Math.sign(dx),turn)
      drag.end()
      stop = undefined
      if (state !== 'drag') return
      suppress = true
      if (!touch) {
        const target = day(document.elementFromPoint(event.clientX, event.clientY))
        if (target?.dataset.date && grid.contains(target)) pick(target.dataset.date)
      }
    }
    listen(drag.signal, document, 'pointermove', sample)
    listen(drag.signal, document, 'pointerup', sample)
    listen(drag.signal, document, 'pointercancel', event => { if (event.pointerId === down.pointerId) cancel() })
    listen(drag.signal, grid, 'lostpointercapture', event => { if (event.target === grid) cancel() })
    listen(drag.signal, window, 'blur', cancel)
  })
  listen(signal, grid, 'click', event => {
    if (suppress && event.detail) return
    const key = day(event.target)?.dataset.date
    if (key) pick(key)
  })
  signal.addEventListener('abort', () => stop?.(), { once: true })
}
