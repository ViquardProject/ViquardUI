import assert from 'node:assert/strict';

async function center(locator, ratio = 0.5) {
  await locator.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const rect = await locator.boundingBox();
  assert.ok(rect && rect.width > 0, 'visible interaction target');
  return [rect.x + ratio * rect.width, rect.y + rect.height / 2];
}

async function checked(page, id) {
  return page.locator('#' + id + ' input:checked').evaluateAll(list => list.map(input => input.value));
}

async function switches(page) {
  const axis = page.locator('#C03 .vq-adjust-axis').first();
  const input = axis.locator('input');
  const original = await input.isChecked();
  const [x, y] = await center(axis);
  await page.mouse.click(x, y);
  assert.equal(await input.isChecked(), !original);
  await page.keyboard.press('Space');
  assert.equal(await input.isChecked(), original);
  assert.equal(await axis.getAttribute('data-pointing'), null);
  assert.equal(await axis.locator('.vq-adjust-path').evaluate(el => getComputedStyle(el, '::before').outlineStyle), 'solid');
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
    await page.touchscreen.tap(x, y);
    assert.equal(await input.isChecked(), !original);
    await page.touchscreen.tap(x, y);
    assert.equal(await input.isChecked(), original);
  }
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + (original ? -40 : 40), y);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await input.isChecked(), original);
}

async function sliders(page) {
  const path = page.locator('#C04 .vq-adjust-path');
  const input = page.locator('#C04 input[type="range"]');
  await input.focus();
  await page.keyboard.press('Home');
  assert.equal(await input.inputValue(), '0');
  await page.keyboard.press('End');
  assert.equal(await input.inputValue(), '100');
  const [x, y] = await center(path, 0);
  const { width } = await path.boundingBox();
  const point = ratio => x + width * ratio;
  await page.mouse.click(point(0.25), y);
  assert.equal(await input.inputValue(), '100', 'A tap on the empty volume track is inert');
  // Exercise the public seek-bar variant on the same dimensions and range.
  await page.locator('#C04 [data-adjust=slider]').evaluate(el => el.dataset.trackAction = 'seek');
  await page.mouse.click(point(0.25), y);
  assert.equal(await input.inputValue(), '25');
  await input.evaluate(node => {
    node.dataset.commits = '0';
    node.addEventListener('change', () => { node.dataset.commits = String(+node.dataset.commits + 1); });
  });
  await page.mouse.move(point(0.25) + 5, y);
  await page.mouse.down();
  await page.mouse.move(point(0.9) + 5, y);
  await page.mouse.move(point(0.55) + 5, y);
  await page.mouse.move(point(0.4) + 5, y);
  await page.mouse.up();
  assert.equal(await input.inputValue(), '40');
  assert.equal(await input.getAttribute('data-commits'), '1');
  await page.mouse.down();
  await page.mouse.move(point(0.1), y);
  await page.waitForFunction(() => Number(document.querySelector('#C04 input[type=range]').value) < 20);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await input.inputValue(), '40');
  assert.equal(await input.getAttribute('data-commits'), '1');
}

async function range(page) {
  const [low, high] = await page.locator('#C05 input[type="range"]').all();
  await low.focus();
  await page.keyboard.press('End');
  assert.equal(await low.inputValue(), await high.inputValue());
  // macOS WebKit 默认需按 Option + Tab 才能进入非文本原生表单控件。
  const fullTab = page.context().browser()?.browserType().name() === 'webkit' && process.platform === 'darwin';
  await page.keyboard.press(fullTab ? 'Alt+Tab' : 'Tab');
  assert.equal(await high.evaluate(input => input === document.activeElement), true);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await high.inputValue(), await low.inputValue());
  await page.keyboard.press('ArrowRight');
  assert.equal(Number(await high.inputValue()), Number(await low.inputValue()) + 1);
  assert.equal(await low.getAttribute('max'), await high.inputValue());
  await page.mouse.click(...await center(page.locator('#C05 .vq-adjust-path'), 0.2));
  assert.equal(await low.inputValue(), '20');
  assert.equal(await high.getAttribute('min'), '20');
}

async function pullRange(page) {
  const card = page.locator('#C05');
  const [low, high] = await card.locator('input[type="range"]').all();
  const [left, y] = await center(card.locator('.vq-adjust-path'), 0);
  const { width } = await card.locator('.vq-adjust-path').boundingBox();
  await page.mouse.move(left + width * Number(await low.inputValue()) / 100, y);
  await page.mouse.down();
  await page.mouse.move(left - 70, y);
  await page.waitForFunction(() => {
    const node = document.querySelector('#C05 .vq-adjust-slide');
    const x = new DOMMatrix(node.style.transform).m41;
    const sx = new DOMMatrix(node.firstElementChild.style.transform).a;
    return x < -6 && x > -13 && sx > 1.64;
  });
  assert.equal(await low.inputValue(), '0');
  assert.equal(await low.getAttribute('aria-valuetext'), '0%');
  assert.equal(await high.getAttribute('min'), '0');
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('#C05 .vq-adjust-slide').style.transform);
  assert.equal(await low.inputValue(), '0');
  await page.mouse.move(left, y);
  await page.mouse.down();
  await page.mouse.move(left + width + 55, y);
  await page.waitForFunction(() => document.querySelector('#C05 [data-equal=true]'));
  assert.equal(await low.inputValue(), await high.inputValue());
  assert.equal(await card.locator('.vq-adjust-slide').first().evaluate(el => el.style.transform), '');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await low.inputValue(), '0');
}

async function pullSegments(page) {
  const slots = page.locator('#C08 .vq-adjust-slot');
  const [x, y] = await center(slots.nth(1));
  const [left] = await center(slots.first());
  const waitAt = extra => page.waitForFunction(({ left, extra }) => {
    const r = document.querySelector('#C08 .vq-adjust-slide').getBoundingClientRect();
    const dx = r.left + r.width / 2 - left;
    return extra ? dx < -6 && dx > -17 : Math.abs(dx) < .1;
  }, { left, extra });
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(left - 80, y);
  await waitAt(true);
  assert.deepEqual(await checked(page, 'C08'), ['周']);
  await page.mouse.up();
  assert.deepEqual(await checked(page, 'C08'), ['日']);
  await page.waitForFunction(() => !document.querySelector('#C08 canvas'));
  await waitAt(false);
  await page.mouse.move(left, y);
  await page.mouse.down();
  await page.mouse.move(left - 80, y);
  await waitAt(true);
  await page.locator('[data-grade=L0]').evaluate(node => node.click());
  await waitAt(false);
  await page.mouse.up();
  assert.deepEqual(await checked(page, 'C08'), ['日']);
  await page.locator('[data-grade=L1]').evaluate(node => node.click());
}

// During a hold the central label stays readable. During the crossing only
// the letters near the two caps are pulled apart and split into colors.
async function ink(page) {
  return page.locator('#C08 canvas.vq-adjust-glyphs').evaluate(canvas => {
    const bounds = canvas.getBoundingClientRect();
    const slot = document.querySelectorAll('#C08 .vq-adjust-slot')[1].getBoundingClientRect();
    const { width, height } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const x0 = Math.floor((slot.left - bounds.left) * width / bounds.width);
    const x1 = Math.floor((slot.right - bounds.left) * width / bounds.width);
    let top = height, bottom = 0, chroma = 0, pixels = 0, ghost = 0;
    for (let x = x0; x < x1; x++) {
      for (let y = 0; y < height; y++) {
        const i = (y * width + x) * 4;
        const alpha = data[i + 3];
        if (alpha > 128) {
          pixels++;
          top = Math.min(y, top);
          bottom = Math.max(y, bottom);
        }
        if (alpha > 15 && Math.abs(data[i] - data[i + 2]) > 88) chroma++;
        if ((y < height * .21 || y > height * .79) && alpha > 15) ghost++;
      }
    }
    return { pixels, height: bottom - top, chroma, ghost };
  });
}

async function moveTo(page, x, y) {
  await page.mouse.move(x, y);
  await page.waitForFunction(target => {
    const rect = document.querySelector('#C08 .vq-adjust-slide').getBoundingClientRect();
    return Math.abs(rect.left + rect.width / 2 - target) < 2;
  }, x);
  await page.waitForFunction(() => {
    const el = document.querySelector('#C08 .vq-adjust-thumb');
    return document.documentElement.dataset.tier !== 'L1' ||
      Math.abs(new DOMMatrix(getComputedStyle(el).transform).a - 1.32) < .002;
  });
  assert.equal(await page.locator('html').getAttribute('data-tier'),'L1','Segment drag lost its active tier');
}

async function liftedRail(page) {
  const sample = await page.locator('#C08 .vq-segment-seam').evaluate(canvas => {
    const host = canvas.closest('.vq-adjust-segments');
    const box = canvas.getBoundingClientRect();
    const track = getComputedStyle(host,'::before');
    const rail = host.offsetHeight-parseFloat(track.top)-parseFloat(track.bottom);
    const slot = host.querySelector('label').getBoundingClientRect().width;
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d').getImageData(0,0,width,height);
    let split = 0, centre = 0;
    for (let y=0,k=0;y<height;y++) for (let x=0;x<width;x++,k+=4) {
      if (!data[k+3]) continue;
      if (Math.abs(y/height-.5)<.2 && Math.abs(x/width-.5)<.25) centre++;
      if (data[k+3]>18 && Math.abs(data[k]-data[k+2])>25) split++;
    }
    return { split, centre, h:box.height/rail, w:box.width/slot };
  });
  assert(sample.h>1.14 && sample.h<1.36 && sample.w>1.12 && sample.w<1.37, JSON.stringify(sample));
  assert(sample.split>4 && sample.centre===0, JSON.stringify(sample));
}

async function segments(page) {
  const slots = page.locator('#C08 .vq-adjust-slot');
  const [x, y] = await center(slots.nth(1));
  const [end] = await center(slots.nth(2));
  await page.locator('[data-grade=L1]').evaluate(button => button.click());
  await slots.nth(1).locator('input').focus();
  await page.mouse.move(x, y);
  // The slot's implicit touch capture can transfer to the whole rail.
  // Losing it on the child must not cancel a live parent gesture.
  await slots.nth(1).evaluate(slot => {
    const rail = slot.closest('[data-adjust]');
    rail.addEventListener('pointerdown', ({ pointerId }) => {
      slot.dispatchEvent(new PointerEvent('lostpointercapture',{ bubbles:true, pointerId }));
    }, { once:true });
  });
  await page.mouse.down();
  await page.waitForFunction(() => Number(document.querySelector('#C08 .vq-adjust-thumb')
    .style.getPropertyValue('--vq-lens-glow')) > 0.99);
  const held = await ink(page);
  await liftedRail(page);
  await moveTo(page, x + (end - x) * .55, y);
  const crossing = await ink(page);
  if (process.argv.includes('--visual')) {
    const engine = page.context().browser().browserType().name();
    await page.locator('#C08').screenshot({ path: 'artifacts/' + engine + '-crossing.png' });
  }
  await moveTo(page, end, y);
  const clear = await ink(page);
  console.log('Segmented glyphs', { held, crossing, clear });
  assert.ok(clear.pixels > 0 && Math.abs(held.height - clear.height) <= 1);
  assert.equal(held.ghost + clear.ghost + held.chroma + clear.chroma, 0);
  assert.ok(crossing.chroma > 5 && crossing.height > held.height, 'Only the curved rim splits the glyph');
  assert.ok(crossing.height <= held.height * 1.3 + 1 && crossing.chroma < held.pixels / 2,
    'The rim must not pull the whole letter into a tall coloured streak');
  await page.mouse.up();
  assert.deepEqual(await checked(page, 'C08'), ['月']);
  assert.equal(await page.evaluate(() => document.activeElement.value), '月');
  await page.waitForFunction(() => !document.querySelector('#C08 canvas'));
  await page.keyboard.press('ArrowLeft');
  assert.deepEqual(await checked(page, 'C08'), ['周']);
  assert.equal(await page.evaluate(() => document.activeElement.value), '周');
}

async function retargetSegments(page) {
  const control = page.locator('#C08 .vq-adjust-segments');
  assert.deepEqual(await checked(page, 'C08'), ['日']);
  // Interrupt a long trip with a nearer goal still ahead of the lens.
  // Both changes happen in one task, before the next presentation frame.
  const fraction = await control.evaluate(host => {
    const slots = host.querySelectorAll('input');
    const slide = host.querySelector('.vq-adjust-slide');
    const midpoint = node => {
      const box = node.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    const origin = midpoint(slide);
    slots[3].click();
    slots[2].click();
    return (midpoint(slide) - origin) / (midpoint(slots[2]) - origin);
  });
  assert.ok(Math.abs(fraction) < .65, 'Reversing the target must not teleport the lens');
  assert.deepEqual(await checked(page, 'C08'), ['月']);
  await page.waitForFunction(() => {
    const slide = document.querySelector('#C08 .vq-adjust-slide').getBoundingClientRect();
    const target = document.querySelector('#C08 input:checked').getBoundingClientRect();
    return Math.abs(slide.x - target.x) < .2 && !document.querySelector('#C08 canvas');
  });
}

async function rebindRtl(page) {
  for (const id of ['C04', 'C05']) {
    const card = page.locator('#' + id);
    await card.locator('.lab-stage').evaluate(stage => { stage.dir = 'rtl'; });
    await card.locator('.lab-reset').click();
    const track = card.locator('.vq-adjust-path');
    if (id === 'C04') {
      const [x, y] = await center(track, .38);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(...await center(track, .9));
      await page.mouse.up();
    } else await page.mouse.click(...await center(track, 0.9));
    assert.equal(await card.locator('input[type="range"]').first().inputValue(), '10');
    assert.equal(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    if (id === 'C05') {
      const [x, y] = await center(track, .9);
      const { width } = await track.boundingBox();
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + .1 * width + 60, y);
      await page.waitForFunction(() => new DOMMatrix(document.querySelector('#C05 .vq-adjust-slide').style.transform).m41 > 6);
      assert.equal(await card.locator('input[type="range"]').first().inputValue(), '0');
      await page.keyboard.press('Escape');
      await page.mouse.up();
      assert.equal(await card.locator('input[type="range"]').first().inputValue(), '10');
    }
  }
}

async function releaseInk(page) {
  const slots = page.locator('#C08 .vq-adjust-slot');
  const [x, y] = await center(slots.nth(1));
  const [target] = await center(slots.nth(2));
  const control = page.locator('#C08 [data-adjust="segments"]');
  const tier = name => page.locator('[data-grade=' + name + ']').evaluate(button => button.click());
  await tier('L1');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await control.locator('canvas.vq-adjust-glyphs').waitFor({ state: 'attached' });
  await tier('L0');
  await page.waitForFunction(() => !document.querySelector('#C08 canvas'));
  assert.equal(await control.getAttribute('data-glyphs'), null);
  await page.mouse.move(target, y);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.deepEqual(await checked(page, 'C08'), ['周']);
  assert.equal(await control.getAttribute('data-holding'), null);
  await tier('L1');
}

export async function check(page) {
  await switches(page);
  await sliders(page);
  await range(page);
  await segments(page);
  await releaseInk(page);
  await pullSegments(page);
  await retargetSegments(page);
  await pullRange(page);
  await rebindRtl(page);
}
