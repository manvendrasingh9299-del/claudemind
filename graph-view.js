(() => {
  const host = document.querySelector('#graph3d');
  const Factory = window.ForceGraph3D;
  if (!host || !Factory) return;

  const palette = ['#c7a4ff', '#f0a9dd', '#85d9e7', '#9cb5ff', '#f4bd8b', '#92d8b6'];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let graphData = { nodes: [], links: [] };
  let currentProject = null;
  let events = [];
  let selectedPath = '';
  let paused = reduceMotion;
  let activePaths = new Set();
  const nodeColor = node => node.path === selectedPath ? '#fff4ff' : activePaths.has(node.path) ? '#ff8ec8' : palette[node.colorIndex];
  const linkColor = link => link.active ? '#ffc2e4' : '#9778b8';

  const graph = Factory()(host)
    .backgroundColor('#08070d')
    .showNavInfo(false)
    .controlType('orbit')
    .enableNodeDrag(true)
    .nodeRelSize(4.2)
    .nodeOpacity(0.96)
    .nodeResolution(12)
    .nodeLabel(node => `${node.path}\n${node.language || 'source'} · ${node.degree} connections`)
    .nodeVal(node => Math.min(7, 1.4 + Math.sqrt(node.degree || 0)))
    .nodeColor(nodeColor)
    .linkColor(linkColor)
    .linkOpacity(link => link.active ? 0.82 : 0.24)
    .linkWidth(link => link.active ? 0.65 : 0.22)
    .linkDirectionalParticles(link => paused ? 0 : link.active ? 3 : graphData.links.length > 2500 ? 0 : 1)
    .linkDirectionalParticleWidth(link => link.active ? 1.8 : 1.05)
    .linkDirectionalParticleColor(link => link.active ? '#ffd0ea' : '#b99bff')
    .linkDirectionalParticleSpeed(0.0024)
    .d3AlphaDecay(0.035)
    .d3VelocityDecay(0.28)
    .cooldownTicks(220)
    .onNodeClick(node => {
      if (node) window.dispatchEvent(new CustomEvent('claudemind:select-file', { detail: node.path }));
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

  function update(project, nextEvents, path) {
    if (project !== currentProject) {
      currentProject = project;
      graphData = toGraph(project);
      graph.graphData(graphData);
    }
    events = nextEvents || [];
    selectedPath = path || '';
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
