import { contentMotion } from '../../packages/components/nav.js'
import { part } from './nav-parts.js'

type Section = 'agents' | 'changes' | 'files'
interface Thread {
  id: number
  title: string
  renamed?: boolean
  pinned: boolean
  archived: boolean
  section: Section
}

// Only fixture data is shown in the gallery. Never read the working tree.
const files = [
  ['README.md', 'Markdown', 6, 0],
  ['apps/lab/index.ts', 'TypeScript', 4, 1],
  ['docs/implementation.md', 'Markdown', 8, 5],
] as const
const agents = [
  ['玻璃材质', '轮廓与高光'],
  ['菜单动效', '展开与收回'],
  ['交互测试', '焦点与触控'],
] as const
const sections = { agents: 'Subagents', changes: 'Changes', files: 'Files' }

function showList(body: HTMLElement, thread: Thread) {
  const { section } = thread
  const rows = section === 'agents' ? agents : files
  const heading = document.createElement('strong')
  const list = document.createElement('ul')
  heading.textContent = sections[section]
  body.dataset.view = section
  if (thread.id === 1 || section === 'files') {
    for (const row of rows) {
      const li = document.createElement('li')
      const name = document.createElement('span')
      const detail = document.createElement('small')
      name.textContent = row[0]
      if (section === 'changes' && row.length === 4) {
        const added = document.createElement('span')
        const removed = document.createElement('span')
        added.dataset.added = removed.dataset.removed = ''
        added.textContent = '+' + row[2]
        removed.textContent = '−' + row[3]
        detail.append(added, ' ', removed)
      } else detail.textContent = row[1]
      li.append(name, detail)
      list.append(li)
    }
  } else {
    const placeholder = document.createElement('li')
    placeholder.textContent = section === 'agents' ? '没有运行中的子任务' : '新对话暂无更改'
    list.append(placeholder)
  }
  body.replaceChildren(heading, list)
}

function updateHeader(root: HTMLElement, thread: Thread, subtitle: string) {
  const title = part(root, '[data-thread-title]')
  const context = part(root, '[data-thread-context]')
  title.toggleAttribute('data-private', !!thread.renamed)
  context.toggleAttribute('data-private', !!thread.renamed)
  title.textContent = context.textContent = thread.title
  const status = thread.archived ? '已归档' : thread.pinned ? '已置顶' : ''
  part(root, '[data-thread-subtitle]').textContent = status ? status + ' · ' + subtitle : subtitle
  const pin = part(root, '[data-value=pin]')
  part(pin, 'span').textContent = thread.pinned ? 'Unpin' : 'Pin'
  pin.querySelector('use')?.setAttribute('href', thread.pinned ? '#ph-push-pin-fill' : '#ph-push-pin')
  const archive = part(root, '[data-value=archive]')
  part(archive, 'span').textContent = thread.archived ? 'Unarchive' : 'Archive'
  archive.toggleAttribute('data-unarchive', thread.archived)
}

function renameForm(root: HTMLElement, signal: AbortSignal, done: (value?: string) => void) {
  const form = part<HTMLFormElement>(root, '[data-pair-edit]')
  const input = part<HTMLInputElement>(form, 'input')
  const status = part(root, '[data-thread-status]')
  const body = part(root, '[data-thread-body]')
  const change = (open: boolean) => {
    input.removeAttribute('aria-invalid')
    status.textContent = ''
    body.hidden = open
    form.hidden = !open
  }
  const close = (value?: string) => {
    change(false)
    done(value)
    part(root, '[aria-haspopup=menu]').focus({ preventScroll: true })
  }
  form.addEventListener('submit', event => {
    event.preventDefault()
    const name = input.value.trim()
    if (!name) {
      status.textContent = '请输入对话标题'
      input.setAttribute('aria-invalid', 'true')
      input.focus()
      return
    }
    close(name)
  }, { signal })
  part(form, '[data-cancel]').addEventListener('click', () => close(), { signal })
  form.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return
    event.preventDefault()
    close()
  }, { signal })
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid')
    status.textContent = ''
  }, { signal })
  return (title?: string) => {
    change(title !== undefined)
    if (title === undefined) return
    input.value = title
    input.focus({ preventScroll: true })
    input.select()
  }
}

async function copyID(id: number) {
  const text = 'vq-thread-' + id
  try {
    await navigator.clipboard.writeText(text)
    return '已复制对话 ID'
  } catch {
    return '请手动复制 ' + text
  }
}

function historyButton(root: HTMLElement, signal: AbortSignal, restore: (thread: Thread) => void) {
  const undo = part(root, '[data-pair-undo]')
  const previous: Thread[] = []
  let archive: Thread | undefined
  function refresh(editing = false) {
    undo.hidden = editing || (!archive && !previous.length)
    undo.textContent = archive ? '撤销' : '返回上一条'
  }
  undo.addEventListener('click', () => {
    const before = archive ?? previous.pop()
    if (!before) return
    archive = undefined
    refresh()
    restore(before)
    part(root, '[aria-haspopup=menu]').focus({ preventScroll: true })
  }, { signal })
  return (thread: Thread, key: string) => {
    if (key === 'new') {
      previous.push(thread)
      if (previous.length > 10) previous.shift()
    }
    archive = key === 'archive' ? thread : undefined
    refresh(key === 'rename')
  }
}

/** Keep all commands local to this instance. Reset discards edits and pending copy feedback. */
export function pairActions(root: HTMLElement, signal: AbortSignal): (key: string) => void {
  const subtitle = part(root, '[data-thread-subtitle]').textContent?.trim() || '本机 · Viquard UI'
  const status = part(root, '[data-thread-status]')
  const body = part(root, '[data-thread-body]')
  const enter = contentMotion(signal)
  let serial = 1, revision = 0
  const initial = part(root, '[data-thread-title]').textContent?.trim() || '研究网页端 Liquid Glass 实现'
  let thread: Thread = { id: 1, title: initial, pinned: false, archived: false, section: 'changes' }
  const update = () => updateHeader(root, thread, subtitle)
  const history = historyButton(root, signal, before => {
    ++revision
    thread = before
    status.textContent = '已恢复'
    render(-1)
  })
  const edit = renameForm(root, signal, value => {
    history(thread, 'finish')
    if (!value) return
    thread.title = value
    thread.renamed = true
    update()
    status.textContent = '已重命名'
  })
  function render(direction: number) {
    update()
    showList(body, thread)
    enter(body, direction, 7)
  }
  render(0)
  return key => {
    if (signal.aborted) return
    const current = ++revision
    history(thread, key)
    edit(key === 'rename' ? thread.title : undefined)
    if (key === 'new' || key === 'archive') {
      thread = key === 'new'
        ? { id: ++serial, title: '新对话', pinned: false, archived: false, section: 'changes' }
        : { ...thread, archived: !thread.archived }
      status.textContent = key === 'new' ? '已新建对话' : thread.archived ? '已归档' : '已取消归档'
      render(key === 'new' ? 1 : 0)
    } else if (key === 'pin') {
      thread.pinned = !thread.pinned
      update()
      status.textContent = thread.pinned ? '已置顶' : '已取消置顶'
    } else if (key === 'copy') {
      void copyID(thread.id).then(message => {
        if (!signal.aborted && current === revision) status.textContent = message
      })
    } else if (key === 'agents' || key === 'changes' || key === 'files') {
      const order = Object.keys(sections)
      const direction = order.indexOf(key) - order.indexOf(thread.section)
      thread.section = key
      render(direction)
    }
  }
}
