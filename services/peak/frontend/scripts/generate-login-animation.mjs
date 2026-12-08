import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Original vector composition for Peak. No stock art, images, fonts or expressions.
const color = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
const fixed = k => ({ a: 0, k });
const looped = (start, end) => ({ a: 1, k: [
  { t: 0, s: start, e: end, o: { x: .42, y: 0 }, i: { x: .58, y: 1 } },
  { t: 90, s: end, e: start, o: { x: .42, y: 0 }, i: { x: .58, y: 1 } },
  { t: 180, s: start },
] });
const stroke = (hex, width) => ({ ty: 'st', c: fixed(color(hex)), o: fixed(100), w: fixed(width), lc: 2, lj: 2 });
const fill = hex => ({ ty: 'fl', c: fixed(color(hex)), o: fixed(100), r: 1 });
const layer = (name, position, shapes, { rotation = 0, drift = [0, 36], opacity = 100 } = {}) => ({
  ddd: 0, ind: 0, ty: 4, nm: name, sr: 1, ip: 0, op: 180, st: 0, bm: 0,
  ks: {
    o: fixed(opacity), r: drift.every(value => value === 0) ? fixed(rotation) : looped([rotation - 3], [rotation + 3]),
    p: looped([...position, 0], [position[0] + drift[0] * .45, position[1] + drift[1] * .45, 0]),
    a: fixed([0, 0, 0]), s: fixed([100, 100, 100]),
  },
  shapes: [{ ty: 'gr', nm: name, it: [...shapes, { ty: 'tr', p: fixed([0, 0]), a: fixed([0, 0]), s: fixed([100, 100]), r: fixed(0), o: fixed(100), sk: fixed(0), sa: fixed(0) }] }],
});
const ellipse = size => ({ ty: 'el', d: 1, s: fixed(size), p: fixed([0, 0]) });
const ring = (name, position, hex, options) => layer(name, position, [
  { ty: 'rc', d: 1, s: fixed([176, 246]), p: fixed([0, 0]), r: fixed(86) }, stroke(hex, 42),
], options);
const composition = {
  v: '5.12.2', fr: 30, ip: 0, op: 180, w: 600, h: 720,
  nm: 'Peak — Connected forms (original)', ddd: 0, assets: [],
  layers: [
    layer('Small orbit', [461, 238], [ellipse([23, 23]), fill('#596550')], { drift: [12, -20] }),
    layer('Quiet spark', [149, 466], [{ ty: 'sr', sy: 1, d: 1, pt: fixed(4), p: fixed([0, 0]), r: fixed(0), or: fixed(22), os: fixed(0), ir: fixed(8), is: fixed(0) }, fill('#C4AA80')], { rotation: 18, drift: [-12, 12] }),
    ring('Olive connection', [344, 386], '#74876B', { rotation: -36, drift: [18, 26] }),
    ring('Sand connection', [245, 282], '#D9C7A6', { rotation: -36, drift: [-18, -26] }),
    layer('Soft ground', [300, 565], [ellipse([264, 18]), fill('#4E5A44')], { opacity: 7, drift: [0, 0] }),
  ].map((item, index) => ({ ...item, ind: index + 1 })),
  markers: [],
};
const destination = fileURLToPath(new URL('../public/animations/connected-forms.json', import.meta.url));
mkdirSync(fileURLToPath(new URL('../public/animations/', import.meta.url)), { recursive: true });
writeFileSync(destination, JSON.stringify(composition));
console.log('Generated original connected-forms.json');

// A simple profile glyph: brief reveal only; no face, gaze, hands or form interaction.
const profileLayer = (name, shapes, position) => ({
  ...layer(name, position, shapes, { drift: [0, 5] }),
  op: 46,
  ks: {
    o: { a: 1, k: [{ t: 0, s: [0], e: [100], o: { x: .2, y: 0 }, i: { x: .3, y: 1 } }, { t: 24, s: [100] }] },
    r: fixed(0), p: { a: 1, k: [{ t: 0, s: [position[0], position[1] + 5, 0], e: [...position, 0], o: { x: .2, y: 0 }, i: { x: .3, y: 1 } }, { t: 30, s: [...position, 0] }] },
    a: fixed([0, 0, 0]), s: fixed([100, 100, 100]),
  },
});
const profile = {
  v: '5.12.2', fr: 30, ip: 0, op: 46, w: 96, h: 96,
  nm: 'Peak — Profile icon (original)', ddd: 0, assets: [], markers: [],
  layers: [
    profileLayer('Head outline', [ellipse([22, 22]), stroke('#68785F', 2.8)], [48, 34]),
    profileLayer('Shoulders outline', [{ ty: 'sh', ks: fixed({
      c: false, v: [[27, 72], [48, 55], [69, 72]],
      i: [[0, 0], [-12, 0], [0, -10]], o: [[0, -10], [12, 0], [0, 0]],
    }) }, stroke('#68785F', 2.8)], [0, 0]),
  ].map((item, index) => ({ ...item, ind: index + 1 })),
};
writeFileSync(fileURLToPath(new URL('../public/animations/profile-icon.json', import.meta.url)), JSON.stringify(profile));
console.log('Generated original profile-icon.json');
