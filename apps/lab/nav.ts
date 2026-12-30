import { rowTransfer, titleTransfer, disclosure, drawer, layoutMotion, menu, navIconMarkup, scrollBar, searchBar, tabs, toolbar as bindToolbar } from '../../packages/components/nav.js'
import { escape } from '../../packages/core/markup.js'
import { flipGroup } from '../../packages/dom/morph.js'
import { commands, group, tool, disclosure as menuAttributes } from './studio-parts.js'
import { bottomBar } from './nav-bottom.js'
import { glyph, icon } from './icons.js'
import { layers } from './nav-layers.js'
import { button, command, part, popup } from './nav-parts.js'
import { reading } from './nav-reading.js'
import type { Demo } from './types.js'

const sections = [
  ['概览', '切换页签', '按方向键移动焦点，回车打开对应内容。'],
  ['材质', '降低透明度', '在显示设置里开启，面板会改用不透明底色。'],
  ['动效', '轻触与回弹', '开启减少动态效果，可以直接切换到目标页。'],
]
const tabDemo: Demo = {
  id: 'C09', title: '标签页', name: 'Tabs', mount: tabs,
  html: `<div class="vq-stack vq-nav vq-tab-view">
    <div class="vq-nav-rail" role="tablist" aria-label="设计主题">
      ${sections.map(([name], i) => `<button type="button" role="tab" id="vq-tab-${i}"
        aria-controls="vq-panel-${i}" aria-selected="${i === 0}"><span data-vq-sample>${name}</span></button>`).join('')}
    </div>
    ${sections.map(([, heading, text], i) => `<div id="vq-panel-${i}" role="tabpanel" tabindex="0"
      aria-labelledby="vq-tab-${i}" ${i ? 'hidden' : ''}><strong>${heading}</strong>
      <div class="vq-muted">${text}</div></div>`).join('')}
  </div>`,
}

export const defaultPath = ['资料库', '设计', '组件', '导航']
const folderRows = [
  ['工作手册', '读书笔记', '参考资料', '样片归档', '会议记录', '常用链接'],
  ['版面网格', '颜色与材质', '字号表', '图标规范', '动效研究', '原型评审'],
  ['按钮与开关', '表单控件', '状态反馈', '列表与表格', '弹窗与菜单', '图片工具'],
  ['标签页', '栏目导航', '顶栏与面包屑', '工具栏', '侧边栏与抽屉', '折叠目录', '搜索栏'],
]
function fileRows(index: number, next?: string) {
  const rows = folderRows[Math.min(index,folderRows.length - 1)]!.map(title => {
    const row = document.createElement('div')
    row.textContent = title
    return row
  })
  if (next) {
    const row = document.createElement('div')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'vq-action lab-subfolder'
    button.innerHTML = icon('folder',18) + '<span>' + escape(next) + '</span>' + icon('chevron-right',16)
    row.append(button)
    rows.unshift(row)
  }
  return rows
}

const crumbs: Demo = {
  id: 'C11', title: '顶栏与面包屑', name: 'Breadcrumbs',
  html: `<div class="vq-stack vq-nav vq-nav-edge vq-nav-edge-top"><header>
    <nav aria-label="文件路径" class="vq-nav-crumbs">
      ${navIconMarkup({ icon: 'back', label: '返回上级' })}
      <div data-vq-path></div>
      <strong aria-current="page"></strong>
      ${navIconMarkup({ icon: 'more', label: '完整路径', menu: 'vq-path' })}
    </nav></header>
    ${popup('vq-path', '完整路径', defaultPath.map((p, i) => command('folder', p, String(i))).join(''))}
    <div class="vq-nav-scroll" data-vq-reflect tabindex="0" role="region" aria-label="文件位置"></div>
  </div>`,
  mount(root, signal) {
    const scroll = part(root, '.vq-nav-scroll')
    const back = part<HTMLButtonElement>(root, 'button')
    const trail = part(root, '[data-vq-path]')
    const paths = Array.from(root.querySelectorAll('[role="menuitem"]'), item => item.lastChild!.textContent!)
    const transfer = titleTransfer(signal)
    const reflow = flipGroup(trail, signal)
    trail.innerHTML = paths.slice(0, -1).map((title, i) =>
      `<button type="button" data-vq-elastic="row" data-level="${i}" data-vq-tip="${escape(title)}">${escape(title)}</button>`).join(icon('chevron-right', 11))
    const crumbs = [...trail.children]
    let current = Number(trail.dataset.index ?? paths.length - 1)
    const show = (index: number) => {
      const origin = index === current ? null : trail.querySelector('[data-level="' + index + '"]') ??
        scroll.querySelector('.lab-subfolder span')
      current = index
      back.disabled = index === 0
      const active = part(root, '[aria-current]')
      active.textContent = paths[index] ?? ''
      active.dataset.vqTip = paths.slice(0, index + 1).join(' / ')
      const heading = document.createElement('div')
      heading.setAttribute('data-vq-heading', '')
      heading.setAttribute('aria-hidden', 'true')
      heading.textContent = active.textContent
      transfer(origin, heading, () => {
        reflow(() => [...trail.children], () => {
          trail.hidden = false
          trail.replaceChildren(...crumbs.slice(0, Math.max(0, index * 2 - 1)))
          part(root, '.vq-nav-crumbs').style.setProperty('--vq-fold', '0')
        })
        scroll.replaceChildren(heading,...fileRows(index, paths[index+1]))
        scroll.scrollTop = 0
      })
    }
    scroll.addEventListener('click', event => {
      if (!(event.target instanceof Element && event.target.closest('.lab-subfolder'))) return
      show(current + 1)
      back.focus({preventScroll:true})
    }, {signal})
    trail.addEventListener('click', event => {
      const level = event.target instanceof HTMLElement ? event.target.dataset.level : undefined
      if (level === undefined) return
      show(Number(level))
      part(root, '[aria-haspopup]').focus({ preventScroll: true })
    }, { signal })
    back.addEventListener('click', () => {
      show(Math.max(0, current - 1))
      if (back.disabled) part(root, '[aria-haspopup]').focus()
    }, { signal })
    menu(part(root, '[aria-haspopup]'), part(root, '[role="menu"]'), signal, key => show(Number(key)))
    scrollBar(scroll, part(root, 'header'), signal)
    show(current)
  },
}

function shareWork(status: HTMLElement, title: string) {
  const link = document.createElement('a')
  link.className = 'vq-action'
  link.href = '#C12'
  link.textContent = title + ' · 工具栏示例链接'
  status.replaceChildren(link)
  link.focus()
}

function workActions(start: HTMLElement, end: HTMLElement, edit: boolean) {
  start.innerHTML = edit ? '<span>取消</span>' : glyph('pencil-simple') + '<span>编辑</span>'
  end.innerHTML = edit ? '<span>完成</span>' : glyph('dots-three')
  start.setAttribute('aria-label', start.dataset.vqTip = edit ? '取消' : '编辑')
  end.setAttribute('aria-label', end.dataset.vqTip = edit ? '完成' : '更多操作')
  end.toggleAttribute('data-vq-ellipsis', !edit)
  if (edit) {
    // Rename reuses this button immediately. Its new label must not
    // inherit the departing ellipsis's delayed return.
    end.getAnimations?.().find(a => a.id === 'vq-menu-return')?.cancel()
    end.removeAttribute('aria-haspopup')
    end.removeAttribute('aria-controls')
    end.removeAttribute('aria-expanded')
  } else {
    end.setAttribute('aria-haspopup', 'menu')
    end.setAttribute('aria-controls', 'vq-edit')
    end.setAttribute('aria-expanded', 'false')
  }
}

function focusWork(field: HTMLInputElement, start: HTMLElement, edit: boolean) {
  field.removeAttribute('aria-invalid')
  if (edit) {
    field.focus()
    field.select()
  } else {
    field.setSelectionRange(0, 0)
    field.scrollLeft = 0
    start.focus({ preventScroll: true })
  }
}

const toolbar: Demo = {
  id: 'C12', title: '工具栏', name: 'Toolbar',
  html: `<div class="vq-stack vq-nav vq-nav-work">
    <input class="vq-field" aria-label="作品名称" value="蓝色时刻" readonly maxlength="40">
    <div class="vq-tools" role="toolbar" aria-label="作品操作">
      ${group(1, tool('edit','编辑','pencil-simple','','<span>编辑</span>'),
        tool('share','分享','arrow-square-out','','<span>分享</span>'),
        tool('more','更多操作','dots-three',menuAttributes('vq-edit')))}
    </div>
    ${commands('vq-edit', '更多操作', command('star', '标星', 'star') + command('edit', '重命名', 'edit'))}
    <output class="vq-muted"></output>
  </div>`,
  mount(root, signal) {
    const bar = part(root, '[role="toolbar"]')
    const field = part<HTMLInputElement>(root, 'input')
    const status = part(root, 'output')
    const start = part(bar, '[data-tool=edit]')
    const share = part(bar, '[data-tool=share]')
    const end = part(bar, '[data-tool=more]')
    const morph = layoutMotion(part(bar, '.vq-toolgroup'), signal)
    let title = field.value
    let starred = false
    const change = (edit: boolean, saved = false) => morph(() => {
      bar.toggleAttribute('data-edit', edit)
      field.readOnly = !edit
      field.value = title
      share.hidden = edit
      workActions(start, end, edit)
      status.textContent = saved ? '已保存' : ''
      focusWork(field, start, edit)
    })
    bindToolbar(bar, signal)
    start.addEventListener('click', () => change(field.readOnly), { signal })
    const save = () => {
      if (!field.value.trim()) {
        field.setAttribute('aria-invalid', 'true')
        status.textContent = '请输入作品名称'
        field.focus()
        return
      }
      title = field.value.trim()
      change(false, true)
    }
    field.addEventListener('input', () => {
      if (field.hasAttribute('aria-invalid')) status.textContent = ''
      field.removeAttribute('aria-invalid')
    }, { signal })
    end.addEventListener('click', event => {
      if (!field.readOnly) { event.stopImmediatePropagation(); save() }
    }, { signal })
    root.addEventListener('keydown', event => {
      if (field.readOnly || event.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') change(false)
      else if (event.target === field && event.key === 'Enter') save()
      else if (event.target !== end || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
      event.preventDefault()
      event.stopPropagation()
    }, { signal, capture: true })
    share.addEventListener('click', () => shareWork(status, title), { signal })
    menu(end, part(root, '[role="menu"]'), signal, key => {
      if (key === 'edit') return change(true)
      starred = !starred
      status.textContent = starred ? '已标星' : '已移除星标'
      part(root, '[data-value="star"]').lastChild!.textContent = starred ? '移除星标' : '标星'
    })
  },
}

const sidebar: Demo = {
  id: 'C13', title: '侧栏与抽屉', name: 'Sidebar', wide: true,
  html: `<div class="vq-nav vq-nav-split" data-expand="展开分类侧栏">
    <div data-dock id="vq-dock-categories"><h4>分类</h4><nav aria-label="文件分类">
      ${['全部文件', '已收藏', '最近查看'].map((name, i) =>
        `<button type="button" class="vq-action" data-vq-elastic="row" ${i ? '' : 'aria-current="page"'}>${icon(['folder', 'star', 'file'][i]!, 19)}${name}</button>`
      ).join('')}
    </nav></div>
    <div class="vq-nav-file">
      ${navIconMarkup({ icon: 'sidebar', label: '收起分类侧栏', marker: 'fold-rail',
        controls: 'vq-dock-categories', expanded: true, hidden: true })}
      ${navIconMarkup({ icon: 'back', label: '返回分类', marker: 'back', controls: 'vq-sidebar', hidden: true })}
      <strong aria-live="polite">全部文件</strong><span class="vq-muted">12 个项目</span>
      <button type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="vq-sidebar" hidden>分类</button>
    </div>
    <dialog id="vq-sidebar" aria-label="文件分类" class="vq-nav-side">
      <div data-index>
        <form method="dialog"><h3>
          <button type="submit" data-safe aria-label="关闭分类" data-vq-tip="返回当前文件夹">分类</button>
        </h3></form>
      </div>
      <div data-depart aria-hidden="true"></div>
      <div data-arrow aria-hidden="true">${icon('chevron-left', 31)}</div>
    </dialog>
  </div>`,
  mount(root, signal) {
    drawer(root, signal)
    const transfer = titleTransfer(signal)
    const status = part(root, 'span.vq-muted')
    const counts = [status.textContent, '4 个项目', '7 个项目']
    let last: number | undefined
    part(root, 'nav').querySelectorAll('button').forEach((item, i) => {
      const show = () => {
        if (part(root,'dialog').hasAttribute('data-returning')) return
        const heading = part(root, 'strong')
        const update = () => { heading.textContent = item.lastChild!.textContent }
        if (last === undefined) update()
        else if (last !== i) transfer(null, heading, update)
        last = i
        status.textContent = counts[i]!
      }
      if (item.hasAttribute('aria-current')) show()
      item.addEventListener('click', show, { signal })
    })
  },
}

export const defaultDocuments = ['材质研究', '动态原型', '组件接口', '测试计划']
const folders: Demo = {
  id: 'C14', title: '折叠目录', name: 'Disclosure',
  html: `<div class="vq-nav vq-stack vq-nav-folders">
    ${['界面设计', '开发文档'].map((title, i) => `<details ${i ? '' : 'open'}>
      <summary data-vq-elastic="row">${title}${icon('chevron-right', 16)}</summary>
      <div class="vq-nav-list">
        ${defaultDocuments.slice(i * 2, i * 2 + 2).map((item, j) =>
          `<button type="button" data-vq-elastic="row" class="vq-btn" aria-pressed="${i === 0 && j === 0}">${item}</button>`).join('')}
      </div></details>`).join('')}
  </div>`,
  mount(root, signal) {
    disclosure(root, signal)
    const mark = rowTransfer(signal)
    root.addEventListener('click', event => {
      const target = event.target instanceof Element && event.target.closest<HTMLElement>('details button')
      if (!target) return
      const old = part(root, '[aria-pressed="true"]')
      mark(old, target, () => {
        old.setAttribute('aria-pressed', 'false')
        target.setAttribute('aria-pressed', 'true')
      })
    }, { signal })
  },
}

const search: Demo = {
  id: 'C15', title: '搜索栏', name: 'Search',
  html: `<div class="vq-nav vq-stack vq-nav-search">
    ${button('search', '<span>搜索文档</span>', 'aria-expanded="false" aria-controls="vq-searchbar" aria-label="搜索文档"')}
    <form role="search" id="vq-searchbar" hidden aria-label="文档">
      <div>${icon('search')}<input aria-label="搜索文档" placeholder="搜索文档" autocomplete="off">
      <button type="button" class="vq-action vq-inline-icon" data-clear aria-label="清除" hidden>${icon('x', 16)}</button></div>
      ${navIconMarkup({ icon: 'close', label: '取消搜索', marker: 'cancel' })}
    </form>
    <div class="lab-find" aria-label="搜索示例" role="group"></div>
    <output class="vq-muted"></output>
  </div>`,
  mount(root, signal) {
    const output = part(root, 'output')
    const documents: string[] = output.dataset.documents ? JSON.parse(output.dataset.documents) : defaultDocuments
    const suggestions = part(root,'.lab-find')
    const trigger = part(root,'[aria-expanded]')
    const field = part<HTMLInputElement>(root,'input')
    for (const title of documents.slice(0,2)) {
      const item = document.createElement('button')
      item.type = 'button'
      item.className = 'vq-action'
      item.textContent = title
      item.addEventListener('click', () => {
        if (!trigger.hidden) trigger.click()
        field.value = title
        field.dispatchEvent(new Event('input',{bubbles:true}))
        field.select()
      }, {signal})
      suggestions.append(item)
    }
    searchBar(root, signal, query => {
      suggestions.hidden = !!query.trim()
      const hits = documents.filter(item => item.includes(query.trim()))
      output.textContent = query.trim() ? hits.join(' · ') || output.dataset.empty || '未找到文档' : ''
    }, () => { output.textContent = ''; suggestions.hidden = false })
  },
}

export const navigation: Demo[] = [tabDemo, bottomBar, crumbs, toolbar, sidebar, folders, search, ...reading, ...layers]
