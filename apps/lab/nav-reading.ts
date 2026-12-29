import { bindAdjust, sliderMarkup } from '../../packages/components/adjust.js'
import { flipGroup } from '../../packages/dom/morph.js'
import { layoutMotion, titleTransfer, navigationLens, scrollBar, stackMotion, stackTitle } from '../../packages/components/nav.js'
import { glyph, icon, skipIcon } from './icons.js'
import { artwork } from './studio-parts.js'
import { part, routeLinks } from './nav-parts.js'
import type { Demo } from './types.js'

/** 仅首次播放时合成。8 kHz 单声道 8 位 PCM，16 个半秒音符。 */
function chime(index: number): Blob {
  const notes = [330, 392, 494, 659, 587, 494, 440, 392, 330, 392, 440, 587, 494, 440, 392, 330]
  const size = 4000 * notes.length
  const bytes = new Uint8Array(44 + size)
  const data = new DataView(bytes.buffer)
  const text = (at: number, value: string) => bytes.set(Array.from(value, ch => ch.charCodeAt(0)), at)
  text(0, 'RIFF')
  data.setUint32(4, size + 36, true)
  text(8, 'WAVEfmt ')
  data.setUint32(16, 16, true)
  data.setUint16(20, 1, true)
  data.setUint16(22, 1, true)
  data.setUint32(24, 8000, true)
  data.setUint32(28, 8000, true)
  data.setUint16(32, 1, true)
  data.setUint16(34, 8, true)
  text(36, 'data')
  data.setUint32(40, size, true)
  notes.forEach((frequency, i) => {
    const omega = 2 * Math.PI * frequency * 2 ** (((index * 5) % 17 - 8) / 12) / 8000
    for (let j = 0; j < 4000; j++) {
      const gain = Math.min(1, j / 80) * (1 - j / 4000) ** 2
      bytes[44 + 4000 * i + j] = Math.round(128 + 24 * gain * Math.sin(j * omega))
    }
  })
  return new Blob([bytes], { type: 'audio/wav' })
}

function playbackSymbol(control: HTMLElement, media: HTMLAudioElement, signal: AbortSignal) {
  const symbol = flipGroup(control, signal)
  return () => {
    const label = media.paused ? '播放' : '暂停'
    if (control.getAttribute('aria-label') === label) return
    control.setAttribute('aria-label', label)
    symbol(() => [...control.children], () => {
      control.innerHTML = glyph(media.paused ? 'play-fill' : 'pause-fill',23)
    })
  }
}

function player(root: HTMLElement, signal: AbortSignal, current: number) {
  const control = part(root, '[data-play]')
  const media = part<HTMLAudioElement>(root, 'audio')
  const slider = part<HTMLInputElement>(root, 'input')
  let url = ''
  const elapsed = part(root, 'output [data-elapsed]')
  const update = () => {
    const value = '0:0' + Math.floor(Number(slider.value))
    if (elapsed.textContent !== value) elapsed.textContent = value
  }
  update()
  const iconState = playbackSymbol(control, media, signal)
  media.addEventListener('timeupdate', () => {
    if (root.querySelector('[data-holding]')) return
    const before = slider.value
    slider.value = String(media.currentTime)
    if (before !== slider.value) slider.dispatchEvent(new Event('vq-sync'))
    update()
  }, { signal })
  media.addEventListener('play', iconState, { signal })
  media.addEventListener('pause', iconState, { signal })
  function play() {
    if (!url) {
      url = URL.createObjectURL(chime(current))
      media.src = url
      media.currentTime = Number(slider.value)
    }
    media.play().catch(error => {
      if (signal.aborted || error instanceof DOMException && error.name === 'AbortError') return
      iconState()
      elapsed.textContent = '无法播放'
    })
  }
  control.addEventListener('click', () => media.paused ? play() : media.pause(), { signal })
  slider.addEventListener('input', () => {
    if (url) media.currentTime = Number(slider.value)
    update()
  }, { signal })
  function release() {
    if (!url) return
    media.pause()
    media.removeAttribute('src')
    media.load()
    URL.revokeObjectURL(url)
    url = ''
  }
  signal.addEventListener('abort',release,{once:true})
  return (index: number, resume = !media.paused) => {
    release()
    current = index
    slider.value = '0'
    slider.dispatchEvent(new Event('vq-sync'))
    update()
    if (resume) play()
  }
}

export const album = ['白昼', '漂浮', '远帆', '深海', '微风', '岛屿', '晨光', '回声']
const trackViews = ['曲目', '收藏', '发现']
export const songs = [...album, '落日', '码头', '晚风', '花火', '山谷', '初雪', '月光', '星河']
const covers = ['sun','coast','homeward','night','motion','hour']
const selections = [songs.map((_,i) => i), [3,2,9,10,13,7,0,1], [6,12,15,5,2,7,10,14,4,0]]
function playlist(root: HTMLElement, signal: AbortSignal, screen: HTMLElement) {
  let current = Number(screen.dataset.index ?? 0), queue = selections[0]!
  const load = player(root,signal,current)
  const seek = part(root,'[data-seek]')
  const title = part(seek,'strong')
  const cover = part<HTMLImageElement>(seek,'img')
  const transfer = titleTransfer(signal)
  const reorder = flipGroup(screen, signal)
  const rows = songs.map((name, i) => {
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'vq-action'
    row.dataset.vqElastic = 'row'
    row.dataset.track = String(i)
    row.textContent = name
    return row
  })

  function display() {
    const name = songs[current]!
    title.textContent = name
    seek.setAttribute('aria-label',name + '，调整进度')
    cover.src = artwork(covers[current % covers.length]!)
  }
  function choose(index: number, play?: boolean) {
    const source = rows[index]
    const bounds = screen.getBoundingClientRect()
    const from = source?.getBoundingClientRect()
    rows[current]?.removeAttribute('aria-current')
    current = index
    rows[current]?.setAttribute('aria-current','true')
    transfer(play && from && from.top >= bounds.top && from.bottom <= bounds.bottom ? source : null, title, display)
    load(index,play)
  }
  screen.addEventListener('click',event => {
    const button = event.target instanceof Element && event.target.closest<HTMLElement>('[data-track]')
    if (button) choose(Number(button.dataset.track),true)
  },{signal})
  part(root,'[data-next]').addEventListener('click',() => {
    choose(queue[(queue.indexOf(current) + 1) % queue.length]!)
  },{signal})
  function view(index: number) {
    const render = () => {
      queue = selections[index]!
      screen.replaceChildren(...queue.map(i => rows[i]!))
      screen.scrollTop = 0
      screen.setAttribute('aria-label',trackViews[index]!)
      display()
    }
    if (!screen.childElementCount) render()
    else reorder(() => [...screen.children], render)
  }
  rows[current]?.setAttribute('aria-current','true')
  view(0)
  return view
}

function accessory(root: HTMLElement, signal: AbortSignal) {
  const screen = part(root, '.vq-nav-scroll')
  const show = playlist(root,signal,screen)
  const controls = part(root, '.vq-nav-player')
  const bar = part(root, '.vq-track-tabs')
  const tabs = Array.from(bar.querySelectorAll('button'))
  const select = navigationLens(bar, tabs, signal)
  const expand = part(root, '[data-seek]')
  const wide = matchMedia('(min-width: 701px)')
  const resize = layoutMotion(part(root, '.vq-playing'), signal)
  const seek = (open: boolean) => {
    expand.setAttribute('aria-expanded', String(open))
    controls.toggleAttribute('data-seeking', open)
  }
  let desktop = wide.matches
  seek(desktop)
  const adapt = () => {
    // In WebKit the new layout can be visible before the media query's
    // change event. Handle resize as well, without closing a manually
    // opened scrubber on a height-only change or a duplicate notification.
    const next = wide.matches
    if (desktop === next) return
    desktop = next
    if (bar.contains(document.activeElement)) expand.focus({ preventScroll: true })
    seek(desktop || document.activeElement === part(root, 'input'))
  }
  window.addEventListener('resize', adapt, { signal })
  wide.addEventListener('change', adapt, { signal })
  expand.addEventListener('click', event => {
    const open = expand.getAttribute('aria-expanded') !== 'true'
    resize(() => seek(open))
    if (open && event.detail === 0) part(root, 'input').focus({ preventScroll: true })
  }, { signal })
  controls.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !controls.hasAttribute('data-seeking')) return
    expand.focus({ preventScroll: true })
    resize(() => seek(false))
  }, { signal })
  tabs.forEach((button, i) => {
    button.addEventListener('click', () => {
      // A scroll write flushes layout, even at zero. Reset against the old
      // list before changing the rows, except when expanding in place.
      const compact = controls.hasAttribute('data-compact')
      if (!compact && screen.scrollTop) screen.scrollTop = 0
      if (!button.hasAttribute('aria-current')) {
        for (const other of tabs) other.removeAttribute('aria-current')
        button.setAttribute('aria-current', 'page')
        show(i)
      }
      if (compact) screen.dispatchEvent(new Event('vq-expand'))
      select(i)
    }, { signal })
  })
  select(0)
  scrollBar(screen, controls, signal)
}

const mini: Demo = {
  id: 'C16', title: '迷你播放器', name: 'Mini Player',
  html: `<div class="vq-nav vq-stack vq-nav-edge vq-nav-audio">
    <div class="vq-nav-scroll" data-vq-reflect tabindex="0" role="region" aria-label="专辑曲目"></div>
    <section class="vq-nav-player" aria-label="播放控制">
      <audio></audio>
      <div class="vq-playing">
        <button type="button" class="vq-action" data-vq-elastic="inline" data-seek aria-controls="vq-seek" aria-expanded="false">
          <img alt="" draggable="false"><span><strong></strong><output dir="ltr" aria-live="off"><span data-elapsed>0:00</span><span> / 0:08</span></output></span>
        </button>
        <button type="button" class="vq-action" data-vq-elastic="inline" data-play aria-label="播放">${glyph('play-fill',23)}</button>
        <button type="button" class="vq-action" data-vq-elastic="inline" data-next aria-label="下一首">${skipIcon()}</button>
        <div class="vq-media-seek" id="vq-seek" data-seekbar>${sliderMarkup({ label: '进度（秒）', value: 0, max: 8, step: .1, unit: '秒', compact: true })}</div>
      </div>
      <nav aria-label="音乐栏目" class="vq-nav-rail vq-nav-dock vq-track-tabs">
        ${trackViews.map((name, i) => `<button type="button" ${i ? '' : 'aria-current="page"'}>
          <span data-vq-sample>${icon(['music', 'heart', 'search'][i]!, 24)}${name}</span></button>`).join('')}
      </nav>
    </section>
  </div>`,
  mount(root, signal) {
    bindAdjust(root, signal)
    accessory(root, signal)
  },
}

export const entries = [
  { name: '松林', detail: '6:20 从东侧步道进林。雾散前逆光拍松针，快门保持在 1/125 秒以上。' },
  { name: '河谷', detail: '木桥往北约两百米有一块平地，适合架三脚架。雨后别走河滩。' },
  { name: '海岸', detail: '退潮后从码头西侧下到礁石。下次带偏振镜，记得先查潮汐表。' },
  { name: '灯塔', detail: '灯塔每十秒闪一次。站在旧堤尽头，长焦可以把帆船和灯塔拍进同一张照片。' },
  { name: '雪山', detail: '5:40 到观景台，日出前先测一次光。备用电池放在内袋保温。' },
]
const detail: Demo = {
  id: 'C17', title: '列表与详情', name: 'Navigation Stack',
  html: `<div class="vq-nav vq-stack vq-nav-route">
    <h4 tabindex="-1">旅行笔记</h4>
    <nav class="vq-nav-scroll" aria-label="笔记列表">
      ${entries.map(({ name }, i) => `<a draggable="false" data-vq-elastic="row" href="#C17-${i}"><span>${name}</span>${icon('chevron-right', 16)}</a>`).join('')}
    </nav>
    <article hidden><a class="vq-btn vq-nav-icon" draggable="false" aria-label="返回笔记" href="#C17-list">${icon('chevron-left', 29)}</a><p></p></article>
  </div>`,
  mount(root, signal) {
    const list = part(root, 'nav')
    const article = part(root, 'article')
    const body = part(article, 'p')
    const heading = part(root, 'h4')
    const links = list.querySelectorAll('a')
    const title = heading.textContent
    const swap = stackMotion(list, article, signal)
    const transfer = stackTitle(list, heading, signal)
    let scroll = 0
    let index = 0
    routeLinks(root, signal, 'C17-', (key, focus) => {
      const entry = /^\d+$/.test(key) ? entries[Number(key)] : undefined
      if (entry) {
        if (!list.inert) scroll = list.scrollTop
        index = Number(key)
        transfer(focus ? links[index]?.querySelector('span') : null, true, () => {
          heading.textContent = part(links[index]!, 'span').textContent
          body.textContent = links[index]!.dataset.detail ?? entry.detail
          swap(true, focus)
          body.scrollTop = 0
        })
        if (focus) heading.focus({ preventScroll: true })
      } else {
        transfer(focus ? links[index]?.querySelector('span') : null, false, () => {
          heading.textContent = title
          swap(false, focus)
          list.scrollTop = scroll
        })
        if (focus) links[index]?.focus({ preventScroll: true })
      }
    })
  },
}

const edges: Demo = {
  id: 'C18', title: '滚动边缘', name: 'Scroll Edge', wide: true,
  html: `<div class="vq-nav vq-stack vq-nav-album">
    <div class="vq-nav-scroll vq-nav-table" data-vq-reflect tabindex="0" role="region" aria-label="曲目时长">
      <table aria-label="专辑列表"><thead><tr><th>序号</th><th>曲目</th><th>时间</th></tr></thead>
      <tbody>${album.map((name, i) => `<tr><td>0${i + 1}</td><td>${name}</td><td>0${i % 4 + 1}:2${i}</td></tr>`).join('')}</tbody></table>
    </div>
  </div>`,
  mount(root, signal) {
    const table = part(root, '.vq-nav-table')
    scrollBar(table, part(table, 'thead'), signal)
  },
}

export const reading: Demo[] = [mini, detail, edges]
