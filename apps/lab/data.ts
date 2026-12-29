import { anchorMorph } from '../../packages/dom/morph.js'
import { motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { seatCurve } from '../../packages/tokens/timing.js'
import { scrollBar, stopSurface, travel } from '../../packages/components/nav.js'
import { bindAutoSize, bindDivider, bindPager, bindReorder, bindSort, bindToolbar, listen } from '../../packages/components/data.js'
import { fieldExamples } from './data-fields.js'
import { statusExamples } from './data-status.js'
import { icon } from './icons.js'
import type { Demo } from './types.js'

const records = [
  ['手记', 8, '03/18'], ['素材', 12, '03/14'], ['提案', 3, '03/10'],
  ['草稿', 6, '03/09'], ['图集', 15, '03/08'], ['规范', 7, '03/02'],
]

function divider(label: string, controls: string): string {
  return `<span class="vq-divider" role="separator" tabindex="0"
    aria-label="${label}" aria-controls="${controls}" aria-orientation="vertical"></span>`
}

export function compareRows(a: HTMLTableRowElement, b: HTMLTableRowElement, column: number) {
  const first = a.cells.item(column)?.textContent || ''
  const second = b.cells.item(column)?.textContent || ''
  return column === 1 ? Number(first) - Number(second) : first.localeCompare(second, 'zh')
}

const table: Demo = {
  id: 'C32', title: '表格与排序', name: 'Data Table',
  html: `<div class="vq-table-frame"><div class="vq-data vq-data-scroll" data-vq-reflect role="region" aria-label="最近文件，可滚动" tabindex="0">
    <table class="vq-table" aria-label="最近文件">
      <colgroup><col><col><col></colgroup>
      <thead><tr>
        <th scope="col" id="vq-name-col">
          <button data-vq-elastic="row">名称${icon('chevronDown', 14)}</button>${divider('名称列宽', 'vq-name-col')}
        </th>
        <th scope="col"><button data-vq-elastic="row">页数${icon('chevronDown', 14)}</button></th>
        <th scope="col" aria-sort="descending"><button data-vq-elastic="row">修改${icon('chevronDown', 14)}</button></th>
      </tr></thead>
      <tbody>
        ${records.map(([name, count, date]) => `<tr>
          <th scope="row">${name}</th><td>${count}</td><td>${date}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div></div>`,
  mount(root, signal) {
    const element = root.querySelector('table')!
    scrollBar(element.parentElement!,element.tHead!,signal)
    bindSort(element, signal, compareRows)
    bindDivider({
      handle: root.querySelector<HTMLElement>('[role=separator]')!, region: element,
      min: 34, max: 50, initial: Number(element.dataset.nameWidth ?? 40),
      apply: value => { element.querySelector('col')!.style.width = value + '%' },
    }, signal)
  },
}

export const pageTitles = [1, 2, 3].map(page => {
  const names = records.slice((page - 1) * 2, page * 2).map(row => row[0])
  return names.join('、')
})

export const pageLabel = (number: number, text: string) => '第 ' + number + ' 页　' + text

const pager: Demo = {
  id: 'C33', title: '分页', name: 'Page Control · Pagination',
  html: `<div class="vq-data vq-stack vq-page-view">
    <div class="vq-page-content" aria-hidden="true">
      <div class="vq-page-strip">${pageTitles.map((text, i) => `<span>${pageLabel(i + 1, text)}</span>`).join('')}</div>
    </div>
    <output class="vq-page-items"></output>
    <nav class="vq-pages vq-page-control" aria-label="文档分页">
      <span class="vq-page-mark" aria-hidden="true"></span>
      <a class="vq-page-edge" aria-label="上一页">${icon('chevronLeft')}</a>
      ${[1, 2, 3].map(i => `<a class="vq-page-dot" draggable="false" href="#C33-${i}" aria-label="第 ${i} 页，共 3 页">${i}</a>`).join('')}
      <a class="vq-page-edge" aria-label="下一页">${icon('chevronRight')}</a>
    </nav>
  </div>`,
  mount(root, signal) {
    const nav = root.querySelector('nav')!
    const output = root.querySelector('output')!
    const pages = root.querySelectorAll('.vq-page-strip span')
    bindPager({
      nav, hashPrefix: 'C33-', links: Array.from(nav.querySelectorAll('a[href]')),
      viewport: root.querySelector<HTMLElement>('.vq-page-content')!,
      previous: nav.querySelector('a')!, next: nav.querySelector<HTMLAnchorElement>('a:last-child')!,
      show: page => { output.value = pages[page - 1]!.textContent! },
    }, signal)
  },
}

const split: Demo = {
  id: 'C34', title: '拆分与调整', name: 'Split View',
  html: `<div class="vq-data vq-stack">
    <div class="vq-split">
      <div id="vq-split-left">${icon('folder')}<span>目录</span></div>
      ${divider('左栏比例', 'vq-split-left')}
      <div>${icon('file')}<span>正文</span></div>
    </div>
    <div class="vq-row">
      <button class="vq-btn" data-share="30">30%</button>
      <button class="vq-btn" data-share="50">${icon('rotate', 16)} 均分</button>
      <button class="vq-btn" data-share="70">70%</button>
    </div>
  </div>`,
  mount(root, signal) {
    const region = root.querySelector<HTMLElement>('.vq-split')!
    const set = bindDivider({
      region, handle: region.querySelector<HTMLElement>('[role=separator]')!,
      initial: Number(region.dataset.share ?? 50), min: 25, max: 75,
      apply: value => {
        region.style.setProperty('--vq-share', value + '%')
        root.querySelectorAll('button').forEach(button => {
          button.setAttribute('aria-pressed', String(Number(button.dataset.share) === value))
        })
      },
    }, signal)
    root.querySelectorAll('button').forEach(button => {
      listen(signal, button, 'click', () => set(Number(button.dataset.share)))
    })
  },
}

const order: Demo = {
  id: 'C35', title: '拖拽排序', name: 'Reorder',
  html: `<div class="vq-data vq-stack">
    <ol class="vq-order" aria-label="章节顺序">
      ${['前言', '调研', '方案'].map(label => `<li data-item>
        <span aria-hidden="true" data-grip>${icon('grip')}</span>
        <span data-name>${label}</span>
        <button class="vq-data-icon" data-vq-elastic="inline" data-up aria-label="上移${label}">${icon('chevronUp', 17)}</button>
        <button class="vq-data-icon" data-vq-elastic="inline" data-down aria-label="下移${label}">${icon('chevronDown', 17)}</button>
      </li>`).join('')}
    </ol>
    <small class="vq-muted" role="status">拖动把手，或在标题上左滑上移、右滑下移</small>
  </div>`,
  mount(root, signal) {
    const status = root.querySelector('small')!
    bindReorder({
      list: root.querySelector('ol')!,
      announce: (item, position) => {
        status.textContent = item.querySelector('[data-name]')!.textContent + '已移至第 ' + position + ' 位'
      },
    }, signal)
  },
}

// The compact button occupies the toolbar's slot. At desktop sizes these
// controls exchange one continuous shell, with unscaled labels and glyphs.
function toolbarMotion(signal: AbortSignal) {
  const group: Animation[] = []
  const stop = () => { for (const animation of group.splice(0)) animation.cancel() }
  signal.addEventListener('abort', stop, { once: true })
  return (from: HTMLElement, to: HTMLElement) => {
    const touch = matchMedia('(pointer: coarse)').matches
    if (touch) anchorMorph(to, from)
    const start = from.getBoundingClientRect()
    stop()
    stopSurface(from)
    from.inert = true
    to.inert = false
    if (touch) return travel(to, 'list', true)
    if (!motionAllowed() || !to.animate || !start.width) return
    const end = to.getBoundingClientRect()
    if (!end.width || !end.height) return
    const dx = start.x - end.x + (start.width - end.width) / 2
    const dy = start.y - end.y + (start.height - end.height) / 2
    const sx = start.width / end.width, sy = start.height / end.height
    const duration = 135 + Math.min(148, 13 * Math.sqrt(Math.abs(start.width - end.width)))
    const play = (el: Element, frames: Keyframe[]) => {
      const animation = el.animate(frames, { duration, easing: seatCurve })
      animation.id = el === to ? 'vq-toolbar' : 'vq-toolbar-content'
      group.push(animation)
      watchMotion(animation)
    }
    play(to, [{ translate: dx + 'px ' + dy + 'px', scale: sx + ' ' + sy }, { translate: '0px 0px', scale: '1' }])
    const ink = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12
      const inverse = (ratio: number) => 1 / (ratio * (1 - t) + t)
      return { scale: inverse(sx) + ' ' + inverse(sy), opacity: Math.min(1, t * 1.7) }
    })
    for (const child of to.children) play(child, ink)
  }
}

const toolbar: Demo = {
  id: 'C36', title: '编辑器浮条', name: 'Editor Toolbar',
  html: `<div class="vq-stack vq-data vq-editor">
    <div class="vq-format" role="toolbar" aria-label="整段格式" id="vq-format">
      ${[['bold', '加粗'], ['italic', '斜体'], ['underline', '下划线']].map(([command, label]) =>
        `<button data-command="${command}" class="vq-data-icon" aria-label="${label}">${icon(command!)}</button>`
      ).join('')}
      <button class="vq-data-icon" aria-label="收起格式栏">${icon('x', 17)}</button>
    </div>
    <button inert data-vq-reopen class="vq-btn" aria-controls="vq-format"><span>显示格式栏</span></button>
    <textarea rows="2" aria-label="示例段落" class="vq-field">周六 06:20 在东码头集合。&#10;带上脚架和备用电池。</textarea>
  </div>`,
  mount(root, signal) {
    const bar = root.querySelector<HTMLElement>('[role=toolbar]')!
    const open = root.querySelector<HTMLButtonElement>('[aria-controls]')!
    const editor = root.querySelector('textarea')!
    bindAutoSize(editor, signal)
    const swap = toolbarMotion(signal)
    const set = (expanded: boolean) => {
      open.setAttribute('aria-expanded', String(expanded))
      swap(expanded ? open : bar, expanded ? bar : open)
      if (expanded) bar.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true })
      else editor.focus({ preventScroll: true })
    }
    signal.addEventListener('abort', () => { stopSurface(open); stopSurface(bar) }, { once: true })
    bindToolbar(bar, {
      keepFocus: () => document.activeElement === editor,
      active: command => editor.classList.contains('vq-text-' + command),
      run: command => editor.classList.toggle('vq-text-' + command),
      close: () => set(false),
    }, signal)
    const keys = { b:'bold', i:'italic', u:'underline' }
    for (const [letter,command] of Object.entries(keys)) {
      const tool = bar.querySelector<HTMLButtonElement>('[data-command=' + command + ']')!
      tool.setAttribute('aria-keyshortcuts','Control+' + letter + ' Meta+' + letter)
      tool.dataset.vqTip = tool.getAttribute('aria-label')!
    }
    editor.addEventListener('keydown', event => {
      if (event.isComposing || event.defaultPrevented || event.altKey || event.shiftKey ||
        !(event.ctrlKey || event.metaKey) || editor.readOnly) return
      const command = keys[event.key.toLowerCase() as keyof typeof keys]
      if (!command) return
      event.preventDefault()
      if (!event.repeat) bar.querySelector<HTMLButtonElement>('[data-command=' + command + ']')!.click()
    },{signal})
    listen(signal, open, 'click', () => set(true))
  },
}

export const data: Demo[] = [...fieldExamples, ...statusExamples, table, pager, split, order, toolbar]
