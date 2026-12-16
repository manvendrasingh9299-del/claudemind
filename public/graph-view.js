(() => {
  const $ = s => document.querySelector(s);
  const host = $('#graph3d'), labels = $('#labels'), strip = $('#steps');
  if (!host || !window.ForceGraph3D) return;
  const SAMPLE = [['Bash', 'package.json'], ['Edit', 'app.js'], ['Edit', 'styles.css'], ['Grep', 'app.js'], ['Read', 'app.js'], ['Read', 'server.mjs']].map(([tool, file]) => ({ tool, file }));
  const COLOR = { agent: '#ffc46b', tool: '#5ee6c5', file: '#8ab4ff' };
  const pills = new Map();
  const idOf = end => end.id ?? end;
  let data = { nodes: [], links: [] }, project = null, key = null, steps = [], step = 0;
  let selected = null, hovered = null, holdUntil = 0, over = false, down = false;
  let mx = 0, my = 0, vx = 0, vy = 0, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const graph = new window.ForceGraph3D(host, { controlType: 'orbit', rendererConfig: { alpha: true, antialias: true } })
    .backgroundColor('rgba(0,0,0,0)').showNavInfo(false).nodeLabel(() => '').nodeRelSize(3)
    .nodeColor(n => COLOR[n.kind || 'file']).linkOpacity(0.45).linkDirectionalParticleSpeed(0.006)
    .onNodeClick(choose).onNodeHover(n => { hovered = n?.id ?? null; paint(); })
    .onBackgroundClick(() => { document.dispatchEvent(new CustomEvent('claudemind:clear-selection')); fit(); });
  graph.d3Force('link').distance(70);
  graph.d3Force('charge').strength(-220);
  graph.warmupTicks(90);
  new ResizeObserver(() => graph.width(host.clientWidth).height(host.clientHeight)).observe(host);

  function lit() {
    const focus = hovered ?? selected;
    if (focus !== null) return new Set([focus, ...data.links.flatMap(l => idOf(l.source) === focus ? [idOf(l.target)] : idOf(l.target) === focus ? [idOf(l.source)] : [])]);
    const now = steps[step];
    return new Set(now ? ['Claude Code', now.tool, now.node] : []);
  }

  function paint() {
    const set = lit(), focused = (hovered ?? selected) !== null;
    data.links.forEach(l => { l.active = set.has(idOf(l.source)) && set.has(idOf(l.target)); });
    pills.forEach((el, id) => {
      el.classList.toggle('lit', set.has(id));
      el.classList.toggle('dim', focused && !set.has(id));
    });
    [...strip.children].forEach((b, i) => b.classList.toggle('now', i === step));
    graph.linkColor(l => l.active ? '#ffd79a' : '#6f7fb0').linkWidth(l => l.active ? 1 : 0.3)
      .linkDirectionalParticles(l => paused ? 0 : l.active ? 4 : data.links.length > 2000 ? 0 : 1)
      .linkDirectionalParticleWidth(l => l.active ? 2.4 : 1);
  }

  function select(id) {
    const node = data.nodes.find(n => n.id === id || n.id.endsWith('/' + id));
    if (!node) return;
    selected = node.id;
    paint();
    const camera = graph.camera().position, target = graph.controls().target;
    const d = [camera.x - target.x, camera.y - target.y, camera.z - target.z];
    const k = 140 / (Math.hypot(...d) || 1);
    graph.cameraPosition({ x: node.x + d[0] * k, y: node.y + d[1] * k, z: node.z + d[2] * k }, { x: node.x, y: node.y, z: node.z }, 1200);
    holdUntil = performance.now() + 1300;
  }

  function choose(node) {
    if (node.kind === 'agent' || node.kind === 'tool') select(node.id);
    else document.dispatchEvent(new CustomEvent('claudemind:select-file', { detail: node.id }));
  }

  function build(list) {
    const linked = new Set((project?.edges || []).flatMap(e => [e.from, e.to]));
    const nodes = (project?.files || []).filter(f => f.type !== 'folder' && (f.language || linked.has(f.path))).map(f => ({ id: f.path, path: f.path }));
    const ids = new Set(nodes.map(n => n.id));
    const links = (project?.edges || []).filter(e => ids.has(e.from) && ids.has(e.to)).map(e => ({ source: e.from, target: e.to }));
    const add = (id, kind) => nodes.some(n => n.id === id) || nodes.push({ id, path: id, kind });
    const link = (source, target) => links.some(l => l.source === source && l.target === target) || links.push({ source, target });
    steps = list.slice().reverse().map(({ tool, file }) => {
      add('Claude Code', 'agent');
      add(tool, 'tool');
      link('Claude Code', tool);
      let node = null;
      if (file) {
        node = nodes.find(n => n.path === file || n.path.endsWith('/' + file));
        if (!node) { add(file, 'file'); node = nodes.at(-1); }
        link(tool, node.id);
      }
      return { tool, file, node: node?.id };
    });
    return { nodes, links };
  }

  function syncPills() {
    const keep = data.nodes.length <= 80 ? data.nodes : data.nodes.filter(n => n.kind);
    pills.forEach((el, id) => { if (!keep.some(n => n.id === id)) { el.remove(); pills.delete(id); } });
    for (const node of keep) {
      if (pills.has(node.id)) continue;
      const el = document.createElement('button');
      el.className = `pill ${node.kind || 'file'}`;
      el.textContent = node.path.split('/').pop();
      el.title = node.path;
      el.onclick = () => choose(data.nodes.find(n => n.id === node.id));
      el.onpointerenter = () => { hovered = node.id; paint(); };
      el.onpointerleave = () => { hovered = null; paint(); };
      labels.append(el);
      pills.set(node.id, el);
    }
  }

  function update(nextProject, events = [], path = '') {
    const recent = events.slice(0, 12).filter(e => e.tool);
    const sample = !recent.length && !nextProject?.files?.length;
    const nextKey = recent.map(e => e.id).join('|');
    if (!path) selected = null;
    if (nextProject !== project || nextKey !== key) {
      project = nextProject;
      key = nextKey;
      const old = new Map(data.nodes.map(n => [n.id, n]));
      const next = build(sample ? SAMPLE : recent);
      next.nodes = next.nodes.map(n => Object.assign(old.get(n.id) || {}, n));
      data = next;
      graph.graphData(data);
      step = Math.max(0, steps.length - 1);
      syncPills();
      strip.replaceChildren(...steps.map((s, i) => {
        const b = document.createElement('button');
        b.textContent = `${s.tool} ${s.file || ''}`;
        b.onclick = () => { step = i; select(s.node || s.tool); };
        return b;
      }));
      setTimeout(fit, 700);
    }
    $('#sample-note').hidden = !sample;
    paint();
  }

  const fit = () => { if (selected === null) graph.zoomToFit(900, 170); };

  // Cursor steering: still in the middle so nodes are easy to click, turning faster toward the edges.
  const pull = v => Math.sign(v) * Math.max(0, Math.abs(v) - 0.35) / 0.65;
  addEventListener('pointermove', e => {
    over = e.pointerType === 'mouse' && !!e.target.closest('#graph3d');
    mx = e.clientX / innerWidth * 2 - 1;
    my = e.clientY / innerHeight * 2 - 1;
  });
  document.documentElement.addEventListener('pointerleave', () => { over = false; });
  host.addEventListener('pointerdown', () => { down = true; });
  addEventListener('pointerup', () => { down = false; });

  (function frame(now = 0) {
    const free = !paused && !down && hovered === null && now > holdUntil;
    vx += ((free ? over ? pull(mx) * 0.03 : selected === null ? 0.0012 : 0 : 0) - vx) * 0.08;
    vy += ((free && over ? pull(my) * 0.022 : 0) - vy) * 0.08;
    if (Math.abs(vx) + Math.abs(vy) > 0.0001) {
      const camera = graph.camera(), t = graph.controls().target;
      const x = camera.position.x - t.x, y = camera.position.y - t.y, z = camera.position.z - t.z;
      const r = Math.hypot(x, y, z) || 1;
      const theta = Math.atan2(x, z) + vx;
      const phi = Math.max(0.15, Math.min(Math.PI - 0.15, Math.acos(y / r) + vy));
      camera.position.set(t.x + r * Math.sin(phi) * Math.sin(theta), t.y + r * Math.cos(phi), t.z + r * Math.sin(phi) * Math.cos(theta));
      camera.lookAt(t);
    }
    for (const node of data.nodes) {
      const el = pills.get(node.id);
      if (!el || node.x === undefined) continue;
      const p = graph.graph2ScreenCoords(node.x, node.y, node.z);
      el.style.transform = `translate(${p.x}px,${p.y}px)`;
    }
    requestAnimationFrame(frame);
  })();

  setInterval(() => {
    if (paused || selected !== null || hovered !== null || !steps.length) return;
    step = (step + 1) % steps.length;
    paint();
  }, 2200);

  window.ClaudeMindGraph = { update, fit, focus: select, motion: value => { paused = !!value; paint(); } };
  update(null);
})();
