import assert from 'node:assert/strict'

// A final L1 can conceal an earlier fallback followed by a manual selection.
// Record every transition, including successive writes within one microtask.
function observe() {
  const root = document.documentElement
  const status = document.getElementById('lab-state')
  const tiers = [root.dataset.tier], commands = [], warnings = [], failures = []
  const failure = text => { if (/自动降档|光学不可用/.test(text)) failures.push(text) }
  failure(status.textContent)
  if (status.title) warnings.push(status.title)
  let limited = Number(status.hasAttribute('data-limited')) + Number(root.hasAttribute('data-optics-budget'))
  const trace = []
  let context = 'load'
  const input = event => {
    const card = event.target.closest?.('.lab-card')?.id
    context = event.type + (card ? ' ' + card : '')
  }
  const inputs = ['pointerdown','keydown','scroll','resize']
  for (const name of inputs) window.addEventListener(name,input,{capture:true,passive:true})
  const push = tier => { if (tiers.at(-1) !== tier) tiers.push(tier) }
  const click = event => {
    const tier = event.target.closest('[data-grade]')?.dataset.grade
    if (tier) commands.push(tier)
  }
  document.addEventListener('click', click, true)
  const record = entries => {
    // When one task clears a warning and writes a new one, only the last
    // mutation has the final title. Earlier values belong to the next record.
    const titles = entries.filter(entry => entry.attributeName === 'title')
    let index = 0
    for (const entry of entries) {
      if (entry.attributeName === 'data-optics-budget') {
        if (entry.oldValue == null) limited++
      } else if (entry.target === root) push(entry.oldValue)
      else if (entry.type === 'childList') {
        for (const node of entry.addedNodes) failure(node.textContent)
      } else if (entry.attributeName === 'data-limited') {
        if (entry.oldValue == null) limited++
      } else if (entry.attributeName === 'title') {
        const next = titles[++index]
        const reason = next ? next.oldValue : status.title
        if (reason) trace.push([Math.round(performance.now()),context,reason])
        if (reason && reason !== warnings.at(-1)) warnings.push(reason)
      }
    }
    push(root.dataset.tier)
  }
  const observer = new MutationObserver(record)
  observer.observe(root, { attributeFilter: ['data-tier','data-optics-budget'], attributeOldValue: true })
  observer.observe(status, { childList: true, attributeFilter: ['title','data-limited'], attributeOldValue: true })
  window.endTierHistory = () => {
    record(observer.takeRecords())
    observer.disconnect()
    document.removeEventListener('click', click, true)
    for (const name of inputs) window.removeEventListener(name,input,true)
    delete window.endTierHistory
    return { tiers, commands, failures, warnings, limited, trace }
  }
}

export async function checkTiers(page, expected, run) {
  await page.evaluate(observe)
  let history
  try {
    await run(page)
  } finally {
    history = await page.evaluate(() => window.endTierHistory())
    console.log('Tier history', JSON.stringify(history))
  }
  assert.deepEqual(history.commands, expected.slice(1), 'Unexpected tier selection')
  assert.deepEqual(history.failures, [], 'The gallery reported a fallback')
  assert.deepEqual(history.tiers, expected, 'Quality changed without a matching command')
  assert.equal(history.limited, 0, 'Optical detail was reduced during the interaction')
  assert.deepEqual(history.warnings, [], 'Unexpected quality warning')
}
