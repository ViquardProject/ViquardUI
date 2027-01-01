import { defaultPath } from './nav.js'
import { defaultDocuments, modes } from './nav-search.js'
import { cities } from './nav-layers.js'
import { part } from './nav-parts.js'
import { album, entries, songs } from './nav-reading.js'
import { checkIndex, recipe, type Recipe } from './recipe.js'

function labels(root: HTMLElement, selector: string, values: string[], field: string) {
  const targets = root.querySelectorAll(selector)
  if (values.length !== targets.length) throw new Error(field + ' 需要 ' + targets.length + ' 项')
  targets.forEach((el, i) => {
    const text = Array.from(el.childNodes).find(node => node.nodeType === Node.TEXT_NODE)!
    text.textContent = values[i]!
  })
}

export const navigation: Record<string, Recipe> = {
  C11: recipe(
    '点路径里的文件夹就能回到那一层，往下滚动时，标题会收进顶栏。',
    { path: defaultPath, index: 3 },
    {
      path: '从最外层到最里层，依次填入文件夹名。',
      index: '默认打开哪一层，最外层从 0 开始。',
    },
    (root, { path, index }) => {
      checkIndex(index, path.length)
      const menu = part(root, '[role=menu]')
      const template = part(menu, 'button')
      menu.replaceChildren(...path.map((name, i) => {
        const button = template.cloneNode(true) as HTMLElement
        button.lastChild!.textContent = name
        button.dataset.value = String(i)
        return button
      }))
      part(root, '[data-vq-path]').dataset.index = String(index)
    }),
  C12: recipe(
    '试着改一下作品名，工具栏会换成「取消」和「完成」。',
    { title: '蓝色时刻', maxLength: 40, canShare: true },
    {
      title: '打开时显示的作品名。',
      maxLength: '作品名的长度上限，可填 1 到 100。',
      canShare: '设为 false，分享按钮就会停用。',
    },
    (root, { title, maxLength, canShare }) => {
      if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 100) {
        throw new Error('maxLength 请填 1 到 100 之间的整数')
      }
      if (title.length > maxLength) throw new Error('作品名超过了 maxLength 设定的长度')
      const input = part<HTMLInputElement>(root, 'input')
      input.defaultValue = title
      input.maxLength = maxLength
      part<HTMLButtonElement>(root, '[data-tool=share]').disabled = !canShare
    }),
  C13: recipe(
    '用侧栏切换文件分类，换到手机上，点分类就能拉开抽屉。',
    { items: ['全部文件', '已收藏', '最近查看'], index: 0 },
    {
      items: '按顺序填写 3 个分类名，手机和桌面会一起更新。',
      index: '默认选中的分类，第一项从 0 开始。',
    },
    (root, { items, index }) => {
      labels(root, 'nav button', items, 'items')
      checkIndex(index, items.length)
      part(root, '[aria-current]').removeAttribute('aria-current')
      root.querySelectorAll('nav button')[index]!.setAttribute('aria-current', 'page')
    }),
  C14: recipe(
    '点目录标题展开文件，再点一次就能收起。',
    { groups: ['界面设计', '开发文档'], items: defaultDocuments, expandAll: false },
    {
      groups: '两个目录的标题。',
      items: '前两项放进第一个目录，后两项放进第二个。',
      expandAll: '设为 true，一开始就展开两个目录。',
    },
    (root, { groups, items, expandAll }) => {
      labels(root, 'summary', groups, 'groups')
      labels(root, 'details button', items, 'items')
      part<HTMLDetailsElement>(root, 'details:last-child').open = expandAll
    }),
  C15: recipe(
    '选择搜索栏形式。输入关键词，用方向键挑选文档，按回车确认。',
    { placeholder: '搜索文档', items: defaultDocuments, empty: '未找到文档', mode: 'auto' },
    {
      placeholder: '搜索入口和空输入框里的提示。',
      items: '输入关键词时，从这些文档里查找。',
      empty: '没有匹配结果时显示的文字。',
      mode: 'auto 自动适配，field 常驻，bar 展开，icon 图标，panel 浮层。空间不足时使用浮层。',
    },
    (root, { placeholder, items, empty, mode }) => {
      if (!Object.hasOwn(modes,mode)) throw new Error('mode 请填 auto、field、bar、icon 或 panel')
      const trigger = part(root, '[aria-expanded]')
      trigger.setAttribute('aria-label', placeholder)
      part(trigger, 'span span').textContent = placeholder
      const field = part<HTMLInputElement>(root, 'input')
      field.placeholder = placeholder
      field.setAttribute('aria-label', placeholder)
      const output = part(root, 'output')
      output.dataset.mode = mode
      output.dataset.documents = JSON.stringify(items)
      output.dataset.empty = empty
    }),
  C16: recipe(
    '边听边翻歌单，点曲名可以展开进度条，拖到想听的地方。',
    { index: 0, position: 0, loop: false },
    {
      index: '填 0 到 15 之间的整数，换一首歌和对应的封面。',
      position: '从第几秒开始播放，填 0 到 8 之间的整数。',
      loop: '设为 true，听完会从头再播一遍。',
    },
    (root, { index, position, loop }) => {
      checkIndex(index, songs.length)
      if (!Number.isInteger(position) || position < 0 || position > 8) {
        throw new Error('position 请填 0 到 8 之间的整数')
      }
      part(root, '.vq-nav-scroll').dataset.index = String(index)
      part<HTMLInputElement>(root, 'input').defaultValue = String(position)
      part<HTMLAudioElement>(root, 'audio').loop = loop
    }),
  C17: recipe(
    '点开一篇笔记，返回列表时还能接着刚才的位置往下读。',
    { title: '旅行笔记', firstTitle: entries[0]!.name, firstText: entries[0]!.detail },
    {
      title: '列表上方的标题。',
      firstTitle: '第一篇笔记的标题，点开后也会显示。',
      firstText: '点进第一篇笔记时读到的正文。',
    },
    (root, { title, firstTitle, firstText }) => {
      part(root, 'h4').textContent = title
      const first = part(root, 'nav a')
      part(first, 'span').textContent = firstTitle
      first.dataset.detail = firstText
    }),
  C18: recipe(
    '往下翻曲目时，表头留在原地，滚过的歌名会透过玻璃。',
    { columns: ['序号', '曲目', '时间'], tracks: album, showTime: true },
    {
      columns: '按从左到右的顺序填写 3 个列名。',
      tracks: '依次修改这 8 首歌的名字。',
      showTime: '设为 false，隐藏最右侧的时长列。',
    },
    (root, { columns, tracks, showTime }) => {
      labels(root, 'th', columns, 'columns')
      labels(root, 'td:nth-child(2)', tracks, 'tracks')
      root.querySelectorAll<HTMLElement>('tr > :last-child').forEach(cell => { cell.hidden = !showTime })
    }),
  C19: recipe(
    '打开菜单，选「移动到」再进「归档」，就能按年份整理文件。',
    { label: '操作', file: '海岸日记', starred: false },
    {
      label: '打开菜单的按钮文字。',
      file: '要移动或标星的文件名。',
      starred: '设为 true，文件一开始就带有星标。',
    },
    (root, { label, file, starred }) => {
      const button = part(root, '[aria-haspopup]')
      part(button, 'span').textContent = label
      button.setAttribute('aria-label', file + ' · ' + label)
      const output = part(root, 'output')
      output.dataset.file = file
      output.toggleAttribute('data-starred', starred)
    }),
  C20: recipe(
    '点一下查看照片参数，可以直接收藏，也可以点空白处收起。',
    { label: '照片信息', title: '海岸线', details: '35 mm　ƒ/2.8　ISO 100' },
    {
      label: '打开浮层的按钮文字。',
      title: '浮层顶部的照片名。',
      details: '写一行拍摄参数或拍摄地点。',
    },
    (root, { label, title, details }) => {
      part(root, '.vq-popover-label').textContent = label
      const panel = part(root, 'section')
      panel.setAttribute('aria-label', label)
      part(panel, 'strong').textContent = title
      part(panel, 'p').textContent = details
    }),
  C21: recipe(
    '把鼠标停在按钮上，或按 Tab 聚焦，看看点击前后的提示有什么变化。',
    { label: '收藏', tip: '保存到个人收藏夹', activeLabel: '已收藏', activeTip: '从收藏夹中移除' },
    {
      label: '一开始的按钮文字。',
      tip: '还没点击时，说明按钮的用途。',
      activeLabel: '点击一次后的按钮文字。',
      activeTip: '说明再点一次会发生什么。',
    },
    (root, { label, tip, activeLabel, activeTip }) => {
      const button = part(root, 'button')
      const tooltip = part(root, '[role=tooltip]')
      part(button, 'span').textContent = label
      part(tooltip, 'span').textContent = tip
      button.dataset.activeLabel = activeLabel
      tooltip.dataset.activeTip = activeTip
    }),
  C22: recipe(
    '移除草稿前先确认一次，如果点错了，还可以撤销。',
    { label: '移除草稿', title: '移除这份草稿？', message: '“海岸日记”将移入回收站。', confirm: '移除' },
    {
      label: '打开对话框的按钮文字。',
      title: '用一句话问清楚要不要移除。',
      message: '告诉用户草稿会被移到哪里。',
      confirm: '确认按钮上写明要执行的操作。',
    },
    (root, { label, title, message, confirm }) => {
      part(root, '[aria-haspopup] span').textContent = label
      part(root, 'h3').textContent = title
      part(root, 'p').textContent = message
      part(root, '[value=remove]').textContent = confirm
    }),
  C23: recipe(
    '点「选择城市」就能换地点，点面板外面或按 Esc 会保留原来的选择。',
    { label: '选择城市', items: cities, index: 0 },
    {
      label: '入口按钮和面板共用的标题。',
      items: '按显示顺序填写城市名，可以增减城市。',
      index: '默认选中的城市，第一项从 0 开始。',
    },
    (root, { label, items, index }) => {
      checkIndex(index, items.length)
      part(root, '[aria-haspopup] span').textContent = label
      part(root, 'h3').textContent = label
      part(root, 'output').textContent = '当前城市 · ' + items[index]
      const list = part(root, '.vq-nav-list')
      const template = part(list, 'button')
      list.replaceChildren(...items.map((city, i) => {
        const button = template.cloneNode(true) as HTMLElement
        part(button, 'span').textContent = city
        button.setAttribute('aria-pressed', String(i === index))
        return button
      }))
    }),
  C37: recipe(
    '点波形切换合并和分离，拖动滑块可以微调间距。',
    { title: '画廊工具栏的拖动反馈', subtitle: '本机 · Viquard UI', split: true },
    {
      title: '对话名称，打开更多菜单也能看到。',
      subtitle: '在标题下方显示设备或项目名。',
      split: '设为 false，两个按钮一开始就连在一起。',
    },
    (root, { title, subtitle, split }) => {
      if (title.length > 64) throw new Error('对话名称最多填写 64 个字符')
      part(root, '[data-thread-title]').textContent = title
      part(root, '[data-thread-subtitle]').textContent = subtitle
      part(root, '.vq-union').toggleAttribute('data-split', split)
      part<HTMLInputElement>(root, '[type=range]').defaultValue = split ? '100' : '0'
    }),
}
