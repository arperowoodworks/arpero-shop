// Arpero Shop — Track-Saw Guillotine Cut Sheet Engine (Handling-Optimized Cut Sequence + 1/16" Fractional Inches + SVG/DXF)
(function(){
  const SHEET_W = 48; // 4 ft
  const SHEET_L = 96; // 8 ft (grain runs along 96")

  function F(v) {
    return window.ArperoJobsEngine ? window.ArperoJobsEngine.fmtFrac(v) : (v.toFixed(2) + '"');
  }

  function r4(n) { return Math.round(n * 10000) / 10000; }

  function expandParts(parts) {
    const out = [];
    parts.forEach(p => {
      const q = Math.max(1, Math.round(p.qty || 1));
      for (let i = 0; i < q; i++) {
        out.push({
          id: p.key + (q > 1 ? (' #' + (i + 1)) : ''),
          cab: p.cab,
          name: p.name + (q > 1 ? (' #' + (i + 1)) : ''),
          matl: p.matl,
          t: p.t,
          w: p.w,
          l: p.l,
          grain: p.grain || 'length'
        });
      }
    });
    return out;
  }

  function packMode(items, kerf, lockGrain, mode) {
    const sheets = [];
    const sorted = items.slice().sort((a, b) => {
      const aMax = Math.max(a.w, a.l), bMax = Math.max(b.w, b.l);
      if (Math.abs(bMax - aMax) > 0.1) return bMax - aMax;
      return (b.w * b.l) - (a.w * a.l);
    });

    function orientForMode(p, stripSpan) {
      const candidates = [];
      if (p.w <= SHEET_W && p.l <= SHEET_L) candidates.push({ pw: p.w, pl: p.l, rot: false });
      if ((!lockGrain || candidates.length === 0) && p.l <= SHEET_W && p.w <= SHEET_L) {
        candidates.push({ pw: p.l, pl: p.w, rot: true });
      }
      if (!candidates.length) return null;
      if (stripSpan != null) {
        const fitting = candidates.filter(c => (mode === 'rip' ? c.pw : c.pl) <= stripSpan + 1e-6);
        if (!fitting.length) return null;
        fitting.sort((a, b) => (stripSpan - (mode === 'rip' ? a.pw : a.pl)) - (stripSpan - (mode === 'rip' ? b.pw : b.pl)));
        return fitting[0];
      }
      return candidates[0];
    }

    sorted.forEach(p => {
      let placed = false;
      for (let si = 0; si < sheets.length; si++) {
        const sh = sheets[si];
        for (let ti = 0; ti < sh.strips.length; ti++) {
          const st = sh.strips[ti];
          const ori = orientForMode(p, st.span);
          if (!ori) continue;
          const along = mode === 'rip' ? ori.pl : ori.pw;
          const maxAlong = mode === 'rip' ? SHEET_L : SHEET_W;
          const need = st.usedAlong === 0 ? along : (st.usedAlong + kerf + along);
          if (need <= maxAlong + 1e-6) {
            st.items.push({ part: p, pw: ori.pw, pl: ori.pl, rot: ori.rot, offsetAlong: st.usedAlong === 0 ? 0 : st.usedAlong + kerf });
            st.usedAlong = need;
            placed = true;
            break;
          }
        }
        if (placed) break;

        const ori = orientForMode(p, null);
        if (!ori) continue;
        const span = mode === 'rip' ? ori.pw : ori.pl;
        const maxSpan = mode === 'rip' ? SHEET_W : SHEET_L;
        const needSpan = sh.usedSpan === 0 ? span : (sh.usedSpan + kerf + span);
        if (needSpan <= maxSpan + 1e-6) {
          const along = mode === 'rip' ? ori.pl : ori.pw;
          sh.strips.push({
            span,
            offsetSpan: sh.usedSpan === 0 ? 0 : sh.usedSpan + kerf,
            usedAlong: along,
            items: [{ part: p, pw: ori.pw, pl: ori.pl, rot: ori.rot, offsetAlong: 0 }]
          });
          sh.usedSpan = needSpan;
          placed = true;
          break;
        }
      }

      if (!placed) {
        const ori = orientForMode(p, null);
        if (!ori) return;
        const span = mode === 'rip' ? ori.pw : ori.pl;
        const along = mode === 'rip' ? ori.pl : ori.pw;
        sheets.push({
          mode,
          usedSpan: span,
          strips: [{
            span,
            offsetSpan: 0,
            usedAlong: along,
            items: [{ part: p, pw: ori.pw, pl: ori.pl, rot: ori.rot, offsetAlong: 0 }]
          }]
        });
      }
    });

    return sheets.map((sh, idx) => finalizeSheet(sh, idx + 1, kerf));
  }

  // Handling-optimized recursive guillotine cut builder:
  // Splits near the geometric midpoint first so the full 4x8 sheet breaks into
  // smaller, easy-to-handle pieces on the very first cuts — with zero extra cuts!
  function finalizeSheet(sh, sheetNum, kerf) {
    const mode = sh.mode;
    const placements = [];
    const offcuts = [];
    const cuts = [];

    const maxSpan = mode === 'rip' ? SHEET_W : SHEET_L;
    const maxAlong = mode === 'rip' ? SHEET_L : SHEET_W;

    const topSegs = sh.strips.map(st => ({
      kind: 'strip',
      start: st.offsetSpan,
      size: st.span,
      strip: st
    }));
    const remSpan = r4(maxSpan - sh.usedSpan - (sh.usedSpan < maxSpan - 0.5 ? kerf : 0));
    if (remSpan >= 0.5) {
      topSegs.push({
        kind: 'offcut',
        start: r4(sh.usedSpan + kerf),
        size: remSpan
      });
    }

    function bestMidSplit(segs) {
      const start = segs[0].start;
      const last = segs[segs.length - 1];
      const end = last.start + last.size;
      const mid = (start + end) / 2;
      let bestK = 1, bestDist = Infinity;
      for (let k = 1; k < segs.length; k++) {
        const cutPos = segs[k - 1].start + segs[k - 1].size;
        const d = Math.abs(cutPos - mid);
        if (d < bestDist) { bestDist = d; bestK = k; }
      }
      return bestK;
    }

    function splitTop(segs, isFull) {
      if (segs.length <= 1) {
        const s = segs[0];
        if (s.kind === 'offcut') {
          if (mode === 'rip') offcuts.push({ x: s.start, y: 0, w: s.size, l: SHEET_L });
          else offcuts.push({ x: 0, y: s.start, w: SHEET_W, l: s.size });
        }
        return;
      }
      const k = bestMidSplit(segs);
      const left = segs.slice(0, k);
      const right = segs.slice(k);
      const pStart = segs[0].start;
      const pEnd = segs[segs.length - 1].start + segs[segs.length - 1].size;
      const pSpan = r4(pEnd - pStart);
      const cutCoord = r4(left[left.length - 1].start + left[left.length - 1].size);
      const leftSpan = r4(cutCoord - pStart);
      const rightSpan = r4(pEnd - (cutCoord + kerf));

      const cutNum = cuts.length + 1;
      const pieceDesc = isFull
        ? ('Full Sheet (' + F(SHEET_W) + ' × ' + F(SHEET_L) + ')')
        : (mode === 'rip' ? ('the ' + F(pSpan) + ' × ' + F(SHEET_L) + ' section') : ('the ' + F(SHEET_W) + ' × ' + F(pSpan) + ' section'));

      const action = mode === 'rip'
        ? ('Rip at ' + F(leftSpan) + ' from edge')
        : ('Crosscut at ' + F(leftSpan) + ' from end');

      const resA = mode === 'rip' ? (F(leftSpan) + ' × ' + F(SHEET_L)) : (F(SHEET_W) + ' × ' + F(leftSpan));
      const resB = mode === 'rip' ? (F(rightSpan) + ' × ' + F(SHEET_L)) : (F(SHEET_W) + ' × ' + F(rightSpan));

      cuts.push({
        step: cutNum,
        axis: mode === 'rip' ? 'V' : 'H',
        x1: mode === 'rip' ? cutCoord : 0,
        y1: mode === 'rip' ? 0 : cutCoord,
        x2: mode === 'rip' ? cutCoord : SHEET_W,
        y2: mode === 'rip' ? SHEET_L : cutCoord,
        pieceRect: mode === 'rip'
          ? { x: pStart, y: 0, w: pSpan, l: SHEET_L }
          : { x: 0, y: pStart, w: SHEET_W, l: pSpan },
        text: 'Cut ' + cutNum + ' — on ' + pieceDesc + ': ' + action + ' → makes ' + resA + ' & ' + resB
      });

      splitTop(left, false);
      splitTop(right, false);
    }

    splitTop(topSegs, true);

    sh.strips.forEach(st => {
      const segs = st.items.map(it => {
        const along = mode === 'rip' ? it.pl : it.pw;
        const cross = mode === 'rip' ? it.pw : it.pl;
        const px = mode === 'rip' ? st.offsetSpan : it.offsetAlong;
        const py = mode === 'rip' ? it.offsetAlong : st.offsetSpan;
        placements.push({
          id: it.part.id,
          cab: it.part.cab,
          name: it.part.name,
          x: r4(px), y: r4(py), w: r4(it.pw), l: r4(it.pl),
          rot: it.rot, t: it.part.t, matl: it.part.matl
        });
        return { kind: 'item', start: it.offsetAlong, size: along, cross, item: it };
      });

      const remAlong = r4(maxAlong - st.usedAlong - (st.usedAlong < maxAlong - 0.5 ? kerf : 0));
      if (remAlong >= 0.5) {
        segs.push({ kind: 'offcut', start: r4(st.usedAlong + kerf), size: remAlong });
      }

      function splitAlong(sub) {
        if (sub.length <= 1) {
          const s = sub[0];
          if (s.kind === 'offcut') {
            if (mode === 'rip') offcuts.push({ x: st.offsetSpan, y: s.start, w: st.span, l: s.size });
            else offcuts.push({ x: s.start, y: st.offsetSpan, w: s.size, l: st.span });
          } else {
            const trimRem = r4(st.span - s.cross - kerf);
            if (trimRem >= 0.5) {
              const cutNum = cuts.length + 1;
              const cutPos = r4(st.offsetSpan + s.cross);
              const trimDesc = mode === 'rip'
                ? ('the ' + F(st.span) + ' × ' + F(s.size) + ' piece')
                : ('the ' + F(s.size) + ' × ' + F(st.span) + ' piece');
              const trimAct = (mode === 'rip' ? 'Rip trim to ' : 'Crosscut trim to ') + F(s.cross) +
                ' → frees ' + s.item.part.cab + ' ' + s.item.part.name + ' (' + F(s.item.pw) + ' × ' + F(s.item.pl) + ')';
              cuts.push({
                step: cutNum,
                axis: mode === 'rip' ? 'V' : 'H',
                x1: mode === 'rip' ? cutPos : s.start,
                y1: mode === 'rip' ? s.start : cutPos,
                x2: mode === 'rip' ? cutPos : s.start + s.size,
                y2: mode === 'rip' ? s.start + s.size : cutPos,
                pieceRect: mode === 'rip'
                  ? { x: st.offsetSpan, y: s.start, w: st.span, l: s.size }
                  : { x: s.start, y: st.offsetSpan, w: s.size, l: st.span },
                text: 'Cut ' + cutNum + ' — on ' + trimDesc + ': ' + trimAct
              });
              if (mode === 'rip') offcuts.push({ x: r4(cutPos + kerf), y: s.start, w: trimRem, l: s.size });
              else offcuts.push({ x: s.start, y: r4(cutPos + kerf), w: s.size, l: trimRem });
            }
          }
          return;
        }

        const k = bestMidSplit(sub);
        const left = sub.slice(0, k);
        const right = sub.slice(k);
        const pStart = sub[0].start;
        const pEnd = sub[sub.length - 1].start + sub[sub.length - 1].size;
        const pLen = r4(pEnd - pStart);
        const cutCoord = r4(left[left.length - 1].start + left[left.length - 1].size);
        const leftLen = r4(cutCoord - pStart);

        const cutNum = cuts.length + 1;
        const stripDesc = mode === 'rip'
          ? ('the ' + F(st.span) + ' × ' + F(pLen) + ' strip')
          : ('the ' + F(pLen) + ' × ' + F(st.span) + ' strip');

        let frees = '';
        if (left.length === 1 && left[0].kind === 'item') {
          frees = ' → frees ' + left[0].item.part.cab + ' ' + left[0].item.part.name + ' (' + F(left[0].item.pw) + ' × ' + F(left[0].item.pl) + ')';
        } else if (right.length === 1 && right[0].kind === 'item') {
          frees = ' → frees ' + right[0].item.part.cab + ' ' + right[0].item.part.name + ' (' + F(right[0].item.pw) + ' × ' + F(right[0].item.pl) + ')';
        }

        const act = (mode === 'rip' ? 'Crosscut at ' : 'Rip at ') + F(leftLen) + frees;

        cuts.push({
          step: cutNum,
          axis: mode === 'rip' ? 'H' : 'V',
          x1: mode === 'rip' ? st.offsetSpan : cutCoord,
          y1: mode === 'rip' ? cutCoord : st.offsetSpan,
          x2: mode === 'rip' ? st.offsetSpan + st.span : cutCoord,
          y2: mode === 'rip' ? cutCoord : st.offsetSpan + st.span,
          pieceRect: mode === 'rip'
            ? { x: st.offsetSpan, y: pStart, w: st.span, l: pLen }
            : { x: pStart, y: st.offsetSpan, w: pLen, l: st.span },
          text: 'Cut ' + cutNum + ' — on ' + stripDesc + ': ' + act
        });

        splitAlong(left);
        splitAlong(right);
      }

      splitAlong(segs);
    });

    const usedArea = placements.reduce((a, p) => a + p.w * p.l, 0);
    const totalArea = SHEET_W * SHEET_L;
    const utilPct = Math.round((usedArea / totalArea) * 100);

    return {
      sheetNum,
      mode,
      w: SHEET_W,
      l: SHEET_L,
      kerf,
      placements,
      offcuts,
      cuts,
      totalCuts: cuts.length,
      utilPct,
      wastePct: 100 - utilPct
    };
  }

  function nestJobParts(sheetParts, opts) {
    const kerf = (opts && opts.kerf != null) ? +opts.kerf : 0.125;
    const lockGrain = opts ? opts.lockGrain !== false : true;

    const byMat = {};
    sheetParts.forEach(p => {
      const k = p.matl || '3/4" Birch Ply';
      if (!byMat[k]) byMat[k] = [];
      byMat[k].push(p);
    });

    const groups = Object.keys(byMat).map(mat => {
      const expanded = expandParts(byMat[mat]);
      const ripSheets = packMode(expanded, kerf, lockGrain, 'rip');
      const crossSheets = packMode(expanded, kerf, lockGrain, 'crosscut');

      const ripCuts = ripSheets.reduce((a, s) => a + s.totalCuts, 0);
      const crossCuts = crossSheets.reduce((a, s) => a + s.totalCuts, 0);

      let chosen = ripSheets;
      if (crossSheets.length < ripSheets.length || (crossSheets.length === ripSheets.length && crossCuts < ripCuts)) {
        chosen = crossSheets;
      }

      return {
        material: mat,
        partCount: expanded.length,
        sheets: chosen,
        totalCuts: chosen.reduce((a, s) => a + s.totalCuts, 0)
      };
    });

    return { kerf, lockGrain, groups };
  }

  function escXml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderSheetSVG(sheet, activeStep) {
    const padL = 54, padT = 40, padR = 26, padB = 40;
    const scale = 7.5;
    const W = Math.round(padL + SHEET_L * scale + padR);
    const H = Math.round(padT + SHEET_W * scale + padB);

    const sx = y => r4(padL + y * scale);
    const sy = x => r4(padT + x * scale);

    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" style="background:#fff;font-family:-apple-system,system-ui,sans-serif">';

    s += '<line x1="' + padL + '" y1="16" x2="' + (padL + SHEET_L*scale) + '" y2="16" stroke="#111" stroke-width="1.2"/>';
    s += '<line x1="' + padL + '" y1="10" x2="' + padL + '" y2="24" stroke="#111" stroke-width="1.2"/>';
    s += '<line x1="' + (padL + SHEET_L*scale) + '" y1="10" x2="' + (padL + SHEET_L*scale) + '" y2="24" stroke="#111" stroke-width="1.2"/>';
    s += '<rect x="' + (padL + SHEET_L*scale/2 - 52) + '" y="5" width="104" height="20" fill="#fff"/>';
    s += '<text x="' + (padL + SHEET_L*scale/2) + '" y="20" text-anchor="middle" font-size="13" font-weight="800" fill="#111">96&quot; (Grain →)</text>';

    s += '<line x1="18" y1="' + padT + '" x2="18" y2="' + (padT + SHEET_W*scale) + '" stroke="#111" stroke-width="1.2"/>';
    s += '<line x1="12" y1="' + padT + '" x2="26" y2="' + padT + '" stroke="#111" stroke-width="1.2"/>';
    s += '<line x1="12" y1="' + (padT + SHEET_W*scale) + '" x2="26" y2="' + (padT + SHEET_W*scale) + '" stroke="#111" stroke-width="1.2"/>';
    s += '<text x="14" y="' + (padT + SHEET_W*scale/2) + '" text-anchor="middle" font-size="13" font-weight="800" fill="#111" transform="rotate(-90 14 ' + (padT + SHEET_W*scale/2) + ')">48&quot;</text>';

    s += '<rect x="' + padL + '" y="' + padT + '" width="' + (SHEET_L*scale) + '" height="' + (SHEET_W*scale) + '" fill="#f7f5f0" stroke="#111" stroke-width="2.5"/>';

    s += '<defs><pattern id="offhatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#d5cfc6" stroke-width="1.5"/></pattern></defs>';
    sheet.offcuts.forEach(o => {
      const rx = sx(o.y), ry = sy(o.x), rw = r4(o.l * scale), rh = r4(o.w * scale);
      s += '<rect x="' + rx + '" y="' + ry + '" width="' + rw + '" height="' + rh + '" fill="url(#offhatch)" stroke="#999" stroke-width="1" stroke-dasharray="4 3"/>';
      if (rw > 42 && rh > 20) {
        s += '<text x="' + (rx + rw/2) + '" y="' + (ry + rh/2 - 2) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#666">OFFCUT</text>';
        s += '<text x="' + (rx + rw/2) + '" y="' + (ry + rh/2 + 11) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="#444">' + escXml(F(o.w) + ' × ' + F(o.l)) + '</text>';
      }
    });

    sheet.placements.forEach(p => {
      const rx = sx(p.y), ry = sy(p.x), rw = r4(p.l * scale), rh = r4(p.w * scale);
      s += '<rect x="' + rx + '" y="' + ry + '" width="' + rw + '" height="' + rh + '" fill="#fff" stroke="#111" stroke-width="1.8"/>';
      const cx = rx + rw/2, cy = ry + rh/2;
      const small = rw < 72 || rh < 34;
      if (small) {
        s += '<text x="' + cx + '" y="' + (cy + 3) + '" text-anchor="middle" font-size="9.5" font-weight="800" fill="#111">' + escXml(p.cab + ' ' + F(p.w) + '×' + F(p.l)) + '</text>';
      } else {
        const shortNm = p.name.length > 20 ? p.name.slice(0, 19) + '…' : p.name;
        s += '<text x="' + cx + '" y="' + (cy - 7) + '" text-anchor="middle" font-size="11.5" font-weight="800" fill="#111">' + escXml(p.cab + ' · ' + shortNm) + '</text>';
        s += '<text x="' + cx + '" y="' + (cy + 8) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#7a4414">' + escXml(F(p.w) + ' × ' + F(p.l)) + '</text>';
        if (rh > 52) {
          s += '<text x="' + cx + '" y="' + (cy + 21) + '" text-anchor="middle" font-size="9.5" fill="#666">' + (p.rot ? '↻ rotated' : 'grain →') + '</text>';
        }
      }
    });

    sheet.cuts.forEach(c => {
      const isAct = activeStep != null && c.step === activeStep;
      const lx1 = sx(c.y1), ly1 = sy(c.x1), lx2 = sx(c.y2), ly2 = sy(c.x2);
      if (isAct && c.pieceRect) {
        const pr = c.pieceRect;
        s += '<rect x="' + sx(pr.y) + '" y="' + sy(pr.x) + '" width="' + r4(pr.l*scale) + '" height="' + r4(pr.w*scale) + '" fill="rgba(201,138,60,0.18)" stroke="#c98a3c" stroke-width="2.5"/>';
      }
      s += '<line x1="' + lx1 + '" y1="' + ly1 + '" x2="' + lx2 + '" y2="' + ly2 + '" stroke="' + (isAct ? '#d42020' : '#c98a3c') + '" stroke-width="' + (isAct ? 4 : 1.5) + '" stroke-dasharray="' + (isAct ? '9 4' : '4 4') + '"/>';
      const mx = (lx1 + lx2) / 2, my = (ly1 + ly2) / 2;
      s += '<circle cx="' + mx + '" cy="' + my + '" r="' + (isAct ? 12 : 9) + '" fill="' + (isAct ? '#d42020' : '#111') + '" stroke="#fff" stroke-width="1.5"/>';
      s += '<text x="' + mx + '" y="' + (my + 4) + '" text-anchor="middle" font-size="' + (isAct ? 11 : 9.5) + '" font-weight="800" fill="#fff">' + c.step + '</text>';
    });

    s += '<text x="' + padL + '" y="' + (H - 12) + '" font-size="11" font-weight="700" fill="#333">' + escXml('Sheet ' + sheet.sheetNum + ' · Track Saw Kerf: ' + F(sheet.kerf) + ' · ' + sheet.totalCuts + ' Total Cuts · ' + sheet.utilPct + '% Used / ' + sheet.wastePct + '% Offcut') + '</text>';
    s += '<text x="' + (W - padR) + '" y="' + (H - 12) + '" text-anchor="end" font-size="10.5" fill="#666">Arpero Woodworks — Verify before cutting</text>';
    s += '</svg>';
    return s;
  }

  function generateSheetDXF(sheet) {
    const L = [];
    const add = function() { for (let i = 0; i < arguments.length; i++) L.push(String(arguments[i])); };
    add(0,'SECTION',2,'HEADER',9,'$INSUNITS',70,1,0,'ENDSEC');
    add(0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,3);
    add(0,'LAYER',2,'SHEET',70,0,62,7,6,'CONTINUOUS');
    add(0,'LAYER',2,'PARTS',70,0,62,3,6,'CONTINUOUS');
    add(0,'LAYER',2,'LABELS',70,0,62,1,6,'CONTINUOUS');
    add(0,'ENDTAB',0,'ENDSEC');
    add(0,'SECTION',2,'ENTITIES');

    function rect(layer, x, y, w, h) {
      const pts = [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
      for (let i = 0; i < 4; i++) {
        add(0,'LINE',8,layer,10,pts[i][0].toFixed(4),20,pts[i][1].toFixed(4),30,'0.0',11,pts[i+1][0].toFixed(4),21,pts[i+1][1].toFixed(4),31,'0.0');
      }
    }
    rect('SHEET', 0, 0, SHEET_W, SHEET_L);
    sheet.placements.forEach(p => {
      rect('PARTS', p.x, p.y, p.w, p.l);
      const lbl = (p.cab + ' ' + p.name + ' ' + F(p.w) + 'x' + F(p.l)).replace(/[^\x20-\x7E]/g, '');
      add(0,'TEXT',8,'LABELS',10,(p.x + p.w/2).toFixed(4),20,(p.y + p.l/2).toFixed(4),30,'0.0',40,'1.0',1,lbl,72,1,11,(p.x + p.w/2).toFixed(4),21,(p.y + p.l/2).toFixed(4),31,'0.0');
    });
    add(0,'ENDSEC',0,'EOF');
    return L.join('\n') + '\n';
  }

  window.ArperoJobsNesting = {
    SHEET_W,
    SHEET_L,
    nestJobParts,
    renderSheetSVG,
    generateSheetDXF
  };
})();
