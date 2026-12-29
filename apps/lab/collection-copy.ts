import type { CollectionOptions } from '../../packages/components/collection.js'

/** Host-owned labels and formatting. Each demo sends only its own entries. */
export const collectionCopy = {
  sidebar: { navigation:'工作区', expand:'展开侧栏', collapse:'收起侧栏' },
  badge: { unread:'未读通知', add:'新增', read:'全部已读', count:'{count} 条未读', cleared:'已读' },
  timeline: {},
  tree: { search:'查找目录', clear:'清空搜索', unselected:'', empty:'没有匹配目录', path:'{parent} / {item}' },
  composer: { log:'本地对话', message:'消息', send:'发送', remaining:'余 {count} 字' },
  dial: { ratio:'{value}%', unit:'%' },
  chart: { point:'{label} · {value}' },
  timer: { time:'{minutes}:{seconds}', reset:'重置', play:'开始', pause:'暂停', extend:'增加十秒', increment:'+10s', done:'时间到' },
  code: { copyLabel:'复制代码', copy:'复制', copied:'已复制', selected:'已选中，请手动复制', code:'代码' },
  compare: { position:'对比位置', ratio:'{before} {value}% · {after} {rest}%' },
  tour: { start:'开始', skip:'跳过', previous:'上一步', next:'下一步', finish:'完成', restart:'重新开始', progress:'{step} / {count}' },
} satisfies Record<CollectionOptions['kind'], Record<string,string>>
