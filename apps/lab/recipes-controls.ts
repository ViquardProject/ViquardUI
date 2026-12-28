import { segmentsMarkup, switchMarkup } from '../../packages/components/adjust.js'
import { stepperMarkup } from '../../packages/components/basic.js'
import { scale } from '../../packages/core/adjust.js'
import { brightnessMarkup, volumeMarkup } from './adjust.js'
import { albumDefaults } from './nav-bottom.js'
import { checkIndex, recipe, type Recipe } from './recipe.js'

function checkPercent(name: string, value: number) {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new Error(name + ' 请填 0 到 100 之间的整数')
  }
}

function checkTabs(items: string[], headings: string[], index: number, count: number) {
  if (items.length !== count || headings.length !== count) {
    throw new Error(`items 和 headings 各需要 ${count} 项`)
  }
  checkIndex(index, count)
}

export const controls: Record<string, Recipe> = {
  C01: recipe(
    '把「添加」改成「加入清单」，再点一下试试。',
    { label: '添加', clearLabel: '清空', favorite: false, disabled: false },
    {
      label: '主按钮上显示的文字。',
      clearLabel: '清空计数的按钮文字。',
      favorite: '设为 true，默认点亮爱心。',
      disabled: '设为 true，禁用主按钮。',
    },
    (root, { label, clearLabel, favorite, disabled }) => {
      const add = root.querySelector<HTMLButtonElement>('.vq-primary')!
      add.querySelector('span')!.textContent = label
      add.disabled = disabled
      if (disabled) {
        add.style.opacity = '.5'
        add.style.cursor = 'default'
      }
      root.querySelector('[data-clear] span')!.textContent = clearLabel
      root.querySelector('[aria-pressed]')!.setAttribute('aria-pressed', String(favorite))
    }),
  C02: recipe(
    '点标签可以同时选中几项，点叉号就能移除不常用的条件。',
    { items: ['设计', '开发', '灵感'], index: 0 },
    {
      items: '按显示顺序填写标签，最多放 8 个。',
      index: '默认选中的标签，第一项从 0 开始。',
    },
    (root, { items, index }) => {
      if (items.length > 8) throw new Error('最多放 8 个标签')
      checkIndex(index, items.length)
      const template = root.querySelector('.vq-chip')!
      root.querySelector('[role=group]')!.replaceChildren(...items.map((item, i) => {
        const chip = template.cloneNode(true) as HTMLElement
        chip.querySelector('button span')!.textContent = item
        chip.querySelector('[aria-pressed]')!.setAttribute('aria-pressed', String(i === index))
        chip.querySelector('[data-remove]')!.setAttribute('aria-label', '移除' + item)
        return chip
      }))
    }),
  C03: recipe(
    '点一下或拖动开关，分别设置消息通知和勿扰模式。',
    { label: '消息通知', checked: true, quiet: false },
    {
      label: '第一个开关旁边的文字。',
      checked: '设为 true，默认打开第一个开关。',
      quiet: '设为 true，默认开启勿扰模式。',
    },
    (root, { label, checked, quiet }) => {
      root.querySelector('.vq-adjust-stack')!.innerHTML = switchMarkup({ label, checked }) +
        switchMarkup({ label: '勿扰模式', checked: quiet })
    }),
  C04: recipe(
    '拖动滑块调音量，也可以直接在数字框里输入。',
    { label: '音量', value: 62, unit: '%', trackAction: 'thumb' },
    {
      label: '滑块上方的名称。',
      value: '初始值，填 0 到 100 之间的整数。',
      unit: '显示在数值后面的单位。',
      trackAction: 'thumb 只能拖动把手，seek 还可以点轨道跳转。',
    },
    (root, { label, value, unit, trackAction }) => {
      checkPercent('value', value)
      if (trackAction !== 'thumb' && trackAction !== 'seek') throw new Error('trackAction 请选择 thumb 或 seek')
      root.innerHTML = volumeMarkup(label, value, unit, trackAction)
    }),
  C05: recipe(
    '分别拖动两端的把手，选出你想保留的亮度范围。',
    { label: '亮度范围', low: 24, high: 76, unit: '%' },
    {
      label: '这段范围的名称。',
      low: '起点，从 0 开始，不能超过终点。',
      high: '终点，最大为 100。',
      unit: '两个数值共用的单位。',
    },
    (root, { label, low, high, unit }) => {
      checkPercent('low', low)
      checkPercent('high', high)
      if (low > high) throw new Error('起点 low 不能超过终点 high')
      root.innerHTML = brightnessMarkup(label, low, high, unit)
    }),
  C06: recipe(
    '点加减号调整数量，到达上限或下限时，对应的按钮会变灰。',
    { value: 3, min: 0, max: 99, step: 1 },
    {
      value: '起始数量，需要落在可选的刻度上。',
      min: '能选的最小值，也是计算步长的起点。',
      max: '能选的上限，需要大于最小值。',
      step: '每次点击增加或减少的数量。',
    },
    (root, { min, max, value, step }) => {
      if (min >= max) throw new Error('min 必须小于 max')
      if (step <= 0) throw new Error('step 必须大于 0')
      let domain
      try {
        domain = scale({ min, max, step })
      } catch {
        throw new Error('请检查步长是否超过可选范围，或减少小数位数')
      }
      if (domain.snap(value) !== value) throw new Error('请从 min 开始，按 step 的间隔选择范围内的值')
      root.innerHTML = stepperMarkup({ label: '数量', min, max: domain.max, value, step, decrease: '减少', increase: '增加' })
    }),
  C07: recipe(
    '同步内容可以多选，图片质量只能选一种。',
    { photos: true, videos: false, original: true },
    {
      photos: '设为 true，默认同步图片。',
      videos: '设为 true，默认同步视频。',
      original: 'true 选择原图，false 选择压缩。',
    },
    (root, { photos, videos, original }) => {
      const checked = [photos, videos, original, !original]
      root.querySelectorAll('input:not([data-all])').forEach((input, i) => {
        input.toggleAttribute('checked', checked[i])
      })
    }),
  C08: recipe(
    '左右滑动选中项，就能按天、周、月或年查看记录。',
    { items: ['日', '周', '月', '年'], index: 1 },
    {
      items: '放 2 到 5 个选项，短一点更容易看清。',
      index: '默认选中的位置，第一项从 0 开始。',
    },
    (root, { items, index }) => {
      if (items.length < 2 || items.length > 5) throw new Error('请填 2 到 5 个选项')
      checkIndex(index, items.length)
      root.innerHTML = segmentsMarkup({ label: '查看周期', name: 'period', items, index })
    }),
  C09: recipe(
    '点不同的标签，下面的内容会跟着切换。',
    { items: ['概览', '材质', '动效'], index: 0, headings: ['流动玻璃', '透明与散射', '轻触与回弹'] },
    {
      items: '从左到右填写 3 个标签名。',
      index: '先显示哪一页，第一项从 0 开始。',
      headings: '依次填写每页的内容标题。',
    },
    (root, { items, index, headings }) => {
      const tabs = root.querySelectorAll('[role=tab]')
      checkTabs(items, headings, index, tabs.length)
      tabs.forEach((tab, i) => {
        tab.setAttribute('aria-selected', String(i === index))
        tab.querySelector('[data-vq-sample]')!.textContent = items[i]!
      })
      root.querySelectorAll('[role=tabpanel] strong').forEach((title, i) => {
        title.textContent = headings[i]!
      })
    }),
  C10: recipe(
    '在相册里左右滑动导航栏切换栏目，再滚动列表看看玻璃下的文字。',
    albumDefaults,
    {
      items: '依次填写 4 个栏目名，图标会保留。',
      index: '默认打开的栏目，第一项从 0 开始。',
      adaptive: '宽屏时自动移到顶部，设为 false 就一直放在底部。',
      headings: '每个栏目打开后，列表最上方显示的标题。',
    },
    (root, { items, index, adaptive, headings }) => {
      const bar = root.querySelector('nav')!
      const links = bar.querySelectorAll('a')
      checkTabs(items, headings, index, links.length)
      bar.dataset.initial = String(index)
      bar.toggleAttribute('data-bottom', !adaptive)
      links.forEach((link, i) => {
        const label = link.querySelector('[data-vq-sample]')!
        label.replaceChildren(label.querySelector('svg')!, items[i]!)
        link.dataset.heading = headings[i]!
      })
    }),
}
