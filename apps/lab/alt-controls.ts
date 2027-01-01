import { bindStepper, stepperMarkup } from '../../packages/components/basic.js'
import { bindRetryAction, bindSuggestions, listen } from '../../packages/components/data.js'
import { navIconMarkup, searchBar } from '../../packages/components/nav.js'
import { icon } from './icons.js'
import { button, part } from './nav-parts.js'
import { choiceField, mountField } from './data-picker.js'
import type { Demo } from './types.js'

function wait(signal: AbortSignal, delay: number) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason)
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, delay)
    function cancel() { clearTimeout(timer); reject(signal.reason) }
    signal.addEventListener('abort', cancel, { once: true })
  })
}

const activity = Array.from({ length: 8 }, (_, i) =>
  '<path d="M10 1v4" transform="rotate(' + i*45 + ' 10 10)" opacity="' + (i+2)/10 + '"/>').join('')

const retry: Demo = {
  id: 'C01', title: '失败与重试', name: 'Retry',
  html: `<div class="vq-stack lab-retry">
    <div class="vq-row">
      <button type="button" class="vq-btn vq-primary" aria-describedby="save-feedback">
        <span aria-hidden="true">${icon('plus', 17)}
          <svg viewBox="0 0 20 20" class="lab-activity" width="17" height="17"
            stroke="currentColor" stroke-linecap="round" stroke-width="2">${activity}</svg>
        </span>
        <span data-label>添加</span>
      </button>
      <button type="button" class="vq-btn" data-cancel><span>取消</span></button>
    </div>
    <small id="save-feedback" role="status" class="vq-muted">首次添加将模拟断线</small>
  </div>`,
  mount(root, signal) {
    let offline = true
    bindRetryAction({
      trigger: part(root, '.vq-primary'), cancel: part(root, '[data-cancel]'),
      label: part(root, '[data-label]'), status: part(root, '[role=status]'),
      text: { idle: '添加', retry: '重试', pending: '正在添加到收藏', failed: '连接中断，未添加到收藏',
        done: '已添加到收藏', cancelled: '已取消添加' },
      async run(task) {
        await wait(task, 850)
        if (offline) { offline = false; throw new Error('Offline') }
      },
    }, signal)
  },
}

const stepper: Demo = {
  id: 'C06', title: '长按连调', name: 'Repeat',
  html: `<div class="vq-stack lab-repeat">
    ${stepperMarkup({ label: '份数', min: 1, max: 20, value: 18 })}
    <small class="vq-muted">1 至 20 份 · 点按或长按调整</small>
  </div>`,
  mount(root, signal) { bindStepper(root, signal, { repeat: true }) },
}

const locations: Record<string, readonly string[]> = {
  north: ['北京', '天津', '石家庄', '太原'], east: ['上海', '杭州', '南京', '苏州', '淮北'],
  south: ['广州', '深圳', '珠海', '北海'],
}

function results(id: string) {
  return `<ul role="listbox" id="${id}" aria-label="城市建议" hidden></ul>
    <div class="lab-query-state">
      <small role="status" class="vq-muted"></small>
      <button type="button" class="vq-data-action" data-vq-elastic="inline" data-retry hidden>重试</button>
    </div>
    <label class="lab-disconnect"><input class="vq-choice" type="checkbox">下次查询模拟断线</label>`
}

function suggest(root: HTMLElement, signal: AbortSignal, region?: HTMLSelectElement) {
  const input = part<HTMLInputElement>(root, '[role=combobox]')
  const status = part(root, '[role=status]')
  const offline = part<HTMLInputElement>(root, '[type=checkbox]')
  const session = bindSuggestions({
    input, list: part(root,'[role=listbox]'), status, retry: part(root, '[data-retry]'),
    ...(input.closest('form[role=search]') ? { bounds:part(root,'form[role=search]') } : {}),
    skipEmpty: !region, pending: '正在查询…', failed: '连接中断', empty: '未找到城市，请换个关键词',
    async query(term, task) {
      const choices = region ? locations[region.value] ?? [] : Object.values(locations).flat()
      // A cached result may still arrive after the transport was cancelled.
      const delayed = term.trim() === '北'
      await wait(delayed ? signal : task, delayed ? 690 : 230)
      if (task.aborted) return choices.filter(city => city.includes(term.trim()))
      if (offline.checked) { offline.checked = false; throw new Error('Offline') }
      return choices.filter(city => city.includes(term.trim()))
    },
    commit(value) { status.textContent = '已选择' + value },
  }, signal)
  if (region) listen(signal, region, 'change', () => {
    input.value = ''
    session.refresh()
  })
  return session
}

const search: Demo = {
  id: 'C15', title: '展开与补全', name: 'Search suggestions',
  html: `<div class="vq-nav vq-stack vq-nav-search lab-async">
    ${button('search', '搜索城市', 'aria-label="搜索城市" aria-expanded="false" aria-controls="city-search"')}
    <form role="search" id="city-search" hidden aria-label="城市">
      <div>${icon('search')}<input role="combobox" aria-expanded="false" aria-autocomplete="list"
        aria-controls="city-search-results" aria-label="搜索城市" placeholder="搜索城市" autocomplete="off">
      <button type="button" class="vq-action vq-inline-icon" data-clear aria-label="清除" hidden>${icon('x', 16)}</button></div>
      ${navIconMarkup({ icon: 'close', label: '取消搜索', marker: 'cancel' })}
    </form>
    ${results('city-search-results')}
  </div>`,
  mount(root, signal) {
    const session = suggest(root, signal)
    searchBar(root, signal, value => { if (!value) session.close() }, () => {
      session.close()
      part<HTMLInputElement>(root, '[role=combobox]').value = ''
    }, {mode:'bar'})
  },
}

const combo: Demo = {
  id: 'C25', title: '异步候选', name: 'Async suggestions',
  html: `<div class="vq-stack vq-data lab-async">
    ${choiceField('async-region', '地区', `<option value="north">华北</option>
      <option value="east">华东</option><option value="south">华南</option>`)}
    <label class="vq-data-field">城市<input class="vq-field" role="combobox" aria-expanded="false"
      aria-autocomplete="list" aria-controls="async-city-list" autocomplete="off" placeholder="输入或选择城市"></label>
    ${results('async-city-list')}
  </div>`,
  mount(root, signal) { suggest(root, signal, mountField(root, signal)) },
}

export const controls = [retry, stepper, search, combo]
