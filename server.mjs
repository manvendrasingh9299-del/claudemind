import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { loadReplay } from './lib/transcript.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const host = '127.0.0.1';
const port = Number(process.env.PORT || 4174);
const maxBodyBytes = 2 * 1024 * 1024;
const maxEvents = 250;
const maxProjectNodes = 1500;
const clients = new Set();
const events = [];
const sessions = new Map();
let nextId = 1;
let projectGraph = { name: '', branch: '', status: '', files: [], edges: [] };

function safeString(value, max = 180) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function normalizeHook(input) {
  const hook = safeString(input.hook_event_name || input.hookEventName || 'Unknown', 48);
  const tool = safeString(input.tool_name, 48);
  const toolInput = input.tool_input && typeof input.tool_input === 'object' ? input.tool_input : {};
  const sessionId = safeString(input.session_id || input.sessionId || 'session', 120);
  const rawPath = safeString(toolInput.file_path || toolInput.path || input.file_path, 512);
  const file = rawPath ? path.basename(rawPath) : '';
  let kind = 'activity';
  let summary = 'Claude Code activity';
  let status = 'info';

  if (hook === 'SessionStart') {
    kind = 'session'; summary = 'Claude Code session started'; status = 'active';
    sessions.set(sessionId, 'active');
  } else if (hook === 'SessionEnd') {
    kind = 'session'; summary = 'Claude Code session ended'; status = 'complete';
    sessions.delete(sessionId);
  } else if (hook === 'UserPromptSubmit') {
    kind = 'prompt'; summary = 'A prompt was submitted'; status = 'active';
    sessions.set(sessionId, 'active');
  } else if (hook === 'PreToolUse') {
    kind = 'tool'; summary = `${tool || 'Tool'} started`; status = 'running';
    sessions.set(sessionId, 'active');
  } else if (hook === 'PostToolUse') {
    kind = 'tool'; summary = `${tool || 'Tool'} completed`; status = 'complete';
  } else if (hook === 'PostToolUseFailure') {
    kind = 'tool'; summary = `${tool || 'Tool'} failed`; status = 'error';
  } else if (hook === 'Stop') {
    kind = 'turn'; summary = 'Claude finished responding'; status = 'idle';
    if (sessions.has(sessionId)) sessions.set(sessionId, 'idle');
  } else if (hook === 'StopFailure') {
    kind = 'turn'; summary = 'Claude response stopped with an error'; status = 'error';
  }

  if (file && ['Read', 'Edit', 'Write', 'NotebookEdit'].includes(tool)) {
    summary = `${tool === 'Read' ? 'Read' : tool === 'Edit' || tool === 'NotebookEdit' ? 'Edited' : 'Wrote'} ${file}`;
  }

  return {
    id: nextId++,
    at: new Date().toISOString(),
    hook,
    kind,
    summary,
    status,
    tool,
    file,
    changed: ['Edit', 'Write', 'NotebookEdit'].includes(tool),
    cwd: safeString(input.cwd, 512),
    sessionId
  };
}

function send(client, type, data) {
  client.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
}

function publish(event) {
  events.push(event);
  if (events.length > maxEvents) events.shift();
  for (const client of clients) send(client, 'activity', event);
  for (const client of clients) send(client, 'status', currentStatus());
}

function currentStatus() {
  return { connected: true, activeSessions: sessions.size, workingSessions: [...sessions.values()].filter(state => state === 'active').length };
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBodyBytes) throw Object.assign(new Error('Request body too large'), { statusCode: 413 });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${host}:${port}`);
  const origin = req.headers.origin;
  const allowedHost = req.headers.host === `${host}:${port}` || req.headers.host === `localhost:${port}`;
  if (!allowedHost) { res.writeHead(403).end('Forbidden'); return; }
  if (origin && ![`http://${host}:${port}`, `http://localhost:${port}`].includes(origin)) {
    res.writeHead(403).end('Forbidden'); return;
  }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    try {
      const html = await readFile(path.join(root, 'public', 'index.html'));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html);
    } catch { res.writeHead(500).end('Could not load the interface'); }
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/replay') {
    const replay = await loadReplay().catch(() => null);
    res.writeHead(replay ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(replay));
    return;
  }
  const staticFiles = new Map([
    ['/replay', ['public/replay.html', 'text/html; charset=utf-8']],
    ['/replay.js', ['public/replay.js', 'text/javascript; charset=utf-8']],
    ['/graph-view.js', ['public/graph-view.js', 'text/javascript; charset=utf-8']],
    ['/styles.css', ['public/styles.css', 'text/css; charset=utf-8']],
    ['/app.js', ['public/app.js', 'text/javascript; charset=utf-8']],
  ]);
  if (req.method === 'GET' && staticFiles.has(url.pathname)) {
    const [file, contentType] = staticFiles.get(url.pathname);
    try {
      const content = await readFile(path.join(root, file));
      res.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(content);
    } catch { res.writeHead(404).end('Not found'); }
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/health') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(currentStatus()));
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/project') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(projectGraph));
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write('retry: 2000\n\n');
    clients.add(res);
    send(res, 'snapshot', events);
    send(res, 'status', currentStatus());
    send(res, 'project', projectGraph);
    res.on('close', () => clients.delete(res));
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/project') {
    if (!req.headers['content-type']?.includes('application/json')) { res.writeHead(415).end('Expected JSON'); return; }
    try {
      const payload = await readJson(req);
      if (!payload || typeof payload !== 'object' || !Array.isArray(payload.files) || !Array.isArray(payload.edges)) throw new Error('Invalid project graph');
      const files = payload.files.slice(0, maxProjectNodes).filter(file => {
        if (!file || typeof file.path !== 'string' || file.path.length > 240) return false;
        const parts = file.path.replaceAll('\\', '/').split('/');
        return !file.path.startsWith('/') && !parts.includes('..') && !parts.includes('');
      }).map(file => ({ path: file.path.replaceAll('\\', '/'), type: file.type === 'folder' ? 'folder' : 'file', language: safeString(file.language, 32) }));
      const fileSet = new Set(files.map(file => file.path));
      const edges = payload.edges.slice(0, maxProjectNodes * 4).filter(edge => fileSet.has(edge?.from) && fileSet.has(edge?.to)).map(edge => ({ from: edge.from, to: edge.to }));
      projectGraph = { name: safeString(payload.name, 100), branch: safeString(payload.branch, 120), status: safeString(payload.status, 160), files, edges };
      for (const client of clients) send(client, 'project', projectGraph);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ files: files.length, edges: edges.length }));
    } catch {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('Invalid project graph');
    }
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/hooks') {
    if (!req.headers['content-type']?.includes('application/json')) { res.writeHead(415).end('Expected JSON'); return; }
    try {
      const payload = await readJson(req);
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Expected an event object');
      const event = normalizeHook(payload);
      publish(event);
      res.writeHead(204).end();
    } catch (error) {
      res.writeHead(error.statusCode || 400, { 'content-type': 'text/plain; charset=utf-8' }).end(error.statusCode === 413 ? 'Request body too large' : 'Invalid hook event');
    }
    return;
  }
  res.writeHead(404).end('Not found');
});

server.listen(port, host, () => console.log(`ClaudeMind listening at http://${host}:${port}`));
setInterval(() => { for (const client of clients) client.write(': keep-alive\n\n'); }, 20000).unref();
