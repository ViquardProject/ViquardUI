/** A project contains editable examples, never host paths or executable code. */
type Cover = 'coast' | 'night' | 'sun'
export interface Theme {
  name: string
  cover: Cover
  accent: string
  radius: number
  intensity: number
  notifications: boolean
}

export type Result = { value: Theme; issue?: never } | { issue: string; value?: never }

function integer(value: unknown, max: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max
}

export function validate(source: string): Result {
  let parsed: unknown
  try { parsed = JSON.parse(source) }
  catch { return { issue: 'JSON 语法错误，请检查引号、逗号和括号' } }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') return { issue: '主题须为 JSON 对象' }
  const record = parsed as Record<string, unknown>
  const { name, cover, accent, radius, intensity, notifications } = record
  if (typeof name !== 'string' || !name.trim() || [...name].length > 24) return { issue: 'name 需为 1 至 24 个字符' }
  if (cover !== 'coast' && cover !== 'night' && cover !== 'sun') return { issue: 'cover 可选 coast、night 或 sun' }
  if (typeof accent !== 'string' || !/^#[\da-f]{6}$/i.test(accent)) return { issue: 'accent 需为六位十六进制颜色，例如 #007AFF' }
  if (typeof radius !== 'number' || !integer(radius,32)) return { issue: 'radius 需为 0 至 32 的整数' }
  if (typeof intensity !== 'number' || !integer(intensity,100)) return { issue: 'intensity 需为 0 至 100 的整数' }
  if (typeof notifications !== 'boolean') return { issue: 'notifications 需为 true 或 false' }
  const value: Theme = { name, cover, accent, radius, intensity, notifications }
  if (Object.keys(record).length !== Object.keys(value).length) return { issue: '请移除未定义的主题字段' }
  return { value }
}

export function encode(theme: Theme) { return JSON.stringify(theme, null, 2) }

function preset(file: string, folder: string, name: string, cover: Cover, accent: string, radius: number,
  intensity: number, notifications: boolean) {
  const theme = { name, cover, accent, radius, intensity, notifications }
  const initial = encode(theme)
  return { file, folder, theme, initial, draft: initial, cursor: 0 }
}

export function workspace() {
  const files = [
    preset('Coast.json','Themes','晴海','coast','#1684DA',18,68,true),
    preset('Nocturne.json','Themes','夜曲','night','#8B68F6',24,48,false),
    preset('Solstice.json','Themes','夏至','sun','#EB6228',12,75,true),
    preset('Midnight.json','Presets','午夜电台','night','#EC528E',8,33,false),
    preset('Lagoon.json','Presets','浅滩','coast','#0E9C93',26,90,true),
  ]
  const folders = Array.from(new Set(files.map(item => item.folder)))
  const paths = [0]
  let cursor = 0
  const retained = new Set([0])
  const status = { current: 0, nav: true, preview: true, console: false }
  const log: { id: number; issue?: string }[] = []
  function keep(id: number) { retained.add(id) }
  function show(id: number) {
    if (id === status.current) return
    paths.splice(++cursor,paths.length,id)
    if (cursor >= 64) { paths.shift(); cursor-- }
    status.current = id
  }
  function step(delta: number) {
    if (!files[paths[cursor+delta] ?? -1]) return
    cursor += delta
    status.current = paths[cursor]!
  }
  function close(id: number) {
    if (id === status.current && !Array.from(retained).some(n => n !== id)) return
    retained.delete(id)
    if (status.current === id) show([...retained].pop()!)
  }
  return { files, folders, status, retained, log, keep, show, step, close,
    canStep: (delta: number) => typeof paths[cursor+delta] === 'number' }
}
export type Project = ReturnType<typeof workspace>
