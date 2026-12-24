// Arpero Shop — Sample Jobs & Default Pricing
(function(){
  const DEFAULT_PRICING = {
    sheetPrices: {
      '3/4" Birch Ply': 68,
      '1/4" Birch Ply': 28,
      '1/2" Birch Ply': 54,
      '3/4" Walnut Ply': 135
    },
    lumberPrices: {
      'Hard Maple': 7.5,
      'Walnut': 12.5,
      'White Oak': 9.5,
      'Cherry': 8.0,
      'Poplar': 4.5
    },
    hardwareUnitPrices: {
      hinge: 4.75,
      slidePair: 29.0,
      pull: 5.5,
      shelfPin: 0.25,
      glassSqFt: 14.0,
      consumables: 25.0
    },
    laborRate: 55,
    estHours: 10,
    markupPct: 35
  };

  function sampleJobs() {
    const now = Date.now();
    return [
      {
        id: 'job_sample_kitchen_run',
        name: '3-Cabinet Kitchen Run',
        client: 'Sample Kitchen Remodel',
        status: 'In Progress',
        createdAt: now - 86400000 * 2,
        updatedAt: now - 3600000 * 3,
        notes: '3/4" Birch plywood boxes with pocket-screw / dado joinery and 1-1/2" Hard Maple face frames. Upper cabinet U1 has clear glass Shaker doors, mounted 18" above counter (54" AFF). Verify wall stud spacing before hanging.',
        stillToConfirm: [
          { id: 'c1', text: 'Confirm hardware finish: matte black vs brushed brass pulls', done: false },
          { id: 'c2', text: 'Verify 18" backsplash clearance and outlet locations under U1', done: false },
          { id: 'c3', text: 'Confirm paint grade vs clear coat on Hard Maple face frames', done: true }
        ],
        pricing: JSON.parse(JSON.stringify(DEFAULT_PRICING)),
        checks: {
          'B1:Left Side': { cut: true, built: true },
          'B1:Right Side': { cut: true, built: true },
          'B1:Bottom Panel': { cut: true, built: false }
        },
        assemblies: [
          {
            id: 'asm_b1',
            code: 'B1',
            name: '30" 3-Drawer Base',
            kind: 'cabinet',
            subtype: 'base_drawer',
            w: 30, h: 34.5, d: 24,
            x: 0, y: 0, z: 0,
            boxThickness: 0.75,
            backThickness: 0.25,
            boxMaterial: '3/4" Birch Ply',
            backMaterial: '1/4" Birch Ply',
            frontMaterial: 'Hard Maple',
            joinery: 'pocket_screw',
            faceFrame: true,
            faceFrameWidth: 1.5,
            faceFrameThickness: 0.75,
            doorStyle: 'shaker',
            doorCount: 0,
            drawerCount: 3,
            shelves: 0,
            toeKick: true,
            toeKickH: 4,
            toeKickD: 3.5,
            overlay: 0.5,
            hardwareNotes: '3 pairs 21" undermount soft-close slides, 3 pulls'
          },
          {
            id: 'asm_b2',
            code: 'B2',
            name: '24" Door Base',
            kind: 'cabinet',
            subtype: 'base_door',
            w: 24, h: 34.5, d: 24,
            x: 30, y: 0, z: 0,
            boxThickness: 0.75,
            backThickness: 0.25,
            boxMaterial: '3/4" Birch Ply',
            backMaterial: '1/4" Birch Ply',
            frontMaterial: 'Hard Maple',
            joinery: 'dado',
            faceFrame: true,
            faceFrameWidth: 1.5,
            faceFrameThickness: 0.75,
            doorStyle: 'shaker',
            doorCount: 2,
            drawerCount: 0,
            shelves: 1,
            toeKick: true,
            toeKickH: 4,
            toeKickD: 3.5,
            overlay: 0.5,
            hardwareNotes: '4 soft-close 1/2" overlay Euro hinges, 2 pulls, 4 shelf pins'
          },
          {
            id: 'asm_u1',
            code: 'U1',
            name: '30" Glass Upper',
            kind: 'cabinet',
            subtype: 'upper',
            w: 30, h: 30, d: 12,
            x: 0, y: 54, z: 0,
            boxThickness: 0.75,
            backThickness: 0.25,
            boxMaterial: '3/4" Birch Ply',
            backMaterial: '1/4" Birch Ply',
            frontMaterial: 'Hard Maple',
            joinery: 'dado',
            faceFrame: true,
            faceFrameWidth: 1.5,
            faceFrameThickness: 0.75,
            doorStyle: 'glass',
            doorCount: 2,
            drawerCount: 0,
            shelves: 2,
            toeKick: false,
            toeKickH: 0,
            toeKickD: 0,
            overlay: 0.5,
            hardwareNotes: '4 soft-close Euro hinges, 2 pulls, 8 shelf pins, 1/8" tempered clear glass + retainer clips'
          }
        ]
      },
      {
        id: 'job_sample_walnut_bench',
        name: 'Walnut Entry Bench (36×14×18)',
        client: 'Arpero Shop Custom',
        status: 'Ready to Build',
        createdAt: now - 86400000 * 5,
        updatedAt: now - 86400000,
        notes: 'Solid American Black Walnut entry bench, 36" W × 14" D × 18" H. 1-1/2" thick glue-up seat with 1/8" chamfered underside, 1-3/4" square legs joined to aprons with 3/8" dowels, and lower shoe shelf 4.5" off floor. Finish: Rubio Monocoat Pure.',
        stillToConfirm: [
          { id: 'w1', text: 'Confirm chamfer vs roundover edge profile on seat top', done: false },
          { id: 'w2', text: 'Check felt pad vs adjustable leveling feet', done: false }
        ],
        pricing: Object.assign(JSON.parse(JSON.stringify(DEFAULT_PRICING)), { estHours: 6 }),
        checks: {},
        assemblies: [
          {
            id: 'asm_f1',
            code: 'F1',
            name: 'Walnut Entry Bench',
            kind: 'furniture',
            subtype: 'bench',
            w: 36, h: 18, d: 14,
            x: 0, y: 0, z: 0,
            material: 'Walnut',
            joinery: 'dowel',
            hardwareNotes: '3/8" fluted hardwood dowels, figure-8 tabletop fasteners (6), Rubio Monocoat Pure'
          }
        ]
      }
    ];
  }

  window.ArperoJobsData = {
    DEFAULT_PRICING,
    sampleJobs
  };
})();
