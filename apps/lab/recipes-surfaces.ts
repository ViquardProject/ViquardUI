import { surfaceMarkup, type SurfaceOptions } from '../../packages/components/surfaces.js'
import { part } from './nav-parts.js'
import { checkIndex, recipe, type Recipe } from './recipe.js'
import { surfaceOptions } from './surfaces.js'
import { surfaceCopy } from './surfaces-copy.js'

const { sheet, actions, commands, share, notifications, wizard, carousel, dial, dock,
  viewer, accordion, inspector } = surfaceOptions

// Use the same renderer as the gallery, including its icons, artwork and action IDs.
function render(root: HTMLElement, options: SurfaceOptions, copy: Record<string, string> = {}) {
  const host = part(root, '[data-vq-surface]')
  root.innerHTML = surfaceMarkup(options, { ...JSON.parse(host.dataset.vqCopy || '{}'), ...copy })
}

function labels(options: SurfaceOptions) {
  return options.items!.map(item => item.label)
}

function details(options: SurfaceOptions) {
  return options.items!.map(item => item.detail!)
}

function rows(options: SurfaceOptions, labels: string[], details?: string[]) {
  const items = options.items!
  if (labels.length !== items.length || (details && details.length !== items.length)) {
    throw new Error('请为每一项填写文字，共 ' + items.length + ' 项')
  }
  return items.map((item, i) => ({ ...item, label: labels[i]!, ...(details && { detail: details[i]! }) }))
}

export const surfaces: Record<string, Recipe> = {
  C50: recipe(
    '打开路线卡片，往上拖面板就能看到后面的站点。',
    { title: sheet.label, description: sheet.description!, stops: labels(sheet), details: details(sheet) },
    {
      title: '卡片和面板顶部的路线名。',
      description: '在卡片上写明全程和站数。',
      stops: '从起点到终点依次填写 6 个站名。',
      details: '每一站的里程或到达时间。',
    },
    (root, { title, description, stops, details }) => render(root, {
      ...sheet, label: title, description, items: rows(sheet, stops, details),
    })),
  C51: recipe(
    '点文稿打开操作表，试试复制一份，再看卡片上的份数。',
    { title: actions.label, items: labels(actions), cancel: surfaceCopy.actions.cancel },
    {
      title: '文稿名，打开操作表后也能看到。',
      items: '按收藏、复制、归档的顺序给三个操作取名。',
      cancel: '关闭操作表的按钮文字。',
    },
    (root, { title, items, cancel }) => render(root, {
      ...actions, label: title, items: rows(actions, items),
    }, { cancel })),
  C52: recipe(
    '输入几个字筛选相册命令，用方向键选中，按回车执行。按 Esc 可清空搜索，再按一次关闭面板。',
    { label: commands.label, album: surfaceCopy.commands.initial, items: labels(commands), empty: surfaceCopy.commands.empty },
    {
      label: '打开面板的按钮文字。',
      album: '初始相册名，重置时也会用到。',
      items: '依次填写新建、收藏、重命名和重置的命令名。',
      empty: '没有匹配命令时显示的提示。',
    },
    (root, { label, album, items, empty }) => {
      if (album.length > 24) throw new Error('相册名最多填写 24 个字符')
      render(root, { ...commands, label, items: rows(commands, items) }, { initial: album, empty })
    }),
  C53: recipe(
    '把集合时间和地点写在一起，打开面板就能复制或存成文本。',
    { title: share.label, text: share.shareText!, label: surfaceCopy.share.open },
    {
      title: '分享卡片的标题，也用作下载的文件名。',
      text: '要复制或保存的完整内容。',
      label: '图片上打开面板的按钮文字。',
    },
    (root, { title, text, label }) => render(root, { ...share, label: title, shareText: text }, { open: label })),
  C54: recipe(
    '首次展开一条通知时，未读数会减一。也可以一次标记全部已读。',
    { title: notifications.label, items: labels(notifications), details: details(notifications) },
    {
      title: '通知列表上方的标题。',
      items: '三条通知各自的标题。',
      details: '展开后显示的正文，顺序和标题一致。',
    },
    (root, { title, items, details }) => render(root, {
      ...notifications, label: title, items: rows(notifications, items, details),
    })),
  C55: recipe(
    '分三步安排旅程，完成后可以一起核对路线、时间和人数。',
    { title: wizard.label, routes: [...wizard.items![0]!.choices!], times: [...wizard.items![1]!.choices!],
      groups: [...wizard.items![2]!.choices!] },
    {
      title: '安排旅程时一直显示的标题。',
      routes: '第一步可选的路线，第一项默认选中。',
      times: '第二步可选的出发时间。',
      groups: '第三步可选的同行人数。',
    },
    (root, { title, routes, times, groups }) => {
      const choices = [routes, times, groups]
      render(root, { ...wizard, label: title, items: wizard.items!.map((item, i) => ({ ...item, choices: choices[i]! })) })
    }),
  C56: recipe(
    '左右拖动照片，松开时会按滑动的速度停在下一张或回到原位。',
    { items: labels(carousel), index: 0 },
    {
      items: '按顺序给三张照片配上标题。',
      index: '先展示哪张照片，第一张从 0 开始。',
    },
    (root, { items, index }) => {
      checkIndex(index, items.length)
      render(root, { ...carousel, items: rows(carousel, items), initial: index })
    }),
  C57: recipe(
    '点加号展开常用操作，选中的操作会显示在照片上。',
    { label: dial.label, items: labels(dial) },
    {
      label: '读屏时，加号按钮的名称。',
      items: '给心形、书签和图钉三个按钮取名。',
    },
    (root, { label, items }) => render(root, { ...dial, label, items: rows(dial, items) })),
  C58: recipe(
    '在工具坞中切换栏目，上方会显示对应的资料。',
    { items: labels(dock), details: details(dock), index: 0 },
    {
      items: '按图标的顺序填写四个栏目名。',
      details: '每个栏目下方要显示的一行内容。',
      index: '默认选中哪一栏，第一栏从 0 开始。',
    },
    (root, { items, details, index }) => {
      checkIndex(index, items.length)
      render(root, { ...dock, items: rows(dock, items, details), initial: index })
    }),
  C59: recipe(
    '点开图片，放大后拖动查看细节，点还原回到全图。',
    { title: viewer.label, alt: viewer.items![0]!.alt!, fit: surfaceCopy.viewer.fit },
    {
      title: '照片名称，放大后会显示在顶部。',
      alt: '用一句话向读屏用户描述画面。',
      fit: '还原图片按钮的读屏名称。',
    },
    (root, { title, alt, fit }) => render(root, {
      ...viewer, label: title, items: [{ ...viewer.items![0]!, label: title, alt }],
    }, { fit })),
  C60: recipe(
    '展开一条指南，上一条就会收起。再点一次可以全部收起。',
    { items: labels(accordion), details: details(accordion), index: 0 },
    {
      items: '三条指南的标题。',
      details: '每个标题下展开的内容。',
      index: '一开始展开哪一条，第一条从 0 开始。',
    },
    (root, { items, details, index }) => {
      checkIndex(index, items.length)
      render(root, { ...accordion, items: rows(accordion, items, details), initial: index })
    }),
  C61: recipe(
    '在侧栏里试调圆角和饱和度，点「应用」后再看原图。',
    { title: inspector.label, radius: 18, saturation: 100 },
    {
      title: '图片名称，最多 36 个字符。',
      radius: '圆角半径，填 0 到 56 之间的整数，单位是像素。',
      saturation: '填 0 到 180 之间的整数，100 保留原来的颜色。',
    },
    (root, { title, radius, saturation }) => {
      if (title.length > 36) throw new Error('图片名称最多填写 36 个字符')
      render(root, { ...inspector, label: title })
      function set(name: string, value: number) {
        const field = part<HTMLInputElement>(root, '[data-field=' + name + '] input[type=range]')
        if (!Number.isInteger(value) || value < Number(field.min) || value > Number(field.max)) {
          throw new Error(name + ' 请填 ' + field.min + ' 到 ' + field.max + ' 之间的整数')
        }
        field.defaultValue = String(value)
      }
      set('radius', radius)
      set('saturation', saturation)
    }),
}
