import { authored } from './copy-edit.js'
import { surfaceCopy, fileFeedback } from './surfaces-copy.js'
import { coast, folds, pathMap, pier, beacon, estuary, nightPort, sail } from './surfaces-art.js'
import { bindSurface, surfaceMarkup, type SurfaceOptions, type SurfaceKind, type SurfaceChange } from '../../packages/components/surfaces.js'
import type { Demo } from './types.js'

type Sample = [number, string, string, SurfaceOptions]

const layers: Sample[] = [
  [50,'可拖动底部面板','Bottom Sheet',{
    kind:'sheet',label:'海岸步道',description:'4.2 公里 · 6 站',
    items:[
      {label:'白帆码头',detail:'起点 · 08:20',icon:'route',image:pathMap},
      {label:'临海栈道',detail:'0.7 公里'},
      {label:'风车岭',detail:'1.2 公里'},
      {label:'白鹭岩',detail:'2.3 公里'},
      {label:'灯塔观景台',detail:'3.4 公里'},
      {label:'海角公园',detail:'终点 · 4.2 公里',icon:'star'}
    ]
  }],
  [51,'操作表','Action Sheet',{
    kind:'actions',label:'海岸日记',
    items:[
      {label:'收藏',icon:'star',value:'star'},
      {label:'复制',icon:'copy',value:'copy'},
      {label:'归档',icon:'folder',value:'archive'}
    ]
  }],
  [52,'命令面板','Command Palette',{
    kind:'commands',label:'查找命令',description:'相册命令',
    items:[
      {label:'新建相册',icon:'plus',value:'new'},
      {label:'收藏',icon:'heart',value:'star'},
      {label:'重命名',icon:'edit',value:'rename'},
      {label:'重置相册',icon:'photo',value:'reset'}
    ]
  }],
  [53,'分享面板','Share Sheet',{
    kind:'share',label:'周末散步',items:[{label:'海岸',image:pier,alt:'白帆码头两侧的橙色小艇'}],
    shareText:'周六 09:00 白帆码头见。'
  }],
  [54,'通知中心','Notification Center',{
    kind:'notifications',label:'通知',
    items:[
      {label:'林澈分享了相册',detail:'「山海之间」新增 12 张照片。',icon:'photo'},
      {label:'明早的集合地点',detail:'09:00 在码头南侧入口见。',icon:'pin'},
      {label:'行程提醒已更新',detail:'提前 30 分钟提醒。',icon:'time'}
    ]
  }],
  [55,'多步向导','Step Wizard',{
    kind:'wizard',label:'安排旅程',
    items:[
      {label:'选择路线',choices:['海岸线','山间小径']},
      {label:'出发时间',choices:['日出','午后','日落']},
      {label:'同行人数',choices:['独行','双人','多人']}
    ]
  }]
]

const navigation: Sample[] = [
  [56,'轮播','Carousel',{
    kind:'carousel',label:'海岸光影',
    items:[
      {label:'晨曦',image:beacon,alt:'红白灯塔和远处刚升起的太阳'},
      {label:'晴湾',alt:'晴空下驶出海湾的帆船'},
      {label:'晚霞',image:estuary,alt:'三只鸟掠过橘红色的浅滩'}
    ]
  }],
  [57,'悬浮快捷按钮','Speed Dial',{
    kind:'dial',label:'照片快捷操作',
    items:[
      {label:'收藏',icon:'heart',image:nightPort,alt:'月光下的码头与岸边灯火'},
      {label:'标记',icon:'save'},
      {label:'置顶',icon:'pin'}
    ]
  }],
  [58,'浮动工具坞','Floating Dock',{
    kind:'dock',label:'浏览资料库',
    items:[
      {label:'照片',detail:'24 项',icon:'photo'},
      {label:'地点',detail:'白帆码头 · 风车岭',icon:'pin'},
      {label:'成员',detail:'林澈 · 言希 · 阿青',icon:'person'},
      {label:'收藏',detail:'6 项',icon:'heart'}
    ]
  }],
  [59,'图片预览','Image Viewer',{
    kind:'viewer',label:'晴湾',items:[{label:'晴湾',alt:'远山与海湾间的一艘白帆船',image:sail}]
  }],
  [60,'手风琴','Accordion',{
    kind:'accordion',label:'步道指南',
    items:[
      {label:'如何到达',detail:'从白帆码头南侧，沿蓝色路标步行。',icon:'map'},
      {label:'建议时段',detail:'日出后出发，预留两小时。',icon:'time'},
      {label:'随行物品',detail:'带上饮用水、防晒帽和轻便雨衣。',icon:'save'}
    ]
  }],
  [61,'侧边检查器','Inspector',{kind:'inspector',label:'晨光涟漪',items:[{label:'晨光涟漪',image:folds}]}]
]

function files(root:HTMLElement,signal:AbortSignal,kind:string) {
  const report=root.querySelector('output')!
  const docs=kind==='actions'
  const text=fileFeedback(root)
  const toggleLabel=(value:string,key:string)=>{
    const caption=root.querySelector(`[data-pick][data-value="${value}"] strong`)
    const label=caption?.textContent??''
    return (on:boolean)=>{ if(caption)caption.textContent=on?text(key,{label})||label:label }
  }
  const favorite=toggleLabel('star','unstar'), archive=toggleLabel('archive','restore')
  const title=document.createElement('small')
  if(docs) {
    root.querySelector('[data-open] strong')!.after(title)
  }
  let star=false, archived=false, copies=1, albums=1, name=text('initial')
  const input=document.createElement('input')
  input.type='text'
  input.maxLength=24
  input.hidden=true
  input.setAttribute('aria-label',text('renameField'))
  input.className='vq-sf-rename'
  const show=()=>{
    favorite(star)
    archive(archived)
    if(docs) title.textContent=text(star?'starred':'docs',{count:copies})
    report.value=docs ? text(archived?'archived':'library') : star?text('starred',{name}):name
    input.hidden=true
  }
  show()
  if(!docs) {
    report.after(input)
    input.addEventListener('blur',()=>{ name=input.value.trim()||name; show() },{signal})
    input.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.isComposing) { name=input.value.trim()||name; show() }
      if(e.key==='Escape') { input.value=name; show() }
      if(input.hidden) root.querySelector<HTMLElement>('[data-open]')!.focus()
    },{signal})
  }
  const modal=root.querySelector('dialog')!
  root.addEventListener('vq-surface-change',e=>{
    const action=(e as CustomEvent<SurfaceChange>).detail.value
    if(action==='star') star=!star
    if(action==='copy') copies++
    if(action==='archive') archived=!archived
    if(action==='reset') { star=false; albums=1; name=text('initial') }
    if(action==='new') { star=false; name=text('created',{count:++albums}) }
    show()
    if(action==='rename') modal.addEventListener('close',()=>{
      input.hidden=false
      input.value=name
      input.focus()
      input.select()
    },{signal,once:true})
  },{signal})
}

const samples = [...layers, ...navigation]
export const surfaceOptions = Object.fromEntries(samples.map(([, , , options]) =>
  [options.kind, options])) as Record<SurfaceKind, SurfaceOptions>

// Keep the gallery's artwork out of the reusable dock and its editable data.
// Move the original nodes so the toolbar keeps its roving focus and hit areas.
function dockScene(root:HTMLElement) {
  const toolbar=root.querySelector('[data-vq-surface=dock] > [role=toolbar]')
  if(!toolbar)return
  const pages=root.querySelector('[data-pages]')!
  const scene=document.createElement('div')
  scene.className='vq-sf-postcard lab-dock-coast'
  const image=document.createElement('img')
  image.className='vq-sf-art'
  image.alt=''
  image.draggable=false
  pages.before(scene)
  scene.append(image,pages,toolbar)
  image.src=coast
}

export const surfaces:Demo[]=samples.map(([id,title,name,options])=>({
  id:'C'+id,title,name,...authored(options,surfaceCopy[options.kind],surfaceMarkup),
  mount(root,signal) {
    if(options.kind==='dock') dockScene(root)
    bindSurface(root,signal)
    if(options.kind==='commands'||options.kind==='actions') files(root,signal,options.kind)
  }
}))
