// Arpero Shop — Technical 2D Shop Drawings (SVG: Plan, Elevations, Sections, Part Drawings)
(function(){
  function F(v) {
    return window.ArperoJobsEngine ? window.ArperoJobsEngine.fmtFrac(v) : (Number(v).toFixed(2) + '"');
  }
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function r2(n) { return Math.round(n * 100) / 100; }

  function dimH(x1, x2, y, label, tickDir) {
    const td = tickDir || 1;
    const mid = r2((x1 + x2) / 2);
    const w = Math.max(38, label.length * 6.8 + 10);
    return '' +
      '<line x1="' + r2(x1) + '" y1="' + r2(y) + '" x2="' + r2(x2) + '" y2="' + r2(y) + '" stroke="#111" stroke-width="1"/>' +
      '<line x1="' + r2(x1) + '" y1="' + r2(y - 5*td) + '" x2="' + r2(x1) + '" y2="' + r2(y + 5*td) + '" stroke="#111" stroke-width="1"/>' +
      '<line x1="' + r2(x2) + '" y1="' + r2(y - 5*td) + '" x2="' + r2(x2) + '" y2="' + r2(y + 5*td) + '" stroke="#111" stroke-width="1"/>' +
      '<rect x="' + r2(mid - w/2) + '" y="' + r2(y - 8) + '" width="' + r2(w) + '" height="16" fill="#fff"/>' +
      '<text x="' + mid + '" y="' + r2(y + 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#111">' + esc(label) + '</text>';
  }

  function dimV(x, y1, y2, label) {
    const mid = r2((y1 + y2) / 2);
    return '' +
      '<line x1="' + r2(x) + '" y1="' + r2(y1) + '" x2="' + r2(x) + '" y2="' + r2(y2) + '" stroke="#111" stroke-width="1"/>' +
      '<line x1="' + r2(x - 5) + '" y1="' + r2(y1) + '" x2="' + r2(x + 5) + '" y2="' + r2(y1) + '" stroke="#111" stroke-width="1"/>' +
      '<line x1="' + r2(x - 5) + '" y1="' + r2(y2) + '" x2="' + r2(x + 5) + '" y2="' + r2(y2) + '" stroke="#111" stroke-width="1"/>' +
      '<text x="' + r2(x - 4) + '" y="' + mid + '" text-anchor="middle" font-size="11" font-weight="700" fill="#111" transform="rotate(-90 ' + r2(x - 4) + ' ' + mid + ')">' + esc(label) + '</text>';
  }

  // 1. PLAN VIEW (Top)
  function renderPlanSVG(job, data) {
    const b = data.bounds;
    const padL = 62, padR = 40, padT = 56, padB = 56;
    const drawW = 580;
    const scale = Math.min(10, Math.max(4, drawW / Math.max(24, b.w)));
    const svgW = Math.round(padL + b.w * scale + padR);
    const svgH = Math.round(padT + Math.max(24, b.d) * scale + padB);

    const sx = x => r2(padL + (x - b.minX) * scale);
    const sz = z => r2(padT + (z - b.minZ) * scale);

    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" style="background:#fff;font-family:-apple-system,system-ui,sans-serif">';
    // Wall line at z = minZ
    s += '<line x1="' + (padL - 20) + '" y1="' + padT + '" x2="' + (svgW - padR + 14) + '" y2="' + padT + '" stroke="#111" stroke-width="3"/>';
    s += '<text x="' + (padL - 16) + '" y="' + (padT - 8) + '" font-size="10" font-weight="700" fill="#555">WALL LINE</text>';

    // Draw base & furniture first, then uppers dashed on top
    const lowers = data.assemblies.filter(a => a.subtype !== 'upper');
    const uppers = data.assemblies.filter(a => a.subtype === 'upper');

    lowers.forEach(a => {
      const rx = sx(a.x), ry = sz(a.z), rw = r2(a.w * scale), rd = r2(a.d * scale);
      s += '<rect x="' + rx + '" y="' + ry + '" width="' + rw + '" height="' + rd + '" fill="#fafafa" stroke="#111" stroke-width="2"/>';
      if (a.faceFrame) {
        const fft = r2(a.faceFrameThickness * scale);
        s += '<line x1="' + rx + '" y1="' + r2(ry + rd - fft) + '" x2="' + r2(rx + rw) + '" y2="' + r2(ry + rd - fft) + '" stroke="#555" stroke-width="1"/>';
      }
      // Door swing indicator
      if (a.doorCount > 0) {
        const dw = rw / a.doorCount;
        for (let i = 0; i < a.doorCount; i++) {
          const hx = i === 0 ? rx : (rx + rw);
          const dir = i === 0 ? 1 : -1;
          const arcR = Math.min(dw * 0.7, 24);
          s += '<path d="M ' + r2(hx) + ' ' + r2(ry + rd) + ' L ' + r2(hx) + ' ' + r2(ry + rd + arcR) + ' A ' + r2(arcR) + ' ' + r2(arcR) + ' 0 0 ' + (dir > 0 ? 0 : 1) + ' ' + r2(hx + dir * arcR) + ' ' + r2(ry + rd) + '" fill="none" stroke="#888" stroke-width="1" stroke-dasharray="3 2"/>';
        }
      }
      s += '<text x="' + r2(rx + rw/2) + '" y="' + r2(ry + rd/2 - 2) + '" text-anchor="middle" font-size="12" font-weight="800" fill="#111">' + esc(a.code) + '</text>';
      s += '<text x="' + r2(rx + rw/2) + '" y="' + r2(ry + rd/2 + 12) + '" text-anchor="middle" font-size="10" fill="#444">' + esc(F(a.w) + ' × ' + F(a.d)) + '</text>';
      // Individual width dim below
      s += dimH(rx, rx + rw, padT + b.d * scale + 28, F(a.w));
    });

    uppers.forEach(a => {
      const rx = sx(a.x), ry = sz(a.z), rw = r2(a.w * scale), rd = r2(a.d * scale);
      s += '<rect x="' + rx + '" y="' + ry + '" width="' + rw + '" height="' + rd + '" fill="rgba(201,138,60,0.08)" stroke="#111" stroke-width="1.6" stroke-dasharray="6 3"/>';
      s += '<text x="' + r2(rx + rw/2) + '" y="' + r2(ry + rd/2 + 4) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#333">' + esc(a.code + ' (UPPER ' + F(a.d) + ' D)') + '</text>';
    });

    // Overall width dim at top & depth dim at left
    s += dimH(sx(b.minX), sx(b.maxX), 24, 'OVERALL ' + F(b.w));
    s += dimV(26, sz(b.minZ), sz(b.maxZ), F(b.d));

    s += '</svg>';
    return s;
  }

  // 2. FRONT ELEVATION
  function renderFrontElevationSVG(job, data) {
    const b = data.bounds;
    const padL = 66, padR = 52, padT = 44, padB = 52;
    const scale = Math.min(8, Math.max(4, 540 / Math.max(30, b.w)));
    const totalH = Math.max(24, b.maxY);
    const svgW = Math.round(padL + b.w * scale + padR);
    const svgH = Math.round(padT + totalH * scale + padB);

    const sx = x => r2(padL + (x - b.minX) * scale);
    const sy = y => r2(padT + (totalH - y) * scale);

    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" style="background:#fff;font-family:-apple-system,system-ui,sans-serif">';

    // Floor line
    const floorY = sy(0);
    s += '<line x1="' + (padL - 22) + '" y1="' + floorY + '" x2="' + (svgW - padR + 18) + '" y2="' + floorY + '" stroke="#111" stroke-width="2.5"/>';
    s += '<text x="' + (padL - 20) + '" y="' + (floorY + 14) + '" font-size="10" font-weight="700" fill="#555">FLOOR (0&quot; AFF)</text>';

    data.assemblies.forEach(a => {
      const rx = sx(a.x), topY = sy(a.y + a.h), rw = r2(a.w * scale), rh = r2(a.h * scale);
      if (a.kind === 'furniture') {
        // Draw furniture front silhouette from parts3d
        const pts = data.parts3d.filter(p => p.asmId === a.id);
        pts.forEach(p => {
          const px = sx(p.pos[0] - p.size[0]/2);
          const py = sy(p.pos[1] + p.size[1]/2);
          const pw = r2(p.size[0] * scale);
          const ph = r2(p.size[1] * scale);
          s += '<rect x="' + px + '" y="' + py + '" width="' + pw + '" height="' + ph + '" fill="#f5efe6" stroke="#111" stroke-width="1.6"/>';
        });
        s += '<text x="' + r2(rx + rw/2) + '" y="' + r2(topY - 8) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#111">' + esc(a.code + ' · ' + a.name) + '</text>';
        s += dimH(rx, rx + rw, floorY + 26, F(a.w));
        return;
      }

      // Cabinet outer body
      s += '<rect x="' + rx + '" y="' + topY + '" width="' + rw + '" height="' + rh + '" fill="#fff" stroke="#111" stroke-width="2"/>';

      // Toe kick
      if (a.toeKick && a.toeKickH > 0) {
        const tkY = sy(a.y + a.toeKickH);
        const tkH = r2(a.toeKickH * scale);
        s += '<rect x="' + rx + '" y="' + tkY + '" width="' + rw + '" height="' + tkH + '" fill="#e8e8e8" stroke="#111" stroke-width="1.4"/>';
      }

      // Face frame inner opening
      const ffW = a.faceFrame ? a.faceFrameWidth * scale : a.boxThickness * scale;
      const bodyBotY = sy(a.y + (a.toeKick ? a.toeKickH : 0));
      s += '<rect x="' + r2(rx + ffW) + '" y="' + r2(topY + ffW) + '" width="' + r2(rw - 2*ffW) + '" height="' + r2(bodyBotY - topY - 2*ffW) + '" fill="none" stroke="#888" stroke-width="1"/>';

      // Doors & drawer fronts from parts3d
      const fronts = data.parts3d.filter(p => p.asmId === a.id && (p.role === 'door' || p.role === 'drawer_front'));
      fronts.forEach((p, idx) => {
        const fx = sx(p.pos[0] - p.size[0]/2);
        const fy = sy(p.pos[1] + p.size[1]/2);
        const fw = r2(p.size[0] * scale);
        const fh = r2(p.size[1] * scale);
        s += '<rect x="' + fx + '" y="' + fy + '" width="' + fw + '" height="' + fh + '" fill="#fff" stroke="#111" stroke-width="1.6"/>';
        const st = p.doorStyle || a.doorStyle;
        if (st === 'shaker' || st === 'glass') {
          const inset = Math.min(fw * 0.2, fh * 0.2, 2.25 * scale);
          const fill = st === 'glass' ? '#e8f4fa' : '#f9f9f9';
          s += '<rect x="' + r2(fx + inset) + '" y="' + r2(fy + inset) + '" width="' + r2(fw - 2*inset) + '" height="' + r2(fh - 2*inset) + '" fill="' + fill + '" stroke="#333" stroke-width="1"/>';
          if (st === 'glass') {
            s += '<line x1="' + r2(fx + inset + 6) + '" y1="' + r2(fy + inset + 16) + '" x2="' + r2(fx + inset + 16) + '" y2="' + r2(fy + inset + 6) + '" stroke="#6aa0c0" stroke-width="1.2"/>';
            s += '<line x1="' + r2(fx + inset + 10) + '" y1="' + r2(fy + inset + 24) + '" x2="' + r2(fx + inset + 24) + '" y2="' + r2(fy + inset + 10) + '" stroke="#6aa0c0" stroke-width="1.2"/>';
          }
        }
        // Pull handle
        if (p.role === 'drawer_front') {
          s += '<line x1="' + r2(fx + fw/2 - 10) + '" y1="' + r2(fy + fh/2) + '" x2="' + r2(fx + fw/2 + 10) + '" y2="' + r2(fy + fh/2) + '" stroke="#111" stroke-width="2.5" stroke-linecap="round"/>';
        } else {
          const isLeft = p.name.indexOf('Left') >= 0 || (a.doorCount === 1);
          const hx = isLeft ? (fx + fw - 8) : (fx + 8);
          const hy = a.subtype === 'upper' ? (fy + fh - 18) : (fy + 18);
          s += '<line x1="' + r2(hx) + '" y1="' + r2(hy - 9) + '" x2="' + r2(hx) + '" y2="' + r2(hy + 9) + '" stroke="#111" stroke-width="2.5" stroke-linecap="round"/>';
          // Hinge swing dashed triangle
          const hingeX = isLeft ? fx : (fx + fw);
          const oppX = isLeft ? (fx + fw) : fx;
          s += '<polyline points="' + r2(hingeX) + ',' + r2(fy) + ' ' + r2(oppX) + ',' + r2(fy + fh/2) + ' ' + r2(hingeX) + ',' + r2(fy + fh) + '" fill="none" stroke="#999" stroke-width="0.9" stroke-dasharray="4 3"/>';
        }
      });

      s += '<text x="' + r2(rx + rw/2) + '" y="' + r2(topY + rh/2 + 4) + '" text-anchor="middle" font-size="13" font-weight="800" fill="rgba(17,17,17,0.75)">' + esc(a.code) + '</text>';
      if (a.subtype !== 'upper') {
        s += dimH(rx, rx + rw, floorY + 26, F(a.w));
      } else {
        s += dimH(rx, rx + rw, topY - 14, a.code + ' ' + F(a.w));
      }
    });

    // Overall width and height dimensions
    s += dimH(sx(b.minX), sx(b.maxX), 18, 'OVERALL ' + F(b.w));
    s += dimV(26, sy(totalH), sy(0), F(totalH));

    // If both base and upper exist, show base height & upper height on right
    const baseA = data.assemblies.find(a => a.kind === 'cabinet' && a.subtype !== 'upper');
    const upA = data.assemblies.find(a => a.kind === 'cabinet' && a.subtype === 'upper');
    const rxDim = svgW - 22;
    if (baseA) s += dimV(rxDim, sy(baseA.y + baseA.h), sy(0), F(baseA.h));
    if (upA) s += dimV(rxDim, sy(upA.y + upA.h), sy(upA.y), F(upA.h));
    if (baseA && upA && upA.y > baseA.y + baseA.h) {
      s += dimV(rxDim, sy(upA.y), sy(baseA.y + baseA.h), F(upA.y - (baseA.y + baseA.h)));
    }

    s += '</svg>';
    return s;
  }

  // 3. SIDE ELEVATION
  function renderSideElevationSVG(job, data) {
    const b = data.bounds;
    const padL = 64, padR = 46, padT = 36, padB = 46;
    const totalH = Math.max(24, b.maxY);
    const scale = Math.min(7.5, Math.max(3.5, 220 / Math.max(24, b.d)));
    const svgW = Math.round(padL + Math.max(24, b.d) * scale + padR);
    const svgH = Math.round(padT + totalH * scale + padB);
    const sz = z => r2(padL + z * scale);
    const sy = y => r2(padT + (totalH - y) * scale);

    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" style="background:#fff;font-family:-apple-system,system-ui,sans-serif">';
    s += '<line x1="' + padL + '" y1="' + (padT - 10) + '" x2="' + padL + '" y2="' + (sy(0) + 10) + '" stroke="#111" stroke-width="3"/>';
    s += '<line x1="' + (padL - 12) + '" y1="' + sy(0) + '" x2="' + (svgW - 16) + '" y2="' + sy(0) + '" stroke="#111" stroke-width="2"/>';

    const drawn = {};
    data.assemblies.forEach(a => {
      const sig = a.kind + '|' + a.subtype + '|' + a.y + '|' + a.h + '|' + a.d;
      if (drawn[sig]) return;
      drawn[sig] = true;
      const x0 = sz(0), y0 = sy(a.y + a.h), dw = r2(a.d * scale), dh = r2(a.h * scale);
      if (a.toeKick && a.toeKickH > 0) {
        const tkY = sy(a.y + a.toeKickH);
        const tkX = sz(a.d - a.toeKickD);
        s += '<polygon points="' + x0 + ',' + y0 + ' ' + r2(x0 + dw) + ',' + y0 + ' ' + r2(x0 + dw) + ',' + tkY + ' ' + tkX + ',' + tkY + ' ' + tkX + ',' + sy(a.y) + ' ' + x0 + ',' + sy(a.y) + '" fill="#f7f5f0" stroke="#111" stroke-width="2"/>';
      } else {
        s += '<rect x="' + x0 + '" y="' + y0 + '" width="' + dw + '" height="' + dh + '" fill="#f7f5f0" stroke="#111" stroke-width="2"/>';
      }
      s += '<text x="' + r2(x0 + dw/2) + '" y="' + r2(y0 + dh/2 + 4) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#111">' + esc(a.subtype === 'upper' ? 'UPPER' : (a.kind === 'furniture' ? a.code : 'BASE')) + '</text>';
      s += dimH(x0, x0 + dw, a.subtype === 'upper' ? (y0 - 14) : (sy(0) + 24), F(a.d));
    });

    s += dimV(26, sy(totalH), sy(0), F(totalH));
    s += '</svg>';
    return s;
  }

  // 4. DOOR / DRAWER FRONT PROFILE SECTIONS (Shaker, Slab, Glass)
  function renderDoorProfileSectionsSVG() {
    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 230" style="background:#fff;font-family:-apple-system,system-ui,sans-serif">';

    // Shaker Profile
    s += '<text x="110" y="22" text-anchor="middle" font-size="13" font-weight="800" fill="#111">SHAKER PROFILE</text>';
    // Rail left + center 1/4" panel in 3/8" dado + rail right
    s += '<rect x="24" y="50" width="56" height="44" fill="#efe4d4" stroke="#111" stroke-width="2"/>';
    s += '<rect x="140" y="50" width="56" height="44" fill="#efe4d4" stroke="#111" stroke-width="2"/>';
    s += '<rect x="66" y="65" width="88" height="14" fill="#fff" stroke="#111" stroke-width="1.6"/>';
    s += dimH(24, 80, 114, '2-1/4"');
    s += dimV(14, 50, 94, '3/4"');
    s += '<text x="110" y="148" text-anchor="middle" font-size="10.5" fill="#444">1/4&quot; center panel in 3/8&quot; deep dado</text>';
    s += '<text x="110" y="164" text-anchor="middle" font-size="10.5" fill="#444">3/4&quot; × 2-1/4&quot; solid stiles &amp; rails</text>';
    s += '<text x="110" y="180" text-anchor="middle" font-size="10.5" fill="#444">1/8&quot; eased edges, 1/2&quot; overlay</text>';

    // Divider
    s += '<line x1="226" y1="16" x2="226" y2="210" stroke="#ddd" stroke-width="1"/>';

    // Slab Profile
    s += '<text x="340" y="22" text-anchor="middle" font-size="13" font-weight="800" fill="#111">SLAB PROFILE</text>';
    s += '<rect x="256" y="50" width="168" height="44" rx="3" fill="#efe4d4" stroke="#111" stroke-width="2"/>';
    s += '<line x1="262" y1="50" x2="262" y2="94" stroke="#888" stroke-width="1" stroke-dasharray="3 2"/>';
    s += '<line x1="418" y1="50" x2="418" y2="94" stroke="#888" stroke-width="1" stroke-dasharray="3 2"/>';
    s += dimH(256, 424, 114, 'FULL WIDTH');
    s += dimV(246, 50, 94, '3/4"');
    s += '<text x="340" y="148" text-anchor="middle" font-size="10.5" fill="#444">3/4&quot; solid glue-up or edge-banded ply</text>';
    s += '<text x="340" y="164" text-anchor="middle" font-size="10.5" fill="#444">1/16&quot; chamfer or 1/8&quot; roundover</text>';
    s += '<text x="340" y="180" text-anchor="middle" font-size="10.5" fill="#444">Clean modern flush face</text>';

    // Divider
    s += '<line x1="454" y1="16" x2="454" y2="210" stroke="#ddd" stroke-width="1"/>';

    // Glass Door Profile
    s += '<text x="568" y="22" text-anchor="middle" font-size="13" font-weight="800" fill="#111">GLASS SHAKER</text>';
    s += '<path d="M 480 50 L 536 50 L 536 74 L 520 74 L 520 94 L 480 94 Z" fill="#efe4d4" stroke="#111" stroke-width="2"/>';
    s += '<path d="M 600 50 L 656 50 L 656 94 L 616 94 L 616 74 L 600 74 Z" fill="#efe4d4" stroke="#111" stroke-width="2"/>';
    s += '<rect x="522" y="75" width="92" height="7" fill="#bfe3f7" stroke="#226688" stroke-width="1.2"/>';
    s += '<rect x="522" y="83" width="12" height="10" fill="#c98a3c" stroke="#111" stroke-width="1"/>';
    s += '<rect x="602" y="83" width="12" height="10" fill="#c98a3c" stroke="#111" stroke-width="1"/>';
    s += dimH(480, 536, 114, '2-1/4"');
    s += dimV(470, 50, 94, '3/4"');
    s += '<text x="568" y="148" text-anchor="middle" font-size="10.5" fill="#444">1/8&quot; tempered glass in 3/8&quot;×3/8&quot; rabbet</text>';
    s += '<text x="568" y="164" text-anchor="middle" font-size="10.5" fill="#444">Silicone bead + retainer clips (back)</text>';
    s += '<text x="568" y="180" text-anchor="middle" font-size="10.5" fill="#444">Open sightline, Euro cup hinges</text>';

    s += '</svg>';
    return s;
  }

  // 5. CABINET / ASSEMBLY VERTICAL CROSS-SECTION
  function renderCabinetSectionSVG(a) {
    const padL = 62, padR = 210, padT = 34, padB = 42;
    const scale = Math.min(8.5, Math.max(4.5, 220 / Math.max(18, a.h)));
    const boxW = Math.round(a.d * scale);
    const boxH = Math.round(a.h * scale);
    const svgW = padL + Math.max(150, boxW) + padR;
    const svgH = Math.max(240, padT + boxH + padB);

    const sx = z => r2(padL + z * scale);
    const sy = y => r2(padT + (a.h - y) * scale);

    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" style="background:#fff;font-family:-apple-system,system-ui,sans-serif">';

    if (a.kind === 'furniture') {
      const topT = a.subtype === 'bench' ? 1.5 : 1.25;
      s += '<rect x="' + sx(0) + '" y="' + sy(a.h) + '" width="' + r2(a.d*scale) + '" height="' + r2(topT*scale) + '" fill="#d9c3a5" stroke="#111" stroke-width="2"/>';
      s += '<rect x="' + sx(1) + '" y="' + sy(a.h - topT) + '" width="' + r2(1.75*scale) + '" height="' + r2((a.h - topT)*scale) + '" fill="#efe4d4" stroke="#111" stroke-width="1.6"/>';
      s += '<rect x="' + sx(a.d - 2.75) + '" y="' + sy(a.h - topT) + '" width="' + r2(1.75*scale) + '" height="' + r2((a.h - topT)*scale) + '" fill="#efe4d4" stroke="#111" stroke-width="1.6"/>';
      s += '<rect x="' + sx(2.75) + '" y="' + sy(a.h - topT) + '" width="' + r2((a.d - 5.5)*scale) + '" height="' + r2(3.25*scale) + '" fill="#f5efe6" stroke="#111" stroke-width="1.4"/>';
      if (a.subtype === 'bench') {
        s += '<rect x="' + sx(2.75) + '" y="' + sy(5.25) + '" width="' + r2((a.d - 5.5)*scale) + '" height="' + r2(0.75*scale) + '" fill="#d9c3a5" stroke="#111" stroke-width="1.4"/>';
      }
      s += dimV(26, sy(a.h), sy(0), F(a.h));
      s += dimH(sx(0), sx(a.d), sy(0) + 24, F(a.d));
    } else {
      const T = a.boxThickness, BT = a.backThickness, ffT = a.faceFrame ? a.faceFrameThickness : 0;
      const boxD = a.d - ffT;
      const tkH = a.toeKick ? a.toeKickH : 0;
      const tkD = a.toeKick ? a.toeKickD : 0;

      // Side panel outline
      s += '<rect x="' + sx(0) + '" y="' + sy(a.h) + '" width="' + r2(boxD*scale) + '" height="' + r2(a.h*scale) + '" fill="#faf8f5" stroke="#111" stroke-width="1.4"/>';
      // 1/4" Back panel
      s += '<rect x="' + sx(0) + '" y="' + sy(a.h) + '" width="' + Math.max(3, r2(BT*scale)) + '" height="' + r2((a.h - tkH)*scale) + '" fill="#bbb" stroke="#111" stroke-width="1.2"/>';
      // Bottom panel
      s += '<rect x="' + sx(BT) + '" y="' + sy(tkH + T) + '" width="' + r2((boxD - BT)*scale) + '" height="' + r2(T*scale) + '" fill="#d9c3a5" stroke="#111" stroke-width="1.6"/>';
      // Top / stretchers
      if (a.subtype === 'upper' || a.subtype === 'tall') {
        s += '<rect x="' + sx(BT) + '" y="' + sy(a.h) + '" width="' + r2((boxD - BT)*scale) + '" height="' + r2(T*scale) + '" fill="#d9c3a5" stroke="#111" stroke-width="1.6"/>';
      } else {
        s += '<rect x="' + sx(BT) + '" y="' + sy(a.h) + '" width="' + r2(4*scale) + '" height="' + r2(T*scale) + '" fill="#d9c3a5" stroke="#111" stroke-width="1.5"/>';
        s += '<rect x="' + sx(boxD - 4) + '" y="' + sy(a.h) + '" width="' + r2(4*scale) + '" height="' + r2(T*scale) + '" fill="#d9c3a5" stroke="#111" stroke-width="1.5"/>';
      }
      // Nailer strip
      s += '<rect x="' + sx(BT) + '" y="' + sy(a.h - T) + '" width="' + r2(T*scale) + '" height="' + r2(3.5*scale) + '" fill="#c98a3c" stroke="#111" stroke-width="1.2"/>';

      // Toe kick recess
      if (tkH > 0) {
        s += '<rect x="' + sx(boxD - tkD) + '" y="' + sy(tkH) + '" width="' + r2((tkD + ffT + 1)*scale) + '" height="' + r2((tkH + 1)*scale) + '" fill="#fff" stroke="none"/>';
        s += '<rect x="' + sx(boxD - tkD - T) + '" y="' + sy(tkH) + '" width="' + r2(T*scale) + '" height="' + r2(tkH*scale) + '" fill="#d9c3a5" stroke="#111" stroke-width="1.5"/>';
      }

      // Shelves + shelf pin holes
      const usableH = a.h - tkH - 2*T;
      for (let i = 0; i < a.shelves; i++) {
        const yS = tkH + T + (usableH * (i + 1)) / (a.shelves + 1);
        s += '<rect x="' + sx(BT) + '" y="' + sy(yS + T/2) + '" width="' + r2((boxD - BT - 1.25)*scale) + '" height="' + r2(T*scale) + '" fill="#e5d3b7" stroke="#111" stroke-width="1.4"/>';
      }

      // Drawer boxes
      if (a.drawerCount > 0) {
        const dD = Math.min(21, boxD - 2.5);
        for (let i = 0; i < a.drawerCount; i++) {
          const yD = tkH + T + (usableH * (i + 0.5)) / a.drawerCount;
          s += '<rect x="' + sx(boxD - dD - 0.5) + '" y="' + sy(yD + 2.5) + '" width="' + r2(dD*scale) + '" height="' + r2(5*scale) + '" fill="rgba(201,138,60,0.22)" stroke="#7a4414" stroke-width="1.3" stroke-dasharray="4 2"/>';
        }
      }

      // Face frame
      if (a.faceFrame) {
        s += '<rect x="' + sx(boxD) + '" y="' + sy(a.h) + '" width="' + r2(ffT*scale) + '" height="' + r2((a.h - tkH)*scale) + '" fill="#c98a3c" stroke="#111" stroke-width="1.5"/>';
      }
      // Door / drawer front
      if (a.doorCount > 0 || a.drawerCount > 0) {
        s += '<rect x="' + sx(boxD + ffT + 0.125) + '" y="' + sy(a.h - 0.5) + '" width="' + r2(0.75*scale) + '" height="' + r2((a.h - tkH - 1)*scale) + '" fill="#111" opacity="0.8"/>';
      }

      s += dimV(26, sy(a.h), sy(0), F(a.h));
      s += dimH(sx(0), sx(a.d), sy(0) + 24, F(a.d));
    }

    // Callout notes on right
    const nx = padL + Math.max(150, boxW) + 18;
    const notes = [
      a.code + ' · ' + a.name,
      'Size: ' + F(a.w) + ' W × ' + F(a.h) + ' H × ' + F(a.d) + ' D',
      'Box: ' + (a.kind === 'furniture' ? a.material : a.boxMaterial),
      'Joinery: ' + (window.ArperoJobsEngine ? window.ArperoJobsEngine.joineryLabel(a.joinery) : a.joinery),
      a.kind === 'cabinet' ? ('Back: ' + a.backMaterial + (a.faceFrame ? ' · FF: ' + F(a.faceFrameWidth) : ' · Frameless')) : 'Solid hardwood build',
      a.shelves ? ('Shelves: ' + a.shelves + ' adjustable (5mm pins)') : (a.drawerCount ? ('Drawers: ' + a.drawerCount + ' soft-close boxes') : ''),
      a.hardwareNotes ? ('HW: ' + a.hardwareNotes) : ''
    ].filter(Boolean);

    notes.forEach((line, idx) => {
      const wrapped = line.length > 34 ? [line.slice(0, 34), line.slice(34, 68)] : [line];
      s += '<text x="' + nx + '" y="' + (padT + 14 + idx * 24) + '" font-size="' + (idx === 0 ? 12.5 : 10.5) + '" font-weight="' + (idx === 0 ? 800 : 600) + '" fill="' + (idx === 0 ? '#111' : '#333') + '">' + esc(wrapped[0]) + '</text>';
      if (wrapped[1]) {
        s += '<text x="' + nx + '" y="' + (padT + 25 + idx * 24) + '" font-size="10" fill="#555">' + esc(wrapped[1]) + '</text>';
      }
    });

    s += '</svg>';
    return s;
  }

  // 6. INDIVIDUAL PART DRAWING
  function renderPartDrawingSVG(p) {
    const W = 460, H = 190;
    const padL = 56, padR = 30, padT = 36, padB = 46;
    const maxW = W - padL - padR, maxH = H - padT - padB;
    const dispL = Math.max(p.l, p.w), dispW = Math.min(p.l, p.w);
    const scale = Math.min(maxW / Math.max(4, dispL), maxH / Math.max(2, dispW));
    const rw = Math.max(48, r2(dispL * scale));
    const rh = Math.max(26, r2(dispW * scale));
    const rx = r2(padL + (maxW - rw) / 2);
    const ry = r2(padT + (maxH - rh) / 2);

    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" style="background:#fff;font-family:-apple-system,system-ui,sans-serif">';
    s += '<rect x="' + rx + '" y="' + ry + '" width="' + rw + '" height="' + rh + '" fill="#faf8f4" stroke="#111" stroke-width="2"/>';

    // Show joinery indicator lines for dado/rabbet/pocket
    if (/dado|rabbet/i.test(p.joinNote || '')) {
      s += '<line x1="' + rx + '" y1="' + r2(ry + 6) + '" x2="' + r2(rx + rw) + '" y2="' + r2(ry + 6) + '" stroke="#7a4414" stroke-width="1.2" stroke-dasharray="5 3"/>';
    }
    if (/pocket/i.test(p.joinNote || '')) {
      s += '<circle cx="' + r2(rx + 12) + '" cy="' + r2(ry + rh/2) + '" r="3" fill="none" stroke="#7a4414" stroke-width="1.2"/>';
      s += '<circle cx="' + r2(rx + rw - 12) + '" cy="' + r2(ry + rh/2) + '" r="3" fill="none" stroke="#7a4414" stroke-width="1.2"/>';
    }

    // Grain arrow
    const gx1 = r2(rx + rw * 0.32), gx2 = r2(rx + rw * 0.68), gy = r2(ry + rh / 2);
    s += '<line x1="' + gx1 + '" y1="' + gy + '" x2="' + gx2 + '" y2="' + gy + '" stroke="#999" stroke-width="1.2"/>';
    s += '<polygon points="' + gx2 + ',' + gy + ' ' + r2(gx2 - 6) + ',' + r2(gy - 3) + ' ' + r2(gx2 - 6) + ',' + r2(gy + 3) + '" fill="#999"/>';
    s += '<text x="' + r2((gx1 + gx2)/2) + '" y="' + r2(gy - 5) + '" text-anchor="middle" font-size="9.5" fill="#777">GRAIN</text>';

    // Dimensions
    s += dimH(rx, rx + rw, ry - 14, F(dispL));
    s += dimV(rx - 18, ry, ry + rh, F(dispW));

    // Footer info
    s += '<text x="14" y="' + (H - 22) + '" font-size="11.5" font-weight="800" fill="#111">' + esc(p.cab + ' · ' + p.name + (p.qty > 1 ? (' (QTY ' + p.qty + ')') : '')) + '</text>';
    s += '<text x="14" y="' + (H - 7) + '" font-size="10.5" fill="#444">' + esc('Thickness: ' + F(p.t) + ' · ' + p.matl + (p.joinNote ? (' · ' + p.joinNote) : '')) + '</text>';
    s += '</svg>';
    return s;
  }

  window.ArperoJobsDrawings = {
    renderPlanSVG,
    renderFrontElevationSVG,
    renderSideElevationSVG,
    renderDoorProfileSectionsSVG,
    renderCabinetSectionSVG,
    renderPartDrawingSVG
  };
})();
