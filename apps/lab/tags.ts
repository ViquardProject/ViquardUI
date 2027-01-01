import { bindTags, tagsMarkup } from '../../packages/components/data.js'
import { recipe } from './recipe.js'
import type { Demo } from './types.js'

const messages = { remove:'移除 {label}', more:'另有 {count} 项', less:'收起', undo:'撤销移除',
  removed:'已移除 {label}', restored:'已恢复 {label}' }

const defaults = {
  labels:['人像','街拍','建筑','黑白','日出','风光'],
  statuses:['已发布','审核中','需修改'], limit:3, removable:true, selectable:true
}

function render(config:typeof defaults) {
  const { labels, statuses, limit, removable, selectable } = config
  const tones = ['success','warning','error','info'] as const
  const fixed = tagsMarkup({
    label:'发布状态', items:statuses.map((label,i)=>({label, tone:tones[i%tones.length]!})),
  },messages)
  const filters = tagsMarkup({
    label:'作品标签', limit, items:labels.map((label,i)=>({
      label, removable, ...(selectable ? {selected:i===0} : {}),
    })),
  },messages)
  return '<div class="vq-stack lab-tags">' + fixed + filters + '</div>'
}

export const tags:Demo = {
  id:'C75', title:'标签', name:'Tag', html:render(defaults),
  mount(root,signal) {
    for (const group of root.querySelectorAll<HTMLElement>('.vq-tags')) {
      if (group.querySelector('button')) bindTags(group,signal)
    }
  }
}

export const tagsRecipe = recipe('状态标签用于说明，作品标签可多选。点加号展开更多，删除后可依次撤销。',defaults,{
  labels:'作品标签的文字。', statuses:'按成功、警告、错误和信息循环显示的状态文字。',
  limit:'收起时最多显示几个作品标签。窄容器会进一步收纳。',
  removable:'允许点关闭按钮或按 Delete、退格键移除。', selectable:'是否允许点标签文字切换选择。',
},(root,config)=>{
  if (!Number.isInteger(config.limit) || config.limit < 1 || config.limit > 64) throw new Error('limit 请填 1 到 64 之间的整数')
  root.innerHTML = render(config)
})
