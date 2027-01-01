import { part } from './nav-parts.js'
import { scenes, type Scene } from './studio-parts.js'
import { music } from './studio-music.js'
import { documentScene } from './studio-document.js'
import { project } from './studio-project.js'
import { variants } from './studio-variants.js'

const examples = { music, document: documentScene, project, variants }
const terms = [
  ['music', '音乐资料库 迷你播放器 右键菜单 上下文菜单 Context Menu Player Toolbar'],
  ['document', '文稿编辑 模板 文字 检查器 检查面板 Inspector 格式 字体 工具栏 Toolbar'],
  ['project', '项目导航 文件树 控制台 编辑器 Project Toolbar 工具栏'],
  ['variants', '尺寸与样式 组件大小 配置 样式 右键菜单 Context Menu 工具栏 Toolbar'],
] as const

export function suggestions(results: HTMLElement, query: string, count: number) {
  const entries = query ? terms.filter(([,keys]) => keys.toLowerCase().includes(query)) : []
  const totals = []
  if (count || !entries.length) totals.push(`${count} 个组件`)
  if (entries.length) totals.push(`${entries.length} 个场景`)
  results.textContent = '找到 ' + totals.join('、')
  for (const [id] of entries) {
    const link = document.createElement('a')
    link.className = 'vq-action'
    link.href = '#' + id
    link.textContent = scenes.find(s => s[0] === id)![1]
    results.append(' ',link)
  }
  return entries.length
}

type Select = (item: HTMLElement, update: () => void) => void

export function setupScenes(root: HTMLElement, signal: AbortSignal, select: Select,
  close: () => void, reset: () => void) {
  const display = studio(root,signal)
  const links = document.querySelectorAll<HTMLElement>('#lab-sidebar [data-scene]')
  const categories = document.querySelectorAll<HTMLElement>('#lab-sidebar [data-group]')
  function route() {
    const id = location.hash.slice(1)
    const link = Array.from(links).find(node => node.dataset.scene === id)
    if (!link) {
      if (root.dataset.scene) {
        reset()
        document.getElementById(id.split('-')[0]!)?.scrollIntoView()
      }
      return
    }
    close()
    const search = part<HTMLInputElement>(root,'#lab-search')
    const results = part(root,'#lab-results')
    const fromSearch = search === document.activeElement || results.contains(document.activeElement)
    search.value = ''
    search.parentElement!.classList.remove('has-query')
    results.hidden = true
    select(link, () => {
      categories.forEach(b => b.setAttribute('aria-pressed','false'))
      links.forEach(b => b.setAttribute('aria-pressed',String(b === link)))
      display(id)
      if (fromSearch) part(root,'#lab-studio').focus({preventScroll:true})
      window.scrollTo(0,0)
    })
  }
  links.forEach(b => b.addEventListener('click', () => {
    if (location.hash === '#' + b.dataset.scene) route()
    else location.hash = b.dataset.scene!
  }, {signal}))
  window.addEventListener('hashchange',route,{signal})
  route()
  return () => {
    if (!root.dataset.scene) return
    if (Array.from(links).some(l => l.dataset.scene === location.hash.slice(1))) {
      history.replaceState(null,'', location.pathname + location.search)
    }
    display('')
    links.forEach(link => link.setAttribute('aria-pressed','false'))
  }
}

function studio(root: HTMLElement, lifetime: AbortSignal) {
  const pane = part(root,'#lab-studio')
  const tools = part(root,'#lab-scene-tools')
  const storage = new Map<string, () => Scene>()
  let current: AbortController | undefined
  lifetime.addEventListener('abort', () => current?.abort(), { once: true })
  return (id: string) => {
    if (root.dataset.scene === id) return
    current?.abort()
    pane.replaceChildren()
    tools.replaceChildren()
    const key = scenes.find(([slug]) => slug === id)?.[0]
    pane.hidden = tools.hidden = !key
    if (!key) {
      delete root.dataset.scene
      return
    }
    root.dataset.scene = key
    if (!storage.has(key)) storage.set(key, examples[key]())
    const demo = storage.get(key)!()
    part(root,'#lab-title').textContent = demo.title
    tools.innerHTML = demo.tools
    pane.innerHTML = demo.html
    current = new AbortController()
    demo.bind(root,current.signal)
  }
}
