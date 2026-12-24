// Arpero Shop — Parametric Job Engine (Cabinets & Furniture -> 3D parts, Cut Lists, Hardware, Pricing)
(function(){
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  // Format decimal inches to 1/16" fractional string, e.g. 23.25 -> '23-1/4"'
  function fmtFrac(val, withQuote) {
    const q = withQuote === false ? '' : '"';
    if (val == null || isNaN(val)) return '0' + q;
    const neg = val < 0;
    const abs = Math.abs(val);
    let sixteenths = Math.round(abs * 16);
    const whole = Math.floor(sixteenths / 16);
    let rem = sixteenths % 16;
    const sign = neg ? '-' : '';
    if (rem === 0) return sign + whole + q;
    const g = gcd(rem, 16);
    const num = rem / g, den = 16 / g;
    if (whole === 0) return sign + num + '/' + den + q;
    return sign + whole + '-' + num + '/' + den + q;
  }

  function r3(n) { return Math.round((+n || 0) * 1000) / 1000; }

  function isSheetMaterial(mat) {
    return /ply|mdf|melamine|osb|sheet/i.test(mat || '');
  }

  function resolveAssemblies(job) {
    const list = (job.assemblies || []).map((a, idx) => Object.assign({
      id: a.id || ('asm_' + idx),
      code: a.code || ((a.kind === 'furniture' ? 'F' : (a.subtype === 'upper' ? 'U' : 'B')) + (idx + 1)),
      name: a.name || ('Assembly ' + (idx + 1)),
      kind: a.kind || 'cabinet',
      subtype: a.subtype || (a.kind === 'furniture' ? 'bench' : 'base_door'),
      w: +a.w || 24,
      h: +a.h || (a.kind === 'furniture' ? 18 : 34.5),
      d: +a.d || (a.kind === 'furniture' ? 14 : 24),
      boxThickness: +a.boxThickness || 0.75,
      backThickness: +a.backThickness || 0.25,
      boxMaterial: a.boxMaterial || '3/4" Birch Ply',
      backMaterial: a.backMaterial || '1/4" Birch Ply',
      frontMaterial: a.frontMaterial || 'Hard Maple',
      material: a.material || a.frontMaterial || 'Walnut',
      joinery: a.joinery || (a.kind === 'furniture' ? 'dowel' : 'pocket_screw'),
      faceFrame: a.faceFrame !== false && a.kind !== 'furniture',
      faceFrameWidth: +a.faceFrameWidth || 1.5,
      faceFrameThickness: +a.faceFrameThickness || 0.75,
      doorStyle: a.doorStyle || 'shaker',
      doorCount: a.doorCount != null ? +a.doorCount : (a.subtype === 'base_drawer' ? 0 : ((+a.w || 24) >= 24 ? 2 : 1)),
      drawerCount: a.drawerCount != null ? +a.drawerCount : (a.subtype === 'base_drawer' ? 3 : 0),
      shelves: a.shelves != null ? +a.shelves : (a.subtype === 'upper' ? 2 : (a.subtype === 'base_door' ? 1 : 0)),
      toeKick: a.toeKick != null ? !!a.toeKick : (a.kind === 'cabinet' && a.subtype !== 'upper'),
      toeKickH: a.toeKick === false || a.subtype === 'upper' ? 0 : (+a.toeKickH || 4),
      toeKickD: a.toeKick === false || a.subtype === 'upper' ? 0 : (+a.toeKickD || 3.5),
      overlay: a.overlay != null ? +a.overlay : 0.5,
      hardwareNotes: a.hardwareNotes || ''
    }, a));

    let curBaseX = 0, curUpperX = 0;
    list.forEach(a => {
      if (a.x == null) {
        if (a.kind === 'cabinet' && a.subtype === 'upper') {
          a.x = curUpperX;
          curUpperX += a.w;
        } else {
          a.x = curBaseX;
          curBaseX += a.w + (a.kind === 'furniture' ? 6 : 0);
        }
      } else {
        a.x = +a.x;
        if (a.kind === 'cabinet' && a.subtype === 'upper') curUpperX = Math.max(curUpperX, a.x + a.w);
        else curBaseX = Math.max(curBaseX, a.x + a.w);
      }
      if (a.y == null) a.y = (a.kind === 'cabinet' && a.subtype === 'upper') ? 54 : 0;
      else a.y = +a.y;
      if (a.z == null) a.z = 0;
      else a.z = +a.z;
    });
    return list;
  }

  function joineryLabel(j) {
    const map = {
      pocket_screw: 'Pocket screws (Kreg)',
      dado: '1/4" Dadoes & Rabbets',
      rabbet: '3/8" Rabbets + glue/brads',
      dowel: '3/8" Hardwood dowels',
      mortise: 'Mortise & tenon'
    };
    return map[j] || j || 'Pocket screws';
  }

  function generateCabinet(a, parts3d, partsList, hardware, doorFronts, drawerOrders, st) {
    st = st || {};
    const Fit = window.ArperoJobsFit;
    const act = (m, nom) => Fit ? Fit.actualThickness(m, st, nom) : nom;
    const style = Fit ? Fit.resolveStyle(a._job || {}, a) : null;
    const boxMat = style ? style.boxMaterial : a.boxMaterial;
    const ffMat = style ? style.faceFrameMaterial : a.frontMaterial;
    const frMat = style ? style.frontMaterial : a.frontMaterial;
    a.boxMaterial = boxMat; a.frontMaterial = frMat; a._style = style;

    const T = act(boxMat, a.boxThickness);
    const BT = act(a.backMaterial, a.backThickness);
    const FTH = a.faceFrame ? act(ffMat, a.faceFrameThickness) : 0;
    const ffT = FTH;
    const ffW = a.faceFrame ? a.faceFrameWidth : 0;
    const FT = +st.frontThickness || 0.75;
    const boxD = r3(a.d - ffT);
    const boxW = a.w;
    const boxH = a.h;
    const tkH = a.toeKick ? a.toeKickH : 0;
    const tkD = a.toeKick ? a.toeKickD : 0;
    const innerW = r3(boxW - 2 * T);
    const J = a.joinery;
    const dadoDepth = +st.dadoDepth || 0.25;
    const rabbetDepth = +st.rabbetDepth || 0.375;
    const backInset = +st.backInset || 0;
    const cx = a.x, cy = a.y, cz = a.z;
    // horizontal panel length between sides, by joinery
    const panelLen = J === 'dado' ? innerW + 2 * dadoDepth : J === 'rabbet' ? innerW + 2 * Math.min(rabbetDepth, T * 0.6) : innerW;
    const panelNote = J === 'dado' ? ('Fits 1/4" dadoes ' + fmtFrac(dadoDepth) + ' deep each side (adds ' + fmtFrac(2 * dadoDepth) + ')')
      : J === 'rabbet' ? 'Fits rabbets in sides' : J === 'dowel' ? 'Doweled between sides' : 'Pocket-screwed between sides';

    function addPart(name, category, w, l, t, matl, role, pos, size, explode, joinNote, extra) {
      const key = a.code + ':' + name;
      const p3 = Object.assign({
        key, asmId: a.id, cab: a.code, name, category, role, matl,
        pos, size, explode, joinery: a.joinery, joinNote: joinNote || ''
      }, extra || {});
      parts3d.push(p3);
      partsList.push({
        key, asmId: a.id, cab: a.code, name, category,
        w: r3(w), l: r3(l), t: r3(t), matl,
        qty: 1,
        sheetGood: isSheetMaterial(matl),
        grain: 'length',
        joinery: a.joinery,
        joinNote: joinNote || '',
        role
      });
    }

    const tkNote = tkH ? (', ' + fmtFrac(tkH) + 'x' + fmtFrac(tkD) + ' toe-kick notch') : '';
    const sideJoin = J === 'dado'
      ? ('1/4" dadoes ' + fmtFrac(dadoDepth) + ' deep for bottom/top, back rabbet' + tkNote)
      : (J === 'dowel' ? 'Doweled joinery' : 'Pocket-hole joinery') + tkNote;

    addPart('Left Side', 'End/side panels', boxD, boxH, T, boxMat, 'box',
      [cx + T/2, cy + boxH/2, cz + boxD/2], [T, boxH, boxD], [-6, 0, 0], sideJoin);
    addPart('Right Side', 'End/side panels', boxD, boxH, T, boxMat, 'box',
      [cx + boxW - T/2, cy + boxH/2, cz + boxD/2], [T, boxH, boxD], [6, 0, 0], sideJoin);

    const botD = r3(boxD - BT - backInset);
    const botY = cy + tkH + T/2;
    addPart('Bottom Panel', 'Box parts', botD, panelLen, T, boxMat, 'box',
      [cx + boxW/2, botY, cz + BT + backInset + botD/2], [innerW, T, botD], [0, -4, 0], panelNote);

    if (a.subtype === 'upper' || a.subtype === 'tall') {
      addPart('Top Panel', 'Box parts', botD, panelLen, T, boxMat, 'box',
        [cx + boxW/2, cy + boxH - T/2, cz + BT + backInset + botD/2], [innerW, T, botD], [0, 5, 0], panelNote);
    } else {
      const strW = 4;
      addPart('Front Top Stretcher', 'Box parts', strW, innerW, T, boxMat, 'box',
        [cx + boxW/2, cy + boxH - T/2, cz + boxD - strW/2], [innerW, T, strW], [0, 5, 2], 'Pocket-screwed flush to top');
      addPart('Rear Top Stretcher', 'Box parts', strW, innerW, T, boxMat, 'box',
        [cx + boxW/2, cy + boxH - T/2, cz + BT + backInset + strW/2], [innerW, T, strW], [0, 5, -2], 'Pocket-screwed flush to top');
    }

    if (tkH > 0) {
      addPart('Toe Kick Board', 'Box parts', tkH, innerW, T, boxMat, 'toe_kick',
        [cx + boxW/2, cy + tkH/2, cz + boxD - tkD - T/2], [innerW, tkH, T], [0, -5, 4],
        'Recessed ' + fmtFrac(tkD) + ' from box front');
    }

    const backH = r3(boxH - tkH);
    let backW, backNote, backZ;
    if (J === 'dado') {
      backW = r3(innerW + 2 * rabbetDepth); backNote = 'Sits in ' + fmtFrac(rabbetDepth) + ' deep rabbets in sides';
      backZ = cz + backInset + BT/2;
    } else {
      backW = r3(boxW - 0.125); backNote = 'Applied to rear, glued & stapled/screwed';
      backZ = cz + BT/2; // applied inside the rear of the box (flush with back edges)
      if (backInset > 0) { backW = r3(innerW); backZ = cz + backInset + BT/2; backNote = 'Inset ' + fmtFrac(backInset) + ' into box'; }
    }
    addPart('Back Panel', 'Backs & bottoms', backW, backH, BT, a.backMaterial, 'back',
      [cx + boxW/2, cy + tkH + backH/2, backZ], [backW, backH, BT], [0, 0, -7], backNote);
    addPart('Top Nailer Strip', 'Box parts', 3.5, innerW, T, boxMat, 'box',
      [cx + boxW/2, cy + boxH - T - 1.75, cz + Math.max(BT, backInset) + T/2], [innerW, 3.5, T], [0, 2, -4], 'For wall stud mounting');

    const usableH = boxH - tkH - 2 * T;
    for (let s = 0; s < a.shelves; s++) {
      const sy = cy + tkH + T + (usableH * (s + 1)) / (a.shelves + 1);
      const shelfD = r3(boxD - BT - backInset - 1.25);
      addPart('Adjustable Shelf ' + (s + 1), 'Shelves & stretchers', shelfD, r3(innerW - 0.125), T, boxMat, 'shelf',
        [cx + boxW/2, sy, cz + BT + backInset + shelfD/2], [innerW - 0.125, T, shelfD], [0, (s - (a.shelves-1)/2)*2, 4],
        '5mm shelf pin holes (32mm spacing)');
    }

    const openTopY = cy + boxH - (a.faceFrame ? ffW : T);
    const openBotY = cy + tkH + (a.faceFrame ? ffW : T);
    const openH = r3(openTopY - openBotY);
    const openW = r3(boxW - 2 * (a.faceFrame ? ffW : T));

    if (a.faceFrame) {
      const ffH = r3(boxH - tkH);
      const ffZ = cz + boxD + ffT/2;
      const railLen = J === 'dowel' ? r3(boxW - 2*ffW) : r3(boxW - 2*ffW);
      addPart('Face Frame Left Stile', 'Face frames & legs', ffW, ffH, ffT, ffMat, 'face_frame',
        [cx + ffW/2, cy + tkH + ffH/2, ffZ], [ffW, ffH, ffT], [-3, 0, 5], J === 'dowel' ? 'Doweled to rails' : 'Pocket-screwed to rails & box');
      addPart('Face Frame Right Stile', 'Face frames & legs', ffW, ffH, ffT, ffMat, 'face_frame',
        [cx + boxW - ffW/2, cy + tkH + ffH/2, ffZ], [ffW, ffH, ffT], [3, 0, 5], J === 'dowel' ? 'Doweled to rails' : 'Pocket-screwed to rails & box');
      addPart('Face Frame Top Rail', 'Face frames & legs', ffW, railLen, ffT, ffMat, 'face_frame',
        [cx + boxW/2, cy + boxH - ffW/2, ffZ], [boxW - 2*ffW, ffW, ffT], [0, 3, 5], J === 'dowel' ? 'Doweled to stiles' : 'Pocket-screwed to stiles');
      addPart('Face Frame Bottom Rail', 'Face frames & legs', ffW, railLen, ffT, ffMat, 'face_frame',
        [cx + boxW/2, cy + tkH + ffW/2, ffZ], [boxW - 2*ffW, ffW, ffT], [0, -3, 5], J === 'dowel' ? 'Doweled to stiles' : 'Pocket-screwed to stiles');
    }

    const frontZ = cz + boxD + ffT + FT/2;
    const gap = st.frontGap != null ? +st.frontGap : 0.125;
    const ov = a.overlay;

    if (a.drawerCount > 0) {
      const n = a.drawerCount;
      const weights = n === 3 ? [0.22, 0.39, 0.39] : (n === 4 ? [0.18, 0.24, 0.29, 0.29] : Array(n).fill(1/n));
      let curY = openTopY;
      const drwW = r3(openW + 2 * ov);
      const sideClr = st.slideClearSide != null ? +st.slideClearSide : 0.5;
      const DT = act('1/2" Birch Ply', 0.5);
      const dBoxW = r3(openW - 2 * sideClr);
      const dBoxD = r3(Math.min(21, boxD - (st.slideRearClear != null ? +st.slideRearClear : 1) - 1.5));
      const mount = st.drawerMount === 'side' ? 'side-mount' : 'undermount';

      for (let i = 0; i < n; i++) {
        const segH = openH * weights[i];
        const fH = r3(segH + (i === 0 ? ov : -gap/2) + (i === n - 1 ? ov : -gap/2));
        const fCenterY = curY - segH/2;
        curY -= segH;

        let dBoxH = Math.max(3.0, Math.min(9.5, segH - 1.5));
        if (mount === 'undermount') dBoxH = Math.min(dBoxH, fH - ov - (st.slideClearUnder != null ? +st.slideClearUnder : 0.5));
        dBoxH = r3(Math.max(2.5, dBoxH));
        addPart('Drawer Front ' + (i + 1), 'Doors & drawer fronts', drwW, fH, FT, frMat, 'drawer_front',
          [cx + boxW/2, fCenterY, frontZ], [drwW, fH, FT], [0, 0, 10 + i*1.5],
          a.doorStyle.toUpperCase() + ' profile, ' + fmtFrac(ov) + ' overlay, ' + fmtFrac(gap) + ' gaps', { doorStyle: a.doorStyle });

        doorFronts.push({ cab: a.code, item: 'Drawer Front ' + (i + 1), style: a.doorStyle, w: drwW, h: fH, t: FT, matl: frMat, qty: 1 });

        const dMat = '1/2" Birch Ply';
        addPart('Drawer ' + (i+1) + ' Sides (L/R)', 'Drawer boxes', dBoxH, dBoxD, DT, dMat, 'drawer_box',
          [cx + boxW/2 - dBoxW/2 + DT/2, fCenterY, cz + boxD - dBoxD/2 - 0.5], [DT, dBoxH, dBoxD], [-2, 0, 6], '2 pcs — 1/4" bottom dado');
        parts3d.push({
          key: a.code + ':Drawer ' + (i+1) + ' Right Side', asmId: a.id, cab: a.code, name: 'Drawer ' + (i+1) + ' Right Side',
          category: 'Drawer boxes', role: 'drawer_box', matl: dMat,
          pos: [cx + boxW/2 + dBoxW/2 - DT/2, fCenterY, cz + boxD - dBoxD/2 - 0.5],
          size: [DT, dBoxH, dBoxD], explode: [2, 0, 6], joinery: a.joinery, joinNote: ''
        });
        partsList[partsList.length - 1].qty = 2;

        addPart('Drawer ' + (i+1) + ' Front/Back', 'Drawer boxes', dBoxH, r3(dBoxW - 2 * DT), DT, dMat, 'drawer_box',
          [cx + boxW/2, fCenterY, cz + boxD - dBoxD - 0.25], [dBoxW - 2 * DT, dBoxH, DT], [0, 0, 4], '2 pcs — between sides');
        partsList[partsList.length - 1].qty = 2;

        addPart('Drawer ' + (i+1) + ' Bottom', 'Backs & bottoms', r3(dBoxW - 2 * DT + 0.5), r3(dBoxD - 2 * DT + 0.5), act(a.backMaterial, 0.25), a.backMaterial, 'drawer_box',
          [cx + boxW/2, fCenterY - dBoxH/2 + 0.375, cz + boxD - dBoxD/2 - 0.5], [dBoxW - 2 * DT + 0.5, 0.25, dBoxD - 2 * DT + 0.5], [0, -1.5, 5], 'Captive in 1/4" dado');

        drawerOrders.push({ cab: a.code, num: i + 1, boxW: dBoxW, boxD: dBoxD, boxH: dBoxH, slideLen: dBoxD >= 20 ? 21 : 18, matl: dMat, mount });
      }
    }

    if (a.doorCount > 0) {
      const n = a.doorCount;
      const totalDoorW = r3(openW + 2 * ov);
      const eachW = r3((totalDoorW - (n - 1) * gap) / n);
      const doorH = r3(openH + 2 * ov);
      for (let i = 0; i < n; i++) {
        const dx = cx + (boxW - totalDoorW)/2 + i * (eachW + gap) + eachW/2;
        const dy = openBotY + openH/2;
        const ex = n === 2 ? (i === 0 ? -3 : 3) : 0;
        const dName = n > 1 ? ('Door ' + (i === 0 ? 'Left' : 'Right')) : 'Door';
        addPart(dName, 'Doors & drawer fronts', eachW, doorH, FT, frMat, 'door',
          [dx, dy, frontZ], [eachW, doorH, FT], [ex, 0, 10],
          a.doorStyle.toUpperCase() + ' door, ' + fmtFrac(ov) + ' overlay, ' + fmtFrac(gap) + ' gap', { doorStyle: a.doorStyle });

        doorFronts.push({ cab: a.code, item: n > 1 ? ('Door ' + (i === 0 ? 'L' : 'R')) : 'Door', style: a.doorStyle, w: eachW, h: doorH, t: FT, matl: frMat, qty: 1 });
      }
    }

    if (a.doorCount > 0) {
      const hingesPerDoor = a.h > 42 ? 3 : 2;
      hardware.push({ cab: a.code, item: 'Soft-close Euro Hinges (' + fmtFrac(ov) + ' overlay)', qty: a.doorCount * hingesPerDoor, unit: 'pcs', kind: 'hinge' });
      hardware.push({ cab: a.code, item: 'Door Pulls / Knobs', qty: a.doorCount, unit: 'pcs', kind: 'pull' });
      if (a.doorStyle === 'glass') {
        const glassSqFt = r3((openW * openH) / 144);
        hardware.push({ cab: a.code, item: '1/8" Tempered Clear Glass + Retainer Clips', qty: Math.max(1, Math.ceil(glassSqFt * 10)/10), unit: 'sq ft', kind: 'glassSqFt' });
      }
    }
    if (a.drawerCount > 0) {
      const under = st.drawerMount !== 'side';
      hardware.push({ cab: a.code, item: (under ? 'Undermount' : 'Side-mount') + ' Soft-close Drawer Slides (' + fmtFrac(sideClrOf(st)) + ' side clearance)', qty: a.drawerCount, unit: 'pairs', kind: 'slidePair' });
      hardware.push({ cab: a.code, item: 'Drawer Pulls', qty: a.drawerCount, unit: 'pcs', kind: 'pull' });
    }
    if (a.shelves > 0) {
      hardware.push({ cab: a.code, item: '5mm Spoon Shelf Pins', qty: a.shelves * 4, unit: 'pcs', kind: 'shelfPin' });
    }
  }
  function sideClrOf(st) { return st && st.slideClearSide != null ? +st.slideClearSide : 0.5; }

  function generateFurniture(a, parts3d, partsList, hardware) {
    const cx = a.x, cy = a.y, cz = a.z;
    const W = a.w, H = a.h, D = a.d;
    const mat = a.material || 'Walnut';

    function addBoard(name, category, w, l, t, pos, size, explode, joinNote, qty) {
      const key = a.code + ':' + name;
      parts3d.push({
        key, asmId: a.id, cab: a.code, name, category, role: 'furniture', matl: mat,
        pos, size, explode, joinery: a.joinery, joinNote: joinNote || ''
      });
      partsList.push({
        key, asmId: a.id, cab: a.code, name, category,
        w: r3(w), l: r3(l), t: r3(t), matl: mat,
        qty: qty || 1,
        sheetGood: isSheetMaterial(mat),
        grain: 'length',
        joinery: a.joinery,
        joinNote: joinNote || '',
        role: 'furniture'
      });
    }

    if (Array.isArray(a.boards) && a.boards.length) {
      a.boards.forEach((b, idx) => {
        const pos = b.pos || [W/2, H/2, D/2];
        const size = b.size || [b.l || W, b.t || 1, b.w || D];
        addBoard(b.name || ('Board ' + (idx+1)), b.category || 'Box parts', b.w || 4, b.l || 24, b.t || 1,
          [cx + pos[0], cy + pos[1], cz + pos[2]], size, b.explode || [0, idx * 2, 0], b.joineryNote || '', b.qty || 1);
      });
      return;
    }

    const topT = a.subtype === 'bench' ? 1.5 : 1.25;
    const legT = 1.75;
    const overhang = 1.0;
    const legH = r3(H - topT);
    const apronH = 3.25;
    const apronT = 0.75;
    const legInsetX = overhang + legT/2;
    const legInsetZ = overhang + legT/2;
    const longApronL = r3(W - 2*overhang - 2*legT);
    const shortApronL = r3(D - 2*overhang - 2*legT);

    addBoard(a.subtype === 'bench' ? 'Seat Top (Glue-up)' : 'Tabletop (Glue-up)', 'Box parts', D, W, topT,
      [cx + W/2, cy + H - topT/2, cz + D/2], [W, topT, D], [0, 6, 0],
      'Edge-glued solid boards, figure-8 fasteners to aprons', 1);

    const legCoords = [
      ['Front-Left Leg',  cx + legInsetX,     cz + D - legInsetZ, [-4, 0, 3]],
      ['Front-Right Leg', cx + W - legInsetX, cz + D - legInsetZ, [4, 0, 3]],
      ['Rear-Left Leg',   cx + legInsetX,     cz + legInsetZ,     [-4, 0, -3]],
      ['Rear-Right Leg',  cx + W - legInsetX, cz + legInsetZ,     [4, 0, -3]]
    ];
    legCoords.forEach(item => {
      addBoard(item[0], 'Face frames & legs', legT, legH, legT,
        [item[1], cy + legH/2, item[2]], [legT, legH, legT], item[3], joineryLabel(a.joinery) + ' to aprons & stretchers', 1);
    });

    const apronY = cy + legH - apronH/2;
    addBoard('Front Apron', 'Face frames & legs', apronH, longApronL, apronT,
      [cx + W/2, apronY, cz + D - legInsetZ], [longApronL, apronH, apronT], [0, 1.5, 4], joineryLabel(a.joinery), 1);
    addBoard('Rear Apron', 'Face frames & legs', apronH, longApronL, apronT,
      [cx + W/2, apronY, cz + legInsetZ], [longApronL, apronH, apronT], [0, 1.5, -4], joineryLabel(a.joinery), 1);

    addBoard('Left Apron', 'Face frames & legs', apronH, shortApronL, apronT,
      [cx + legInsetX, apronY, cz + D/2], [apronT, apronH, shortApronL], [-4, 1.5, 0], joineryLabel(a.joinery), 1);
    addBoard('Right Apron', 'Face frames & legs', apronH, shortApronL, apronT,
      [cx + W - legInsetX, apronY, cz + D/2], [apronT, apronH, shortApronL], [4, 1.5, 0], joineryLabel(a.joinery), 1);

    if (a.subtype === 'bench' || a.subtype === 'shelf') {
      const shelfY = cy + 4.5;
      addBoard('Lower Side Stretcher L', 'Shelves & stretchers', 1.75, shortApronL, 0.75,
        [cx + legInsetX, shelfY, cz + D/2], [0.75, 1.75, shortApronL], [-3.5, -2, 0], joineryLabel(a.joinery), 1);
      addBoard('Lower Side Stretcher R', 'Shelves & stretchers', 1.75, shortApronL, 0.75,
        [cx + W - legInsetX, shelfY, cz + D/2], [0.75, 1.75, shortApronL], [3.5, -2, 0], joineryLabel(a.joinery), 1);

      const slatCount = 3;
      const slatW = r3((D - 2*overhang - 2) / slatCount - 0.5);
      for (let i = 0; i < slatCount; i++) {
        const sz = cz + overhang + 1.2 + slatW/2 + i * (slatW + 0.5);
        addBoard('Lower Shelf Slat ' + (i+1), 'Shelves & stretchers', slatW, longApronL, 0.75,
          [cx + W/2, shelfY + 0.5, sz], [longApronL, 0.75, slatW], [0, -3, (i-1)*2], 'Screwed/doweled to lower stretchers', 1);
      }
    }

    hardware.push({ cab: a.code, item: 'Figure-8 Tabletop Fasteners + Screws', qty: 6, unit: 'pcs', kind: 'consumables' });
    hardware.push({ cab: a.code, item: '3/8" Fluted Hardwood Dowels', qty: 24, unit: 'pcs', kind: 'consumables' });
  }

  function finishSummary(job, assemblies, partsList, parts3d) {
    const Fit = window.ArperoJobsFit;
    const rows = [];
    let areaSqIn = 0;
    parts3d.forEach(p => {
      const s = p.size.slice().sort((a, b) => b - a);
      areaSqIn += 2 * s[0] * s[1] + 2 * s[0] * s[2] * 0.25;
    });
    const sqft = Math.round(areaSqIn / 144 * 1.15 * 10) / 10; // +15% edges/waste
    const labels = {};
    assemblies.forEach(a => {
      if (a.kind === 'filler') return;
      const s = Fit.resolveStyle(job, a);
      const desc = c => c ? ((c.type === 'paint' ? 'Paint: ' : 'Stain: ') + (c.name || c.hex)) : 'Natural';
      const key = a.code;
      labels[key] = { box: s.boxMaterial, faceFrame: s.faceFrameMaterial, fronts: s.frontMaterial, interior: desc(s.interior), exterior: desc(s.exterior), doors: desc(s.doors), product: s.finishProduct };
      rows.push({ code: a.code, name: a.name, info: labels[key] });
    });
    const fp = (job.pricing && job.pricing.finish) || {};
    const coverage = +fp.coverage || 100; // sq ft per quart per coat
    const coats = +fp.coats || 2;
    const priceQt = fp.pricePerQt != null ? +fp.pricePerQt : 25;
    const quarts = Math.max(sqft > 0 ? 1 : 0, Math.ceil((sqft * coats) / coverage));
    const product = (job.finish && job.finish.product) || '';
    return { rows, sqft, coverage, coats, priceQt, quarts, cost: quarts * priceQt, product };
  }

  function generate(job) {
    const Fit = window.ArperoJobsFit;
    const st = Fit ? Fit.shopSettings(job) : {};
    const assemblies = resolveAssemblies(job);
    assemblies.forEach(a => { a._job = job; if (Fit) { const s = Fit.resolveStyle(job, a); if (a.kind === 'furniture') a.material = (a.materials && a.materials.fronts) || (job.materials && job.materials.fronts) || a.material; } });
    const plan = Fit ? Fit.applyFit(job, assemblies, st) : { targets: {}, warnings: [] };
    const parts3d = [];
    const partsList = [];
    const hardware = [];
    const doorFronts = [];
    const drawerOrders = [];

    assemblies.forEach(a => {
      if (a.kind === 'filler') {
        const fm = a.material || 'Hard Maple';
        parts3d.push({ key: a.code + ':Filler', asmId: a.id, cab: a.code, name: a.name, category: 'Face frames & legs', role: 'filler', matl: fm, pos: [a.x + a.w / 2, a.h / 2, a.d / 2 + 0], size: [a.w, a.h, a.d], explode: [0, 0, 0], joinery: '', joinNote: 'Scribe to wall' });
        partsList.push({ key: a.code + ':Filler', asmId: a.id, cab: a.code, name: a.name, category: 'Face frames & legs', w: r3(a.w), l: r3(a.h), t: 0.75, matl: fm, qty: 1, sheetGood: false, grain: 'length', joinery: '', joinNote: 'Scribe to wall', role: 'filler' });
      }
      else if (a.kind === 'furniture') generateFurniture(a, parts3d, partsList, hardware);
      else generateCabinet(a, parts3d, partsList, hardware, doorFronts, drawerOrders, st);
    });

    const sheetParts = partsList.filter(p => p.sheetGood);
    const lumberParts = partsList.filter(p => !p.sheetGood);

    const lumberByMat = {};
    lumberParts.forEach(p => {
      const bf = ((p.w * p.l * p.t * p.qty) / 144) * 1.25;
      lumberByMat[p.matl] = (lumberByMat[p.matl] || 0) + bf;
    });

    let nesting = null;
    if (window.ArperoJobsNesting) {
      nesting = window.ArperoJobsNesting.nestJobParts(sheetParts, {
        kerf: (job.cutSettings && job.cutSettings.kerf) || 0.125,
        lockGrain: job.cutSettings ? job.cutSettings.lockGrain !== false : true
      });
    }

    const hwAgg = {};
    hardware.forEach(h => {
      const k = h.item + '|' + h.unit + '|' + h.kind;
      if (!hwAgg[k]) hwAgg[k] = { item: h.item, unit: h.unit, kind: h.kind, qty: 0, cabs: [] };
      hwAgg[k].qty = r3(hwAgg[k].qty + h.qty);
      if (!hwAgg[k].cabs.includes(h.cab)) hwAgg[k].cabs.push(h.cab);
    });
    const hardwareAgg = Object.values(hwAgg);

    const defP = (window.ArperoJobsData && window.ArperoJobsData.DEFAULT_PRICING) || {
      sheetPrices: {}, lumberPrices: {}, hardwareUnitPrices: {}, laborRate: 55, estHours: 8, markupPct: 35
    };
    const pr = Object.assign({}, defP, job.pricing || {});
    pr.sheetPrices = Object.assign({}, defP.sheetPrices, (job.pricing && job.pricing.sheetPrices) || {});
    pr.lumberPrices = Object.assign({}, defP.lumberPrices, (job.pricing && job.pricing.lumberPrices) || {});
    pr.hardwareUnitPrices = Object.assign({}, defP.hardwareUnitPrices, (job.pricing && job.pricing.hardwareUnitPrices) || {});

    const sheetLines = [];
    let sheetsCost = 0;
    if (nesting && nesting.groups) {
      nesting.groups.forEach(g => {
        const unit = +(pr.sheetPrices[g.material] != null ? pr.sheetPrices[g.material] : (/1\/4/.test(g.material) ? 28 : /1\/2/.test(g.material) ? 54 : 68));
        const sub = g.sheets.length * unit;
        sheetsCost += sub;
        sheetLines.push({ material: g.material, qty: g.sheets.length, unitPrice: unit, total: sub });
      });
    }

    const lumberLines = [];
    let lumberCost = 0;
    Object.keys(lumberByMat).forEach(mat => {
      const bf = Math.ceil(lumberByMat[mat] * 2) / 2;
      const unit = +(pr.lumberPrices[mat] != null ? pr.lumberPrices[mat] : 8.5);
      const sub = bf * unit;
      lumberCost += sub;
      lumberLines.push({ material: mat, bf, unitPrice: unit, total: sub });
    });

    let hardwareCost = 0;
    const hardwareLines = [];
    let consumablesAdded = false;
    hardwareAgg.forEach(h => {
      if (h.kind === 'consumables') {
        if (!consumablesAdded) {
          const u = +(pr.hardwareUnitPrices.consumables != null ? pr.hardwareUnitPrices.consumables : 25);
          hardwareCost += u;
          hardwareLines.push({ item: 'Fasteners, Glue, Dowels & Finish', qty: 1, unit: 'lot', unitPrice: u, total: u });
          consumablesAdded = true;
        }
        return;
      }
      const u = +(pr.hardwareUnitPrices[h.kind] != null ? pr.hardwareUnitPrices[h.kind] : 5);
      const sub = h.qty * u;
      hardwareCost += sub;
      hardwareLines.push({ item: h.item, qty: h.qty, unit: h.unit, unitPrice: u, total: sub });
    });
    if (!consumablesAdded) {
      const u = +(pr.hardwareUnitPrices.consumables != null ? pr.hardwareUnitPrices.consumables : 25);
      hardwareCost += u;
      hardwareLines.push({ item: 'Pocket Screws, Glue & Finish', qty: 1, unit: 'lot', unitPrice: u, total: u });
    }

    const _fi = Fit ? finishSummary(job, assemblies, partsList, parts3d) : null;
    const finishCost = _fi ? _fi.cost : 0;
    const materialsTotal = sheetsCost + lumberCost + hardwareCost + finishCost;
    const laborTotal = (+pr.estHours || 0) * (+pr.laborRate || 55);
    const baseCost = materialsTotal + laborTotal;
    const suggestedPrice = Math.round((baseCost * (1 + (+pr.markupPct || 0) / 100)) / 5) * 5;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    assemblies.forEach(a => {
      minX = Math.min(minX, a.x); maxX = Math.max(maxX, a.x + a.w);
      minY = Math.min(minY, a.y); maxY = Math.max(maxY, a.y + a.h);
      minZ = Math.min(minZ, a.z); maxZ = Math.max(maxZ, a.z + a.d);
    });
    if (!isFinite(minX)) { minX = 0; maxX = 36; minY = 0; maxY = 36; minZ = 0; maxZ = 24; }

    if (Fit) assemblies.forEach(a => { if (!a._style) a._style = Fit.resolveStyle(job, a); });
    let fit = null, spaceBox = null;
    if (Fit) {
      fit = Fit.fitCheck(job, assemblies, parts3d, plan, st);
      fit.warnings = plan.warnings;
      fit.targets = plan.targets;
      if (plan.jobSpace) {
        const bb = Fit.measureAssembled(parts3d);
        const sp = plan.jobSpace;
        if (bb) {
          const sw = sp.w || bb.w, sd = sp.d || bb.d, sh = sp.h || bb.h;
          const x0 = bb.minX - (sw - bb.w) / 2;
          spaceBox = { x: x0, y: Math.min(0, bb.minY), z: bb.minZ, w: sw, h: sh, d: sd, status: fit.status };
        }
      }
    }
    const finishInfo = Fit ? finishSummary(job, assemblies, partsList, parts3d) : null;

    return {
      assemblies,
      parts3d,
      fit, spaceBox, shop: st, finishInfo,
      partsList,
      hardware: hardwareAgg,
      doorFronts,
      drawerOrders,
      nesting,
      bounds: { minX, maxX, minY, maxY, minZ, maxZ, w: maxX - minX, h: maxY - minY, d: maxZ - minZ },
      pricing: {
        sheetLines, lumberLines, hardwareLines,
        sheetsCost, lumberCost, hardwareCost, finishCost,
        materialsTotal, laborTotal, baseCost, suggestedPrice,
        estHours: +pr.estHours || 0,
        laborRate: +pr.laborRate || 55,
        markupPct: +pr.markupPct || 0
      }
    };
  }

  window.ArperoJobsEngine = {
    generate,
    fmtFrac,
    joineryLabel
  };
})();
