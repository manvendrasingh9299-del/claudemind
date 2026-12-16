import { readdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

const EDITS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit']);

export async function latestTranscript(dir = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude'), 'projects')) {
  let best = null;
  for (const project of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (!project.isDirectory()) continue;
    for (const name of await readdir(path.join(dir, project.name))) {
      if (!name.endsWith('.jsonl')) continue;
      const file = path.join(dir, project.name, name);
      const { mtimeMs } = await stat(file);
      if (!best || mtimeMs > best.mtimeMs) best = { file, mtimeMs };
    }
  }
  return best?.file ?? null;
}

// Keeps only tool names, file base names, timing and failures. Never prompts, commands or output.
export function parseTranscript(text) {
  const events = [], byId = new Map(), times = [];
  for (const line of text.split('\n')) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    const at = Date.parse(entry?.timestamp);
    if (at) times.push(at);
    const content = entry?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (block.type === 'tool_use' && !byId.has(block.id)) {
        const target = block.input?.file_path || block.input?.notebook_path;
        const event = { tool: block.name.startsWith('mcp__') ? 'MCP' : block.name, file: target ? String(target).split(/[\\/]/).pop() : '', failed: false };
        byId.set(block.id, event);
        events.push(event);
      } else if (block.type === 'tool_result' && block.is_error && byId.has(block.tool_use_id)) {
        byId.get(block.tool_use_id).failed = true;
      }
    }
  }
  // Gaps over five minutes count as time away.
  const activeMs = times.slice(1).reduce((sum, t, i) => sum + Math.min(Math.max(0, t - times[i]), 300000), 0);
  const visits = {};
  for (const e of events) if (e.file) visits[e.file] = (visits[e.file] || 0) + 1;
  const [top] = Object.entries(visits).sort((a, b) => b[1] - a[1]);
  return {
    events,
    summary: {
      activeMinutes: Math.round(activeMs / 60000),
      calls: events.length,
      changed: new Set(events.filter(e => EDITS.has(e.tool) && !e.failed && e.file).map(e => e.file)).size,
      failed: events.filter(e => e.failed).length,
      top: top ? { file: top[0], count: top[1] } : null
    }
  };
}

export async function loadReplay(file = process.env.CLAUDEMIND_TRANSCRIPT) {
  const source = file || await latestTranscript();
  return source ? parseTranscript(await readFile(source, 'utf8')) : null;
}
