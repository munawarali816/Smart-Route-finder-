/**
 * Builds dist/smart-route-finder.html: the whole app (CSS + all scripts + data) in ONE file.
 * Handy for emailing the project or for a USB stick.
 *
 * Usage:  node tools/build-single-file.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const rootDir = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

html = html.replace(/<link rel="stylesheet" href="(?!https?:)([^"]+)">/g, (_, href) =>
  `<style>\n${fs.readFileSync(path.join(rootDir, href), 'utf8')}\n</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) =>
  `<script>\n${fs.readFileSync(path.join(rootDir, src), 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`);

fs.mkdirSync(path.join(rootDir, 'dist'), { recursive: true });
const out = path.join(rootDir, 'dist', 'smart-route-finder.html');
fs.writeFileSync(out, html);
console.log(`Wrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);
