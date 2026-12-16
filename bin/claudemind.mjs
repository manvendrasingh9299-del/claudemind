#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'hooks') {
  const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
  const example = readFileSync(new URL('../claude-hooks.example.json', import.meta.url), 'utf8');
  console.log(example.replaceAll('/ABSOLUTE/PATH/TO/ClaudeMind', () => JSON.stringify(root).slice(1, -1)));
} else {
  await import('../server.mjs');
}
