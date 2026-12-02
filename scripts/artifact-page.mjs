// Turns the single-file build (dist-artifact/index.html) into page content for a claude.ai
// artifact: the publisher adds its own doctype/html/head/body skeleton, so we strip ours and
// keep the title, styles, font links and the inlined module script.
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync('dist-artifact/index.html', 'utf8');
const head = src.slice(src.indexOf('<head>') + 6, src.indexOf('</head>'));
const body = src.slice(src.indexOf('<body>') + 6, src.lastIndexOf('</body>'));
const keep = head
  .replace(/<meta charset[^>]*>/i, '')
  .replace(/<meta name="viewport"[^>]*>/i, '')
  .replace(/<link rel="icon"[^>]*>/i, '')
  .replace(/<title>[^<]*<\/title>/i, '');
const page = `<title>PMS Test Build</title>\n${keep.trim()}\n${body.trim()}\n`;
writeFileSync('dist-artifact/pms-test-build.html', page);
console.log(`dist-artifact/pms-test-build.html ${(page.length / 1024).toFixed(0)} KB`);
