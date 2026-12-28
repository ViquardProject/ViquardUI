import type { FieldOptions } from '../../packages/components/fields.js'

export const colorEditorCopy = {
  hue:'色相（度）', saturation:'饱和度（百分比）', brightness:'亮度（百分比）',
  restore:'还原', restoreTo:'还原到 {value}', done:'完成',
  invalid:'请输入六位十六进制色值，例如 #1685FF', range:'请输入 0 至 {max} 的整数',
}

/** Product copy, keyed by field kind. Values and labels are supplied separately. */
export const fieldCopy: Record<FieldOptions['kind'], Readonly<Record<string,string>>> = {
  code: { remaining:'还需 {count} 位', complete:'已填完整' },
  tags: {
    add:'添加标签', remove:'移除标签 {name}', full:'标签已满', count:'{count} / {limit}',
    duplicate:'已跳过重复标签', edit:'编辑标签 {name}', save:'保存标签', cancel:'取消编辑',
    editing:'正在编辑「{name}」', exists:'已存在同名标签', single:'请只填一个标签', long:'每个标签最多 36 个字'
  },
  rating: { star:'{count} 星', score:'{count} / 5' },
  color: { ...colorEditorCopy, custom:'自定义颜色', hex:'十六进制色值', edit:'调色' },
  time: { hours:'小时', minutes:'分钟', hour:'{value} 时', minute:'{value} 分', value:'{value}' },
  filters: { clear:'清除', count:'已选 {count} 项', empty:'不限' },
  unit: {
    unit:'单位', sample:'{value} {unit}', separator:' · ', invalid:'请输入有效数值',
    minimum:'距离不能小于 {value} {unit}', maximum:'距离不能大于 {value} {unit}', overflow:'数值超出换算范围'
  },
  transfer: {
    options:'可选', selected:'已选', addAll:'全部加入', removeAll:'移回全部', add:'加入{name}',
    remove:'移回{name}', empty:'暂无项目', count:'已选 {count} / {total} 项'
  },
  slots: { day:'日期', time:'时段', pending:'选择时段', full:'已约满', selected:'{value}' },
  members: { previous:'上一位成员', next:'下一位成员' },
  address: { region:'省份', city:'城市', district:'区县', separator:' · ' },
  password: {
    placeholder:'输入密码', show:'显示密码', strength:'密码强度',
    level0:'', level1:'较弱', level2:'一般', level3:'较强', level4:'强'
  }
}
