// Hanshow Polaris Pro-420Q-N Drilling and Pogo Jig
// Updated from caliper measurements for NRST, SWS, VCC, and GND
// All dimensions in millimeters

part = "all_plate"; // Options: "all_plate", "cradle", "drill_a", "drill_b", "slot", "pogo", "preview"

// Housing dimensions from caliper measurements
tag_w = 88.0;        // Outer housing width (verify 88.0 vs 80.8 typo)
tag_h = 100.0;       // Outer housing length
tag_flat_t = 6.8;    // Flat section thickness including glass
bulge_w = 30.5;      // Width of raised battery compartment from right outer edge
bulge_h = 3.9;       // Bulge protrusion above flat back (10.7 - 6.8)
bulge_margin = 0.8;  // Extra window clearance left of battery compartment step
tab_y_center = 50.0; // Vertical center of battery door grip tab on right edge
tab_len = 26.0;      // Relief notch length along right outer wall
tab_relief = 1.5;    // Internal relief pocket depth for grip tab

// Jig sizing and print tolerances
fit_xy = 0.25;       // Clearance per side around tag outer housing
insert_tol = 0.15;   // Clearance per side for drop-in inserts inside cradle pocket
wall_t = 4.5;        // Outer perimeter wall thickness
skirt_d = 4.2;       // Skirt depth wrapping tag edges (stays 2.6 mm clear of desk)
plate_t = 8.0;       // Main cradle plate thickness above flat back of tag
flange_t = 4.0;      // Top flange thickness for drill and slot inserts (12.0 mm total guide)
pogo_flange_t = 3.0; // Pogo flange thickness (11.0 mm total for 16.5 mm P50/P75 pins reaching ~4.0 mm deep pads)

// PCB placement and pad coordinates in rear-view orientation
// Reference frame has X=0 at left edge, X=tag_w at battery side, Y=0 at top edge, Y=tag_h at CE logo edge
pcb_left_gap = 44.8;       // Measured from left outer housing edge to NRST-GND edge of PCB
pcb_top_gap = 3.5;         // Measured from top outer housing edge in rear view to NRST edge of PCB
pad_edge_offset = 1.3;     // Pad centerline inward from NRST-GND edge of PCB
nrst_from_pcb_edge = 3.4;  // Center of NRST pad from NRST edge of PCB
pad_pitch = 2.25;          // Center-to-center pitch along Y

// Bushing, slot, and pogo hole diameters
bushing_d = 2.15;    // Press-fit hole for 14G or 15G blunt needle sleeve (tune after test print)
pogo_d = 1.10;       // Hole for bare P75 barrel (1.02 mm) or adjust to 0.95 mm for R50 sleeve
slot_w = 3.2;        // Width of optional single milled window template
slot_extra_y = 2.0;  // Slot extension past NRST and GND centers

// Optional M3 clamping screws (stop safely above tag surface)
use_m3_holes = true;
m3_hole_d = 2.8;     // Self-tapping blind pilot hole in cradle
m3_clear_d = 3.4;    // Clearance hole in insert flange
m3_depth = 6.5;      // Blind depth from top of cradle (leaves 1.5 mm solid floor above tag)

$fn = 48;

// Derived pad coordinates
pad_x = pcb_left_gap + pad_edge_offset;
y_nrst = pcb_top_gap + nrst_from_pcb_edge;
y_sws = y_nrst + 3 * pad_pitch;
y_vcc = y_nrst + 4 * pad_pitch;
y_gnd = y_nrst + 5 * pad_pitch;

// Derived pocket and flange layout (asymmetric right edge to clear 30.5 mm battery bulge)
pocket_left_ext = 8.0;
pocket_right_ext = 5.5;
pocket_y0 = 3.8;
pocket_y1 = 22.8;
pocket_chamfer = 4.0;
x_window = tag_w - bulge_w - bulge_margin;

px0 = pad_x - pocket_left_ext;
px1 = pad_x + pocket_right_ext;

fx0 = px0 - 8.5;
fx1 = px1 + 3.5;
fy0 = pocket_y0 - 3.3;
fy1 = pocket_y1 + 8.0;

m3_left_x = px0 - 4.25;
m3_left_y = (pocket_y0 + pocket_y1) / 2;
m3_bot_x = (px0 + px1) / 2;
m3_bot_y = pocket_y1 + 4.0;

module pocket_2d(inset = 0) {
    offset(delta = -inset)
    polygon([
        [px0, pocket_y0],
        [px1, pocket_y0],
        [px1, pocket_y1],
        [px0 + pocket_chamfer, pocket_y1],
        [px0, pocket_y1 - pocket_chamfer]
    ]);
}

module engrave_text(txt, sz, x, y, z) {
    translate([x, y, z])
    linear_extrude(height = 1.0)
    text(txt, size = sz, halign = "center", valign = "center", font = "Liberation Sans:style=Bold");
}

module cradle_use() {
    outer_x0 = -wall_t - fit_xy;
    outer_y0 = -wall_t - fit_xy;
    outer_w = tag_w + 2 * fit_xy + 2 * wall_t;
    outer_h = tag_h + 2 * fit_xy + 2 * wall_t;

    difference() {
        translate([outer_x0, outer_y0, -skirt_d])
        cube([outer_w, outer_h, skirt_d + plate_t]);

        // Tag cavity below Z=0
        translate([-fit_xy, -fit_xy, -skirt_d - 0.5])
        cube([tag_w + 2 * fit_xy, tag_h + 2 * fit_xy, skirt_d + 0.5]);

        // Open through-window for raised Hanshow battery compartment
        translate([x_window, -fit_xy, -0.5])
        cube([tag_w + fit_xy - x_window, tag_h + 2 * fit_xy, plate_t + 1.0]);

        // Relief pocket on inside of right wall for battery door grip tab
        translate([tag_w + fit_xy - 0.5, tab_y_center - tab_len / 2, -skirt_d - 0.5])
        cube([tab_relief + 0.5, tab_len, skirt_d + plate_t + 1.0]);

        // Keyed through-pocket for interchangeable inserts
        translate([0, 0, -0.5])
        linear_extrude(height = plate_t + 1.0)
        pocket_2d(inset = 0);

        // Blind M3 screw holes
        if (use_m3_holes) {
            translate([m3_left_x, m3_left_y, plate_t - m3_depth])
            cylinder(d = m3_hole_d, h = m3_depth + 0.5);

            translate([m3_bot_x, m3_bot_y, plate_t - m3_depth])
            cylinder(d = m3_hole_d, h = m3_depth + 0.5);
        }

        // Orientation labels recessed into top face
        engrave_text("TOP", 5.0, x_window / 2, 2.0, plate_t - 0.6);
        engrave_text("HANSHOW ->", 4.2, x_window - 20.0, 62.0, plate_t - 0.6);
        engrave_text("CE BOTTOM", 4.5, x_window / 2, tag_h - 6.0, plate_t - 0.6);
    }
}

module insert_use(mode) {
    ft = (mode == "pogo") ? pogo_flange_t : flange_t;
    total_h = plate_t + ft;

    lbl = (mode == "drill_a") ? "A: RST+VCC" :
          (mode == "drill_b") ? "B: SWS+GND" :
          (mode == "slot")    ? "SLOT" : "POGO 4P";

    difference() {
        union() {
            // Keyed plug dropping into cradle pocket
            linear_extrude(height = plate_t)
            pocket_2d(inset = insert_tol);

            // Top flange resting on cradle top surface
            translate([fx0, fy0, plate_t])
            cube([fx1 - fx0, fy1 - fy0, ft]);
        }

        // Feature cutouts per mode
        if (mode == "drill_a") {
            translate([pad_x, y_nrst, -0.5]) cylinder(d = bushing_d, h = total_h + 1.0);
            translate([pad_x, y_vcc, -0.5])  cylinder(d = bushing_d, h = total_h + 1.0);
        } else if (mode == "drill_b") {
            translate([pad_x, y_sws, -0.5]) cylinder(d = bushing_d, h = total_h + 1.0);
            translate([pad_x, y_gnd, -0.5]) cylinder(d = bushing_d, h = total_h + 1.0);
        } else if (mode == "slot") {
            hull() {
                translate([pad_x, y_nrst - slot_extra_y, -0.5]) cylinder(d = slot_w, h = total_h + 1.0);
                translate([pad_x, y_gnd + slot_extra_y, -0.5])  cylinder(d = slot_w, h = total_h + 1.0);
            }
        } else if (mode == "pogo") {
            translate([pad_x, y_nrst, -0.5]) cylinder(d = pogo_d, h = total_h + 1.0);
            translate([pad_x, y_sws, -0.5])  cylinder(d = pogo_d, h = total_h + 1.0);
            translate([pad_x, y_vcc, -0.5])  cylinder(d = pogo_d, h = total_h + 1.0);
            translate([pad_x, y_gnd, -0.5])  cylinder(d = pogo_d, h = total_h + 1.0);
        }

        // M3 clearance holes through flange
        if (use_m3_holes) {
            translate([m3_left_x, m3_left_y, plate_t - 0.5])
            cylinder(d = m3_clear_d, h = ft + 1.0);

            translate([m3_bot_x, m3_bot_y, plate_t - 0.5])
            cylinder(d = m3_clear_d, h = ft + 1.0);
        }

        // Label recessed into top flange surface
        engrave_text(lbl, 3.2, (fx0 + fx1) / 2, fy1 - 2.3, total_h - 0.6);
    }
}

module cradle_print() {
    translate([wall_t + fit_xy, tag_h + wall_t + fit_xy, plate_t])
    rotate([180, 0, 0])
    cradle_use();
}

module insert_print(mode) {
    ft = (mode == "pogo") ? pogo_flange_t : flange_t;
    translate([-fx0, fy1, plate_t + ft])
    rotate([180, 0, 0])
    insert_use(mode);
}

if (part == "cradle") {
    cradle_print();
} else if (part == "drill_a" || part == "drill_b" || part == "slot" || part == "pogo") {
    insert_print(part);
} else if (part == "all_plate") {
    cradle_print();
    translate([tag_w + 18, 0, 0])   insert_print("drill_a");
    translate([tag_w + 18, 36, 0])  insert_print("drill_b");
    translate([tag_w + 18, 72, 0])  insert_print("pogo");
    translate([tag_w + 50, 0, 0])   insert_print("slot");
} else if (part == "preview") {
    // Visual assembly check with measured housing and bulge dimensions
    %translate([0, 0, -tag_flat_t]) cube([tag_w, tag_h, tag_flat_t]);
    %translate([tag_w - bulge_w, 0, 0]) cube([bulge_w, tag_h, bulge_h]);
    color("SlateGray") cradle_use();
    color("Orange") translate([0, 0, 0.2]) insert_use("pogo");
}