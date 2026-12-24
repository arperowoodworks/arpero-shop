// Arpero Shop — Fit-to-Space sizing + Shop Settings + Colors/Finishes/Materials catalog
(function (root) {
  'use strict';

  // ---------- Fractions ----------
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function fmtFrac(val, withQuote) {
    const q = withQuote === false ? '' : '"';
    if (val == null || isNaN(val)) return '0' + q;
    const neg = val < 0;
    let s16 = Math.round(Math.abs(val) * 16);
    const whole = Math.floor(s16 / 16), rem = s16 % 16;
    const sign = neg && s16 !== 0 ? '-' : '';
    if (rem === 0) return sign + whole + q;
    const g = gcd(rem, 16), num = rem / g, den = 16 / g;
    return sign + (whole === 0 ? '' : whole + '-') + num + '/' + den + q;
  }
  // Parse "35 7/16", "35-7/16", "7/16", "35.5", 35.5, with optional inch marks. Returns null if blank/invalid.
  function parseInches(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim().replace(/[\u201c\u201d\u2033"]/g, '').replace(/\u2044/g, '/').replace(/\s+/g, ' ');
    if (!s) return null;
    let neg = false;
    if (s[0] === '-') { neg = true; s = s.slice(1); }
    let m;
    if ((m = s.match(/^(\d+(?:\.\d+)?)[ -]+(\d+)\/(\d+)$/))) {
      const d = +m[3]; if (!d) return null;
      const r = +m[1] + (+m[2]) / d; return neg ? -r : r;
    }
    if ((m = s.match(/^(\d+)\/(\d+)$/))) { const d = +m[2]; if (!d) return null; const r = +m[1] / d; return neg ? -r : r; }
    if ((m = s.match(/^\d*\.?\d+$/))) { const r = parseFloat(s); return neg ? -r : r; }
    return null;
  }

  // ---------- Shop settings ----------
  const DEFAULT_SHOP = {
    actualThickness: true,
    thickness: {
      '3/4" Birch Ply': 0.703125, '3/4" Maple Ply': 0.703125, '3/4" Oak Ply': 0.703125, '3/4" Walnut Ply': 0.703125,
      '3/4" MDF': 0.75, '3/4" Melamine': 0.75,
      '1/2" Birch Ply': 0.5, '1/2" Ply': 0.5,
      '1/4" Birch Ply': 0.21, '1/4" Ply': 0.21
    },
    dadoDepth: 0.25,
    rabbetDepth: 0.375,
    backInset: 0,
    ffReveal: 0,
    frontGap: 0.125,
    frontThickness: 0.75,
    doorOverhang: 0,
    drawerMount: 'undermount',
    slideClearSide: 0.5,
    slideClearUnder: 0.5,
    slideRearClear: 1.0,
    topOverhang: 0
  };
  function nominalThickness(matl) {
    const m = String(matl || '');
    if (/1\/4/.test(m)) return 0.25;
    if (/1\/2/.test(m)) return 0.5;
    if (/5\/8/.test(m)) return 0.625;
    return 0.75;
  }
  function actualThickness(matl, settings, nominal) {
    const st = settings || DEFAULT_SHOP;
    const nom = nominal != null ? nominal : nominalThickness(matl);
    if (st.actualThickness === false) return nom;
    const t = st.thickness || {};
    if (t[matl] != null && t[matl] !== '' && isFinite(+t[matl])) return +t[matl];
    // fall back by nominal size for sheet goods
    if (/ply|mdf|melamine/i.test(matl || '')) {
      if (nom === 0.75 && /ply/i.test(matl)) return 0.703125;
      if (nom === 0.25 && /ply/i.test(matl)) return 0.21;
    }
    return nom;
  }
  function shopSettings(job) {
    const g = (root.S && root.S.jobShop) || {};
    const j = (job && job.shopSettings) || {};
    const out = Object.assign({}, DEFAULT_SHOP, g, j);
    out.thickness = Object.assign({}, DEFAULT_SHOP.thickness, g.thickness || {}, j.thickness || {});
    return out;
  }

  // ---------- Space / fit ----------
  function spaceOf(sp) {
    if (!sp || sp.enabled === false) return null;
    const w = parseInches(sp.w), h = parseInches(sp.h), d = parseInches(sp.d);
    if (!(w > 0) && !(h > 0) && !(d > 0)) return null;
    const clr = sp.clearance != null && sp.clearance !== '' ? parseInches(sp.clearance) : 0.125;
    const scr = sp.scribe != null && sp.scribe !== '' ? parseInches(sp.scribe) : 0;
    return { w: w > 0 ? w : null, h: h > 0 ? h : null, d: d > 0 ? d : null, clearance: clr == null ? 0.125 : clr, scribe: scr || 0, fitHeight: sp.fitHeight || 'auto' };
  }
  const isUpper = a => a.kind === 'cabinet' && a.subtype === 'upper';
  const hasFronts = a => a.kind === 'cabinet' && ((+a.doorCount || 0) > 0 || (+a.drawerCount || 0) > 0);

  // Distribute target across run: locked members keep width, others share remainder by their ratios.
  function distribute(members, target, fillers) {
    const fixed = members.filter(a => a.lockW && +a.w > 0);
    const flex = members.filter(a => !(a.lockW && +a.w > 0));
    const fixedSum = fixed.reduce((s, a) => s + (+a.w || 0), 0);
    const remain = target - fixedSum - fillers;
    if (!flex.length) return;
    const ratioSum = flex.reduce((s, a) => s + (+a.w || 0), 0);
    flex.forEach(a => { a.w = ratioSum > 0 ? remain * ((+a.w || 0) / ratioSum) : remain / flex.length; a.w = Math.round(a.w * 1e6) / 1e6; });
  }

  // asms: resolved assemblies (mutated). Returns fit plan.
  function applyFit(job, asms, st) {
    const js = spaceOf(job.space);
    const plan = { jobSpace: js, targets: {}, warnings: [] };
    const topOH = +st.topOverhang || 0;
    const lowers = asms.filter(a => !isUpper(a));
    const uppers = asms.filter(isUpper);
    const anyUpper = uppers.length > 0;
    const tall = lowers.some(a => a.subtype === 'tall');

    if (js) {
      const clr = js.clearance;
      const tW = js.w != null ? js.w - clr - js.scribe : null;
      const tH = js.h != null ? js.h - clr : null;
      const tD = js.d != null ? js.d - clr - topOH : null;
      plan.targets = { w: tW, h: tH, d: tD };
      const runSpan = run => run.length ? Math.max.apply(null, run.map(m => (m.x || 0) + m.w)) - Math.min.apply(null, run.map(m => m.x || 0)) : 0;
      const lowerSpan = runSpan(lowers), upperSpan = runSpan(uppers);
      const refSpan = lowers.length ? lowerSpan : upperSpan;
      if (tW != null && refSpan > 0) {
        const f = tW / refSpan;
        plan.factor = f;
        const reflow = run => {
          const sorted = run.slice().sort((p, q) => (p.x || 0) - (q.x || 0));
          const x0 = Math.min.apply(null, run.map(m => m.x || 0));
          // gaps between consecutive members (original)
          const gaps = [];
          for (let i = 1; i < sorted.length; i++) gaps.push(Math.max(0, (sorted[i].x || 0) - ((sorted[i - 1].x || 0) + sorted[i - 1].w)));
          const members = sorted.map(m => ({ a: m, w0: m.w, share: m.w }));
          // run total target for this run: scale its own span by f (full-width runs land exactly on tW)
          const span0 = runSpan(run);
          const gapSum = gaps.reduce((s, g) => s + g, 0);
          distribute(sorted, span0 * f - gapSum * f + gapSum * 0 + 0 * f, 0);
          // place left to right, preserving original gaps (unscaled)
          let x = x0;
          sorted.forEach((m, i) => { if (i > 0) x += gaps[i - 1]; m.x = x; x += m.w; });
        };
        if (lowers.length) reflow(lowers);
        if (uppers.length) reflow(uppers);
      }
      if (tD != null) {
        asms.forEach(a => {
          if (isUpper(a)) { if (a.d > tD) a.d = tD; return; }
          a.d = a.kind === 'cabinet' ? tD - (hasFronts(a) ? (+st.frontThickness || 0.75) : 0) : tD;
        });
      }
      if (tH != null) {
        const mode = js.fitHeight === 'auto' ? (anyUpper || tall ? 'overall' : 'each') : js.fitHeight;
        plan.heightMode = mode;
        if (mode === 'overall') {
          if (anyUpper) uppers.forEach(a => { a.h = tH - (+a.y || 0); });
          if (tall) lowers.filter(a => a.subtype === 'tall').forEach(a => { a.h = tH; });
        } else if (mode === 'each') {
          lowers.forEach(a => { a.h = tH; });
          if (!lowers.length) uppers.forEach(a => { a.h = tH; });
        }
      }
    }
    // scribe fillers on the lower run (left + right), each scribe/2
    if (js && js.scribe > 0 && lowers.length) {
      const fw = js.scribe / 2;
      const x0 = Math.min.apply(null, lowers.map(a => a.x || 0));
      lowers.forEach(a => { a.x = (a.x || 0) + fw; });
      uppers.forEach(a => { a.x = (a.x || 0) + fw; });
      const runW = lowers.reduce((s, a) => s + a.w, 0);
      const hF = Math.max.apply(null, lowers.map(a => a.h));
      const mk = (side, x) => ({ id: 'filler_' + side, code: side === 'L' ? 'FL' : 'FR', name: (side === 'L' ? 'Left' : 'Right') + ' Scribe Filler', kind: 'filler', subtype: 'filler', w: fw, h: hF, d: 0.75, x, y: 0, z: 0, material: lowers[0].frontMaterial || 'Hard Maple' });
      asms.push(mk('L', x0));
      asms.push(mk('R', x0 + fw + runW));
      plan.fillers = true;
    }
    // Per-assembly space overrides
    asms.forEach(a => {
      const s = spaceOf(a.space);
      if (!s) return;
      a._space = s;
      if (s.w != null) a.w = s.w - s.clearance - s.scribe;
      if (s.d != null) { const tD = s.d - s.clearance - topOH; a.d = a.kind === 'cabinet' ? tD - (hasFronts(a) ? (+st.frontThickness || 0.75) : 0) : tD; }
      if (s.h != null) { a.h = s.h - s.clearance; }
    });
    asms.forEach(a => { if (a.w <= 0 || a.h <= 0 || a.d <= 0) plan.warnings.push(a.code + ': space too small for this piece'); });
    return plan;
  }

  // Independent recompute of assembled outer size from the placed 3D parts.
  function measureAssembled(parts3d, filterAsmId) {
    let bb = null;
    parts3d.forEach(p => {
      if (filterAsmId && p.asmId !== filterAsmId) return;
      if (p.role === 'space') return;
      const lo = [p.pos[0] - p.size[0] / 2, p.pos[1] - p.size[1] / 2, p.pos[2] - p.size[2] / 2];
      const hi = [p.pos[0] + p.size[0] / 2, p.pos[1] + p.size[1] / 2, p.pos[2] + p.size[2] / 2];
      if (!bb) bb = { minX: lo[0], minY: lo[1], minZ: lo[2], maxX: hi[0], maxY: hi[1], maxZ: hi[2] };
      else {
        bb.minX = Math.min(bb.minX, lo[0]); bb.minY = Math.min(bb.minY, lo[1]); bb.minZ = Math.min(bb.minZ, lo[2]);
        bb.maxX = Math.max(bb.maxX, hi[0]); bb.maxY = Math.max(bb.maxY, hi[1]); bb.maxZ = Math.max(bb.maxZ, hi[2]);
      }
    });
    if (!bb) return null;
    bb.w = bb.maxX - bb.minX; bb.h = bb.maxY - bb.minY; bb.d = bb.maxZ - bb.minZ;
    return bb;
  }

  function fitCheck(job, asms, parts3d, plan, st) {
    const rows = [];
    const TOL = 1 / 32 + 1e-9;
    function check(label, space, bb, opts) {
      if (!space || !bb) return;
      const o = opts || {};
      ['w', 'h', 'd'].forEach(k => {
        if (space[k] == null) return;
        const assembled = bb[k];
        const gapTotal = space[k] - assembled;
        const target = space[k] - space.clearance - (k === 'd' ? (+st.topOverhang || 0) : 0);
        let status = 'ok', note = '';
        if (assembled > space[k] + 1e-6) { status = 'over'; note = 'Exceeds space by ' + fmtFrac(assembled - space[k]); }
        else if (o.skip && o.skip[k]) { status = 'info'; note = o.skip[k]; }
        else if (assembled > target + TOL) { status = 'tight'; note = 'Fits, but tighter than the ' + fmtFrac(space.clearance) + ' clearance'; }
        rows.push({ label, dim: k, space: space[k], target, assembled, gapTotal, gapSide: gapTotal / 2, status, note });
      });
    }
    const js = plan.jobSpace;
    if (js) {
      const bb = measureAssembled(parts3d);
      const skip = {};
      if (plan.heightMode === 'keep') skip.h = 'Heights kept as designed';
      else if (plan.heightMode === 'overall') {
        const baseTop = Math.max.apply(null, asms.filter(a => !isUpper(a) && a.kind !== 'filler').map(a => a.y + a.h).concat([0]));
        if (bb && bb.h < js.h - js.clearance - TOL && baseTop < bb.h) skip.h = 'Base cabinets stay counter height; uppers set the overall height';
      }
      if (bb) {
        const uppersOnlyShallow = asms.some(isUpper) && asms.filter(a => !isUpper(a) && a.kind !== 'filler').length === 0;
        if (uppersOnlyShallow) { /* uppers sized to depth if deeper */ }
      }
      check('Whole job', js, bb, { skip });
    }
    asms.forEach(a => {
      if (!a._space) return;
      const bb = measureAssembled(parts3d, a.id);
      check(a.code + ' ' + a.name, a._space, bb, {});
    });
    const worst = rows.some(r => r.status === 'over') ? 'over' : rows.some(r => r.status === 'tight') ? 'tight' : 'ok';
    return { rows, status: worst, hasSpace: rows.length > 0 };
  }

  // ---------- Colors / finishes / materials catalog ----------
  const PAINTS = [
    { name: 'White', hex: '#f4f3ef' }, { name: 'Off-White / Alabaster', hex: '#ece6d8' }, { name: 'Black', hex: '#1d1d1f' },
    { name: 'Navy', hex: '#23344d' }, { name: 'Sage Green', hex: '#9aa98a' }, { name: 'Greige', hex: '#b8afa3' }, { name: 'Charcoal', hex: '#3c3f43' }
  ];
  const STAINS = [
    { name: 'Natural / Clear', hex: '#dcb98a', tint: 0 }, { name: 'Golden Oak', hex: '#c08a45', tint: 0.35 }, { name: 'Early American', hex: '#8a5a32', tint: 0.45 },
    { name: 'Provincial', hex: '#6e4526', tint: 0.55 }, { name: 'Special Walnut', hex: '#5b3a24', tint: 0.6 }, { name: 'Dark Walnut', hex: '#43301f', tint: 0.7 },
    { name: 'Espresso', hex: '#2f221a', tint: 0.8 }, { name: 'Ebony', hex: '#1b1714', tint: 0.9 }
  ];
  const WOOD_BASE = { 'Hard Maple': '#e6cfa3', 'Poplar': '#d6cf9f', 'Red Oak': '#c9a074', 'White Oak': '#c8ab7e', 'Walnut': '#6b4630', 'Cherry': '#a35a38', 'Alder': '#c99a6b', 'Hickory': '#c7a377', 'MDF': '#b89b76',
    'Birch': '#e2c89e', 'Maple': '#e6cfa3', 'Oak': '#c8ab7e' };

  const FACE_WOODS = [
    { name: 'Hard Maple', looks: 'Pale cream to light tan, fine even grain, subtle figure.', finish: 'Great painted (smooth). Stains blotchy — use pre-stain conditioner or gel stain.', hard: 'Hard, very durable (Janka ~1450).', cost: '$$$', joinery: 'Pocket screws and dowels both work well; pre-drill near ends to avoid splitting.', tips: 'Excellent for painted or clear face frames; blotches with pigment stain.' },
    { name: 'Poplar', looks: 'Creamy with green, purple or gray streaks; straight grain.', finish: 'Paint-grade — the streaks disappear under paint. Not usually stained.', hard: 'Medium-soft (Janka ~540), dents easier.', cost: '$', joinery: 'Very easy with pocket screws and dowels.', tips: 'Greenish streaks — paint it. Cheapest paint-grade choice.' },
    { name: 'Red Oak', looks: 'Tan to pinkish, bold open grain and ray flecks.', finish: 'Stains well and evenly; open grain shows through paint unless filled.', hard: 'Hard and durable (Janka ~1290).', cost: '$$', joinery: 'Good with pocket screws and dowels.', tips: 'Classic stained look; grain filler gives a smooth painted surface.' },
    { name: 'White Oak', looks: 'Light tan with olive tint, straight open grain, ray fleck on quartersawn.', finish: 'Excellent stained or natural; not ideal for paint (open grain).', hard: 'Hard, durable (Janka ~1360).', cost: '$$$', joinery: 'Good with pocket screws and dowels; pre-drill.', tips: 'Popular natural/whitewashed modern look.' },
    { name: 'Walnut', looks: 'Rich chocolate brown, sometimes purple/gray, with lighter sapwood.', finish: 'Beautiful clear/natural finish; usually not painted.', hard: 'Medium-hard (Janka ~1010).', cost: '$$$$', joinery: 'Works well with pocket screws and dowels.', tips: 'Color can lighten slightly with UV over time; sapwood is pale.' },
    { name: 'Cherry', looks: 'Pinkish to reddish brown, fine smooth grain.', finish: 'Great clear or light stain; blotches possible.', hard: 'Medium-hard (Janka ~950).', cost: '$$$', joinery: 'Good with pocket screws and dowels; burns easily when machining.', tips: 'Darkens with age and light — expect color change over months.' },
    { name: 'Alder', looks: 'Light tan to reddish brown, subtle grain, small knots in knotty grades.', finish: 'Stains evenly (often used as a cherry substitute); paints well.', hard: 'Soft (Janka ~590).', cost: '$$', joinery: 'Easy with pocket screws and dowels.', tips: 'Soft — watch for dents.' },
    { name: 'Hickory', looks: 'Dramatic contrast of cream sapwood and brown heartwood, bold grain.', finish: 'Best natural/clear; paints poorly.', hard: 'Very hard (Janka ~1820).', cost: '$$$', joinery: 'Hard — pre-drill for screws; dowels fine.', tips: 'Rustic, high-contrast look.' },
    { name: 'MDF', looks: 'Smooth, no grain.', finish: 'Paint only. Seal edges (they soak up paint).', hard: 'Soft edges, heavy.', cost: '$', joinery: 'Poor screw holding at edges — use glue and confirmations/dowels, not pocket screws alone.', tips: 'Very stable and smooth for painted doors/frames; sensitive to water.' }
  ];
  const BOX_SHEETS = [
    { name: 'Birch Ply', looks: 'Light, smooth birch veneer, clean edges with many thin plies.', finish: 'Clear/natural looks good; paints well.', hard: 'Strong, holds screws well.', cost: '$$', joinery: 'Excellent for dadoes, pocket screws and dowels.', tips: '3/4" is usually 23/32" (0.703") actual; 1/4" is about 0.20–0.22".' },
    { name: 'Maple Ply', looks: 'Pale, smooth maple veneer.', finish: 'Clear or paint.', hard: 'Strong.', cost: '$$$', joinery: 'Excellent for dadoes, pocket screws, dowels.', tips: '3/4" typically 23/32" actual.' },
    { name: 'Oak Ply', looks: 'Oak grain face (red or white).', finish: 'Stain to match oak fronts.', hard: 'Strong.', cost: '$$', joinery: 'Good; face veneer can splinter — score cuts.', tips: 'Often 23/32" actual for 3/4".' },
    { name: 'Walnut Ply', looks: 'Walnut veneer faces.', finish: 'Clear/natural.', hard: 'Strong.', cost: '$$$$', joinery: 'Good.', tips: 'Premium; check actual thickness.' },
    { name: 'MDF', looks: 'Smooth, no grain, heavy.', finish: 'Paint only.', hard: 'Edges weak; poor edge screw holding.', cost: '$', joinery: 'Glue + confirmat screws; dadoes OK.', tips: 'Usually true 3/4"; swells with water.' },
    { name: 'Melamine', looks: 'White or colored plastic-coated particle board.', finish: 'No finish needed; edge-band exposed edges.', hard: 'Moderate; chips when cut.', cost: '$', joinery: 'Pocket screws/confirmat; use melamine blade.', tips: 'Usually true 3/4"; wipe-clean interior.' }
  ];
  const FINISHES = [
    { name: 'Water-based polyurethane', durability: 'Good for kitchens.', yellowing: 'Very little; stays clear.', application: 'Brush, wipe or spray.', times: 'Dry ~1–2 h; recoat ~2–4 h; cure ~7–30 days.', coats: '3 coats', sheen: 'Flat to gloss', cost: '$$', goodFor: 'Light woods and painted-look clarity, low odor.' },
    { name: 'Oil-based polyurethane', durability: 'Very good, tough.', yellowing: 'Ambers/yellows over time.', application: 'Brush or wipe.', times: 'Dry ~6–8 h; recoat ~12–24 h; cure ~30 days.', coats: '2–3 coats', sheen: 'Satin to gloss', cost: '$$', goodFor: 'Warm amber tone on darker woods; high-wear tops.' },
    { name: 'Wipe-on polyurethane', durability: 'Good; thin coats.', yellowing: 'Slight (oil-based versions amber).', application: 'Wipe with cloth.', times: 'Dry ~2–4 h; recoat ~4–6 h; cure ~7–30 days.', coats: '3–4 thin coats', sheen: 'Satin to gloss', cost: '$$', goodFor: 'Easy, forgiving application with few brush marks.' },
    { name: 'Hardwax oil (Rubio Monocoat / Osmo)', durability: 'Good; repairable spot by spot.', yellowing: 'Low.', application: 'Wipe on, buff off.', times: 'Dry ~24 h; cure ~5–7 days (Rubio) .', coats: '1 coat (Rubio) / 2 coats (Osmo)', sheen: 'Natural matte', cost: '$$$', goodFor: 'Natural wood feel, easy repairs.' },
    { name: 'Pre-catalyzed lacquer', durability: 'Very good for cabinets.', yellowing: 'Low (water-white versions).', application: 'Spray.', times: 'Dry ~15–30 min; recoat ~30–60 min; cure ~7 days.', coats: '2–3 coats', sheen: 'Flat to gloss', cost: '$$$', goodFor: 'Production cabinet finishing, fast turnaround.' },
    { name: 'Conversion varnish', durability: 'Excellent — very hard and chemical resistant.', yellowing: 'Low.', application: 'Spray (professional, needs ventilation).', times: 'Dry ~30 min; recoat ~1 h; cure ~7 days.', coats: '2 coats', sheen: 'Flat to gloss', cost: '$$$$', goodFor: 'High-end kitchen cabinets.' },
    { name: 'Cabinet enamel paint (e.g. Benjamin Moore Advance / Sherwin-Williams Emerald Urethane)', durability: 'Very good, hard enamel finish.', yellowing: 'Low.', application: 'Brush, roll or spray.', times: 'Dry ~4–6 h; recoat ~16 h; cure ~30 days.', coats: '2 coats over primer', sheen: 'Satin / semi-gloss', cost: '$$$', goodFor: 'Painted cabinets and trim.' },
    { name: 'Shellac', durability: 'Fair; sensitive to alcohol and heat.', yellowing: 'Amber (orange shellac) or clear (blonde).', application: 'Brush, wipe or spray.', times: 'Dry ~30–45 min; recoat ~1–2 h; cure ~3 days.', coats: '2–3 coats', sheen: 'Varies with cut', cost: '$$', goodFor: 'Sealer under other finishes, antique restoration.' },
    { name: 'Danish / tung oil', durability: 'Moderate; needs refreshing.', yellowing: 'Slight warm tone.', application: 'Wipe on, wipe off.', times: 'Dry ~6–12 h; recoat ~24 h; cure ~7–30 days.', coats: '2–3 coats', sheen: 'Matte / satin', cost: '$$', goodFor: 'Furniture with a natural hand-rubbed look.' }
  ];

  function hexToRgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbToHex(r) { return '#' + r.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => v + (B[i] - v) * t)); }
  function woodBase(matl) {
    const m = String(matl || '');
    for (const k of Object.keys(WOOD_BASE)) if (m.toLowerCase().indexOf(k.toLowerCase()) >= 0) return WOOD_BASE[k];
    return '#d6b98a';
  }
  // color = {type:'paint'|'stain', name, hex}
  function resolveColor(color, matl) {
    const base = woodBase(matl);
    if (!color || !color.hex) {
      // default look: natural wood of the material
      return { hex: base, wood: true, type: 'stain', name: 'Natural' };
    }
    if (color.type === 'paint') return { hex: color.hex, wood: false, type: 'paint', name: color.name || 'Paint' };
    const st = STAINS.find(s => s.name === color.name);
    const tint = st ? st.tint : 0.4;
    return { hex: mix(base, color.hex, tint <= 0 ? 0.3 : Math.min(0.95, 0.45 + 0.55 * tint)), wood: true, type: 'stain', name: color.name || 'Stain' };
  }

  function resolveStyle(job, a) {
    const jm = job.materials || {}, am = (a && a.materials) || {};
    const pick = (k, dflt) => am[k] || jm[k] || dflt;
    const jf = job.finish || {}, af = (a && a.finish) || {};
    const col = k => af[k] || jf[k] || null;
    const isF = a && a.kind === 'furniture';
    return {
      boxMaterial: isF ? (a.material || 'Walnut') : pick('box', a ? a.boxMaterial : '3/4" Birch Ply'),
      faceFrameMaterial: isF ? (a.material || 'Walnut') : pick('faceFrame', a ? a.frontMaterial : 'Hard Maple'),
      frontMaterial: isF ? (a.material || 'Walnut') : pick('fronts', a ? a.frontMaterial : 'Hard Maple'),
      finishProduct: af.product || jf.product || '',
      interior: col('interior'), exterior: col('exterior'), doors: col('doors')
    };
  }

  const api = {
    fmtFrac, parseInches, DEFAULT_SHOP, shopSettings, actualThickness, nominalThickness,
    spaceOf, applyFit, measureAssembled, fitCheck, isUpper,
    PAINTS, STAINS, FACE_WOODS, BOX_SHEETS, FINISHES, resolveColor, resolveStyle, woodBase
  };
  root.ArperoJobsFit = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
