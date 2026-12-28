import { bindFileSelection, bindNotices, bindProgress, bindRecovery, listen } from '../../packages/components/data.js'
import { icon } from './icons.js'
import { part } from './nav-parts.js'
import type { Demo } from './types.js'

const banner = `<div class="vq-recovery" data-banner>
  <span role="status" aria-atomic="true"></span>
  <button class="vq-data-action" type="button" hidden data-vq-elastic="inline"></button>
</div>`
const controls = (label: string) => `<div class="vq-row">
  <button type="button" class="vq-btn vq-primary" data-start>` + label + `</button>
  <button type="button" class="vq-btn" data-cancel aria-disabled="true">取消</button>
</div>`

function meter(label: string, body = '') {
  return `<div class="vq-job" aria-busy="false">
    <div class="vq-job-meter">
      <span class="vq-job-track vq-meter-track"><progress aria-label="${label}"></progress><i aria-hidden="true"></i></span>
      <span class="vq-muted" aria-hidden="true" data-count></span>
    </div>${body}
  </div>`
}

function bindBanner(root: HTMLElement, signal: AbortSignal, fallback: HTMLElement) {
  const bar = part(root, '[data-banner]')
  return bindRecovery({ bar, status: part(bar, '[role=status]'), action: part(bar, 'button'), fallback }, signal)
}

// The simulated service can deliver a final response after cancellation.
// Only its owner may publish it. Unmount cancels every service timer.
function later(signal: AbortSignal, delay: number, run: () => void) {
  if (signal.aborted) return
  const timer = window.setTimeout(() => {
    signal.removeEventListener('abort', stop)
    run()
  }, delay)
  function stop() { clearTimeout(timer) }
  signal.addEventListener('abort', stop, { once: true })
}

function operation(root: HTMLElement, signal: AbortSignal, cancelled: string) {
  const start = part<HTMLButtonElement>(root, '[data-start]')
  const cancel = part<HTMLButtonElement>(root, '[data-cancel]')
  const skeleton = root.querySelector<HTMLElement>('[data-skeleton]')
  const progress = bindProgress({
    region: part(root, '.vq-job'), meter: part(root, 'progress'), count: part(root, '[data-count]'),
    ...(skeleton && { skeleton })
  }, signal)
  const show = bindBanner(root, signal, start)
  function busy(on: boolean) {
    start.setAttribute('aria-disabled', String(on))
    start.setAttribute('aria-busy', String(on))
    cancel.setAttribute('aria-disabled', String(!on))
  }
  function begin(message: string, loading = false) {
    const task = progress.start(loading)
    if (!task) return
    busy(true)
    task.signal.addEventListener('abort', () => busy(false), { once: true })
    show(message)
    return task
  }
  function stop() {
    if (progress.cancel()) show(cancelled)
  }
  listen(signal, cancel, 'click', stop)
  listen(signal, root, 'keydown', e => {
    if (!e.isComposing && e.key === 'Escape' && progress.busy) {
      e.preventDefault()
      stop()
    }
  })
  return { progress, show, start, begin }
}

const transfer: Demo = {
  id: 'C27', title: '上传与断线重试', name: 'Transfer recovery',
  html: `<div class="vq-data vq-stack vq-jobs">
    ${banner}
    <label class="vq-drop">${icon('upload')} 选择或拖入图片
      <small class="vq-muted">单张 PNG / JPEG · 最大 2 MB</small>
      <input type="file" aria-label="选择图片" accept="image/png,image/jpeg">
    </label>
    <div class="vq-data-line">
      <span class="vq-data-file" data-private>${icon('file', 17)}<span data-name>未选图片</span></span>
      <button type="button" class="vq-data-action" data-sample>使用示例</button>
    </div>
    ${meter('本地模拟进度')}${controls('模拟上传')}
    <button type="button" class="vq-data-action" data-network>模拟断线</button>
  </div>`,
  mount(root, signal) {
    const input = part<HTMLInputElement>(root, 'input')
    const sample = part<HTMLButtonElement>(root, '[data-sample]')
    const network = part(root, '[data-network]')
    const { start, begin, progress, show } = operation(root, signal, '已取消，图片仍保留')
    let offline = false, selected: Pick<File, 'name'> | undefined
    function reconnect(ready = true) {
      offline = false
      network.textContent = '模拟断线'
      if (ready) show(selected ? '已连接，图片仍保留' : '已连接，请选择图片')
    }
    function disconnected() {
      progress.cancel()
      offline = true
      network.textContent = '恢复连接'
      show(selected ? '连接中断，已保留图片' : '当前离线，可先选择图片',
        selected ? { label: '重试', run: upload } : undefined)
    }
    function choose(file: Pick<File, 'name'>) {
      selected = { name: file.name }
      part(root, '[data-name]').textContent = file.name
      start.disabled = false
      if (offline) disconnected()
      else show('已选择，仅在本地模拟')
    }
    function upload() {
      if (!selected || progress.busy) return
      if (offline) reconnect(false)
      const task = begin('正在模拟上传…')
      if (!task) return
      input.disabled = sample.disabled = true
      task.signal.addEventListener('abort', () => { input.disabled = sample.disabled = false }, { once: true })
      task.report(0, 4)
      for (let i = 1; i <= 4; i++) later(task.signal, i * 500, () => task.report(i, 4))
      later(signal, 2240, () => { if (task.finish()) show('模拟完成，没有传输文件') })
    }
    start.disabled = true
    show('仅在本地模拟，不上传文件')
    bindFileSelection({
      input, zone: part(root, 'label'), multiple: '每次只能选择一张图片',
      accept: file => !['image/png', 'image/jpeg'].includes(file.type) ? '仅接受 PNG 或 JPEG'
        : file.size > 2 * 1024 * 1024 ? '文件超过 2 MB' : undefined,
      accepted: choose,
      rejected: reason => show(reason + (selected ? '，原图片仍保留' : ''),
        offline && selected ? { label: '重试', run: upload } : undefined)
    }, signal)
    listen(signal, sample, 'click', () => choose({ name: '海岸.png' }))
    listen(signal, network, 'click', () => offline ? reconnect() : disconnected())
    listen(signal, start, 'click', upload)
  }
}

const documents = ['旅行手记', '北岸地图', '沿途风景']
const shell = `<div class="vq-job-list">
  <div class="vq-preview" data-documents></div>
  <div class="vq-preview" data-skeleton aria-hidden="true" hidden>
    ${documents.map(() => '<div><i></i><span></span><b></b></div>').join('')}
  </div>
  <span class="vq-preview-empty vq-muted">${icon('folder', 28)}3 份文稿</span>
</div>`

const previews: Demo = {
  id: 'C28', title: '不定进度与骨架', name: 'Loading previews',
  html: `<div class="vq-data vq-stack vq-jobs">
    ${banner}${meter('预览生成进度', shell)}${controls('加载预览')}
  </div>`,
  mount(root, signal) {
    const { start, begin, show } = operation(root, signal, '已取消加载')
    const list = part(root, '[data-documents]')
    const skeleton = part(root, '[data-skeleton]')
    let version = 0
    show('等待加载资料库')
    listen(signal, start, 'click', () => {
      const task = begin('正在读取资料库…', list.childElementCount < documents.length)
      if (!task) return
      const next = ++version
      later(task.signal, 1100, () => task.report(0, documents.length))
      documents.forEach((title, i) => later(task.signal, 1600 + 460 * i, () => {
        if (!task.report(i + 1, documents.length)) return
        const row = document.createElement('div')
        row.innerHTML = `${icon('file', 21)}<span>${title}</span><small class="vq-muted">v${next}</small>`
        const old = list.children[i]
        if (old) old.replaceWith(row)
        else {
          list.append(row)
          skeleton.children[i]?.setAttribute('hidden', '')
        }
      }))
      later(task.signal, 2790, () => {
        if (!task.finish()) return
        start.textContent = '刷新预览'
        show('已加载 3 份预览')
      })
    })
  }
}

const notices: Demo = {
  id: 'C29', title: '通知队列与横幅', name: 'Notification queue',
  html: `<div class="vq-data vq-stack vq-jobs">
    ${banner}
    <div class="vq-data-line"><span class="vq-data-file">${icon('file')}旅行手记</span>
      <button class="vq-btn" data-archive type="button">归档</button>
    </div>
    <div class="vq-row">
      <button class="vq-btn" type="button" data-copy>生成副本</button>
      <button class="vq-btn" type="button" data-favorite aria-pressed="false">${icon('heart', 18)} 收藏</button>
    </div>
    <div class="vq-toast-space"><span class="vq-toast" tabindex="-1" role="status" aria-atomic="true"></span></div>
  </div>`,
  mount(root, signal) {
    const archive = part<HTMLButtonElement>(root, '[data-archive]')
    const favorite = part(root, '[data-favorite]')
    const show = bindBanner(root, signal, archive)
    const notify = bindNotices(part(root, '.vq-toast'), signal)
    let copies = 0
    function undo() {
      archive.setAttribute('aria-disabled', 'false')
      show('保存在收件箱')
    }
    listen(signal, archive, 'click', () => {
      if (archive.getAttribute('aria-disabled') === 'true') return
      archive.setAttribute('aria-disabled', 'true')
      show('已移至归档', { label: '撤销', run: undo })
    })
    listen(signal, part(root, '[data-copy]'), 'click', () => notify('copies', `已生成 ${++copies} 份副本`))
    listen(signal, favorite, 'click', () => {
      const pressed = favorite.getAttribute('aria-pressed') !== 'true'
      favorite.setAttribute('aria-pressed', String(pressed))
      notify('favorite', pressed ? '已添加到收藏' : '已取消收藏')
    })
    undo()
  }
}

const recovery: Demo = {
  id: 'C30', title: '权限与帮助', name: 'Request recovery',
  html: `<div class="vq-data vq-stack vq-jobs">
    ${banner}
    <div class="vq-search-field">${icon('search',18)}
      <input type="search" aria-label="查找文稿" value="旅行">
      <button type="button" class="vq-action" data-clear aria-label="清除关键词">${icon('x',15)}</button>
    </div>
    ${meter('资料库连接进度')}${controls('重试')}
    <div class="vq-row">
      <button type="button" class="vq-data-action" data-permission>撤销授权</button>
      <button type="button" class="vq-data-action" data-help aria-expanded="false" aria-controls="vq-doc-help">帮助</button>
    </div>
    <span id="vq-doc-help" class="vq-muted" hidden>输入“旅行”或“地图”查找示例。若权限已撤销，可在上方重新授权。</span>
  </div>`,
  mount(root, signal) {
    const input = part<HTMLInputElement>(root, 'input')
    const permission = part<HTMLButtonElement>(root, '[data-permission]')
    const help = part(root, '[data-help]')
    const tip = part(root, '#vq-doc-help')
    const { progress, begin, start, show } = operation(root, signal, '已取消查找')
    let granted = true
    function request() {
      if (!granted) return
      const key = input.value.trim()
      if (!key) {
        show('请先输入关键词')
        input.focus()
        return
      }
      const task = begin('正在连接资料库…')
      if (!task) return
      later(signal, 1800, () => {
        if (!task.finish() || !granted || input.value.trim() !== key) return
        const match = documents.find(file => file.includes(key))
        show(match ? '找到文稿 · ' + match : '没有匹配项，请更改关键词')
      })
    }
    function grant() {
      granted = true
      start.disabled = permission.disabled = false
      show('已授权，可以重新查找')
    }
    listen(signal, permission, 'click', () => {
      granted = false
      progress.cancel()
      start.disabled = permission.disabled = true
      show('权限已撤销', { label: '重新授权', run: grant })
      part(root, '[data-banner] button').focus({ preventScroll: true })
    })
    listen(signal, help, 'click', () => {
      tip.hidden = !tip.hidden
      help.setAttribute('aria-expanded', String(!tip.hidden))
    })
    const clear = part(root,'[data-clear]')
    listen(signal, clear, 'click', () => {
      input.value = ''
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.focus()
    })
    listen(signal, input, 'input', () => {
      clear.hidden = !input.value
      progress.cancel()
      if (granted) show('关键词已更改，请重新查找')
    })
    listen(signal, input, 'keydown', e => { if (!e.isComposing && e.key === 'Enter') request() })
    listen(signal, start, 'click', request)
    show('连接失败，请重试')
  }
}

export const feedback: Demo[] = [transfer, previews, notices, recovery]
