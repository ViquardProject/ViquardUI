import { directoryIcon } from './directory-icons.js'
import { playground } from './playground-markup.js'
import { sliderMarkup } from '../../packages/components/adjust.js'
import { palette } from './palette.js'
import { scenes } from './studio-parts.js'
import { glyph, icon } from './icons.js'
import type { Demo } from './types.js'

export const groups = [
  { title: '操作与调节', icon: 'sliders', ids: [1, 3, 4, 8, 2, 5, 6, 7] },
  { title: '导航与布局', icon: 'navigation', ids: [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 37] },
  { title: '浮层与提示', icon: 'layers', ids: [19, 20, 21, 22, 23] },
  { title: '表单与输入', icon: 'edit', ids: [24, 25, 26, 27, 73, 74] },
  { title: '状态与反馈', icon: 'popup', ids: [28, 29, 30] },
  { title: '数据与编辑', icon: 'table', ids: [31, 32, 33, 34, 35, 36] },
  { title: '选择与填写', icon: 'list', ids: [38,39,40,41,42,43,44,45,46,47,48,49] },
  { title: '面板与快捷操作', icon: 'folder', ids: [50,51,52,53,54,55,56,57,58,59,60,61] },
  { title: '内容与协作', icon: 'image', ids: [62,63,64,65,66,67,68,69,70,71,72] },
  { title: '标签与信息', icon: 'info', ids: [75,76,77,78] }
]

function printFor(id:string) {
  const key = Number(id.slice(1))
  if ([4,5,8].includes(key)) return key===4 ? 4 : 0
  return [1,2,3,1,2,4,0,4,3,2,1,3,4,2,3,4,1][(key-1)%17]
}

const brand = `<svg aria-hidden="true" width="27" height="27" viewBox="0 0 40 40">
  <path fill="currentColor" d="M1 5h9q5 0 7 5l3 7 4-9q1-3 5-3h10L25 32q-5 9-10 0Z"/>
</svg>`

function category(id: number, title: string, glyph: string, count: number, children = '') {
  return `<div class="lab-category">
    <button class="lab-nav vq-action" data-group="${id}" aria-pressed="${id === -1}">
      <i aria-hidden="true"></i>${icon(glyph, 19)}${title}<span>${count}</span>
    </button>${children ? `
    <button class="lab-disclose vq-action" aria-label="${title}目录" aria-expanded="true"
      aria-controls="lab-directory-${id}">${icon('chevron-right', 15)}</button>` : ''}
  </div>${children ? `<div class="lab-directory" id="lab-directory-${id}">${children}</div>` : ''}`
}

function sidebar(lookup: Map<number, Demo>) {
  const directory = groups.map((g, i) => category(i, g.title, g.icon, g.ids.length,
    g.ids.map(key => {
      const item = lookup.get(key)!
      return `<a href="#${item.id}">${directoryIcon(item.id)}${item.title}</a>`
    }).join(''))).join('')
  return `<aside id="lab-sidebar" aria-label="组件分类与画质">
    <div class="lab-side-panel" data-vq-shell>
    <div class="lab-brand"><a href="#all">${brand}Viquard UI</a>
      <button id="lab-close" class="lab-icon mobile vq-action vq-inline-icon" aria-label="关闭导航">${icon('x',18)}</button>
    </div>
    <nav aria-label="组件分类">
      <p class="lab-label">应用场景</p>
      ${scenes.map(([id,title,symbol]) => `<div class="lab-category">
        <button type="button" class="lab-nav vq-action" data-scene="${id}" aria-pressed="false">
          <i aria-hidden="true"></i>${glyph(symbol,19)}${title}</button></div>`).join('')}
      <div id="lab-pins" hidden><p class="lab-label lab-library">常用</p></div>
      <p class="lab-label lab-library">组件库</p>
      ${category(-1, '全部组件', 'grid', lookup.size)}
      ${category(-2, '变体与联动', 'layers', 18)}
      ${directory}
    </nav>
    <div class="lab-quality vq-nav">
      <p class="lab-label" id="lab-quality-label">渲染质量</p>
      <div id="lab-tiers" class="vq-nav-rail" role="group" aria-labelledby="lab-quality-label">
        ${['基础', '动效', '光学'].map((name, i) => `<button data-grade="L${i}" aria-pressed="${!i}"><span data-vq-sample>${name}</span></button>`).join('')}
      </div>
      <p id="lab-state" role="status">L0 · 低负载模式</p>
    </div></div>
  </aside><button id="lab-backdrop" aria-label="收起侧栏" tabindex="-1"></button>`
}

function header() {
  return `<header class="lab-toolbar">
    <button class="lab-icon mobile vq-action vq-crystal" data-glass="control" data-vq-elastic="inline" aria-label="打开导航" id="lab-open" aria-controls="lab-sidebar" aria-expanded="false">
      ${icon('menu')}</button>
    <button type="button" class="lab-rail-toggle vq-action vq-crystal" data-glass="control" data-vq-elastic="inline" aria-label="收起画廊侧栏" data-vq-tip="收起画廊侧栏"
      id="lab-rail" aria-controls="lab-sidebar" aria-expanded="true">${glyph('sidebar',21)}</button>
    <div id="lab-path" hidden><a href="#all">组件画廊</a>${icon('chevron-right',16)}</div>
    <h1 id="lab-title">组件画廊</h1>
    <div id="lab-scene-tools" hidden></div><div class="lab-actions">
      <button type="button" class="vq-action vq-crystal" data-glass="control" id="lab-showcase" aria-haspopup="dialog">
        ${icon('drop',18)}Liquid Glass</button>
      <div class="lab-search vq-search-field vq-crystal" data-glass="control">${icon('search', 18)}
        <i class="lab-search-rim" aria-hidden="true"></i>
        <input type="search" id="lab-search" placeholder="搜索组件" aria-label="搜索组件和场景" autocomplete="off" aria-keyshortcuts="/"
          enterkeyhint="search" role="combobox" aria-controls="lab-matches" aria-autocomplete="list" aria-expanded="false" aria-describedby="lab-search-help">
        <button type="button" class="vq-action" data-clear id="lab-erase" aria-label="清除搜索" hidden>${icon('x', 15)}</button>
        <kbd>/</kbd>
      </div>
      <button type="button" id="lab-cancel-search" class="vq-action" aria-label="取消搜索">取消</button>
      <div class="lab-display vq-crystal" data-glass="control" role="group" aria-label="外观">
        <button id="lab-theme" class="lab-icon vq-action" data-vq-elastic="inline" aria-label="切换深色模式" aria-pressed="false">
          ${icon('moon')}${icon('sun')}</button>
        <button id="lab-options" class="lab-icon vq-action" data-vq-elastic="inline" aria-label="显示设置" aria-expanded="false" aria-controls="lab-settings">
          ${icon('sliders')}</button>
      </div>
    </div>
    <div hidden id="lab-settings" aria-label="显示设置" role="group">
      <div class="lab-setting-body"><strong>显示设置</strong>
      <button class="vq-action" type="button" id="lab-appearance">切换外观</button>
      <button class="vq-action" type="button" id="lab-explore" aria-haspopup="dialog">${icon('drop',18)}体验 Liquid Glass</button>
      <label for="lab-tint">玻璃浓度<output id="lab-tint-value" for="lab-tint">50%</output></label>
      ${sliderMarkup({ label: '玻璃浓度', value: 50, unit: '%', compact: true, trackAction: 'seek' })
        .replace('type="range"', 'type="range" id="lab-tint" aria-describedby="lab-material"')}
      <p id="lab-material"></p>${palette('lab-settings-color')}<div class="lab-setting-choices">
      <label>减少动态效果<input class="vq-choice" type="checkbox" id="lab-reduce"></label>
      <label>降低透明度<input class="vq-choice" type="checkbox" id="lab-solid"></label>
      <label>增强对比度<input class="vq-choice" type="checkbox" id="lab-contrast"></label>
      <label data-vq-tip="保留当前档位与光学细节，关闭后允许按负载降档">保持玻璃档位<input class="vq-choice" type="checkbox" id="lab-hold-optics" checked></label>
      <label>实景背景<input class="vq-choice" type="checkbox" id="lab-scenery" aria-controls="lab-main"></label>
      <label>文字折射测试<input class="vq-choice" type="checkbox" id="lab-specimen" aria-controls="lab-hero"></label>
      </div><div class="lab-setting-links"><button class="vq-action" type="button" id="lab-system">跟随系统</button>
        <button class="vq-action" type="button" id="lab-export">导出配置</button>
        <a class="vq-action" href="compare.html" id="lab-compare" hidden>原生与网页逐帧对照</a></div></div>
    </div>
  </header>`
}

function hero() {
  return `<section id="lab-hero" aria-label="文字折射测试" hidden>
    <img alt="" draggable="false" id="lab-art">
    <h2 class="lab-type" dir="auto">Liquid Glass</h2>
    <button id="lab-lens" aria-label="拉动玻璃镜片，松手回弹，方向键微调，回车居中" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight">
      <span class="lab-lens-skin" aria-hidden="true">
        <span class="lab-zoom">
          <span class="lab-field">
            <img alt="" draggable="false"><span class="lab-type" dir="auto"></span>
          </span>
        </span>
        <span class="lab-return"><span class="lab-field"><img alt="" draggable="false"><span class="lab-type" dir="auto"></span></span></span>
      </span>
    </button>
    <button class="vq-action" id="lab-home" hidden aria-label="收回页面镜片" data-vq-tip="收回页面镜片">${icon('home', 16)}</button>
    <div class="lab-tools">
      <button class="vq-action" id="lab-change" data-vq-elastic="inline" aria-label="切换背景">${icon('image', 17)}<span>切换背景</span></button>
      <button class="vq-action" id="lab-edit" data-vq-elastic="inline" aria-label="更改文字">${icon('edit', 17)}<span>更改文字</span></button>
      <button class="vq-action" id="lab-free" data-vq-elastic="inline" aria-label="自由移动" data-vq-tip="自由移动" aria-pressed="false">${icon('move', 17)}<span>自由移动</span></button>
      <button class="vq-action" id="lab-optics" data-vq-elastic="inline" aria-label="增强光学" aria-pressed="false">${icon('layers', 17)}<span>增强光学</span></button>
      <p id="lab-gesture">拉动镜片，松手回弹</p>
    </div>
    <form hidden id="lab-copy">
      <input type="text" class="vq-field" aria-label="玻璃下的文字" maxlength="32" autocomplete="off" spellcheck="false">
      <button class="vq-action" type="button" aria-label="取消更改">${icon('x', 18)}</button>
      <button class="vq-action" type="submit" aria-label="完成更改">${icon('check', 18)}</button>
    </form>
  </section>`
}

function card(demo: Demo, index:number) {
  return `<article id="${demo.id}" data-print="${printFor(demo.id)}" data-crop="${index%3}" data-vq-component="${demo.id}" tabindex="-1" aria-labelledby="title-${demo.id}" class="lab-card vq-glass-host${demo.wide ? ' lab-wide' : ''}">
    <div class="lab-heading">
      <h3 id="title-${demo.id}">${demo.title} <span hidden lang="en">${demo.name}</span></h3>
      <div class="lab-card-actions">
        <a class="lab-source" href="#${demo.id}" aria-label="编辑${demo.title}代码" data-vq-tip="编辑代码">${glyph('code',21)}</a>
        <button type="button" class="lab-write vq-action" data-vq-elastic="inline" aria-haspopup="dialog" aria-label="编辑${demo.title}文字" data-vq-tip="编辑文字">${icon('edit',16)}</button>
        <button class="lab-reset vq-action" data-vq-elastic="inline" aria-label="重置${demo.title}" data-vq-tip="重置">${icon('rotate', 16)}</button>
        <button class="lab-more vq-action" data-vq-ellipsis data-vq-elastic="inline" aria-label="${demo.title}的操作" data-vq-tip="更多操作" aria-keyshortcuts="Shift+F10">${glyph('dots-three',20)}</button>
      </div>
    </div>
    <div class="lab-stage" tabindex="-1">${demo.html}</div>
    <p class="lab-caption" data-private hidden></p>
  </article>`
}

export function gallery(demos: Demo[]) {
  const lookup = new Map(demos.map(d => [Number(d.id.slice(1)), d]))
  const ids = groups.flatMap(g => g.ids)
  if (lookup.size !== ids.length || ids.some(id => !lookup.has(id)) || new Set(ids).size !== demos.length) throw new Error('Incomplete component index')
  const body = groups.map((g, index) => `<section class="lab-section" data-set="${index}">
    <h2>${g.title}<small>${g.ids.length}</small></h2>${index ? '' : palette('lab-color')}
    <div class="lab-grid">${g.ids.map((id,i) => card(lookup.get(id)!,i)).join('')}</div>
  </section>`)
  return `<a href="#lab-main" id="lab-skip" class="lab-skip">跳至主要内容</a>
    ${sidebar(lookup)}<main id="lab-main">
      ${header()}<section id="lab-studio" tabindex="-1" aria-labelledby="lab-title" hidden></section>${hero()}${playground()}
      <div id="lab-results" hidden>
        <div class="lab-search-summary"><span id="lab-count" role="status" aria-atomic="true"></span>
          <span id="lab-search-help">↑ ↓ 选择，回车打开</span></div>
        <div id="lab-matches" role="listbox" aria-label="组件和场景" hidden></div>
      </div>
      ${body.join('')}
      <div id="lab-empty" hidden>没有匹配的组件或场景<small>试试编号 C04、名称 Slider 或分类「操作与调节」</small>
        <button id="lab-clear" class="vq-btn">清除搜索</button></div>
    </main>`
}
