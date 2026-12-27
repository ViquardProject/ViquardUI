// Only used at build time. The JS gallery never creates or binds a second
// set of controls. Native inputs stay local, without network submissions.
import { places } from '../dist/apps/lab/nav-bottom.js'
import { entries, album } from '../dist/apps/lab/nav-reading.js'
import { pages, records } from '../dist/apps/lab/data.js'

const links = (id, items) => '<nav aria-label="选择内容">' + items.map(([key,title]) =>
  `<a href="#${id}-${key}">${title}</a>`).join('') + '</nav>'
function views(id, items, back = false) {
  const targets = items.map(([key,title,body]) =>
    `<section tabindex="-1" id="${id}-${key}"><strong>${title}</strong>${body}
    ${back ? `<a href="#${id}-list">返回列表</a>` : ''}</section>`)
  return `<div id="${id}-list">${links(id, items)}</div><div class="native-views">${targets.join('')}</div>`
}
const list = items => '<ul>' + items.map(item => '<li>' + item + '</li>').join('') + '</ul>'
const select = (label, items) => `<label>${label}<select>${items.map(name=>`<option>${name}</option>`).join('')}</select></label>`
const check = (label, checked = false) => `<label><input type="checkbox"${checked ? ' checked' : ''}> ${label}</label>`
const detail = (label, body) => `<details><summary>${label}</summary>${body}</details>`
const field = (label,type,attrs='') => `<label>${label}<input type="${type}" ${attrs}></label>`
const nameList = entries.map(e=>e.name)
const library = places.map(p=>[p.key,p.name,`<p>${p.rows[0]}</p>`+list(p.rows.slice(1))])
const controls = {
  C01: '<form>'+check('收藏')+'<button type="reset">清空</button></form>',
  C02: check('设计',true)+check('开发')+check('灵感'),
  C03: '<label><input type="checkbox" checked> 消息通知</label>'+check('勿扰模式'),
  C04: field('音量','range','value="62"'),
  C05: field('亮度下限','number','min="0" max="100" value="24"')+field('亮度上限','number','min="0" max="100" value="76"')+'请保持下限不高于上限。',
  C06: field('数量','number','min="0" max="99" value="3"'),
  C07: check('图片',true)+check('视频')+select('质量',['原图','压缩']),
  C08: ['日','周','月','年'].map(name=>`<label><input type="radio" name="native-period"${name==='周'?' checked':''}> ${name}</label>`).join(''),
  C09: detail('概览','流动玻璃')+detail('材质','透明与散射')+detail('动效','轻触与回弹'),
  C10: views('C10',library),
  C11: '<nav aria-label="文件路径"><a href="#C10">资料库</a> / <a href="#C17">笔记</a></nav>',
  C12: '<form><button type="submit" disabled hidden></button>'+field('作品名称','text','value="蓝色时刻"')+check('标星')+'<button type="reset">取消修改</button></form>',
  C13: detail('分类',links('C10',library)),
  C14: detail('界面设计',list(['材质研究','动态原型']))+detail('开发文档',list(['组件接口','测试计划'])),
  C15: field('查找笔记','search','list="native-notes"')+'<datalist id="native-notes">'+nameList.map(name=>`<option value="${name}"></option>`).join('')+'</datalist>',
  C16: select('曲目',album)+'播放需要启用脚本。',
  C17: views('C17',entries.map(({name,detail},i)=>[i,name,`<p>${detail}</p>`]),true),
  C18: '<div tabindex="0" role="region" aria-label="曲目" class="native-scroll">'+list(album)+'</div>',
  C19: detail('文件操作',check('标星')+detail('移动到',select('位置',['收件箱','旅行','随笔','归档']))),
  C20: detail('照片信息','白沙滩 · 35 mm　ƒ/2.8　ISO 100'+check('收藏')),
  C21: check('收藏')+'保存在个人收藏夹。再次选择可取消。',
  C22: detail('移除草稿前确认','“海岸日记”将移入回收站。未启用脚本，草稿不会被移除。'),
  C23: select('城市',['杭州','北京','上海','南京','广州','成都','武汉','青岛','宁波','西安','厦门','昆明']),
  C24: field('昵称','text','maxlength="20" value="Lin" required')+field('演示密码','password','autocomplete="new-password" placeholder="请勿填写真实密码"')+'<label>备注<textarea rows="2"></textarea></label>',
  C25: select('地区',['华东','华南','华北','西南'])+field('城市','text','list="native-cities"')+'<datalist id="native-cities"><option>上海</option><option>杭州</option><option>北京</option><option>广州</option></datalist>',
  C26: '<form>'+field('开始','datetime-local','value="2028-02-29T09:00"')+field('结束','datetime-local','value="2028-03-01T10:00"')+'<button type="reset">取消修改</button></form>',
  C27: field('选择图片','file','accept="image/png,image/jpeg"')+'只在本机选择，不上传。',
  C28: '<progress aria-label="预览图生成" value="0" max="5"></progress>尚未开始。生成预览需要启用脚本。',
  C29: '<form>'+check('标记为归档')+'<button type="reset">撤销</button></form>',
  C30: '<p>离线示例。可打开本地笔记，联网重试需要启用脚本。</p><a href="#C17">打开笔记</a>',
  C31: select('选择文档',['项目提案','调研笔记','视觉规范']),
  C32: '<table><caption>最近文件</caption><thead><tr><th>名称</th><th>页数</th><th>修改</th></tr></thead><tbody>'+
    records.map(row=>'<tr>'+row.map(v=>`<td>${v}</td>`).join('')+'</tr>').join('')+'</tbody></table>',
  C33: views('C33', pages.map((text,i)=>[i+1,'第 '+(i+1)+' 页','<p>'+text.split('　')[1]+'</p>'])),
  C34: detail('目录',list(nameList))+detail('正文',entries[0].detail),
  C35: ['前言','调研','方案'].map((name,i)=>field(name+'的顺序','number',`min="1" max="3" value="${i+1}"`)).join(''),
  C36: '<label>示例段落<textarea rows="3">设计始于好奇。</textarea></label>格式和白板工具需要启用脚本。',
  C37: detail('对话操作','未启用脚本，可查看对话标题。')+'<p>研究网页端 Liquid Glass 实现</p>'
}

export function nativeCard(id) {
  if (!controls[id]) throw Error('No native presentation for ' + id)
  return `<noscript><div class="lab-native">${controls[id]}</div></noscript>`
}

export const nativeStyle = `<noscript><style>
#lab-sidebar,.lab-toolbar,.lab-stage,.lab-card-actions,.lab-palette,#replay,#C10>.vq-nav{display:none!important}
#lab-main{margin-inline-start:0;padding-top:1rem}
#lab-main h1{font-size:1.7rem;line-height:1.3;margin:0 0 .4rem}
#lab-main>noscript>p{line-height:1.55;max-width:42em}
#lab-main>noscript>details>summary{min-height:44px;padding:.7rem 0;cursor:pointer}
.lab-card .lab-native{margin-block-start:.65rem}
.lab-native{line-height:1.5;display:grid;gap:.5rem;overflow-wrap:anywhere;min-width:0;color-scheme:light dark;color:CanvasText;background:Canvas;border-radius:12px;padding:12px}
.lab-native *{min-width:0;max-width:100%}
.lab-native :is(label,summary,button,a){padding:.5em .25em;min-height:44px;display:block}
.lab-native summary{display:list-item;cursor:pointer}
.lab-native nav{display:flex;gap:.5rem;flex-wrap:wrap}
.lab-native a{color:LinkText;text-underline-offset:.22em}
.lab-native :is(input,textarea,select,button){font:inherit}
.lab-native :is(input[type=checkbox],input[type=radio]){width:1.05em;height:1.05em;vertical-align:middle;margin-inline-end:.32em}
.lab-native .native-views section{padding:.35em .5em;border-radius:.45em}
.lab-native button{color:ButtonText;background:ButtonFace;border:1px solid ButtonText;border-radius:.5em;padding-inline:1em}
.lab-native :is(select,textarea,input:not([type=checkbox],[type=radio])){display:block;width:100%;min-height:44px}
.lab-native ul{padding-inline-start:1.4em;margin-block:.5em}
.lab-native :target{outline:2px solid Highlight;outline-offset:2px;scroll-margin:1rem}
.lab-native :is(details,form){min-width:0}
.lab-native td,.lab-native th{padding:.3em;text-align:start}
.native-scroll{max-height:7em;overflow:auto}
@media (not (forced-colors:active)) and (not (prefers-contrast:more)){
  .lab-native{accent-color:var(--vq-accent);border:1px solid var(--vq-contour);box-shadow:0 3px 12px var(--vq-depth)}
  .lab-native :is(a,summary){color:var(--vq-accent);font-weight:550}
  .lab-native nav a,.lab-native button{border-radius:22px;padding-inline:.75em;text-decoration:none;background:var(--vq-soft);color:var(--vq-accent);border:1px solid var(--vq-contour)}
  .lab-native :is(a,button,summary):active{background:var(--vq-press-fill)}
  .lab-native :is(select,textarea,input[type=text],input[type=number],input[type=password],input[type=search],input[type=datetime-local]){
    border:1px solid var(--vq-line);border-radius:12px;padding:.5em .75em;margin-block-start:.25em;background:var(--vq-soft);color:var(--vq-ink)}
  .lab-native :focus-visible{outline:3px solid var(--vq-accent);outline-offset:2px}
  .lab-native{color-scheme:inherit;color:var(--vq-ink)}
  @supports (backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px)){
    @media not (prefers-reduced-transparency:reduce){
      .lab-native{background:var(--vq-rest);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
    }
  }
}

@supports selector(:has(*)){
.native-views:has(:target)>section:not(:target),.native-views:not(:has(:target))>section:not(:first-child),#C17-list~.native-views:not(:has(:target)){display:none}
}
</style></noscript>`
