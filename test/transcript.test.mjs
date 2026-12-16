import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscript } from '../lib/transcript.mjs';

test('keeps only safe fields and summarizes the session', () => {
  const lines = [
    { timestamp: '2026-01-01T10:00:00Z', message: { content: [{ type: 'tool_use', id: 'a', name: 'Edit', input: { file_path: '/secret/dir/app.js', new_string: 'private' } }] } },
    { timestamp: '2026-01-01T10:02:00Z', message: { content: [{ type: 'tool_use', id: 'b', name: 'Bash', input: { command: 'private' } }] } },
    { timestamp: '2026-01-01T11:00:00Z', message: { content: [{ type: 'tool_result', tool_use_id: 'b', is_error: true }] } }
  ];
  const result = parseTranscript(lines.map(l => JSON.stringify(l)).join('\n') + '\nnot json');
  assert.doesNotMatch(JSON.stringify(result), /private|secret/);
  assert.deepEqual(result.summary, { activeMinutes: 7, calls: 2, changed: 1, failed: 1, top: { file: 'app.js', count: 1 } });
});
