export const templates = [
  {
    name: '海岸手记', type: '图文', mark: 'COASTAL JOURNAL', image: 'coast', title: '沿着海岸，向南',
    body: '清晨六点，码头还没有醒。沿着小径走到悬崖边，才听见第一班渡轮的声音。船身很快缩成一粒白点，身后的水纹却在海面上留了很久。\n\n这里的人用风向辨认时间。午后，风从对岸的山谷吹来，带着盐和柠檬树叶的气味。傍晚落潮时，斜坡尽头的小路才重新露出水面。',
    color: '#126383',
  },
  {
    name: '夏至特刊', type: '图文', mark: 'THE LONGEST DAY', image: 'sun', title: '夏至，十六小时的光',
    body: '在太阳抵达最高点以前，我们从老城的东门出发。穿过河边的长廊，阳光在每一根石柱下投出短短的影子。\n\n把一天画成一个圆，最长的一段弧线留给黄昏。', color: '#ad3812',
  },
  {
    name: '人物访谈', type: '图文', mark: 'IN CONVERSATION', image: 'night', title: '留给夜晚的声音',
    body: '“曲子最开始是一段很轻的呼吸声。”她回忆起录音的第一个晚上。为了留下窗外的雨声，录音室始终敞着门。\n\n唱片里最安静的那几秒，就来自那个雨夜。', color: '#484595',
  },
  { name: '空白', type: '基本', mark: '', image: '', title: '', body: '', color: '#252525' },
  {
    name: '项目简报', type: '基本', mark: 'STUDIO NOTES', image: '', title: '本周进展',
    body: '本周完成海边步道的实地踏勘，整理了三个停留点的测量数据。\n\n接下来的工作\n\n确定沿线标识的位置，补拍傍晚时段的光线变化，并在周五前提交第一版路线图。',
    color: '#31587b',
  },
  {
    name: '个人信函', type: '基本', mark: 'CORRESPONDENCE', image: '', title: '致远方的朋友',
    body: '展信好。\n\n离开海边的那天，在小书店找到一张旧地图。沿着手绘的岸线，还能认出我们去过的那座灯塔。\n\n随信寄去一张照片，愿你喜欢。', color: '#79401d',
  },
]

export const faces = [
  ['系统字体', 'var(--vq-font)'],
  ['宋体', 'Songti SC, SimSun, Noto Serif CJK SC, serif'],
  ['楷体', 'Kaiti SC, KaiTi, STKaiti, cursive'],
  ['Helvetica Neue', 'Helvetica Neue, Arial, sans-serif'],
  ['Georgia', 'Georgia, Songti SC, serif'],
] as const

export type Block = 'title' | 'body'
export type Inspector = 'style' | 'layout' | 'extra' | 'page'
export type Flag = 'italic' | 'underline' | 'strike'
export interface Format {
  face: number
  size: number
  weight: number
  line: number
  align: string
  tracking: number
  indent: number
  color: string
  italic: boolean
  underline: boolean
  strike: boolean
  drop: boolean
}

export function format(title: boolean, type: number): Format {
  return {
    face: type === 5 || (type === 0 && title) ? 1 : 0, size: title ? 32 : 12,
    weight: title ? 700 : 400, align: 'left', line: title ? 1.32 : 1.8,
    indent: 0, tracking: 0, color: title ? '#182330' : '#282d33',
    italic: false, underline: false, strike: false, drop: false,
  }
}

export function createSheet(index: number) {
  const preset = templates[index]!
  return {
    index, image: preset.image, title: preset.title, body: preset.body, margin: 9, paper: '#ffffff', landscape: false,
    format: { title: format(true,index), body: format(false,index) },
  }
}

export type Sheet = ReturnType<typeof createSheet>

/** Only store text and style primitives. Never serialize HTML or copy image buffers into history. */
export function notebook() {
  let sheet = createSheet(0)
  const undo: Sheet[] = []
  const redo: Sheet[] = []
  let at = 0
  let kind = ''
  function change(edit: (doc: Sheet) => void, group = '') {
    const now = performance.now()
    if (!group || group !== kind || now - at > 720) {
      undo.push({ ...sheet, format: { title: { ...sheet.format.title }, body: { ...sheet.format.body } } })
      if (undo.length > 48) undo.shift()
    }
    redo.length = 0
    at = now
    kind = group
    edit(sheet)
  }
  function move(forward: boolean) {
    const next = (forward ? redo : undo).pop()
    if (!next) return
    ;(forward ? undo : redo).push(sheet)
    sheet = next
    kind = ''
  }
  return {
    change, move, read: () => sheet, canUndo: () => !!undo.length, canRedo: () => !!redo.length,
    tab: 'style' as Inspector, target: 'body' as Block, zoom: 0, inspector: true, count: true,
  }
}
export type Notebook = ReturnType<typeof notebook>

export function paintText(block: HTMLElement, f: Format) {
  const decorations = [f.underline && 'underline',f.strike && 'line-through'].filter(Boolean)
  Object.assign(block.style, {
    fontFamily: faces[f.face]![1], fontWeight: String(f.weight), textAlign: f.align, color: f.color,
    fontSize: 'calc(var(--doc-pt) * ' + f.size + ')', lineHeight: String(f.line),
    fontStyle: f.italic ? 'italic' : 'normal', textDecoration: decorations.join(' ') || 'none',
    letterSpacing: f.tracking + 'em', textIndent: f.indent + 'em',
  })
  block.toggleAttribute('data-drop',f.drop)
}
