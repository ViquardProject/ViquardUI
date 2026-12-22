import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const read = (...args) => JSON.parse(readFileSync(join(...args)))
const phase = { 0: '按下', 1: '移动', 3: '松手', rest: '初始', down: '按下', press: '按下', move: '移动', up: '松手' }
const titles = {
  9: ['标签页', 'UISegmentedControl', '轻点中间一项，观察选区经过文字时的放大和松手后的回落。'],
  10: ['栏目导航 · 滚动收起', 'UITabBarController', '在四个栏目下滚动列表，保留当前选择。'],
  11: ['顶栏与面包屑', 'UINavigationController', '大标题随滚动隐去。网页另外提供返回键和可操作的路径。'],
  12: ['工具栏', 'UIToolbar', '编辑、分享和更多各用一个独立的玻璃底。网页还有可编辑的名称。'],
  13: ['侧栏与抽屉', 'UINavigationController', '手机从详情返回分类列表。宽屏网页使用常驻侧栏。'],
  14: ['折叠目录', 'UITableView', '原生向下插入两行。网页还允许折叠、选择和键盘切换。'],
  15: ['搜索栏', 'UISearchBar', '聚焦搜索框后显示取消按钮。网页没有模拟系统键盘。'],
  16: ['迷你播放器', 'UITabBarController · UITabAccessory', '手机向上滚动，切换为单个栏目图标和播放控制。点曲名可调进度。'],
  17: ['列表与详情', 'UINavigationController', '打开松林，观察前后页面的相对位移和顶部返回键。'],
  18: ['滚动边缘', 'UITableView', '表头保持可读，首行从下面经过。两端的表头布局有差异。'],
  19: ['级联菜单', 'UIMenu', '观察按钮变为两行菜单时的轮廓。画廊内还可以进入子菜单。'],
  20: ['信息浮层', 'UIPopoverPresentationController', '查看浮层与按钮的锚点和出现过程。原生示例的内容由标签排版。'],
  21: ['悬停提示', 'UIPopoverPresentationController', 'UIKit 用紧凑弹出框模拟提示。网页使用指针悬停或键盘聚焦。'],
  22: ['确认对话框', 'UIAlertController', '观察边缘、遮罩和破坏性操作的颜色。'],
  23: ['城市选择器', 'UISheetPresentationController', '此处是手机触屏布局。电脑上选择器在按钮旁打开。']
}
const map = {
  controls: { slider:4,swipe:4,range:5,segment:8,tap:8,dock:10,route:10,across:10 },
  dark: { zero:4,full:4,group:5,tap:9,tab:9,on:3,off:3,dock:10 }
}
const names = {
  controls: ['音量 · 右拖','音量 · 反向','双端范围','分段选择 · 拖动','分段选择 · 轻点','栏目导航 · 拖动','栏目导航 · 轻点','栏目导航 · 跨项'],
  dark: ['音量 · 最小值','音量 · 最大值','双端范围','标签页 · 轻点','标签页 · 拖动','开关 · 开','开关 · 关','栏目导航'],
  volume: ['轨道右侧','轨道左侧','长按轨道','轻点把手','长按把手','从轨道起拖','轨道端点','同组滑块'],
  switch: ['快速打开','快速关闭','慢速拖动','短按快拖','拖动 10 pt','拖动 15 pt','停留后释放','轻点']
}
const nativeTypes = { 3:'UISwitch',4:'UISlider',5:'UISlider',8:'UISegmentedControl',9:'UISegmentedControl',10:'UITabBarController' }
const code = n => 'C' + String(n).padStart(2, '0')

function navigation(root, group) {
  return read(root,group,'studies.json').map(({n,frames,events,up}) => {
    const [title, kind, note] = titles[n]
    const id = code(n)
    return { group, id, key:String(n), slug: id, title, kind, note, events, up,
      frames:frames.map(f=>[f.id,f.ms,phase[f.phase],f.ms]) }
  })
}

function actions(root, group) {
  return Object.entries(read(root,group,'cases.json')).map(([key,c], i) => {
    const n = map[group]?.[key] ?? (group==='switch'?3:key==='group'?5:4)
    const title = names[group][i]
    const note = {
      3:'比较接触、横向形变和松手。观察底轨换色及弧边阴影。',
      4:group==='volume'?'查看按住和松开时把手是否抬起、音量是否变化。静止部分可能仅录到触点标记帧。':'观察把手相对轨道的位移和收尾。',
      5:'参照物是单把手 UISlider。网页在同一条轨道上还提供另一个端点。',
      8:'观察弧面经过文字时的形变。',
      9:'原生分段控件作为标签选择器的运动参考。',
      10:'观察选中图标的放大、边缘折射和释放后的回位。'
    }[n]
    assert(title && c.events.length >= 2)
    return { group, id:code(n), key, slug:group+'-'+key, title, kind:nativeTypes[n], note, events:c.events,
      frames:c.samples.map(f=>[f.id,f.refMs-c.samples[0].refMs,phase[f.stage],f.ms]) }
  })
}

function fields(root, group) {
  const entries = read(root,group,'timeline.json')
  return entries.filter(x => group !== 'fields' || x.id !== 'C33').map(c => ({
    group, id:c.id, key:c.id, slug: group.startsWith('page/')?group.replace('/','-'):c.id,
    title:c.title, kind:c.kind, note:c.note, events:c.trace,
    frames:c.frames.map(f=>[f.index,f.t,phase[f.phase],f.webMs])
  }))
}

export function sources(root) {
  const extra = ['drag','long-drag','hold','dark','dark-drag','near','short'].flatMap(name => fields(root,'page/'+name))
  const labels = ['短点远端','横向擦动','按住再拖','按住后松开','深色短点','深色擦动','点相邻页','短按右侧']
  const pages = [...fields(root,'page'), ...extra].map((c,i)=>({...c,title:'分页 · '+labels[i]}))
  const data = [
    ...navigation(root,'nav'),...navigation(root,'minimize'),...pages,...fields(root,'fields'),
    ...read(root,'dismiss','studies.json'),
    ...['appkit','nested'].flatMap(group => existsSync(join(root,group,'studies.json')) ? read(root,group,'studies.json') : []),
    ...['controls','switch','dark','volume'].flatMap(g=>actions(root,g))
  ]
  const sorted = data.sort((a,b)=>a.id.localeCompare(b.id))
  assert.equal(new Set(data.map(c=>c.id)).size,36)
  assert.equal(new Set(data.map(c=>c.slug)).size,data.length)
  for (const item of sorted) {
    const info = read(root,item.group.split('/')[0],'platform.json')
    if(item.group==='appkit') assert(info.runtime==='27.2' && info.sdk==='macosx27.3')
    else assert(info.runtime==='27.3')
    assert(!info.legacyDesign && !info.reduceMotion && !info.reduceTransparency && !info.increaseContrast)
    assert(item.frames.length > 1 && item.frames.every(([id,ms,name,clock])=>Number.isInteger(id) && Number.isFinite(ms) && name && Number.isFinite(clock)))
  }
  return sorted
}
