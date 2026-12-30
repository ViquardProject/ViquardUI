// Optional on-device worksheet. Reuse the built page in the top-level
// viewport, including Safari's normal address bar, zoom and touch handling.
// No instrumentation ships in the regular gallery or the component library.
import { readFileSync, writeFileSync } from 'node:fs'

const build = new URL('../dist/Liquid-Glass-Components.html', import.meta.url)
const gallery = readFileSync(build, 'utf8')
if (!gallery.includes('</body>')) throw Error('Build the component gallery first')

function worksheet() {
  const reference = new URLSearchParams(location.search).get('reference')==='1'
  const steps = {
    C09: ['Tabs', '按住选中项，拖过文字，再快速反向。停半秒后松手，观察弧边分色与文字复原。'],
    C08: ['分段', reference ? '从 Week 拖到 Month，停半秒再松手。对照上下弧边的分色和中间字形。'
      : '按住“周”快拖到“月”，停半秒再松手。观察上下弧边和中心文字，再试反向。'],
    C04: ['滑块', '按住滑块快拖，突然停住半秒再松手。看横向伸缩和纵向回弹是否逐渐收敛。'],
    C05: ['双滑块', '分别按住两端来回拖动，停半秒再松手。观察活动端的形变和另一端的位置。'],
    C03: ['开关', '按住开关圆钮，快速往返，停半秒再松手。观察回弹和最终位置。'],
    C20: ['浮层', '先看静止的按钮，再轻点“照片信息”。检查尖角两侧的细边，最后轻点“关闭”。'],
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
    <small>松手一秒后查看。尺寸为宽 × 高，单位为 CSS 像素。仅在本页记录，不上传。请配合实际录屏判断色散和回弹。</small>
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
    // Exercise the gallery's actual editor, background and selected tier.
    if(reference && (key==='C08'||key==='C09')) requestAnimationFrame(()=>{
      if(current()!==key || !find('#lab-example #'+key))return
      find('#lab-backgrounds [data-paper=plain]').click()
      if(key!=='C08')return
      const field=find('#lab-code')
      field.value=JSON.stringify({items:['Day','Week','Month','Year'],index:1})
      field.dispatchEvent(new Event('input',{bubbles:true}))
    })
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
  if(!steps[current()]) location.hash=reference?'C08':'C20'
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
  // Inspect the worksheet's neutral rail projection only, once the finger
  // stops. A photo can have chroma of its own. Do not read pixels from
  // registered images, WebGL buffers, text or an SVG filter target.
  function projection(rail) {
    const layer=rail.querySelector('canvas.vq-segment-seam')
    if(!layer) {
      if(rail.querySelector('canvas.vq-nav-scene')) return '照片投影，请对照录屏'
      if(rail.querySelector('.vq-adjust-thumb canvas')) return '光学投影，请对照录屏'
      return '未检测到轨道投影'
    }
    const ctx=layer.getContext('2d')
    const {width:w,height:h}=layer
    if(!ctx || !w || !h)return '轨道投影不可读'
    let pixels
    try { pixels=ctx.getImageData(0,0,w,h).data }
    catch { return '轨道投影不可读' }
    // Match the C08 neutral-rail assertions in adjust.browser.mjs.
    let left=0,right=0,centre=0
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4) {
      if(!pixels[i+3])continue
      if(Math.abs(y/h-.5)<.2 && Math.abs(x/w-.5)<.25)centre++
      else if(pixels[i+3]>18 && Math.abs(pixels[i]-pixels[i+2])>25) {
        if(x<w/2)left++
        else right++
      }
    }
    return '轨道分色像素 左 '+left+' · 右 '+right+' · 中心非透明 '+centre
  }
  const size=({width,height})=>width ? width.toFixed(1)+'×'+height.toFixed(1) : '未显示'
  let drag, initialTop, release
  const active=d=>drag===d && current()===d.key && d.rail.isConnected
  function sample(d) {
    if(!active(d))return
    const elapsed=Math.round(performance.now()-d.moved)
    if(elapsed-d.last>=55) {
      d.last=elapsed
      d.sizes.push(elapsed+'ms '+size(d.face.getBoundingClientRect()))
    }
    if(elapsed<330)requestAnimationFrame(()=>sample(d))
  }
  function still(d) {
    if(!active(d))return
    const remaining=200-(performance.now()-d.lastMove)
    if(remaining>0) return setTimeout(()=>still(d),remaining)
    d.hold=size(d.face.getBoundingClientRect())
    if(d.key==='C08'||d.key==='C09')d.optics=projection(d.rail)
  }
  const backOffset = () => find('#C17 .vq-nav-route article > a').getBoundingClientRect().top -
    find('#C17 .vq-nav-route').getBoundingClientRect().top
  document.addEventListener('pointerdown',e=>{
    if(!e.isTrusted || e.pointerType!=='touch')return
    if(e.target.closest('#C17 .vq-nav-route article p')) initialTop=backOffset()
    if(!e.isPrimary)return
    const rail=e.target.closest('.vq-adjust-axis,.vq-adjust-segments,#C09 [role=tablist]')
    const key=current()
    if(!rail || !rail.closest('#lab-example') || !steps[key])return
    // C05 has two handles. The raised one wins a tie when they coincide.
    const faces=Array.from(rail.querySelectorAll('.vq-adjust-thumb,.vq-nav-face'))
    let distance=Infinity
    for(const face of faces) {
      const box=face.getBoundingClientRect()
      const dx=Math.abs(box.x+box.width/2-e.clientX)
      if(dx>distance || (dx===distance && !face.closest('[data-top]')))continue
      distance=dx
      const part=faces.length>1?' '+(faces.indexOf(face)+1):''
      drag={key,part,id:e.pointerId,x:e.clientX,rail,face,start:size(box),last:-55,sizes:[],
        tier:document.documentElement.dataset.tier}
    }
    clearTimeout(release)
  },{capture:true,passive:true})
  document.addEventListener('pointermove',e=>{
    const d=drag
    if(!e.isTrusted || e.pointerId!==d?.id)return
    d.lastMove=performance.now()
    if(d.moved!==undefined || Math.abs(e.clientX-d.x)<12)return
    d.moved=d.lastMove
    requestAnimationFrame(()=>sample(d))
    setTimeout(()=>still(d),200)
  },{capture:true,passive:true})
  for(const name of ['pointerup','pointercancel']) document.addEventListener(name,e=>{
    const d=drag
    if(!e.isTrusted || e.pointerId!==d?.id)return
    drag=undefined
    release=setTimeout(()=>{
      if(current()!==d.key || !d.face.isConnected)return
      const title=d.key+' '+steps[d.key][0]+d.part
      const end=e.type==='pointercancel'?'取消':'松手'
      const layers=d.rail.querySelectorAll('canvas').length
      log(title,[
        d.tier+' · 起始 '+d.start+' px',
        d.moved===undefined?'未达到拖动距离':'拖动 '+d.sizes.join(' → '),
        d.hold?'停留 '+d.hold+' px':d.sizes.length?'未采到停留尺寸':'',
        d.optics,
        end+'后 850ms '+size(d.face.getBoundingClientRect())+' px · 剩余画布 '+layers
      ].filter(Boolean).join('\n'))
    },850)
  },{capture:true,passive:true})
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
#touch-check a[aria-current=true]{color:var(--vq-accent);border-color:currentColor}
#touch-check p{margin:12px 0}
#touch-check pre{white-space:pre-wrap;font:inherit;user-select:text;-webkit-user-select:text}
#touch-check button{border:0;padding:0;background:none;font:inherit;color:var(--vq-accent)}
#touch-check small{display:block;font-size:.875rem}
</style>`
writeFileSync(new URL('touch.html',build),gallery.replace('</body>',()=>style+'<script>('+worksheet+')()</script></body>'))
