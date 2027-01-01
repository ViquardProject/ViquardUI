import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

async function interaction(page) {
  const message = page.locator('#C77 .vq-alert')
  const body = message.locator('[data-alert-body]')
  const dismiss = message.getByRole('button',{name:'关闭提示'})
  const restore = message.getByRole('button',{name:'恢复提示'})
  const disclosure = message.locator('[data-alert-details]')
  const expanded = () => message.locator('details').evaluate(el => el.open)
  const focused = el => el === document.activeElement
  await message.evaluate(el => el.scrollIntoView({behavior:'instant',block:'center'}))
  assert.equal(await message.getAttribute('data-alert-tone'),'warning')
  const region = message.getByRole('alert')
  assert.equal(await region.getAttribute('aria-atomic'),'true')
  assert.equal(await region.locator('strong').innerText(),'云端空间不足')
  assert(!await expanded())
  await disclosure.press('Enter')
  assert(await expanded())
  await disclosure.press('Escape')
  assert(!await expanded() && await disclosure.evaluate(focused))
  await disclosure.press('Space')
  assert(await expanded())
  await dismiss.press('Space')
  assert(await body.isHidden() && await restore.evaluate(focused))
  await restore.press('Enter')
  assert(await body.isVisible() && await dismiss.evaluate(focused))
  assert(await expanded())
  await dismiss.click()
  await restore.click()
  assert(await expanded())
}

async function motion(page) {
  const message = page.locator('#C77 .vq-alert')
  const cycle = el => {
    const body = el.querySelector('[data-alert-body]')
    const restore = el.querySelector('[data-alert-restore]')
    const active = target => target.getAnimations().some(item => item.id === 'vq-change')
    el.scrollIntoView({behavior:'instant',block:'center'})
    el.querySelector('[data-alert-dismiss]').click()
    const first = active(restore)
    restore.click()
    return [first,active(restore),active(body),body.hidden]
  }
  await page.emulateMedia({reducedMotion:'no-preference'})
  await selectTier(page,'L1','Alert')
  assert.deepEqual(await message.evaluate(cycle),[true,false,true,false])
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForFunction(() => !document.querySelector('#C77 .vq-alert').getAnimations({subtree:true}).length)
  assert.deepEqual(await message.evaluate(cycle),[false,false,false,false])
}

async function editor(page) {
  await page.locator('#lab-sidebar .lab-directory a[href="#C77"]').evaluate(link => link.click())
  const stage = page.locator('#lab-example #C77 .lab-stage')
  const message = stage.locator('.vq-alert')
  const field = page.locator('#lab-code')
  const defaults = JSON.parse(await field.inputValue())
  const edit = patch => field.fill(JSON.stringify({...defaults,...patch}))
  const error = page.locator('#lab-error')
  const symbols = new Set()
  for (const [tone,label,role] of [
    ['info','信息','status'],['success','成功','status'],['warning','警告','alert'],['error','错误','alert'],
  ]) {
    await edit({tone,expanded:true,dismissible:false})
    assert.equal(await error.textContent(),'')
    const state = message.getByRole(role).locator('.vq-alert-state')
    assert.equal((await state.textContent()).trim(),label)
    symbols.add(await state.locator('svg path').getAttribute('d'))
    assert.equal(await message.locator('button').count(),0)
    assert.equal(await message.locator('details[open]').count(),1)
  }
  assert.equal(symbols.size,4)
  await edit({tone:'unknown'})
  assert.match(await error.textContent(),/tone/)
  assert.equal(await message.getAttribute('data-alert-tone'),'error')
  const title = '<img src="logo"> & "消息"'
  const long = 'L'.repeat(132)
  await edit({title,message:long,details:long,expanded:true})
  assert.equal(await error.textContent(),'')
  assert.equal(await message.locator('img').count(),0)
  assert.equal(await message.getAttribute('aria-label'),title)
  assert.equal(await message.locator('strong').textContent(),title)
  await stage.evaluate(el => {
    document.documentElement.style.fontSize = '32px'
    el.style.inlineSize = '160px'
    el.dir = 'rtl'
  })
  const fits = el => {
    const selectors = el.querySelector('[data-alert-body]').hidden ? '[data-alert-restore]' : 'summary,[data-alert-dismiss]'
    return el.clientWidth === 160 && el.scrollWidth <= el.clientWidth + 1 && [...el.querySelectorAll(selectors)].every(control => {
      const box = control.getBoundingClientRect()
      return box.width >= 44 && box.height >= 44
    })
  }
  assert(await message.evaluate(fits))
  await message.locator('[data-alert-dismiss]').press('Enter')
  assert(await message.evaluate(fits))
  await message.locator('[data-alert-restore]').press('Enter')
  assert.equal(await message.locator('details[open] p').innerText(),long)
}

export async function check(page) {
  await interaction(page)
  await motion(page)
  await editor(page)
}
