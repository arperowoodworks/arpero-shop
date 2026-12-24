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
