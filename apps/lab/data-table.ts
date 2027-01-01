import { bindDivider, bindSort, listen } from '../../packages/components/data.js'
import { scrollBar } from '../../packages/components/nav.js'
import { escape } from '../../packages/core/markup.js'
import { icon } from './icons.js'
import { recipe } from './recipe.js'
import type { Demo } from './types.js'

const types = ['文档', '图集', '演示']
const columns = ['名称', '页数', '修改']
const defaults = {
  names: ['旅行手记','春日影集','设计提案','会议纪要','城市图集','品牌规范','项目简报','阅读清单'],
  pages: [8,12,3,6,15,7,8,5],
  modified: ['03/18','03/14','03/10','03/09','03/08','03/02','02/28','02/24'],
  types: ['文档','图集','演示','文档','图集','文档','演示','文档'],
  sortBy: '修改', descending: true, nameWidth: 44, compact: false,
}

function compareRows(a: HTMLTableRowElement, b: HTMLTableRowElement, column: number) {
  const left = a.cells[column]!.textContent || '', right = b.cells[column]!.textContent || ''
  return column === 1 ? Number(left) - Number(right) : left.localeCompare(right,'zh',{numeric:true})
}

function fileRows(data: typeof defaults) {
  const count = data.names.length
  if (count > 10 || [data.pages,data.modified,data.types].some(a => a.length !== count))
    throw Error('请填 1 到 10 份文件，名称、页数、修改日期和类型的数量要一致')
  return data.names.map((name,i) => {
    const kind = types.indexOf(data.types[i]!)
    const date = data.modified[i]!, pages = data.pages[i]!
    if (kind < 0) throw Error('第 ' + (i+1) + ' 份文件的类型应为文档、图集或演示')
    if (!Number.isInteger(pages) || pages < 1 || pages > 9999) throw Error('页数请填 1 到 9999 的整数')
    const [month,day] = date.split('/').map(Number)
    if (!/^\d{2}\/\d{2}$/.test(date) || !day || day > ([31,29,31,30,31,30,31,31,30,31,30,31][month!-1] || 0))
      throw Error('修改日期请用有效的月/日，例如 03/18')
    const label = escape(name.trim())
    return `<tr data-kind="${kind}">
      <th scope="row"><button type="button" aria-pressed="false" aria-label="选择${types[kind]}「${label}」" title="${label}">
        ${icon(['file','image','slides'][kind]!,18)}${icon('selected',18)}<span>${label}</span>
      </button></th><td>${pages}</td><td>${date}</td>
    </tr>`
  }).join('')
}

const filters = `<div class="vq-file-tools">
    <label>${icon('search',16)}<input type="search" placeholder="搜索" aria-label="搜索文件" autocomplete="off"></label>
    <label><select aria-label="筛选文件">
      <option value="all">全部类型</option>
      ${types.map((type,i) => `<option value="${i}">${type}</option>`).join('')}
      <option value="selected">已选文件</option>
    </select>${icon('chevronDown',13)}</label>
    <button type="button" data-density aria-label="紧凑行距" title="紧凑行距" aria-pressed="false">${icon('spacing',18)}</button>
  </div>`

const divider = `<span class="vq-divider" role="separator" tabindex="0"
  aria-label="名称列宽" aria-controls="vq-name-col" aria-orientation="vertical"></span>`

const tableMarkup = `<div class="vq-files">
  ${filters}
  <div class="vq-table-frame">
    <div class="vq-data vq-data-scroll" data-vq-reflect role="region" aria-label="最近文件，可滚动" tabindex="0">
      <table class="vq-table" aria-label="最近文件">
        <colgroup><col><col><col></colgroup>
        <thead><tr>
          <th scope="col" id="vq-name-col"><button data-vq-elastic="row">名称${icon('chevronDown',13)}</button>${divider}</th>
          <th scope="col"><button data-vq-elastic="row">页数${icon('chevronDown',13)}</button></th>
          <th scope="col" aria-sort="descending"><button data-vq-elastic="row">修改${icon('chevronDown',13)}</button></th>
        </tr></thead>
        <tbody>${fileRows(defaults)}</tbody>
      </table>
      <div class="vq-file-empty" hidden>没有匹配的文件<button type="button">清除筛选</button></div>
    </div>
  </div>
  <div class="vq-file-summary">
    <output aria-live="polite"></output>
    <button type="button" data-clear hidden>清空选择</button>
    <button type="button" data-all-files>全选</button>
  </div>
</div>`

function bindFilters(root: HTMLElement, table: HTMLTableElement, stop: () => void, signal: AbortSignal) {
  const input = root.querySelector('input')!, select = root.querySelector('select')!
  const empty = root.querySelector<HTMLElement>('.vq-file-empty')!
  const all = root.querySelector<HTMLButtonElement>('[data-all-files]')!
  const clear = root.querySelector<HTMLButtonElement>('[data-clear]')!
  const rows = Array.from(table.tBodies[0]!.rows)
  const picked = new Set<HTMLTableRowElement>()
  const visible = () => rows.filter(row => !row.hidden)
  const pick = (row: HTMLTableRowElement, on: boolean) => {
    if (on) picked.add(row)
    else picked.delete(row)
    row.toggleAttribute('data-picked',on)
    row.querySelector('button')!.setAttribute('aria-pressed',String(on))
  }
  function count() {
    const shown = visible(), scope = picked.size ? [...picked] : shown
    const pages = scope.reduce((sum,row)=>sum+Number(row.cells[1]!.textContent),0)
    root.querySelector('output')!.textContent = (picked.size ? '已选 ' : '') + scope.length + ' 份 · ' + pages + ' 页'
    clear.hidden = !picked.size
    all.disabled = !shown.length || shown.every(row => picked.has(row))
  }
  function filter(reset = true) {
    stop()
    const q = input.value.trim().toLocaleLowerCase()
    for (const row of rows) {
      const match = select.value === 'all' || (select.value === 'selected' ? picked.has(row) : row.dataset.kind === select.value)
      row.hidden = !match || !row.cells[0]!.textContent!.toLocaleLowerCase().includes(q)
    }
    empty.hidden = !!visible().length
    if (reset) table.parentElement!.scrollTop = 0
    count()
    table.dispatchEvent(new Event('vq-surface-settled',{ bubbles:true }))
  }
  listen(signal,input,'input',e=>{ if (!(e instanceof InputEvent && e.isComposing)) filter() })
  listen(signal,input,'compositionend',()=>filter())
  listen(signal,input,'keydown',e=>{
    if (e.key !== 'Escape' || e.isComposing || !input.value) return
    e.stopPropagation()
    e.preventDefault()
    input.value = ''
    filter()
  })
  listen(signal,select,'change',()=>filter())
  listen(signal,empty.querySelector('button')!,'click',()=>{
    input.value = ''
    select.value = 'all'
    filter()
    input.focus({preventScroll:true})
  })
  bindSelection(table,signal,{ all,clear,select,visible,picked,pick,count,filter })
  count()
}

interface Selection {
  all: HTMLButtonElement, clear: HTMLButtonElement, select: HTMLSelectElement
  visible: () => HTMLTableRowElement[], picked: Set<HTMLTableRowElement>
  pick: (row: HTMLTableRowElement, on: boolean) => void, count: () => void, filter: (reset: boolean) => void
}

function bindSelection(table: HTMLTableElement, signal: AbortSignal, controls: Selection) {
  const { all, clear, select, visible, picked, pick, filter, count } = controls
  listen(signal,table.tBodies[0]!,'click',event=>{
    const row = event.target instanceof Element && event.target.closest('tr')
    if (!row || row.hidden) return
    pick(row,!picked.has(row))
    if (select.value === 'selected') {
      filter(false)
      select.focus({preventScroll:true})
    } else count()
  })
  listen(signal,all,'click',()=>{
    for (const row of visible()) pick(row,true)
    count()
    clear.focus({preventScroll:true})
  })
  listen(signal,clear,'click',()=>{
    for (const row of picked) pick(row,false)
    if (select.value === 'selected') select.value = 'all'
    filter(false)
    const target = all.disabled ? select : all
    target.focus({preventScroll:true})
  })
}

// Browsers may leave a keyboard target partly visible, or behind the
// pinned name column. Scroll just this table without disturbing the page.
function revealColumn(table: HTMLTableElement, signal: AbortSignal) {
  const port = table.parentElement!
  const name = table.tHead!.rows[0]!.cells[0]!
  listen(signal, table, 'focusin', event => {
    const item = event.target
    if (!(item instanceof HTMLElement) || port.scrollWidth <= port.clientWidth) return
    const cell = item.closest('th')
    if (!cell) return
    const style = getComputedStyle(name)
    const rtl = style.direction === 'rtl'
    const pinned = cell.cellIndex > 0 && style.insetInlineStart !== 'auto'
    const reserve = pinned ? name.getBoundingClientRect().width : 0
    const bounds = port.getBoundingClientRect(), box = item.getBoundingClientRect()
    const left = bounds.left + port.clientLeft + (rtl ? 0 : reserve)
    const right = bounds.left + port.clientLeft + port.clientWidth - (rtl ? reserve : 0)
    const delta = box.width > right - left ? (rtl ? box.right - right : box.left - left)
      : Math.min(0, box.left - left) + Math.max(0, box.right - right)
    if (delta) port.scrollLeft += delta
  })
}

export const table: Demo = {
  id: 'C32', title: '表格与排序', name: 'Data Table', html: tableMarkup,
  mount(root, signal) {
    const element = root.querySelector('table')!
    const files = root.querySelector<HTMLElement>('.vq-files')!
    const density = files.querySelector<HTMLButtonElement>('[data-density]')!
    const compact = (on: boolean) => {
      files.toggleAttribute('data-compact', on)
      density.setAttribute('aria-pressed',String(on))
    }
    compact(files.hasAttribute('data-compact'))
    scrollBar(element.parentElement!,element.tHead!,signal)
    const stop = bindSort(element,signal,compareRows)
    bindFilters(files,element,stop,signal)
    revealColumn(element,signal)
    listen(signal,density,'click',()=>{
      stop()
      compact(!files.hasAttribute('data-compact'))
      element.dispatchEvent(new Event('vq-surface-settled',{bubbles:true}))
    })
    bindDivider({
      handle: root.querySelector<HTMLElement>('[role=separator]')!, region: element,
      min: 34, max: 50, initial: Number(element.dataset.nameWidth ?? defaults.nameWidth),
      apply: value => { element.querySelector('col')!.style.width = value + '%' },
    }, signal)
  },
}

export const tableRecipe = recipe('点表头排序，拖动名称旁的分隔线调整列宽。筛选后可多选，底部会汇总页数。', defaults, {
  names:'按行填写 1 到 10 个文件名。',pages:'每份文件的页数。',modified:'同一年内的修改日期，格式为月/日。',types:'按行填写文档、图集或演示。',
  sortBy:'初始排序列，名称、页数或修改。',descending:'设为 false 改用升序。',nameWidth:'名称列宽度百分比，34 到 50。',compact:'是否启用紧凑行距。',
}, (root, data)=>{
  const { sortBy, descending, nameWidth, compact } = data
  if (!Number.isInteger(nameWidth) || nameWidth < 34 || nameWidth > 50) throw Error('名称列宽请填 34 到 50 之间的整数')
  const col = columns.indexOf(sortBy)
  if (col < 0) throw Error('排序列可选名称、页数或修改')
  const element = root.querySelector('table')!
  const body = element.tBodies[0]!
  body.innerHTML = fileRows(data)
  root.querySelector('.vq-files')!.toggleAttribute('data-compact', compact)
  element.dataset.nameWidth = String(nameWidth)
  element.querySelector('[aria-sort]')!.removeAttribute('aria-sort')
  element.tHead!.rows[0]!.cells[col]!.setAttribute('aria-sort', descending ? 'descending' : 'ascending')
  const rows = Array.from(body.rows)
  rows.sort((a,b) => (descending ? -1 : 1) * compareRows(a,b,col))
  body.replaceChildren(...rows)
})
