import { bindDescriptions, descriptionsMarkup } from '../../packages/components/data.js'
import { recipe, type Recipe } from './recipe.js'
import type { Demo } from './types.js'

const messages = {
  copy: '复制{label}', copied: '已复制{label}', failed: '复制失败，请手动复制',
  expand: '更多信息', collapse: '收起详情',
}

const defaults = {
  title: '潮汐摄影展', code: 'VQ-6028', time: '6 月 28 日 14:30',
  venue: '海岸艺术馆 · 二层', guests: '2 人', expanded: false,
}

function render({ title, code, time, venue, guests, expanded }: typeof defaults) {
  return descriptionsMarkup({
    title, expanded,
    items: [
      { label:'预约编号', value:code, copyable:true },
      { label:'入场时间', value:time },
    ],
    secondary: [
      { label:'展馆', value:venue, copyable:true },
      { label:'参观人数', value:guests },
    ],
  },messages)
}

export const descriptions: Demo = {
  id:'C78', title:'详情列表', name:'Descriptions', wide:true,
  html:render(defaults), mount:bindDescriptions,
}

export const descriptionsRecipe: Recipe = recipe(
  '复制预约编号，展开更多信息查看展馆和参观人数。缩窄预览区，详情会自动排成一列。',
  defaults,
  {
    title:'详情列表的标题。', code:'可复制的预约编号。', time:'门票对应的入场日期和时间。',
    venue:'展开后显示的展馆位置，可单独复制。', guests:'预约参观人数。', expanded:'是否默认展开更多信息。',
  },
  (root, config) => { root.innerHTML = render(config) }
)
