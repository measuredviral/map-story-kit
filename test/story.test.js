import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chunks, prepare, toSrt } from '../src/story.js';
import { WORLD, countries, kmToUnits, project } from '../src/geo.js';
import { makePainter } from '../src/draw.js';

const errorsOf = (raw) => { try { prepare(raw); return ''; } catch (e) { assert.ok(e.friendly, e.stack); return e.message; } };

test('the example story is valid and its subtitles cover every word', () => {
  const s = prepare(JSON.parse(readFileSync(new URL('../examples/chokepoints.json', import.meta.url))));
  for (const scene of s.scenes) {
    const c = chunks(scene);
    assert.equal(c.map((x) => x.text).join(' '), scene.say);
    assert.ok(Math.abs(c.at(-1).to - (scene.start + scene.seconds)) < 1e-6);
  }
  assert.match(toSrt(s), /^1\n00:00:00,000 --> /);
});
test('a figure without a source is refused', () => {
  assert.match(errorsOf({ scenes: [{ say: 'It is 40 km.' }] }), /no "source"/);
  assert.match(errorsOf({ scenes: [{ say: 'x', number: { value: 3 } }] }), /no "source"/);
  assert.equal(errorsOf({ scenes: [{ say: 'It is 40 km.', source: 'EIA' }] }), '');
});
test('mistakes are explained, all at once', () => {
  const e = errorsOf({ scenes: [{ say: 'a', highlight: ['Irann'], pins: ['Nowhere'], zoom: 3 }, { view: { center: [200, 0] } }] });
  for (const part of [/Did you mean.*Iran/, /"Nowhere" is not in "places"/, /unknown key "zoom"/, /width_km/, /a point is/]) assert.match(e, part);
  assert.match(errorsOf({}), /at least one scene/);
});
test('map maths', () => {
  assert.deepEqual(project([0, 0]).map(Math.round), [WORLD / 2, WORLD / 2]);
  assert.ok(Math.abs(kmToUnits(40075, 0) - WORLD) < 1);
  assert.ok(kmToUnits(100, 60) > 1.9 * kmToUnits(100, 0));
});
test('no country has a jump across the map', () => {
  for (const level of ['110m', '50m', '10m']) assert.ok(countries(level).length > 170);
  const c = makePainter(prepare({ subtitles: false, scenes: [{ seconds: 2 }] }), 960)(1), d = c.getContext('2d').getImageData(0, 0, 960, 540).data;
  const land = (x, y) => d[(y * 960 + x) * 4] > 150; // mid Pacific and south Atlantic must stay sea
  assert.ok(!land(20, 378) && !land(400, 378) && !land(80, 380));
});
