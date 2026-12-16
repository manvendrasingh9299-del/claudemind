(() => {
  const host = document.querySelector('#graph3d');
  const Factory = window.ForceGraph3D;
  if (!host || !Factory) return;

  const palette = ['#7aa2ff', '#8fb8d8', '#a9a6e8', '#6fc3c9', '#b8c2d6', '#64d3a2'];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let graphData = { nodes: [], links: [] };
  let currentProject = null;
  let events = [];
  let selectedPath = '';
  let paused = reduceMotion;
  let activePaths = new Set();
  const nodeColor = node => node.path === selectedPath ? '#ffffff' : activePaths.has(node.path) ? '#ffb454' : palette[node.colorIndex];
  const linkColor = link => link.active ? '#ffcf8f' : '#d9d0c8';

  const graph = new Factory(host, { controlType: 'orbit', rendererConfig: { alpha: true, antialias: true } })
    .backgroundColor('rgba(0,0,0,0)')
    .showNavInfo(false)
    .enableNodeDrag(true)
    .nodeRelSize(4.2)
    .nodeOpacity(0.96)
    .nodeResolution(12)
    .nodeLabel(node => `${node.path.replace(/[<>&]/g, '')} (${node.kind || node.language || 'source'})`)
    .nodeVal(node => Math.min(7, 1.4 + Math.sqrt(node.degree || 0)))
    .nodeColor(nodeColor)
    .linkColor(linkColor)
    .linkOpacity(0.5)
    .linkWidth(link => link.active ? 0.65 : 0.22)
    .linkDirectionalParticles(link => paused ? 0 : link.active ? 3 : graphData.links.length > 2500 ? 0 : 1)
    .linkDirectionalParticleWidth(link => link.active ? 1.8 : 1.05)
    .linkDirectionalParticleColor(link => link.active ? '#ffd8a3' : '#8fa6d6')
    .linkDirectionalParticleSpeed(0.0024)
    .d3AlphaDecay(0.035)
    .d3VelocityDecay(0.28)
    .cooldownTicks(220)
    .onNodeClick(node => {
      if (node && !node.kind) window.dispatchEvent(new CustomEvent('claudemind:select-file', { detail: node.path }));
    })
    .onBackgroundClick(() => window.dispatchEvent(new CustomEvent('claudemind:clear-selection')))
    .onEngineStop(() => { if (graphData.nodes.length) graph.zoomToFit(550, 72); });

  const resizeObserver = new ResizeObserver(() => {
    const bounds = host.getBoundingClientRect();
    graph.width(Math.max(1, bounds.width)).height(Math.max(1, bounds.height));
  });
  resizeObserver.observe(host);

  function toGraph(project) {
    const linkedPaths = new Set((project?.edges || []).flatMap(edge => [edge.from, edge.to]));
    const files = (project?.files || []).filter(file => file.type !== 'folder' && (file.language || linkedPaths.has(file.path)));
    const ids = new Set(files.map(file => file.path));
    const degree = new Map(files.map(file => [file.path, 0]));
    const links = (project?.edges || []).filter(edge => ids.has(edge.from) && ids.has(edge.to)).map(edge => {
      degree.set(edge.from, (degree.get(edge.from) || 0) + 1);
      degree.set(edge.to, (degree.get(edge.to) || 0) + 1);
      return { source: edge.from, target: edge.to, active: false };
    });
    const nodes = files.map(file => {
      const parent = file.path.split('/').slice(0, -1).join('/') || project?.name || 'root';
      let hash = 2166136261;
      for (let i = 0; i < parent.length; i++) hash = Math.imul(hash ^ parent.charCodeAt(i), 16777619);
      return { id: file.path, path: file.path, language: file.language, degree: degree.get(file.path) || 0, colorIndex: (hash >>> 0) % palette.length };
    });
    return { nodes, links };
  }

  const SAMPLE = [['Read', 'server.mjs'], ['Read', 'app.js'], ['Grep', 'app.js'], ['Edit', 'styles.css'], ['Edit', 'app.js'], ['Bash', 'package.json']].map(([tool, file]) => ({ tool, file }));
  let currentKey = null;

  function withWorkflow({ nodes, links }, list) {
    const add = (id, kind, colorIndex) => nodes.some(n => n.id === id) || nodes.push({ id, path: id, kind, colorIndex, degree: 6 });
    const link = (source, target) => links.some(l => l.source === source && l.target === target) || links.push({ source, target, active: false });
    for (const { tool, file } of list) {
      add('Claude Code', 'agent', 3);
      add(tool, 'tool', 5);
      link('Claude Code', tool);
      if (!file) continue;
      let node = nodes.find(n => n.path === file || n.path.endsWith('/' + file));
      if (!node) { add(file, 'file', 0); node = nodes[nodes.length - 1]; }
      link(tool, node.id);
    }
    return { nodes, links };
  }

  function update(project, nextEvents, path) {
    events = nextEvents || [];
    selectedPath = path || '';
    const recent = events.slice(0, 30).filter(event => event.tool);
    const sample = !recent.length && !project?.files?.length;
    const key = recent.map(event => `${event.tool}:${event.file || ''}`).join('|');
    if (project !== currentProject || key !== currentKey) {
      currentProject = project;
      currentKey = key;
      const old = new Map(graphData.nodes.map(node => [node.id, node]));
      const next = withWorkflow(toGraph(project), sample ? SAMPLE : recent);
      next.nodes = next.nodes.map(node => Object.assign(old.get(node.id) || {}, node));
      graphData = next;
      graph.graphData(graphData);
    }
    document.querySelector('#sample-note').hidden = !sample;
    activePaths = new Set();
    for (const event of events.slice(0, 30)) {
      if (!event.file) continue;
      for (const node of graphData.nodes) {
        if (node.path === event.file || node.path.endsWith('/' + event.file)) activePaths.add(node.path);
      }
    }
    const active = new Set(activePaths);
    graphData.links.forEach(link => { link.active = active.has(link.source?.id || link.source) || active.has(link.target?.id || link.target); });
    graph.nodeColor(nodeColor).linkColor(linkColor);
  }

  function orbit(horizontal, vertical = 0) {
    const camera = graph.camera();
    const target = graph.controls().target;
    const dx = camera.position.x - target.x, dy = camera.position.y - target.y, dz = camera.position.z - target.z;
    const radius = Math.max(1, Math.hypot(dx, dy, dz));
    let theta = Math.atan2(dx, dz) + horizontal;
    let phi = Math.acos(Math.max(-1, Math.min(1, dy / radius))) + vertical;
    phi = Math.max(0.12, Math.min(Math.PI - 0.12, phi));
    graph.cameraPosition({ x: radius * Math.sin(phi) * Math.sin(theta), y: radius * Math.cos(phi), z: radius * Math.sin(phi) * Math.cos(theta) }, { x: target.x, y: target.y, z: target.z }, 450);
  }

  const labels = document.querySelector('#labels');
  (function placeLabels() {
    labels.replaceChildren(...graphData.nodes.filter(node => node.kind && node.x !== undefined).map(node => {
      const point = graph.graph2ScreenCoords(node.x, node.y, node.z);
      const tag = document.createElement('span');
      tag.textContent = node.path;
      tag.style.cssText = `left:${point.x}px;top:${point.y}px`;
      return tag;
    }));
    requestAnimationFrame(placeLabels);
  })();
  graph.d3Force('link').distance(70);
  graph.d3Force('charge').strength(-220);
  graph.warmupTicks(90);
  update(null, [], '');
  setTimeout(() => graph.zoomToFit(600, 180), 900);

  window.ClaudeMindGraph = {
    update,
    fit: () => graph.zoomToFit(700, 90),
    focus: path => {
      const node = graphData.nodes.find(item => item.path === path);
      if (node) graph.cameraPosition({ x: (node.x || 0) + 45, y: (node.y || 0) + 35, z: (node.z || 0) + 80 }, node, 800);
    },
    orbit,
    motion: value => {
      paused = !!value;
      update(currentProject, events, selectedPath);
      if (paused) graph.controls().autoRotate = false;
    }
  };

  if (!reduceMotion) {
    graph.controls().autoRotate = true;
    graph.controls().autoRotateSpeed = 0.12;
  }
})();
