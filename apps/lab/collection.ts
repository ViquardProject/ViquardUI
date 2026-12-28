import { authored } from './copy-edit.js'
import { collectionCopy } from './collection-copy.js'
import { collectionMarkup,bindCollection, type CollectionOptions } from '../../packages/components/collection.js'
import { artwork } from './studio-parts.js'
import type { Demo } from './types.js'

function sample(id:number,title:string,name:string,options:CollectionOptions,wide=false):Demo {
  return {id:'C'+id,title,name,wide,...authored(options,collectionCopy[options.kind],collectionMarkup),mount(root,signal){
    bindCollection(root,signal,options.kind==='compare'?{afterImage:artwork('coast')}: {})
  }}
}
export const collection = [
  sample(62,'可折叠侧栏','Navigation Rail',{kind:'sidebar',items:[
    {label:'收件箱',note:'海岸日记'},
    {label:'星标',note:'清晨的海风'},
    {label:'归档',note:'旅行手册'},
  ]},true),
  sample(63,'通知徽标','Badge',{kind:'badge',count:3}),
  sample(64,'时间线','Timeline',{kind:'timeline',items:[
    {label:'已下单',note:'09:15　已确认'},{label:'运输中',note:'11:40　离开分拣中心'},{label:'已送达',note:'16:30　存放在前台'},
  ]}),
  sample(65,'树形选择','Tree Select',{kind:'tree',items:[
    {label:'设计',note:'界面素材|图标'},{label:'开发',note:'示例代码|发布记录'},
  ]}),
  sample(66,'对话输入','Message Composer',{kind:'composer',initial:'周末去海边吗？',placeholder:'写消息'}),
  sample(67,'旋钮','Rotary Dial',{kind:'dial',label:'混响强度',value:65}),
  sample(68,'趋势图','Interactive Chart',{kind:'chart',label:'本周步数',values:[4860,7200,6590,8300,6240,8820,9630],labels:['周一','周二','周三','周四','周五','周六','周日']}),
  sample(69,'倒计时','Countdown',{kind:'timer',seconds:60}),
  sample(70,'代码块','Code Block',{kind:'code',language:'CSS',text:'.surface {\n  border-radius: 24px;\n  isolation: isolate;\n}'}),
  sample(71,'图片对比','Image Comparison',{kind:'compare',before:'黑白',after:'原色'}),
  sample(72,'操作引导','Guided Tour',{kind:'tour',items:[
    {label:'收集',note:'存入喜欢的照片'},{label:'整理',note:'用标签分类'},{label:'分享',note:'邀请朋友一起看'},
  ]}),
]
