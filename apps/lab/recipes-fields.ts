import { fieldMarkup } from '../../packages/components/fields.js'
import { fieldCopy } from './fields-copy.js'
import { fieldDefaults as source, fields as demos, type FieldConfig } from './fields.js'
import { recipe, type Recipe } from './recipe.js'

// Recreate the public markup with the same form key and copy as the gallery.
// Only the example settings are read here, never a live password or code.
function render(root: HTMLElement, id: keyof typeof source, setup: FieldConfig, copy: Record<string, string> = {}) {
  const label = demos.find(demo => demo.id === id)!.title
  root.innerHTML = fieldMarkup({ ...setup, name: id, label }, { ...fieldCopy[setup.kind], ...copy })
}

function distinct(items: string[], name: string) {
  if (new Set(items).size !== items.length) throw new Error(name + ' 里有重复项')
}

function choices(id: 'C43' | 'C45', description: string, selectedTip: string) {
  const { kind, items, selected } = source[id]
  return recipe(description, { items, selected },
    { items: '按显示顺序填写选项，每项只写一次。', selected: selectedTip },
    (root, { items, selected }) => {
      distinct(items, 'items')
      distinct(selected, 'selected')
      if (selected.some(item => !items.includes(item))) throw new Error('请从 items 里挑选 selected 的值')
      render(root, id, { kind, items, selected })
    }, ['selected'])
}

const { tags, limit } = source.C39
const { colors, value } = source.C41
const { amount, units } = source.C44
const { days } = source.C46
const { members } = source.C47
const { 浙江省: { 杭州市: districts, ...cities }, ...regions } = source.C48.regions
const password = fieldCopy.password

export const fields: Record<string, Recipe> = {
  C38: recipe(
    '试着粘贴一串数字，填满后就能看到完成提示。',
    { length: 6, complete: fieldCopy.code.complete! },
    { length: '验证码的位数，可以填 4、5 或 6。', complete: '填满所有格子后显示的文字。' },
    (root, { length, complete }) => {
      if (length !== 4 && length !== 5 && length !== 6) throw new Error('length 只能填 4、5 或 6')
      render(root, 'C38', { kind: 'code', length }, { complete })
    }),
  C39: recipe(
    '用逗号或换行分隔多个标签。点标签文字即可改名，按 Esc 取消。',
    { tags, limit },
    { tags: '预先放入的标签，留空可以写 []。', limit: '最多能放几个标签，至少填 1。' },
    (root, { tags, limit }) => {
      distinct(tags.map(tag => tag.trim().normalize()), 'tags')
      if (tags.some(tag => Array.from(tag).length > 36)) throw new Error('每个标签最多 36 个字')
      if (!Number.isInteger(limit) || limit < 1) throw new Error('limit 请填正整数')
      if (tags.length > limit) throw new Error('初始标签数量超过了 limit')
      render(root, 'C39', { kind: 'tags', tags, limit })
    }, ['tags']),
  C40: recipe(
    '点星星打分，也可以用左右方向键改分数。',
    { rating: source.C40.rating },
    { rating: '初始星数，填 0 到 5 的整数。0 表示还没评分。' },
    (root, { rating }) => {
      if (!Number.isInteger(rating) || rating < 0 || rating > 5) throw new Error('rating 请填 0 到 5 的整数')
      render(root, 'C40', { kind: 'rating', rating })
    }),
  C41: recipe(
    '点选或滑过常用色，展开“调色”调整色相、饱和度和亮度，也可以直接输入 HEX 色值。',
    { colors, value },
    { colors: '常用色列表，每个色值写成 #RRGGBB。', value: '初始颜色，也可以用列表以外的颜色。' },
    (root, { colors, value }) => {
      distinct(colors.map(color => color.toLowerCase()), 'colors')
      if (![...colors, value].every(color => /^#[0-9a-f]{6}$/i.test(color))) throw new Error('色值请写成 #1685FF 这样的格式')
      render(root, 'C41', { kind: 'color', colors, value })
    }),
  C42: recipe(
    '上下拖动小时或分钟，松手后时间会停在中间一行。',
    { time: source.C42.time, step: Number(source.C42.step) },
    { time: '初始时间，用 24 小时制，比如 17:30。', step: '分钟每次走几格，可填 1、5、10、15 或 30。' },
    (root, { time, step }) => {
      if (step !== 1 && step !== 5 && step !== 10 && step !== 15 && step !== 30) {
        throw new Error('step 只能填 1、5、10、15 或 30')
      }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || Number(time.slice(-2)) % step) {
        throw new Error('时间请写成 09:30 的格式，分钟需要是 step 的整数倍')
      }
      render(root, 'C42', { kind: 'time', time, step })
    }),
  C43: choices('C43', '点选几种文件类型，再点清除就能取消全部筛选。', '默认选中的类型，写 [] 表示不限。'),
  C44: recipe(
    '输入一段距离，换个单位看看数值如何变化。',
    { amount, units: units.map(unit => unit.label) },
    { amount: '起始距离，按第一个单位计算，不能小于 0。', units: '依次填写千米、米和英里的显示名称。' },
    (root, { amount, units: labels }) => {
      if (labels.length !== units.length) throw new Error('请依次填写 3 个单位名称')
      distinct(labels, 'units')
      if (!Number.isFinite(amount * units[0]!.factor)) throw new Error('距离过大，请减小 amount')
      if (amount < source.C44.min) throw new Error('距离不能小于 0')
      render(root, 'C44', { kind: 'unit', amount, min: source.C44.min,
        units: units.map(({ factor }, i) => ({ factor, label: labels[i]! })) })
    }),
  C45: choices('C45', '点一项就能把它移到另一边。点列头的箭头可以一次移动整列。', '右边已经选好的项目，写 [] 可以全部留在左边。'),
  C46: recipe(
    '切换日期看看还有哪些时段可约。灰色的时段已经约满。',
    { days: days.map(item => item.day), times: days[0]!.times },
    { days: '按顺序填写日期名称。', times: '每天提供的时段，已约满的时间会保留灰色。' },
    (root, { days: names, times }) => {
      distinct(names, 'days')
      distinct(times, 'times')
      const schedule = names.map((day, i) => ({
        day, times, unavailable: days[i]?.unavailable.filter(time => times.includes(time)) ?? [],
      }))
      render(root, 'C46', { kind: 'slots', days: schedule })
    }),
  C47: recipe(
    '点头像查看成员和分工，也可以用两边的箭头切换。',
    { names: members.map(member => member.name), roles: members.map(member => member.role) },
    { names: '成员姓名，按头像的排列顺序填写。', roles: '每位成员的分工，和姓名一一对应。' },
    (root, { names, roles }) => {
      distinct(names, 'names')
      if (names.length !== roles.length) throw new Error('每位成员都需要一项分工')
      render(root, 'C47', { kind: 'members', members: names.map((name, i) => ({ name, role: roles[i]! })) })
    }),
  C48: recipe(
    '从省份选到区县。换个城市，最后一列也会跟着更新。',
    { province: '浙江省', city: '杭州市', districts },
    { province: '第一个省份的名称。', city: '这个省份下第一个城市的名称。', districts: '这个城市的区县列表。' },
    (root, { province, city, districts }) => {
      distinct([province, ...Object.keys(regions)], '省份')
      distinct([city, ...Object.keys(cities)], '城市')
      distinct(districts, 'districts')
      render(root, 'C48', { kind: 'address', regions: { [province]: { [city]: districts, ...cities }, ...regions } })
    }),
  C49: recipe(
    '随手编几个字符试试强度条，请别输入真实密码。',
    { placeholder: password.placeholder!, levels: [password.level1!, password.level2!, password.level3!, password.level4!] },
    { placeholder: '输入前显示的提示。', levels: '从弱到强，依次写下四档提示。' },
    (root, { placeholder, levels }) => {
      if (levels.length !== 4) throw new Error('请填写四档强度提示')
      render(root, 'C49', { kind: 'password' }, {
        placeholder, level1: levels[0]!, level2: levels[1]!, level3: levels[2]!, level4: levels[3]!,
      })
    }),
}
