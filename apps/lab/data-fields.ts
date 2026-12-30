import {
  bindAutoSize, bindFileSelection, bindPassword, bindSuggestions, bindTask, listen,
} from '../../packages/components/data.js'
import { choiceField, mountField, statusLine } from './data-picker.js'
import { dates } from './data-dates.js'
import { icon } from './icons.js'
import { copyAttr, word } from '../../packages/components/shared/copy.js'
import type { Demo } from './types.js'

const inputs: Demo = {
  id: 'C24', title: '文本输入', name: 'Text Fields',
  html: `<div class="vq-stack vq-data" ${copyAttr({ empty:'请填写昵称' })}>
    <div class="vq-data-field">
      <label for="vq-name">昵称</label>
      <input id="vq-name" class="vq-field" autocomplete="nickname" required
        aria-describedby="vq-name-hint" placeholder="输入昵称" maxlength="20" value="Lin">
      <small id="vq-name-hint" role="status" class="vq-muted">最多 20 个字符</small>
    </div>
    <div class="vq-data-field"><label for="vq-password">密码</label>
      <div class="vq-password">
        <input type="password" id="vq-password" class="vq-field" autocomplete="new-password" placeholder="请勿输入真实密码">
        <button class="vq-data-icon" data-vq-elastic="inline" type="button" aria-label="显示密码" aria-pressed="false">
          ${icon('eye')}${icon('eyeOff')}
        </button>
      </div>
    </div>
    <label class="vq-data-field">备注<textarea rows="1" class="vq-field" placeholder="可输入多行文字"></textarea></label>
  </div>`,
  mount(root, signal) {
    const name = root.querySelector('input')!
    const hint = root.querySelector('small')!
    const limit = hint.textContent!
    const password = root.querySelector<HTMLInputElement>('input[type=password]')!
    bindPassword(password, root.querySelector('button')!, signal)
    bindAutoSize(root.querySelector('textarea')!, signal)
    const validate = () => {
      const valid = Boolean(name.value.trim())
      name.setAttribute('aria-invalid', String(!valid))
      hint.textContent = valid ? limit : word(name, 'empty')
    }
    listen(signal, name, 'blur', validate)
    listen(signal, name, 'input', event => {
      if (event instanceof InputEvent && event.isComposing) return
      if (name.getAttribute('aria-invalid') === 'true' && name.value.trim()) validate()
    })
  },
}

const cities: Record<string, Record<string, string>> = {
  east: { 上海: 'shanghai', 杭州: 'hangzhou', 南京: 'nanjing', 苏州: 'suzhou' },
  south: { 广州: 'guangzhou', 深圳: 'shenzhen', 珠海: 'zhuhai', 厦门: 'xiamen' },
  north: { 北京: 'beijing', 天津: 'tianjin', 石家庄: 'shijiazhuang', 太原: 'taiyuan' },
  southwest: { 成都: 'chengdu', 重庆: 'chongqing', 昆明: 'kunming', 贵阳: 'guiyang' },
}

const combo: Demo = {
  id: 'C25', title: '选择与补全', name: 'Combobox',
  html: `<div class="vq-stack vq-data" ${copyAttr({
    initial:'尚未选择城市', empty:'没有匹配的城市', failed:'建议加载失败', selected:'已选 · {city}'
  })}>
    ${choiceField('region', '地区', `
      <option value="east">华东</option><option value="south">华南</option>
      <option value="north">华北</option><option value="southwest">西南</option>
    `)}
    <div class="vq-data-field">
      <label for="vq-city">城市</label>
      <div class="vq-completion">
        <input id="vq-city" class="vq-field" role="combobox" aria-expanded="false" autocomplete="off"
          aria-autocomplete="list" aria-controls="vq-cities" placeholder="城市名或拼音">
        <button class="vq-data-icon" type="button" data-clear aria-label="清除城市" hidden>${icon('x', 16)}</button>
      </div>
      <div class="vq-field-message">
        <small class="vq-muted" role="status"></small>
        <output></output>
      </div>
    </div>
    <ul role="listbox" id="vq-cities" aria-label="城市建议" hidden></ul>
  </div>`,
  mount(root, signal) {
    const region = mountField(root, signal)
    const input = root.querySelector('input')!
    const output = root.querySelector('output')!
    const clear = root.querySelector<HTMLButtonElement>('[data-clear]')!
    function changed() {
      clear.hidden = !input.value
      output.removeAttribute('data-chosen')
      const text = word(input,'initial')
      if (output.value !== text) output.value = text
    }
    changed()
    listen(signal, input, 'input', changed)
    listen(signal, clear, 'click', () => {
      if (input.disabled || input.readOnly) return
      input.value = ''
      input.focus({ preventScroll: true })
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const suggestions = bindSuggestions({
      input, list: root.querySelector('ul')!, status: root.querySelector('small')!,
      empty: word(input,'empty'), failed: word(input,'failed'),
      query: async term => {
        const key = term.trim().toLowerCase()
        return Object.entries(cities[region.value] ?? {})
          .filter(([city, spelling]) => city.includes(key) || spelling.startsWith(key)).map(([city]) => city)
      },
      commit: value => {
        clear.hidden = false
        output.setAttribute('data-chosen', '')
        output.value = word(input,'selected',{city:value})
      },
    }, signal)
    listen(signal, region, 'change', () => {
      input.value = ''
      changed()
      suggestions.refresh()
    })
  },
}

const files: Demo = {
  id: 'C27', title: '文件与拖放', name: 'File Drop',
  html: `<div class="vq-stack vq-data" ${copyAttr({
    multiple:'一次仅可选一张图片', unsupported:'仅支持 {types}', large:'文件大于 {max} MB',
    chosen:'已选图片，仅在本机模拟上传', removed:'已移除图片', pending:'模拟上传中…',
    done:'模拟完成，文件仍仅在本地', cancelled:'已取消，保留已选图片'
  })}>
    <label class="vq-drop">
      ${icon('upload')} 选择或拖入图片
      <small id="vq-file-types" class="vq-muted">PNG 或 JPEG，单张不超过 2 MB</small>
      <input type="file" aria-label="选择图片" aria-describedby="vq-file-types" accept="image/png,image/jpeg">
    </label>
    <div class="vq-data-file vq-attachment" hidden>
      ${icon('image')}<span dir="auto"></span><small class="vq-muted"></small>
      <button type="button" class="vq-data-icon" aria-label="移除图片" data-remove>${icon('x', 17)}</button>
    </div>
    <div class="vq-row">
      <button class="vq-btn" disabled>模拟上传</button>
      <button class="vq-btn" aria-disabled="true">取消</button>
    </div>
    <small role="status" class="vq-muted">文件仅保留在本机</small>
  </div>`,
  mount(root, signal) {
    const input = root.querySelector('input')!
    const status = statusLine(root.querySelector<HTMLElement>('[role=status]')!, signal)
    const types = input.accept.split(',')
    const max = Number(input.dataset.maxMb ?? 2)
    const upload = root.querySelector<HTMLButtonElement>('.vq-row button')!
    const cancel = root.querySelector<HTMLButtonElement>('.vq-row button:last-child')!
    const attachment = root.querySelector<HTMLElement>('.vq-attachment')!
    const filename = attachment.querySelector('span')!
    const showFile = statusLine(filename, signal)
    const size = attachment.querySelector('small')!
    const remove = attachment.querySelector('button')!
    bindFileSelection({
      input, zone: root.querySelector('label')!, multiple: word(input,'multiple'),
      accept: file => {
        if (!types.includes(file.type)) return word(input,'unsupported',{types:types.map(type => type.slice(6).toUpperCase()).join(' / ')})
        if (file.size > max * 1024 * 1024) return word(input,'large',{max})
        return undefined
      },
      accepted: file => {
        attachment.hidden = false
        showFile(file.name)
        size.textContent = file.size >= 1048576 ? (file.size / 1048576).toFixed(2) + ' MB'
          : file.size >= 1024 ? Math.ceil(file.size / 1024) + ' KB' : file.size + ' B'
        upload.disabled = false
        upload.classList.add('vq-primary')
        status(word(input,'chosen'))
      },
      rejected: message => status(message, -1),
    }, signal)
    listen(signal, remove, 'click', () => {
      if (input.disabled) return
      input.focus({ preventScroll: true })
      attachment.hidden = true
      filename.textContent = size.textContent = ''
      upload.disabled = true
      upload.classList.remove('vq-primary')
      status(word(input,'removed'), -1)
    })
    const stop = bindTask(filename, upload, signal, (task, done) => {
      input.disabled = remove.disabled = true
      status(word(input,'pending'))
      cancel.setAttribute('aria-disabled', 'false')
      const timer = window.setTimeout(() => {
        done()
        status(word(input,'done'))
      }, 1600)
      task.addEventListener('abort', () => {
        window.clearTimeout(timer)
        input.disabled = remove.disabled = false
        cancel.setAttribute('aria-disabled', 'true')
      }, { once: true })
    })
    listen(signal, cancel, 'click', () => {
      if (!input.disabled) return
      stop()
      status(word(input,'cancelled'), -1)
    })
  },
}

export const fieldExamples: Demo[] = [inputs, combo, dates, files]
