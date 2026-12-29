'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { convert, parsePath, parseColor } = require('../src/design-to-coreldraw.js');
const sample = fs.readFileSync(path.join(__dirname, '../examples/sample-flyer.svg'), 'utf8');
const svg = (body, attrs) => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs || 'width="100mm" height="100mm" viewBox="0 0 100 100"'}>${body}</svg>`;
const items = (body, opt) => convert(svg(body), opt).layout.items;

test('the sample keeps its print size, and wrapped text is one frame', () => {
  const r = convert(sample);
  assert.ok(Math.abs(r.layout.page.width - 148) < 1e-6);
  assert.ok(Math.abs(r.layout.page.height - 210) < 1e-6);
  assert.equal(r.layout.items.find((i) => i.name === 'Headline').text, 'Slow\nmornings.');
  assert.equal(r.layout.items.filter((i) => i.type === 'text').length, 7);
  assert.deepEqual(r.warnings, []);
});

test('the macro is plain ASCII with safe line lengths, and the naira sign survives', () => {
  const { vba } = convert(sample);
  assert.match(vba, /^[\x09\x0a\x0d\x20-\x7e]*$/);
  assert.match(vba, /ChrW\(8358\)/);
  for (const l of vba.split('\r\n')) assert.ok(l.length < 1000);
});

test('quotes, emoji and long text are written safely', () => {
  const text = 'He said "hi" \u{1F600} ' + 'word '.repeat(400);
  const { vba } = convert(JSON.stringify({ page: { width: 100, height: 100 }, items: [{ type: 'text', x: 0, y: 0, w: 90, h: 90, text }] }));
  assert.match(vba, /He said ""hi""/);
  assert.match(vba, /ChrW\(-10179\) & ChrW\(-8704\)/);
  for (const l of vba.split('\r\n')) assert.ok(l.length < 1000);
});

test('big designs are split into several procedures', () => {
  const d = 'M0 0' + 'L1 1 2 0'.repeat(1500);
  const { vba } = convert(svg(`<path d="${d}"/>`));
  assert.ok((vba.match(/Private Sub DC_Part\d+/g) || []).length > 5);
});

test('paths: relative, smooth, arcs with packed flags', () => {
  assert.deepEqual(parsePath('m10 10h5v5z'), [['M', 10, 10], ['L', 15, 10], ['L', 15, 15], ['Z']]);
  const s = parsePath('M0 0C0 1 1 2 2 2S4 3 4 4');
  assert.deepEqual(s[2].slice(1, 3), [3, 2]);
  const arc = parsePath('M0 0a5 5 0 0110 0');
  assert.deepEqual(arc[arc.length - 1].slice(5), [10, 0]);
  assert.ok(Math.abs(arc[1][6] + 5) < 1e-9);
});

test('transforms, classes and inherited styles', () => {
  const [r] = items('<style>.a{fill:#ff0000}</style><g transform="translate(10 5) scale(2)"><rect class="a" x="1" y="1" width="4" height="3"/></g>');
  assert.deepEqual([r.x, r.y, r.w, r.h].map((n) => Math.round(n * 1e6) / 1e6), [12, 7, 8, 6]);
  assert.deepEqual(r.fill.rgb, [255, 0, 0]);
  assert.equal(items('<rect transform="rotate(30)" width="5" height="5"/>')[0].type, 'path');
});

test('reflow joins wrapped lines, and leaves them alone when off', () => {
  const t = '<text font-size="4"><tspan x="0" y="10">A long first line here</tspan><tspan x="0" y="15">and the end</tspan></text>';
  assert.equal(items(t, { reflow: true })[0].text, 'A long first line here and the end');
  assert.equal(items(t)[0].text, 'A long first line here\nand the end');
});

test('page width setting scales everything', () => {
  const r = convert(svg('<text x="0" y="50" font-size="10">Hi</text>'), { widthMm: 200 });
  assert.equal(r.layout.page.height, 200);
  assert.ok(Math.abs(r.layout.items[0].size - (20 * 72) / 25.4) < 1e-6);
});

test('exact CMYK values are kept', () => {
  assert.deepEqual(parseColor({ cmyk: [0, 100, 90, 5] }).cmyk, [0, 100, 90, 5]);
  const { vba } = convert(JSON.stringify({ page: { width: 9, height: 5 }, items: [{ type: 'rect', x: 0, y: 0, w: 9, h: 5, fill: { cmyk: [0, 100, 90, 5] } }] }));
  assert.match(vba, /DC_Cmyk\(0, 100, 90, 5\)/);
});

test('problems are reported in plain words', () => {
  assert.match(convert(svg('<path d="M0 0H5V5Z"/>')).warnings[0], /No live text/);
  assert.match(convert(svg('<image width="5" height="5" href="a.png"/><rect width="1" height="1"/>')).warnings.join(), /placeholder/);
  assert.throws(() => convert('hello'), /not an SVG/);
  assert.throws(() => convert(''), /empty/);
});

test('every macro credits its maker without adding anything to the design', () => {
  const r = convert(sample);
  assert.match(r.vba, /James Paul from Top Notch Creator/);
  assert.match(r.vba, /www\.topnotchcreator\.com/);
  assert.ok(!r.layout.items.some((i) => /topnotch/i.test(i.text || '')));
});
