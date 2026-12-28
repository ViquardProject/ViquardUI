import { collectionMarkup, type CollectionOptions, type Entry } from '../../packages/components/collection.js'
import { samples } from './collection.js'
import { collectionCopy } from './collection-copy.js'
import { recipe, type Recipe } from './recipe.js'

function fields<T extends CollectionOptions>({ kind, ...options }: T) {
  return options
}

function columns(items: Entry[]) {
  return { labels: items.map(item => item.label), notes: items.map(item => item.note ?? '') }
}

function integer(name: string, value: number, min: number, max: number) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(name + '请填 ' + min + ' 到 ' + max + ' 之间的整数')
  }
}

function entries(labels: string[], notes: string[]) {
  if (labels.length !== notes.length) throw new Error('每个标题都需要一条对应的内容')
  return labels.map((label, i) => ({ label, note: notes[i]! }))
}

// Use the same escaped markup, copy and bindings as the gallery cards.
function render(root: HTMLElement, options: CollectionOptions) {
  const host = root.querySelector<HTMLElement>('[data-collection]')
  const copy = { ...collectionCopy[options.kind], ...JSON.parse(host?.dataset.vqCopy || '{}') }
  root.innerHTML = collectionMarkup(options, copy)
}

export const collection: Record<string, Recipe> = {
  C62: recipe('收起侧栏后，点图标也能切换文件夹。', {
    ...columns(samples.sidebar.items), folded: false,
  }, {
    labels: '侧栏里的文件夹名。',
    notes: '打开各个文件夹时显示的内容。',
    folded: '设为 true，打开时只显示图标。',
  }, (root, { labels, notes, folded }) => {
    render(root, { kind: 'sidebar', items: entries(labels, notes) })
    if (folded) {
      const host = root.querySelector<HTMLElement>('.vq-collection')!
      host.setAttribute('data-folded', '')
      root.querySelector('[data-cmd=fold]')!.setAttribute('aria-label', JSON.parse(host.dataset.vqCopy!).expand)
    }
  }),

  C63: recipe('添几条通知，再点全部已读，看看徽标怎么收起。', fields(samples.badge), {
    count: '未读数量，从 0 到 999。填 0 就会隐藏徽标。',
  }, (root, options) => {
    integer('未读数量', options.count, 0, 999)
    render(root, { kind: 'badge', ...options })
  }),

  C64: recipe('点时间线上的节点，查看包裹一路经过了哪里。', columns(samples.timeline.items), {
    labels: '按时间排列的节点名称。',
    notes: '每个节点的时间和进展。',
  }, (root, { labels, notes }) => {
    render(root, { kind: 'timeline', items: entries(labels, notes) })
  }),

  C65: recipe('输入文件名筛选，用方向键浏览目录。按 Esc 清空搜索并还原展开状态。', {
    folders: samples.tree.items.map(item => item.label),
    files: samples.tree.items.map(item => item.note),
  }, {
    folders: '每个文件夹的名字。',
    files: '一项对应一个文件夹，多个文件名用 | 隔开。',
  }, (root, { folders, files }) => {
    if (files.some(file => file.split('|').some(name => !name.trim()))) throw new Error('竖线两边都要有文件名')
    render(root, { kind: 'tree', items: entries(folders, files) })
  }),

  C66: recipe('写条消息，按回车发送。对话只留在这个示例里。', fields(samples.composer), {
    initial: '打开对话时看到的第一条消息。',
    placeholder: '输入框留空时的提示。',
  }, (root, options) => render(root, { kind: 'composer', ...options })),

  C67: recipe('沿着旋钮拖动来调整混响，也可以用方向键微调。', fields(samples.dial), {
    label: '旋钮控制的效果名称。',
    value: '初始强度，可填 0 到 100 的整数。',
  }, (root, options) => {
    integer('初始强度', options.value, 0, 100)
    render(root, { kind: 'dial', ...options })
  }),

  C68: recipe('在折线上来回滑动，查看每天的步数。', fields(samples.chart), {
    label: '图表标题。',
    values: '从左到右排列的数据，至少填两个数字。',
    labels: '横轴上的短标签，和数据一一对应。',
  }, (root, options) => {
    const { values, labels } = options
    if (values.length < 2 || values.length !== labels.length) throw new Error('请填至少两组数据，每个数字对应一个标签')
    if (!Number.isFinite(Math.max(...values) - Math.min(...values))) throw new Error('数值差距太大，请缩小范围')
    render(root, { kind: 'chart', ...options })
  }),

  C69: recipe('开始倒计时，时间不够就加十秒。', fields(samples.timer), {
    seconds: '起始秒数，可填 1 到 5999。重置后会回到这个值。',
  }, (root, options) => {
    integer('起始秒数', options.seconds, 1, 5999)
    render(root, { kind: 'timer', ...options })
  }),

  C70: recipe('放一段常用代码，点右上角就能复制。', fields(samples.code), {
    language: '代码块顶部的语言名称。',
    text: '要展示的代码，用 \\n 换行。这里只会展示和复制。',
  }, (root, options) => render(root, { kind: 'code', ...options })),

  C71: recipe('左右拖动分隔线，看看同一张照片有无色彩的区别。', fields(samples.compare), {
    before: '左上角的标签，对应黑白照片。',
    after: '右上角的标签，对应彩色照片。',
    position: '分隔线距左边的百分比，填 0 到 100 的整数。',
  }, (root, options) => {
    integer('分隔线位置', options.position, 0, 100)
    render(root, { kind: 'compare', ...options })
  }),

  C72: recipe('从头跟着引导走一遍，或直接点感兴趣的步骤。', columns(samples.tour.items), {
    labels: '按顺序列出每一步的名称。',
    notes: '选中每一步时显示的说明。',
  }, (root, { labels, notes }) => {
    render(root, { kind: 'tour', items: entries(labels, notes) })
  }),
}
