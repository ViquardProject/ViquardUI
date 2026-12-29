import { copyAttr } from '../../packages/components/shared/copy.js'
import { colorEditorCopy } from './fields-copy.js'
import { sliderMarkup, switchMarkup } from '../../packages/components/adjust.js'
import { glyph } from './icons.js'
import { commands, disclosure, group, row, strip, tool } from './studio-parts.js'
import type { Project } from './studio-proj-model.js'

export function topBar() {
  return strip('pjt-tools','项目工具',
    group(5,tool('tree','项目导航器','folder-open','aria-controls="pjt-tree"')) +
    group(6,tool('run','校验项目','play-fill','aria-keyshortcuts="Meta+Enter Control+Enter"')) +
    group(2,tool('back','后退','caret-left'),tool('forward','前进','caret-right')) +
    group(1,tool('format','格式化 JSON','rows'),tool('smaller','缩小字号','minus'),tool('larger','放大字号','plus')) +
    group(4,tool('preview','预览画布','columns','aria-controls="pjt-canvas"'),
      tool('console','控制台','terminal-window','aria-controls="pjt-console"')))
}

function item(file: string, n: number) {
  return `<div class="pjt-file" data-file="${n}">
    <button type="button" class="pjt-open vq-action" data-vq-elastic="row" aria-keyshortcuts="Shift+F10">${glyph('file-code',16)}<span>${file}</span>
      <span class="pjt-change" aria-label="已修改" hidden>M</span>
      <span class="pjt-problem" aria-label="校验错误" hidden>${glyph('warning-circle',15)}</span>
    </button>
    ${tool('menu','操作 ' + file,'dots-three',disclosure('pjt-menu-'+n))}
    ${commands('pjt-menu-'+n, file+' 操作', row('open','打开','file-code') + row('keep','在标签页中保留','push-pin') +
      row('format','格式化 JSON','rows','data-section') + row('reset','还原示例','arrow-counter-clockwise'))}
  </div>`
}

function tree({ files, folders }: Project) {
  const foldersHTML = folders.map(folder =>
    `<details open><summary class="vq-action" data-vq-elastic="row">${glyph('caret-right',13)}${glyph('folder',17)}${folder}</summary>
       <div class="vq-nav-list">${files.map(({ file, folder: key }, i) => key === folder ? item(file,i) : '').join('')}</div>
    </details>`).join('')
  return `<aside id="pjt-tree" class="vq-drawer" aria-label="项目导航器">
    <div class="pjt-filters" data-vq-shell>
      <div class="vq-tools" id="pjt-filter-tools" data-size="small" role="toolbar" aria-label="筛选文件">
        ${group(1,tool('all','所有文件','folder-open','aria-pressed="true"'),
          tool('changes','已修改','pencil-simple','aria-pressed="false"'),
          tool('issues','有问题的文件','warning-circle','aria-pressed="false"'))}
      </div>
      ${tool('hideTree','收起导航器','x','data-mobile')}
    </div>
    <div class="pjt-tree-body">
      <strong>${glyph('code',18)}主题示例</strong>${foldersHTML}
      <p id="pjt-none" hidden>没有匹配的文件</p>
    </div>
    <div class="pjt-filter vq-search-field">${glyph('magnifying-glass',16)}
      <input type="search" aria-label="按文件名过滤" placeholder="过滤" autocomplete="off">
      <button class="vq-action" type="button" data-clear aria-label="清除过滤" hidden>${glyph('x',14)}</button>
    </div>
  </aside>`
}

function tabs({ files }: Project) {
  const buttons = files.map(({ file }, i) => `<button class="vq-action" type="button" role="tab" data-tab="${i}" id="pjt-tab-${i}"
      aria-selected="false" aria-controls="pjt-editor" aria-keyshortcuts="Delete" hidden>
      <span data-dismiss data-vq-tip="关闭标签页" aria-hidden="true">${glyph('file-code',15)}${glyph('x',13)}</span>
      <span>${file}</span></button>`).join('')
  return `<div class="pjt-tabs" data-vq-shell role="tablist" aria-label="文件标签页">${buttons}</div>`
}

function jump({ files }: Project) {
  return `<nav class="pjt-jump" data-vq-shell aria-label="跳转栏">
    ${tool('showTree','在导航器中显示','code','aria-controls="pjt-tree"','<span>主题示例</span>')}${glyph('caret-right',12)}
    <button class="pjt-directory vq-action" type="button" ${disclosure('pjt-path')}></button>
    ${commands('pjt-path','切换项目文件',files.map(({file},i) => row(String(i),file,'file-code',i === 3 ? 'data-section' : '')).join(''))}
    ${glyph('caret-right',12)}
    <button class="pjt-filename vq-action" type="button" aria-label="在编辑器中定位文件">${glyph('file-code',14)}<span></span></button>
    ${tool('showPreview','切换预览','columns','data-mobile aria-controls="pjt-canvas"')}
  </nav>`
}

function source() {
  return `<div id="pjt-editor" role="tabpanel">
    <div class="pjt-source" dir="ltr">
      <pre class="pjt-lines" aria-hidden="true"></pre>
      <div class="pjt-input" data-private>
        <pre class="pjt-code" aria-hidden="true"></pre>
        <textarea class="vq-editor" aria-label="主题 JSON" wrap="off" spellcheck="false" autocapitalize="off"
          autocomplete="off" autocorrect="off" aria-describedby="pjt-message" maxlength="8192"></textarea>
      </div>
    </div>
    <p id="pjt-message" role="status" hidden></p>
  </div>`
}

function canvas() {
  return `<aside id="pjt-canvas" class="vq-drawer" aria-label="预览画布">
    <div class="pjt-bar" data-vq-shell><strong>预览</strong>${tool('hideCanvas','收起预览','x','data-mobile')}</div>
    <div class="pjt-preview">
      <div class="pjt-sample">
        <img draggable="false" alt="">
        <div class="pjt-body">
          <h2></h2>
          <div class="pjt-color">强调色<span></span>
            <div class="vq-color-field"><input type="color" ${copyAttr(colorEditorCopy)} data-preset="预设颜色" data-hex="十六进制颜色" data-format="HEX" data-example="#007AFF" aria-label="强调色"></div>
          </div>
          ${sliderMarkup({ label:'强度', entryLabel:'数值', value:68, unit:'%', trackAction:'seek' })}
          ${switchMarkup({ label:'通知', checked:true })}
        </div>
      </div>
      <p class="pjt-stale" hidden>保留上次有效预览</p>
    </div>
  </aside>`
}

function consoleArea() {
  return `<div class="pjt-status" data-vq-shell>
    ${tool('toggleConsole','显示或隐藏校验结果','terminal-window','aria-controls="pjt-console"','<span></span>')}
    <span class="pjt-coordinates"></span>
  </div>
  <section id="pjt-console" aria-label="校验控制台">
    <div class="pjt-console-body vq-drawer">
      <div class="pjt-bar" data-vq-shell><strong>控制台</strong><span role="status"></span>
        ${tool('clear','清除日志','trash')}${tool('hideConsole','关闭控制台','x')}
      </div>
      <div class="pjt-log"></div>
    </div>
  </section>`
}

export function layout(model: Project) {
  return `<div id="pjt" data-nav data-preview>
    ${tree(model)}
    <div class="pjt-main">
      ${tabs(model)}${jump(model)}${source()}${consoleArea()}
    </div>
    <button type="button" class="pjt-shade vq-scrim" aria-label="关闭面板" tabindex="-1" inert></button>
    ${canvas()}
  </div>`
}
