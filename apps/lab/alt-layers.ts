import { bindTree, bindDetails, handoffMenu, bindConfirmation, bindEditSheet } from '../../packages/components/nav.js'
import type { Demo } from './types.js'
import { button, command, part, popup, routeLinks } from './nav-parts.js'
import { icon } from './icons.js'

/** An abortable local transport keeps these exercises usable in the offline build. */
function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve,reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => { signal.removeEventListener('abort',stop); resolve() },ms)
    if (signal.aborted) stop()
    else signal.addEventListener('abort',stop,{once:true})
  })
}

const tree: Demo = {
  id: 'C14', title: '键盘文件树', name: 'Tree',
  html: `<div class="vq-stack vq-nav vq-tree-folder">
    <div aria-label="设计资源" data-tree></div>
    <div class="vq-row"><output class="vq-muted">已打开 · 导航栏</output>
      <button class="vq-btn" type="button" data-sort aria-pressed="false">倒序排列</button>
    </div></div>`,
  mount(root,signal) {
    const view = part(root,'[data-tree]')
    const file = (key: string,label: string) => ({key,label})
    const data = [
      {key:'design', label:'设计资源',children:[
        {key:'controls',label:'界面组件',children:[file('nav','导航栏'),file('player','播放器')]},
        file('palette','颜色样本')
      ]},
      {key:'cloud',label:'云端模板',children:async (request: AbortSignal) => {
        await wait(550,request)
        return [file('map','旅行地图'),file('album','照片集')]
      }},
      file('notes','更新日志')
    ]
    const tree = bindTree(view,data,signal,{selected:'nav',expanded:['design','controls'],activate(key) {
      const row = part(view,'[data-key="'+key+'"]')
      part(root,'output').textContent = '已打开 · '+row.getAttribute('aria-label')
    }})
    const sort = part(root,'[data-sort]')
    sort.addEventListener('click',() => {
      const reversed = sort.getAttribute('aria-pressed') !== 'true'
      sort.setAttribute('aria-pressed',String(reversed))
      tree.replace(reversed ? [...data].reverse() : data)
    },{signal})
  }
}

const journal = [
  ['coast','海岸日记','涨潮前，在北边的木栈道上看到了第一艘归港的渔船。'],
  ['island','岛屿来信','沿着堤坝走到灯塔，回程的船票上盖了一枚蓝色的印章。'],
  ['harbor','雨后码头','雨停了，码头上的水洼里映着一排白帆。'],
  ['hill','山间清晨','穿过林子，太阳正好升到雾层上方。'],
  ['walk','旧城漫步','旧书店换了招牌，窗台上的那只猫还在。'],
  ['river','河畔露营','傍晚的风有点冷，我们在河边煮了一壶茶。'],
  ['rail','末班列车','车窗外的灯火渐渐稀疏，下一站就到家了。']
] as const

const details: Demo = {
  id:'C17',title:'异步列表与详情',name:'Adaptive detail',wide:true,
  html:`<div class="vq-nav vq-details">
    <nav data-master aria-label="旅行手记"><h4 tabindex="-1" data-master-title>旅行手记</h4>
    ${journal.map(([id,label]) => `<a data-key="${id}" href="#C17-${id}">${label}${icon('chevron-right',15)}</a>`).join('')}
    </nav>
    <section data-detail hidden aria-labelledby="vq-journal-title">
      <a href="#C17-list" data-back>${icon('chevron-left',18)}手记</a>
      <h4 id="vq-journal-title" data-detail-title></h4>
      <p role="status" data-detail-body aria-busy="false"></p>${button('','重试','data-retry hidden')}
    </section></div>`,
  mount(root,signal) {
    let failed = false
    const show = bindDetails(part(root,'.vq-details'),signal,{
      pending:'正在读取…',error:'连接中断，暂时无法读取这篇手记。',empty:'选择一篇手记',
      async load(id,request) {
        // A response already being decoded can still arrive after cancellation.
        if (id === 'coast') await wait(950,signal)
        else await wait(280,request)
        if (id === 'harbor' && !failed) { failed = true; throw new Error('offline') }
        return journal.find(([key]) => key === id)![2]
      }
    })
    routeLinks(root,signal,'C17-',show)
  }
}

function launcher(id: string, label: string) {
  return `<button type="button" class="vq-btn vq-glass-source" aria-haspopup="dialog"
    aria-controls="${id}" aria-expanded="false"><span>${label}</span></button>`
}

function warning(id: string, urgent = false) {
  return `<dialog class="vq-nav-modal vq-nav-confirm vq-decision" id="${id}" ${urgent ? 'role="alertdialog"' : ''}
      aria-labelledby="${id}-title" aria-describedby="${id}-info">
    <form><h3 id="${id}-title">${urgent ? '停止共享链接？' : '移除这个地点？'}</h3>
      <p id="${id}-info">${urgent ? '“旅行手记”的公开链接已被转发。停止后，所有人将立即失去访问权限，此操作无法撤回。'
        : '“白沙滩”将从旅行收藏中移除，已保存的手记不受影响。'}</p>
      <div data-feedback id="${id}-state" role="status"></div>
      <div class="vq-row">
        <button class="vq-btn" type="button" data-cancel>取消</button>
        <button class="vq-btn" type="submit" value="remove" data-submit aria-describedby="${id}-state">
          ${urgent ? '停止共享' : '移除地点'}</button>
      </div>
    </form></dialog>`
}

function editor(id: string) {
  return `<dialog class="vq-nav-modal vq-nav-sheet vq-edit-sheet" id="${id}" aria-labelledby="${id}-title">
    <form data-editor>
      <div data-handle aria-hidden="true"></div>
      <div data-heading>
        <button type="button" class="vq-btn" data-cancel aria-label="取消">${icon('x',20)}</button>
        <div data-caption><h3 id="${id}-title">编辑地点</h3>
          <button type="button" data-expand aria-expanded="false" aria-label="展开">${icon('chevron-up',16)}</button>
        </div>
        <button type="submit" class="vq-btn vq-primary" data-submit aria-label="完成" aria-describedby="${id}-state">${icon('check',21)}</button>
      </div>
      <div data-feedback id="${id}-state" role="status"></div>
      <div data-fields>
        <label>名称<input name="place" required maxlength="40" value="白沙滩"></label>
        <label>地址<input name="street" maxlength="100" value="沿海路 27 号"></label>
        <label>备注<textarea name="notes" maxlength="400" rows="4">日落前到达</textarea></label>
      </div>
    </form>
    <section data-discard-prompt hidden>
      <h3 id="${id}-discard" data-discard-title>放弃未保存的更改？</h3>
      <button type="button" class="vq-btn" data-continue>继续编辑</button>
      <button type="button" class="vq-btn" data-discard>放弃更改</button>
    </section></dialog>`
}

function bindEditor(root: HTMLElement, signal: AbortSignal, offline = false) {
  const panel = part<HTMLDialogElement>(root,'.vq-edit-sheet')
  const controls = Array.from(panel.querySelectorAll('input,textarea')) as (HTMLInputElement | HTMLTextAreaElement)[]
  const name = part<HTMLInputElement>(panel,'input[name=place]')
  let snapshot: string[] = []
  return bindEditSheet(panel,signal,{
    dirty: () => controls.some(field => field.value !== field.defaultValue),
    reset: () => { for (const field of controls) field.value = field.defaultValue },
    error:'未能保存，仍可继续修改或重试。',retry:'重试',waiting:'正在保存地点…',
    async request(request) {
      snapshot = controls.map(field => field.value)
      await wait(650,request)
      if (offline) { offline = false; throw new Error('offline') }
    },
    success() {
      for (const [i,field] of controls.entries()) field.defaultValue = field.value = snapshot[i]!
      part(root,'output').textContent = '已保存 · '+name.value
      const info = root.querySelector('.vq-decision p')
      if (info) info.textContent = '“'+name.value+'”将从旅行收藏中移除，已保存的手记不受影响。'
    }
  })
}

function bindWarning(root: HTMLElement, signal: AbortSignal, id: string, urgent = false, offline = false) {
  const output = part(root,'[data-result="'+id+'"]')
  return bindConfirmation(part(root,'#'+id),signal,{
    waiting:urgent ? '正在停止共享，离开后仍会继续。' : '正在移除地点…',retry:'重试',
    error:'连接中断，操作未完成。',
    async request(request) {
      await wait(urgent ? 1600 : 720,request)
      if (offline) { offline = false; throw new Error('offline') }
    },
    success() {
      output.textContent = urgent ? '已停止共享' : '已移除地点'
      const trigger = root.querySelector<HTMLButtonElement>('[aria-controls="'+id+'"]')
      if (trigger && urgent) trigger.setAttribute('aria-disabled','true')
      else if (trigger) {
        trigger.hidden = true
        part(root,'[data-restore]').hidden = false
      }
    },
    ...(urgent && {background(state) {
      output.textContent = state === 'pending' ? '正在停止共享…' : state === 'failed' ? '未能停止共享' : '已停止共享'
      part(root,'[aria-controls="'+id+'"]').setAttribute('aria-disabled',String(state === 'pending'))
    }})
  })
}

const transfer: Demo = {
  id:'C19',title:'菜单到确认与编辑',name:'Menu handoff',
  html:`<div class="vq-stack vq-nav">
    <output data-result="remove-menu" tabindex="-1" class="vq-muted">旅行收藏 · 白沙滩</output>
    <button type="button" class="vq-btn vq-glass-source vq-menu-source" aria-haspopup="menu"
      aria-expanded="false" aria-controls="place-menu"><span>地点操作</span></button>
    ${popup('place-menu','地点操作',
      command('edit','编辑地点','edit') +
      command('folder','管理'+icon('chevron-right',16),'','data-branch="manage"') +
      command('chevron-left','管理','','data-vq-level="manage" data-back data-branch="" hidden aria-label="返回地点操作"') +
      command('x','移除地点','remove','data-vq-level="manage" hidden'))}
    ${warning('remove-menu')}${editor('edit-menu')}</div>`,
  mount(root,signal) {
    const edit = bindEditor(root,signal)
    const confirm = bindWarning(root,signal,'remove-menu')
    const trigger = part(root,'[aria-haspopup=menu]')
    const openAt = handoffMenu(trigger,part(root,'[role=menu]'),signal,(key,source) => {
      if (key === 'edit') edit.open(source)
      else confirm.open(source)
    },part(root,'output'))
    trigger.addEventListener('contextmenu',e => { e.preventDefault(); openAt(e.clientX,e.clientY) },{signal})
  }
}

const confirmation: Demo = {
  id:'C22',title:'异步确认与紧急警示',name:'Confirmation',
  html:`<div class="vq-stack vq-nav vq-confirmations" role="group" aria-label="旅行手记与收藏">
    <div>${launcher('remove-place','移除地点')}<button class="vq-btn" type="button" data-restore hidden>恢复地点</button><output class="vq-muted" data-result="remove-place">旅行收藏 · 白沙滩</output></div>
    <div>${launcher('stop-sharing','链接警示')}<output class="vq-muted" data-result="stop-sharing">旅行手记 · 公开</output></div>
    ${warning('remove-place')}${warning('stop-sharing',true)}</div>`,
  mount(root,signal) {
    const restore = part(root,'[data-restore]')
    restore.addEventListener('click',() => {
      restore.hidden = true
      const trigger = part(root,'[aria-controls=remove-place]')
      trigger.hidden = false
      trigger.focus()
      part(root,'[data-result=remove-place]').textContent = '已恢复 · 白沙滩'
    },{signal})
    for (const id of ['remove-place','stop-sharing']) {
      const urgent = id === 'stop-sharing'
      const confirm = bindWarning(root,signal,id,urgent,!urgent)
      const trigger = part(root,'[aria-controls="'+id+'"]')
      trigger.addEventListener('click',() => {
        if (trigger.getAttribute('aria-disabled') !== 'true') confirm.open({trigger})
      },{signal})
    }
  }
}

const sheet: Demo = {
  id:'C23',title:'保留草稿的编辑面板',name:'Editing sheet',
  html:`<div class="vq-stack vq-nav">
    ${launcher('edit-place','编辑地点')}<output class="vq-muted">旅行收藏 · 白沙滩</output>
    ${editor('edit-place')}</div>`,
  mount(root,signal) {
    const edit = bindEditor(root,signal,true)
    const trigger = part(root,'[aria-controls=edit-place]')
    trigger.addEventListener('click',() => edit.open({trigger}),{signal})
  }
}

export const layers: Demo[] = [tree,details,transfer,confirmation,sheet]
