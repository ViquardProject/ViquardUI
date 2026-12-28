// Treat the style editor as a small set of local rules, not a document stylesheet.
// Scope every selector individually, and only accept presentation properties.
const properties = /^(?:background(?:-color)?|color|border(?:-(?:color|radius|style|width))?|box-shadow|text-shadow|text-align|font-(?:size|weight|style)|letter-spacing|line-height|opacity|(?:row-|column-)?gap|(?:min-|max-)?(?:width|height)|padding(?:-inline|-block)?|margin(?:-inline|-block)?)$/
const colors = /^--vq-(?:ink|muted|accent|on-accent|switch-on|dock-ink|soft|surface|rest|wash|panel|line)$/
const selector = /^(?:[.#]?[\w-]+|\*)(?:(?:[ .#>]+[\w-]+)|::?(?:before|after|hover|active|disabled|focus))*$/

function declaration(input: string) {
  const split = input.indexOf(':')
  if (split < 1) throw new Error('属性名和值之间需要英文冒号')
  const name = input.slice(0, split).trim()
  const value = input.slice(split + 1).trim()
  if (!properties.test(name) && !colors.test(name)) throw new Error('预览里不支持属性 ' + name)
  // Keep URLs, imports, nested rules and escaped function names out of the page.
  const functions = value.match(/[\w-]+\s*\(/g) ?? []
  if (!/^[\w#.,%()+ /-]+$/.test(value) || functions.some(fn => !/^(?:rgba?|hsla?|var|calc|clamp|min|max|linear-gradient|radial-gradient)\($/.test(fn))
    || !CSS.supports(colors.test(name) ? 'color' : name, value)) throw new Error('请检查 ' + name + ' 的值')
  return name + ':' + value
}

export function scopedStyles(source: string) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').trim()
  const rule = /([^{}]+)\{([^{}]*)\}\s*/gy
  const rules = []
  while (rule.lastIndex < text.length) {
    const match = rule.exec(text)
    if (!match) throw new Error('请检查 CSS 的大括号是否成对')
    const targets = match[1]!.split(',').map(item => {
      const name = item.trim()
      if (!selector.test(name)) throw new Error('请使用简单的类名或标签选择器')
      const scoped = /^\.lab-stage\b/.test(name) ? name : '.lab-stage ' + name
      if (!CSS.supports('selector(' + scoped + ')')) throw new Error('请检查选择器 ' + name)
      return '#lab-workbench #lab-example ' + scoped
    })
    const declarations = match[2]!.split(';').map(s => s.trim()).filter(Boolean).map(declaration)
    rules.push(targets.join(',') + '{' + declarations.join(';') + '}')
  }
  return rules.join('\n')
}

export function initialStyles(id: string) {
  if (id === 'C01') return `.vq-actions {
  gap: 18px;
}

.vq-primary {
  --vq-accent: #007aff;
  padding-inline: 24px;
}`
  const color = id === 'C03' ? '--vq-switch-on: #34c759' : id === 'C10' ? '--vq-dock-ink: #007aff' : '--vq-accent: #007aff'
  return `.lab-stage {
  ${color};
  font-size: 16px;
  color: var(--vq-ink);
}`
}

export function codeView(field: HTMLTextAreaElement, lines: HTMLElement, mirror: HTMLElement, signal: AbortSignal) {
  const align = () => {
    lines.scrollTop = mirror.scrollTop = field.scrollTop
    mirror.scrollLeft = field.scrollLeft
  }
  field.addEventListener('scroll', align, { signal })
  return () => {
    const text = field.value
    const count = text.split('\n').length
    lines.textContent = Array.from({length:count}, (_,i) => i + 1).join('\n')
    const pattern = /("(?:[^"\\\n]|\\.)*"|[.\w#-]+(?=\s*[:{])|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:px|rem|%|em)?|#[a-fA-F0-9]+)/g
    const content = document.createDocumentFragment()
    let start = 0
    for (const match of text.matchAll(pattern)) {
      if (match.index > start) content.append(text.slice(start, match.index))
      const token = document.createElement('span')
      token.textContent = match[0]
      start = match.index + match[0].length
      token.className = /^\s*[:{]/.test(text.slice(start)) ? 'code-key' : /^["#]/.test(match[0]) ? 'code-value' : 'code-number'
      content.append(token)
    }
    content.append(text.slice(start) + '\n')
    mirror.replaceChildren(content)
    align()
  }
}

// Recipes have a flat shape. Select text inside its quotes and other values as a whole.
export function selectValue(field: HTMLTextAreaElement, name: string) {
  field.focus()
  const key = new RegExp('"' + name + '"\\s*:\\s*').exec(field.value)
  if (!key) return
  const start = key.index + key[0].length
  const value = /^(?:"(?:[^"\\]|\\.)*"|\[(?:[^"\]]|"(?:[^"\\]|\\.)*")*\]|[^,}\s]+)/.exec(field.value.slice(start))?.[0] ?? ''
  const quotes = value.startsWith('"') && value.endsWith('"') && value.length > 1 ? 1 : 0
  field.setSelectionRange(start + quotes, start + value.length - quotes)
  const line = field.value.slice(0, start).split('\n').length
  field.scrollTop = line * parseFloat(getComputedStyle(field).lineHeight) - field.clientHeight / 2
}

export function parseOptions(source: string): unknown {
  try {
    return JSON.parse(source)
  } catch (err) {
    const position = err instanceof Error && /position (\d+)/.exec(err.message)
    const line = position ? '第 ' + source.slice(0, Number(position[1])).split('\n').length + ' 行附近' : ''
    throw new Error('JSON ' + line + '有误，请检查双引号、逗号和括号')
  }
}
