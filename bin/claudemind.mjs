#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = process.argv[2];
if (arg === 'hooks') {
  const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
  const example = readFileSync(new URL('../claude-hooks.example.json', import.meta.url), 'utf8');
  console.log(example.replaceAll('/ABSOLUTE/PATH/TO/ClaudeMind', () => JSON.stringify(root).slice(1, -1)));
} else if (arg === 'live') {
  await import('../server.mjs');
} else {
  // Replay the last session, or the transcript file given as an argument.
  if (arg) process.env.CLAUDEMIND_TRANSCRIPT = path.resolve(arg);
  process.env.PORT ||= '4175';
  await import('../server.mjs');
  const url = `http://127.0.0.1:${process.env.PORT}/replay`;
  const [command, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore' }).on('error', () => {});
  console.log(`Replay: ${url}  (Ctrl+C to stop)`);
=======
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

if (process.argv[2] === 'hooks') {
  const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
  const example = readFileSync(new URL('../claude-hooks.example.json', import.meta.url), 'utf8');
  console.log(example.replaceAll('/ABSOLUTE/PATH/TO/ClaudeMind', () => JSON.stringify(root).slice(1, -1)));
} else {
  await import('../server.mjs');

}
