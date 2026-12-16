(async () => {
  const $ = s => document.querySelector(s);
  const canvas = $('#stage'), ctx = canvas.getContext('2d');
  const COLORS = ['#4fe3d0', '#ff5d8f', '#ffc24b', '#9b7bff', '#7ee862', '#ff8a4c'];
  const PLAY = 17, END = 23, FOOTER = 'npx github:manvendrasingh9299-del/claudemind';
  let data = await fetch('/api/replay').then(r => r.ok ? r.json() : null).catch(() => null);
  if (!data?.events.length) {
    const events = Array.from({ length: 40 }, (_, i) => ({ tool: ['Read', 'Edit', 'Bash', 'Grep'][i * 7 % 11 % 4], file: `part${i * i % 7}.js`, failed: i % 13 === 8 }));
    data = { events, summary: { activeMinutes: 12, calls: 40, changed: 5, failed: 3, top: { file: 'part1.js', count: 11 } } };
    $('#note').textContent = 'No session found, showing a sample';
  }
  const { events, summary } = data;
  const tools = [...new Set(events.map(e => e.tool))], files = [...new Set(events.map(e => e.file).filter(Boolean))];
  const alias = new Map(files.map((f, i) => [f, `file ${i + 1}${f.includes('.') ? f.slice(f.lastIndexOf('.')) : ''}`]));
  const owner = new Map();
  events.forEach(e => { if (e.file && !owner.has(e.file)) owner.set(e.file, e.tool); });
  const name = f => $('#names').checked ? f : alias.get(f);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let start = performance.now() - (still ? END * 1000 : 0), recorder = null;

  function text(value, x, y, size, color = '#e9ecf5', weight = 400) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(value, x, y, canvas.width - 80);
  }

  function dot(x, y, r, color, glow = 20) {
    ctx.shadowColor = ctx.fillStyle = color;
    ctx.shadowBlur = glow;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function draw(now) {
    const tall = $('#tall').checked, W = tall ? 1080 : 1920, H = tall ? 1920 : 1080;
    if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
    const t = Math.min(END, (now - start) / 1000), shown = Math.min(events.length, t / PLAY * events.length);
    const cx = W / 2, cy = H / 2, rx = W * 0.27, ry = H * (tall ? 0.22 : 0.27), spin = t * 0.04;
    ctx.fillStyle = '#04050a';
    ctx.fillRect(0, 0, W, H);
    const hub = tool => { const a = tools.indexOf(tool) / tools.length * Math.PI * 2 - Math.PI / 2 + spin; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; };
    const node = file => { const [x, y] = hub(owner.get(file)), i = files.indexOf(file), a = i * 2.4 + spin * 3, r = 70 + i % 5 * 28; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; };
    const visits = {}, calls = {};
    for (let i = 0; i < Math.ceil(shown); i++) {
      const e = events[i], color = e.failed ? '#ff4d4d' : COLORS[tools.indexOf(e.tool) % COLORS.length];
      const [hx, hy] = hub(e.tool), [fx, fy] = e.file ? node(e.file) : [hx + Math.cos(i * 2.4) * 95, hy + Math.sin(i * 2.4) * 95];
      const mx = (cx + hx) / 2 + Math.sin(i * 1.7) * 90, my = (cy + hy) / 2 + Math.cos(i * 1.3) * 90;
      ctx.strokeStyle = color;
      ctx.globalAlpha = i > shown - 2 ? 0.95 : 0.16;
      ctx.lineWidth = i > shown - 2 ? 3 : 1.2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(mx, my, hx, hy); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.globalAlpha = 1;
      for (let d = 0; d < 2 && t < END; d++) {
        const u = (t * 0.45 + i * 0.137 + d / 2) % 1, v = 1 - u;
        dot(v * v * cx + 2 * v * u * mx + u * u * hx, v * v * cy + 2 * v * u * my + u * u * hy, 2.5, color, 10);
      }
      dot(fx, fy, 4, color, 12);
      calls[e.tool] = (calls[e.tool] || 0) + 1;
      if (e.file) visits[e.file] = (visits[e.file] || 0) + 1;
    }
    dot(cx, cy, 20 + Math.sin(t * 4) * 3, '#fff', 90);
    for (const [tool, count] of Object.entries(calls)) {
      const [x, y] = hub(tool);
      dot(x, y, 10 + Math.sqrt(count) * 2, COLORS[tools.indexOf(tool) % COLORS.length], 35);
      text(`${tool} · ${count}`, x, y - 36, 28, '#fff', 700);
    }
    const current = events[Math.max(0, Math.ceil(shown) - 1)];
    for (const file of new Set(events.slice(Math.max(0, Math.ceil(shown) - 6), Math.ceil(shown)).map(e => e.file).filter(Boolean))) {
      const [x, y] = node(file);
      text(name(file), x, y + 30, 22, '#c3cadc');
    }
    text('What Claude did', cx, 90, 46, '#fff', 700);
    text(`${current.tool}  ${current.file ? name(current.file) : ''}${current.failed ? '  — failed' : ''}`, cx, H - 110, 30, current.failed ? '#ff7b7b' : '#c3cadc');
    text(FOOTER, cx, H - 40, 22, '#6f7892');
    if (t > PLAY) {
      ctx.globalAlpha = Math.min(1, t - PLAY);
      ctx.fillStyle = '#04050ae6';
      ctx.fillRect(0, 0, W, H);
      text('Session summary', cx, cy - 300, 54, '#fff', 700);
      [[summary.activeMinutes, 'active minutes'], [summary.calls, 'tool calls'], [summary.changed, 'files changed'], [summary.failed, 'failed calls']].forEach(([value, label], i) => {
        const x = cx + (i % 2 ? 220 : -220), y = cy - 130 + Math.floor(i / 2) * 190;
        text(value, x, y, 100, COLORS[i], 700);
        text(label, x, y + 46, 28, '#9fa8bf');
      });
      if (summary.top) text(`Kept coming back to ${name(summary.top.file)} (${summary.top.count} times)`, cx, cy + 250, 32);
      text(FOOTER, cx, cy + 340, 28, '#8ab4ff');
      ctx.globalAlpha = 1;
    }
    if (t >= END && recorder?.state === 'recording') recorder.stop();
    requestAnimationFrame(draw);
  }

  const restart = () => { start = performance.now(); };
  $('#again').onclick = restart;
  $('#save').onclick = () => {
    const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(v => window.MediaRecorder?.isTypeSupported(v));
    if (!type || recorder?.state === 'recording') { $('#note').textContent = type ? 'Already recording' : 'This browser cannot record video'; return; }
    const chunks = [];
    recorder = new MediaRecorder(canvas.captureStream(60), { mimeType: type, videoBitsPerSecond: 8e6 });
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks, { type }));
      Object.assign(document.createElement('a'), { href: url, download: `claude-session.${type.includes('mp4') ? 'mp4' : 'webm'}` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      $('#note').textContent = 'Video saved';
    };
    restart();
    recorder.start();
    $('#note').textContent = 'Recording 23 seconds, keep this tab open';
  };
  requestAnimationFrame(draw);
})();
