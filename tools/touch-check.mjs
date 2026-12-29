// Optional on-device worksheet. Reuse the built page in the top-level
// viewport, including Safari's normal address bar, zoom and touch handling.
// No instrumentation ships in the regular gallery or the component library.
import { readFileSync, writeFileSync } from 'node:fs'

const build = new URL('../dist/Liquid-Glass-Components.html', import.meta.url)
const gallery = readFileSync(build, 'utf8')
if (!gallery.includes('</body>')) throw Error('Build the component gallery first')

function worksheet() {
  const steps = {
    C20: ['浮层', '先看静止的按钮，再轻点“照片信息”。检查尖角两侧的细边，最后轻点“关闭”。'],
    C09: ['Tabs', '按住第一项，慢拖过文字，再快速往返并松手。留意弧边的色散和停下后的文字。'],
    C17: ['详情', '打开“松林”，上下滑动长文，轻点返回后再打开。观察标题、返回键和第一行。'],
    C18: ['滚动', '在曲目表里滑到底再回到顶部。观察文字经过表头时的反射和回弹。']
  }
  const find = q => document.querySelector(q)
  const current = () => location.hash.slice(1).split('-')[0]
  const scope = document.createElement('section')
  scope.id = 'touch-check'
  scope.innerHTML = `<nav aria-label="触摸检查">${Object.entries(steps).map(([id,[name]]) =>
    '<a href="#'+id+'">'+name+'</a>').join('')}</nav>
    <p></p><details><summary>查看本次记录</summary>
    <pre aria-live="off"></pre><button type="button">复制记录</button>
    <small>只在本页记录交互数值，不上传。颜色和动画是否自然仍需查看屏幕或录屏。</small>
    </details>`
  find('#lab-workbench .lab-lower').before(scope)
  const records = new Map()
  const report = scope.querySelector('pre')
  const copy = scope.querySelector('button')
  const version = navigator.userAgent.match(/iPhone OS ([\d_]+)/)?.[1].replaceAll('_','.')
  const display = () => {
    report.textContent = [
      (version ? 'iPhone OS '+version : '触摸检查')+' · '+innerWidth+' × '+innerHeight+' · '+devicePixelRatio+'×',
      '悬停能力 '+(matchMedia('(hover:hover)').matches?'有':'无')+' · '+document.documentElement.dataset.tier,
      ...Array.from(records, ([k,v])=>k+'　'+v)
    ].join('\n')
    copy.textContent = '复制记录'
  }
  const log = (key,value) => {
    records.set(key,value)
    if (scope.querySelector('details').open) display()
  }
  scope.querySelector('details').addEventListener('toggle',display)
  copy.onclick = async () => {
    display()
    try { await navigator.clipboard.writeText(report.textContent); copy.textContent='已复制' }
    catch { copy.textContent='请长按上方记录复制' }
  }
  let previous
  function update() {
    const key=current()
    if(!steps[key] || previous===key)return
    previous=key
    scope.querySelector('p').textContent=steps[key][1]
    for(const a of scope.querySelectorAll('a')) a.setAttribute('aria-current', String(a.hash==='#'+key))
    scope.querySelector('details').open=false
    if(key==='C17') {
      // Only this worksheet needs a note that fills several screens.
      find('#C17 nav a').dataset.detail='清晨六点，山谷还在雾里。从东侧步道进林，过木桥后向北走。溪水从桥下流过，雾散时能看见对岸的松树。'.repeat(6)
    }
    if(key==='C20') requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const source=find('#C20 .vq-glass-source')
      const face=getComputedStyle(source,'::before')
      log('按钮静止', (source.matches(':hover')?'悬停':'未悬停')+' · '+(face.boxShadow==='none'?'无轮廓':'有轮廓'))
    }))
  }
  window.addEventListener('hashchange',update)
  if(!steps[current()]) location.hash='C20'
  else update()
  document.addEventListener('click',e=>{
    if(!e.isTrusted || !e.target.closest('#C20 .vq-glass-source'))return
    const pane=find('#vq-info')
    if (pane.hidden || pane.inert)return
    // Opening scales the panel down to its anchor. Report the hit areas
    // after layout, independently of the current animation transform.
    const [a,b]=pane.querySelectorAll('button')
    const gap=b.offsetTop===a.offsetTop ? Math.abs(b.offsetLeft-a.offsetLeft)-a.offsetWidth :
      Math.abs(b.offsetTop-a.offsetTop)-a.offsetHeight
    log('浮层操作', '间隔 '+gap+' px · 高度 '+a.offsetHeight+' px')
  })
  let drag, sampled=false, initialTop
  const backOffset = () => find('#C17 .vq-nav-route article > a').getBoundingClientRect().top -
    find('#C17 .vq-nav-route').getBoundingClientRect().top
  document.addEventListener('pointerdown',e=>{
    if(!e.isTrusted || e.pointerType!=='touch')return
    if(e.target.closest('#C09 [role=tablist]')) {
      drag={id:e.pointerId,x:e.clientX}
      sampled=false
    }
    if(e.target.closest('#C17 .vq-nav-route article p')) initialTop=backOffset()
  },true)
  document.addEventListener('pointermove',e=>{
    if(!e.isTrusted || e.pointerId!==drag?.id || sampled || Math.abs(e.clientX-drag.x)<24)return
    const canvas=find('#C09 .vq-nav-scene')
    if(!canvas)return
    const {width:w,height:h}=canvas
    const data=canvas.getContext('2d').getImageData(0,0,w,h).data
    let left=0,right=0,middle=0
    for(let i=0;i<data.length;i+=4) if(data[i+3]>16) {
      const x=i/4%w, y=Math.floor(i/4/w)
      if(x<w/2) left++
      else right++
      if(Math.abs(x-w/2)<.14*w && Math.abs(y-h/2)<.12*h) middle++
    }
    if(!(left+right))return
    sampled=true
    log('拖动光学层','左 '+left+' · 右 '+right+' · 中心 '+middle+' 像素')
  },{passive:true})
  for(const name of ['pointerup','pointercancel']) document.addEventListener(name,e=>{
    if(e.pointerId!==drag?.id)return
    drag=undefined
    setTimeout(()=>{
      if(current()==='C09' && !drag) log('松手',find('#C09 .vq-nav-scene')?'光学层仍在':'光学层已收起')
    },850)
  },true)
  document.addEventListener('scroll',({target})=>{
    if(target.nodeType!==1)return
    if(target.matches('#C17 .vq-nav-route article p') && initialTop!=null) {
      log('详情','正文 '+Math.round(target.scrollTop)+' px · 返回键位移 '+Math.round(backOffset()-initialTop)+' px')
    }
    if(target.matches('#C18 .vq-nav-table')) {
      const top=target.querySelector('th').getBoundingClientRect().top-target.getBoundingClientRect().top
      log('表格','内容 '+Math.round(target.scrollTop)+' px · 表头偏移 '+Math.round(top)+' px')
    }
  },{capture:true,passive:true})
}

const style = `<style>
#lab-workbench :is(.lab-lower,#lab-intro){display:none}
#touch-check{margin:18px auto;max-width:36rem;color:var(--vq-ink);font-size:1rem;line-height:1.55}
#lab-workbench:has(#lab-example #C20) #touch-check{margin-top:54px}
#touch-check nav{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;border-bottom:1px solid var(--gallery-rule)}
#touch-check a,#touch-check button,#touch-check summary{min-height:44px;line-height:44px;color:inherit;cursor:pointer}
#touch-check a{text-decoration:none;text-align:center;border-bottom:2px solid transparent}
#touch-check a[aria-current=true]{font-weight:650;color:var(--vq-accent);border-color:currentColor}
#touch-check p{margin:12px 0}
#touch-check pre{white-space:pre-wrap;font:inherit;user-select:text;-webkit-user-select:text}
#touch-check button{border:0;padding:0;background:none;font:inherit;color:var(--vq-accent)}
#touch-check small{display:block;font-size:.875rem}
</style>`
writeFileSync(new URL('touch.html',build),gallery.replace('</body>',()=>style+'<script>('+worksheet+')()</script></body>'))
