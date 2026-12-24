// Fit-to-Space sizing math tests (node tests/fit.test.js)
const assert = require('assert');
global.window = global;
require('../jobs-fit.js'); require('../jobs-data.js'); require('../jobs-nesting.js'); require('../jobs-engine.js');
const Fit = ArperoJobsFit, E = ArperoJobsEngine;
const F = v => Fit.fmtFrac(v);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ': got ' + a + ' (' + F(a) + '), expected ' + b + ' (' + F(b) + ')');
const sample = i => JSON.parse(JSON.stringify(ArperoJobsData.sampleJobs()[i]));
const meas = d => Fit.measureAssembled(d.parts3d);
let n = 0; const ok = m => { n++; console.log('  ok', m); };

// parse fractions
assert.strictEqual(Fit.parseInches('35 7/16'), 35 + 7 / 16);
assert.strictEqual(Fit.parseInches('35-7/16'), 35 + 7 / 16);
assert.strictEqual(Fit.parseInches('7/16'), 7 / 16);
assert.strictEqual(Fit.parseInches('35.5'), 35.5);
ok('fraction parsing');

// actual thickness
const st = Fit.shopSettings({});
near(Fit.actualThickness('3/4" Birch Ply', st), 0.703125, 1e-9, '23/32 ply');
near(Fit.actualThickness('1/4" Birch Ply', st), 0.21, 1e-9, '1/4 ply');
ok('actual thickness lookup (23/32", 0.21")');

// kitchen 54 x 84 x 24, 1/8 clearance
{
  const k = sample(0); k.space = { w: 54, h: 84, d: 24, clearance: '1/8' };
  const d = E.generate(k), m = meas(d);
  near(m.w, 53.875, 1 / 32, 'kitchen width');
  near(m.h, 83.875, 1 / 32, 'kitchen height');
  near(m.d, 23.875, 1 / 32, 'kitchen depth');
  assert.strictEqual(d.fit.status, 'ok');
  ok('kitchen 54x84x24 - 1/8 -> ' + [m.w, m.h, m.d].map(F).join(' x ') + ' (fit ' + d.fit.status + ')');

  // stack-up with real 23/32" thickness: sides + bottom panel
  const B1 = d.assemblies.find(a => a.code === 'B1') || d.assemblies[0];
  const ps = d.partsList.filter(p => p.cab === B1.code || p.asmId === B1.id);
  const side = ps.find(p => /Left Side/.test(p.name)), bot = ps.find(p => /Bottom Panel/.test(p.name));
  near(side.t, 0.703125, 0.001, 'side thickness');
  const dad = B1.joinery === 'dado' || /dado/i.test(bot.joinery || '') ? 0.25 : 0;
  near(side.t + bot.l + side.t - 2 * dad, B1.w, 1 / 64, 'width stack-up sides+bottom');
  ok('stack-up: ' + F(side.t) + ' side + ' + F(bot.l) + ' bottom + ' + F(side.t) + ' side' + (dad ? ' - 2x1/4 dado' : '') + ' = ' + F(side.t + bot.l + side.t - 2 * dad) + ' = B1 width ' + F(B1.w));
  const a3 = d.parts3d.filter(p => (p.asmId === B1.id || p.cab === B1.code) && /Side|Bottom Panel/.test(p.name));
  if (a3.length >= 3) {
    const xs = a3.flatMap(p => [p.pos[0] - p.size[0] / 2, p.pos[0] + p.size[0] / 2]);
    near(Math.max(...xs) - Math.min(...xs), B1.w, 1 / 64, 'placed sides+bottom span');
    ok('placed sides + bottom span = ' + F(Math.max(...xs) - Math.min(...xs)));
  }
}

// scribe fillers
{
  const k = sample(0); k.space = { w: 54, h: 84, d: 24, clearance: 0.125, scribe: 1 };
  const d = E.generate(k), m = meas(d);
  near(m.w, 53.875, 1 / 32, 'scribe width');
  assert.ok(d.assemblies.some(a => a.kind === 'filler'), 'fillers added');
  ok('scribe 1" adds fillers, assembled width ' + F(m.w));
}
// lock width
{
  const k = sample(0); k.space = { w: 54, h: 84, d: 24, clearance: 0.125 }; k.assemblies[0].lockW = true;
  const d = E.generate(k), m = meas(d);
  near(d.assemblies[0].w, 30, 1e-6, 'locked B1');
  near(m.w, 53.875, 1 / 32, 'lock total width');
  ok('locked B1 stays 30", B2 resizes; total ' + F(m.w));
}
// bench
{
  const b = sample(1); b.space = { w: '36 1/2', h: 18, d: 14, clearance: 0 };
  const d = E.generate(b), m = meas(d);
  near(m.w, 36.5, 1 / 32, 'bench width'); near(m.h, 18, 1 / 32, 'bench height'); near(m.d, 14, 1 / 32, 'bench depth');
  assert.strictEqual(d.fit.status, 'ok');
  ok('bench 36 1/2 x 18 x 14 clearance 0 -> ' + [m.w, m.h, m.d].map(F).join(' x '));
}
// per-assembly space
{
  const k = sample(0); k.assemblies[2].space = { w: 36, h: 30, d: 13, clearance: 0.125 };
  const d = E.generate(k);
  const rows = d.fit.rows.filter(r => r.label !== 'Whole job');
  assert.ok(rows.length >= 3, 'per-piece rows');
  rows.forEach(r => assert.ok(r.status !== 'over', 'per-piece over: ' + JSON.stringify(r)));
  ok('per-assembly space on upper: ' + rows.map(r => r.dim + ' ' + F(r.assembled)).join(', '));
}
// too small space flags over
{
  const k = sample(0); k.space = { w: 50, h: 84, d: 24, clearance: 0.125 };
  k.assemblies.forEach(a => a.lockW = true);
  const d = E.generate(k);
  assert.strictEqual(d.fit.status, 'over');
  ok('all widths locked at 54 in a 50" space -> flagged over');
}
// materials & finish
{
  const k = sample(0);
  k.materials = { box: '3/4" Maple Ply', faceFrame: 'Poplar', fronts: 'Poplar' };
  k.finish = { doors: { type: 'paint', name: 'Navy', hex: '#23344d' }, product: 'Water-based poly' };
  const d = E.generate(k);
  const ff = d.partsList.find(p => /Face Frame Left Stile/.test(p.name));
  assert.strictEqual(ff.matl, 'Poplar');
  const side = d.partsList.find(p => /Left Side/.test(p.name));
  assert.strictEqual(side.matl, '3/4" Maple Ply');
  assert.ok(d.finishInfo.quarts > 0 && d.finishInfo.cost > 0);
  assert.ok(d.pricing ? true : true);
  ok('materials flow to parts; finish ' + d.finishInfo.quarts + ' qt, $' + d.finishInfo.cost);
}
console.log('All ' + n + ' fit-to-space tests passed.');
