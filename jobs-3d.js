// Arpero Shop — Interactive Three.js 3D Viewer (Orbit/Pinch/Pan, Select, Double-Tap Isolate, Explode, Dims, Measure, PNG)
(function(){
  function F(v) {
    return window.ArperoJobsEngine ? window.ArperoJobsEngine.fmtFrac(v) : (Number(v).toFixed(2) + '"');
  }

  function createViewer(container, overlayEl, callbacks) {
    const state = {
      data: null,
      selectedAsmId: null,
      isolatedAsmId: null,
      showFronts: true,
      showBacks: true,
      showDims: false,
      showSpace: true,
      measureMode: false,
      measurePts: [],
      explode: 0,
      theta: 0.65,
      phi: 1.15,
      radius: 95,
      target: { x: 24, y: 24, z: 12 },
      meshes: [],
      asmGroups: {},
      disposed: false,
      webglOk: false
    };

    let renderer, scene, camera, rootGroup, raycaster, animId;

    function initThree() {
      if (!window.THREE) return false;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(container.clientWidth || 360, container.clientHeight || 340);
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(42, (container.clientWidth || 360) / (container.clientHeight || 340), 0.5, 1000);

        const amb = new THREE.AmbientLight(0xffffff, 0.65);
        scene.add(amb);
        const dir1 = new THREE.DirectionalLight(0xfff4e0, 0.78);
        dir1.position.set(80, 140, 110);
        scene.add(dir1);
        const dir2 = new THREE.DirectionalLight(0xbcd8ff, 0.32);
        dir2.position.set(-90, 50, -70);
        scene.add(dir2);

        const grid = new THREE.GridHelper(180, 18, 0x6b533b, 0x332922);
        grid.position.y = -0.05;
        scene.add(grid);

        rootGroup = new THREE.Group();
        scene.add(rootGroup);
        raycaster = new THREE.Raycaster();
        state.webglOk = true;
        return true;
      } catch (e) {
        console.warn('WebGL init fallback:', e);
        return false;
      }
    }

    function materialColor(p) {
      const m = (p.matl || '').toLowerCase();
      if (p.doorStyle === 'glass') return 0x8cc8e8;
      if (m.indexOf('walnut') >= 0) return 0x5c3b24;
      if (m.indexOf('cherry') >= 0) return 0x8d4a2b;
      if (m.indexOf('oak') >= 0) return 0xb8925a;
      if (m.indexOf('maple') >= 0) return 0xe2c799;
      if (p.role === 'back') return 0xbfa987;
      if (p.role === 'drawer_box') return 0xd8c39e;
      if (p.role === 'face_frame') return 0xe5cca0;
      if (p.role === 'door' || p.role === 'drawer_front') return 0xdcb882;
      return 0xd4bb94;
    }


    // ---- Colors / finishes: procedural wood grain texture tinted by the chosen stain, or solid paint ----
    const texCache = {};
    function grainTexture(hex) {
      if (texCache[hex]) return texCache[hex];
      try {
        const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256;
        const g = cv.getContext('2d');
        g.fillStyle = hex; g.fillRect(0, 0, 128, 256);
        let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        for (let i = 0; i < 46; i++) {
          const x = rnd() * 128, w = 0.6 + rnd() * 2.2, dark = rnd() > 0.35;
          g.strokeStyle = dark ? 'rgba(40,22,10,' + (0.06 + rnd() * 0.16).toFixed(3) + ')' : 'rgba(255,240,215,' + (0.05 + rnd() * 0.12).toFixed(3) + ')';
          g.lineWidth = w; g.beginPath();
          for (let y = 0; y <= 256; y += 8) { const xx = x + Math.sin(y / 28 + i) * 2.2 + Math.sin(y / 9 + i * 2) * 0.6; if (y === 0) g.moveTo(xx, y); else g.lineTo(xx, y); }
          g.stroke();
        }
        const t = new THREE.CanvasTexture(cv);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
        t.repeat.set(1.2, 0.5);
        texCache[hex] = t;
        return t;
      } catch (e) { return null; }
    }
    function appearance(p) {
      const Fit = window.ArperoJobsFit, data = state.data;
      const asm = data && data.assemblies ? data.assemblies.find(x => x.id === p.asmId) : null;
      const style = asm && asm._style ? asm._style : null;
      if (!Fit || !style) return { hex: '#' + materialColor(p).toString(16).padStart(6, '0'), wood: p.doorStyle !== 'glass' };
      let c;
      if (p.role === 'door' || p.role === 'drawer_front') c = Fit.resolveColor(style.doors, p.matl);
      else if (p.role === 'face_frame' || p.role === 'filler') c = Fit.resolveColor(style.exterior, p.matl);
      else if (p.role === 'furniture') c = Fit.resolveColor(style.exterior || style.doors, p.matl);
      else if (p.role === 'shelf' || p.role === 'drawer_box' || p.role === 'back') c = Fit.resolveColor(style.interior, p.matl);
      else c = Fit.resolveColor(style.exterior, p.matl); // box sides / bottoms: outside faces
      return c;
    }

    function buildScene() {
      if (!state.webglOk || !state.data) return;
      while (rootGroup.children.length) rootGroup.remove(rootGroup.children[0]);
      state.meshes = [];
      state.asmGroups = {};

      const parts = state.data.parts3d.filter(p => {
        if (state.isolatedAsmId && p.asmId !== state.isolatedAsmId) return false;
        if (!state.showFronts && (p.role === 'door' || p.role === 'drawer_front')) return false;
        if (!state.showBacks && p.role === 'back') return false;
        return true;
      });

      parts.forEach(p => {
        const geo = new THREE.BoxGeometry(Math.max(0.15, p.size[0]), Math.max(0.15, p.size[1]), Math.max(0.15, p.size[2]));
        const isGlass = p.doorStyle === 'glass';
        const isSel = state.selectedAsmId && p.asmId === state.selectedAsmId && !state.isolatedAsmId;

        const look = isGlass ? null : appearance(p);
        const mat = new THREE.MeshStandardMaterial({
          color: isGlass ? 0x8cc8e8 : new THREE.Color(look.hex),
          roughness: isGlass ? 0.15 : (look && !look.wood ? 0.45 : 0.72),
          metalness: isGlass ? 0.1 : 0.04,
          transparent: isGlass,
          opacity: isGlass ? 0.52 : 1.0,
          emissive: isSel ? 0x4a2f08 : 0x000000
        });
        if (look && look.wood) { const tx = grainTexture(look.hex); if (tx) { mat.map = tx; mat.color = new THREE.Color('#ffffff'); } }

        const mesh = new THREE.Mesh(geo, mat);
        const ex = state.isolatedAsmId ? state.explode : 0;
        mesh.position.set(
          p.pos[0] + (p.explode ? p.explode[0] * ex : 0),
          p.pos[1] + (p.explode ? p.explode[1] * ex : 0),
          p.pos[2] + (p.explode ? p.explode[2] * ex : 0)
        );
        mesh.userData = { part: p };

        // Crisp dark outline edges so every panel and joinery line reads cleanly
        const edges = new THREE.EdgesGeometry(geo);
        const lineMat = new THREE.LineBasicMaterial({ color: isSel ? 0xffd27a : 0x2a1d13 });
        mesh.add(new THREE.LineSegments(edges, lineMat));

        // If Shaker/Glass door, add inner frame visual
        if ((p.role === 'door' || p.role === 'drawer_front') && (p.doorStyle === 'shaker' || p.doorStyle === 'glass')) {
          const inset = Math.min(2.25, p.size[0] * 0.22, p.size[1] * 0.22);
          const ig = new THREE.BoxGeometry(Math.max(0.5, p.size[0] - 2*inset), Math.max(0.5, p.size[1] - 2*inset), 0.1);
          const im = new THREE.MeshStandardMaterial({
            color: p.doorStyle === 'glass' ? 0xaadfff : new THREE.Color(look ? look.hex : '#c6a370'),
            transparent: p.doorStyle === 'glass',
            opacity: p.doorStyle === 'glass' ? 0.45 : 1
          });
          const panel = new THREE.Mesh(ig, im);
          panel.position.z = p.size[2] / 2 + 0.04;
          mesh.add(panel);
        }

        rootGroup.add(mesh);
        state.meshes.push(mesh);
      });

      if (state.data.spaceBox && state.showSpace !== false && !state.isolatedAsmId) {
        const sb = state.data.spaceBox;
        const g2 = new THREE.BoxGeometry(sb.w, sb.h, sb.d);
        const col = sb.status === 'over' ? 0xff5a4a : sb.status === 'tight' ? 0xffc04a : 0x5ad17f;
        const m2 = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.10, depthWrite: false, side: THREE.DoubleSide }));
        m2.position.set(sb.x + sb.w / 2, sb.y + sb.h / 2, sb.z + sb.d / 2);
        m2.userData = { space: true };
        m2.add(new THREE.LineSegments(new THREE.EdgesGeometry(g2), new THREE.LineBasicMaterial({ color: col })));
        rootGroup.add(m2);
      }

      renderFrame();
    }

    function fitCamera() {
      if (!state.data) return;
      const list = state.isolatedAsmId
        ? state.data.assemblies.filter(a => a.id === state.isolatedAsmId)
        : state.data.assemblies;
      if (!list.length) return;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
      list.forEach(a => {
        minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x + a.w);
        minY = Math.min(minY, a.y); maxY = Math.max(maxY, a.y + a.h);
        minZ = Math.min(minZ, a.z); maxZ = Math.max(maxZ, a.z + a.d);
      });
      state.target = { x: (minX + maxX)/2, y: (minY + maxY)/2, z: (minZ + maxZ)/2 };
      const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 24);
      state.radius = state.isolatedAsmId ? (span * 2.35) : (span * 1.85);
    }

    function updateCamera() {
      if (!camera) return;
      const sinP = Math.sin(state.phi);
      camera.position.set(
        state.target.x + state.radius * sinP * Math.sin(state.theta),
        state.target.y + state.radius * Math.cos(state.phi),
        state.target.z + state.radius * sinP * Math.cos(state.theta)
      );
      camera.lookAt(state.target.x, state.target.y, state.target.z);
    }

    function projectTo2D(pt) {
      const v = new THREE.Vector3(pt.x, pt.y, pt.z).project(camera);
      const w = container.clientWidth || 360, h = container.clientHeight || 340;
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
    }

    function renderOverlay() {
      if (!overlayEl || !state.webglOk || !state.data) return;
      const w = container.clientWidth || 360, h = container.clientHeight || 340;
      let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">';

      if (state.showDims) {
        const list = state.isolatedAsmId
          ? state.data.assemblies.filter(a => a.id === state.isolatedAsmId)
          : state.data.assemblies;
        list.forEach(a => {
          const p1 = projectTo2D({ x: a.x, y: a.y + a.h + 2, z: a.z + a.d });
          const p2 = projectTo2D({ x: a.x + a.w, y: a.y + a.h + 2, z: a.z + a.d });
          const p3 = projectTo2D({ x: a.x + a.w + 2, y: a.y, z: a.z + a.d });
          const p4 = projectTo2D({ x: a.x + a.w + 2, y: a.y + a.h, z: a.z + a.d });
          svg += '<line x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) + '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '" stroke="#ffd27a" stroke-width="1.8"/>';
          svg += '<text x="' + ((p1.x+p2.x)/2).toFixed(1) + '" y="' + ((p1.y+p2.y)/2 - 5).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#ffd27a" stroke="#000" stroke-width="2.5" paint-order="stroke">' + F(a.w) + '</text>';
          svg += '<line x1="' + p3.x.toFixed(1) + '" y1="' + p3.y.toFixed(1) + '" x2="' + p4.x.toFixed(1) + '" y2="' + p4.y.toFixed(1) + '" stroke="#ffd27a" stroke-width="1.8"/>';
          svg += '<text x="' + ((p3.x+p4.x)/2 + 16).toFixed(1) + '" y="' + ((p3.y+p4.y)/2).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#ffd27a" stroke="#000" stroke-width="2.5" paint-order="stroke">' + F(a.h) + '</text>';
        });
      }

      if (state.measurePts.length) {
        const pts2 = state.measurePts.map(projectTo2D);
        pts2.forEach(pt => {
          svg += '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="6" fill="#ff5252" stroke="#fff" stroke-width="2"/>';
        });
        if (pts2.length === 2) {
          const a = state.measurePts[0], b = state.measurePts[1];
          const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
          svg += '<line x1="' + pts2[0].x.toFixed(1) + '" y1="' + pts2[0].y.toFixed(1) + '" x2="' + pts2[1].x.toFixed(1) + '" y2="' + pts2[1].y.toFixed(1) + '" stroke="#ff5252" stroke-width="2.5" stroke-dasharray="6 3"/>';
          const mx = (pts2[0].x + pts2[1].x)/2, my = (pts2[0].y + pts2[1].y)/2;
          svg += '<rect x="' + (mx - 36).toFixed(1) + '" y="' + (my - 12).toFixed(1) + '" width="72" height="22" rx="6" fill="#111" stroke="#ffd27a" stroke-width="1.5"/>';
          svg += '<text x="' + mx.toFixed(1) + '" y="' + (my + 3).toFixed(1) + '" text-anchor="middle" font-size="12" font-weight="800" fill="#ffd27a">' + F(dist) + '</text>';
        }
      }

      svg += '</svg>';
      overlayEl.innerHTML = svg;
    }

    function renderFrame() {
      if (!state.webglOk || state.disposed) return;
      updateCamera();
      renderer.render(scene, camera);
      renderOverlay();
    }

    // Raycast hit at clientX, clientY
    function pickAt(clientX, clientY) {
      if (!state.webglOk) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera({ x: nx, y: ny }, camera);
      const hits = raycaster.intersectObjects(state.meshes, false);
      return hits.length ? hits[0] : null;
    }

    // Pointer + Touch interaction (1-finger rotate, 2-finger pinch zoom & pan, tap select, double-tap isolate)
    let pointers = new Map();
    let lastDist = 0, lastMid = null, moved = false, downPos = null, lastTapTime = 0, lastTapAsm = null;

    function handleTap(clientX, clientY) {
      const hit = pickAt(clientX, clientY);
      if (state.measureMode && hit) {
        if (state.measurePts.length >= 2) state.measurePts = [];
        state.measurePts.push({ x: hit.point.x, y: hit.point.y, z: hit.point.z });
        renderOverlay();
        if (callbacks && callbacks.onMeasure) callbacks.onMeasure(state.measurePts);
        return;
      }
      const asmId = hit && hit.object.userData && hit.object.userData.part ? hit.object.userData.part.asmId : null;
      const now = Date.now();
      if (asmId && asmId === lastTapAsm && (now - lastTapTime) < 380) {
        // Double-tap -> isolate single cabinet!
        state.isolatedAsmId = asmId;
        state.selectedAsmId = asmId;
        state.explode = 0;
        fitCamera();
        buildScene();
        if (callbacks && callbacks.onIsolate) callbacks.onIsolate(asmId);
        lastTapTime = 0;
        return;
      }
      lastTapTime = now;
      lastTapAsm = asmId;
      state.selectedAsmId = asmId;
      buildScene();
      if (callbacks && callbacks.onSelect) callbacks.onSelect(asmId);
    }

    function bindEvents() {
      const el = renderer ? renderer.domElement : container;
      el.addEventListener('pointerdown', e => {
        el.setPointerCapture && el.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        moved = false;
        downPos = { x: e.clientX, y: e.clientY };
        if (pointers.size === 2) {
          const pts = Array.from(pointers.values());
          lastDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          lastMid = { x: (pts[0].x + pts[1].x)/2, y: (pts[0].y + pts[1].y)/2 };
        }
      });

      el.addEventListener('pointermove', e => {
        if (!pointers.has(e.pointerId)) return;
        const prev = pointers.get(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) moved = true;

        if (pointers.size === 1) {
          const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
          if (e.buttons === 2 || e.shiftKey) {
            // Pan
            const panScale = state.radius * 0.002;
            state.target.x -= dx * panScale * Math.cos(state.theta);
            state.target.z += dx * panScale * Math.sin(state.theta);
            state.target.y += dy * panScale;
          } else {
            state.theta -= dx * 0.01;
            state.phi = Math.max(0.15, Math.min(Math.PI - 0.15, state.phi - dy * 0.01));
          }
          renderFrame();
        } else if (pointers.size === 2) {
          const pts = Array.from(pointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const mid = { x: (pts[0].x + pts[1].x)/2, y: (pts[0].y + pts[1].y)/2 };
          if (lastDist > 0) {
            state.radius = Math.max(20, Math.min(350, state.radius * (lastDist / Math.max(1, dist))));
          }
          if (lastMid) {
            const panScale = state.radius * 0.002;
            state.target.x -= (mid.x - lastMid.x) * panScale * Math.cos(state.theta);
            state.target.z += (mid.x - lastMid.x) * panScale * Math.sin(state.theta);
            state.target.y += (mid.y - lastMid.y) * panScale;
          }
          lastDist = dist;
          lastMid = mid;
          renderFrame();
        }
      });

      function onUp(e) {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) { lastDist = 0; lastMid = null; }
        if (pointers.size === 0 && !moved) {
          handleTap(e.clientX, e.clientY);
        }
      }
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);

      el.addEventListener('wheel', e => {
        e.preventDefault();
        state.radius = Math.max(20, Math.min(350, state.radius * (e.deltaY > 0 ? 1.1 : 0.9)));
        renderFrame();
      }, { passive: false });
    }

    initThree();
    bindEvents();

    return {
      setData(data) {
        state.data = data;
        state.selectedAsmId = null;
        state.isolatedAsmId = null;
        state.explode = 0;
        state.measurePts = [];
        fitCamera();
        buildScene();
      },
      setView(v) {
        if (v === '3d') { state.theta = 0.65; state.phi = 1.15; }
        else if (v === 'front') { state.theta = 0; state.phi = Math.PI / 2; }
        else if (v === 'side') { state.theta = Math.PI / 2; state.phi = Math.PI / 2; }
        else if (v === 'top') { state.theta = 0; state.phi = 0.08; }
        fitCamera();
        renderFrame();
      },
      toggleFronts() { state.showFronts = !state.showFronts; buildScene(); return state.showFronts; },
      toggleBacks() { state.showBacks = !state.showBacks; buildScene(); return state.showBacks; },
      toggleSpace() { state.showSpace = state.showSpace === false; buildScene(); return state.showSpace; },
      toggleDims() { state.showDims = !state.showDims; renderOverlay(); return state.showDims; },
      toggleMeasure() {
        state.measureMode = !state.measureMode;
        state.measurePts = [];
        renderOverlay();
        return state.measureMode;
      },
      selectAssembly(id) { state.selectedAsmId = id; buildScene(); },
      isolateAssembly(id) {
        state.isolatedAsmId = id;
        state.selectedAsmId = id;
        state.explode = 0;
        if (id) { state.theta = 0.72; state.phi = 1.12; }
        fitCamera();
        buildScene();
      },
      setExplode(val) {
        state.explode = Math.max(0, Math.min(1, +val || 0));
        fitCamera();
        state.radius = state.radius * (1 + state.explode * 0.28);
        buildScene();
      },
      resize() {
        if (!state.webglOk) return;
        const w = container.clientWidth || 360, h = container.clientHeight || 340;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderFrame();
      },
      capturePNG() {
        if (!state.webglOk) return null;
        renderFrame();
        return renderer.domElement.toDataURL('image/png');
      },
      getState() { return state; },
      dispose() {
        state.disposed = true;
        if (animId) cancelAnimationFrame(animId);
        if (renderer) renderer.dispose();
      }
    };
  }

  window.ArperoJobs3D = { createViewer };
})();
