import { navigationLens, scrollBar } from '../../packages/components/nav.js'
import { tabMotion } from '../../packages/dom/transitions.js'
import { albumIcon } from './icons.js'
import { part, routeLinks } from './nav-parts.js'
import type { Demo } from './types.js'

const places = [
  { key: 'home', name: '首页', rows: ['最近浏览', '海岸日记', '山间漫步', '晨雾', '松林', '潮汐', '晚霞'] },
  { key: 'heart', name: '喜欢', rows: ['收藏夹', '候鸟', '白沙滩', '蓝调时刻', '温室', '秋风', '倒影'] },
  { key: 'user', name: '我的', rows: ['个人空间', '我的相册', '已下载', '最近添加', '分享记录', '草稿', '偏好'] },
  { key: 'search', name: '发现', rows: ['发现更多', '风景', '自然', '旅行', '微距', '建筑', '摄影'] },
]

export const albumDefaults = {
  items: /* @__PURE__ */ places.map(place => place.name),
  index: 0,
  adaptive: true,
  headings: /* @__PURE__ */ places.map(place => place.rows[0]!),
}

// The standalone dock already has its markup. Keep its interactive
// entry independent of the gallery's SVG templates.
function bottomMarkup() {
  return `<div class="vq-nav vq-stack vq-nav-edge vq-nav-browse">
    <div class="vq-nav-scroll" data-vq-reflect tabindex="0" role="region" aria-label="栏目内容"></div>
    <nav class="vq-nav-rail vq-nav-dock" aria-label="浏览相册">
      ${places.map(({ key, name }) => `<a href="#C10-${key}" data-key="${key}"><span data-vq-sample>${albumIcon(key)}${name}</span></a>`).join('')}
    </nav>
  </div>`
}

export const bottomBar: Demo = {
  id: 'C10', title: '栏目导航', name: 'Tab Bar',
  html: /* @__PURE__ */ bottomMarkup(),
  mount: mountBottomBar,
}

export function mountBottomBar(root: HTMLElement, signal: AbortSignal) {
  const rail = part(root, 'nav')
  const scroll = part(root, '.vq-nav-scroll')
  const links = Array.from(rail.querySelectorAll('a'))
  // A single horizontal lens cannot map two rows. Observe the host so
  // that the compact, one-icon state never changes the width breakpoint.
  if (window.ResizeObserver) {
    const size = new ResizeObserver(([box]) => {
      const width = box!.contentRect.width
      if (width) rail.toggleAttribute('data-collapsed', width < links.length * 44)
    })
    size.observe(rail.parentElement!)
    signal.addEventListener('abort', () => {
      size.disconnect()
      rail.removeAttribute('data-collapsed')
    }, { once:true })
  }
  const move = navigationLens(rail, links, signal)
  const enter = tabMotion(signal)
  let previous: number | undefined
  if (root.closest('.lab-card') && !rail.hasAttribute('data-bottom')) rail.setAttribute('data-adaptive', '')
  scrollBar(scroll, rail, signal)
  rail.addEventListener('click', event => {
    if (!rail.hasAttribute('data-compact') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    scroll.dispatchEvent(new Event('vq-expand'))
  }, { signal })
  routeLinks(rail, signal, 'C10-', (key, focus) => {
    const route = places.findIndex(p => p.key === key)
    const index = route < 0 ? Number(rail.dataset.initial ?? 0) : route
    // Reset a departing route before invalidating its rows. Opening a
    // compact dock or reselecting the current tab keeps the reader's offset.
    if (previous !== undefined && previous !== index && scroll.scrollTop) scroll.scrollTop = 0
    links.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    })
    move(index)
    const place = places[index]
    if (!place) return
    // Reselecting the active route must not replace the rows under the reader.
    if (previous === index) {
      if (focus) links[index]?.focus({ preventScroll: true })
      return
    }
    const more = ['沙丘', '湖畔', '绿洲', '山谷', '白桦林', '远山', '雪原', '风车', '海岛']
    scroll.replaceChildren(...place.rows.concat(more).map((title, i) => {
      const row = document.createElement(i ? 'div' : 'strong')
      row.textContent = i ? title : links[index]?.dataset.heading ?? title
      return row
    }))
    if (previous !== undefined) enter(scroll)
    previous = index
    rail.removeAttribute('data-compact')
    scroll.parentElement?.removeAttribute('data-compact')
    if (focus) links[index]?.focus({ preventScroll: true })
  })
}
