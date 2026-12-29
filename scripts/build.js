'use strict';
// Puts the converter and the sample inside one HTML file, so it works offline with a double click.
const fs = require('fs');
const path = require('path');
const at = (p) => path.join(__dirname, '..', p);
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync(at('web/template.html'), 'utf8')
  .replace('/*LIB*/', () => safe(fs.readFileSync(at('src/design-to-coreldraw.js'), 'utf8')))
  .replace('/*SAMPLE*/', () => safe(JSON.stringify(fs.readFileSync(at('examples/sample-flyer.svg'), 'utf8'))));
fs.writeFileSync(at('index.html'), html);
console.log('Built index.html');
