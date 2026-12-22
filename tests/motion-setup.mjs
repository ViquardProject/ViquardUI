// Earlier gestures may have caused a real downgrade. Record it, then select
// the requested tier before measuring an animation specific to that tier.
export async function selectTier(page,tier,scene) {
  if (await page.locator('html').getAttribute('data-tier') === tier) return
  console.log('Selecting',tier,'for',scene,'after',await page.locator('#lab-state').textContent())
  await page.locator('[data-grade='+tier+']').evaluate(button => button.click())
  await page.waitForSelector('html[data-tier='+tier+']')
}
