import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';

const base = '/deutsch-trainer/';
const html = await readFile('dist/index.html', 'utf8');
const worker = await readFile('dist/sw.js', 'utf8');
const manifest = JSON.parse(await readFile('dist/manifest.webmanifest', 'utf8'));
assert.equal(manifest.scope, './');
assert.equal(manifest.start_url, './');
assert.equal(manifest.display, 'standalone');
assert.ok(html.includes(base + 'manifest.webmanifest'));
const assets = await readdir('dist/assets');
for (const file of ['index.html', 'manifest.webmanifest', 'icons/apple-touch-icon.png',
  ...manifest.icons.map(icon => icon.src), ...assets.filter(file => /\.(js|css)$/.test(file)).map(file => 'assets/' + file)]) {
  await readFile('dist/' + file);
  assert.ok(worker.includes(JSON.stringify(file)), `Missing precache asset: ${file}`);
}
const bundles = await Promise.all(assets.filter(file => file.endsWith('.js')).map(file => readFile('dist/assets/' + file, 'utf8')));
const runtime = bundles.join(' ');
for (const term of ['verb-sinken', 'verb-rinnen', 'verb-spielen-example-02']) {
  assert.ok(runtime.includes(term), `Missing bundled vocabulary: ${term}`);
}
const exampleFiles = await readdir('vocabulary/examples');
const authoredIds = new Set();
for (const file of exampleFiles.filter(name => name.endsWith('.json'))) {
  const groups = JSON.parse(await readFile('vocabulary/examples/' + file, 'utf8'));
  for (const examples of Object.values(groups)) {
    for (const { id } of examples) {
      assert.ok(!authoredIds.has(id), `Duplicate authored example ID: ${id}`);
      authoredIds.add(id);
      assert.ok(runtime.includes(JSON.stringify(id)), `Missing precached example: ${id}`);
    }
  }
}
assert.equal(authoredIds.size, 567);
for (const term of ['vocabulary.raw.json', 'vocabulary-audit.md', 'originalText']) {
  assert.ok(!runtime.includes(term), `Unexpected source payload: ${term}`);
}
console.log('PWA manifest, precache, and all 567 authored example IDs verified.');
