#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const { convert, lengthToMm } = require('../src/design-to-coreldraw.js');

const args = process.argv.slice(2);
const files = [];
const options = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--cmyk') options.color = 'cmyk';
  else if (args[i] === '--reflow') options.reflow = true;
  else if (args[i] === '--width') {
    options.widthMm = lengthToMm(args[++i]);
    if (!(options.widthMm > 0)) fail('--width needs a size such as 210mm or 8.5in');
  } else if (args[i].startsWith('--')) fail('Unknown option ' + args[i]);
  else files.push(args[i]);
}
if (!files.length) fail('Usage: design-to-coreldraw design.svg [output.bas] [--width 210mm] [--cmyk] [--reflow]');

function fail(msg) { console.error(msg); process.exit(1); }

const out = files[1] || path.join(path.dirname(files[0]), path.parse(files[0]).name + '.bas');
try {
  const r = convert(fs.readFileSync(files[0], 'utf8'), options);
  fs.writeFileSync(out, r.vba, 'latin1');
  console.log(`Saved ${out} (${r.layout.items.length} objects)`);
  r.warnings.forEach((w) => console.log('Check: ' + w));
} catch (e) { fail(e.message); }
