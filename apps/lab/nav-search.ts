import { bindSuggestions } from '../../packages/components/data.js'
import { navIconMarkup, searchBar, type SearchMode } from '../../packages/components/nav.js'
import { icon } from './icons.js'
import { button, part } from './nav-parts.js'
import type { Demo } from './types.js'

export const defaultDocuments = ['材质研究', '动态原型', '组件接口', '测试计划']
export const modes = { auto:'自动', field:'常驻', bar:'展开', icon:'图标', panel:'浮层' } as const
const variants = Object.entries(modes)

function examples(root: HTMLElement, documents: string[], input: HTMLInputElement, open: () => void, signal: AbortSignal) {
  const group = part(root,'.lab-find')
  for (const title of documents.slice(0,2)) {
    const item = document.createElement('button')
    item.type = 'button'
    item.className = 'vq-action'
    item.textContent = title
    item.addEventListener('click', () => {
      open()
      input.value = title
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.select()
    }, {signal})
    group.append(item)
  }
}

function switcher(root: HTMLElement, initial: SearchMode, change: (mode:SearchMode)=>void, signal: AbortSignal) {
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-search-variant]')
  const select = part<HTMLSelectElement>(root,'select')
  function reflect(next: SearchMode) {
    select.value = next
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.searchVariant === next))
  }
  function choose(next: SearchMode) {
    reflect(next)
    change(next)
  }
  reflect(initial)
  select.addEventListener('change',()=>choose(select.value as SearchMode), {signal})
  for (const button of buttons) button.addEventListener('click',()=>choose(button.dataset.searchVariant as SearchMode), {signal})
}

function mount(root: HTMLElement, signal: AbortSignal) {
  const output = part(root,'output')
  const documents: string[] = output.dataset.documents ? JSON.parse(output.dataset.documents) : defaultDocuments
  const group = part(root,'.lab-find')
  const input = part<HTMLInputElement>(root,'form input')
  const list = part(root,'[role=listbox]')
  const status = part(root,'[data-find-status]')
  const mode = (output.dataset.mode ?? 'auto') as SearchMode
  const empty = output.dataset.empty || '未找到文档'
  const find = (term: string) => {
    const words = term.trim().toLocaleLowerCase().split(/\s+/)
    return documents.filter(title => words.every(word => title.toLocaleLowerCase().includes(word)))
  }
  const session = bindSuggestions({
    input, list, status, empty, failed:'无法读取文档', pickFirst:true, bounds:part(root,'form'),
    async query(term) { return find(term) },
    commit(title) {
      group.hidden = true
      output.textContent = '已选择 ' + title
      input.setSelectionRange(title.length, title.length)
      part(root,'button[data-clear]').hidden = false
      part(root,'.vq-nav-search').setAttribute('data-search-value','')
    },
    onEscape() { control?.close() }
  },signal)
  const control = searchBar(root,signal,query=>{
    group.hidden = !!query.trim()
    const hits = find(query)
    output.textContent = !query.trim() ? '' : hits.length > 1 ? hits.length + ' 个匹配的文档' : hits[0] ?? empty
    if (!query) session.refresh()
  },()=>{
    session.close()
    output.textContent = ''
    group.hidden = false
  },{mode, openOnFocus:true})
  if (!control) return
  examples(root,documents,input,control.open,signal)
  switcher(root,mode,next=>{
    if (control.expanded()) control.close(false)
    control.setMode(next)
  },signal)
}

export const search: Demo = {
  id:'C15', title:'搜索栏', name:'Search', mount,
  html: `<div class="vq-nav vq-stack vq-nav-search lab-search-demo">
    <div class="lab-search-variants" role="group" aria-label="搜索栏形式">
      ${variants.map(([key,name])=>`<button type="button" class="vq-action" data-search-variant="${key}">${name}</button>`).join('')}
    </div>
    <label class="lab-search-select">形式<select aria-label="搜索栏形式">
      ${variants.map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}
    </select></label>
    ${button('search','<span>搜索文档</span>','aria-expanded="false" aria-controls="vq-searchbar" aria-label="搜索文档"')}
    <form role="search" id="vq-searchbar" hidden aria-label="文档">
      <div>${icon('search')}<input type="text" inputmode="search" role="combobox" aria-autocomplete="list" aria-controls="vq-document-list"
        aria-label="搜索文档" placeholder="搜索文档" autocomplete="off" enterkeyhint="search">
      <button type="button" class="vq-action vq-inline-icon" data-clear aria-label="清除" hidden>${icon('x',16)}</button></div>
      ${navIconMarkup({ icon:'close', label:'取消搜索', marker:'cancel' })}
      <span data-find-status aria-hidden="true"></span>
    </form>
    <ul role="listbox" id="vq-document-list" aria-label="匹配的文档" hidden></ul>
    <div class="lab-find" aria-label="搜索示例" role="group"></div>
    <output class="vq-muted"></output>
  </div>`,
}
