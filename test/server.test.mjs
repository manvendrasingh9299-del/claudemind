import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

test('the bridge serves the interface', async t => {
  const server = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], { env: { ...process.env, PORT: '4999' } });
  t.after(() => server.kill());
  await once(server.stdout, 'data');
  for (const path of ['/', '/styles.css', '/app.js', '/graph-view.js']) {
    assert.equal((await fetch(`http://127.0.0.1:4999${path}`)).status, 200, path);
  }
});
