import { fieldMotion } from '../../packages/dom/transitions.js'
import { contentMotion, contextMenu, dismissModal, modal, popover, sheet, tooltip } from '../../packages/components/nav.js'
import { icon } from './icons.js'
import { artwork } from './studio-parts.js'
import { button, command, part, popup } from './nav-parts.js'
import type { Demo } from './types.js'

// Keep the label wrapper so the button's shape, focus ring and pressed
// state can continue independently of the changing ink.
function changingLabel(target: HTMLElement, signal: AbortSignal) {
  const shift = contentMotion(signal)
  return (text: string) => {
    if (target.textContent === text) return
    const direction = text.length < (target.textContent?.length || 0) ? -1 : 1
    target.textContent = text
    shift(target, direction, 5)
  }
}

function destinations(level: string, parent: string, label: string, names: string[]) {
  const attrs = 'data-vq-level="' + level + '" hidden'
  const back = command('chevron-left', (level === 'archive' ? icon('folder', 20) : '') + label, '', attrs +
    ' data-back data-branch="' + parent + '" aria-label="返回上一级，' + label + '"')
  const entries = names.map(name => {
    const path = level === 'archive' ? label + ' / ' + name : name
    return command('check', name, path, attrs + ' data-location' +
      (name === '收件箱' ? ' aria-current="location"' : ''))
  })
  return back + entries.join('')
}

function folder(label: string, target: string, source = '') {
  const attrs = source ? 'data-vq-level="' + source + '" data-section hidden' : 'data-no-icon'
  return command('folder', label + icon('chevron-right', 16), '',
    attrs + ' data-branch="' + target + '" aria-description="进入下一级菜单"')
}

const fileMenu: Demo = {
  id: 'C19', title: '级联菜单', name: 'Menu',
  html: `<div class="vq-stack vq-nav">
    <output class="vq-muted">海岸日记 · 收件箱</output>
    <div class="vq-row">
      <button type="button" class="vq-btn vq-glass-source vq-menu-source" aria-label="文件操作"
        aria-haspopup="menu" aria-controls="vq-file" aria-expanded="false"><span>操作</span>${icon('chevron-down',15)}</button>
    </div>
    ${popup('vq-file', '文件操作',
      command('star', '标星', 'star', 'data-no-icon') + folder('移动到', 'move') +
      destinations('move', '', '移动到', ['收件箱', '旅行', '随笔']) +
      folder('归档', 'archive', 'move') +
      destinations('archive', 'move', '归档', ['今年', '去年', '往年']))}
  </div>`,
  mount(root, signal) {
    const trigger = part(root, '[aria-haspopup]')
    const status = part(root, 'output')
    const name = status.dataset.file ?? '海岸日记'
    let starred = status.hasAttribute('data-starred')
    let path = '收件箱'
    const panel = part(root, '[role="menu"]')
    const action = part(panel, '[data-value="star"]').lastChild!
    const add = action.textContent
    const display = () => {
      action.textContent = starred ? '移除星标' : add
      status.textContent = (starred ? '已标星 · ' : '') + name + ' · ' + path
    }
    display()
    contextMenu(part(root, '.vq-nav'), trigger, panel, signal, key => {
      if (key === 'star') {
        starred = !starred
      } else {
        path = key
        panel.querySelectorAll<HTMLElement>('[data-location]').forEach(item => {
          if (item.dataset.value === path) item.setAttribute('aria-current', 'location')
          else item.removeAttribute('aria-current')
        })
      }
      display()
    })
  },
}

const bubble: Demo = {
  id: 'C20', title: '信息浮层', name: 'Popover',
  html: `<div class="vq-nav lab-photo">
    <img alt="海面上的船迹" loading="lazy" draggable="false">
    <button type="button" class="vq-btn vq-glass-source" aria-expanded="false" aria-controls="vq-info"><span class="vq-popover-label">照片信息</span></button>
    <section id="vq-info" aria-label="照片信息" class="vq-float vq-callout" hidden>
      <div><strong>海岸线</strong><p>35 mm　ƒ/2.8　ISO 100</p>
        ${button('', '收藏', 'aria-pressed="false"')}${button('', '关闭', 'data-close')}
      </div>
    </section>
  </div>`,
  mount(root, signal) {
    part<HTMLImageElement>(root, 'img').src = artwork('coast')
    const panel = part(root, 'section')
    const layer = popover(part(root, '[aria-expanded]'), panel, signal)
    const save = part(panel, '[aria-pressed]')
    const initial = part(save, 'span').textContent!
    const label = changingLabel(part(save, 'span'), signal)
    save.addEventListener('click', () => {
      const active = save.getAttribute('aria-pressed') === 'true'
      save.setAttribute('aria-pressed', String(!active))
      label(active ? initial : '已收藏')
    }, { signal })
    part(panel, '[data-close]').addEventListener('click', () => layer.close(true), { signal })
  },
}

const hint: Demo = {
  id: 'C21', title: '悬停提示', name: 'Tooltip',
  html: `<div class="vq-nav vq-row">
    <button type="button" class="vq-btn vq-glass-source" aria-pressed="false" aria-describedby="vq-tip">${icon('heart',18)}<span>收藏</span></button>
    <div hidden id="vq-tip" role="tooltip" class="vq-float vq-callout"><div><span>保存到个人收藏夹</span></div></div>
  </div>`,
  mount(root, signal) {
    const trigger = part(root, 'button')
    const text = part(root, '[role="tooltip"]')
    const originalLabel = part(trigger, 'span').textContent!
    const originalHint = part(text, 'span').textContent!
    const label = changingLabel(part(trigger, 'span'), signal)
    const hint = changingLabel(part(text, 'span'), signal)
    tooltip(trigger, text, signal)
    trigger.addEventListener('click', () => {
      const active = trigger.getAttribute('aria-pressed') === 'true'
      trigger.setAttribute('aria-pressed', String(!active))
      label(active ? originalLabel : trigger.dataset.activeLabel ?? '已收藏')
      hint(active ? originalHint : text.dataset.activeTip ?? '从收藏夹中移除')
    }, { signal })
  },
}

const confirm: Demo = {
  id: 'C22', title: '确认对话框', name: 'Dialog',
  html: `<div class="vq-nav vq-stack">
    <button type="button" class="vq-btn vq-glass-source" aria-haspopup="dialog"
      aria-controls="vq-confirm" aria-expanded="false">${icon('trash',17)}<span>移除草稿</span></button>
    <output class="vq-muted"></output>
    <dialog class="vq-nav-modal vq-nav-confirm" id="vq-confirm" aria-labelledby="vq-confirm-heading" aria-describedby="vq-confirm-copy">
      <form method="dialog">
        <h3 id="vq-confirm-heading">移除这份草稿？</h3>
        <p class="vq-muted" id="vq-confirm-copy">“海岸日记”将移入回收站。</p>
        <div class="vq-row">
          <button class="vq-btn" value="cancel" data-safe>取消</button>
          <button class="vq-btn" value="remove">移除</button>
        </div>
      </form>
    </dialog>
  </div>`,
  mount(root, signal) {
    const dialog = part<HTMLDialogElement>(root, 'dialog')
    const trigger = part(root, '[aria-haspopup]')
    const status = part(root, 'output')
    const replace = fieldMotion(signal)
    modal(trigger, dialog, signal)
    dialog.addEventListener('close', () => {
      if (dialog.open || dialog.returnValue !== 'remove') return
      const undo = document.createElement('button')
      undo.type = 'button'
      undo.className = trigger.className
      undo.innerHTML = '<span>撤销</span>'
      replace(trigger, undo, () => {
        status.textContent = '已移到回收站'
        trigger.hidden = true
        status.before(undo)
      })
      undo.addEventListener('click', () => {
        replace(undo, trigger, () => {
          undo.remove()
          status.textContent = '已恢复草稿'
          trigger.hidden = false
        })
        trigger.focus({ preventScroll: true })
      }, { signal, once: true })
      undo.focus({ preventScroll: true })
    }, { signal })
  },
}

export const cities = ['杭州', '北京', '上海', '南京', '广州', '成都', '武汉', '青岛', '宁波', '西安', '厦门', '昆明']
const bottomSheet: Demo = {
  id: 'C23', title: '城市选择器', name: 'Picker',
  html: `<div class="vq-nav vq-stack">
    <button type="button" class="vq-btn vq-glass-source" aria-haspopup="dialog"
      aria-expanded="false" aria-controls="vq-city-picker"><span>选择城市</span>${icon('chevron-down',15)}</button>
    <output class="vq-muted">当前城市 · 杭州</output>
    <dialog class="vq-nav-modal vq-nav-sheet" data-options id="vq-city-picker" aria-labelledby="vq-city-title">
      <div data-handle aria-hidden="true"></div>
      <form method="dialog" class="vq-row">
        <button type="button" class="vq-action vq-inline-icon" data-expand aria-label="展开" aria-expanded="false"
          data-more="展开" data-less="收起">${icon('chevron-up',19)}</button>
        <h3 id="vq-city-title">选择城市</h3>
        <button type="submit" class="vq-action vq-inline-icon" data-safe aria-label="关闭">${icon('x',18)}</button>
      </form>
      <div class="vq-nav-list">
        ${cities.map((city, i) => button('', city, 'aria-pressed="' + (i === 0) + '"')).join('')}
      </div>
    </dialog>
  </div>`,
  mount(root, signal) {
    sheet(root, signal)
    const dialog = part<HTMLDialogElement>(root, 'dialog')
    const label = changingLabel(part(root, 'output'), signal)
    dialog.querySelectorAll<HTMLButtonElement>('[aria-pressed]').forEach(item => {
      item.addEventListener('click', () => {
        if (!dialog.open || dialog.hasAttribute('data-leaving')) return
        part(root, '[aria-pressed="true"]').setAttribute('aria-pressed', 'false')
        item.setAttribute('aria-pressed', 'true')
        label('当前城市 · ' + item.textContent)
        dismissModal(dialog)
      }, { signal })
    })
  },
}

export const layers: Demo[] = [fileMenu, bubble, hint, confirm, bottomSheet]
