# Hanshow Polaris Pro-420Q-N Drilling and Pogo Jig

Parametric OpenSCAD drilling and programming fixture for sealed **Hanshow Polaris Pro-420Q-N** (`ZBee420QN`, PCB `HSEL3_04_20M_32`) electronic shelf labels. For firmware and Zigbee integration details, see the [main ZBee420 repository](../../README.md).

Unlike earlier 4.2" ESL tags where programming pads sit inside the battery compartment or behind a sticker, the Polaris Pro-420Q-N housing is ultrasonically welded and cannot be opened cleanly without damaging the casing or risking the e-ink glass. Inside the tag, the main PCB is mounted face-down inside the rear shell, pressing the programming pads (`NRST`, `TXD`, `RXD`, `SWS`, `VCC`, and `GND`) directly against the solid 1.9 mm ABS back wall rather than facing into the removable battery bay. Because tapping the battery spring contacts reliably is awkward and still leaves `SWS` and `NRST` unreachable, this jig lets you drill four small rear-wall access holes (`NRST`, `SWS`, `VCC`, and `GND`) and flash cleanly with pogo pins.

## Files in This Folder

| File | OpenSCAD `part` Value | Description |
| :--- | :--- | :--- |
| `hanshow_polaris_pro_420q_jig.scad` | `preview` (assembly view) | Parametric OpenSCAD source for all parts |
| `stl/polaris_420q_cradle.stl` | `cradle` | Main outer registration frame for the `88.0 x 100.0 mm` housing with a window for the `30.5 mm` battery compartment |
| `stl/polaris_420q_insert_drill_a.stl` | `drill_a` | Keyed drilling insert with `9.0 mm` spacing for `NRST` and `VCC` needle bushings |
| `stl/polaris_420q_insert_drill_b.stl` | `drill_b` | Keyed drilling insert with `4.5 mm` spacing for `SWS` and `GND` needle bushings |
| `stl/polaris_420q_insert_pogo.stl` | `pogo` | Four-pin programming insert aligned to `NRST`, `SWS`, `VCC`, and `GND` for `16.5 mm` `P50` or `P75` pogo pins |
| `stl/polaris_420q_insert_slot.stl` | `slot` | Optional single-slot routing template for milling one `3.2 mm` wide window across the pad row |
| `stl/polaris_420q_all_plate.stl` | `all_plate` | Complete print bed layout containing the cradle and all four inserts |

## Why Two Drilling Inserts

On `HSEL3_04_20M_32`, the gold pads sit on roughly a `2.25 mm` pitch, and three of the four required signals (`SWS`, `VCC`, and `GND`) sit right next to each other. Drilling directly through bare PLA or PETG widens guide holes after just one or two tags, while pressing metal drill sleeves side by side at `2.25 mm` spacing leaves paper-thin plastic walls between holes. Splitting the drilling pass into two keyed inserts solves this cleanly. Insert A guides `NRST` and `VCC` at `9.0 mm` spacing, and Insert B guides `SWS` and `GND` at `4.5 mm` spacing, keeping solid plastic around every steel bushing. An asymmetric chamfered corner prevents backwards insertion, and two optional `M3x10` screws lock the top flange into blind holes that stop `1.5 mm` above the tag surface.

## Hardware and Tooling

Print all parts in PLA or PETG at `0.2 mm` layer height with 3 to 4 perimeters and 30% infill. Every piece is pre-oriented flat on its top surface for slicing without supports.

For drill bushings, cut `12 mm` segments from blunt stainless-steel dispensing needles (`14G` provides roughly a `1.55 mm` bore and `2.11 mm` outer diameter, while `15G` provides roughly a `1.37 mm` bore and `1.83 mm` outer diameter) or brass capillary tubing. File the ends flat and press them into the printed inserts with a warm soldering iron or a drop of cyanoacrylate so the bottom ends sit flush with the underside of the plug, supporting the drill bit directly against the plastic housing.

For programming contacts, the `pogo` insert defaults to `11.0 mm` total height (`plate_t + pogo_flange_t`) with `1.10 mm` holes suited for bare `16.5 mm` `P75` pogo pin barrels (`1.02 mm` OD). If you use thinner `P50` pins or `R50` receptacles, adjust `pogo_d` in the OpenSCAD file before exporting.

## Caliper Dimensions and Customization

All coordinates are derived from caliper measurements of a disassembled `Polaris Pro-420Q-N` enclosure. If your hardware batch varies slightly, update the parameters at the top of `hanshow_polaris_pro_420q_jig.scad` and re-export.

| Parameter | Default (mm) | Purpose |
| :--- | :--- | :--- |
| `tag_w`, `tag_h` | `88.0`, `100.0` | Outer housing width and length |
| `tag_flat_t` | `6.8` | Housing thickness on the flat section |
| `bulge_w`, `bulge_h` | `30.5`, `3.9` | Battery compartment width from right edge and protrusion height (`10.7 mm` total) |
| `pcb_left_gap` | `44.8` | Left outer housing edge to `NRST-GND` edge of PCB |
| `pcb_top_gap` | `3.5` | Top outer housing edge (rear view) to `NRST` edge of PCB |
| `pad_pitch` | `2.25` | Center-to-center spacing along the pad row |
| `bushing_d`, `pogo_d` | `2.15`, `1.10` | Bushing press-fit diameter and pogo barrel hole diameter |
| `plate_t`, `flange_t` | `8.0`, `4.0` | Combined `12.0 mm` height for drilling guides |
| `pogo_flange_t` | `3.0` | Reduced top flange (`11.0 mm` total) so `16.5 mm` pogo pins reach `4.0 mm` deep pads |

To regenerate individual STLs from the command line, run OpenSCAD with the `part` override:

```bash
openscad -D 'part="cradle"' -o stl/polaris_420q_cradle.stl hanshow_polaris_pro_420q_jig.scad
```

## Safe Drilling and Flashing Workflow

Before touching any sealed units, remove the `CF332267` `3.0 V` battery behind the rear door so it cannot fight your programmer or keep the MCU latched during reset. Always calibrate your print on a sacrificed or already-opened back shell first by drilling the empty shell, placing the bare PCB back onto its internal alignment pins, and checking against a bright light that every gold pad sits dead-center inside its drilled hole.

Depth control is critical because the rear ABS wall is roughly `1.9 mm` thick, and the upper PCB surface sits about `3.0 mm` above the inner floor, leaving the underside pads roughly `4.0 mm` below the outer back surface (`1.9 mm` plastic plus roughly `2.1 mm` internal clearance). Set a rigid mechanical stop collar on your `1.3 mm` to `1.5 mm` drill bit so the tip protrudes roughly `14.1` to `14.2 mm` below the collar when using the `12.0 mm` tall drilling inserts. Never plunge freely with a standard 118-degree twist drill on a high-speed hand drill because helical flutes grab when exiting `1.9 mm` ABS, pull the bit inward, and tear the copper pads off the fiberglass board. Spin the bit by hand in a manual pin vise or use a flat-bottom carbide PCB endmill in a vertical drill stand.

Place the tag screen-down on a flat bench, drop the cradle over the back shell with the battery bulge centered in the open window, lock in `drill_a` to drill `NRST` and `VCC`, swap in `drill_b` to drill `SWS` and `GND`, drop in the `pogo` insert without moving the cradle, and flash via `SWS` and `NRST`. If you prefer visual alignment over four small holes, use the `slot` insert with a Dremel router bit and depth collar to cut one `3.2 mm` window across the pads, then seal the slot afterward with Kapton tape.
