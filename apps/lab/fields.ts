import { authored } from './copy-edit.js'
import { bindSelectField } from '../../packages/components/data.js'
import { fieldMarkup, bindFields, type FieldOptions } from '../../packages/components/fields.js'
import { fieldCopy } from './fields-copy.js'
import type { Demo } from './types.js'

type WithoutLabel<T> = T extends FieldOptions ? Omit<T,'label'> : never
export type FieldConfig = WithoutLabel<FieldOptions>

const times=['09:00','10:30','13:00','14:30','16:00','17:30']
export const fieldDefaults = {
  C38: {kind:'code'},
  C39: {kind:'tags',tags:['灵感','已归档'],limit:6},
  C40: {kind:'rating',rating:4},
  C41: {
    kind:'color',colors:['#F85B79','#FF912E','#54B768','#1685FF','#7E62ED','#DB55BD'],value:'#1685FF'
  },
  C42: {kind:'time',time:'09:30',step:5},
  C43: {
    kind:'filters',items:['照片','视频','音频','文稿','链接','其他'],selected:['照片','视频']
  },
  C44: {
    kind:'unit',amount:2.5,min:0,units:[{label:'千米',factor:1000},{label:'米',factor:1},{label:'英里',factor:1609.344}]
  },
  C45: {
    kind:'transfer',items:['相册','文件','日历','备忘录','地图','邮件'],selected:['文件','地图','日历']
  },
  C46: {kind:'slots',days:[
    {day:'今天',times,unavailable:['10:30','14:30']},{day:'明天',times,unavailable:['16:00']},
    {day:'后天',times,unavailable:['13:00','17:30']}
  ]},
  C47: {kind:'members',members:[
    {name:'林夏',role:'项目负责人'},{name:'周云川',role:'视觉设计'},{name:'孟雪',role:'产品设计'},
    {name:'苏沐',role:'交互设计'},{name:'许言',role:'前端开发'}
  ]},
  C48: {kind:'address',regions:{
    浙江省:{杭州市:['西湖区','滨江区','拱墅区'],宁波市:['海曙区','鄞州区','江北区'],温州市:['鹿城区','瓯海区','龙湾区']},
    江苏省:{南京市:['鼓楼区','玄武区','秦淮区'],苏州市:['姑苏区','虎丘区','吴中区'],无锡市:['滨湖区','惠山区','梁溪区']},
    广东省:{广州市:['越秀区','天河区','海珠区'],深圳市:['南山区','福田区','罗湖区'],珠海市:['香洲区','斗门区','金湾区']}
  }},
  C49: {kind:'password'}
} satisfies Record<string, FieldConfig>

function mountUnit(root:HTMLElement,signal:AbortSignal) {
  bindFields(root,signal)
  const field=root.querySelector<HTMLSelectElement>('.vf-unit select')!
  bindSelectField(field,'vq-unit-options',signal)
  // Keep the popover outside the field's glass and its inline button styles.
  const menu=root.querySelector('.vf-unit [role=menu]')
  if(menu) {
    menu.classList.add('vf-unit-options')
    root.append(menu)
  }
}

function demo(id:keyof typeof fieldDefaults,title:string,name:string): Demo {
  const setup=fieldDefaults[id]
  const mount=setup.kind==='unit' ? mountUnit : bindFields
  return { id,title,name,...authored({...setup,label:title,name:id},fieldCopy[setup.kind],fieldMarkup),mount }
}

export const fields: Demo[] = [
  demo('C38','验证码输入','Verification Code'),
  demo('C39','标签输入','Tag Input'),
  demo('C40','评分','Rating'),
  demo('C41','颜色选择器','Color Picker'),
  demo('C42','滚轮时间选择','Time Wheel'),
  demo('C43','多选筛选器','Multi-select Filter'),
  demo('C44','数值与单位','Unit Input'),
  demo('C45','穿梭选择','Transfer'),
  demo('C46','预约时段','Time Slots'),
  demo('C47','头像组与成员','Avatar Group'),
  demo('C48','地址级联选择','Address Picker'),
  demo('C49','密码强度','Password Strength')
]
