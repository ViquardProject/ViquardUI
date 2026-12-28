import { flipGroup } from '../../packages/dom/morph.js'
import { contextMenu } from '../../packages/components/nav.js'
import { part } from './nav-parts.js'
import { glyph } from './icons.js'
import { commands, row } from './studio-parts.js'

function pin(card: HTMLElement, title: string, close: () => void, select: (id: string) => void) {
  const pins = document.getElementById('lab-pins')!
  const existing = pins.querySelector('[data-ref="' + card.id + '"]')
  if (existing) existing.remove()
  else {
    const link = document.createElement('button')
    link.dataset.ref = card.id
    link.className = 'lab-pin vq-action'
    link.innerHTML = glyph('push-pin',17)
    link.append(title)
    link.onclick = () => { close(); select(card.id); card.focus({preventScroll:true}) }
    pins.append(link)
  }
  pins.hidden = pins.childElementCount < 2
  card.toggleAttribute('data-pinned',!existing)
}

function activate(card: HTMLElement, signal: AbortSignal, close: () => void, select: (id: string) => void) {
  const trigger = part(card,'.lab-more')
  const title = part(card,'h3').firstChild!.textContent!.trim()
  const key = 'commands-' + card.id
  const label = card.hasAttribute('data-pinned') ? '从常用移除' : '添加到常用'
  const holder = document.getElementById('lab-main')!
  holder.insertAdjacentHTML('beforeend',commands(key,title + '的操作',
    row('focus','单独查看','eye') + row('pin',label,'push-pin') +
    row('variants','尺寸与样式','sliders-horizontal','data-section') +
    row('reset','重置示例','arrow-counter-clockwise','data-section')))
  const panel = part(holder,'#' + key)
  trigger.setAttribute('aria-controls',key)
  trigger.setAttribute('aria-haspopup','menu')
  trigger.setAttribute('aria-expanded','false')
  const heading = part(card,'.lab-heading')
  const sidebar=document.getElementById('lab-sidebar')!
  const arrange=flipGroup(sidebar,signal)
  const show = contextMenu(heading,trigger,panel,signal,action => {
    if (action === 'pin') {
      arrange(()=>[...sidebar.querySelectorAll('.lab-pin,.lab-nav')],()=>pin(card,title,close,select))
      part(panel,'[data-value=pin]').innerHTML = glyph('push-pin',18) +
        (card.hasAttribute('data-pinned') ? '从常用移除' : '添加到常用')
    } else if (action === 'reset') part(card,'.lab-reset').click()
    else if (action === 'focus') select(card.id)
    else if (action === 'variants') location.hash = 'variants'
  })
  card.addEventListener('contextmenu', e => {
    if (e.defaultPrevented || !(e.target instanceof Element)) return
    if (e.target.closest('.lab-stage:not(:empty) > *, .lab-heading')) return
    e.preventDefault()
    show(e.clientX,e.clientY)
  },{signal})
  signal.addEventListener('abort',() => panel.remove(),{once:true})
}

/** Never intercept gestures over a working example. Allocate the command rows only on demand. */
export function catalog(signal: AbortSignal, close: () => void, select: (id:string) => void) {
  const ready = new WeakSet<HTMLElement>()
  const prepare = (e: Event) => {
    const el = e.target
    if (!(el instanceof Element)) return
    const card = el.closest<HTMLElement>('.lab-card')
    if (!card || ready.has(card) || !el.closest('.lab-heading') && e.type !== 'contextmenu') return
    if (el.closest('.lab-reset,.lab-example,.lab-stage > *')) return
    ready.add(card)
    activate(card,signal,close,select)
  }
  for (const name of ['contextmenu','pointerdown','keydown','click','focusin']) {
    document.getElementById('lab-main')!.addEventListener(name,prepare,{capture:true,signal})
  }
}
