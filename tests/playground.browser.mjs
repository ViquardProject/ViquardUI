import assert from 'node:assert/strict'

// For each recipe, change a real field and wait for a specific effect inside its own preview.
const edits = {
  C01: [{ label: '新建' }, '.vq-primary', '新建'],
  C02: [{ items: ['散文', '诗集'] }, '.vq-chip', '诗集'],
  C03: [{ label: '推送提醒' }, 'label', '推送提醒'],
  C04: [{ value: 43 }, 'input[type=range][value="43"]'],
  C05: [{ low: 17 }, 'input[type=range][value="17"]'],
  C06: [{ value: 8 }, 'input[type=number][value="8"]'],
  C07: [{ videos: true }, 'input[data-all]:checked'],
  C08: [{ index: 2 }, 'input[value="月"]:checked'],
  C09: [{ index: 1 }, '[role=tab][aria-selected=true]', '材质'],
  C10: [{ index: 1 }, 'nav a[aria-current=page]', '喜欢'],
  C11: [{ index: 1 }, 'strong[aria-current=page]', '设计'],
  C12: [{ title: '初夏' }, 'input[value="初夏"]'],
  C13: [{ index: 2 }, 'nav button[aria-current=page]', '最近查看'],
  C14: [{ expandAll: true }, 'details:last-child[open]'],
  C15: [{ placeholder: '搜索文章' }, 'input[placeholder="搜索文章"]'],
  C16: [{ position: 4 }, '[data-elapsed]', '0:04'],
  C17: [{ title: '山野笔记' }, 'h4', '山野笔记'],
  C18: [{ showTime: false }, 'th:last-child[hidden]'],
  C19: [{ file: '照片集' }, 'output', '照片集'],
  C20: [{ label: '拍摄地点' }, 'button', '拍摄地点'],
  C21: [{ label: '喜欢这张' }, 'button', '喜欢这张'],
  C22: [{ label: '删除文章' }, 'button[aria-haspopup]', '删除文章'],
  C23: [{ items: ['天津', '深圳'] }, 'output', '天津'],
  C24: [{ nickname: '小溪' }, 'input[value="小溪"]'],
  C25: [{ region: '华南' }, '.vq-choice-host button', '华南'],
  C26: [{ start: '2028-02-28T11:00' }, 'input[value="2028-02-28 11:00"]'],
  C27: [{ formats: ['WebP'] }, 'input[accept="image/webp"]'],
  C28: [{ count: 7 }, 'progress[max="7"]'],
  C29: [{ file: '七月游记' }, '.vq-data-file', '七月游记'],
  C30: [{ scenario: '无权访问' }, '.vq-data-query button:disabled'],
  C31: [{ index: 2 }, 'li:nth-child(3) input:checked'],
  C32: [{ sortBy: '页数', descending: false }, 'tbody tr:first-child td:first-of-type', '3'],
  C33: [{ pages: ['目录', '摘要'] }, '.vq-page-strip span', '摘要'],
  C34: [{ share: 65 }, '[role=separator][aria-valuenow="65"]'],
  C35: [{ chapters: ['序章', '结语'] }, '[data-name]', '序章'],
  C36: [{ italic: true }, '[data-command=italic][aria-pressed=true]'],
  C37: [{ title: '讨论配色' }, '[data-thread-title]', '讨论配色'],
  C38: [{ length: 4 }, 'output', '还需 4 位'],
  C39: [{ tags: ['待办'] }, '[data-remove-tag]', '待办'],
  C40: [{ rating: 2 }, '[role=radio][aria-checked=true][aria-label="2 星"]'],
  C41: [{ value: '#FF912E' }, '[role=radio][aria-checked=true][aria-label="#FF912E"]'],
  C42: [{ time: '14:15' }, 'output', '14:15'],
  C43: [{ selected: ['音频'] }, 'button[aria-pressed=true]', '音频'],
  C44: [{ amount: 7 }, 'input[type=number][value="7"]'],
  C45: [{ selected: ['相册'] }, '.vf-column:last-child button', '相册'],
  C46: [{ times: ['08:30', '11:30'] }, '.vf-times button', '08:30'],
  C47: [{ names: ['余清'], roles: ['策划'] }, '.vf-contact', '策划'],
  C48: [{ districts: ['上城区', '萧山区'] }, '.vf-address button', '上城区'],
  C49: [{ placeholder: '试试新密码' }, 'input[placeholder="试试新密码"]'],
  C50: [{ title: '山林小路' }, '[data-open] strong', '山林小路'],
  C51: [{ title: '春日旅行' }, 'dialog strong', '春日旅行'],
  C52: [{ album: '雾色' }, '[data-report]', '雾色'],
  C53: [{ text: '明天车站见' }, 'textarea', '明天车站见'],
  C54: [{ title: '新消息' }, '.vq-sf-bar strong', '新消息'],
  C55: [{ routes: ['河畔步道', '森林公园'] }, '[data-choice]', '森林公园'],
  C56: [{ index: 2 }, 'output span:not([hidden])', '晚霞'],
  C57: [{ items: ['喜欢', '书签', '固定'] }, '[data-quick] button[aria-label="书签"]'],
  C58: [{ index: 1 }, '[data-pages] > div:not([hidden]) strong', '地点'],
  C59: [{ alt: '一叶白帆' }, 'img[alt="一叶白帆"]'],
  C60: [{ index: 2 }, 'details[open] summary', '随行物品'],
  C61: [{ radius: 33 }, '[data-field=radius] input[type=range][value="33"]'],
  C62: [{ folded: true }, '[data-folded] [data-cmd=fold][aria-expanded=false]'],
  C63: [{ count: 21 }, '.vc-badge output', '21'],
  C64: [{ notes: ['已确认订单', '正在配送', '已签收'] }, '.vc-steps + output', '已确认订单'],
  C65: [{ files: ['打印稿|样片', '示例代码|发布记录'] }, '.vc-directory button', '样片'],
  C66: [{ initial: '明天一起出发？' }, '[role=log] p', '明天一起出发？'],
  C67: [{ value: 32 }, '.vc-wheel output', '32'],
  C68: [{ labels: ['上午', '下午'], values: [500, 850] }, 'header output', '下午 · 850'],
  C69: [{ seconds: 90 }, '[role=timer]', '01:30'],
  C70: [{ text: 'display: grid' }, 'code', 'display: grid'],
  C71: [{ position: 68 }, '.vc-compare input[value="68"]'],
  C72: [{ labels: ['创建', '保存', '发布'] }, '.vc-guide button', '创建'],
  C73: [{ sample:'背景可读性' }, '.lab-contrast-proof','背景可读性'],
  C74: [{ weekdays:'办公日' }, '[data-weekdays]', '办公日'],
  C75: [{ labels:['山川','森林'] }, '.vq-tag', '山川'],
  C76: [{ labels:['预览','准备','导出','结束'] }, '[data-step]', '预览'],
  C77: [{ title:'等待网络' }, '.vq-alert', '等待网络'],
  C78: [{ title:'展览详情' }, '.vq-descriptions h4', '展览详情'],
}

const links = '#lab-sidebar .lab-directory a'

async function open(page, id) {
  await page.locator(links + '[href="#' + id + '"]').click()
  const stage = page.locator('#lab-example #' + id + ' .lab-stage')
  await stage.waitFor()
  return stage
}

async function editAll(page) {
  const ids = await page.locator(links).evaluateAll(items => items.map(item => item.hash.slice(1)))
  assert.deepEqual([...ids].sort(), Object.keys(edits))
  // Apply changes through the same input event as typing. Batch the edit
  // matrix in the page so that it also works with slow remote renderers.
  await page.evaluate(({ links, edits }) => {
    const code = document.querySelector('#lab-code')
    for (const link of document.querySelectorAll(links)) {
      const id = link.hash.slice(1)
      link.click()
      const stage = document.querySelector('#lab-example #' + id + ' .lab-stage')
      const [patch, selector, text] = edits[id]
      const config = JSON.parse(code.value)
      const terms = [...document.querySelectorAll('#lab-tips dt')].map(term => term.textContent)
      if (!stage || !document.querySelector('#lab-intro').textContent ||
          terms.sort().join() !== Object.keys(config).sort().join()) throw Error(id + ' incomplete configuration')
      for (const field in patch) if (!Object.hasOwn(config, field)) throw Error(id + ' missing ' + field)
      code.value = JSON.stringify({ ...config, ...patch })
      code.dispatchEvent(new Event('input', { bubbles:true }))
      const error = document.querySelector('#lab-error').textContent
      if (error) throw Error(id + ' ' + error)
      if (![...stage.querySelectorAll(selector)].some(el => !text || el.textContent.includes(text))) {
        throw Error(id + ' missing ' + selector + ' ' + (text || ''))
      }
    }
  }, { links, edits })
}

async function recovery(page, original) {
  const stage = await open(page, 'C01')
  const code = page.locator('#lab-code')
  assert.equal(JSON.parse(await code.inputValue()).label, '新建', 'Switching examples keeps the edited draft')
  await page.locator('#lab-path a').click()
  const variant = page.locator('#C01 .lab-example')
  await variant.click()
  await variant.click()
  await open(page, 'C01')
  await code.fill('{"label":')
  await page.locator('#lab-error:not(:empty)').waitFor()
  const button = stage.locator('.vq-primary')
  assert.equal(await button.locator('span').textContent(), '新建')
  await button.click()
  await stage.locator('output').filter({ hasText: '已新建 1 项' }).waitFor()
  await page.locator('#lab-restore').click()
  await button.filter({ hasText: original.label }).waitFor()
  assert.deepEqual(JSON.parse(await code.inputValue()), original)
  assert.equal(await page.locator('#lab-error').textContent(), '')

  const slider = await open(page, 'C04')
  const config = JSON.parse(await code.inputValue())
  assert.equal(config.value, 43)
  await code.fill(JSON.stringify({ ...config, value: 101 }))
  await page.locator('#lab-error:not(:empty)').waitFor()
  assert.equal(await slider.locator('input[type=range]').inputValue(), '43')

  await page.locator('#lab-sidebar [data-group="-1"]').click()
  await page.locator('#C04 .lab-reset').click()
  await page.locator('#C04 .lab-source').click()
  await page.locator('#lab-example #C04').waitFor()
  assert.equal(JSON.parse(await code.inputValue()).value, 62, 'The gallery reset must also clear the draft')
  assert.equal(await page.locator('#lab-error').textContent(), '')
}

async function styles(page, original) {
  const stage = await open(page, 'C01')
  const code = page.locator('#lab-code')
  await page.locator('#lab-css').click()
  const initial = await code.inputValue()
  await code.fill('.vq-primary { --vq-accent: #375cab; padding-inline: 32px; color: #123456; }')
  await page.waitForFunction(() => {
    const css = getComputedStyle(document.querySelector('#lab-example .vq-primary'))
    return css.color === 'rgb(18, 52, 86)' && css.paddingLeft === '32px' &&
      css.getPropertyValue('--vq-accent').trim() === '#375cab'
  })
  assert.notEqual(await page.locator('#C28 .vq-primary').evaluate(el => getComputedStyle(el).color), 'rgb(18, 52, 86)')
  await code.fill('.vq-primary { color:')
  await page.locator('#lab-error:not(:empty)').waitFor()
  assert.equal(await stage.locator('.vq-primary').evaluate(el => getComputedStyle(el).color), 'rgb(18, 52, 86)')
  await page.locator('#lab-restore').click()
  assert.equal(await code.inputValue(), initial)
  assert.equal(await page.locator('#lab-error').textContent(), '')
  await page.waitForFunction(() =>
    getComputedStyle(document.querySelector('#lab-example .vq-primary')).paddingLeft !== '32px')
  await page.locator('#lab-json').click()
  assert.deepEqual(JSON.parse(await code.inputValue()), original)
}

async function shortcuts(page) {
  const code = page.locator('#lab-code')
  const selected = () => code.evaluate(field => field.value.slice(field.selectionStart, field.selectionEnd))
  await page.locator('#lab-tips').getByText('label', { exact: true }).click()
  assert.equal(await selected(), '添加')
  await page.keyboard.insertText('加入清单')
  await page.locator('#C01 .vq-primary').filter({ hasText: '加入清单' }).waitFor()
  await page.locator('#lab-tips button').filter({ hasText: 'favorite' }).click()
  assert.equal(await selected(), 'false')
  await page.locator('#lab-restore').click()
  const paper = page.locator('#lab-backgrounds [data-paper=coast]')
  await paper.click()
  await paper.press('ArrowLeft')
  assert.equal(await page.locator('#lab-workbench').getAttribute('data-paper'), 'lake')
  await page.locator('#lab-zoom').click()
  await page.locator('#lab-workbench[data-zoom] .lab-viewport').waitFor()
  const viewport = await page.locator('.lab-viewport').boundingBox()
  assert.equal(viewport.width, page.viewportSize().width)
  await page.keyboard.press('Escape')
  await page.locator('#lab-workbench:not([data-zoom])').waitFor()
}

export async function check(page) {
  const search = page.locator('#lab-search')
  await search.fill('C01')
  await search.press('Enter')
  await page.locator('#lab-example #C01').waitFor()
  const original = JSON.parse(await page.locator('#lab-code').inputValue())
  await shortcuts(page)
  await editAll(page)
  await recovery(page, original)
  await styles(page, original)
}
