// Arpero Shop — Jobs (Project Viewer) Main UI Controller
(function(){
  const TABS = [
    { id: '3d', label: '3D MODEL' },
    { id: 'fit', label: 'FIT & FINISH' },
    { id: 'plan', label: 'PLAN & ELEVATIONS' },
    { id: 'sec', label: 'SECTIONS' },
    { id: 'parts', label: 'PART DRAWINGS' },
    { id: 'lists', label: 'LISTS' },
    { id: 'cuts', label: 'CUT SHEETS' },
    { id: 'files', label: 'FILES' }
  ];

  const UI = {
    openJobId: null,
    subTab: '3d',
    search: '',
    listFilter: 'all',
    partAsmFilter: 'all',
    cutGroupIdx: 0,
    cutSheetIdx: 0,
    activeCutStep: null,
    viewer: null,
    draftAssemblies: [],
    editingJobId: null
  };

  function F(v) {
    return window.ArperoJobsEngine ? window.ArperoJobsEngine.fmtFrac(v) : (Number(v).toFixed(2) + '"');
  }
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function money(n) {
    return '$' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function uid(prefix) {
    return (prefix || 'j') + '_' + Math.random().toString(36).slice(2, 9);
  }

  function ensureJobsState() {
    if (typeof S === 'undefined') return;
    if (!Array.isArray(S.jobs)) {
      S.jobs = window.ArperoJobsData ? window.ArperoJobsData.sampleJobs() : [];
      S.lastJobId = S.jobs[0] ? S.jobs[0].id : null;
      if (typeof save === 'function') save();
    }
  }

  function getJob(id) {
    ensureJobsState();
    return (S.jobs || []).find(j => j.id === id) || null;
  }

  function jobProgress(job, data) {
    const d = data || window.ArperoJobsEngine.generate(job);
    const checks = job.checks || {};
    const total = d.partsList.length;
    let cut = 0, built = 0;
    d.partsList.forEach(p => {
      const c = checks[p.key];
      if (c && c.cut) cut++;
      if (c && c.built) built++;
    });
    return { total, cut, built, pct: total ? Math.round((built / total) * 100) : 0 };
  }

  function downloadFile(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
  }

  function slug(s) {
    return String(s || 'job').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'job';
  }

  function render() {
    ensureJobsState();
    const root = document.getElementById('vJ');
    if (!root) return;

    if (UI.openJobId) {
      const job = getJob(UI.openJobId);
      if (job) {
        renderJobDetail(root, job);
        return;
      }
      UI.openJobId = null;
    }
    if (UI.viewer) { UI.viewer.dispose(); UI.viewer = null; }
    renderJobsHome(root);
  }

  // ---------------- JOBS HOME ----------------
  function renderJobsHome(root) {
    const jobs = (S.jobs || []).slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const lastJob = getJob(S.lastJobId) || jobs[0] || null;
    const q = (UI.search || '').trim().toLowerCase();
    const filtered = jobs.filter(j => {
      if (!q) return true;
      return (j.name || '').toLowerCase().indexOf(q) >= 0 ||
             (j.client || '').toLowerCase().indexOf(q) >= 0 ||
             (j.notes || '').toLowerCase().indexOf(q) >= 0;
    });

    let html = '<div class="j-head"><h2>Jobs · Project Viewer</h2></div>';
    html += '<div class="j-actions">' +
      '<button class="p" onclick="ArperoJobs.openBuilder()">＋ New Job</button>' +
      '<button onclick="ArperoJobs.openImport()">⬇ Import JSON</button>' +
    '</div>';

    if (lastJob) {
      const pr = jobProgress(lastJob);
      html += '<div class="card j-resume" onclick="ArperoJobs.openJob(\'' + esc(lastJob.id) + '\')">' +
        '<div class="j-resume-kicker">Pick up where you left off</div>' +
        '<div class="j-resume-row">' +
          '<div style="min-width:0">' +
            '<div class="name">' + esc(lastJob.name) + '</div>' +
            '<div class="sub">' + esc(lastJob.client || 'Custom Build') + ' · ' + (lastJob.assemblies || []).length + ' assemblies · ' + pr.built + ' of ' + pr.total + ' built</div>' +
          '</div>' +
          '<span class="j-open-pill">OPEN ›</span>' +
        '</div>' +
        '<div class="j-mini-bar"><i style="width:' + pr.pct + '%"></i></div>' +
      '</div>';
    }

    html += '<h2>All jobs (' + filtered.length + ')</h2>';
    html += '<input class="j-search" id="jSearchInput" type="search" placeholder="Search jobs, clients, notes…" value="' + esc(UI.search) + '" oninput="ArperoJobs.setSearch(this.value)">';

    if (!filtered.length) {
      html += '<div class="card"><div class="sub">No matching jobs. Tap ＋ New Job or ⬇ Import JSON to add one.</div></div>';
    } else {
      filtered.forEach(j => {
        const pr = jobProgress(j);
        html += '<div class="card j-card" onclick="ArperoJobs.openJob(\'' + esc(j.id) + '\')">' +
          '<div class="top">' +
            '<div style="min-width:0"><div class="name">' + esc(j.name) + '</div><div class="sub">' + esc(j.client || 'Custom Build') + '</div></div>' +
            '<span class="j-badge">' + esc(j.status || 'Draft') + '</span>' +
          '</div>' +
          '<div class="j-meta">' +
            '<span>' + (j.assemblies || []).length + ' assemblies</span>' +
            '<span>' + pr.cut + '/' + pr.total + ' cut</span>' +
            '<span>' + pr.built + '/' + pr.total + ' built</span>' +
          '</div>' +
          '<div class="j-mini-bar"><i style="width:' + pr.pct + '%"></i></div>' +
          '<div class="row" style="margin-top:8px" onclick="event.stopPropagation()">' +
            '<button class="p" style="flex:1;min-height:38px;font-size:14px" onclick="ArperoJobs.openJob(\'' + esc(j.id) + '\')">Open ›</button>' +
            '<button style="min-height:38px;font-size:14px" onclick="ArperoJobs.openBuilder(\'' + esc(j.id) + '\')">Edit</button>' +
            '<button class="d" style="min-height:38px;font-size:14px" onclick="ArperoJobs.deleteJob(\'' + esc(j.id) + '\')">🗑</button>' +
          '</div>' +
        '</div>';
      });
    }

    root.innerHTML = html;
    // Keep search cursor focus if user was typing
    if (document.activeElement && document.activeElement.id === 'jSearchInput') {
      const el = document.getElementById('jSearchInput');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }
  }

  // ---------------- JOB DETAIL + 7 TABS ----------------
  function renderJobDetail(root, job) {
    const data = window.ArperoJobsEngine.generate(job);
    const pr = jobProgress(job, data);

    let html = '<div class="j-topbar">' +
      '<button class="j-back" onclick="ArperoJobs.closeJob()">‹ Jobs</button>' +
      '<div class="j-title-wrap">' +
        '<div class="name">' + esc(job.name) + '</div>' +
        '<div class="sub">' + esc(job.client || 'Custom Build') + ' · ' + pr.built + ' of ' + pr.total + ' built</div>' +
      '</div>' +
      '<button class="j-back" onclick="ArperoJobs.openBuilder(\'' + esc(job.id) + '\')">Edit</button>' +
    '</div>';

    // Persistent 7-tab bar
    html += '<div class="j-tabbar" id="jSubTabs">' +
      TABS.map(t => '<button class="' + (UI.subTab === t.id ? 'on' : '') + '" data-jtab="' + t.id + '" onclick="ArperoJobs.setSubTab(\'' + t.id + '\')">' + t.label + '</button>').join('') +
    '</div>';

    html += '<div id="jTabBody"></div>';
    root.innerHTML = html;

    const activeTabBtn = root.querySelector('#jSubTabs button.on'); if (activeTabBtn && activeTabBtn.scrollIntoView) activeTabBtn.scrollIntoView({ inline: 'center', block: 'nearest' });
    const body = document.getElementById('jTabBody');
    if (UI.subTab !== '3d' && UI.viewer) {
      UI.viewer.dispose();
      UI.viewer = null;
    }

    if (UI.subTab === '3d') renderTab3D(body, job, data);
    else if (UI.subTab === 'fit') renderTabFit(body, job, data);
    else if (UI.subTab === 'plan') renderTabPlan(body, job, data);
    else if (UI.subTab === 'sec') renderTabSections(body, job, data);
    else if (UI.subTab === 'parts') renderTabParts(body, job, data);
    else if (UI.subTab === 'lists') renderTabLists(body, job, data, pr);
    else if (UI.subTab === 'cuts') renderTabCutSheets(body, job, data);
    else if (UI.subTab === 'files') renderTabFiles(body, job, data);
  }


  function renderTabFit(body, job, data) {
    const P = window.ArperoJobsPanels;
    body.innerHTML = P.fitPanelHTML(job, data) + P.materialsHTML(job, data);
  }

  // ---- TAB 1: 3D MODEL ----
  function renderTab3D(body, job, data) {
    body.innerHTML =
      '<div class="j-3d-wrap">' +
        '<div id="j3dCanvas" style="width:100%;height:100%"></div>' +
        '<div class="j-3d-overlay" id="j3dOverlay"></div>' +
        '<div class="j-3d-hud-top">' +
          '<div class="j-3d-chip" id="j3dSelChip">All Assemblies (' + data.assemblies.length + ')</div>' +
          '<button class="j-3d-chip" id="j3dBackAll" style="display:none;min-height:30px;padding:4px 10px" onclick="ArperoJobs.exitIsolate()">← All</button>' +
        '</div>' +
        '<div class="j-3d-hint">1 finger: rotate · pinch: zoom · 2 fingers: pan · tap: select · double-tap: isolate</div>' +
      '</div>' +

      '<div class="j-3d-bar">' +
        '<button onclick="ArperoJobs.v3d(\'3d\')">3D</button>' +
        '<button onclick="ArperoJobs.v3d(\'front\')">Front</button>' +
        '<button onclick="ArperoJobs.v3d(\'side\')">Side</button>' +
        '<button onclick="ArperoJobs.v3d(\'top\')">Top</button>' +
      '</div>' +
      '<div class="j-3d-bar">' +
        '<button id="jTgFronts" class="on" onclick="ArperoJobs.tg3d(\'fronts\')">Fronts</button>' +
        '<button id="jTgBacks" class="on" onclick="ArperoJobs.tg3d(\'backs\')">Backs</button>' +
        '<button id="jTgDims" onclick="ArperoJobs.tg3d(\'dims\')">Dims</button>' +
        '<button id="jTgMeas" onclick="ArperoJobs.tg3d(\'measure\')">Measure</button>' +
        (data.spaceBox ? '<button id="jTgSpace" class="on" onclick="ArperoJobs.tg3d(\'space\')">Space box</button>' : '') +
      '</div>' +
      (data.fit && data.fit.hasSpace ? '<div class="card jf-mini jf-' + data.fit.status + '" onclick="ArperoJobs.setSubTab(\'fit\')" style="cursor:pointer"><b>FIT CHECK</b> ' + (data.fit.status === 'ok' ? '✅ Fits within clearance' : data.fit.status === 'tight' ? '⚠️ Fits, tighter than clearance' : '❌ Does not fit') + ' <span class="sub">· tap for details ›</span></div>' : '<div class="card jf-mini" onclick="ArperoJobs.setSubTab(\'fit\')" style="cursor:pointer">📐 <b>Fit to Space</b> <span class="sub">· enter the available space ›</span></div>') +

      '<div class="j-explode-box" id="jExplodeBox" style="display:none">' +
        '<label><span>EXPLODE JOINERY VIEW</span><span id="jExplodePct">0%</span></label>' +
        '<input type="range" id="jExplodeSlider" min="0" max="100" value="0" oninput="ArperoJobs.setExplode(this.value)">' +
        '<div class="sub" style="font-size:12px">Pulls parts apart to inspect dadoes, rabbets, pocket screws &amp; dowels.</div>' +
      '</div>' +

      '<div class="card"><h3 style="margin:0 0 8px">Assemblies (' + data.assemblies.length + ')</h3>' +
        '<div id="jAsmList">' +
          data.assemblies.map(a =>
            '<div class="j-asm-item" data-asm="' + esc(a.id) + '" onclick="ArperoJobs.selectAsm(\'' + esc(a.id) + '\')">' +
              '<div style="display:flex;align-items:center;gap:10px;min-width:0">' +
                '<span class="j-asm-code">' + esc(a.code) + '</span>' +
                '<div style="min-width:0"><div style="font-weight:700;font-size:15px">' + esc(a.name) + '</div>' +
                '<div class="sub" style="font-size:12px">' + F(a.w) + ' W × ' + F(a.h) + ' H × ' + F(a.d) + ' D · ' + esc(window.ArperoJobsEngine.joineryLabel(a.joinery)) + '</div></div>' +
              '</div>' +
              '<button onclick="event.stopPropagation();ArperoJobs.isolateAsm(\'' + esc(a.id) + '\')">Inspect</button>' +
            '</div>'
          ).join('') +
        '</div>' +
      '</div>';

    const canvasWrap = document.getElementById('j3dCanvas');
    const overlayEl = document.getElementById('j3dOverlay');
    UI.viewer = window.ArperoJobs3D.createViewer(canvasWrap, overlayEl, {
      onSelect: function(asmId) { update3DSelectionUI(data, asmId, null); },
      onIsolate: function(asmId) { update3DSelectionUI(data, asmId, asmId); },
      onMeasure: function(pts) {
        const chip = document.getElementById('j3dSelChip');
        if (!chip) return;
        if (pts.length === 1) chip.textContent = 'Measure: tap 2nd point';
        else if (pts.length === 2) {
          const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y, pts[1].z - pts[0].z);
          chip.textContent = 'Distance: ' + F(d);
        }
      }
    });
    UI.viewer.setData(data);
  }

  function update3DSelectionUI(data, selId, isoId) {
    const chip = document.getElementById('j3dSelChip');
    const backBtn = document.getElementById('j3dBackAll');
    const expBox = document.getElementById('jExplodeBox');
    const asm = data.assemblies.find(a => a.id === (isoId || selId));
    if (chip) {
      chip.textContent = isoId && asm
        ? ('Isolated: ' + asm.code + ' · ' + asm.name)
        : (asm ? (asm.code + ' · ' + asm.name + ' (double-tap to isolate)') : ('All Assemblies (' + data.assemblies.length + ')'));
    }
    if (backBtn) backBtn.style.display = isoId ? 'inline-block' : 'none';
    if (expBox) {
      expBox.style.display = isoId ? 'block' : 'none';
      if (!isoId) {
        const sl = document.getElementById('jExplodeSlider');
        const lb = document.getElementById('jExplodePct');
        if (sl) sl.value = '0';
        if (lb) lb.textContent = '0%';
      }
    }
    document.querySelectorAll('#jAsmList .j-asm-item').forEach(el => {
      el.classList.toggle('sel', el.dataset.asm === (isoId || selId));
    });
  }

  function titleBlockHTML(job, data) {
    if (!window.ArperoJobsPanels) return '';
    const mat = window.ArperoJobsPanels.finishTitleText(data);
    const fitRow = data.fit && data.fit.hasSpace ? data.fit.rows.filter(r => r.label === 'Whole job').map(r => r.dim.toUpperCase() + ' ' + F(r.space) + ' → ' + F(r.assembled)).join(' · ') : '';
    return '<div class="j-tb"><div><b>' + esc(job.name) + '</b>' + (job.client ? ' · ' + esc(job.client) : '') + ' · Arpero Woodworks</div>' +
      (mat ? '<div><b>Materials/Finish:</b> ' + esc(mat) + '</div>' : '') +
      (fitRow ? '<div><b>Fit to space</b> (space → assembled): ' + fitRow + ' ' + (data.fit.status === 'ok' ? '✅' : data.fit.status === 'tight' ? '⚠️' : '❌') + '</div>' : '') + '</div>';
  }

  // ---- TAB 2: PLAN & ELEVATIONS ----
  function renderTabPlan(body, job, data) {
    const D = window.ArperoJobsDrawings;
    body.innerHTML = titleBlockHTML(job, data) +
      '<div class="j-sheet">' +
        '<div class="j-sheet-title">PLAN VIEW (TOP) <span>' + esc(job.name) + ' · All dims in inches</span></div>' +
        D.renderPlanSVG(job, data) +
      '</div>' +
      '<div class="j-sheet">' +
        '<div class="j-sheet-title">FRONT ELEVATION <span>Overall ' + F(data.bounds.w) + ' W × ' + F(data.bounds.maxY) + ' H</span></div>' +
        D.renderFrontElevationSVG(job, data) +
      '</div>' +
      '<div class="j-sheet">' +
        '<div class="j-sheet-title">SIDE ELEVATION <span>Depth profile &amp; toe-kick clearance</span></div>' +
        D.renderSideElevationSVG(job, data) +
      '</div>';
  }

  // ---- TAB 3: SECTIONS ----
  function renderTabSections(body, job, data) {
    const D = window.ArperoJobsDrawings;
    let html = '<div class="j-sheet">' +
      '<div class="j-sheet-title">DOOR &amp; DRAWER FRONT PROFILES <span>Shaker · Slab · Glass</span></div>' +
      D.renderDoorProfileSectionsSVG() +
    '</div>';

    data.assemblies.forEach(a => {
      html += '<div class="j-sheet">' +
        '<div class="j-sheet-title">SECTION — ' + esc(a.code + ' · ' + a.name) + ' <span>' + F(a.w) + '×' + F(a.h) + '×' + F(a.d) + '</span></div>' +
        D.renderCabinetSectionSVG(a) +
      '</div>';
    });
    body.innerHTML = titleBlockHTML(job, data) + html;
  }

  // ---- TAB 4: PART DRAWINGS ----
  function renderTabParts(body, job, data) {
    const D = window.ArperoJobsDrawings;
    const f = UI.partAsmFilter || 'all';
    const list = f === 'all' ? data.partsList : data.partsList.filter(p => p.cab === f);

    let html = '<div class="j-pills">' +
      '<button class="' + (f === 'all' ? 'on' : '') + '" onclick="ArperoJobs.setPartFilter(\'all\')">All (' + data.partsList.length + ')</button>' +
      data.assemblies.map(a =>
        '<button class="' + (f === a.code ? 'on' : '') + '" onclick="ArperoJobs.setPartFilter(\'' + esc(a.code) + '\')">' + esc(a.code + ' ' + a.name) + '</button>'
      ).join('') +
    '</div>';

    list.forEach(p => {
      html += '<div class="j-sheet">' +
        '<div class="j-sheet-title">' + esc(p.cab + ' · ' + p.name) + ' <span>' + F(p.w) + ' × ' + F(p.l) + ' × ' + F(p.t) + ' · ' + esc(p.matl) + '</span></div>' +
        D.renderPartDrawingSVG(p) +
      '</div>';
    });
    body.innerHTML = titleBlockHTML(job, data) + html;
  }

  // ---- TAB 5: LISTS ----
  function renderTabLists(body, job, data, pr) {
    const f = UI.listFilter || 'all';
    const filters = [
      ['all', 'Shop Checklist'],
      ['doors', 'Doors & fronts'],
      ['drawers', 'Drawer order'],
      ['materials', 'Materials to order'],
      ['hardware', 'Hardware'],
      ['prices', 'Prices'],
      ['confirm', 'Still to confirm']
    ];

    let html = '<div class="card" style="padding:10px 12px">' +
      '<div class="top"><b style="font-size:15px">Shop Checklist: ' + pr.built + ' of ' + pr.total + ' built</b><span class="sub">' + pr.cut + ' of ' + pr.total + ' cut</span></div>' +
      '<div class="bar" style="margin:6px 0 2px"><i style="width:' + pr.pct + '%"></i><span>' + pr.pct + '%</span></div>' +
    '</div>';

    html += '<div class="j-pills">' +
      filters.map(item => '<button class="' + (f === item[0] ? 'on' : '') + '" onclick="ArperoJobs.setListFilter(\'' + item[0] + '\')">' + item[1] + '</button>').join('') +
    '</div>';

    if (f === 'all') {
      const cats = {};
      data.partsList.forEach(p => {
        if (!cats[p.category]) cats[p.category] = [];
        cats[p.category].push(p);
      });
      const checks = job.checks || {};
      Object.keys(cats).forEach(cat => {
        const items = cats[cat];
        const builtC = items.filter(p => checks[p.key] && checks[p.key].built).length;
        html += '<details class="j-acc" open><summary><span>' + esc(cat) + ' (' + items.length + ')</span><span class="sub">' + builtC + '/' + items.length + ' built</span></summary>' +
          '<div class="j-tbl-wrap"><table class="j-tbl"><thead><tr><th>CUT</th><th>BUILT</th><th>CAB</th><th>PART</th><th>W</th><th>L</th><th>T</th><th>MATL</th></tr></thead><tbody>' +
          items.map(p => {
            const c = checks[p.key] || {};
            const kEsc = esc(p.key).replace(/'/g, '&#39;');
            return '<tr class="' + (c.built ? 'done' : '') + '">' +
              '<td><input type="checkbox" class="j-chk" ' + (c.cut ? 'checked' : '') + ' onchange="ArperoJobs.toggleCheck(\'' + kEsc + '\',\'cut\',this.checked)"></td>' +
              '<td><input type="checkbox" class="j-chk" ' + (c.built ? 'checked' : '') + ' onchange="ArperoJobs.toggleCheck(\'' + kEsc + '\',\'built\',this.checked)"></td>' +
              '<td><b>' + esc(p.cab) + '</b></td>' +
              '<td>' + esc(p.name) + (p.qty > 1 ? ' <b>(×' + p.qty + ')</b>' : '') + '</td>' +
              '<td>' + F(p.w) + '</td><td>' + F(p.l) + '</td><td>' + F(p.t) + '</td>' +
              '<td>' + esc(p.matl) + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div></details>';
      });
    } else if (f === 'doors') {
      html += '<div class="card"><h3 style="margin:0 0 8px">Doors &amp; Drawer Fronts (' + data.doorFronts.length + ')</h3>';
      if (!data.doorFronts.length) html += '<div class="sub">No doors or drawer fronts in this job.</div>';
      else {
        html += '<div class="j-tbl-wrap"><table class="j-tbl"><thead><tr><th>CAB</th><th>ITEM</th><th>STYLE</th><th>W</th><th>H</th><th>MATL</th></tr></thead><tbody>' +
          data.doorFronts.map(d => '<tr><td><b>' + esc(d.cab) + '</b></td><td>' + esc(d.item) + '</td><td>' + esc(d.style.toUpperCase()) + '</td><td>' + F(d.w) + '</td><td>' + F(d.h) + '</td><td>' + esc(d.matl) + '</td></tr>').join('') +
        '</tbody></table></div>';
      }
      html += '</div>';
    } else if (f === 'drawers') {
      html += '<div class="card"><h3 style="margin:0 0 8px">Drawer Box Order (' + data.drawerOrders.length + ')</h3>';
      if (!data.drawerOrders.length) html += '<div class="sub">No drawers in this job.</div>';
      else {
        html += '<div class="j-tbl-wrap"><table class="j-tbl"><thead><tr><th>CAB</th><th>#</th><th>BOX W</th><th>BOX D</th><th>BOX H</th><th>SLIDES</th></tr></thead><tbody>' +
          data.drawerOrders.map(d => '<tr><td><b>' + esc(d.cab) + '</b></td><td>#' + d.num + '</td><td>' + F(d.boxW) + '</td><td>' + F(d.boxD) + '</td><td>' + F(d.boxH) + '</td><td>' + d.slideLen + '&quot; soft-close</td></tr>').join('') +
        '</tbody></table></div>';
      }
      html += '</div>';
    } else if (f === 'materials') {
      html += '<div class="card"><h3 style="margin:0 0 8px">Sheet Goods (4×8 Sheets)</h3>';
      if (!data.pricing.sheetLines.length) html += '<div class="sub">No sheet goods in this job.</div>';
      else data.pricing.sheetLines.forEach(s => {
        html += '<div class="le"><div><b>' + esc(s.material) + '</b><small>48&quot; × 96&quot; sheets (from Track-Saw Cut Sheets)</small></div><b>' + s.qty + ' sheet' + (s.qty === 1 ? '' : 's') + '</b></div>';
      });
      html += '<h3 style="margin:14px 0 8px">Hardwood Lumber (incl. 25% waste)</h3>';
      if (!data.pricing.lumberLines.length) html += '<div class="sub">No solid hardwood lumber in this job.</div>';
      else data.pricing.lumberLines.forEach(l => {
        html += '<div class="le"><div><b>' + esc(l.material) + '</b><small>Solid hardwood (4/4–6/4)</small></div><b>' + l.bf + ' bd ft</b></div>';
      });
      if (data.finishInfo) {
        const fi = data.finishInfo;
        html += '<h3 style="margin:14px 0 8px">Materials &amp; Finish</h3>';
        fi.rows.forEach(r => { html += '<div class="le"><div><b>' + esc(r.code + ' · ' + r.name) + '</b><small>Box: ' + esc(r.info.box) + ' · Face frame: ' + esc(r.info.faceFrame) + ' · Fronts: ' + esc(r.info.fronts) + '</small><small>Interior: ' + esc(r.info.interior) + ' · Exterior: ' + esc(r.info.exterior) + ' · Doors: ' + esc(r.info.doors) + '</small></div></div>'; });
        html += '<div class="le"><div><b>Finish' + (fi.product ? ': ' + esc(fi.product) : '') + '</b><small>≈ ' + fi.sqft + ' sq ft surface × ' + fi.coats + ' coats ÷ ' + fi.coverage + ' sq ft/qt</small></div><b>' + fi.quarts + ' qt</b></div>';
      }
      html += '</div>';
    } else if (f === 'hardware') {
      html += '<div class="card"><h3 style="margin:0 0 8px">Hardware &amp; Fasteners</h3>';
      if (!data.hardware.length) html += '<div class="sub">No hardware items.</div>';
      else data.hardware.forEach(h => {
        html += '<div class="le"><div><b>' + esc(h.item) + '</b><small>For: ' + esc(h.cabs.join(', ')) + '</small></div><b>' + h.qty + ' ' + esc(h.unit) + '</b></div>';
      });
      html += '</div>';
    } else if (f === 'prices') {
      const P = data.pricing;
      html += '<div class="card"><h3 style="margin:0 0 8px">Materials &amp; Price Estimate</h3>';
      P.sheetLines.forEach(s => {
        html += '<div class="j-price-row"><span>' + esc(s.material) + ' (' + s.qty + ' sh)</span>' +
          '<span style="display:flex;align-items:center;gap:6px">$<input type="number" step="1" inputmode="decimal" value="' + s.unitPrice + '" onchange="ArperoJobs.setSheetPrice(\'' + esc(s.material).replace(/'/g, '&#39;') + '\',this.value)">/sh = <b>' + money(s.total) + '</b></span></div>';
      });
      P.lumberLines.forEach(l => {
        html += '<div class="j-price-row"><span>' + esc(l.material) + ' (' + l.bf + ' bf)</span>' +
          '<span style="display:flex;align-items:center;gap:6px">$<input type="number" step="0.5" inputmode="decimal" value="' + l.unitPrice + '" onchange="ArperoJobs.setLumberPrice(\'' + esc(l.material).replace(/'/g, '&#39;') + '\',this.value)">/bf = <b>' + money(l.total) + '</b></span></div>';
      });
      html += '<div class="j-price-row"><span>Hardware &amp; consumables</span><b>' + money(P.hardwareCost) + '</b></div>';
      if (data.finishInfo) {
        const fi = data.finishInfo;
        html += '<div class="j-price-row"><span>Finish' + (fi.product ? ' (' + esc(fi.product) + ')' : '') + ' · ' + fi.quarts + ' qt</span><span style="display:flex;align-items:center;gap:4px">$<input type="number" step="1" inputmode="decimal" style="width:64px!important" value="' + fi.priceQt + '" onchange="ArperoJobs.setFinishPrice(\'pricePerQt\',this.value)">/qt</span></div>';
        html += '<div class="j-price-row"><span class="sub">Coverage sq ft/qt · coats</span><span style="display:flex;align-items:center;gap:4px"><input type="number" step="5" inputmode="decimal" style="width:68px!important" value="' + fi.coverage + '" onchange="ArperoJobs.setFinishPrice(\'coverage\',this.value)"> · <input type="number" step="1" inputmode="numeric" style="width:54px!important" value="' + fi.coats + '" onchange="ArperoJobs.setFinishPrice(\'coats\',this.value)"> = <b>' + money(fi.cost) + '</b></span></div>';
      }
      html += '<div class="j-price-row"><span><b>Materials Total</b></span><b style="color:#ffd27a">' + money(P.materialsTotal) + '</b></div>';
      html += '<div class="j-price-row"><span>Shop labor (hrs @ $/hr)</span>' +
        '<span style="display:flex;align-items:center;gap:4px"><input type="number" step="1" style="width:64px!important" value="' + P.estHours + '" onchange="ArperoJobs.setPricingField(\'estHours\',this.value)">h × $<input type="number" step="5" style="width:68px!important" value="' + P.laborRate + '" onchange="ArperoJobs.setPricingField(\'laborRate\',this.value)"></span></div>';
      html += '<div class="j-price-row"><span>Markup %</span>' +
        '<span style="display:flex;align-items:center;gap:4px"><input type="number" step="5" style="width:74px!important" value="' + P.markupPct + '" onchange="ArperoJobs.setPricingField(\'markupPct\',this.value)">%</span></div>';
      html += '<div class="j-price-row" style="border-top:2px solid rgba(255,210,122,.5);margin-top:6px;padding-top:10px;font-size:16px"><span><b>Suggested Quote Price</b></span><b style="color:#9fe8b0;font-size:18px">' + money(P.suggestedPrice) + '</b></div>';
      html += '<div class="sub" style="margin:6px 0 10px">50% Deposit to start: <b>' + money(P.suggestedPrice / 2) + '</b></div>';
      html += '<button class="p" style="width:100%" onclick="ArperoJobs.createQuoteFromJob()">📄 Create Quote in Arpero Shop</button>';
      html += '</div>';
    } else if (f === 'confirm') {
      const items = job.stillToConfirm || [];
      html += '<div class="card"><h3 style="margin:0 0 8px">Still to Confirm</h3>';
      if (!items.length) html += '<div class="sub">Nothing pending confirmation.</div>';
      items.forEach(it => {
        html += '<div class="le"><label style="display:flex;align-items:center;gap:10px;flex:1;cursor:pointer">' +
          '<input type="checkbox" class="j-chk" ' + (it.done ? 'checked' : '') + ' onchange="ArperoJobs.toggleConfirm(\'' + esc(it.id) + '\',this.checked)">' +
          '<span style="' + (it.done ? 'text-decoration:line-through;opacity:.6' : '') + '">' + esc(it.text) + '</span></label>' +
          '<button class="d" onclick="ArperoJobs.delConfirm(\'' + esc(it.id) + '\')">✕</button></div>';
      });
      html += '<div class="ql" style="margin-top:10px"><input id="jNewConf" placeholder="Add item to confirm…"><button class="p" onclick="ArperoJobs.addConfirm()">＋</button></div></div>';

      html += '<div class="card"><h3 style="margin:0 0 6px">Job Notes (Dictation-Friendly)</h3>' +
        '<div class="sub" style="margin-bottom:6px">Tap the microphone on your iPhone keyboard to dictate shop notes or changes.</div>' +
        '<textarea id="jNotesBox" rows="4" style="width:100%;padding:10px" onchange="ArperoJobs.saveNotes(this.value)">' + esc(job.notes || '') + '</textarea>' +
      '</div>';
    }

    body.innerHTML = html;
  }

  // ---- TAB 6: CUT SHEETS (Track-Saw Guillotine Nesting + Handling-Optimized Cut Sequence) ----
  function renderTabCutSheets(body, job, data) {
    const N = window.ArperoJobsNesting;
    const nest = data.nesting;
    const kerf = (job.cutSettings && job.cutSettings.kerf) || 0.125;
    const lockGrain = job.cutSettings ? job.cutSettings.lockGrain !== false : true;

    let html = '<div class="j-warn">⚠️ <b>Track Saw Cut Sheets:</b> Every cut is a straight edge-to-edge guillotine cut. Verify dimensions, squareness, and blade kerf (' + F(kerf) + ') before cutting.</div>';

    html += '<div class="card" style="padding:10px 12px">' +
      '<div class="j-cnc-ctrl">' +
        '<label>Track Saw Kerf (in)<input type="number" step="0.03125" min="0" max="0.5" inputmode="decimal" value="' + kerf + '" onchange="ArperoJobs.setCutKerf(this.value)"></label>' +
        '<label>Grain Direction<select onchange="ArperoJobs.setCutGrain(this.value)"><option value="1" ' + (lockGrain ? 'selected' : '') + '>Lock along 96&quot; length</option><option value="0" ' + (!lockGrain ? 'selected' : '') + '>Allow 90° rotation</option></select></label>' +
      '</div>' +
    '</div>';

    if (!nest || !nest.groups || !nest.groups.length) {
      html += '<div class="card"><div class="sub">This job uses solid hardwood lumber only (no 4×8 sheet goods to nest). Check LISTS → Materials to order for board-foot totals.</div></div>';
      body.innerHTML = html;
      return;
    }

    if (UI.cutGroupIdx >= nest.groups.length) UI.cutGroupIdx = 0;
    const grp = nest.groups[UI.cutGroupIdx];
    if (UI.cutSheetIdx >= grp.sheets.length) UI.cutSheetIdx = 0;
    const sheet = grp.sheets[UI.cutSheetIdx];
    if (UI.activeCutStep != null && UI.activeCutStep > sheet.totalCuts) UI.activeCutStep = null;

    // Material group buttons
    html += '<div class="j-pills">' +
      nest.groups.map((g, gi) =>
        '<button class="' + (gi === UI.cutGroupIdx ? 'on' : '') + '" onclick="ArperoJobs.selCutGroup(' + gi + ')">' + esc(g.material) + ' (' + g.sheets.length + ' sh · ' + g.totalCuts + ' cuts)</button>'
      ).join('') +
    '</div>';

    // Sheet buttons
    html += '<div class="j-sheet-btns">' +
      grp.sheets.map((sh, si) =>
        '<button class="' + (si === UI.cutSheetIdx ? 'on' : '') + '" onclick="ArperoJobs.selCutSheet(' + si + ')">Sheet ' + sh.sheetNum + ' · ' + sh.totalCuts + ' cuts · ' + sh.utilPct + '%</button>'
      ).join('') +
    '</div>';

    // Dimensioned SVG diagram with highlighted active cut step
    html += '<div class="j-sheet">' +
      '<div class="j-sheet-title">' + esc(grp.material) + ' — SHEET ' + sheet.sheetNum + ' OF ' + grp.sheets.length +
      ' <span>Total Cuts: ' + sheet.totalCuts + ' · ' + sheet.utilPct + '% used</span></div>' +
      N.renderSheetSVG(sheet, UI.activeCutStep) +
    '</div>';

    // Step-by-step handling-optimized Track Saw Cut Sequence
    html += '<div class="card">' +
      '<div class="top" style="align-items:center;margin-bottom:8px">' +
        '<div><h3 style="margin:0">Track Saw Cut Sequence (' + sheet.totalCuts + ' Cuts)</h3>' +
        '<div class="sub" style="font-size:12px">Breaks 4×8 sheet into manageable pieces first. Tap any step to highlight its cut line above.</div></div>' +
      '</div>' +
      '<div class="row" style="margin-bottom:8px">' +
        '<button style="flex:1;min-height:38px;font-size:13px" onclick="ArperoJobs.stepCut(-1)">◀ Prev Cut</button>' +
        '<button style="flex:1;min-height:38px;font-size:13px" onclick="ArperoJobs.stepCut(1)">Next Cut ▶</button>' +
        '<button style="min-height:38px;font-size:13px" onclick="ArperoJobs.setActiveCut(null)">Clear</button>' +
      '</div>';

    sheet.cuts.forEach(c => {
      const isAct = UI.activeCutStep === c.step;
      html += '<div class="j-asm-item ' + (isAct ? 'sel' : '') + '" onclick="ArperoJobs.setActiveCut(' + c.step + ')">' +
        '<div style="display:flex;align-items:flex-start;gap:10px">' +
          '<span class="j-asm-code" style="' + (isAct ? 'background:#d42020;color:#fff' : '') + '">' + c.step + '</span>' +
          '<div style="font-size:13.5px;line-height:1.35">' + esc(c.text) + '</div>' +
        '</div>' +
      '</div>';
    });

    html += '<div class="row" style="margin-top:10px">' +
      '<button class="p" style="flex:1" onclick="ArperoJobs.printCutSheets()">🖨 Printable Cut-Sheet &amp; Labels</button>' +
    '</div>' +
    '<div class="row" style="margin-top:6px">' +
      '<button style="flex:1;min-height:40px;font-size:13px" onclick="ArperoJobs.dlSheetDXF(' + UI.cutGroupIdx + ',' + UI.cutSheetIdx + ')">⬇ Export DXF</button>' +
      '<button style="flex:1;min-height:40px;font-size:13px" onclick="ArperoJobs.dlSheetSVG(' + UI.cutGroupIdx + ',' + UI.cutSheetIdx + ')">⬇ Export SVG</button>' +
    '</div></div>';

    body.innerHTML = html;
  }

  // ---- TAB 7: FILES ----
  function renderTabFiles(body, job, data) {
    let html = '<div class="card"><h3 style="margin:0 0 8px">Exports &amp; Shop Files</h3>' +
      '<div class="j-file-row">' +
        '<div><b>Full Drawing Set (PDF / Print)</b><div class="sub">Plan, Elevations, Sections, Cut List &amp; Track-Saw Cut Sheets</div></div>' +
        '<button class="p" onclick="ArperoJobs.printDrawingSet()">Print / PDF</button>' +
      '</div>' +
      '<div class="j-file-row">' +
        '<div><b>3D Model Render (PNG)</b><div class="sub">High-res snapshot of the 3D model</div></div>' +
        '<button onclick="ArperoJobs.download3DPng()">⬇ PNG</button>' +
      '</div>' +
      '<div class="j-file-row">' +
        '<div><b>Printable Cut-Sheet &amp; Part Labels</b><div class="sub">Track-saw diagrams, cut sequence &amp; stick-on part labels</div></div>' +
        '<button onclick="ArperoJobs.printCutSheets()">🖨 Open</button>' +
      '</div>' +
      '<div class="j-file-row">' +
        '<div><b>Job Parametric JSON Spec</b><div class="sub">Share with Bots Manager or back up</div></div>' +
        '<button onclick="ArperoJobs.exportJobJSON()">⬇ JSON</button>' +
      '</div>' +
    '</div>';

    if (data.nesting && data.nesting.groups.length) {
      html += '<div class="card"><h3 style="margin:0 0 8px">Nested Sheet Files (DXF &amp; SVG)</h3>';
      data.nesting.groups.forEach((g, gi) => {
        g.sheets.forEach((sh, si) => {
          html += '<div class="j-file-row">' +
            '<div><b>' + esc(g.material) + ' — Sheet ' + sh.sheetNum + '</b><div class="sub">' + sh.placements.length + ' parts · ' + sh.totalCuts + ' cuts · ' + sh.utilPct + '% used</div></div>' +
            '<div style="display:flex;gap:6px">' +
              '<button style="min-height:38px;font-size:13px" onclick="ArperoJobs.dlSheetDXF(' + gi + ',' + si + ')">DXF</button>' +
              '<button style="min-height:38px;font-size:13px" onclick="ArperoJobs.dlSheetSVG(' + gi + ',' + si + ')">SVG</button>' +
            '</div>' +
          '</div>';
        });
      });
      html += '</div>';
    }
    body.innerHTML = html;
  }

  // ---------------- PRINTABLE DRAWING SET & CUT SHEETS ----------------
  function openPrintDoc(title, bodyHtml) {
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(title) + '</title>' +
      '<style>body{font-family:-apple-system,system-ui,sans-serif;color:#111;background:#fff;margin:0;padding:18px;max-width:920px;margin:0 auto}' +
      'h1,h2,h3{margin:10px 0 6px}.hdr{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #111;padding-bottom:10px;margin-bottom:14px}' +
      '.hdr img{height:48px}.box{border:1.5px solid #111;border-radius:8px;padding:10px;margin:12px 0;page-break-inside:avoid}' +
      'svg{width:100%;height:auto;display:block}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #999;padding:5px 6px;text-align:left}th{background:#eee}' +
      '.lbls{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.lbl{border:1px dashed #333;padding:8px;border-radius:6px;font-size:12px;page-break-inside:avoid}' +
      '.noprint{margin-bottom:12px}@media print{.noprint{display:none}}</style></head><body>' +
      '<div class="noprint"><button onclick="window.print()" style="padding:10px 18px;font-size:16px;font-weight:700;background:#111;color:#fff;border:0;border-radius:8px;cursor:pointer">🖨 Print / Save as PDF</button></div>' +
      '<div class="hdr"><div style="display:flex;align-items:center;gap:12px"><img src="logo.png?v=2" alt="Arpero Woodworks"><div><h1 style="margin:0;font-size:20px">' + esc(title) + '</h1><div style="font-size:12px;color:#555">Arpero Woodworks · Houston Metro · arperowoodworks.com</div></div></div><div style="font-size:12px;text-align:right">Verify all dimensions<br>before cutting</div></div>' +
      bodyHtml + '</body></html>';
    const w = window.open('', '_blank');
    if (w) { w.document.open(); w.document.write(html); w.document.close(); }
    else downloadFile(slug(title) + '.html', html, 'text/html;charset=utf-8');
  }

  function printCutSheets() {
    const job = getJob(UI.openJobId);
    if (!job) return;
    const data = window.ArperoJobsEngine.generate(job);
    const N = window.ArperoJobsNesting;
    if (!data.nesting || !data.nesting.groups.length) { alert('No 4×8 sheet goods in this job.'); return; }

    let out = '';
    data.nesting.groups.forEach(g => {
      g.sheets.forEach(sh => {
        out += '<div class="box"><h2>' + esc(g.material) + ' — Sheet ' + sh.sheetNum + ' (' + sh.totalCuts + ' Cuts · ' + sh.utilPct + '% Used)</h2>' +
          N.renderSheetSVG(sh, null) +
          '<h3>Track Saw Cut Sequence</h3><ol style="font-size:13px;line-height:1.5">' +
          sh.cuts.map(c => '<li>' + esc(c.text) + '</li>').join('') +
          '</ol></div>';
      });
    });

    out += '<div class="box"><h2>Part Cut Labels</h2><div class="lbls">' +
      data.partsList.map(p =>
        '<div class="lbl"><b>' + esc(p.cab + ' · ' + p.name) + '</b><br>' +
        '<b>' + F(p.w) + ' × ' + F(p.l) + ' × ' + F(p.t) + '</b>' + (p.qty > 1 ? (' (QTY ' + p.qty + ')') : '') + '<br>' +
        esc(p.matl) + '</div>'
      ).join('') +
    '</div></div>';

    openPrintDoc(job.name + ' — Track Saw Cut Sheets', out);
  }

  function printDrawingSet() {
    const job = getJob(UI.openJobId);
    if (!job) return;
    const data = window.ArperoJobsEngine.generate(job);
    const D = window.ArperoJobsDrawings;
    const N = window.ArperoJobsNesting;

    let out = (window.ArperoJobsPanels ? '<div class="box" style="font-size:12.5px"><b>Materials &amp; finish:</b> ' + esc(window.ArperoJobsPanels.finishTitleText(data)) + (data.fit && data.fit.hasSpace ? '<br><b>Fit to space:</b> ' + data.fit.rows.filter(r => r.label === 'Whole job').map(r => r.dim.toUpperCase() + ' space ' + F(r.space) + ' → assembled ' + F(r.assembled)).join(' · ') : '') + '</div>' : '') +
      '<div class="box"><h2>Plan View (Top)</h2>' + D.renderPlanSVG(job, data) + '</div>' +
      '<div class="box"><h2>Front Elevation</h2>' + D.renderFrontElevationSVG(job, data) + '</div>' +
      '<div class="box"><h2>Side Elevation</h2>' + D.renderSideElevationSVG(job, data) + '</div>' +
      '<div class="box"><h2>Door &amp; Drawer Front Profiles</h2>' + D.renderDoorProfileSectionsSVG() + '</div>';

    data.assemblies.forEach(a => {
      out += '<div class="box"><h2>Section — ' + esc(a.code + ' ' + a.name) + '</h2>' + D.renderCabinetSectionSVG(a) + '</div>';
    });

    out += '<div class="box"><h2>Complete Cut List (' + data.partsList.length + ' parts)</h2><table><thead><tr><th>CAB</th><th>PART</th><th>QTY</th><th>W</th><th>L</th><th>T</th><th>MATERIAL</th></tr></thead><tbody>' +
      data.partsList.map(p => '<tr><td><b>' + esc(p.cab) + '</b></td><td>' + esc(p.name) + '</td><td>' + p.qty + '</td><td>' + F(p.w) + '</td><td>' + F(p.l) + '</td><td>' + F(p.t) + '</td><td>' + esc(p.matl) + '</td></tr>').join('') +
    '</tbody></table></div>';

    if (data.nesting && data.nesting.groups.length) {
      data.nesting.groups.forEach(g => {
        g.sheets.forEach(sh => {
          out += '<div class="box"><h2>Cut Sheet: ' + esc(g.material) + ' — Sheet ' + sh.sheetNum + ' (' + sh.totalCuts + ' Cuts)</h2>' +
            N.renderSheetSVG(sh, null) +
            '<ol style="font-size:12.5px">' + sh.cuts.map(c => '<li>' + esc(c.text) + '</li>').join('') + '</ol></div>';
        });
      });
    }

    openPrintDoc(job.name + ' — Drawing Set', out);
  }

  // ---------------- CREATE QUOTE FROM JOB ----------------
  function createQuoteFromJob() {
    const job = getJob(UI.openJobId);
    if (!job) return;
    const data = window.ArperoJobsEngine.generate(job);
    const P = data.pricing;

    const newQ = {
      id: Math.random().toString(36).slice(2),
      num: (S.quotes.reduce((a, x) => Math.max(a, x.num || 0), 1000)) + 1,
      date: typeof TODAY === 'function' ? TODAY() : new Date().toISOString().slice(0, 10),
      valid: typeof addD === 'function' ? addD(TODAY(), 14) : '',
      customer: job.client || job.name,
      contact: '',
      items: [],
      custom: [
        { desc: job.name + ' (' + data.assemblies.map(a => a.code + ' ' + a.name).join(', ') + ')', price: P.suggestedPrice }
      ],
      mats: [],
      xcost: Math.round(P.materialsTotal * 100) / 100,
      disc: 0,
      discT: '%',
      dep: 50,
      tax: false,
      status: 'Draft',
      notes: 'Custom build per Arpero Shop job spec. ' + (job.notes || '').slice(0, 220)
    };
    S.quotes.push(newQ);
    if (typeof save === 'function') save();
    if (typeof tab === 'function') tab('q');
    if (typeof editQ === 'function') editQ(newQ.id);
  }

  // ---------------- NEW JOB BUILDER & JSON IMPORT DIALOGS ----------------
  function ensureDialogs() {
    if (document.getElementById('jBuildDlg')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML =
      '<dialog id="jBuildDlg"><form method="dialog" id="jBuildForm">' +
        '<div class="name" id="jBuildTitle">New Job</div>' +
        '<label>Job Name<input id="jbName" required placeholder="e.g. Pantry Cabinets or Walnut Bench"></label>' +
        '<label>Client Name<input id="jbClient" placeholder="e.g. Smith Kitchen"></label>' +
        '<label>Notes (tap iPhone mic to dictate)<textarea id="jbNotes" rows="3" placeholder="Wood species, finish, joinery, site notes…"></textarea></label>' +
        '<div class="j-asm-draft" id="jbSpaceBox"><div style="font-weight:700;font-size:14px;margin-bottom:4px">📐 Available space (optional — enter first)</div>' +
        '<div class="sub" style="font-size:12px;margin-bottom:6px">Max Width, Height, Depth of the space. Fractions OK (35 7/16). Pieces are sized to fit inside.</div>' +
        '<div class="j-grid3"><label>Max W<input id="jbSpW" type="text" inputmode="decimal" placeholder="54"></label><label>Max H<input id="jbSpH" type="text" inputmode="decimal" placeholder="84"></label><label>Max D<input id="jbSpD" type="text" inputmode="decimal" placeholder="24"></label></div>' +
        '<div class="j-grid2" style="margin-top:6px"><label>Fit clearance<input id="jbSpC" type="text" inputmode="decimal" placeholder="1/8"></label><label>Scribe / filler<input id="jbSpS" type="text" inputmode="decimal" placeholder="0"></label></div></div>' +
        '<h3 style="margin:12px 0 6px">Assemblies</h3>' +
        '<div id="jbAsmList"></div>' +
        '<div class="j-asm-draft">' +
          '<div style="font-weight:700;font-size:14px;margin-bottom:6px">Add Cabinet or Furniture Piece</div>' +
          '<label>Type<select id="jbType" onchange="ArperoJobs.onTypePreset()">' +
            '<option value="base_drawer">Base Cabinet (3-Drawer)</option>' +
            '<option value="base_door">Base Cabinet (Doors)</option>' +
            '<option value="upper">Upper Cabinet (Doors)</option>' +
            '<option value="upper_glass">Upper Cabinet (Glass Doors)</option>' +
            '<option value="tall">Tall Pantry Cabinet</option>' +
            '<option value="bench">Solid Wood Entry Bench</option>' +
            '<option value="table">Solid Wood Table</option>' +
          '</select></label>' +
          '<div class="j-grid3">' +
            '<label>W (in)<input id="jbW" type="number" step="0.25" value="30"></label>' +
            '<label>H (in)<input id="jbH" type="number" step="0.25" value="34.5"></label>' +
            '<label>D (in)<input id="jbD" type="number" step="0.25" value="24"></label>' +
          '</div>' +
          '<div class="j-grid2">' +
            '<label>Joinery<select id="jbJoin">' +
              '<option value="pocket_screw">Pocket Screws (Kreg)</option>' +
              '<option value="dado">Dadoes &amp; Rabbets</option>' +
              '<option value="dowel">Dowels</option>' +
              '<option value="rabbet">Rabbets</option>' +
            '</select></label>' +
            '<label>Door / Front Style<select id="jbStyle">' +
              '<option value="shaker">Shaker</option>' +
              '<option value="slab">Slab</option>' +
              '<option value="glass">Glass</option>' +
            '</select></label>' +
          '</div>' +
          '<div class="j-grid3">' +
            '<label>Drawers<input id="jbDrw" type="number" min="0" max="6" value="3"></label>' +
            '<label>Shelves<input id="jbShl" type="number" min="0" max="6" value="0"></label>' +
            '<label>Face Frame<select id="jbFF"><option value="1">Yes</option><option value="0">No</option></select></label>' +
          '</div>' +
          '<label>Material<select id="jbMat">' +
            '<option value="3/4&quot; Birch Ply">3/4&quot; Birch Ply (Boxes)</option>' +
            '<option value="Walnut">Solid Walnut</option>' +
            '<option value="Hard Maple">Solid Hard Maple</option>' +
            '<option value="White Oak">Solid White Oak</option>' +
            '<option value="Cherry">Solid Cherry</option>' +
          '</select></label>' +
          '<button type="button" style="width:100%;margin-top:8px" onclick="ArperoJobs.addDraftAsm()">＋ Add Assembly to Job</button>' +
        '</div>' +
        '<div class="row" style="margin-top:12px">' +
          '<button class="p" style="flex:1" value="save" onclick="ArperoJobs.saveBuilder(event)">Save &amp; Open Job</button>' +
          '<button value="cancel" formnovalidate>Cancel</button>' +
        '</div>' +
      '</form></dialog>' +

      '<dialog id="jImpDlg"><form method="dialog">' +
        '<div class="name">Import Job JSON</div>' +
        '<div class="sub" style="margin:4px 0 8px">Paste a parametric job JSON spec from Bots Manager (see JOB_SCHEMA.md).</div>' +
        '<textarea id="jImpText" rows="10" style="width:100%;font-family:monospace;padding:10px" placeholder="{ &quot;name&quot;: &quot;My Build&quot;, &quot;assemblies&quot;: [...] }"></textarea>' +
        '<div id="jImpErr" class="red" style="font-size:13px;margin-top:4px"></div>' +
        '<div class="row" style="margin-top:10px">' +
          '<button class="p" style="flex:1" type="button" onclick="ArperoJobs.doImportJSON()">Import &amp; Open</button>' +
          '<button value="cancel" formnovalidate>Cancel</button>' +
        '</div>' +
      '</form></dialog>';
    document.body.appendChild(wrap);
  }

  function renderDraftAsms() {
    const el = document.getElementById('jbAsmList');
    if (!el) return;
    if (!UI.draftAssemblies.length) {
      el.innerHTML = '<div class="sub" style="margin-bottom:6px">No assemblies added yet — configure one below and tap ＋ Add Assembly.</div>';
      return;
    }
    el.innerHTML = UI.draftAssemblies.map((a, idx) =>
      '<div class="le"><div><b>' + esc(a.code) + ' · ' + esc(a.name) + '</b><small>' + F(a.w) + '×' + F(a.h) + '×' + F(a.d) + ' · ' + esc(a.joinery) + '</small></div>' +
      '<button type="button" class="d" onclick="ArperoJobs.delDraftAsm(' + idx + ')">✕</button></div>'
    ).join('');
  }

  // ---------------- PUBLIC API ----------------
  window.ArperoJobs = {
    render,

    // ---- Fit to space / shop settings / materials ----
    setSpace(scope, field, value) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.space = job.space || {};
      if (field === 'fitHeight') job.space.fitHeight = value;
      else {
        const v = window.ArperoJobsFit.parseInches(value);
        if (value !== '' && v == null) { alert('Enter inches, e.g. 35 7/16 or 35.5'); render(); return; }
        if (v == null) delete job.space[field]; else job.space[field] = v;
      }
      job.space.enabled = true;
      job.updatedAt = Date.now();
      if (typeof save === 'function') save(); render();
    },
    clearSpace() { const job = getJob(UI.openJobId); if (!job) return; delete job.space; if (typeof save === 'function') save(); render(); },
    setAsmSpace(i, field, value) {
      const job = getJob(UI.openJobId); if (!job || !job.assemblies[i]) return;
      const a = job.assemblies[i]; a.space = a.space || {};
      const v = window.ArperoJobsFit.parseInches(value);
      if (value !== '' && v == null) { alert('Enter inches, e.g. 35 7/16'); render(); return; }
      if (v == null) delete a.space[field]; else a.space[field] = v;
      if (typeof save === 'function') save(); render();
    },
    setLockW(i, on) { const job = getJob(UI.openJobId); if (!job || !job.assemblies[i]) return; job.assemblies[i].lockW = !!on; if (typeof save === 'function') save(); render(); },
    setShop(field, value) {
      if (typeof S === 'undefined') return;
      S.jobShop = S.jobShop || {};
      if (field === 'actualThickness') S.jobShop.actualThickness = !!value;
      else if (field === 'drawerMount') S.jobShop.drawerMount = value;
      else { const v = window.ArperoJobsFit.parseInches(value); if (v == null || v < 0) { render(); return; } S.jobShop[field] = v; }
      if (typeof save === 'function') save(); render();
    },
    setThickness(mat, value) {
      if (typeof S === 'undefined') return;
      S.jobShop = S.jobShop || {}; S.jobShop.thickness = S.jobShop.thickness || {};
      const v = window.ArperoJobsFit.parseInches(value);
      if (v == null || v <= 0) { render(); return; }
      S.jobShop.thickness[mat] = v;
      if (typeof save === 'function') save(); render();
    },
    resetShop() { if (typeof S === 'undefined') return; delete S.jobShop; if (typeof save === 'function') save(); render(); },
    _matTarget(scope) {
      const job = getJob(UI.openJobId); if (!job) return null;
      if (scope === 'job') return job;
      const i = +String(scope).replace('asm', '');
      return job.assemblies[i] || null;
    },
    setMatScope(s) { window.ArperoJobs._matScope = s; render(); },
    setMaterial(scope, key, val) {
      const t = window.ArperoJobs._matTarget(scope); if (!t) return;
      t.materials = t.materials || {};
      if (!val) delete t.materials[key]; else t.materials[key] = val;
      if (typeof save === 'function') save(); render();
    },
    setColor(scope, key, type, name, hex) {
      const t = window.ArperoJobs._matTarget(scope); if (!t) return;
      t.finish = t.finish || {};
      if (!hex) delete t.finish[key]; else t.finish[key] = { type: type || 'stain', name: name || 'Custom', hex };
      if (typeof save === 'function') save(); render();
    },
    setColorType(scope, key, type) {
      const t = window.ArperoJobs._matTarget(scope); if (!t || !t.finish || !t.finish[key]) return;
      t.finish[key].type = type;
      if (typeof save === 'function') save(); render();
    },
    setFinishProduct(scope, val) {
      const t = window.ArperoJobs._matTarget(scope); if (!t) return;
      t.finish = t.finish || {};
      if (!val) delete t.finish.product; else t.finish.product = val;
      if (typeof save === 'function') save(); render();
    },
    setFinishPrice(field, val) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.pricing = job.pricing || {}; job.pricing.finish = job.pricing.finish || {};
      job.pricing.finish[field] = Math.max(0, +val || 0);
      if (typeof save === 'function') save(); render();
    },
    setSearch(v) { UI.search = v; render(); },
    openJob(id) {
      UI.openJobId = id;
      S.lastJobId = id;
      const j = getJob(id);
      if (j) j.updatedAt = Date.now();
      UI.subTab = '3d';
      UI.cutGroupIdx = 0; UI.cutSheetIdx = 0; UI.activeCutStep = null;
      if (typeof save === 'function') save();
      render();
    },
    closeJob() {
      UI.openJobId = null;
      render();
    },
    setSubTab(t) {
      UI.subTab = t;
      render();
    },
    deleteJob(id) {
      if (!confirm('Delete this job?')) return;
      S.jobs = (S.jobs || []).filter(j => j.id !== id);
      if (S.lastJobId === id) S.lastJobId = S.jobs[0] ? S.jobs[0].id : null;
      if (UI.openJobId === id) UI.openJobId = null;
      if (typeof save === 'function') save();
      render();
    },

    // 3D controls
    v3d(v) { if (UI.viewer) UI.viewer.setView(v); },
    tg3d(which) {
      if (!UI.viewer) return;
      if (which === 'fronts') document.getElementById('jTgFronts').classList.toggle('on', UI.viewer.toggleFronts());
      if (which === 'backs') document.getElementById('jTgBacks').classList.toggle('on', UI.viewer.toggleBacks());
      if (which === 'dims') document.getElementById('jTgDims').classList.toggle('on', UI.viewer.toggleDims());
      if (which === 'space') { const b = document.getElementById('jTgSpace'); if (b) b.classList.toggle('on', UI.viewer.toggleSpace()); }
      if (which === 'measure') {
        const on = UI.viewer.toggleMeasure();
        document.getElementById('jTgMeas').classList.toggle('on', on);
        const chip = document.getElementById('j3dSelChip');
        if (chip) chip.textContent = on ? 'Measure: tap 1st point' : 'Measure off';
      }
    },
    selectAsm(id) {
      const job = getJob(UI.openJobId);
      if (!job || !UI.viewer) return;
      UI.viewer.selectAssembly(id);
      update3DSelectionUI(window.ArperoJobsEngine.generate(job), id, null);
    },
    isolateAsm(id) {
      const job = getJob(UI.openJobId);
      if (!job || !UI.viewer) return;
      UI.viewer.isolateAssembly(id);
      update3DSelectionUI(window.ArperoJobsEngine.generate(job), id, id);
    },
    exitIsolate() {
      const job = getJob(UI.openJobId);
      if (!job || !UI.viewer) return;
      UI.viewer.isolateAssembly(null);
      update3DSelectionUI(window.ArperoJobsEngine.generate(job), null, null);
    },
    setExplode(v) {
      const pct = Math.round(+v || 0);
      const lb = document.getElementById('jExplodePct');
      if (lb) lb.textContent = pct + '%';
      if (UI.viewer) UI.viewer.setExplode(pct / 100);
    },

    // Parts & Lists controls
    setPartFilter(f) { UI.partAsmFilter = f; render(); },
    setListFilter(f) { UI.listFilter = f; render(); },
    toggleCheck(partKey, field, checked) {
      const job = getJob(UI.openJobId);
      if (!job) return;
      job.checks = job.checks || {};
      job.checks[partKey] = job.checks[partKey] || { cut: false, built: false };
      job.checks[partKey][field] = !!checked;
      if (field === 'built' && checked) job.checks[partKey].cut = true;
      job.updatedAt = Date.now();
      if (typeof save === 'function') save();
      render();
    },
    setSheetPrice(mat, val) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.pricing = job.pricing || {}; job.pricing.sheetPrices = job.pricing.sheetPrices || {};
      job.pricing.sheetPrices[mat] = +val || 0;
      if (typeof save === 'function') save(); render();
    },
    setLumberPrice(mat, val) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.pricing = job.pricing || {}; job.pricing.lumberPrices = job.pricing.lumberPrices || {};
      job.pricing.lumberPrices[mat] = +val || 0;
      if (typeof save === 'function') save(); render();
    },
    setPricingField(field, val) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.pricing = job.pricing || {};
      job.pricing[field] = +val || 0;
      if (typeof save === 'function') save(); render();
    },
    toggleConfirm(cid, done) {
      const job = getJob(UI.openJobId); if (!job) return;
      const it = (job.stillToConfirm || []).find(x => x.id === cid);
      if (it) it.done = !!done;
      if (typeof save === 'function') save(); render();
    },
    delConfirm(cid) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.stillToConfirm = (job.stillToConfirm || []).filter(x => x.id !== cid);
      if (typeof save === 'function') save(); render();
    },
    addConfirm() {
      const job = getJob(UI.openJobId); if (!job) return;
      const inp = document.getElementById('jNewConf');
      const txt = inp && inp.value.trim();
      if (!txt) return;
      job.stillToConfirm = job.stillToConfirm || [];
      job.stillToConfirm.push({ id: uid('c'), text: txt, done: false });
      if (typeof save === 'function') save(); render();
    },
    saveNotes(val) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.notes = val;
      job.updatedAt = Date.now();
      if (typeof save === 'function') save();
    },

    // Cut Sheets controls
    setCutKerf(v) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.cutSettings = job.cutSettings || {};
      job.cutSettings.kerf = Math.max(0, Math.min(0.5, +v || 0.125));
      UI.activeCutStep = null;
      if (typeof save === 'function') save(); render();
    },
    setCutGrain(v) {
      const job = getJob(UI.openJobId); if (!job) return;
      job.cutSettings = job.cutSettings || {};
      job.cutSettings.lockGrain = v === '1';
      UI.activeCutStep = null;
      if (typeof save === 'function') save(); render();
    },
    selCutGroup(gi) { UI.cutGroupIdx = gi; UI.cutSheetIdx = 0; UI.activeCutStep = null; render(); },
    selCutSheet(si) { UI.cutSheetIdx = si; UI.activeCutStep = null; render(); },
    setActiveCut(step) { UI.activeCutStep = (UI.activeCutStep === step ? null : step); render(); },
    stepCut(delta) {
      const job = getJob(UI.openJobId); if (!job) return;
      const data = window.ArperoJobsEngine.generate(job);
      const grp = data.nesting && data.nesting.groups[UI.cutGroupIdx];
      const sh = grp && grp.sheets[UI.cutSheetIdx];
      if (!sh || !sh.totalCuts) return;
      if (UI.activeCutStep == null) UI.activeCutStep = delta > 0 ? 1 : sh.totalCuts;
      else UI.activeCutStep = ((UI.activeCutStep - 1 + delta + sh.totalCuts) % sh.totalCuts) + 1;
      render();
    },
    dlSheetDXF(gi, si) {
      const job = getJob(UI.openJobId); if (!job) return;
      const data = window.ArperoJobsEngine.generate(job);
      const g = data.nesting && data.nesting.groups[gi];
      const sh = g && g.sheets[si];
      if (!sh) return;
      const dxf = window.ArperoJobsNesting.generateSheetDXF(sh);
      downloadFile(slug(job.name) + '-' + slug(g.material) + '-sheet-' + sh.sheetNum + '.dxf', dxf, 'application/dxf');
    },
    dlSheetSVG(gi, si) {
      const job = getJob(UI.openJobId); if (!job) return;
      const data = window.ArperoJobsEngine.generate(job);
      const g = data.nesting && data.nesting.groups[gi];
      const sh = g && g.sheets[si];
      if (!sh) return;
      const svg = window.ArperoJobsNesting.renderSheetSVG(sh, null);
      downloadFile(slug(job.name) + '-' + slug(g.material) + '-sheet-' + sh.sheetNum + '.svg', svg, 'image/svg+xml');
    },
    download3DPng() {
      const job = getJob(UI.openJobId); if (!job) return;
      if (UI.viewer) {
        const url = UI.viewer.capturePNG();
        if (url) {
          const a = document.createElement('a'); a.href = url; a.download = slug(job.name) + '-3d.png';
          document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 500);
          return;
        }
      }
      // Switch to 3D tab briefly to render & capture
      UI.subTab = '3d';
      render();
      setTimeout(() => {
        if (UI.viewer) {
          const url = UI.viewer.capturePNG();
          if (url) {
            const a = document.createElement('a'); a.href = url; a.download = slug(job.name) + '-3d.png';
            document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 500);
          }
        }
      }, 250);
    },
    exportJobJSON() {
      const job = getJob(UI.openJobId); if (!job) return;
      downloadFile(slug(job.name) + '.json', JSON.stringify(job, null, 2), 'application/json');
    },
    printCutSheets,
    printDrawingSet,
    createQuoteFromJob,

    // Builder
    openBuilder(editId) {
      ensureDialogs();
      UI.editingJobId = editId || null;
      const dlg = document.getElementById('jBuildDlg');
      const job = editId ? getJob(editId) : null;
      document.getElementById('jBuildTitle').textContent = job ? ('Edit: ' + job.name) : 'New Job';
      document.getElementById('jbName').value = job ? job.name : '';
      document.getElementById('jbClient').value = job ? (job.client || '') : '';
      document.getElementById('jbNotes').value = job ? (job.notes || '') : '';
      UI.draftAssemblies = job ? JSON.parse(JSON.stringify(job.assemblies || [])) : [];
      const sp = (job && job.space) || {};
      const FF = v => v == null || v === '' ? '' : window.ArperoJobsFit.fmtFrac(v, false);
      document.getElementById('jbSpW').value = FF(sp.w); document.getElementById('jbSpH').value = FF(sp.h); document.getElementById('jbSpD').value = FF(sp.d);
      document.getElementById('jbSpC').value = sp.clearance == null ? '' : FF(sp.clearance); document.getElementById('jbSpS').value = sp.scribe == null ? '' : FF(sp.scribe);
      renderDraftAsms();
      dlg.showModal();
    },
    onTypePreset() {
      const t = document.getElementById('jbType').value;
      const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
      if (t === 'base_drawer') { set('jbW', 30); set('jbH', 34.5); set('jbD', 24); set('jbDrw', 3); set('jbShl', 0); set('jbStyle', 'shaker'); set('jbFF', '1'); set('jbMat', '3/4" Birch Ply'); set('jbJoin', 'pocket_screw'); }
      else if (t === 'base_door') { set('jbW', 24); set('jbH', 34.5); set('jbD', 24); set('jbDrw', 0); set('jbShl', 1); set('jbStyle', 'shaker'); set('jbFF', '1'); set('jbMat', '3/4" Birch Ply'); set('jbJoin', 'dado'); }
      else if (t === 'upper') { set('jbW', 30); set('jbH', 30); set('jbD', 12); set('jbDrw', 0); set('jbShl', 2); set('jbStyle', 'shaker'); set('jbFF', '1'); set('jbMat', '3/4" Birch Ply'); set('jbJoin', 'dado'); }
      else if (t === 'upper_glass') { set('jbW', 30); set('jbH', 30); set('jbD', 12); set('jbDrw', 0); set('jbShl', 2); set('jbStyle', 'glass'); set('jbFF', '1'); set('jbMat', '3/4" Birch Ply'); set('jbJoin', 'dado'); }
      else if (t === 'tall') { set('jbW', 24); set('jbH', 84); set('jbD', 24); set('jbDrw', 0); set('jbShl', 5); set('jbStyle', 'shaker'); set('jbFF', '1'); set('jbMat', '3/4" Birch Ply'); set('jbJoin', 'dado'); }
      else if (t === 'bench') { set('jbW', 36); set('jbH', 18); set('jbD', 14); set('jbDrw', 0); set('jbShl', 1); set('jbStyle', 'slab'); set('jbFF', '0'); set('jbMat', 'Walnut'); set('jbJoin', 'dowel'); }
      else if (t === 'table') { set('jbW', 60); set('jbH', 30); set('jbD', 36); set('jbDrw', 0); set('jbShl', 0); set('jbStyle', 'slab'); set('jbFF', '0'); set('jbMat', 'Walnut'); set('jbJoin', 'dowel'); }
    },
    addDraftAsm() {
      const t = document.getElementById('jbType').value;
      const w = +document.getElementById('jbW').value || 24;
      const h = +document.getElementById('jbH').value || 34.5;
      const d = +document.getElementById('jbD').value || 24;
      const joinery = document.getElementById('jbJoin').value;
      const doorStyle = document.getElementById('jbStyle').value;
      const drawerCount = +document.getElementById('jbDrw').value || 0;
      const shelves = +document.getElementById('jbShl').value || 0;
      const faceFrame = document.getElementById('jbFF').value === '1';
      const mat = document.getElementById('jbMat').value;
      const isFurn = t === 'bench' || t === 'table';
      const isUp = t === 'upper' || t === 'upper_glass';
      const idx = UI.draftAssemblies.length + 1;
      const code = (isFurn ? 'F' : (isUp ? 'U' : (t === 'tall' ? 'T' : 'B'))) + idx;
      const names = {
        base_drawer: w + '" ' + drawerCount + '-Drawer Base',
        base_door: w + '" Door Base',
        upper: w + '" Upper Cabinet',
        upper_glass: w + '" Glass Upper',
        tall: w + '" Tall Pantry',
        bench: mat + ' Entry Bench',
        table: mat + ' Table'
      };
      UI.draftAssemblies.push({
        id: uid('asm'),
        code,
        name: names[t] || (w + '" Assembly'),
        kind: isFurn ? 'furniture' : 'cabinet',
        subtype: isUp ? 'upper' : t,
        w, h, d,
        boxThickness: 0.75,
        backThickness: 0.25,
        boxMaterial: isFurn ? mat : '3/4" Birch Ply',
        backMaterial: '1/4" Birch Ply',
        frontMaterial: isFurn ? mat : 'Hard Maple',
        material: mat,
        joinery,
        faceFrame: !isFurn && faceFrame,
        doorStyle,
        doorCount: isFurn || drawerCount > 0 ? 0 : (w >= 24 ? 2 : 1),
        drawerCount: isFurn ? 0 : drawerCount,
        shelves,
        toeKick: !isFurn && !isUp
      });
      renderDraftAsms();
    },
    delDraftAsm(idx) {
      UI.draftAssemblies.splice(idx, 1);
      renderDraftAsms();
    },
    saveBuilder(e) {
      e.preventDefault();
      const name = document.getElementById('jbName').value.trim();
      if (!name) { document.getElementById('jbName').focus(); return; }
      if (!UI.draftAssemblies.length) {
        // Auto-add the currently configured assembly so saving is 1-tap friendly
        window.ArperoJobs.addDraftAsm();
      }
      const client = document.getElementById('jbClient').value.trim();
      const notes = document.getElementById('jbNotes').value.trim();
      const PI = v => window.ArperoJobsFit.parseInches(v);
      const spNew = {};
      [['w', 'jbSpW'], ['h', 'jbSpH'], ['d', 'jbSpD'], ['clearance', 'jbSpC'], ['scribe', 'jbSpS']].forEach(pair => { const v = PI(document.getElementById(pair[1]).value); if (v != null) spNew[pair[0]] = v; });
      const hasSp = spNew.w > 0 || spNew.h > 0 || spNew.d > 0;
      if (UI.editingJobId) {
        const job = getJob(UI.editingJobId);
        if (job) {
          job.name = name;
          job.client = client;
          job.notes = notes;
          job.assemblies = UI.draftAssemblies;
          if (hasSp) job.space = Object.assign({}, job.space || {}, spNew); else if (!document.getElementById('jbSpW').value && !document.getElementById('jbSpH').value && !document.getElementById('jbSpD').value) delete job.space;
          job.updatedAt = Date.now();
        }
        document.getElementById('jBuildDlg').close('save');
        if (typeof save === 'function') save();
        window.ArperoJobs.openJob(UI.editingJobId);
      } else {
        const newJob = {
          id: uid('job'),
          name,
          client,
          status: 'Draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          notes,
          stillToConfirm: [],
          pricing: JSON.parse(JSON.stringify(window.ArperoJobsData.DEFAULT_PRICING)),
          checks: {},
          assemblies: UI.draftAssemblies
        };
        if (hasSp) newJob.space = spNew;
        S.jobs.unshift(newJob);
        document.getElementById('jBuildDlg').close('save');
        if (typeof save === 'function') save();
        window.ArperoJobs.openJob(newJob.id);
      }
    },

    // JSON Import
    openImport() {
      ensureDialogs();
      document.getElementById('jImpText').value = '';
      document.getElementById('jImpErr').textContent = '';
      document.getElementById('jImpDlg').showModal();
    },
    doImportJSON() {
      const txt = document.getElementById('jImpText').value.trim();
      const errEl = document.getElementById('jImpErr');
      if (!txt) { errEl.textContent = 'Paste a Job JSON spec first.'; return; }
      try {
        const parsed = JSON.parse(txt);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.assemblies) || !parsed.assemblies.length) {
          errEl.textContent = 'JSON must include a "name" and a non-empty "assemblies" array.';
          return;
        }
        const newJob = Object.assign({
          id: uid('job'),
          name: 'Imported Job',
          client: '',
          status: 'Draft',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          notes: '',
          stillToConfirm: [],
          pricing: JSON.parse(JSON.stringify(window.ArperoJobsData.DEFAULT_PRICING)),
          checks: {}
        }, parsed);
        // Ensure unique ID so re-importing doesn't overwrite an existing job unless intentional
        if (getJob(newJob.id)) newJob.id = uid('job');
        newJob.updatedAt = Date.now();
        S.jobs.unshift(newJob);
        document.getElementById('jImpDlg').close('save');
        if (typeof save === 'function') save();
        window.ArperoJobs.openJob(newJob.id);
      } catch (e) {
        errEl.textContent = 'Invalid JSON: ' + e.message;
      }
    }
  };
})();
