/* Slotted — moteur d'aperçu 3D sur canvas 2D, sans dépendance externe.
   Utilisé par index.html et configurateur.html, après geometrie.js.

   Le support est découpé en morceaux convexes (socle, séparateurs, paroi
   arrière). Des plans simples les séparent, ce qui donne un ordre de dessin
   exact du fond vers l'avant, quel que soit l'angle de vue. */

const Preview = (() => {
  const FOV = 0.62;
  const FOCAL = 1 / Math.tan(FOV / 2);
  const ZOOM_MIN = 0.5, ZOOM_MAX = 2.4;
  const PHI_MIN = 0.15, PHI_MAX = Math.PI - 0.25;

  const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const normalize = a => { const l = Math.hypot(...a) || 1; return a.map(v => v/l); };
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const LIGHT = normalize([-0.35, 1, -0.75]);

  const THEMES = {
    // Traits lumineux sur faces sombres
    wire:  { fill: [46,46,41], edge: 'rgba(223,255,114,.78)', ambient: .45 },
    // Pièce pleine, couleur du filament
    solid: { fill: [223,255,114], edge: 'rgba(20,24,6,.55)', ambient: .36 },
  };

  // Boîtiers neutres, uniquement décoratifs (page d'accueil) : options.cases
  // donne le nombre d'emplacements occupés.
  const CASE_HEIGHT = 170;
  const CASE_COLORS = [[104,104,96], [222,222,212], [150,150,141]];

  function buildCases(dims, count){
    const { backWallFrontZ } = computeDepthLayout(dims);
    const z1 = backWallFrontZ - 0.5, z0 = z1 - dims.caseDepth;
    const y0 = BASE_THICK, y1 = y0 + CASE_HEIGHT, band = y1 - 26;
    return Array.from({ length: Math.min(count, dims.count) }, (_, i) => {
      const x = -dims.width/2 + WALL_THICK + (i + 0.5) * dims.slotPitch - WALL_THICK/2;
      const x0 = x - dims.caseThickness/2, x1 = x + dims.caseThickness/2;
      const color = CASE_COLORS[i % CASE_COLORS.length];
      const light = color.map(v => Math.min(255, v + 34));
      const box = (ya, yb, c, caps) => [
        { pts: [[x0,ya,z0],[x0,yb,z0],[x1,yb,z0],[x1,ya,z0]], edges: [0,0,0,0], color: c },
        { pts: [[x1,ya,z1],[x1,yb,z1],[x0,yb,z1],[x0,ya,z1]], edges: [0,0,0,0], color: c },
        { pts: [[x0,ya,z1],[x0,yb,z1],[x0,yb,z0],[x0,ya,z0]], edges: [0,0,0,0], color: c },
        { pts: [[x1,ya,z0],[x1,yb,z0],[x1,yb,z1],[x1,ya,z1]], edges: [0,0,0,0], color: c },
        ...caps,
      ];
      return { x, faces: [
        ...box(y0, band, color, [{ pts: [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]], edges: [0,0,0,0], color }]),
        ...box(band, y1, light, [{ pts: [[x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0]], edges: [0,0,0,0], color: light }]),
      ] };
    });
  }

  function create(container, options = {}){
    const canvas = container.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const theme = THEMES[options.theme || 'wire'];
    const view = {
      theta: options.theta ?? Math.PI + 0.55, // face avant, légèrement de côté
      phi: options.phi ?? 0.98,
      zoom: options.zoom ?? 1,
    };
    let dims = null, pieces = null, cases = [], height = 0;

    function resize(){
      const rect = container.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      const w = Math.max(1, Math.round(rect.width * ratio));
      const h = Math.max(1, Math.round(rect.height * ratio));
      if(canvas.width !== w) canvas.width = w;
      if(canvas.height !== h) canvas.height = h;
      render();
    }

    function render(){
      if(!dims) return;
      try{ draw(); } catch(e){ console.error('Erreur aperçu 3D', e); }
    }

    function draw(){
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Distance qui garde toute la pièce visible, même en la faisant tourner.
      const target = [0, height/2, 0];
      const sphere = Math.hypot(dims.width, dims.depth, height) / 2;
      const scale = Math.min(w, h) / 2 * FOCAL;
      const distance = sphere / Math.sin(FOV/2) * 0.94 / view.zoom;
      const cam = [
        target[0] + distance * Math.sin(view.phi) * Math.sin(view.theta),
        target[1] + distance * Math.cos(view.phi),
        target[2] + distance * Math.sin(view.phi) * Math.cos(view.theta),
      ];
      const forward = normalize(sub(target, cam));
      const right = normalize(cross(forward, [0,1,0]));
      const up = cross(right, forward);
      const project = p => {
        const rel = sub(p, cam), depth = dot(rel, forward);
        return [w/2 + dot(rel, right)/depth*scale, h/2 - dot(rel, up)/depth*scale];
      };

      ctx.lineJoin = ctx.lineCap = 'round';
      const lineWidth = Math.max(1, Math.min(w, h) / 620);

      function drawFace({ pts, edges, color }){
        const normal = normalize(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
        if(dot(normal, sub(cam, pts[0])) <= 0) return; // face tournée de l'autre côté
        const light = theme.ambient + (1 - theme.ambient) * Math.max(0, dot(normal, LIGHT));
        const fill = `rgb(${(color || theme.fill).map(v => Math.round(v * light)).join(',')})`;
        const screen = pts.map(project);

        ctx.beginPath();
        screen.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle = fill;
        ctx.lineWidth = 1; // recouvre le filet d'anticrénelage entre deux faces voisines
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        edges.forEach((visible, i) => {
          if(!visible) return;
          ctx.moveTo(...screen[i]);
          ctx.lineTo(...screen[(i+1) % screen.length]);
        });
        ctx.strokeStyle = theme.edge;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
      const drawAll = faces => faces.forEach(drawFace);

      const { riseStartZ, backWallFrontZ } = computeDepthLayout(dims);
      function drawBody(){
        const above = cam[1] > BASE_THICK;
        if(above) drawAll(pieces.base);
        [...pieces.separators, ...cases]
          .sort((a, b) => Math.abs(b.x - cam[0]) - Math.abs(a.x - cam[0]))
          .forEach(piece => {
            if(piece.faces) return drawAll(piece.faces);
            const order = cam[2] < riseStartZ ? [piece.rear, piece.front] : [piece.front, piece.rear];
            order.forEach(drawAll);
          });
        if(!above) drawAll(pieces.base);
      }
      if(cam[2] < backWallFrontZ){ drawAll(pieces.backWall); drawBody(); }
      else { drawBody(); drawAll(pieces.backWall); }
    }

    function zoomBy(factor){ view.zoom = clamp(view.zoom * factor, ZOOM_MIN, ZOOM_MAX); }

    // Un doigt (ou la souris) fait tourner le modèle, deux doigts zooment.
    const pointers = new Map();
    const pinch = () => { const [a,b] = [...pointers.values()]; return Math.hypot(a.x-b.x, a.y-b.y); };
    container.addEventListener('pointerdown', e => {
      if(pointers.size >= 2) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      container.setPointerCapture(e.pointerId);
      container.classList.add('dragging');
    });
    container.addEventListener('pointermove', e => {
      const last = pointers.get(e.pointerId);
      if(!last) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      const before = pointers.size === 2 ? pinch() : 0;
      last.x = e.clientX;
      last.y = e.clientY;
      if(pointers.size === 2){
        if(options.zoomable) zoomBy(pinch() / Math.max(1, before));
      } else {
        view.theta -= dx * 0.007;
        view.phi = clamp(view.phi - dy * 0.007, PHI_MIN, PHI_MAX);
      }
      render();
    });
    // lostpointercapture suit toujours pointerup et pointercancel : la rotation
    // ne peut pas rester bloquée si le navigateur interrompt le geste.
    container.addEventListener('lostpointercapture', e => {
      pointers.delete(e.pointerId);
      if(pointers.size === 0) container.classList.remove('dragging');
    });
    if(options.zoomable){
      container.addEventListener('wheel', e => {
        e.preventDefault();
        zoomBy(Math.exp(-e.deltaY * 0.0012));
        render();
      }, { passive: false });
    }

    // Redimensionner un canvas l'efface : resize() redessine toujours.
    if('ResizeObserver' in window) new ResizeObserver(resize).observe(container);
    window.addEventListener('resize', resize);

    return {
      view,
      render,
      show(newDims){
        dims = newDims;
        pieces = buildPreviewPieces(dims);
        cases = options.cases ? buildCases(dims, options.cases) : [];
        height = BASE_THICK + (options.cases ? CASE_HEIGHT : dims.rearWallHeight);
        resize();
      },
    };
  }

  return { create };
})();
