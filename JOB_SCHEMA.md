# Arpero Shop — Parametric Job JSON Schema

Use this schema when generating a Job JSON spec for Oscar to paste into **Arpero Shop → Jobs → Import JSON**. Every view in the Jobs module (3D Model, Plan & Elevations, Sections, Part Drawings, Shop Checklist Lists, Track-Saw Cut Sheets, Pricing & Quote) is generated automatically in-browser from this JSON.

## Top-Level Job Object

```json
{
  "name": "3-Cabinet Kitchen Run",
  "client": "Client or Room Name",
  "status": "Draft | In Progress | Ready to Build | Complete",
  "notes": "Dictation-friendly shop notes (materials, finish, site notes)",
  "stillToConfirm": [
    { "id": "c1", "text": "Confirm pull finish", "done": false }
  ],
  "cutSettings": {
    "kerf": 0.125,
    "lockGrain": true
  },
  "pricing": {
    "sheetPrices": { "3/4\" Birch Ply": 68, "1/4\" Birch Ply": 28 },
    "lumberPrices": { "Hard Maple": 7.5, "Walnut": 12.5 },
    "estHours": 10,
    "laborRate": 55,
    "markupPct": 35
  },
  "assemblies": [ ... ]
}
```

## Assembly Types

### 1. Cabinet (`kind: "cabinet"`)
Defaults match Oscar's shop tools (Kreg pocket-hole jig, dowel jig, track saw): `3/4" Birch Ply` boxes, `1/4" Birch Ply` backs, `pocket_screw` or `dado` joinery, `Hard Maple` 1-1/2" face frames.

| Field | Type | Default | Description |
|---|---|---|---|
| `code` | string | `"B1"` / `"U1"` | Short label shown on drawings & cut sheets |
| `name` | string | — | Display name (e.g. `"30\" 3-Drawer Base"`) |
| `kind` | `"cabinet"` | `"cabinet"` | Cabinet assembly |
| `subtype` | string | `"base_door"` | `"base_drawer"`, `"base_door"`, `"upper"`, `"tall"`, `"vanity"` |
| `w`, `h`, `d` | number | `24, 34.5, 24` | Overall width, height, depth in inches |
| `x`, `y`, `z` | number | auto | Position in inches (`y` defaults to `54` for uppers, `0` for bases; `x` auto-stacks left-to-right if omitted) |
| `boxThickness` | number | `0.75` | Box sheet thickness (in) |
| `backThickness` | number | `0.25` | Back panel thickness (in) |
| `boxMaterial` | string | `"3/4\" Birch Ply"` | Sheet material (matched by `ply|mdf|melamine|sheet`) |
| `backMaterial` | string | `"1/4\" Birch Ply"` | Back sheet material |
| `frontMaterial` | string | `"Hard Maple"` | Face frame, doors, drawer fronts species |
| `joinery` | string | `"pocket_screw"` | `"pocket_screw"`, `"dado"`, `"rabbet"`, `"dowel"` |
| `faceFrame` | boolean | `true` | Include 1-1/2" × 3/4" face frame |
| `doorStyle` | string | `"shaker"` | `"shaker"`, `"slab"`, `"glass"` |
| `doorCount` | number | auto | `0`, `1`, or `2` |
| `drawerCount` | number | `0` | Number of drawers (`0`–`6`) |
| `shelves` | number | auto | Number of adjustable shelves |
| `toeKick` | boolean | `true` (base) | Recessed toe kick (`4"` H × `3.5"` D) |
| `overlay` | number | `0.5` | Door/drawer overlay in inches |
| `hardwareNotes` | string | `""` | Notes shown on section drawings |

### 2. Free-Form Furniture (`kind: "furniture"`)
Use `subtype: "bench"` or `"table"` for auto-generated legs, aprons, top, and lower shelf slats — OR pass a custom `boards` array for any custom piece!

```json
{
  "code": "F1",
  "name": "Walnut Entry Bench",
  "kind": "furniture",
  "subtype": "bench",
  "w": 36,
  "h": 18,
  "d": 14,
  "material": "Walnut",
  "joinery": "dowel",
  "hardwareNotes": "3/8\" fluted dowels, figure-8 fasteners, Rubio Monocoat Pure"
}
```

Optional custom `boards` array on any furniture assembly:
```json
"boards": [
  { "name": "Top Panel", "category": "Box parts", "w": 14, "l": 36, "t": 1.5, "pos": [18, 17.25, 7], "size": [36, 1.5, 14], "joineryNote": "Edge glue-up" }
]
```


## Fit to Space (v28)

Optional. When present, the engine sizes the job **backwards** from the available space: finished outer size = space − clearance (per dimension, total). Parts are then derived from the finished outer size using the actual material thickness and joinery from Shop Settings. Kerf only affects nesting on cut sheets, never part sizes.

```json
"space": {
  "w": 54,
  "h": 84,
  "d": 24,
  "clearance": 0.125,
  "scribe": 0,
  "fitHeight": "auto",
  "enabled": true
}
```

| Field | Type | Default | Description |
|---|---|---|---|
| `w`, `h`, `d` | number or fraction string | — | Max available space in inches. Strings like `"35 7/16"` are accepted on import. Any dimension omitted keeps the designed size. |
| `clearance` | number / fraction | `0.125` | Total fit clearance per dimension (split between the two sides). Use `0` for freestanding pieces. |
| `scribe` | number / fraction | `0` | Extra scribe/filler allowance added to the width; filler strips are generated. |
| `fitHeight` | string | `"auto"` | `"auto"` (uppers/tall cabinets fit the overall height), `"overall"`, `"each"` (each floor piece = height), `"keep"` (keep designed heights). |
| `enabled` | boolean | `true` | Set `false` to keep the values but turn fitting off. |

Per assembly (optional overrides):
- `"space": { "w": 36, "h": 30, "d": 12, "clearance": 0.125 }` on an assembly — fits that one piece into its own opening.
- `"lockW": true` on an assembly — keeps its width fixed; the other cabinets in the run share the remaining width in proportion to their designed widths.

Shop Settings (global, synced as `S.jobShop`; a job may override with its own `"shopSettings"` object):

| Setting | Default | Meaning |
|---|---|---|
| `actualThickness` | `true` | Use measured sheet thickness instead of nominal |
| `thickness["3/4\" Birch Ply"]` (also Maple/Oak/Walnut ply) | `0.703125` (23/32") | Actual 3/4" plywood thickness |
| `thickness["1/4\" Birch Ply"]` | `0.21` | Actual 1/4" plywood thickness |
| `thickness["3/4\" MDF"]`, `thickness["3/4\" Melamine"]` | `0.75` | |
| `dadoDepth` | `0.25` | Dado depth (adds to the captured panel length) |
| `rabbetDepth` | `0.375` | Rabbet depth |
| `backInset` | `0` | Back panel inset from rear |
| `ffReveal` | `0` | Face frame overhang past the box sides |
| `frontGap` | `0.125` | Gap between door/drawer fronts |
| `frontThickness` | `0.75` | Door/drawer front thickness |
| `doorOverhang` | `0` | Extra door overhang |
| `drawerMount` | `"undermount"` | `"undermount"` or `"side"` |
| `slideClearSide` | `0.5` | Drawer slide clearance per side |
| `slideClearUnder` | `0.5` | Undermount clearance under the drawer box |
| `slideRearClear` | `1.0` | Clearance behind drawer box |
| `topOverhang` | `0` | Countertop/top overhang |

The **Fit Check** re-measures the assembled W/H/D from the placed 3D parts (including doors, fronts, fillers and backs) and compares it with space − clearance (green within 1/32", red if over). The 3D view can show a translucent box of the available space.

## Materials, Colors & Finishes (v28)

Set on the job (defaults) and optionally on any assembly (overrides). Anything not set on an assembly falls back to the job, then to the assembly's own `boxMaterial` / `frontMaterial`.

```json
"materials": {
  "box": "3/4\" Birch Ply",
  "faceFrame": "Poplar",
  "fronts": "Hard Maple"
},
"finish": {
  "interior": { "type": "stain", "name": "Natural / Clear", "hex": "#dcb98a" },
  "exterior": { "type": "stain", "name": "Dark Walnut", "hex": "#43301f" },
  "doors": { "type": "paint", "name": "Navy", "hex": "#23344d" },
  "product": "Oil-based polyurethane"
},
"pricing": {
  "finish": { "pricePerQt": 25, "coverage": 100, "coats": 2 }
}
```

| Field | Values | Description |
|---|---|---|
| `materials.box` | Birch Ply, Maple Ply, Oak Ply, Walnut Ply, MDF, Melamine | Box sheet goods |
| `materials.faceFrame` | Hard Maple, Poplar, Red Oak, White Oak, Walnut, Cherry, Alder, Hickory, MDF | Face frame lumber |
| `materials.fronts` | same list as face frame | Door & drawer front material |
| `finish.interior` / `finish.exterior` / `finish.doors` | `{ type: "paint" \| "stain", name, hex }` | Color/finish for box interior, exterior/face frame, and doors/drawer fronts |
| `finish.product` | Water-based poly, Oil-based poly, Wipe-on poly, Hardwax oil, Pre-catalyzed lacquer, Conversion varnish, Cabinet enamel paint, Shellac, Danish/tung oil | Topcoat / finish product |
| `pricing.finish` | numbers | Finish cost estimate: quarts = ceil(surface sq ft × coats ÷ coverage), cost = quarts × pricePerQt. Defaults $25/qt, 100 sq ft/qt, 2 coats (editable in Prices). |

Paint presets: White, Off-White / Alabaster, Black, Navy, Sage Green, Greige, Charcoal. Stain presets: Natural / Clear, Golden Oak, Early American, Provincial, Special Walnut, Dark Walnut, Espresso, Ebony. Any custom color can be picked with the color picker.

The 3D model paints `paint` zones as a solid color and `stain` zones as the wood tone tinted by the stain with a procedural grain texture. Selections feed Lists → Materials to order, Prices, and the title block on drawings.
