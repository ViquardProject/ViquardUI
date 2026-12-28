import { surface } from '../../packages/dom/surface.js'
import { bindCollection, bindPageWindow, bindCollapsible, bindReorder, listen, type CollectionItem } from '../../packages/components/data.js'
import { dismissModal, travel } from '../../packages/components/nav.js'
import { icon } from './icons.js'
import { board } from './alt-collections-board.js'
import type { Demo } from './types.js'

const titles = ['海岸日记','白沙滩','晨雾','夏日漫游','灯塔','山间漫步','落日','北极光']
function records(): CollectionItem[] {
  return Array.from({length:1000},(_,i)=>({
    key:'note-'+i,
    title:titles[i===999 ? 0 : i%titles.length]!,
    detail:'手记 ' + (i+1) + (i%41===8 ? ' · 已锁定' : ''),
    disabled:i%41===8
  }))
}

function library(root: HTMLElement, signal: AbortSignal) {
  let items = records(), selected: ReadonlySet<string> = new Set()
  const view = root.querySelector<HTMLElement>('[data-window]')!
  const count = root.querySelector('output')!
  const all = root.querySelector<HTMLButtonElement>('[data-all]')!
  const status = root.querySelector<HTMLElement>('[role=status]')!
  const archive = root.querySelector<HTMLButtonElement>('[data-archive]')!
  const clear = root.querySelector<HTMLButtonElement>('[data-clear]')!
  const filter = root.querySelector<HTMLButtonElement>('[data-filter]')!
  const dialog = root.querySelector('dialog')!
  let current: CollectionItem | undefined
  const collection = bindCollection(view,signal,{
    items,
    changed(keys,eligible,hidden) {
      selected = keys
      const message = '已选 ' + keys.size + (hidden ? ' · 隐藏 ' + hidden : '')
      if (count.value !== message) count.value = message
      if (clear.disabled !== !keys.size) clear.disabled = archive.disabled = !keys.size
      const label = '选择结果 ' + eligible + ' 项'
      if (all.textContent !== label) all.textContent = label
      if (all.disabled !== !eligible) all.disabled = !eligible
    },
    open: item=>{ status.textContent = item.title + ' · ' + item.detail + '　海边散步的记录' },
    more(item) {
      current = item
      dialog.querySelector('strong')!.textContent = item.title + ' · ' + item.detail
      dialog.showModal()
      surface(dialog)
      travel(dialog,'alert',true)
    }
  })
  function remove(keys: ReadonlySet<string>) {
    const index = collection.indexOf(keys)
    items = items.filter(i=>!keys.has(i.key))
    collection.replace(items)
    collection.focus(index)
    status.textContent = '已移除 ' + keys.size + ' 项，剩余 ' + items.length + ' 项'
  }
  listen(signal,dialog.querySelector('[data-remove]')!,'click',()=>dismissModal(dialog,'remove'))
  listen(signal,dialog,'close',()=>{
    if (dialog.returnValue==='remove' && current) remove(new Set([current.key]))
    dialog.returnValue = ''
  })
  listen(signal,all,'click',collection.selectAll)
  listen(signal,clear,'click',()=>{ collection.clear(); all.focus({preventScroll:true}) })
  listen(signal,archive,'click',()=>{
    if (root.querySelector<HTMLInputElement>('[data-offline]')!.checked) {
      status.textContent = '无法归档，选择已保留。关闭断线模拟后重试'
    } else remove(selected)
  })
  listen(signal,filter,'click',()=>{
    const next = filter.getAttribute('aria-pressed') !== 'true'
    filter.setAttribute('aria-pressed',String(next))
    collection.filter(i=>!next || i.title === titles[0])
  })
  signal.addEventListener('abort',()=>dialog.close(),{once:true})
}

const files: Demo = {
  id:'C31', title:'千条手记与多选', name:'Virtual Collection', wide:true,
  html:`<div class="vq-data vq-stack vq-library">
    <div class="vq-data-line"><output></output><button class="vq-btn" data-clear>清空</button>
      <button class="vq-btn" data-archive>归档</button></div>
    <div class="vq-data-line"><button class="vq-data-action" data-all></button>
      <button class="vq-btn" data-filter aria-pressed="false">仅海岸日记</button></div>
    <div data-window tabindex="0" role="region" aria-label="手记列表" data-private>
      <i aria-hidden="true" data-height></i><ol aria-label="手记"></ol>
    </div>
    <label class="vq-test-condition"><input type="checkbox" data-offline>模拟归档断线</label>
    <small class="vq-muted" role="status">方向键移动，按住 Shift 扩选</small>
    <dialog class="vq-note-menu" aria-label="手记操作"><strong></strong>
      <form method="dialog"><button class="vq-btn" autofocus>取消</button>
      <button type="button" class="vq-btn" data-remove>移除手记</button></form>
    </dialog>
  </div>`,
  mount:library
}

const pages: Demo = {
  id:'C33', title:'长分页与跳页', name:'Page Window', wide:true,
  html:`<div class="vq-data vq-stack vq-reader">
    <strong data-results></strong>
    <nav aria-label="手记分页" class="vq-pages">
      <a data-previous data-origin="previous" aria-label="上一页">${icon('chevronLeft')}</a>
      <span data-numbers></span><output></output>
      <a data-next data-origin="next" aria-label="下一页">${icon('chevronRight')}</a>
    </nav>
    <form><label>前往<input class="vq-field" data-jump data-origin="jump" autocomplete="off"
      inputmode="numeric" aria-label="页码" aria-describedby="vq-page-feedback" value="24"></label>
      <button data-origin="go" class="vq-btn">跳转</button></form>
    <label class="vq-test-condition"><input type="checkbox" data-offline>模拟下次加载失败</label>
    <small role="status" id="vq-page-feedback"></small><button class="vq-btn" data-retry hidden>重试</button>
  </div>`,
  mount(root,signal) {
    const fail = root.querySelector<HTMLInputElement>('[data-offline]')!
    bindPageWindow(root,signal,{
      total:96, initial:24, prefix:'C33-notes-',
      load(page,task) {
        const offline = fail.checked
        fail.checked = false
        return new Promise<string>((resolve,reject)=>{
          const timer = setTimeout(()=> {
            if (offline) reject(new Error('Offline'))
            else resolve(titles[(page-1)%titles.length]!)
          },page===24 ? 0 : page%2 ? 610 : 270)
          task.addEventListener('abort',()=>{ clearTimeout(timer); reject(task.reason) },{once:true})
        })
      },
      show(page,name) { root.querySelector('strong')!.textContent = '第 ' + page + ' 页　' + name }
    })
  }
}

const split: Demo = {
  id:'C34', title:'可折叠分栏', name:'Collapsible Split View', wide:true,
  html:`<div class="vq-data vq-stack vq-fold">
    <div class="vq-data-line">
      <button class="vq-btn" data-fold aria-controls="vq-note-index">收起目录</button>
      <button class="vq-btn" data-reset>恢复均分</button>
    </div>
    <div class="vq-split">
      <div id="vq-note-index">${titles.slice(0,3).map((name,i)=>
        `<button class="vq-data-action" ${i===0?'aria-current="page"':''}>${name}</button>`).join('')}</div>
      <span class="vq-divider" role="separator" tabindex="0" aria-label="目录比例" aria-orientation="vertical"
        aria-controls="vq-note-index"></span>
      <div><span><strong>海岸日记</strong><small class="vq-muted">手记 1</small></span></div>
    </div>
    <dialog aria-label="目录" class="vq-note-menu"><button class="vq-btn">关闭</button></dialog>
  </div>`,
  mount(root,signal) {
    const pane = root.querySelector<HTMLElement>('#vq-note-index')!
    const handle = root.querySelector<HTMLElement>('[role=separator]')!
    const divider = bindCollapsible({
      region:handle.parentElement!,handle,pane,initial:50,
      toggle:root.querySelector<HTMLButtonElement>('[data-fold]')!,drawer:root.querySelector('dialog')!
    },signal)
    listen(signal,root.querySelector('[data-reset]')!,'click',()=>{
      divider.set(50)
      divider.collapse(false)
    })
    pane.querySelectorAll('button').forEach((button,i)=>listen(signal,button,'click',()=>{
      pane.querySelector('[aria-current]')?.removeAttribute('aria-current')
      button.setAttribute('aria-current','page')
      root.querySelector('strong')!.textContent = button.textContent
      root.querySelector('small')!.textContent = '手记 ' + (i+1)
    }))
  }
}

const sorting: Demo = {
  id:'C35', title:'长列表边缘排序', name:'Autoscroll Reorder', wide:true,
  html:`<div class="vq-data vq-stack vq-long-order">
    <div data-scroll tabindex="0" role="region" aria-label="手记排序，可滚动">
      <ol class="vq-order" aria-label="手记顺序">${Array.from({length:48},(_,i)=>{
        const label = (i+1) + ' · ' + titles[i%titles.length]
        return `<li data-item="${i}"><span data-grip aria-hidden="true">${icon('grip')}</span>
          <span data-name>${label}</span>
          <button class="vq-data-icon" data-up aria-label="上移${label}">${icon('chevronUp',17)}</button>
          <button class="vq-data-icon" data-down aria-label="下移${label}">${icon('chevronDown',17)}</button></li>`
      }).join('')}</ol>
    </div>
    <small class="vq-muted" role="status">握住把手拖到边缘滚动，Esc 取消</small>
  </div>`,
  mount(root,signal) {
    bindReorder({
      list:root.querySelector('ol')!,
      viewport:root.querySelector<HTMLElement>('[data-scroll]')!,
      announce(item,position) {
        root.querySelector('small')!.textContent = item.querySelector('[data-name]')!.textContent + ' 已移至第 ' + position + ' 位'
      }
    },signal)
  }
}

export const collections: Demo[] = [files,pages,split,sorting,board]
