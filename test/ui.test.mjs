import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');

test('every element id used by app.js exists in index.html', () => {
  const html = read('index.html');
  const ids = [...read('app.js').matchAll(/querySelector\('#([\w-]+)'\)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(ids)].filter(id => !html.includes(`id="${id}"`)), []);
});
