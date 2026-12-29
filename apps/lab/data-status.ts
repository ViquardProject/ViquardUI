import { flipGroup } from '../../packages/dom/morph.js'
import { bindRowMarker, bindTask, bindUndo, listen } from '../../packages/components/data.js'
import { choiceField, mountField, statusLine } from './data-picker.js'
import { copyAttr, word } from '../../packages/components/shared/copy.js'
import { artwork } from './studio-parts.js'
import { icon } from './icons.js'
import type { Demo } from './types.js'

const covers = ['coast','night','sun','hour','homeward','motion']

async function decodeCover(index: number) {
  const image = new Image()
  image.alt = ''
  image.draggable = false
  image.src = artwork(covers[index % covers.length]!)
  await image.decode()
  return image
}

const progress: Demo = {
  id: 'C28', title: '进度与加载', name: 'Progress',
  html: `<div class="vq-stack vq-data lab-previews"
    ${copyAttr({busy:'生成中…', retry:'重试', error:'第 {number} 张读取失败', again:'重新开始',
      ready:'已完成', resume:'继续', stopped:'已取消'})}>
    <div class="vq-data-meter" aria-busy="false">
      <div><strong>预览图生成</strong><span class="vq-muted">0 / 5</span></div>
      <span class="vq-meter-track"><progress aria-label="已生成预览图" max="5" value="0"></progress><i aria-hidden="true"></i></span>
      <div class="vq-data-strip" aria-hidden="true">${'<i></i>'.repeat(5)}</div>
    </div>
    <div class="vq-row">
      <button class="vq-btn vq-primary">开始</button>
      <button class="vq-btn" aria-disabled="true">取消</button>
      <small class="vq-muted" role="status">等待开始</small>
    </div>
  </div>`,
  mount(root, signal) {
    const region = root.querySelector<HTMLElement>('[aria-busy]')!
    const value = root.querySelector('span')!
    const meter = root.querySelector('progress')!
    const interval = Number(meter.dataset.interval ?? 360)
    const count = () => { value.textContent = meter.value + ' / ' + meter.max }
    count()
    const fill = meter.nextElementSibling as HTMLElement
    const start = root.querySelector('button')!
    const cancel = root.querySelector<HTMLButtonElement>('button + button')!
    const initial = start.textContent
    const status = statusLine(root.querySelector('small')!, signal)
    const thumbnails = Array.from(root.querySelectorAll('.vq-data-strip > i'))
    const stop = bindTask(region, start, signal, (task, done) => {
      if (meter.value === meter.max) {
        thumbnails.forEach(item => { item.replaceChildren(); item.removeAttribute('data-ready') })
        meter.value = 0
        fill.style.removeProperty('--vq-unfilled')
        count()
      }
      start.textContent = initial
      status(word(region,'busy'))
      cancel.setAttribute('aria-disabled', 'false')
      const render = async () => {
        const item = thumbnails[meter.value]!
        let image: HTMLImageElement
        try {
          image = await decodeCover(meter.value)
        } catch {
          if (task.aborted) return
          done()
          start.textContent = word(region,'retry')
          status(word(region,'error',{number:meter.value + 1}))
          return
        }
        if (task.aborted) return
        item.replaceChildren(image)
        item.setAttribute('data-ready', '')
        meter.value += 1
        fill.style.setProperty('--vq-unfilled', (meter.value / meter.max - 1) * 100 + '%')
        count()
        if (meter.value === meter.max) {
          done()
          start.textContent = word(region,'again')
          status(word(region,'ready'))
        } else timer = window.setTimeout(render, interval)
      }
      let timer = window.setTimeout(render, interval)
      task.addEventListener('abort', () => {
        window.clearTimeout(timer)
        cancel.setAttribute('aria-disabled', 'true')
      }, { once: true })
    })
    listen(signal, cancel, 'click', () => {
      if (cancel.getAttribute('aria-disabled') === 'true') return
      stop()
      if (meter.value) start.textContent = word(region,'resume')
      status(word(region,'stopped'), -1)
    })
  },
}

const notice: Demo = {
  id: 'C29', title: '通知与撤销', name: 'Toast & Undo',
  html: `<div class="vq-stack vq-data">
    <div class="vq-data-line">
      <span class="vq-data-file">${icon('file')}<span>旅行手记</span></span>
      <button class="vq-btn">归档</button>
    </div>
    <div class="vq-data-line vq-notice">
      <span role="status">保存在收件箱</span>
      <button hidden class="vq-data-action" data-vq-elastic="inline">${icon('undo', 17)} 撤销</button>
    </div>
  </div>`,
  mount(root, signal) {
    const button = root.querySelector('button')!
    const undo = root.querySelector<HTMLButtonElement>('.vq-notice button')!
    const status = root.querySelector<HTMLElement>('[role=status]')!
    const { archived = '已移至归档', restored = '已还原至收件箱' } = status.dataset
    bindUndo(button, undo, status, signal, applied => applied ? archived : restored)
  },
}

const retry: Demo = {
  id: 'C30', title: '异常与重试', name: 'Recovery',
  html: `<div class="vq-stack vq-data">
    ${choiceField('scenario', '场景', `
      <option value="offline">离线</option>
      <option value="empty">空列表</option>
      <option value="failed">请求失败</option>
      <option value="denied">无权访问</option>
    `)}
    <div class="vq-data-query">
      <input class="vq-field" type="text" aria-label="查找文件" value="手记">
      <button class="vq-btn">重试</button>
    </div>
    <div class="vq-data-file">${icon('wifiOff', 18)}<span role="status">已离线，恢复连接后重试</span></div>
  </div>`,
  mount(root, signal) {
    const scenario = mountField(root, signal)
    const button = root.querySelector<HTMLButtonElement>('.vq-data-query button')!
    const input = root.querySelector('input')!
    const status = root.querySelector<HTMLElement>('[role=status]')!
    const file = status.parentElement!
    const transfer = flipGroup(file, signal)
    const update = statusLine(status, signal)
    const messages: Record<string, string> = {
      empty: '没有匹配的文件，请调整关键词',
      failed: '读取失败，请检查连接后重试',
      denied: '没有权限，请联系所有者',
      offline: '已离线，恢复连接后重试',
    }
    function show(message: string, offline = false, response = false): void {
      if (status.textContent === message && status.hasAttribute('data-response') === response) return
      transfer(() => [...file.children], () => {
        update(message, offline ? -1 : 1)
        status.toggleAttribute('data-response', response)
        file.querySelector('svg')?.classList.toggle('vq-data-hidden', !offline)
      })
    }
    const stop = bindTask(input, button, signal, (task, done) => {
      show('模拟重新连接…')
      const timer = window.setTimeout(() => {
        done()
        const matches = '旅行手记'.includes(input.value.trim())
        show(matches ? '已恢复 · 旅行手记' : '没有匹配的文件，请调整关键词', false, true)
      }, 650)
      task.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
    })
    const reset = () => {
      stop()
      show(messages[scenario.value] || '请重试', scenario.value === 'offline')
      button.disabled = scenario.value === 'denied'
    }
    listen(signal, scenario, 'change', reset)
    listen(signal, input, 'input', reset)
    if (scenario.value !== 'offline') reset()
  },
}

const papers = [
  ['项目提案', '4 页'],
  ['调研笔记', '12 页'],
  ['视觉规范', '8 页'],
]

const list: Demo = {
  id: 'C31', title: '列表与选择', name: 'Selection List',
  html: `<div class="vq-data vq-data-choices"><ul class="vq-data-list" aria-label="选择文档">
    ${papers.map(([label, detail], i) => `<li>
      <label data-vq-elastic="row">
        <input type="radio" name="vq-paper" ${i === 0 ? 'checked' : ''}>
        ${icon('file', 18)}<span>${label}</span><small class="vq-muted">${detail}</small>${icon('check', 18)}
      </label>
    </li>`).join('')}
  </ul></div>`,
  mount(root, signal) {
    const list = root.querySelector('ul')!
    const marker = document.createElement('span')
    marker.className = 'vq-list-marker'
    marker.setAttribute('aria-hidden', 'true')
    list.parentNode?.insertBefore(marker, list)
    bindRowMarker(list, marker, signal)
  },
}

export const statusExamples: Demo[] = [progress, notice, retry, list]
