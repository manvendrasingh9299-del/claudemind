const endpoint = process.env.CLAUDEMIND_ENDPOINT || 'http://127.0.0.1:4174/api/hooks';
let raw = '';
for await (const chunk of process.stdin) {
  raw += chunk;
  if (raw.length > 256 * 1024) process.exit(0);
}

try {
  const input = JSON.parse(raw);
  const filePath = input.tool_input?.file_path || input.tool_input?.path;
  const fileName = typeof filePath === 'string' ? filePath.split(/[\\/]/).pop() : undefined;
  const event = {
    hook_event_name: input.hook_event_name,
    session_id: input.session_id,
    cwd: input.cwd,
    tool_name: input.tool_name,
    tool_input: fileName ? { file_path: fileName } : undefined
  };
  await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(event),
    signal: AbortSignal.timeout(1200)
  });
} catch {
  // This hook is configured as async and must never affect Claude Code work.
}
