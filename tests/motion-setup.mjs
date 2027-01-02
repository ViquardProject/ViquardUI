// A real scroll during a press deliberately cancels it. Finish moving the
// viewport and delivering its layout notifications before starting a gesture.
export function centerBeforePress(target) {
  return target.evaluate(async el => {
    el.scrollIntoView({ block:'center', behavior:'instant' })
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  })
}

// Earlier gestures may have caused a real downgrade. Record it, then select
// the requested tier before measuring an animation specific to that tier.
export async function selectTier(page,tier,scene) {
  if (await page.locator('html').getAttribute('data-tier') === tier) return
  console.log('Selecting',tier,'for',scene,'after',await page.locator('#lab-state').textContent())
  await page.locator('[data-grade='+tier+']').evaluate(button => button.click())
  await page.waitForSelector('html[data-tier='+tier+']')
}
