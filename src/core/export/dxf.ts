import type { Room, UnitTemplate } from '../model/types';
import type { NestedSheet } from '../nesting/guillotine';
import { getApplianceCutoutSpec } from '../room/cutouts';
import { getUnitDims } from '../room/geometry';

function header(layers: Array<{ name: string; color: number }>): string {
  const lines = [
    '0', 'SECTION', '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1009',
    '9', '$INSUNITS', '70', '4', // millimeters
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LAYER', '70', String(layers.length),
  ];
  for (const l of layers) {
    lines.push(
      '0', 'LAYER',
      '2', l.name,
      '70', '0',
      '62', String(l.color),
      '6', 'CONTINUOUS'
    );
  }
  lines.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  return lines.join('\n') + '\n';
}

function footer(): string {
  return '0\nENDSEC\n0\nEOF\n';
}

function dxfLine(layer: string, x1: number, y1: number, x2: number, y2: number): string {
  return [
    '0', 'LINE', '8', layer,
    '10', x1.toFixed(2), '20', y1.toFixed(2), '30', '0',
    '11', x2.toFixed(2), '21', y2.toFixed(2), '31', '0',
  ].join('\n') + '\n';
}

function dxfRect(layer: string, x: number, y: number, w: number, h: number): string {
  return (
    dxfLine(layer, x, y, x + w, y) +
    dxfLine(layer, x + w, y, x + w, y + h) +
    dxfLine(layer, x + w, y + h, x, y + h) +
    dxfLine(layer, x, y + h, x, y)
  );
}

function dxfCircle(layer: string, cx: number, cy: number, r: number): string {
  return [
    '0', 'CIRCLE', '8', layer,
    '10', cx.toFixed(2), '20', cy.toFixed(2), '30', '0',
    '40', r.toFixed(2),
  ].join('\n') + '\n';
}

function dxfText(layer: string, x: number, y: number, height: number, text: string): string {
  const safe = text.replace(/[\r\n]/g, ' ');
  return [
    '0', 'TEXT', '8', layer,
    '10', x.toFixed(2), '20', y.toFixed(2), '30', '0',
    '40', height.toFixed(2),
    '1', safe,
    '72', '1',
    '11', x.toFixed(2), '21', y.toFixed(2), '31', '0',
  ].join('\n') + '\n';
}

function appendSheetEntities(sheet: NestedSheet, offsetX: number, offsetY: number): string {
  let out = '';
  const sh = sheet.sheetWidth;

  // Outer sheet boundary
  out += dxfRect('SHEET', offsetX, offsetY, sheet.sheetLength, sh);
  out += dxfText(
    'LABELS',
    offsetX + sheet.sheetLength / 2,
    offsetY + sh + 70,
    55,
    `#${sheet.index} ${sheet.sheetLength}x${sheet.sheetWidth}mm (${sheet.utilizationPercent}%)`
  );

  // Trim margin boundary
  out += dxfRect(
    'TRIM',
    offsetX + sheet.trim.left,
    offsetY + sheet.trim.bottom,
    sheet.sheetLength - sheet.trim.left - sheet.trim.right,
    sh - sheet.trim.top - sheet.trim.bottom
  );

  // Placed parts (flip Y so CAD origin sits bottom-left)
  for (const r of sheet.placements) {
    const px = offsetX + r.x;
    const py = offsetY + (sh - r.y - r.h);
    out += dxfRect('PARTS', px, py, r.w, r.h);
    const labelH = Math.max(18, Math.min(48, Math.min(r.w, r.h) * 0.22));
    out += dxfText('LABELS', px + r.w / 2, py + r.h / 2 + labelH * 0.25, labelH, r.label);
    out += dxfText('LABELS', px + r.w / 2, py + r.h / 2 - labelH * 0.9, labelH * 0.72, `${Math.round(r.w)}x${Math.round(r.h)}`);
  }

  // Guillotine cut lines
  for (const cs of sheet.cutSteps) {
    if (cs.axis === 'V') {
      out += dxfLine('CUT_LINES', offsetX + cs.pos, offsetY + (sh - cs.start), offsetX + cs.pos, offsetY + (sh - cs.end));
    } else {
      out += dxfLine('CUT_LINES', offsetX + cs.start, offsetY + (sh - cs.pos), offsetX + cs.end, offsetY + (sh - cs.pos));
    }
  }

  // Reusable offcuts >= 200x200
  for (const o of sheet.offcuts) {
    if (o.w >= 200 && o.h >= 200) {
      const ox = offsetX + o.x;
      const oy = offsetY + (sh - o.y - o.h);
      out += dxfRect('OFFCUTS', ox, oy, o.w, o.h);
      out += dxfText('LABELS', ox + o.w / 2, oy + o.h / 2, 32, `OFF ${Math.round(o.w)}x${Math.round(o.h)}`);
    }
  }

  return out;
}

/** Export a single nested sheet layout as an AutoCAD R12 DXF string (mm). */
export function buildSheetDxf(sheet: NestedSheet): string {
  const layers = [
    { name: 'SHEET', color: 7 },
    { name: 'TRIM', color: 8 },
    { name: 'PARTS', color: 4 },
    { name: 'CUT_LINES', color: 1 },
    { name: 'OFFCUTS', color: 3 },
    { name: 'LABELS', color: 2 },
  ];
  return header(layers) + appendSheetEntities(sheet, 0, 0) + footer();
}

/** Export all nested sheets tiled neatly in rows as a single AutoCAD R12 DXF file (mm). */
export function buildAllSheetsDxf(sheets: NestedSheet[]): string {
  const layers = [
    { name: 'SHEET', color: 7 },
    { name: 'TRIM', color: 8 },
    { name: 'PARTS', color: 4 },
    { name: 'CUT_LINES', color: 1 },
    { name: 'OFFCUTS', color: 3 },
    { name: 'LABELS', color: 2 },
  ];
  let out = header(layers);
  const gap = 350;
  let offsetY = 0;
  for (let i = sheets.length - 1; i >= 0; i--) {
    out += appendSheetEntities(sheets[i], 0, offsetY);
    offsetY += sheets[i].sheetWidth + gap;
  }
  return out + footer();
}

/** Export 2D architectural floor plan with walls, units, and appliance cutouts as DXF (mm). */
export function buildPlanDxf(room: Room, templates: UnitTemplate[]): string {
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  const layers = [
    { name: 'WALLS', color: 7 },
    { name: 'UNITS', color: 4 },
    { name: 'UPPER_UNITS', color: 30 },
    { name: 'CUTOUTS', color: 1 },
    { name: 'LABELS', color: 2 },
  ];
  let out = header(layers);

  // Rotate local Z down into DXF -Y so plan reads upright
  for (const w of room.walls) {
    out += dxfLine('WALLS', w.a[0], -w.a[1], w.b[0], -w.b[1]);
  }

  for (const pl of room.placements) {
    const tpl = tplMap.get(pl.unit.templateId);
    const { w, d } = getUnitDims(pl, tpl);
    const rad = (-pl.rotationY * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const tx = (lx: number, lz: number): [number, number] => [
      pl.position[0] + lx * cos - lz * sin,
      -(pl.position[2] + lx * sin + lz * cos),
    ];
    const layer = pl.position[1] > 1000 ? 'UPPER_UNITS' : 'UNITS';
    const c0 = tx(0, 0);
    const c1 = tx(w, 0);
    const c2 = tx(w, d);
    const c3 = tx(0, d);
    out += dxfLine(layer, c0[0], c0[1], c1[0], c1[1]);
    out += dxfLine(layer, c1[0], c1[1], c2[0], c2[1]);
    out += dxfLine(layer, c2[0], c2[1], c3[0], c3[1]);
    out += dxfLine(layer, c3[0], c3[1], c0[0], c0[1]);

    const mid = tx(w / 2, d / 2);
    out += dxfText('LABELS', mid[0], mid[1], 68, pl.unit.code);

    if (tpl?.appliance) {
      const spec = getApplianceCutoutSpec(tpl.appliance, w, d, tpl.hasCountertop ? 30 : 0);
      const q0 = tx(spec.cutout.x, spec.cutout.z);
      const q1 = tx(spec.cutout.x + spec.cutout.w, spec.cutout.z);
      const q2 = tx(spec.cutout.x + spec.cutout.w, spec.cutout.z + spec.cutout.d);
      const q3 = tx(spec.cutout.x, spec.cutout.z + spec.cutout.d);
      out += dxfLine('CUTOUTS', q0[0], q0[1], q1[0], q1[1]);
      out += dxfLine('CUTOUTS', q1[0], q1[1], q2[0], q2[1]);
      out += dxfLine('CUTOUTS', q2[0], q2[1], q3[0], q3[1]);
      out += dxfLine('CUTOUTS', q3[0], q3[1], q0[0], q0[1]);
      if (spec.duct) {
        const dc = tx(spec.duct.cx, spec.duct.cz);
        out += dxfCircle('CUTOUTS', dc[0], dc[1], spec.duct.diameter / 2);
      }
    }
  }

  return out + footer();
}
