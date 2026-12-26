import { interruption, motionAllowed } from '../../dom/preferences.js'
import { cancelFrame, requestFrame } from '../../dom/scheduler.js'
import { motion } from '../../tokens/index.js'
import { listen } from './data-events.js'
import { bindToolbar } from './data-navigation.js'

interface Bounds { left:number; right:number; top:number; bottom:number }
interface BoardState {
  selection: Bounds | null
  available: Bounds
  writing: boolean
  version: string | number
  commands: readonly string[]
}

/** All bounds are CSS pixels relative to the positioning container. No
 * editor document, path data, pointer events or clipboard cross this bridge. */
export interface BoardHost {
  snapshot: () => BoardState
  active: (command:string) => boolean
  run: (command:string, version:string | number) => void
  restore: () => void
}

function locate(bar: HTMLElement, {selection,available}: BoardState) {
  const {left, right, top, bottom} = available
  const width = bar.offsetWidth, height = bar.offsetHeight
  if (selection && right-left >= width && selection.bottom > top && selection.top < bottom &&
    selection.right > left && selection.left < right) {
    const x = Math.max(left,Math.min(right-width,(selection.left+selection.right-width)/2))
    if (selection.top-height-8 >= top) return {x,y:selection.top-height-8,placement:'above'}
    if (selection.bottom+height+8 <= bottom) return {x,y:selection.bottom+8,placement:'below'}
  }
  return {x:Math.max(0,(bar.parentElement!.clientWidth-width)/2),y:0,placement:'fixed'}
}

// Seeking a running compositor animation to its reported currentTime can
// move it by a fraction of a pixel in WebKit. Give the interpolator a
// single clock so pen-down can retain the last frame without resampling.
function glide(bar: HTMLElement, dx: number, dy: number) {
  const duration = motion.morph.ms
  const animation = bar.animate([
    {transform:'translate('+dx+'px,'+dy+'px)'},
    {transform:'none'},
  ],{duration,easing:'cubic-bezier(.2,.76,.27,1)'})
  animation.pause()
  animation.currentTime = 0
  const settings = interruption(stop)
  settings.start()
  let start: number | undefined
  let frame = requestFrame(sample)
  function sample(now: number) {
    start ??= now
    if (now - start >= duration) return stop()
    animation.currentTime = now - start
    frame = requestFrame(sample)
  }
  function hold() {
    cancelFrame(frame)
    settings.disconnect()
  }
  function stop() {
    hold()
    animation.cancel()
  }
  return {hold,stop}
}

function followSelection(bar: HTMLElement, signal: AbortSignal) {
  let moving: ReturnType<typeof glide> | undefined
  let last: ReturnType<typeof locate> | undefined
  let frozen = false
  signal.addEventListener('abort',()=>moving?.stop(),{once:true})
  return (state: BoardState) => {
    if (state.writing) {
      if (!frozen) moving?.hold()
      frozen = true
      return
    }
    const target = locate(bar,state)
    const {x,y,placement} = target
    // CSSOM rounds fractional positions. An unchanged selection should not
    // restart the glide on every scroll or resize notification.
    if (!frozen && last?.x === x && last.y === y && last.placement === placement) return
    frozen = false
    const before = bar.getBoundingClientRect()
    moving?.stop()
    moving = undefined
    bar.dataset.placement = placement
    bar.style.left = x + 'px'
    bar.style.top = y + 'px'
    if (last && motionAllowed() && typeof bar.animate === 'function') {
      const after = bar.getBoundingClientRect()
      const frame = bar.parentElement!.getBoundingClientRect()
      // A previous desktop anchor can be outside the new phone viewport.
      // Begin the new movement at the closest usable edge.
      const dx = Math.max(frame.left-after.left,Math.min(frame.right-after.right,before.left-after.left))
      const dy = before.top-after.top
      if (dx || dy) moving = glide(bar,dx,dy)
    }
    last = target
  }
}

/** Reject a delayed pointer or Space activation if the selection changed
 * between press and click, even when the command name remains enabled. */
export function bindBoardTools(bar: HTMLElement, host: BoardHost, signal: AbortSignal) {
  const place = followSelection(bar,signal)
  let pending: BoardState['version'] | undefined
  let revision: BoardState['version']
  const arm = () => { pending = revision }
  const clear = () => { pending = undefined }
  listen(signal,bar,'pointerdown',arm)
  listen(signal,bar,'pointercancel',clear)
  listen(signal,bar,'keydown',e=>{ if (e.key===' ' || e.key==='Enter') arm() })
  const refresh = bindToolbar(bar,{
    active:command=>host.active(command),
    close:()=>{ clear(); host.restore() },
    run(command) {
      const state = host.snapshot()
      const pressed = pending ?? revision
      clear()
      if (!state.writing && pressed === state.version && state.commands.includes(command)) {
        host.run(command, state.version)
      }
      sync()
    }
  },signal)
  function actions() {
    for (const item of bar.querySelectorAll('button[data-action]')) item.removeAttribute('aria-pressed')
  }
  function sync() {
    if (signal.aborted) return
    const state = host.snapshot()
    revision = state.version
    bar.toggleAttribute('data-writing',state.writing)
    for (const button of bar.querySelectorAll<HTMLButtonElement>('button[data-command]')) {
      button.setAttribute('aria-disabled',String(state.writing || !state.commands.includes(button.dataset.command!)))
    }
    refresh()
    actions()
    place(state)
  }
  let frame = 0
  function follow() {
    if (!frame) frame = requestFrame(()=>{
      frame = 0
      if (bar.isConnected && !signal.aborted) place(host.snapshot())
    })
  }
  const observer = typeof ResizeObserver==='undefined' ? null : new ResizeObserver(sync)
  observer?.observe(bar.parentElement!)
  observer?.observe(bar)
  listen(signal,bar,'click',actions)
  listen(signal,window,'resize',follow)
  window.addEventListener('scroll',event=>{
    const port = event.target
    if (port === document || port === window || port instanceof Element && port.contains(bar)) follow()
  },{signal,capture:true,passive:true})
  window.visualViewport?.addEventListener('resize',follow,{signal})
  window.visualViewport?.addEventListener('scroll',follow,{signal})
  signal.addEventListener('abort',()=>{ observer?.disconnect(); cancelFrame(frame) },{once:true})
  sync()
  return sync
}
