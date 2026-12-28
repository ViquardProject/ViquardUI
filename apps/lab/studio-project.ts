import { dockMotion, sectionMotion } from './reflow.js'
import { flipGroup } from '../../packages/dom/morph.js'
import { fileLens } from './studio-file-lens.js'
import { contextMenu, disclosure, menu, railMotion, toolbar } from '../../packages/components/nav.js'
import { glyph } from './icons.js'
import { part } from './nav-parts.js'
import { bindStrip, type Scene } from './studio-parts.js'
import { layout, topBar } from './studio-proj-layout.js'
import { editor } from './studio-proj-editor.js'
import { encode, validate, workspace, type Project } from './studio-proj-model.js'

function panels(root: HTMLElement, model: Project, signal: AbortSignal) {
  const { status } = model
  const node = part(root,'#pjt')
  const main = part(node,'.pjt-main')
  const tree = part(node,'#pjt-tree')
  const sample = part(node,'#pjt-canvas')
  const terminal = part(node,'#pjt-console')
  const move = railMotion(signal)
  const coordinates = part(node,'.pjt-coordinates')
  const compact = matchMedia('(max-width: 760px), (min-width: 901px) and (max-width: 1040px)')
  const travel={nav:dockMotion(tree,signal),preview:dockMotion(sample,signal),
    console:dockMotion(part(terminal,'.pjt-console-body'),signal)}
  let floating = ''
  const update = () => {
    const nav = compact.matches ? floating === 'nav' : status.nav
    const canvas = compact.matches ? floating === 'preview' : status.preview
    node.toggleAttribute('data-compact',compact.matches)
    for (const [name, open, element] of [['nav',nav,tree],['preview',canvas,sample],['console',status.console,terminal]] as const) {
      node.toggleAttribute('data-' + name,open)
      element.inert = !open
      const tool=compact.matches && name!=='console' ? name==='nav'?'showTree':'showPreview' : name==='nav'?'tree':name
      const trigger=part(root,'[data-tool="'+tool+'"]')
      travel[name](open,trigger.closest('[hidden]') ? root.querySelector('#pjt-tools [data-overflow]') : trigger)
      root.querySelectorAll('[aria-controls="' + element.id + '"]').forEach(btn => btn.setAttribute('aria-expanded', String(open)))
    }
    main.inert = !!floating
    part(node,'.pjt-shade').inert = !floating
  }
  const hide = () => {
    const prev = floating
    floating = ''
    update()
    if (prev) part(node,prev === 'nav' ? '[data-tool=showTree]' : '[data-tool=showPreview]').focus()
  }
  part(node,'.pjt-shade').addEventListener('click',hide,{signal})
  document.addEventListener('keydown', e => {
    if (!floating || e.defaultPrevented || e.key !== 'Escape' || root.querySelector('.vq-float:not([hidden],[inert])')) return
    hide()
  }, {signal})
  compact.addEventListener('change', () => { floating = ''; update() },{signal})
  update()
  function toggle(area: 'nav' | 'preview' | 'console', force?: boolean) {
    if (!compact.matches || area === 'console') {
      status[area] = force ?? !status[area]
      if (area === 'console' && status[area]) floating = ''
      if (area === 'console') update()
      else move([coordinates],update)
    } else if (floating === area && !force) hide()
    else {
      floating = area
      update()
      part(area === 'nav' ? tree : sample, '[data-mobile]').focus({ preventScroll:true })
    }
  }
  return { toggle, picked() { if (floating) hide() } }
}

function files(root: HTMLElement, model: Project, signal: AbortSignal) {
  const tree = part(root,'#pjt-tree')
  const tools = part(tree,'#pjt-filter-tools')
  const field = part<HTMLInputElement>(tree,'[type=search]')
  const nodes = Array.from(tree.querySelectorAll<HTMLElement>('.pjt-file'))
  const groups = tree.querySelectorAll('details')
  const clear = part(tree,'.vq-search-field [data-clear]')
  let filter = 'all'
  let filtering = false
  const shift=flipGroup(tree,signal)
  const update = () => {
    clear.hidden = !field.value
    const query = field.value.trim().toLowerCase()
    const active = query !== '' || filter !== 'all'
    nodes.forEach((node,id) => {
      const { draft,initial,file } = model.files[id]!
      const issue = !!validate(draft).issue
      node.hidden = !file.toLowerCase().includes(query) || (filter === 'issues' && !issue) ||
        (filter === 'changes' && draft === initial)
      part(node,'.pjt-change').hidden = issue || draft === initial
      part(node,'.pjt-problem').hidden = !issue
      if (model.status.current === id) part(node,'.pjt-open').setAttribute('aria-current','true')
      else part(node,'.pjt-open').removeAttribute('aria-current')
    })
    groups.forEach(folder => {
      folder.hidden = !folder.querySelector('.pjt-file:not([hidden])')
      if (active !== filtering) {
        if (active) folder.dataset.saved = String(folder.open)
        folder.open = active || folder.dataset.saved === 'true'
      }
    })
    filtering = active
    part(tree,'#pjt-none').hidden = nodes.some(node => !node.hidden)
  }
  toolbar(tools,signal)
  disclosure(tree,signal)
  function select(mode: string) {
    filter = mode
    for (const item of tools.querySelectorAll<HTMLElement>('button')) item.setAttribute('aria-pressed',String(mode === item.dataset.tool))
    shift(()=>nodes,update)
  }
  for (const button of tools.querySelectorAll<HTMLButtonElement>('button')) {
    button.addEventListener('click', () => select(button.dataset.tool!),{signal})
  }
  field.addEventListener('input',update,{signal})
  clear.addEventListener('click', () => {
    field.value = ''
    field.focus()
    update()
  },{signal})
  return { nodes,update, reveal() {
    field.value = ''
    select('all')
    const node = nodes[model.status.current]!
    node.closest('details')!.open = true
    part(node,'.pjt-open').focus({ preventScroll:true })
    node.scrollIntoView({block:'nearest'})
  } }
}

function followTabs(port:HTMLElement,signal:AbortSignal,selected:()=>HTMLElement) {
  const follow = () => {
    const tab = selected()
    const box = tab.getBoundingClientRect()
    const bounds = port.getBoundingClientRect()
    if (box.left < bounds.left) port.scrollLeft += box.left - bounds.left - 4
    else if (box.right > bounds.right) port.scrollLeft += box.right - bounds.right + 4
  }
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(follow) : undefined
  resize?.observe(port)
  signal.addEventListener('abort', () => resize?.disconnect(), { once:true })
  if (!resize) window.addEventListener('resize',follow,{signal})
}

function tabs(root: HTMLElement, model: Project, signal: AbortSignal, draw: () => void) {
  const nodes = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tab]'))
  const port = part(root,'.pjt-tabs')
  const selection = fileLens(port,signal)
  let retained = model.retained.size
  followTabs(port,signal,()=>nodes[model.status.current]!)
  function close(i: number, others: boolean) {
    if (others) {
      model.show(i)
      model.retained.clear()
      model.keep(i)
    } else model.close(i)
    draw()
    nodes[model.status.current]!.focus()
  }
  nodes.forEach((tab,i) => {
    tab.addEventListener('click', e => {
      if (e.target instanceof Element && e.target.closest('[data-dismiss]')) return close(i,e.altKey)
      model.show(i)
      draw()
    },{signal})
    tab.addEventListener('dblclick', () => { model.keep(i); draw() },{signal})
    tab.addEventListener('keydown', e => {
      if (e.key === 'Delete') { e.preventDefault(); close(i,e.altKey); return }
      const visible = nodes.filter(item => !item.hidden)
      const index = visible.indexOf(tab)
      const dir = getComputedStyle(tab).direction === 'rtl' ? -1 : 1
      const map = { ArrowLeft:index-dir,ArrowRight:index+dir,Home:0,End:visible.length-1 }
      if (!Object.hasOwn(map,e.key)) return
      e.preventDefault()
      const next = visible[(map[e.key as keyof typeof map] + visible.length) % visible.length]!
      next.focus()
      next.click()
    },{signal})
  })
  return () => {
    const id = model.status.current
    const move = selection.begin(nodes[id]!,true,model.retained.size!==retained)
    retained = model.retained.size
    nodes.forEach((tab,i) => {
      const current = id === i
      tab.hidden = !current && !model.retained.has(i)
      tab.tabIndex = current ? 0 : -1
      tab.setAttribute('aria-selected',String(current))
      tab.toggleAttribute('data-temporary',!model.retained.has(i))
      tab.toggleAttribute('data-modified',model.files[i]!.draft !== model.files[i]!.initial)
      part(tab,'[data-dismiss]').toggleAttribute('data-only',!model.retained.size ||
        model.retained.size === 1 && model.retained.has(id))
    })
    part(root,'#pjt-editor').setAttribute('aria-labelledby','pjt-tab-'+id)
    move?.()
  }
}

function checks(root: HTMLElement, model: Project, signal: AbortSignal, select: (id: number) => void) {
  const output = part(root,'.pjt-log')
  const label = part(root,'#pjt-console [role=status]')
  const show = () => {
    const issues = model.log.filter(entry => entry.issue).length
    label.textContent = !model.log.length ? '' : issues ? `${issues} 个问题` : `${model.log.length} 个文件通过校验`
    output.replaceChildren()
    for (const { id, issue } of model.log) {
      const line = document.createElement('button')
      line.type = 'button'
      line.className = 'vq-action'
      line.dataset.result = String(id)
      line.toggleAttribute('data-problem',!!issue)
      line.innerHTML = glyph(issue ? 'warning-circle' : 'check-circle',15)
      line.append(model.files[id]!.file + '　' + (issue ?? '通过'))
      output.append(line)
    }
    if (!model.log.length) output.textContent = '点按运行按钮以校验项目'
  }
  output.addEventListener('click', e => {
    const line = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-result]') : null
    if (line) select(Number(line.dataset.result))
  },{signal})
  show()
  return (clear: boolean) => {
    model.log.length = 0
    if (!clear) model.files.forEach(({draft},id) => {
      const { issue } = validate(draft)
      model.log.push(issue ? {id,issue} : {id})
    })
    show()
  }
}

function connect(root: HTMLElement, model: Project, signal: AbortSignal) {
  const {status} = model
  const panelsUI = panels(root,model,signal)
  const tree = files(root,model,signal)
  const tabBar = tabs(root,model,signal,draw)
  const text = editor(root,model,signal, () => { tree.update(); tabBar() })
  const history = (id: string, delta: number) => {
    part<HTMLButtonElement>(root,'[data-tool='+id+']').disabled = !model.canStep(delta)
  }
  const reveal=sectionMotion(signal)
  let last=status.current
  const path = part(root,'.pjt-directory')
  function draw() {
    tree.update()
    tabBar()
    const { file,folder } = model.files[status.current]!
    path.innerHTML = glyph('folder',15) + folder
    part(root,'.pjt-filename span').textContent = file
    history('back',-1)
    history('forward',1)
    text.load()
    fit()
    const tab=part(root,'[data-tab="'+ status.current +'"]')
    tab.scrollIntoView({block:'nearest',inline:'nearest'})
    if(last!==status.current) reveal(part(root,'#pjt-editor'),tab)
    last=status.current
  }
  function open(id: number, command = 'open') {
    const file = model.files[id]!
    if (command === 'keep') model.keep(id)
    if (command === 'reset') { file.draft = file.initial; file.cursor = 0 }
    if (command === 'format') {
      const result = validate(file.draft)
      if (result.value) { file.draft = encode(result.value); model.keep(id) }
    }
    panelsUI.picked()
    model.show(id)
    draw()
  }
  tree.nodes.forEach((item,id) => {
    const button = part(item,'.pjt-open')
    button.addEventListener('click', () => open(id),{signal})
    button.addEventListener('dblclick', () => open(id,'keep'),{signal})
    contextMenu(item,part(item,'[data-tool=menu]'),part(item,'[role=menu]'),signal,command => open(id,command))
  })
  menu(path,part(root,'#pjt-path'),signal,key => open(Number(key)))
  part(root,'.pjt-filename').addEventListener('click', () => { text.field.focus(); text.field.setSelectionRange(0,0) },{signal})
  const check = checks(root,model,signal,id => { open(id); text.field.focus() })
  const fit = bindStrip(root,'pjt-tools',signal,choose)
  function choose(name: string) {
    if (name === 'back' || name === 'forward') { model.step(name === 'back' ? -1 : 1); panelsUI.picked(); draw() }
    else if (name === 'format') open(status.current,'format')
    else actions(name,root,tree,panelsUI,text.field,check)
  }
  listen(root,signal,choose)
  draw()
}

function actions(name: string, root: HTMLElement, tree: ReturnType<typeof files>, ui: ReturnType<typeof panels>,
  editor: HTMLElement, check: (clear: boolean) => void) {
  if (name === 'tree' || name === 'hideTree') ui.toggle('nav')
  if (name === 'showTree') { ui.toggle('nav',true); tree.reveal() }
  if (name === 'showPreview' || name === 'preview' || name === 'hideCanvas') ui.toggle('preview')
  if (name === 'console' || name === 'hideConsole' || name === 'toggleConsole') ui.toggle('console')
  if (name === 'hideConsole') part(root,'[data-tool=toggleConsole]').focus({preventScroll:true})
  if (name === 'run') { check(false); ui.toggle('console',true) }
  if (name === 'clear') check(true)
  if (name === 'smaller' || name === 'larger') {
    const current = parseFloat(getComputedStyle(editor).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize)
    const size = Math.min(1.375,Math.max(.6875,current + (name === 'larger' ? 1 : -1) / 16))
    const target = part(root,'.pjt-source')
    target.style.setProperty('--pjt-font',size + 'rem')
    editor.style.fontSize = size + 'rem'
  }
}

function listen(root: HTMLElement, signal: AbortSignal, choose: (key: string) => void) {
  part(root,'#pjt').addEventListener('click',e => {
    const button = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tool]') : null
    if (button) choose(button.dataset.tool!)
  },{signal})
  document.addEventListener('keydown',e => {
    if ((e.metaKey || e.ctrlKey) && !e.isComposing && !e.defaultPrevented && e.key === 'Enter' &&
      root.contains(document.activeElement) && !root.inert) {
      e.preventDefault()
      choose('run')
    }
  },{signal})
}

/** The workspace persists edits across scene changes only for the lifetime of the page. */
export function project(): () => Scene {
  const model = workspace()
  return () => ({ title:'ViquardKit', tools:topBar(), html:layout(model),
    bind: (root,signal) => connect(root,model,signal) })
}
