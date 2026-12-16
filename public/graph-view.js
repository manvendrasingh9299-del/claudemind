(() => {
  const $ = s => document.querySelector(s);
  const host = $('#graph3d'), labels = $('#labels'), strip = $('#steps');
  const canvas = host.appendChild(document.createElement('canvas'));
  const ctx = canvas.getContext('2d');
  const S = 160, P = 36, TAU = Math.PI * 2, COLORS = ['#4fe3d0', '#ff5d8f', '#ffc24b', '#9b7bff', '#7ee862', '#ff8a4c'];
  const SAMPLE = Array.from({ length: 48 }, (_, i) => ({ id: i, tool: ['Read', 'Grep', 'Edit', 'Bash', 'Write'][(i * 7 % 11) % 5], file: ['server.mjs', 'app.js', 'styles.css', 'package.json', 'index.html', 'README.md', 'ui.test.mjs', 'ci.yml'][(i * i + 3 * i) % 13 % 8] }));
  const current = new Float32Array(S * P * 3), goal = new Float32Array(S * P * 3);
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v) - 0.5; };
  let items = [], tools = [], files = [], counts = {}, anchors = [], pills = [];
  let view = 'neural', focus = null, hover = null, step = 0, signature = '';
  let yaw = 0, pitch = -0.5, zoom = 1, mx = 0, my = 0, over = false, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const toolAngle = t => t / tools.length * TAU;
  const fileX = f => files.length > 1 ? f / (files.length - 1) * 640 - 320 : 0;
  const toolY = t => tools.length > 1 ? t / (tools.length - 1) * 300 - 150 : 0;
  const bubble = f => { const r = 62 * Math.sqrt(f + 0.3), a = f * 2.4; return [r * Math.cos(a), r * Math.sin(a) * 0.7]; };

  const hub = t => { const a = toolAngle(t) - 1.2; return [Math.cos(a) * 250, Math.sin(a) * 140, Math.sin(a * 2) * 110]; };

  const VIEWS = {
    neural(s, p, t) {
      const c = hub(t), web = s % 3 === 0, wave = Math.sin(p * Math.PI);
      return c.map((v, k) => web
        ? v + hash(s, k + Math.floor(p * 7)) * 130
        : v * p + hash(s, k + 11) * 150 * p * p + Math.sin(p * 9 + s + k * 2) * 24 * wave);
    },
    orbit(s, p, t, f) {
      if (s % 4 === 0) { const a = p * TAU * 2 + s, b = hash(s, 1) * Math.PI; return [46 * Math.cos(a) * Math.cos(b), 46 * Math.sin(b), 46 * Math.sin(a) * Math.cos(b)]; }
      const a = toolAngle(t) + p * 1.7 + hash(s, 2) * p * 0.8, r = 45 + p * (170 + f % 4 * 30);
      return [r * Math.cos(a), hash(s, 3) * 150 * p + Math.sin(p * 4 + t) * 25, r * Math.sin(a)];
    },
    timeline: (s, p, t) => [s / S * 660 - 330 + p * 22, toolY(t) + hash(s, p) * 26, 0],
    flow(s, p, t, f) {
      const x0 = tools.length > 1 ? t / (tools.length - 1) * 440 - 220 : 0, e = p * p * (3 - 2 * p);
      return [x0 + (fileX(f) - x0) * e + hash(s, 4) * 8, -160 + p * 320, hash(s, 5) * 30];
    },
    clusters(s, p, t, f) {
      const [x, y] = bubble(f), r = (14 + Math.sqrt(counts[files[f]]) * 9) * (0.4 + Math.abs(hash(s, 6)) * 1.2), a = p * TAU + s;
      return [x + r * Math.cos(a), y + r * Math.sin(a), 0];
    },
    radial(s, p, t, f) {
      const a = s / S * TAU - Math.PI / 2, r = 75 + p * (50 + 130 * counts[files[f]] / Math.max(...Object.values(counts)));
      return [r * Math.cos(a), r * Math.sin(a), 0];
    },
    spikes: (s, p, t, f) => [fileX(f) + hash(s, 7) * 30 * (1 - p), 160 - p * (300 * counts[files[f]] / Math.max(...Object.values(counts))) * (0.5 + Math.abs(hash(s, 8))), 0]
  };

  function labelPoint(kind, i) {
    const isTool = kind === 'tool';
    if (view === 'neural') return isTool ? hub(i) : null;
    if (view === 'orbit') { const a = isTool ? toolAngle(i) + 0.7 : toolAngle(i % tools.length) + 1.7 + i * 0.13; const r = isTool ? 110 : 225 + i % 4 * 24; return [r * Math.cos(a), isTool ? 0 : i % 3 * 40 - 40, r * Math.sin(a)]; }
    if (view === 'timeline') return isTool ? [-360, toolY(i), 0] : null;
    if (view === 'flow') return isTool ? [tools.length > 1 ? i / (tools.length - 1) * 440 - 220 : 0, -185, 0] : [fileX(i), 180 + i % 2 * 24, 0];
    if (isTool) return null;
    if (view === 'clusters') return [...bubble(i), 0];
    if (view === 'spikes') return [fileX(i), 185 + i % 2 * 24, 0];
    const s = items.findIndex(e => e.file === files[i]), a = s / S * TAU - Math.PI / 2;
    return [255 * Math.cos(a), 255 * Math.sin(a), 0];
  }

  function layout() {
    if (!items.length) return;
    for (let s = 0; s < S; s++) {
      const e = items[s % items.length], t = tools.indexOf(e.tool), f = files.indexOf(e.file);
      for (let p = 0; p < P; p++) goal.set(VIEWS[view](s, p / (P - 1), t, f), (s * P + p) * 3);
    }
    anchors = pills.map(el => labelPoint(el.dataset.kind, +el.dataset.index));
    host.dataset.view = view;
  }

  function choose(key) {
    focus = key;
    $('.app').classList.toggle('details', key !== null);
    if (files.includes(key)) document.dispatchEvent(new CustomEvent('claudemind:select-file', { detail: key }));
  }

  function update(project, events = [], path = '') {
    const seen = events.filter(e => e.tool && e.file);
    const mapped = (project?.files || []).filter(f => f.type === 'file' && f.path).slice(0, 40).map(f => ({ id: f.path, file: f.path, tool: f.path.includes('/') ? f.path.split('/')[0] : 'root' }));
    const next = seen.length ? seen.slice(0, S).reverse() : mapped.length ? mapped : SAMPLE;
    $('#sample-note').hidden = next !== SAMPLE;
    if (!path && files.includes(focus)) focus = null;
    const nextSignature = next.map(e => e.id).join('|');
    if (nextSignature === signature) return;
    signature = nextSignature;
    items = next;
    tools = [...new Set(items.map(e => e.tool))];
    files = [...new Set(items.map(e => e.file))];
    counts = {};
    items.forEach(e => { counts[e.file] = (counts[e.file] || 0) + 1; });
    labels.replaceChildren(...[...tools.map((k, i) => ['tool', k, i]), ...files.slice(0, 24).map((k, i) => ['file', k, i])].map(([kind, key, i]) => {
      const el = document.createElement('button');
      Object.assign(el.dataset, { kind, key, index: i });
      el.className = 'pill';
      el.textContent = key.split('/').pop();
      if (kind === 'tool') {
        const calls = items.filter(e => e.tool === key);
        el.dataset.sub = `${calls.length} calls · ${new Set(calls.map(e => e.file)).size} files`;
        el.style.setProperty('--c', COLORS[i % COLORS.length]);
      }
      el.onclick = () => choose(key);
      el.onpointerenter = () => { hover = key; };
      el.onpointerleave = () => { hover = null; };
      return el;
    }));
    pills = [...labels.children];
    strip.replaceChildren(...items.slice(-9).map(e => {
      const b = document.createElement('button');
      b.textContent = `${e.tool}  ${e.file.split('/').pop()}`;
      b.onclick = () => choose(e.file);
      return b;
    }));
    $('#systems').replaceChildren(...tools.map((tool, i) => {
      const row = document.createElement('button');
      row.textContent = tool;
      row.dataset.count = items.filter(e => e.tool === tool).length;
      row.style.setProperty('--c', COLORS[i % COLORS.length]);
      row.onclick = () => choose(tool);
      return row;
    }));
    step = items.length - 1;
    layout();
  }

  function frame() {
    const ratio = devicePixelRatio || 1, w = host.clientWidth, h = host.clientHeight;
    if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
    if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const pull = v => Math.sign(v) * Math.max(0, Math.abs(v) - 0.35) / 0.65;
    if (view === 'orbit' || view === 'neural') {
      if (!paused && hover === null) {
        yaw += over ? pull(mx) * 0.03 : 0.0018;
        pitch = Math.max(-1.2, Math.min(1.2, pitch + (over ? pull(my) * 0.02 : 0)));
      }
    } else { yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 0.9; pitch *= 0.9; }
    const scale = Math.min(w / 1000, h / 620) * zoom, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const project = (x, y, z) => {
      const x1 = x * cy - z * sy, z1 = x * sy + z * cy, y1 = y * cp - z1 * sp, d = 900 / (900 + y * sp + z1 * cp);
      return [w / 2 + x1 * d * scale, h / 2 - (view === 'neural' ? 45 : 0) + y1 * d * scale];
    };
    for (let i = 0; i < current.length; i++) current[i] += (goal[i] - current[i]) * (paused ? 1 : 0.04 + (i / current.length) * 0.05);
    const active = hover ?? focus, now = items[step];
    ctx.globalCompositeOperation = 'lighter';
    if (view === 'neural') {
      const time = paused ? 0 : performance.now() / 1000;
      ctx.fillStyle = '#9fc4ff';
      for (let i = 0; i < 460; i++) {
        const star = i < 200, a = i / 260 * TAU + time * 0.12;
        const [x, y] = star ? [(hash(i, 1) + 0.5) * w, (hash(i, 2) + 0.5) * h]
          : project(Math.cos(a) * (390 + hash(i, 3) * 25), Math.sin(a * 2) * 45 + Math.cos(a) * 110, Math.sin(a) * 390);
        ctx.globalAlpha = star ? 0.25 : 0.55;
        ctx.fillRect(x, y, star ? 1 : 2, star ? 1 : 2);
      }
      const [x, y] = project(0, 0, 0), r = (110 + Math.sin(time * 2) * 12) * scale;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      [[0, '#fff'], [0.12, '#fff1dccc'], [0.4, '#c98bff44'], [1, '#0000']].forEach(stop => glow.addColorStop(...stop));
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const tick = paused ? 0 : performance.now() / 90;
    for (let s = 0; s < S && items.length; s++) {
      const e = items[s % items.length], on = active === null ? e === now : e.tool === active || e.file === active;
      ctx.strokeStyle = ctx.fillStyle = COLORS[tools.indexOf(e.tool) % COLORS.length];
      ctx.globalAlpha = on ? 0.85 : active === null ? (view === 'neural' ? 0.3 : 0.17) : 0.05;
      ctx.lineWidth = on ? 1.2 : 0.6;
      ctx.beginPath();
      const points = [];
      for (let p = 0; p < P; p++) {
        const i = (s * P + p) * 3, point = project(current[i], current[i + 1], current[i + 2]);
        points.push(point);
        p ? ctx.lineTo(...point) : ctx.moveTo(...point);
      }
      ctx.stroke();
      ctx.globalAlpha = Math.min(1, ctx.globalAlpha * 3);
      for (let p = 0; p < P; p += 3) ctx.fillRect(points[p][0], points[p][1], 1.6, 1.6);
      const pulse = points[Math.floor(tick + s * 5) % P];
      if (on) ctx.fillRect(pulse[0] - 2, pulse[1] - 2, 4, 4);
    }
    pills.forEach((el, i) => {
      el.hidden = !anchors[i];
      if (!anchors[i]) return;
      const [x, y] = project(...anchors[i]);
      el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
      el.classList.toggle('lit', el.dataset.key === active || (active === null && (el.dataset.key === now?.file || el.dataset.key === now?.tool)));
    });
    requestAnimationFrame(frame);
  }

  $('#views').replaceChildren(...Object.keys(VIEWS).map(name => {
    const b = document.createElement('button');
    b.textContent = name[0].toUpperCase() + name.slice(1);
    b.setAttribute('aria-pressed', String(name === view));
    b.onclick = () => {
      view = name;
      [...$('#views').children].forEach(c => c.setAttribute('aria-pressed', String(c === b)));
      layout();
    };
    return b;
  }));
  setInterval(() => {
    $('#status').textContent = `${$('#session-state').textContent} · ${new Date().toLocaleTimeString()}`;
  }, 1000);
  addEventListener('pointermove', e => { over = e.pointerType === 'mouse' && e.target === canvas; mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(0.5, Math.min(2.5, zoom * (e.deltaY > 0 ? 0.92 : 1.08))); }, { passive: false });
  canvas.addEventListener('click', () => { choose(null); document.dispatchEvent(new CustomEvent('claudemind:clear-selection')); });
  setInterval(() => { if (!paused && items.length) step = (step + 1) % items.length; }, 1400);

  window.ClaudeMindGraph = {
    update,
    fit: () => { yaw = 0; pitch = -0.5; zoom = 1; $('.app').classList.remove('details'); },
    focus: path => { focus = files.find(f => f === path || path.endsWith('/' + f)) ?? path; $('.app').classList.add('details'); },
    motion: value => { paused = !!value; }
  };
  update(null);
  frame();
})();
