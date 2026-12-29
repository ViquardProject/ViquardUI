import { motion } from '../../packages/tokens/index.js'
import { sliderMarkup } from '../../packages/components/adjust.js'
import { layoutMotion, popover } from '../../packages/components/nav.js'
import { glyph, skipIcon } from './icons.js'
import { part } from './nav-parts.js'
import { lengths } from './studio-audio.js'
import { tool } from './studio-parts.js'

export type Playback = {
  index: number, queue: number[], volume: number, audible: number,
  order: number[], shuffled: boolean, repeat: number
}

function skip(previous: boolean) {
  return tool(previous ? 'prev' : 'next',previous ? '上一首' : '下一首','','',skipIcon())
}

export function transport() {
  return `<div class="song-panel" data-vq-shell role="group" aria-label="正在播放">
    ${tool('shuffle','随机播放','shuffle','id="song-mix"')}
    <span class="song-buttons">${skip(true)}${tool('play','播放','play-fill')}${skip(false)}</span>
    ${tool('repeat','循环播放','repeat','id="song-loop"')}
    <span class="song-current">
      <img alt="" draggable="false"><span><strong></strong><small></small></span>
      ${tool('details','播放控制','caret-down','aria-controls="song-mix song-loop song-seek song-gain" aria-expanded="false"')}
    </span>
    <div class="song-seek vq-media-seek" id="song-seek" data-seekbar><span></span>
      ${sliderMarkup({label:'播放进度',value:0,max:lengths[0]!,step:.1,unit:' 秒',compact:true,trackAction:'seek'})}
      <span></span></div>
    ${tool('queue','待播清单','playlist','aria-controls="music-queue" aria-expanded="false"')}
    ${tool('volume','调节音量','speaker-high','id="song-gain" aria-controls="music-volume" aria-expanded="false"')}
  </div>
  <section hidden id="music-queue" aria-label="待播清单" class="vq-float vq-callout"><div>
    <strong>待播清单</strong><div class="song-upcoming"></div><button type="button" class="vq-action" data-clear>清空待播清单</button>
  </div></section>
  <section hidden id="music-volume" aria-label="音量" class="vq-float vq-callout"><div class="vq-media-seek">
    ${tool('mute','静音','speaker-high')}
      ${sliderMarkup({label:'播放器音量',value:36,unit:'%',compact:true,trackAction:'seek'})}
      <output></output>
  </div></section>
  <p role="status" id="music-feedback"></p>`
}

export function volume(root: HTMLElement, signal: AbortSignal, state: Playback,
  setLevel: (level:number, switchClock:boolean) => void) {
  const panel = part(root,'#music-volume')
  const btn = part(root,'[data-tool=volume]')
  popover(btn,panel,signal)
  const level = part<HTMLInputElement>(panel,'input')
  const mute = part(panel,'[data-tool=mute]')
  let muted: boolean | undefined
  function update(value: number) {
    const switchClock = !state.volume !== !value
    state.volume = value
    setLevel(value / 100,switchClock)
    part(panel,'output').textContent = value + '%'
    if (level.valueAsNumber !== value) {
      level.valueAsNumber = value
      level.dispatchEvent(new Event('vq-sync'))
    }
    if (value) state.audible = value
    if (muted === !value) return
    muted = !value
    mute.setAttribute('aria-label',mute.dataset.vqTip = value ? '静音' : '取消静音')
    mute.innerHTML = btn.innerHTML = glyph(value ? 'speaker-high' : 'speaker-slash')
  }
  level.addEventListener('input', () => update(level.valueAsNumber), {signal})
  mute.addEventListener('click', () => {
    update(state.volume ? 0 : state.audible)
  }, {signal})
  update(state.volume)
}

/** Keep the same slider and its audio clock when the compact layout folds. */
export function details(bar: HTMLElement, signal: AbortSignal) {
  const button = part(bar,'[data-tool=details]')
  const morph = layoutMotion(bar,signal)
  const narrow = matchMedia('(max-width:600px)')
  const extra = bar.querySelectorAll<HTMLElement>('#song-mix,#song-loop,#song-seek,#song-gain')
  let timer = 0
  function toggle(expanded: boolean, animate = true) {
    clearTimeout(timer)
    button.setAttribute('aria-expanded',String(expanded))
    button.setAttribute('aria-label',button.dataset.vqTip = expanded ? '收起播放控制' : '展开播放控制')
    const apply = () => {
      delete bar.dataset.folding
      extra.forEach(el => { el.inert = false })
      bar.toggleAttribute('data-expanded',expanded)
    }
    if (!animate || expanded === bar.hasAttribute('data-expanded')) return apply()
    const { tier, motion: mode } = document.documentElement.dataset
    if (expanded || tier === 'L0' || mode === 'reduce' || document.hidden) return morph(apply)
    // Retire the second row before changing grid tracks. A second tap cancels
    // the fold, without cloning controls or restarting an active audio clock.
    bar.dataset.folding = ''
    extra.forEach(el => { el.inert = true })
    timer = window.setTimeout(() => morph(apply),motion.press.ms)
  }
  button.addEventListener('click', () => toggle(button.getAttribute('aria-expanded') !== 'true'), {signal})
  bar.addEventListener('keydown',e => {
    if (e.key !== 'Escape' || e.defaultPrevented || button.getAttribute('aria-expanded') !== 'true') return
    e.preventDefault()
    button.focus({preventScroll:true})
    toggle(false)
  },{signal})
  function fit() {
    const focused = Array.from(extra).some(el => el.matches(':focus-within,[aria-expanded=true]'))
    toggle(narrow.matches && focused,false)
  }
  signal.addEventListener('abort',() => clearTimeout(timer),{once:true})
  narrow.addEventListener('change',fit,{signal})
  fit()
}

export function playbackOrder(bar: HTMLElement, state: Playback, signal: AbortSignal) {
  const shuffle = part(bar,'[data-tool=shuffle]')
  const repeat = part(bar,'[data-tool=repeat]')
  function refresh() {
    shuffle.setAttribute('aria-pressed',String(state.shuffled))
    const label = ['开启列表循环','切换到单曲循环','关闭单曲循环'][state.repeat]!
    repeat.setAttribute('aria-label',repeat.dataset.vqTip = label)
    repeat.setAttribute('aria-pressed',String(!!state.repeat))
    repeat.innerHTML = glyph(state.repeat === 2 ? 'repeat-once' : 'repeat')
  }
  shuffle.addEventListener('click',() => {
    state.shuffled = !state.shuffled
    state.order = lengths.map((_,i) => i)
    if (state.shuffled) {
      // Keep the current track at the head and visit every other track once.
      const rest = state.order.filter(index => index !== state.index)
      state.order = [state.index]
      while (rest.length) state.order.push(rest.splice(Math.floor(Math.random()*rest.length),1)[0]!)
    }
    refresh()
  },{signal})
  repeat.addEventListener('click',() => {
    state.repeat = (state.repeat + 1) % 3
    refresh()
  },{signal})
  refresh()
  return {
    previous: () => state.order[(state.order.indexOf(state.index) + state.order.length - 1) % state.order.length]!,
    next(automatic: boolean) {
      if (automatic && state.repeat === 2) return state.index
      const at = state.order.indexOf(state.index)
      return state.queue.shift() ?? state.order[at+1] ?? (automatic && !state.repeat ? undefined : state.order[0])
    },
  }
}
