import { orderedLocalTimes } from '../../packages/core/data.js'
import { compareRows, pageLabel, pageTitles } from './data.js'
import { checkIndex, recipe, type Recipe } from './recipe.js'

function integer(name: string, value: number, min: number, max: number) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(name + '请填 ' + min + ' 到 ' + max + ' 之间的整数')
  }
}

function selectOption(root: HTMLElement, label: string) {
  const options = Array.from(root.querySelector('select')!.options)
  const option = options.find(item => item.label === label)
  if (!option) throw new Error('请选择' + options.map(item => item.label).join('、'))
  option.defaultSelected = true
}

function checkTime(value: string) {
  if (value.length !== 16 || !orderedLocalTimes('2024-01-01T00:00', value)) {
    throw new Error('请填写 2024 年起的有效时间，例如 2028-02-29T09:00')
  }
}

function setPages(root: HTMLElement, pages: string[], numbered: boolean) {
  integer('页数', pages.length, 2, 8)
  const strip = root.querySelector('.vq-page-strip')!
  const nav = root.querySelector('nav')!
  const next = nav.lastElementChild!
  strip.replaceChildren()
  nav.querySelectorAll('.vq-page-dot').forEach(dot => dot.remove())
  pages.forEach((title, i) => {
    const page = document.createElement('span')
    page.textContent = numbered ? pageLabel(i + 1, title) : title
    strip.append(page)
    const dot = document.createElement('a')
    dot.href = '#C33-' + (i + 1)
    dot.className = 'vq-page-dot'
    dot.draggable = false
    dot.textContent = String(i + 1)
    dot.setAttribute('aria-label', '第 ' + (i + 1) + ' 页，共 ' + pages.length + ' 页')
    nav.insertBefore(dot, next)
  })
}

export const data: Record<string, Recipe> = {
  C24: recipe('编辑个人资料时，试着清空昵称，再点一下别处。', {
    nickname: 'Lin', maxLength: 20, placeholder: '可输入多行文字',
  }, {
    nickname: '昵称框里预先填好的名字。',
    maxLength: '昵称的字数上限，可填 1 到 100。',
    placeholder: '备注留空时显示的提示。',
  }, (root, { nickname, maxLength, placeholder }) => {
    integer('昵称上限', maxLength, 1, 100)
    if (nickname.length > maxLength) throw new Error('昵称超过了 ' + maxLength + ' 个字符')
    const input = root.querySelector('input')!
    if (input.maxLength !== maxLength) root.querySelector('small')!.textContent = '昵称最多 ' + maxLength + ' 个字符'
    input.maxLength = maxLength
    input.defaultValue = nickname
    root.querySelector('textarea')!.placeholder = placeholder
  }),

  C25: recipe('先选地区，再输入城市名或拼音。按下方向键浏览建议。', {
    region: '华东', placeholder: '城市名或拼音',
  }, {
    region: '可选华东、华南、华北或西南，城市列表会跟着换。',
    placeholder: '还没输入城市时显示的提示。',
  }, (root, { region, placeholder }) => {
    selectOption(root, region)
    root.querySelector('input')!.placeholder = placeholder
  }),

  C26: recipe('可以直接输入日期和时间，也可以打开日历，点击时分调整。取消会恢复上次确认的时间。', {
    start: '2028-02-29T09:00', end: '2028-03-01T10:00',
  }, {
    start: '出发的本地时间，从 2024 年起可选。',
    end: '返回时间，日期和时分之间用 T 隔开。',
  }, (root, { start, end }) => {
    checkTime(start)
    checkTime(end)
    if (!orderedLocalTimes(start, end)) throw new Error('返回时间不能早于出发时间')
    const fields = root.querySelectorAll('input')
    fields[0]!.defaultValue = start
    fields[1]!.defaultValue = end
  }),

  C27: recipe('拖入一张图片试试，文件只在本地检查，不会上传。', {
    formats: ['PNG', 'JPEG'], maxMB: 2,
  }, {
    formats: '保留需要的格式，可选 PNG、JPEG 或 WebP。',
    maxMB: '单张图片的大小上限，可填 1 到 100 MB。',
  }, (root, { formats, maxMB }) => {
    integer('图片大小上限', maxMB, 1, 100)
    const types = formats.map(format => format.toLowerCase())
    if (types.some(type => !['png', 'jpeg', 'webp'].includes(type))) throw new Error('格式可选 PNG、JPEG 或 WebP')
    if (new Set(types).size !== types.length) throw new Error('同一种图片格式只需填写一次')
    const input = root.querySelector('input')!
    const accept = types.map(type => 'image/' + type).join(',')
    if (input.accept !== accept || maxMB !== 2) {
      root.querySelector('.vq-drop small')!.textContent = types.map(type => type.toUpperCase()).join(' / ') + ' · 最大 ' + maxMB + ' MB'
    }
    input.accept = accept
    input.dataset.maxMb = String(maxMB)
  }),

  C28: recipe('逐张读取本地封面。取消后可以从上次进度继续。', {
    title: '预览图生成', count: 5, interval: 360,
  }, {
    title: '进度条上方的任务名称。',
    count: '这次要生成几张图，可填 1 到 10。',
    interval: '相邻两张图之间等待 100 到 5000 毫秒。',
  }, (root, { title, count, interval }) => {
    integer('图片数量', count, 1, 10)
    integer('耗时', interval, 100, 5000)
    root.querySelector('strong')!.textContent = title
    const meter = root.querySelector('progress')!
    meter.setAttribute('aria-label', title)
    meter.max = count
    meter.dataset.interval = String(interval)
    root.querySelector('.vq-data-strip')!.replaceChildren(...Array.from({ length: count }, () => document.createElement('i')))
  }),

  C29: recipe('手滑归档了文件，可以直接从通知里撤销。', {
    file: '旅行手记', archived: '已移至归档', restored: '已还原至收件箱',
  }, {
    file: '收件箱里的文件名。',
    archived: '归档成功时的提示。',
    restored: '撤销后告诉用户去哪里找文件。',
  }, (root, { file, archived, restored }) => {
    root.querySelector('.vq-data-file span')!.textContent = file
    const status = root.querySelector<HTMLElement>('[role=status]')!
    status.dataset.archived = archived
    status.dataset.restored = restored
  }),

  C30: recipe('切换几种加载失败的情况，看看什么时候可以重试。', {
    scenario: '离线', query: '手记',
  }, {
    scenario: '可选离线、空列表、请求失败或无权访问。',
    query: '重试时用这个词查找「旅行手记」。',
  }, (root, { scenario, query }) => {
    selectOption(root, scenario)
    root.querySelector('input')!.defaultValue = query
  }),

  C31: recipe('点一份文档，或用方向键把选中项移到另一行。', {
    titles: ['项目提案', '调研笔记', '视觉规范'], index: 0, showPages: true,
  }, {
    titles: '按顺序填写三份文档的名称。',
    index: '默认选中的文档，第一行从 0 开始。',
    showPages: '设为 false 就能隐藏页数。',
  }, (root, { titles, index, showPages }) => {
    const rows = root.querySelectorAll('li')
    if (titles.length !== rows.length) throw new Error('请填写三份文档的名称')
    checkIndex(index, titles.length)
    rows.forEach((row, i) => {
      row.querySelector('span')!.textContent = titles[i]!
      row.querySelector('input')!.defaultChecked = i === index
      row.querySelector('small')!.hidden = !showPages
      // The check and its row marker share one motion. Keep the check at
      // the same inline position even when the page count no longer pushes it.
      const check = row.querySelector<SVGElement>('svg:last-child')!
      check.style.flexShrink = '0'
      if (!showPages) check.style.marginInlineStart = 'auto'
    })
  }),

  C32: recipe('点表头给文件排序，拖动名称旁的分隔线调整列宽。', {
    sortBy: '修改', descending: true, nameWidth: 40,
  }, {
    sortBy: '初始排序列，可选「名称」「页数」或「修改」。',
    descending: '设为 false 改用升序。',
    nameWidth: '名称列占表格宽度的百分比，可填 34 到 50。',
  }, (root, { sortBy, descending, nameWidth }) => {
    integer('名称列宽', nameWidth, 34, 50)
    const table = root.querySelector('table')!
    const headers = Array.from(table.tHead!.rows[0]!.cells)
    const column = headers.findIndex(item => item.textContent?.trim() === sortBy)
    if (column < 0) throw new Error('排序列可选名称、页数或修改')
    table.dataset.nameWidth = String(nameWidth)
    table.querySelector('[aria-sort]')!.removeAttribute('aria-sort')
    headers[column]!.setAttribute('aria-sort', descending ? 'descending' : 'ascending')
    const body = table.tBodies[0]!
    const rows = Array.from(body.rows)
    rows.sort((a, b) => (descending ? -1 : 1) * compareRows(a, b, column))
    body.replaceChildren(...rows)
  }),

  C33: recipe('左右滑动翻页，也可以拖动下方的圆点快速浏览。', {
    pages: pageTitles, numbered: true,
  }, {
    pages: '每一项是一页内容，可放 2 到 8 页。',
    numbered: '设为 false 只显示内容，省去开头的页码。',
  }, (root, { pages, numbered }) => setPages(root, pages, numbered)),

  C34: recipe('拖动中间的分隔线，给目录或正文多留一点空间。', {
    left: '目录', right: '正文', share: 50,
  }, {
    left: '左栏标题。',
    right: '右栏标题。',
    share: '左栏的初始宽度占比，可填 25 到 75。',
  }, (root, { left, right, share }) => {
    integer('左栏比例', share, 25, 75)
    const split = root.querySelector<HTMLElement>('.vq-split')!
    split.dataset.share = String(share)
    const labels = split.querySelectorAll(':scope > div > span')
    labels[0]!.textContent = left
    labels[1]!.textContent = right
  }),

  C35: recipe('给章节重新排个顺序，拖动把手或点上下箭头都可以。', {
    chapters: ['前言', '调研', '方案'], showGrip: true,
  }, {
    chapters: '按初始顺序写下 2 到 8 个章节名。',
    showGrip: '设为 false 隐藏把手，仍可滑动标题或点箭头。',
  }, (root, { chapters, showGrip }) => {
    integer('章节数量', chapters.length, 2, 8)
    const list = root.querySelector('ol')!
    const template = list.querySelector('li')!
    list.replaceChildren(...chapters.map(name => {
      const row = template.cloneNode(true) as HTMLLIElement
      row.querySelector('[data-name]')!.textContent = name
      row.querySelector('[data-up]')!.setAttribute('aria-label', '上移' + name)
      row.querySelector('[data-down]')!.setAttribute('aria-label', '下移' + name)
      row.querySelector<HTMLElement>('[data-grip]')!.hidden = !showGrip
      return row
    }))
    if (!showGrip) root.querySelector('small')!.textContent = '在标题上左滑上移、右滑下移'
  }),

  C36: recipe('写一段文字，再用浮条给整段加上强调。', {
    text: '周六 06:20 在东码头集合。\n带上脚架和备用电池。', bold: false, italic: false, underline: false,
  }, {
    text: '编辑框里的初始文字。',
    bold: '加粗整段文字。',
    italic: '使用斜体。',
    underline: '加上下划线。',
  }, (root, { text, bold, italic, underline }) => {
    const editor = root.querySelector('textarea')!
    editor.defaultValue = text
    editor.classList.toggle('vq-text-bold', bold)
    editor.classList.toggle('vq-text-italic', italic)
    editor.classList.toggle('vq-text-underline', underline)
  }),
}
