import { dockMotion, sectionMotion } from './reflow.js'
import { previewPixels } from '../../packages/tokens/budget.js'
import { motionAllowed, watchPreferences } from '../../packages/dom/preferences.js'
import { contentMotion, menu } from '../../packages/components/nav.js'
import { glyph } from './icons.js'
import { part } from './nav-parts.js'
import { artwork, bindStrip, commands, disclosure, group, pressed, row, strip, tool, type Scene } from './studio-parts.js'
import { createSheet, notebook, paintText, templates, type Block, type Notebook } from './studio-doc-model.js'
import { bindSettings, paintSettings, panelHTML, toggleFormat } from './studio-doc-panel.js'
import { bindChooser, chooserHTML } from './studio-doc-templates.js'

const zooms = [0, 75, 100, 125, 150, 200]
const pictures = [['coast','海岸'],['sun','夏至'],['night','夜曲'],['','移除插图']] as const
const zoomName = (n: number) => n ? n + '%' : '适合宽度'
const locationRow = (id: string, title: string) => row(id,title,'check','data-location')

function controls() {
  const templates = group(3, tool('templates','选择模板','file-plus',
    'aria-haspopup="dialog" aria-controls="doc-chooser" aria-expanded="false"'),
    tool('image','更换插图','image',disclosure('doc-images')))
  const history = group(1,tool('undo','撤销','arrow-counter-clockwise'),tool('redo','重做','arrow-clockwise'))
  const zoom = group(2,tool('zoom','缩放','',disclosure('doc-zooms'),'<span></span>' + glyph('caret-down',14)))
  const inspectors = group(4,tool('style','文本格式','paint-brush','aria-controls="doc-inspector"'),
    tool('page','文稿设置','file-text','aria-controls="doc-inspector"'))
  return strip('doc-toolbar','文稿工具栏',history + templates + zoom + inspectors)
    + commands('doc-zooms','缩放',zooms.map(n => locationRow(String(n),zoomName(n))).join(''))
    + commands('doc-images','插图',pictures.map(([id,name]) => locationRow(id,name)).join(''))
}

function textBox(key: Block,name: string) {
  return `<div class="doc-edit vq-editor" data-block="${key}" data-prompt="${name}" aria-label="文稿${name}"
    role="textbox" aria-multiline="true" contenteditable="plaintext-only" spellcheck="false" dir="auto"></div>`
}

function paper() {
  return `<div id="doc-stage" data-private>
    <div id="doc-workspace" role="region" aria-label="文稿画布" tabindex="0">
      <article id="doc-paper" aria-label="编辑页面">
        <div class="doc-print">
          <div class="doc-mark"><span lang="en"></span><span>01</span></div>
          ${textBox('title','标题')}
          <img class="doc-image" alt="" hidden>
          ${textBox('body','正文')}
        </div>
      </article>
    </div>
    <output class="doc-count" aria-live="off" aria-label="文稿字数"></output>
    <button id="doc-shade" type="button" class="vq-scrim" tabindex="-1" inert aria-label="关闭格式面板"></button>
    ${panelHTML()}
    ${chooserHTML()}
  </div>`
}

function paintPaper(root: HTMLElement, state: Notebook, restore: boolean) {
  const doc = state.read()
  const sheet = part(root,'#doc-paper')
  const preset = templates[doc.index]!
  const image = part<HTMLImageElement>(sheet,'.doc-image')
  const mark = part(sheet,'.doc-mark')
  part(root,'#lab-title').textContent = preset.name
  sheet.style.setProperty('--doc-zoom',String((state.zoom || 100) / 100))
  sheet.style.setProperty('--doc-margin',doc.margin + '%')
  sheet.style.backgroundColor = doc.paper
  sheet.toggleAttribute('data-fit',!state.zoom)
  sheet.toggleAttribute('data-wide',doc.landscape)
  mark.hidden = !preset.mark
  mark.style.color = preset.color
  part(mark,'span').textContent = preset.mark
  image.hidden = !doc.image
  if (doc.image && image.dataset.art !== doc.image) {
    image.src = artwork(doc.image)
    image.dataset.art = doc.image
    image.alt = pictures.find(([key]) => key === doc.image)![1] + '插图'
  }
  for (const key of ['title','body'] as const) {
    const box = part(sheet,'[data-block=' + key + ']')
    if (restore) box.textContent = doc[key]
    paintText(box,doc.format[key])
  }
  updateCount(root,state)
}

function updateCount(root: HTMLElement,state: Notebook) {
  const doc = state.read()
  const out = part(root,'.doc-count')
  out.hidden = !state.count
  if (state.count) out.textContent = Array.from((doc.title + doc.body).replace(/\s/g,'')).length + ' 字'
}

function paintTools(root: HTMLElement,state: Notebook) {
  part<HTMLButtonElement>(root,'#doc-toolbar [data-tool=undo]').disabled = !state.canUndo()
  part<HTMLButtonElement>(root,'#doc-toolbar [data-tool=redo]').disabled = !state.canRedo()
  part(root,'#doc-toolbar [data-tool=zoom] span').textContent = state.zoom ? zoomName(state.zoom) : '适合'
  for (const [selector,key] of [['#doc-zooms',String(state.zoom)],['#doc-images',state.read().image]] as const) {
    part(root,selector).querySelectorAll<HTMLElement>('[data-value]').forEach(el => {
      if (el.dataset.value === key) el.setAttribute('aria-current','true')
      else el.removeAttribute('aria-current')
    })
  }
}

function bindPopup(root: HTMLElement, signal: AbortSignal, name: string, choose: (key: string) => void) {
  const trigger = part(root,'#doc-toolbar [data-tool=' + name + ']')
  const panel = part(root,'#doc-' + name + 's')
  const extra = part(root,'#doc-toolbar [data-overflow]')
  trigger.addEventListener('click', e => {
    if (!trigger.closest('[hidden]')) return
    e.stopImmediatePropagation()
    const box = extra.getBoundingClientRect()
    show(box.left, box.bottom + 4)
  }, { capture:true, signal })
  const show = menu(trigger,panel,signal,choose)
  panel.addEventListener('toggle', () => {
    if (trigger.closest('[hidden]') && panel.hidden && document.activeElement === document.body) {
      extra.focus({preventScroll:true})
    }
  }, {signal})
}

function editor(root: HTMLElement,state: Notebook,signal: AbortSignal,refresh: () => void) {
  for (const key of ['title','body'] as const) {
    const box = part(root,'#doc-paper [data-block=' + key + ']')
    box.addEventListener('focus', () => {
      state.target = key
      paintSettings(part(root,'#doc-inspector'),state)
    }, {signal})
    box.addEventListener('input', () => {
      const text = box.childElementCount ? box.innerText : box.textContent ?? ''
      const dirty = state.canUndo() && !state.canRedo()
      state.change(doc => { doc[key] = text },'input-' + key)
      if (dirty) updateCount(root,state)
      else refresh()
    }, {signal})
    box.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing) return
      const flag = ({ b:'bold', i:'italic', u:'underline' } as Record<string,string>)[e.key.toLowerCase()]
      if (!flag) return
      e.preventDefault()
      toggleFormat(state,flag)
      refresh()
    }, {signal})
  }
}

/** Only two layout reads per explicit dock/zoom change. Keep the page and its contents at the same scale. */
function paperMotion(sheet: HTMLElement, signal: AbortSignal) {
  let active: Animation | undefined
  const stop = () => { active?.cancel(); active = undefined }
  watchPreferences(() => { if (!motionAllowed()) stop() },signal)
  signal.addEventListener('abort',stop,{once:true})
  return (commit: () => void) => {
    if (!motionAllowed() || !sheet.animate) return commit()
    const initial = sheet.getBoundingClientRect()
    stop()
    commit()
    const final = sheet.getBoundingClientRect()
    if (!final.width || final.width * final.height * (devicePixelRatio || 1) ** 2 > previewPixels.paper) return
    const x = initial.x - final.x
    const y = initial.y - final.y
    const scale = initial.width / final.width
    if (!x && !y && scale === 1) return
    active = sheet.animate([
      { transformOrigin:'0 0', transform:`translate(${x}px,${y}px) scale(${scale})` },
      { transformOrigin:'0 0', transform:'none' },
    ],{duration:260,easing:'cubic-bezier(.22,.82,.24,1)'})
    active.onfinish = stop
  }
}

function revealBlock(root: HTMLElement, state: Notebook) {
  const surface = part(root,'#doc-workspace')
  const block = part(surface,'[data-block=' + state.target + ']')
  if (surface.inert) {
    surface.scrollTop += block.getBoundingClientRect().top - surface.getBoundingClientRect().top - 18
  } else block.scrollIntoView({block:'nearest'})
}

function inspector(root: HTMLElement,state: Notebook,signal: AbortSignal, animate: ReturnType<typeof paperMotion>) {
  const screen = matchMedia('(max-width:900px)')
  const stage = part(root,'#doc-stage')
  const panel = part(root,'#doc-inspector')
  const paper = part(stage,'#doc-workspace')
  const move=dockMotion(panel,signal), change=sectionMotion(signal)
  let offset: number | undefined
  const show = (visible: boolean, returnFocus = false) => {
    const which = state.tab === 'page' ? 'page' : 'style'
    const button = part(root,'#doc-toolbar [data-tool=' + which + ']')
    const replacing=state.inspector && visible && stage.hasAttribute('data-inspect')
    state.inspector = visible
    if (screen.matches && visible) part(panel,'.doc-inside').scrollTop = 0
    stage.toggleAttribute('data-inspect',visible)
    for (const key of ['style','page']) {
      pressed(root,key,visible && which === key)
      part(root,'#doc-toolbar [data-tool=' + key + ']').setAttribute('aria-expanded',String(visible && which === key))
    }
    if (!visible && (returnFocus || panel.contains(document.activeElement))) {
      const focus = button.closest('[hidden]') ? part(root,'#doc-toolbar [data-overflow]') : button
      focus.focus({preventScroll:true})
    }
    panel.inert = !visible
    paper.inert = screen.matches && visible
    part(stage,'#doc-shade').inert = !paper.inert
    if (paper.inert && which === 'style') {
      offset ??= paper.scrollTop
      revealBlock(root,state)
    } else if (offset !== undefined) {
      paper.scrollTop = offset
      offset = undefined
    }
    paintSettings(panel,state)
    const source=button.closest('[hidden]') ? part(root,'#doc-toolbar [data-overflow]') : button
    move(visible,source)
    if (replacing) change(part(panel,'.doc-inside'),source)
    if (visible && screen.matches) part(panel,'#doc-close').focus({preventScroll:true})
  }
  const hide = () => animate(() => show(false,true))
  part(panel,'#doc-close').addEventListener('click',hide,{signal})
  part(stage,'#doc-shade').addEventListener('click',hide,{signal})
  root.addEventListener('keydown',e => {
    if (e.defaultPrevented || e.isComposing || e.key !== 'Escape' || !state.inspector) return
    if (e.target instanceof Element && !e.target.closest('.vq-float') && e.target.closest('#doc-inspector,#doc-toolbar')) hide()
  }, {signal})
  screen.addEventListener('change',() => show(!screen.matches),{signal})
  show(state.inspector && !screen.matches)
  return (name: 'style' | 'page') => {
    const same = (state.tab === 'page') === (name === 'page')
    if (!same) state.tab = name
    animate(() => show(!same || !state.inspector))
  }
}

function attach(root: HTMLElement, signal: AbortSignal,state: Notebook) {
  const panel = part(root,'#doc-inspector')
  const surface = part(root,'#doc-workspace')
  const animate = paperMotion(part(root,'#doc-paper'),signal)
  const display = inspector(root,state,signal,animate)
  const enter = contentMotion(signal)
  const reveal = () => animate(() => revealBlock(root,state))
  let status = ''
  function refresh(skip?: HTMLInputElement | HTMLSelectElement, restore = false) {
    paintPaper(root,state,restore)
    paintTools(root,state)
    paintSettings(panel,state,skip)
    const next = [state.canUndo(),state.canRedo(),state.zoom].join()
    if (status !== next) fit()
    status = next
  }
  function undo(redo: boolean) {
    state.move(redo)
    refresh(undefined,true)
  }
  const fit = bindStrip(root,'doc-toolbar',signal,name => {
    if (name === 'undo' || name === 'redo') undo(name === 'redo')
    if (name === 'style' || name === 'page') display(name)
  })
  bindPopup(root,signal,'zoom',key => animate(() => {
    state.zoom = Number(key)
    refresh()
    if (state.zoom === 0) surface.scrollLeft = 0
  }))
  bindPopup(root,signal,'image',key => {
    state.change(doc => { doc.image = key })
    refresh()
    if (key) enter(part(surface,'.doc-image'),1,6)
  })
  bindChooser(root,signal,() => state.read().index,index => {
    state.change(doc => Object.assign(doc,createSheet(index)))
    state.target = 'body'
    state.zoom = 0
    refresh(undefined,true)
    surface.scrollTo(0,0)
    enter(part(surface,'#doc-paper'),1,10)
  })
  root.addEventListener('keydown',e => {
    if (e.defaultPrevented || e.isComposing || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
    if (e.target instanceof Element && !e.target.closest('#doc-stage,#doc-toolbar')) return
    if (e.target instanceof Element && e.target.closest('input,select,dialog')) return
    e.preventDefault()
    undo(e.shiftKey)
  }, {signal})
  bindSettings(panel,state,signal,refresh,reveal)
  editor(root,state,signal,refresh)
  refresh(undefined,true)
}

export function documentScene(): () => Scene {
  const state = notebook()
  return () => ({
    html: paper(),
    tools: controls(),
    title: templates[state.read().index]!.name,
    bind: (root,signal) => attach(root,signal,state),
  })
}
