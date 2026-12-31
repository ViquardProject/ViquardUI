import test from 'node:test';
import assert from 'node:assert/strict';
import { intent, project, scale, toggleDraft } from '../dist/packages/core/adjust.js';
import { filteredSpeed, spring } from '../dist/packages/core/adjust-motion.js';
import { edgePull, recoilMs } from '../dist/packages/core/elastic.js';
import { rangeMarkup, segmentsMarkup, sliderMarkup, switchMarkup } from '../dist/packages/components/adjust.js';

test('visual overtravel resists either pull, crosses home once visibly and goes idle', () => {
  for (const sign of [-1, 1]) for (const hz of [60, 120, 144]) {
    const edge = edgePull();
    edge.set(sign * 40, 14, 0);
    const near = edge.tick(600) * sign;
    edge.set(sign * 80, 14, 600);
    const far = edge.tick(1200) * sign;
    assert(near > 0 && near < far && far < 14 && far < 2 * near);
    assert(!edge.busy() && edge.strain() > .5, 'a stationary pull needs no frames');
    edge.set(undefined, 14, 1200);
    assert.equal(edge.tick(1200) * sign, far);
    let crossed = false;
    for (let n = 1; n <= Math.ceil(hz * recoilMs / 1000); n++) {
      const x = edge.tick(1200 + 1000 * n / hz) * sign;
      if (x < -1 && edge.strain() < 0) crossed = true;
      assert(Math.abs(x) <= far);
    }
    assert(crossed && !edge.busy());
    assert.equal(edge.tick(2000), 0);
  }
});

test('a moving lens hands off its velocity, can be caught and clears on reduced motion', () => {
  const edge = edgePull();
  edge.set(96, 16, 0);
  const moving = edge.tick(28);
  edge.set(undefined, 16, 28);
  assert(edge.tick(38) > moving, 'immediately after release the velocity still points outwards');
  const caught = edge.tick(108);
  edge.set(-80, 16, 108);
  assert.equal(edge.tick(108), caught);
  assert(edge.tick(203) < 0);
  assert.equal(edge.tick(203, true), 0);
  assert(!edge.busy());
  assert.equal(edge.tick(904), 0);
});

test('a rapid reversal keeps the shape continuous and the rebound within its allowance', () => {
  const edge = edgePull();
  edge.set(-10000, 16, 0);
  edge.tick(600);
  const held = edge.strain();
  edge.set(10000, 16, 600);
  assert.equal(edge.strain(), held);
  edge.set(undefined, 16, 627);
  for (let ms = 0; ms <= recoilMs; ms++) assert(Math.abs(edge.tick(627 + ms)) <= 16);
});

test('M01 keeps grab offset, RTL and final pointer coordinates', () => {
  const track = scale({ min: 0, max: 100, step: 1 });
  assert.equal(track.fromRatio(project(125, 5, 20, 220)), 50);
  assert.equal(track.fromRatio(project(185, 5, 20, 220)), 80);
  assert.equal(track.fromRatio(project(185, 5, 220, 20)), 20);
  assert.equal(project(444, 0, 0, 221.5), 1);
  assert.equal(project(0, 0, 0, 0), null);
  assert.equal(project(NaN, 0, 0, 1), null);
  assert.equal(project(-1, 0, 4, 55), 0);
  for (const [x, value] of [[228, 90], [158, 55], [128, 40]]) {
    assert.equal(track.fromRatio(project(x, 0, 48, 248)), value);
  }
});

test('decimal and negative scales use integer tick indexes', () => {
  const domain = scale({ min: -0.3, max: 0.71, step: 0.1 });
  assert.equal(domain.max, 0.7);
  assert.equal(domain.snap(0.1 + 0.2), 0.3);
  assert.equal(domain.snap(-44), -0.3);
  assert.equal(domain.fromRatio(0.7), 0.4);
  assert.equal(domain.ratio(0.4), 0.7);
  assert.equal(scale({ min: 0, max: 1e-6, step: 1e-7 }).snap(4e-7), 4e-7);
  for (const step of [0, -1, 2, NaN, Infinity, 1e-50]) {
    assert.throws(() => scale({ min: 0, max: 1, step }), RangeError);
  }
});

test('M02 intent and switch hysteresis', () => {
  assert.equal(intent(2, 12, true), 'cancel');
  assert.equal(intent(14, 2, true), 'drag');
  assert.equal(intent(4, 0, true), 'wait');
  assert.equal(intent(4, 0, false), 'drag');
  assert.equal(intent(3, 3, false), 'wait');
  assert.equal(intent(6, 6, false), 'cancel');
  assert.equal(intent(NaN, 0, false), 'cancel');
  assert.equal(toggleDraft(false, 0.53), false);
  assert.equal(toggleDraft(false, 0.56), true);
  assert.equal(toggleDraft(true, 0.48), true);
  assert.equal(toggleDraft(true, 0.44), false);
});

test('M08 analytic spring, long gaps, invalid samples and critical damping', () => {
  const critical = spring(0, 0, 1, 50, 20, 1);
  assert.ok(Math.abs(critical.x - (1 - 2 / Math.E)) < 1e-10);
  assert.ok(Math.abs(critical.v - 20 / Math.E) < 1e-10);
  const first = spring(0, 0, 1, 50, 40, 0.89);
  const second = spring(first.x, first.v, 1, 150, 40, 0.89);
  const single = spring(0, 0, 1, 200, 40, 0.89);
  assert.ok(Math.abs(single.x - second.x) < 1e-10);
  assert.ok(Math.abs(single.v - second.v) < 1e-10);
  assert.deepEqual(spring(1, 4, 0, -40, 40, 0.89), { x: 1, v: 4 });
  assert.deepEqual(spring(1, 4, 0, 1e8, 40, 0.89), { x: 0, v: 0 });
  assert.deepEqual(spring(NaN, 4, 1, 80, 40, 0.89), { x: 1, v: 0 });
  assert.deepEqual(spring(2, 4, NaN, 80, 40, 0.89), { x: 2, v: 0 });
  assert.equal(filteredSpeed(0, 35, 35), 1000 * (1 - Math.exp(-1)));
  assert.equal(filteredSpeed(4, 0, 0), 4);
  assert.equal(filteredSpeed(4, 0, 8000), 0);
  assert.equal(filteredSpeed(4, NaN, 0), 0);
});

test('static controls reject unsafe fields and have real named inputs before hydration', () => {
  assert.match(switchMarkup({ label: '<x>' }), /&lt;x&gt;/);
  assert.match(sliderMarkup({ label: '音量', value: 22 }), /input type="range"/);
  const pair = rangeMarkup({ label: '亮度', low: 10, high: 60 });
  assert.match(pair, /min="0" max="60"/);
  assert.match(pair, /min="10" max="100"/);
  assert.throws(() => rangeMarkup({ label: 'A', low: 30, high: 18 }), RangeError);
  assert.throws(() => sliderMarkup({ label: 'A', value: NaN }), RangeError);
  assert.throws(() => segmentsMarkup({ label: 'A', items: [] }), RangeError);
  const radio = segmentsMarkup({ label: 'P', items: ['a', 'b', 'c'], disabled: [0] });
  assert.match(radio, /value="b" name="P" checked/);
  assert.equal(radio.match(/ checked/g)?.length, 1);
});

test('paired editors share the snapped bounds and only the native tracks submit', () => {
  const markup = rangeMarkup({
    label: 'Gain', labels: ['Start', 'End'], entryLabel: ' value', name: 'gain',
    min: -0.3, max: 0.71, step: 0.1, low: -0.14, high: 0.24, disabled: true,
  });
  const controls = markup.match(/<input [^>]+>/g);
  assert.equal(controls.length, 4);
  for (const control of controls) {
    const editor = control.includes('type="number"');
    const start = control.includes('aria-label="Start');
    assert.match(control, start ? /min="-0.3" max="0.2" step="0.1" value="-0.1"/ :
      /min="-0.1" max="0.7" step="0.1" value="0.2"/);
    assert.equal(control.includes('name="gain"'), !editor);
    assert.equal(control.includes(' value"'), editor);
    assert.match(control, / disabled>/);
  }
  const compact = sliderMarkup({ label: 'Volume', value: 35, compact: true, trackAction: 'thumb' });
  assert.match(compact, /data-track-action="thumb"/);
  assert.doesNotMatch(compact, /type="number"/);
});
