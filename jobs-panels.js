// Arpero Shop — Fit-to-Space panel, Fit Check, Shop Settings, Colors/Finishes/Materials picker + info cards
(function () {
  const Fit = () => window.ArperoJobsFit;
  const F = v => Fit().fmtFrac(v);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const DIMS = [['w', 'Max Width'], ['h', 'Max Height'], ['d', 'Max Depth']];
  const Q = "'";

  function inchInput(id, label, val, onchange, ph) {
    const shown = val == null || val === '' ? '' : F(val, false);
    return '<label class="jf-lbl">' + label + '<input id="' + id + '" type="text" inputmode="decimal" autocomplete="off" placeholder="' + (ph || 'e.g. 35 7/16') + '" value="' + esc(shown) + '" onchange="' + onchange + '"></label>';
  }
  const call = (fn, args) => 'ArperoJobs.' + fn + '(' + args.map(a => typeof a === 'number' ? String(a) : Q + a + Q).join(',') + ')';

  function spaceInputs(prefix, sp, scope) {
    sp = sp || {};
    const oc = f => call('setSpace', [scope, f]) .replace(/\)$/, ',this.value)');
    let h = '<div class="jf-grid3">' + DIMS.map(d => inchInput(prefix + d[0], d[1], sp[d[0]], oc(d[0]))).join('') + '</div>';
    h += '<div class="jf-grid2" style="margin-top:6px">' +
      inchInput(prefix + 'clr', 'Fit clearance (total)', sp.clearance == null ? 0.125 : sp.clearance, oc('clearance'), '1/8') +
      inchInput(prefix + 'scr', 'Scribe / filler allowance', sp.scribe == null ? 0 : sp.scribe, oc('scribe'), '0') +
      '</div>';
    h += '<div class="row" style="margin-top:6px"><button type="button" style="min-height:38px;font-size:13px" onclick="' + call('setSpace', [scope, 'clearance', '0']) + '">Freestanding (clearance 0)</button>' +
      '<button type="button" style="min-height:38px;font-size:13px" onclick="' + call('setSpace', [scope, 'clearance', '1/8']) + '">Between walls (1/8&quot;)</button></div>';
    return h;
  }

  function fitCheckHTML(data) {
    const fit = data.fit;
    if (!fit || !fit.hasSpace) return '<div class="sub" style="margin-top:8px">Enter the available space above to see the Fit Check.</div>';
    const icon = s => s === 'ok' ? '✅' : s === 'tight' ? '⚠️' : s === 'info' ? 'ℹ️' : '❌';
    const names = { w: 'Width', h: 'Height', d: 'Depth' };
    let h = '<div class="jf-fit jf-' + fit.status + '" id="jFitCheck"><div class="top"><b>FIT CHECK</b><span>' + (fit.status === 'ok' ? '✅ Fits within clearance' : fit.status === 'tight' ? '⚠️ Fits, tighter than clearance' : '❌ Does not fit') + '</span></div>';
    h += '<div class="j-tbl-wrap" style="padding:0"><table class="j-tbl jf-tbl"><thead><tr><th></th><th>DIM</th><th>SPACE</th><th>ASSEMBLED</th><th>GAP</th></tr></thead><tbody>';
    let last = '';
    fit.rows.forEach(r => {
      const lab = r.label !== last ? r.label : ''; last = r.label;
      h += '<tr class="jf-row-' + r.status + '"><td>' + icon(r.status) + '</td><td>' + (lab ? '<b>' + esc(lab) + '</b> · ' : '') + names[r.dim] + '</td><td>' + F(r.space) + '</td><td><b>' + F(r.assembled) + '</b></td><td>' + F(r.gapTotal) + '</td></tr>';
      if (r.note) h += '<tr><td></td><td colspan="4" class="sub" style="font-size:12px">' + esc(r.note) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="sub" style="font-size:12px;margin-top:6px">Assembled size is re-measured from the actual placed parts (including doors, fronts, fillers and back panels). Target = space − clearance. Green = within 1/32&quot; of target.</div>';
    (fit.warnings || []).forEach(w => { h += '<div class="red" style="font-size:13px">' + esc(w) + '</div>'; });
    h += '</div>';
    return h;
  }

  function locksHTML(job, data) {
    const asms = job.assemblies || [];
    let h = '<details class="j-acc" style="margin-top:8px"><summary><span>Width locks &amp; per-piece space</span><span class="sub">' + asms.filter(a => a.lockW).length + ' locked</span></summary><div style="padding:0 10px 10px">';
    h += '<div class="sub" style="font-size:12px;margin-bottom:6px">Lock a width to keep it fixed; unlocked pieces share the remaining width in their current proportions. A per-piece space overrides the job space for that piece.</div>';
    asms.forEach((a, i) => {
      const da = data.assemblies.find(x => x.id === a.id || x.code === a.code);
      h += '<div class="jf-lock"><label style="display:flex;align-items:center;gap:8px;flex:1"><input type="checkbox" class="j-chk" ' + (a.lockW ? 'checked' : '') + ' onchange="' + call('setLockW', [i]).replace(/\)$/, ',this.checked)') + '"> <b>' + esc(a.code || '') + '</b> ' + esc(a.name || '') + '</label>' +
        '<span class="sub" style="white-space:nowrap">' + (da ? F(da.w) + ' W' : '') + '</span></div>';
      const sp = a.space || {};
      h += '<details style="margin:2px 0 6px 30px"><summary style="font-size:13px;padding:4px 0">Per-piece space (optional)</summary><div class="jf-grid3">' +
        DIMS.map(d => inchInput('jfa' + i + d[0], d[1], sp[d[0]], call('setAsmSpace', [i, d[0]]).replace(/\)$/, ',this.value)'))).join('') + '</div></details>';
    });
    h += '</div></details>';
    return h;
  }

  function num(label, val, oc) { return inchInput('', label, val, oc); }

  function shopSettingsHTML(job) {
    const st = Fit().shopSettings(job);
    const th = st.thickness || {};
    const mats = Object.keys(Fit().DEFAULT_SHOP.thickness);
    let h = '<details class="j-acc" id="jShopSettings" style="margin-top:8px"><summary><span>⚙️ Shop Settings</span><span class="sub">thicknesses &amp; clearances</span></summary><div style="padding:0 10px 10px">';
    h += '<label style="display:flex;align-items:center;gap:8px;margin:4px 0 8px"><input type="checkbox" class="j-chk" ' + (st.actualThickness !== false ? 'checked' : '') + ' onchange="' + call('setShop', ['actualThickness']).replace(/\)$/, ',this.checked)') + '"> Use actual material thickness (e.g. 3/4&quot; ply = 23/32&quot;)</label>';
    h += '<div class="sub" style="font-size:12px;margin-bottom:4px">Actual thickness by material (inches or fractions)</div><div class="jf-grid2">';
    mats.forEach((m, i) => { h += inchInput('jth' + i, esc(m), th[m], call('setThickness', [m]).replace(/\)$/, ',this.value)'), '0.703'); });
    h += '</div><div class="sub" style="font-size:12px;margin:8px 0 4px">Joinery &amp; clearances</div><div class="jf-grid2">';
    const fields = [
      ['dadoDepth', 'Dado depth'], ['rabbetDepth', 'Back rabbet depth'], ['backInset', 'Back panel inset (pocket/butt)'],
      ['frontGap', 'Gap between fronts'], ['frontThickness', 'Door / drawer front thickness'], ['slideClearSide', 'Drawer slide clearance per side'],
      ['slideClearUnder', 'Undermount clearance under front'], ['slideRearClear', 'Slide rear clearance'], ['topOverhang', 'Countertop / top overhang (depth)']
    ];
    fields.forEach(f => { h += inchInput('jss_' + f[0], f[1], st[f[0]], call('setShop', [f[0]]).replace(/\)$/, ',this.value)')); });
    h += '<label class="jf-lbl">Drawer slide type<select onchange="' + call('setShop', ['drawerMount']).replace(/\)$/, ',this.value)') + '"><option value="undermount" ' + (st.drawerMount !== 'side' ? 'selected' : '') + '>Undermount</option><option value="side" ' + (st.drawerMount === 'side' ? 'selected' : '') + '>Side-mount</option></select></label>';
    h += '</div><div class="sub" style="font-size:12px;margin-top:6px">Settings are saved for all jobs and sync across your devices. Kerf only affects cut-sheet nesting; parts are cut to exact size.</div>';
    h += '<button style="margin-top:6px;min-height:38px;font-size:13px" onclick="ArperoJobs.resetShop()">Reset to defaults</button></div></details>';
    return h;
  }

  function fitPanelHTML(job, data) {
    const sp = job.space || {};
    const on = Fit().spaceOf(sp) != null;
    let h = '<div class="card" id="jFitPanel"><div class="top"><h3 style="margin:0">📐 Fit to Space</h3>' + (on ? '<button style="min-height:34px;font-size:13px" onclick="ArperoJobs.clearSpace()">Clear</button>' : '') + '</div>';
    h += '<div class="sub" style="font-size:12.5px;margin:4px 0 8px">Enter the maximum available space. Every cut and measurement is sized backwards from it so the finished piece fits. Fractions OK (e.g. 35 7/16).</div>';
    h += spaceInputs('jfs_', sp, 'job');
    h += '<div style="margin-top:6px"><label class="jf-lbl">Height fitting<select onchange="' + call('setSpace', ['job', 'fitHeight']).replace(/\)$/, ',this.value)') + '">' +
      [['auto', 'Auto (uppers/tall → overall height)'], ['overall', 'Overall height incl. uppers'], ['each', 'Each floor piece = height'], ['keep', 'Keep designed heights']].map(o => '<option value="' + o[0] + '" ' + ((sp.fitHeight || 'auto') === o[0] ? 'selected' : '') + '>' + o[1] + '</option>').join('') +
      '</select></label></div>';
    h += fitCheckHTML(data);
    h += locksHTML(job, data);
    h += shopSettingsHTML(job);
    h += '</div>';
    return h;
  }

  function swatches(scope, key, cur) {
    const P = Fit();
    const sel = c => cur && cur.name === c.name;
    let h = '<div class="jf-sw-title">Paint</div><div class="jf-sws">';
    P.PAINTS.forEach(c => { h += '<button type="button" class="jf-sw' + (sel(c) ? ' on' : '') + '" style="background:' + c.hex + '" title="' + esc(c.name) + '" aria-label="' + esc(c.name) + '" onclick="' + call('setColor', [scope, key, 'paint', c.name, c.hex]) + '"><span>' + esc(c.name) + '</span></button>'; });
    h += '</div><div class="jf-sw-title">Stain</div><div class="jf-sws">';
    P.STAINS.forEach(c => { h += '<button type="button" class="jf-sw' + (sel(c) ? ' on' : '') + '" style="background:' + c.hex + '" title="' + esc(c.name) + '" aria-label="' + esc(c.name) + '" onclick="' + call('setColor', [scope, key, 'stain', c.name, c.hex]) + '"><span>' + esc(c.name) + '</span></button>'; });
    h += '</div><div class="jf-custom"><label class="jf-lbl">Custom color<input type="color" value="' + esc(cur && cur.hex ? cur.hex : '#c8a165') + '" onchange="' + call('setColor', [scope, key, cur && cur.type === 'paint' ? 'paint' : 'stain', 'Custom']).replace(/\)$/, ',this.value)') + '"></label>';
    h += '<label class="jf-lbl">Custom as<select onchange="' + call('setColorType', [scope, key]).replace(/\)$/, ',this.value)') + '"><option value="stain" ' + (!cur || cur.type !== 'paint' ? 'selected' : '') + '>Stain (wood grain shows)</option><option value="paint" ' + (cur && cur.type === 'paint' ? 'selected' : '') + '>Paint (solid)</option></select></label>';
    h += '<button type="button" style="min-height:38px;font-size:13px" onclick="' + call('setColor', [scope, key, '', '', '']) + '">Natural</button></div>';
    return h;
  }

  function matSelect(scope, key, cur, opts, label) {
    return '<label class="jf-lbl">' + label + '<select onchange="' + call('setMaterial', [scope, key]).replace(/\)$/, ',this.value)') + '">' +
      '<option value="">' + (scope === 'job' ? 'Job default' : 'Same as job') + '</option>' +
      opts.map(o => '<option value="' + esc(o) + '" ' + (cur === o ? 'selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label>';
  }

  function materialsHTML(job, data) {
    const P = Fit();
    const scope = window.ArperoJobs._matScope || 'job';
    const asms = job.assemblies || [];
    let target = job, scopeKey = 'job';
    if (scope !== 'job') { const a = asms[+scope]; if (a) { target = a; scopeKey = 'asm' + scope; } }
    const mats = target.materials || {}, fin = target.finish || {};
    const boxOpts = P.BOX_SHEETS.map(b => '3/4" ' + b.name).concat(['1/2" Birch Ply']);
    const woodOpts = P.FACE_WOODS.map(w => w.name);
    const style = P.resolveStyle(job, scope === 'job' ? null : target);
    let h = '<div class="card" id="jMatPanel"><div class="top"><h3 style="margin:0">🎨 Colors, Finishes &amp; Materials</h3></div>';
    h += '<div class="j-pills" style="margin-top:8px"><button class="' + (scope === 'job' ? 'on' : '') + '" onclick="' + call('setMatScope', ['job']) + '">Whole job</button>' +
      asms.map((a, i) => '<button class="' + (String(scope) === String(i) ? 'on' : '') + '" onclick="' + call('setMatScope', [String(i)]) + '">' + esc(a.code || '') + ' ' + esc(a.name || '') + '</button>').join('') + '</div>';
    h += '<div class="jf-grid2">' +
      matSelect(scopeKey, 'box', mats.box || '', boxOpts, 'Box material') +
      matSelect(scopeKey, 'faceFrame', mats.faceFrame || '', woodOpts, 'Face frame material') +
      '</div><div class="jf-grid2" style="margin-top:6px">' +
      matSelect(scopeKey, 'fronts', mats.fronts || '', woodOpts, 'Door / drawer front material') +
      '<label class="jf-lbl">Finish product<select onchange="' + call('setFinishProduct', [scopeKey]).replace(/\)$/, ',this.value)') + '"><option value="">— choose —</option>' + P.FINISHES.map(f => '<option ' + (fin.product === f.name ? 'selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select></label>' +
      '</div>';
    const zones = [['interior', 'Box interior'], ['exterior', 'Exterior / face frame'], ['doors', 'Doors &amp; drawer fronts']];
    zones.forEach(z => {
      const cur = fin[z[0]];
      h += '<details class="j-acc" ' + (z[0] === 'doors' ? 'open' : '') + '><summary><span>' + z[1] + ' color</span><span class="jf-chip" style="background:' + esc(cur && cur.hex ? cur.hex : '#d6b98a') + '"></span><span class="sub">' + esc(cur ? ((cur.type === 'paint' ? 'Paint · ' : 'Stain · ') + cur.name) : 'Natural') + '</span></summary><div style="padding:0 10px 10px">' + swatches(scopeKey, z[0], cur) + '</div></details>';
    });
    h += '<div class="sub" style="font-size:12.5px;margin-top:6px">Now: box <b>' + esc(style.boxMaterial) + '</b> · face frame <b>' + esc(style.faceFrameMaterial) + '</b> · fronts <b>' + esc(style.frontMaterial) + '</b>' + (style.finishProduct ? ' · ' + esc(style.finishProduct) : '') + '</div>';
    h += guideHTML();
    h += '</div>';
    return h;
  }

  function card(title, rows, cost) {
    return '<details class="jf-info"><summary><b>' + esc(title) + '</b>' + (cost ? '<span class="jf-cost">' + esc(cost) + '</span>' : '') + '</summary><div>' + rows.map(r => '<div><b>' + r[0] + ':</b> ' + esc(r[1]) + '</div>').join('') + '</div></details>';
  }
  function guideHTML() {
    const P = Fit();
    let h = '<details class="j-acc" id="jMatGuide" style="margin-top:8px"><summary><span>📖 Materials &amp; Finishes Guide</span></summary><div style="padding:0 10px 10px">';
    h += '<h4 class="jf-h4">Face frame &amp; door woods</h4>' + P.FACE_WOODS.map(w => card(w.name, [['Looks', w.looks], ['Paint vs stain', w.finish], ['Hardness', w.hard], ['Joinery', w.joinery], ['Tips', w.tips]], w.cost)).join('');
    h += '<h4 class="jf-h4">Box sheet goods</h4>' + P.BOX_SHEETS.map(w => card(w.name, [['Looks', w.looks], ['Finish', w.finish], ['Strength', w.hard], ['Joinery', w.joinery], ['Thickness', w.tips]], w.cost)).join('');
    h += '<h4 class="jf-h4">Finishes</h4>' + P.FINISHES.map(f => card(f.name, [['Durability', f.durability], ['Yellowing', f.yellowing], ['Application', f.application], ['Times', f.times], ['Coats', f.coats], ['Sheen', f.sheen], ['Good for', f.goodFor]], f.cost)).join('');
    h += '<div class="sub" style="font-size:12px;margin-top:6px">General guidance only — always follow the product label.</div></div></details>';
    return h;
  }

  function finishTitleText(data) {
    const fi = data.finishInfo; if (!fi || !fi.rows.length) return '';
    const r = fi.rows[0].info;
    return 'Box: ' + r.box + ' · FF: ' + r.faceFrame + ' · Fronts: ' + r.fronts + ' · Doors: ' + r.doors + (r.product ? ' · ' + r.product : '');
  }

  window.ArperoJobsPanels = { fitPanelHTML, materialsHTML, fitCheckHTML, finishTitleText, shopSettingsHTML };
})();
