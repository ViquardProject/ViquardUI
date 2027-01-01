import { tagsRecipe } from './tags.js'
import { stepsRecipe } from './steps.js'
import { alertRecipe } from './alert.js'
import { descriptionsRecipe } from './descriptions.js'
import { tabMotion } from '../../packages/dom/transitions.js'
import { utilityRecipes } from './utilities.js'
import type { mountGallery } from './examples.js'
import { fields } from './recipes-fields.js'
import { surfaces } from './recipes-surfaces.js'
import { collection } from './recipes-collection.js'
import type { Recipe } from './recipe.js'
import { controls } from './recipes-controls.js'
import { navigation } from './recipes-navigation.js'
import { data } from './recipes-data.js'
import { reservePreview } from './preview-size.js'
import { refreshPaper, selectPaper } from './preview-paper.js'
import { artwork } from './studio-parts.js'
import { codeView, initialStyles, parseOptions, scopedStyles, selectValue } from './playground-code.js'

const recipes: Record<string,Recipe> = { ...controls, ...navigation, ...data, ...fields, ...surfaces, ...collection, ...utilityRecipes,
  C75:tagsRecipe, C76:stepsRecipe, C77:alertRecipe, C78:descriptionsRecipe }
const get = (key: string) => document.getElementById('lab-' + key)!
type Tab = 'json' | 'css'
interface Draft {
  valid?: string
  json: string
  css: string
  style: string
  errors: Record<Tab, string>
}
function initial(id: string): Draft {
  const config = recipes[id]!.defaults
  const rows = Object.entries(config).map(([name, value]) => {
    const short = JSON.stringify(value)
    const text = Array.isArray(value) && short.length > 22
      ? JSON.stringify(value, null, 2).replaceAll('\n', '\n  ') : short
    return '  "' + name + '": ' + text
  })
  const json = '{\n' + rows.join(',\n') + '\n}'
  return { json, css: initialStyles(id), style: '', errors: { json:'', css:'' } }
}

function describe(info: Recipe, tab: Tab, field: HTMLTextAreaElement) {
  const heading = get('guide')
  const list = get('tips')
  heading.textContent = tab === 'json' ? '参数说明' : '样式说明'
  const css = info === recipes.C01 ? {
    '.vq-actions': '这组按钮的容器。用 gap 调整按钮间距。',
    '.vq-primary': '只改主按钮，其他按钮保持原样。',
    '--vq-accent': '主按钮的底色。试试 #8254d0。',
    'padding-inline': '文字两边的留白，数值越大按钮越宽。',
  } : {
    '.lab-stage': '只影响当前组件的预览区。',
    [info === recipes.C03 ? '--vq-switch-on' : info === recipes.C10 ? '--vq-dock-ink' : '--vq-accent']:
      '控件的强调色。试试 #8254d0。',
    'font-size': '调整继承这个字号的文字。',
    'color': '文字颜色。背景色用 background-color。',
  }
  list.replaceChildren()
  for (const [name, tip] of Object.entries(tab === 'json' ? info.tips : css)) {
    const term = document.createElement('dt')
    const help = document.createElement('dd')
    if (tab === 'json') {
      const link = document.createElement('button')
      link.textContent = name
      link.dataset.vqTip = '选中 ' + name + ' 的值'
      link.addEventListener('click', () => selectValue(field, name))
      term.append(link)
    } else term.textContent = name
    help.textContent = tip
    list.append(term, help)
  }
}

function clipboard(field: HTMLTextAreaElement, signal: AbortSignal) {
  const button = get('copy-code')
  let timer = 0
  button.addEventListener('click', async () => {
    clearTimeout(timer)
    try {
      await navigator.clipboard.writeText(field.value)
      button.setAttribute('data-copied', '')
      get('copied').textContent = '已复制'
    } catch {
      field.focus()
      field.select()
      get('copied').textContent = document.execCommand('copy') ? '已复制' : '已选中，请手动复制'
    }
    timer = window.setTimeout(() => {
      button.removeAttribute('data-copied')
      get('copied').textContent = ''
    }, 1600)
  }, { signal })
  signal.addEventListener('abort', () => clearTimeout(timer), { once:true })
}

function preview(signal: AbortSignal, reveal: ReturnType<typeof tabMotion>) {
  const bench = get('workbench')
  const zoom = get('zoom')
  const buttons = get('backgrounds').querySelectorAll<HTMLElement>('button')
  const chosen = (get('scenery') as HTMLInputElement).checked ? 'soft' : 'plain'
  const paper = (name: string) => {
    selectPaper(bench,name)
    buttons.forEach(node => {
      node.tabIndex = node.dataset.paper === name ? 0 : -1
      node.setAttribute('aria-checked', String(node.dataset.paper === name))
    })
  }
  for (const name of ['lake','coast']) bench.style.setProperty('--' + name, 'url("' + artwork(name) + '")')
  buttons.forEach((node, i) => {
    node.addEventListener('click', () => paper(node.dataset.paper!), { signal })
    node.addEventListener('keydown', event => {
      if (!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp'].includes(event.key)) return
      event.preventDefault()
      const rtl = getComputedStyle(node).direction === 'rtl'
      const step = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1
      const next = buttons[(i + step + buttons.length) % buttons.length]!
      next.click()
      next.focus()
    }, { signal })
  })
  get('scenery').addEventListener('change', e => paper((e.target as HTMLInputElement).checked ? 'soft' : 'plain'), { signal })
  paper(chosen)
  const expand = (state: boolean) => {
    bench.toggleAttribute('data-zoom', state)
    document.body.toggleAttribute('data-preview-zoom', state)
    zoom.setAttribute('aria-expanded', String(state))
    zoom.dataset.vqTip = state ? '退出放大预览' : '放大预览'
    zoom.setAttribute('aria-label', zoom.dataset.vqTip)
    for (const item of document.querySelectorAll<HTMLElement>('#lab-main > :not(#lab-workbench), .lab-lower, #lab-example .lab-heading')) {
      item.inert = state
    }
    get('sidebar').inert = state || matchMedia('(max-width: 900px)').matches || document.documentElement.hasAttribute('data-collapsed')
    get('skip').inert = state
    refreshPaper(bench)
    zoom.focus({ preventScroll: true })
    reveal(get('example'))
  }
  const close = () => { if (bench.hasAttribute('data-zoom')) expand(false) }
  zoom.addEventListener('click', () => expand(!bench.hasAttribute('data-zoom')), { signal })
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || e.defaultPrevented || !bench.hasAttribute('data-zoom')) return
    // Anchored dialog popovers listen on document as well. Let the innermost
    // open control handle this key, but ignore a panel already fading out.
    const layers = document.querySelectorAll(
      'dialog[open], [role=dialog][popover]:not([hidden],[inert]), [role=menu]:not([hidden]), [role=listbox]:not([hidden])')
    if (!Array.from(layers).some(el => el.getClientRects().length)) close()
  }, { signal })
  window.addEventListener('hashchange', () => {
    if (location.hash && !/^#C\d{2}-/.test(location.hash)) close()
  }, { signal })
  return close
}

function editorTabs(signal: AbortSignal, select: (key:Tab) => boolean) {
  const reveal = tabMotion(signal)
  for (const key of ['json','css'] as const) get(key).addEventListener('click', () => {
    if (select(key)) reveal(get('tips'))
  }, { signal })
}

function reportError(field: HTMLTextAreaElement, message: string) {
  get('error').textContent = message
  field.setAttribute('aria-invalid', String(!!message))
}

function editor(signal: AbortSignal, render: (id: string, json: string) => void) {
  const field = get('code') as HTMLTextAreaElement
  const highlight = codeView(field, get('lines'), get('highlight'), signal)
  const sheet = document.createElement('style')
  document.head.append(sheet)
  const drafts = new Map<string, Draft>()
  let active = ''
  let tab: Tab = 'json'
  let draft: Draft
  const edit = (restore = false) => {
    draft[tab] = field.value
    highlight()
    try {
      if (tab === 'json') { render(active, field.value); draft.valid = field.value }
      else sheet.textContent = draft.style = restore ? '' : scopedStyles(field.value)
      // The editor is outside the glass host. A same-size replacement or
      // CSS edit need not produce a resize or a pointer event in the card.
      refreshPaper(get('workbench'))
      draft.errors[tab] = ''
    } catch (error) {
      draft.errors[tab] = error instanceof Error ? error.message : '请检查输入'
    }
    reportError(field,draft.errors[tab])
  }
  const show = (key: Tab) => {
    tab = key
    field.value = draft[tab]
    field.setAttribute('aria-label', tab === 'json' ? '编辑组件配置 JSON' : '编辑组件样式 CSS')
    field.scrollTop = field.scrollLeft = 0
    for (const name of ['json','css']) get(name).setAttribute('aria-pressed', String(tab === name))
    describe(recipes[active]!, tab, field)
    highlight()
    reportError(field,draft.errors[tab])
  }
  editorTabs(signal, key => {
    if (key === tab) return false
    show(key)
    return true
  })
  field.addEventListener('input', () => edit(), { signal })
  get('restore').addEventListener('click', () => {
    field.value = initial(active)[tab]
    edit(true)
  }, { signal })
  clipboard(field, signal)
  return (id: string, reset = false) => {
    if (reset) {
      drafts.delete(id)
      if (id !== active) return
    }
    active = id
    if (!drafts.has(id)) drafts.set(id, initial(id))
    draft = drafts.get(id)!
    sheet.textContent = draft.style
    show('json')
    return draft.valid
  }
}

// A node moved into a hidden section cannot restore scrollTop until it
// has a layout box. Keep offsets only for the original live scroll nodes.
function scrollMemory() {
  const offsets = new WeakMap<HTMLElement, number>()
  const lists = (root: HTMLElement) => root.querySelectorAll<HTMLElement>('.vq-nav-scroll')
  const save = (card: HTMLElement) => {
    for (const el of lists(card)) if (el.getClientRects().length) offsets.set(el, el.scrollTop)
  }
  const restore = (root: HTMLElement) => {
    for (const el of lists(root)) {
      const top = offsets.get(el)
      if (top && el.getClientRects().length) el.scrollTop = top
    }
  }
  return { save, restore }
}

function mountPreview(id: string, card: HTMLElement, stage: HTMLElement) {
  const frame = document.createElement('div')
  frame.className = 'lab-viewport'
  const intro = get('intro')
  intro.textContent = recipes[id]!.description
  card.append(intro, frame)
  const scrollport = document.createElement('div')
  scrollport.className = 'lab-preview-scroll'
  frame.append(scrollport)
  scrollport.append(stage, get('stage-tools'))
  return {frame,intro}
}

export function playground(gallery: ReturnType<typeof mountGallery>, signal: AbortSignal, reveal: ReturnType<typeof tabMotion>) {
  const bench = get('workbench')
  let close: (() => void) | undefined
  const scroll = scrollMemory()
  const apply = (id: string, source: string) => (root: HTMLElement) => recipes[id]!.apply(root, parseOptions(source))
  const edit = editor(signal, (id, source) => gallery.get(id)!.edit(apply(id, source)))
  let putBack: (() => void) | undefined
  for (const id of gallery.keys()) {
    document.querySelector('#' + id + ' .lab-reset')!.addEventListener('click', () => edit(id, true), { signal })
  }
  return (id: string) => {
    if (id) close ??= preview(signal,reveal)
    close?.()
    putBack?.()
    putBack = undefined
    bench.hidden = get('path').hidden = !id
    // Root :has() rules also invalidate unrelated controls on every press.
    if (!id) {
      document.body.removeAttribute('data-editing')
      return scroll.restore(get('main'))
    }
    const card = document.getElementById(id)!
    const example = get('example')
    const stage = card.querySelector<HTMLElement>('.lab-stage')!
    const heading = card.querySelector<HTMLElement>('h3 span')!
    const marker = document.createComment(id)
    scroll.save(card)
    document.body.setAttribute('data-editing', '')
    card.before(marker)
    example.append(card)
    const {frame,intro} = mountPreview(id,card,stage)
    const source = edit(id)
    const resume = gallery.get(id)!.enter(source ? apply(id, source) : undefined)
    const releaseSpace = reservePreview(id, stage, frame)
    heading.hidden = false
    get('title').textContent = card.querySelector('h3')!.firstChild!.textContent!.trim()
    scroll.restore(card)
    refreshPaper(bench)
    putBack = () => {
      releaseSpace?.()
      scroll.save(card)
      bench.append(intro, get('stage-tools'))
      frame.replaceWith(stage)
      marker.replaceWith(card)
      // Some Chromium versions retain modal inertness on the query container
      // after its dialog moves away. Renew only the empty wrapper. The card
      // and all its live controls keep their identities and input state.
      if (card.querySelector('dialog')) example.replaceWith(example.cloneNode(false))
      heading.hidden = true
      resume?.()
      card.dispatchEvent(new Event('vq-surface-change',{bubbles:true}))
    }
  }
}
