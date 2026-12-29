import { albumMotion } from './reflow.js'
import { glassAllowed, watchPreferences } from '../../packages/dom/preferences.js'
import { previewPixels } from '../../packages/tokens/budget.js'
import { bindAdjust } from '../../packages/components/adjust.js'
import { contextMenu, contentMotion, popover } from '../../packages/components/nav.js'
import { settingGlass, needsProjection } from './setting-glass.js'
import { glyph } from './icons.js'
import { part } from './nav-parts.js'
import { artwork, bindStrip, commands, disclosure, group, pressed, row, strip, tool, type Scene } from './studio-parts.js'
import { player, lengths } from './studio-audio.js'
import { transport, volume, playbackOrder, details, type Playback } from './studio-music-controls.js'

const records = [
  ['coast','海岸线','Lumen','Coastline'],
  ['night','蓝调时刻','Aya Lin','After Hours'],
  ['sun','夏至','Oriel','Solstice'],
  ['motion','慢镜头','Aya Lin','Slow Motion'],
  ['hour','午后四点','Oriel','4 PM'],
  ['homeward','回航','Lumen','Homeward'],
] as const
type Library = Playback & {
  likes: Set<number>, at: number, list: boolean, liked: boolean
}
const stamp = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2,'0')

function track(index: number, mode: 'record' | 'single' | 'song') {
  const cover = mode !== 'song'
  const [id,name,artist,title] = records[index]!
  const menu = mode + '-' + index
  return `<div class="${cover ? 'song-cover' : 'song-row'}" data-song="${index}">
    <button type="button" class="song-play vq-action" aria-label="播放${name}">
      <img draggable="false" data-cover="${id}" alt="">
      <span class="song-caption"><strong>${mode === 'record' ? title : name}</strong><span>${artist}</span></span>
      ${cover ? `<span class="cover-play">${glyph('play-fill')}</span>` : `<span class="song-album">${title}</span>`}
    </button>
    ${cover ? '' : tool('favorite','收藏' + name,'heart') + '<span class="song-time">' + stamp(lengths[index]!) + '</span>'}
    ${tool('more',name + '的更多操作','dots-three',disclosure(menu))}
    ${commands(menu,name + '的操作',row('play','播放','play-fill') +
      row('next','下一首播放','queue') + row('later','最后播放','playlist') +
      row('heart','收藏','heart','data-section'))}
    </div>`
}

function playlist(root: HTMLElement, signal: AbortSignal, state: Library, play: (n: number) => void) {
  const panel = part(root,'#music-queue')
  const control = part(root,'[data-tool=queue]')
  const list = part(panel,'.song-upcoming')
  const clear = part<HTMLButtonElement>(panel,'[data-clear]')
  const layer = popover(control,panel,signal)
  function update() {
    const pending = state.queue.length
    list.innerHTML = state.queue.map((index,i) => {
      const title = records[index]![1]
      return `<div><button type="button" class="vq-action" data-vq-elastic="row" data-start="${i}">${title}</button><button type="button" class="vq-action" data-drop="${i}" aria-label="移除${title}">${glyph('x',15)}</button></div>`
    }).join('') || '<p>待播清单为空</p>'
    control.toggleAttribute('data-pending',!!pending)
    clear.disabled = !pending
    if (layer.isOpen()) layer.place()
  }
  panel.addEventListener('click', e => {
    const button = e.target instanceof Element && e.target.closest('button')
    if (!button) return
    if (button === clear) state.queue.length = 0
    else if (button.dataset.start) {
      play(state.queue.splice(0, Number(button.dataset.start)+1).pop()!)
      layer.close(true)
    } else state.queue.splice(Number(button.dataset.drop),1)
    update()
    if (!state.queue.length) layer.close(true)
    else if (layer.isOpen()) part(list,'button').focus({preventScroll:true})
  }, {signal})
  update()
  return update
}

function seekbar(bar: HTMLElement, state: Library, signal: AbortSignal, seek: () => void) {
  const time = part<HTMLInputElement>(bar,'.song-seek input')
  const rail = part(bar,'.song-seek .vq-adjust-axis')
  const elapsed = part(bar,'.song-seek > span')
  const duration = part(bar,'.song-seek > span:last-child')
  function display(value: number) {
    state.at = value
    const label = stamp(value)
    time.setAttribute('aria-valuetext',label)
    if (elapsed.textContent !== label) elapsed.textContent = label
  }
  time.addEventListener('input', () => display(time.valueAsNumber),{signal})
  time.addEventListener('change', () => {
    display(time.valueAsNumber)
    seek()
  },{signal})
  return (value: number, reset = false) => {
    // The audio clock must not cancel an in-flight gesture or restart audio on each drag sample.
    if (!reset && rail.hasAttribute('data-holding')) return
    if (reset) {
      time.max = String(lengths[state.index])
      duration.textContent = stamp(Number(time.max))
    }
    time.valueAsNumber = value
    time.dispatchEvent(new Event('vq-sync'))
    display(value)
  }
}

function syncTitles(root: HTMLElement, state: Library, running: boolean) {
  root.querySelectorAll<HTMLElement>('[data-song]').forEach(song => {
    const active = running && Number(song.dataset.song) === state.index
    if (song.hasAttribute('data-playing') === active) return
    song.toggleAttribute('data-playing',active)
    const name = records[Number(song.dataset.song)]![1]
    part(song,'.song-play').setAttribute('aria-label',(active ? '暂停' : '播放') + name)
    const cmd = part(song,'[data-value="play"]')
    cmd.innerHTML = glyph(active ? 'pause-fill' : 'play-fill',18) + (active ? '暂停' : '播放')
    const symbol = song.querySelector('span.cover-play')
    if (symbol) symbol.innerHTML = glyph(active ? 'pause-fill' : 'play-fill')
  })
}

function playback(root: HTMLElement, signal: AbortSignal, state: Library, error: () => void) {
  const bar = part(root,'.song-panel')
  const order = playbackOrder(bar,state,signal)
  details(bar,signal)
  const progress = seekbar(bar,state,signal,() => {
    if (running) void audio.play(state.index,state.at,state.volume / 100).catch(failed)
  })
  const enter = contentMotion(signal)
  const audio = player(signal, progress, () => {
    const next = order.next(true)
    if (next !== undefined) return play(next)
    running = false
    state.at = 0
    refresh()
  })
  const sync = playlist(root,signal,state,play)
  let running = false
  volume(root,signal,state,(level,switchClock) => {
    if (running && switchClock) void audio.play(state.index,state.at,level).catch(failed)
    else audio.volume(level)
  })
  function failed() {
    running = false
    refresh()
    error()
  }
  function refresh() {
    const [art,name,artist] = records[state.index]!
    const current = part(bar,'.song-current')
    if (current.dataset.track !== art) {
      current.dataset.track = art
      part<HTMLImageElement>(current,'img').src = artwork(art)
      part(current,'strong').textContent = name
      part(current,'small').textContent = artist
    }
    const btn = part(bar,'[data-tool=play]')
    btn.innerHTML = glyph(running ? 'pause-fill' : 'play-fill',24)
    btn.setAttribute('aria-label',btn.dataset.vqTip = running ? '暂停' : '播放')
    progress(state.at,true)
    syncTitles(root,state,running)
    sync()
  }
  function play(n: number, toggle = false, direction = 1) {
    const changed = n !== state.index
    if (changed || !toggle || state.at >= lengths[n]!) state.at = 0
    running = changed || !toggle || !running
    state.index = n
    if (running) void audio.play(n,state.at,state.volume / 100).catch(failed)
    else audio.stop()
    refresh()
    if (changed) enter(part(bar,'.song-current'),direction,6)
  }
  part(bar,'[data-tool=play]').addEventListener('click', () => play(state.index,true), {signal})
  part(bar,'[data-tool=prev]').addEventListener('click', () => play(order.previous(),false,-1), {signal})
  part(bar,'[data-tool=next]').addEventListener('click',() => play(order.next(false)!),{signal})
  refresh()
  return {play,sync}
}

function feedback(root: HTMLElement, signal: AbortSignal) {
  const notice = part(root,'#music-feedback')
  let timer = 0
  const notify = (message: string) => {
    clearTimeout(timer)
    notice.textContent = message
    timer = window.setTimeout(() => { notice.textContent = '' },2100)
  }
  signal.addEventListener('abort', () => clearTimeout(timer), {once:true})
  return notify
}

function playerGlass(root: HTMLElement, signal: AbortSignal) {
  const bar = part(root,'.song-panel')
  const project = settingGlass(bar,signal)
  const nativeBlur = !needsProjection()
  let previous = ''
  function fit() {
    const pixels = (bar.offsetWidth + 72) * (bar.offsetHeight + 72) * (devicePixelRatio || 1) ** 2
    const {tier} = document.documentElement.dataset
    const live = nativeBlur && pixels <= (tier === 'L2' ? previewPixels.finePlayer : previewPixels.player)
    bar.toggleAttribute('data-live', live)
    const next = !glassAllowed() ? 'off' : live ? 'rim' : 'on'
    if (previous !== next) project(next !== 'off')
    previous = next
  }
  fit()
  watchPreferences(fit,signal)
  const mode = new MutationObserver(fit)
  mode.observe(document.documentElement,{attributeFilter:['data-collapsed']})
  signal.addEventListener('abort', () => mode.disconnect(), {once:true})
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : undefined
  observer?.observe(bar)
  window.addEventListener('resize',fit,{signal})
  signal.addEventListener('abort', () => observer?.disconnect(), {once:true})
}

function library(root: HTMLElement, signal: AbortSignal, state: Library) {
  const shelf = part(root,'.song-library')
  const arrange=albumMotion(shelf,signal)
  bindAdjust(part(root,'#lab-studio'),signal)
  playerGlass(root,signal)
  const notify = feedback(root,signal)
  const {play,sync} = playback(root,signal,state,() => notify('无法播放声音，请检查浏览器的声音权限'))
  const tracks = Array.from(root.querySelectorAll<HTMLElement>('[data-song]'))
  function update() {
    pressed(root,'grid',!state.list)
    pressed(root,'list',state.list)
    pressed(root,'likes',state.liked)
    part(shelf,'.song-highlights').hidden = state.list || state.liked
    part(shelf,'h2[data-songs]').textContent = state.liked ? '个人收藏' : '歌曲'
    part(shelf,'[data-no-songs]').hidden = !state.liked || !!state.likes.size
    for (const item of tracks) {
      const index = Number(item.dataset.song)
      const like = state.likes.has(index)
      item.hidden = state.liked && !like
      const btn = item.querySelector<HTMLElement>('[data-tool=favorite]')
      if (btn) {
        btn.innerHTML = glyph(like ? 'heart-fill' : 'heart',17)
        btn.setAttribute('aria-pressed',String(like))
      }
      part(item,'[data-value=heart]').innerHTML = glyph(like ? 'heart-fill' : 'heart',18) + (like ? '取消收藏' : '收藏')
    }
  }
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-cover]')) img.src = artwork(img.dataset.cover!)
  for (const item of tracks) {
    const index = Number(item.dataset.song)
    const favorite = () => {
      if (state.likes.has(index)) state.likes.delete(index)
      else state.likes.add(index)
      if(state.liked) arrange(update)
      else update()
      if (item.hidden) part(root,'[data-tool=likes]').focus({preventScroll:true})
    }
    item.querySelector('button[data-tool=favorite]')?.addEventListener('click',favorite,{signal})
    part(item,'.song-play').addEventListener('click', () => play(index,true), {signal})
    contextMenu(item,part(item,'[data-tool=more]'),part(item,'[role=menu]'),signal, key => {
      if (key === 'heart') favorite()
      else if (key === 'play') play(index,true)
      else {
        if (key === 'next') state.queue.unshift(index)
        else state.queue.push(index)
        sync()
        notify(records[index]![1] + (key === 'next' ? ' 将在下一首播放' : ' 已加入待播清单'))
      }
    })
  }
  bindStrip(root,'music-tools',signal,key => {
    if (key === 'likes') state.liked = !state.liked
    else { state.liked = false; state.list = key === 'list' }
    arrange(update)
  })
  update()
}

export function music(): () => Scene {
  const state: Library = { likes:new Set([1,4]), queue:[], index:0, at:0, volume:36, audible:36,
    order:lengths.map((_,i) => i), shuffled:false, repeat:0, list:false, liked:false }
  return () => ({
    title:'音乐资料库',
    tools:strip('music-tools','音乐显示方式',group(2,tool('grid','专辑视图','squares-four'),tool('list','歌曲列表','rows')) +
      group(1,tool('likes','仅显示收藏','heart'))),
    html: `<div class="song-library">
      <div class="song-highlights"><h2>精选专辑</h2>
        <div class="song-sleeves">${[0,1,2].map(i => track(i,'record')).join('')}</div>
        <h2>单曲推荐</h2>
        <div class="song-sleeves song-singles">${[5,1,3,4,0].map(i => track(i,'single')).join('')}</div></div>
      <h2 data-songs>歌曲</h2><p hidden data-no-songs>还没有收藏。点按爱心来收藏歌曲。</p>
      ${records.map((_,i) => track(i,'song')).join('')}
    </div>${transport()}`,
    bind: (root, signal) => library(root,signal,state),
  })
}
