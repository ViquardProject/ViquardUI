// Run after the normal build. This companion view uses the public controls.
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { sliderMarkup, segmentsMarkup } from '../dist/packages/components/adjust.js'
import { rimCurve, seatCurve, expandCurve } from '../dist/packages/tokens/timing.js'

const samples=JSON.parse(readFileSync('tests/fixtures/glass-points.json','utf8'))
const material=[
  ['底栏回位',seatCurve,samples.seat,'中心从 874.7 回到 833.0 px。用这条曲线控制选中镜片归位，拖动阶段保留直接跟手。'],
  ['亮边抬升',rimCurve,samples.lift,'下缘从 352 移到 369 px。只用它调节反光强度，避免让控件等到亮边抬起后才移动。'],
  ['菜单展开',expandCurve,samples.expand,'首个可量帧在 38.33 ms，已展开约 43%。曲线保留入口速度，并在宽度峰值处减速至零。']
]
const css=readFileSync('dist/viquard.css','utf8')
const script=await build({bundle:true,write:false,format:'iife',minify:true,charset:'utf8',stdin:{resolveDir:process.cwd(),contents:`
import {bindAdjust} from './dist/packages/components/adjust.js'
import {bindRadiance,bindSpecular} from './dist/packages/components/basic.js'
import {bindOptics} from './dist/packages/dom/optics.js'
import {createRenderer} from './dist/packages/glass/index.js'
const tracks=${JSON.stringify(material)}
const at=s=>document.querySelector(s), host=at('main')
const scope=new AbortController(),signal=scope.signal
const paper=document.createElement('canvas')
paper.width=320;paper.height=160
const ctx=paper.getContext('2d')
const wash=ctx.createLinearGradient(0,0,320,100)
;['#e6f1ff','#d8e2ff','#e5deff','#f1f8ff'].forEach((c,i)=>wash.addColorStop(i/3,c))
ctx.fillStyle=wash;ctx.fillRect(0,0,320,160)
at('article').style.backgroundImage='url('+paper.toDataURL()+')'
bindAdjust(host,signal)
bindRadiance(host,signal)
bindSpecular(host,signal)
if (matchMedia('(prefers-reduced-motion:reduce),(forced-colors:active),(prefers-contrast:more),(prefers-reduced-transparency:reduce)').matches)
  document.documentElement.dataset.tier='L0'
else bindOptics(createRenderer,signal,()=>document.documentElement.dataset.tier='L1',undefined,thumb=>{
  const frame=at('article').getBoundingClientRect(), r=thumb.closest('.vq-adjust-axis,.vq-adjust-segments').getBoundingClientRect()
  return {image:paper,region:{u:(r.x-frame.x)/frame.width,v:(r.y+r.height/2-frame.y)/frame.height,du:1/frame.width,dv:1/frame.height}}
})
window.addEventListener('pagehide',e=>{if(!e.persisted)scope.abort()})
let index=0
const range=at('input[type=range]')
const cubic=(a,b,t)=>t*(3*(1-t)**2*a+3*(1-t)*t*b+t*t)
function solve(x,a,b,c,d) {
  let lo=0,hi=1
  for(let i=0;i<22;i++){
    const u=(lo+hi)*.5
    if(cubic(a,c,u)<x)lo=u;else hi=u
  }
  return cubic(b,d,(lo+hi)/2)
}
const X=t=>44+650*t, Y=v=>272-v*250
function update() {
 const [,curve,points]=tracks[index]
 const p=curve.slice(13,-1).split(',').map(Number)
 const duration=points.at(-1)[0]
 const t=Number(range.value)/100,v=solve(t,...p)
 at('#time').textContent=(t*duration).toFixed(1)+' ms'
 at('#value').textContent=(v*100).toFixed(1)+'%'
 at('#cursor').setAttribute('d','M'+X(t)+' 272 V'+Y(v)+' H44')
 at('#dot').setAttribute('cx',X(t))
 at('#dot').setAttribute('cy',Y(v))
}
function render() {
 const [title,curve,points,caption]=tracks[index],p=curve.slice(13,-1).split(',').map(Number)
 const [a,b,c,d]=p
 const first=index===2?0:points[0][1]
 const [duration,last]=points.at(-1)
 const errors=[]
 at('#path').setAttribute('d','M44 272 C'+X(a)+' '+Y(b)+' '+X(c)+' '+Y(d)+' 694 22')
 at('#graph').setAttribute('aria-label',title+'，实测数据与拟合曲线')
 at('#measure').innerHTML=points.map(([t,y],i)=>{
  const k=t/duration,v=(y-first)/(last-first)
  if(i%2)errors.push((solve(k,...p)-v)**2)
  return '<circle cx="'+X(k)+'" cy="'+Y(v)+'" r="5" fill="'+(i%2?'#ff8f39':'white')+'" stroke="'+(i%2?'#b94a02':'#1373d4')+'" stroke-width="2"><title>'+t+' ms · '+y+'</title></circle>'
 }).join('')
 at('#sample').textContent=points.length+' 个时间点'
 at('#end').textContent=duration+' ms'
 at('#model').textContent=curve
 at('#caption').textContent=caption
 at('#deviation').textContent=(Math.sqrt(errors.reduce((a,b)=>a+b)/errors.length)*100).toFixed(2)+'%'
 update()
}
at('[data-adjust=segments]').addEventListener('change',e=>{
 index=Array.from(host.querySelectorAll('input[type=radio]')).indexOf(e.target)
 render()
})
at('[data-adjust=slider]').addEventListener('input',update)
render()
`}})
const grid=Array.from({length:5},(_,i)=>`<path d="M44 ${22+62.5*i} H694 M${44+162.5*i} 22 V272"/>`).join('')
const refs=[
 ['材质与触点','https://developer.apple.com/videos/play/wwdc2025/219/?time=218'],
 ['UIKit 滑块','https://developer.apple.com/videos/play/wwdc2025/284/?time=1087'],
 ['SwiftUI 连续变形','https://developer.apple.com/videos/play/wwdc2025/323/?time=425'],
 ['Mac 滑块着色','https://developer.apple.com/videos/play/wwdc2025/310/?time=963'],
 ['HIG 材质','https://developer.apple.com/design/human-interface-guidelines/materials'],
 ['HIG 滑块','https://developer.apple.com/design/human-interface-guidelines/sliders'],
 ['HIG 分段选择','https://developer.apple.com/design/human-interface-guidelines/segmented-controls'],
 ['自定义玻璃','https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views'],
 ['底栏录屏','https://github.com/gunumdogdu/cupertino_native_better/issues/9'],
 ['菜单录屏','https://github.com/software-mansion/react-native-screens/issues/3862']
]
const html=`<!doctype html><html lang="zh-CN" data-tier="L2" data-theme="light" data-motion="full"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
<title>玻璃如何回落 · Viquard UI</title><style>${css}
*{box-sizing:border-box}body{background:#f5f7fb;color:#182337;margin:0;font:15px/1.55 var(--vq-font);letter-spacing:-.01em}
main{width:min(100% - 40px,860px);margin:5vh auto 45px}
header,aside,footer,section,nav{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
header{padding:0 2px 18px}header strong{font-size:14px;color:#286dd6}
a{color:#095bb4;text-decoration:none}a:hover{text-decoration:underline}
h1{font-size:clamp(27px,4vw,35px);line-height:1.2;margin:.22em 0 0;letter-spacing:-.04em}
article{background-color:#e6effc;background-size:100% 100%;border-radius:32px;padding:23px clamp(13px,3.2vw,34px) 16px;box-shadow:inset 0 0 0 1px white,0 14px 32px -17px #24316b25}
article .vq-adjust-segments{flex:1 0 270px;max-width:340px;background-color:#465c871d}
article .vq-adjust-range{max-width:none;padding:0 10px}
article .vq-adjust-number{color:#1256ac}
article .vq-adjust-slot{cursor:pointer}article button,input{font:inherit}
figure{margin:15px 0;padding:14px 12px 6px;border:1px solid #fff;background:#ffffffd9;border-radius:22px}
figcaption{font-size:13px;display:flex;gap:14px;color:#53607a;align-items:center;padding:0 10px 4px}
figcaption>span:first-child{margin-right:auto}figcaption b{color:#1259b5;font-size:17px}
svg{display:block;width:100%;height:auto;overflow:visible}
section span{font-size:13px;color:#4c5f77}section b{display:block;color:#112846;font-size:22px;font-weight:630;font-variant-numeric:tabular-nums}
code{color:#24509c;font:500 14px/1.5 ui-monospace,monospace}
section{padding:0 12px 12px}footer{padding:20px 5px 8px;color:#465770}
#caption{margin:0}details{padding:10px 5px;color:#53617a;font-size:14px}
summary{cursor:pointer;font-weight:580;color:#193354}nav{justify-content:flex-start}
@media(max-width:560px){main{width:calc(100% - 28px);margin:22px auto}article{border-radius:22px}figure{padding:16px 6px 6px}svg text{font-size:20px}aside{justify-content:center}figcaption{gap:7px;font-size:12px;padding-inline:5px}article .vq-adjust-segments{min-width:0;flex-basis:240px}article .vq-adjust-range{padding:0}section{padding-inline:5px}code{font-size:12px}section b{font-size:20px}}
</style></head><body><main class="vq-liquid"><header><div><strong>Viquard UI</strong><h1>玻璃如何回落</h1></div>
<a href="Liquid-Glass-Components.html#C61">试用检查器 ↗</a></header><article>
<aside>${segmentsMarkup({label:'测量动作',items:material.map(row=>row[0]),name:'track'})}<code id="model"></code></aside>
<figure><figcaption><span id="sample"></span><span style="color:#116ac2">○ 拟合样本</span><span style="color:#ae4400">● 留出样本</span></figcaption>
<svg viewBox="0 0 720 305" role="img" id="graph"><g stroke="#dbe2ef" stroke-width="1.1">${grid}</g>
<g font-size="14" fill="#465770"><text x="0" y="27">1.0</text><text x="0" y="152">0.5</text><text x="0" y="275">0</text><text x="44" y="297">0 ms</text><text x="694" y="297" text-anchor="end" id="end"></text></g>
<path id="cursor" stroke="#396e91" stroke-dasharray="5 4" fill="none"/><path id="path" stroke="#2074da" stroke-width="3.4" stroke-linecap="round" fill="none"/>
<g id="measure"></g><circle id="dot" r="8" fill="#023f8c" stroke="white" stroke-width="3"/></svg></figure>
<section><span>时间<b id="time"></b></span><span>进度<b id="value"></b></span><span>留出帧误差<b id="deviation"></b></span></section>
${sliderMarkup({label:'时间轴',name:'position',value:35,unit:'%',entryLabel:'百分比',trackAction:'seek'})}</article>
<footer><p id="caption"></p></footer><details><summary>取样方法与原始资料</summary>
<p>用录屏中的呈现时间拟合三次贝塞尔曲线，纵轴为归一化位移。偶数序号参与拟合，奇数序号用于计算均方根误差。误差只针对同一次动作中的留出帧。底栏样本推定来自 iPhone 13 Pro Max，菜单设备未独立确认。</p>
<p>本次依据已保存的资料和录屏测量。曲线是 Web 实现参数，未在实体 iPhone 上复测。</p>
<nav>${refs.map(([name,href])=>'<a href="'+href+'" rel="noreferrer" target="_blank">'+name+' ↗</a>').join('')}</nav>
</details></main><script>${script.outputFiles[0].text}</script></body></html>`
writeFileSync('dist/Liquid-Glass-Motion-Study.html',html)
