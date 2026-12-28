import assert from 'node:assert/strict'

export async function check(page) {
  await page.locator('[data-grade=L0]').evaluate(el=>el.click())
  const report=await page.evaluate(async()=>{
    const summary=[]
    // Exercise the original, unmodified factory as well as a full reset.
    for(const card of document.querySelectorAll('.lab-card')) {
      const trigger=card.querySelector('.lab-write')
      trigger.click()
      const modal=document.querySelector('dialog.lab-copy[open]')
      if(!modal)throw Error('Missing editor '+card.id)
      const inputs=[...modal.querySelectorAll('input')]
      const closed=new Promise(resolve=>modal.addEventListener('close',()=>resolve(),{once:true}))
      summary.push([card.id,inputs.length,inputs.some(i=>i.value.startsWith('data:'))])
      modal.querySelector('[data-dismiss]').click()
      await closed
    }
    return summary
  })
  assert.equal(report.length,74)
  assert(report.every(([,n,leak])=>n>0 && !leak))
  const apply=async(id,values,reset=false)=>{
    const card=page.locator('#'+id)
    await card.locator('.lab-write').evaluate(el=>el.click())
    const dialog=page.locator('dialog.lab-copy[open]')
    const submit=dialog.locator('button[type=submit]')
    for(const [key,value] of Object.entries(values)) {
      const input=dialog.getByText(key,{exact:true}).locator('..').locator('input')
      await input.fill(value)
    }
    if(reset) await dialog.locator('[data-default]').evaluate(el=>el.click())
    await submit.evaluate(el=>el.click())
    await dialog.waitFor({state:'detached'})
  }
  await apply('C01',{'添加':'<em>新建</em>','附注':'样例一'})
  const first=page.locator('#C01')
  assert.equal(await first.locator('em').count(),0)
  assert.equal((await first.locator('.vq-primary').innerText()).trim(),'<em>新建</em>')
  await first.locator('.lab-reset').evaluate(el=>el.click())
  assert.equal(await first.locator('.lab-caption').innerText(),'样例一')
  await apply('C01',{},true)
  assert.equal((await first.locator('.vq-primary').innerText()).trim(),'添加')
  await apply('C08',{'月':'季度'})
  assert.equal(await page.locator('#C08 input[type=radio]').nth(2).inputValue(),'季度')
  await apply('C48',{'浙江省':'第一省','杭州市':'第一市'})
  assert((await page.locator('#C48 .lab-stage').textContent()).includes('第一市'))
  await apply('C73',{'预设颜色':'Preset colors','十六进制颜色':'HEX color'})
  const contrast=page.locator('#C73')
  assert.equal(await contrast.locator('[role=radiogroup][aria-label="Preset colors"]').count(),2)
  assert.equal(await contrast.locator('[data-hex-editor][aria-label="HEX color"][placeholder="#007AFF"]').count(),2)
  assert.deepEqual(await contrast.locator('form').evaluate(el=>Object.fromEntries(new FormData(el))),
    {text:'#126383',background:'#e0f2f5'})
  await apply('C61',{'圆角':'半径','饱和度':'浓度'})
  const inspector=page.locator('#C61')
  await inspector.locator('[data-open]').evaluate(el=>el.click())
  assert.equal(await inspector.locator('input[type=range]').first().getAttribute('aria-label'),'半径')
  assert.equal(await inspector.locator('input[type=number]').last().getAttribute('aria-label'),'浓度数值')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.lab-copy').count(),0)
  assert.equal(await page.locator('article[data-vq-component]').count(),74)
  // Switch back and forth after translating dynamic, generated accessible names.
  const pages=page.locator('#C33')
  const swap=()=>pages.locator('.lab-example').evaluate(el=>el.click())
  await swap()
  await apply('C33',{'第 {n} 页':'Page {n}'})
  await swap()
  await swap()
  assert(await pages.locator('.vq-pages [aria-label="Page 1"]').count())
  const config=await page.evaluate(async()=>{
    document.querySelector('#C38 input').value='NEVER_EXPORT'
    let blob
    const orig=URL.createObjectURL, click=HTMLAnchorElement.prototype.click
    try {
      URL.createObjectURL=value=>{blob=value;return orig.call(URL,value)}
      HTMLAnchorElement.prototype.click=()=>{}
      document.querySelector('#lab-export').click()
      return JSON.parse(await blob.text())
    } finally {
      URL.createObjectURL=orig
      HTMLAnchorElement.prototype.click=click
    }
  })
  assert(!JSON.stringify(config).includes('NEVER_EXPORT'))
  assert.equal(config.components.C33.variant['第 {n} 页'],'Page {n}')
  assert.equal(config.components.C08.copy['月'],'季度')
  assert.equal(config.components.C73.copy['预设颜色'],'Preset colors')
  assert.equal(config.components.C73.copy['十六进制颜色'],'HEX color')
  assert.equal(config.tier,'L0')
  assert(!config.components.C01.copy)
}
