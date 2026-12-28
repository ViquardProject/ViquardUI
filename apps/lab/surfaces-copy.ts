import type { SurfaceKind } from '../../packages/components/surfaces.js'

// Each instance receives just its own copy. Variables are filled by the component.
const close = '关闭'
const count = '{index} / {total}'
const separator = ' · '
export const surfaceCopy = {
  sheet: { close, handle:'切换面板高度', expand:'展开', collapse:'收起' },
  actions: { open:'打开{label}操作表', cancel:'取消', docs:'文稿 · {count} 份', starred:'收藏 · {count} 份',
    archived:'已归档', library:'在资料库中', unstar:'取消{label}', restore:'移回资料库' },
  commands: { close, open:'打开{label}面板', shortcut:'K', search:'查找命令', placeholder:'搜索', empty:'无匹配命令',
    clear:'清空搜索', control:'Ctrl', initial:'海岸日记', renameField:'相册新名称', created:'新相册 {count}',
    starred:'已收藏 · {name}', unstar:'取消{label}' },
  share: { close, title:'分享', open:'分享', content:'分享内容', copy:'复制', download:'存为文本',
    copied:'已复制', select:'已选中，请手动复制', downloaded:'已请求下载' },
  notifications: { unread:'未读', all:'全部已读' },
  wizard: { count, separator, done:'已完成', check:count, previous:'上一步', next:'下一步', finish:'完成', restart:'重新开始' },
  carousel: { count, role:'轮播', previous:'上一张', next:'下一张' },
  dial: { separator },
  dock: {},
  viewer: { close, open:'放大图片「{label}」', viewport:'方向键平移，加减键缩放', zoom:'缩放控制', out:'缩小',
    in:'放大', fit:'还原', percent:'{value}%' },
  accordion: {},
  inspector: { close, title:'侧边检查器', name:'图片标题', radius:'圆角', saturation:'饱和度', radiusUnit:' px',
    saturationUnit:'%', entry:'数值', reset:'还原', apply:'应用' }
} satisfies Record<SurfaceKind,Readonly<Record<string,string>>>

// Read the edited instance, including feedback that appears only after an action.
export function fileFeedback(root:HTMLElement) {
  const host=root.querySelector<HTMLElement>('[data-vq-surface]')
  const copy:Record<string,string>=JSON.parse(host?.dataset.vqCopy||'{}')
  return (key:string,vars:Record<string,string|number>={})=>{
    const pattern=copy[key]
    return typeof pattern==='string'?pattern.replace(/\{(count|name|label)\}/g,(_,key:string)=>String(vars[key]??'')):''
  }
}
