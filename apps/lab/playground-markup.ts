import { glyph, icon } from './icons.js'

const expand = `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>`

const backgrounds = [['lake','山湖'],['coast','海面'],['soft','柔和'],['plain','纯色']] as const

export function playground() {
  return `<div id="lab-workbench" hidden>
    <div id="lab-example"></div>
    <p id="lab-intro"></p>
    <div id="lab-stage-tools">
      <button id="lab-zoom" data-vq-rim aria-label="放大预览" data-vq-tip="放大预览" aria-expanded="false">${expand}${icon('x')}</button>
      <div role="radiogroup" aria-label="预览背景" id="lab-backgrounds" data-vq-rim>
        ${backgrounds.map(([value, title]) => `<button data-paper="${value}" aria-label="${title}背景" data-vq-tip="${title}背景"
          role="radio" aria-checked="false"></button>`).join('')}
      </div>
    </div>
    <div class="lab-lower">
      <div class="lab-editor">
        <div class="lab-editor-bar">
          <div role="group" aria-label="编辑内容">
            <button id="lab-json" aria-pressed="true">${glyph('code',21)}编辑配置</button>
            <button id="lab-css" aria-pressed="false">CSS</button>
          </div>
          <button id="lab-restore" aria-label="还原当前代码" data-vq-tip="还原当前代码">${glyph('arrow-counter-clockwise')}</button>
          <button id="lab-copy-code" aria-label="复制代码" data-vq-tip="复制代码">${glyph('copy')}${icon('check')}</button>
          <span id="lab-copied" role="status"></span>
        </div>
        <div class="lab-code" dir="ltr">
          <div id="lab-lines" aria-hidden="true"></div>
          <pre aria-hidden="true" id="lab-highlight"></pre>
          <textarea id="lab-code" aria-label="编辑组件配置 JSON" aria-describedby="lab-error"
            spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" wrap="off" maxlength="12000"></textarea>
        </div>
        <p id="lab-error" role="status"></p>
      </div>
      <section class="lab-help" aria-labelledby="lab-guide">
        <h2 id="lab-guide">参数说明</h2><dl id="lab-tips"></dl>
      </section>
    </div>
  </div>`
}
