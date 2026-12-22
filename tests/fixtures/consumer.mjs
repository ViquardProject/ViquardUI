import { bindAdjust, switchMarkup, sliderMarkup, segmentsMarkup } from '@viquard/ui/components/adjust'
import { bindToggle } from '@viquard/ui/components/basic'
import { menu } from '@viquard/ui/components/nav'
import '@viquard/ui/base.css'

export function mount(tabs) {
  const main = document.querySelector('main')
  const ctl = new AbortController()
  const { signal } = ctl
  main.innerHTML = `<h1>基础控件</h1>
    <button type="button" aria-pressed="false" class="vq-btn">收藏</button>
    ${switchMarkup({ label: '通知', checked: true })}
    ${sliderMarkup({ label: '音量', value: 25, trackAction: 'thumb' })}
    ${segmentsMarkup({ label: '视图', name: 'scope', items: ['日', '周', '月'] })}
    <div class="vq-nav" id="tabs"><div role="tablist" aria-label="频道" class="vq-nav-rail" style="--vq-count:2">
      <button role="tab" aria-selected="true" aria-controls="p1" id="first"><span data-vq-sample>文档</span></button>
      <button role="tab" aria-selected="false" aria-controls="p2" id="second"><span data-vq-sample>图片</span></button>
    </div>
    <div role="tabpanel" aria-labelledby="first" id="p1">工作记录</div>
    <div role="tabpanel" aria-labelledby="second" id="p2" hidden>旅行相册</div></div>
    <div class="vq-nav">
      <button type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="m" class="vq-btn">操作</button>
      <div class="vq-float vq-nav-menu" role="menu" hidden id="m" aria-label="操作">
        <button role="menuitem" data-value="已归档">归档</button>
      </div>
      <output></output>
    </div>`
  bindToggle(main, signal)
  bindAdjust(main, signal)
  tabs(document.getElementById('tabs'), signal)
  menu(main.querySelector('[aria-haspopup]'), document.getElementById('m'), signal, value => {
    main.querySelector('output').textContent = value
  })
  window.addEventListener('pagehide', e => { if (!e.persisted) ctl.abort() }, { signal })
}
