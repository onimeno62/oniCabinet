import type { ConstructionProfile, Part } from '../model/types';

export type DrillingFace = 'inner' | 'outer' | 'edgeLeft' | 'edgeRight' | 'edgeTop' | 'edgeBottom';

export type DrillOpKind =
  | 'hinge-cup'
  | 'hinge-plate'
  | 'shelf-pin'
  | 'confirmat'
  | 'dowel'
  | 'minifix-cam'
  | 'minifix-bolt'
  | 'slide-pilot';

export interface DrillHole {
  id: string;
  kind: DrillOpKind;
  face: DrillingFace;
  x: number; // mm from panel left (0..width)
  y: number; // mm from panel bottom (0..height)
  diameter: number;
  depth: number;
  note: string;
}

export interface GroovePath {
  id: string;
  face: DrillingFace;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  note: string;
}

export interface PanelMachiningMap {
  partId: string;
  unitId: string;
  unitCode: string;
  label: string;
  name: string;
  role: Part['role'];
  width: number; // drawing X (length/width mapped consistently to face W x H)
  height: number; // drawing Y
  thickness: number;
  holes: DrillHole[];
  grooves: GroovePath[];
}

/**
 * Deterministic 32mm European/Iranian CNC boring generator.
 * - Hinge cups: Ø35mm x 12mm depth, 22.5mm from door edge
 * - Hinge mounting plates & shelf pins: 37mm front setback, 32mm vertical pitch
 * - Joinery: confirmat Ø5/Ø8, dowel Ø8, minifix cam Ø15 + bolt Ø8
 * - Back groove: exact offset/depth from active ConstructionProfile
 */
export function generatePanelMachining(
  parts: Part[],
  defaultProfile: ConstructionProfile,
  profilesByUnit?: Map<string, ConstructionProfile>
): PanelMachiningMap[] {
  const byUnit = new Map<string, Part[]>();
  for (const p of parts) {
    const list = byUnit.get(p.unitId) ?? [];
    list.push(p);
    byUnit.set(p.unitId, list);
  }

  const maps: PanelMachiningMap[] = [];

  for (const [unitId, unitParts] of byUnit.entries()) {
    const profile = profilesByUnit?.get(unitId) ?? defaultProfile;
    const t = profile.thickness.body;
    const joinery = profile.joinery.type;
    const backMode = profile.backPanel.mode;
    const backT = profile.thickness.back;
    const grooveOffset = profile.backPanel.grooveOffset;
    const grooveDepth = profile.backPanel.grooveDepth;
    const rebateDepth = profile.backPanel.rebate;

    const hasDoors = unitParts.some((p) => p.role === 'door');
    const hasShelves = unitParts.some((p) => p.role === 'shelf');
    const drawerParts = unitParts
      .filter((p) => p.role === 'drawerFront')
      .sort((a, b) => a.mesh.pos[1] - b.mesh.pos[1]);

    for (const p of unitParts) {
      if (p.role === 'countertop' || p.role === 'back' || p.role === 'other' || p.role === 'plinth') {
        continue;
      }

      // Local face size:
      // side/divider -> depth (X) x height (Y)
      // top/bottom/shelf -> width (X) x depth (Y)
      // door/drawerFront -> width (X) x height (Y)
      let faceW = p.cut.length;
      let faceH = p.cut.width;
      if (p.role === 'side' || p.role === 'divider') {
        faceW = p.mesh.size[2]; // depth
        faceH = p.mesh.size[1]; // height
      } else if (p.role === 'door' || p.role === 'drawerFront') {
        faceW = p.mesh.size[0];
        faceH = p.mesh.size[1];
      } else if (p.role === 'top' || p.role === 'bottom' || p.role === 'shelf' || p.role === 'rail') {
        faceW = p.mesh.size[0];
        faceH = p.mesh.size[2];
      }

      const holes: DrillHole[] = [];
      const grooves: GroovePath[] = [];
      let hSeq = 0;
      const addHole = (
        kind: DrillOpKind,
        face: DrillingFace,
        x: number,
        y: number,
        diameter: number,
        depth: number,
        note: string
      ) => {
        if (x < 0 || x > faceW || y < 0 || y > faceH) return;
        hSeq++;
        holes.push({
          id: `${p.id}-h${hSeq}`,
          kind,
          face,
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          diameter,
          depth,
          note,
        });
      };

      if (p.role === 'side' || p.role === 'divider') {
        // Mirror right side inner face so front edge sits opposite left side when assembled
        const isRightSide = p.role === 'side' && p.mesh.pos[0] > 100;
        const mapX = (fromBack: number) => (isRightSide ? faceW - fromBack : fromBack);
        const frontPinX = mapX(faceW - 37);
        const backInsetFromBack =
          backMode === 'groove'
            ? grooveOffset + backT + 37
            : backMode === 'rebate'
              ? backT + 37
              : 37;
        const backPinX = mapX(Math.min(faceW - 80, Math.max(37, backInsetFromBack)));

        // Joinery holes near bottom (y = t/2) and top (y = faceH - t/2)
        const joinYBottom = t / 2;
        const joinYTop = faceH - t / 2;
        const jXs = [frontPinX, backPinX];
        if (faceW > 460) jXs.splice(1, 0, Math.round((frontPinX + backPinX) / 2));

        for (const jy of [joinYBottom, joinYTop]) {
          for (const jx of jXs) {
            if (joinery === 'minifix') {
              addHole('minifix-bolt', 'inner', jx, jy, 8, 12, 'Minifix bolt');
            } else if (joinery === 'dowel') {
              addHole('dowel', 'inner', jx, jy, 8, 13, 'Dowel 8mm');
            } else {
              addHole('confirmat', 'inner', jx, jy, 5, 16, joinery === 'screw' ? 'Screw pilot' : 'Confirmat pilot');
            }
          }
        }

        // 32mm System shelf pin vertical rows
        if (hasShelves && faceH > 280) {
          const startY = Math.max(128, t + 96);
          const endY = faceH - t - 96;
          for (let py = startY; py <= endY; py += 32) {
            addHole('shelf-pin', 'inner', frontPinX, py, 5, 13, 'Shelf pin 32mm');
            addHole('shelf-pin', 'inner', backPinX, py, 5, 13, 'Shelf pin 32mm');
          }
        }

        // Hinge plate mounting holes (37mm setback, 32mm apart)
        if (hasDoors && faceH > 250) {
          const plateYs =
            faceH > 1600
              ? [100, faceH * 0.36, faceH * 0.64, faceH - 100]
              : faceH > 950
                ? [100, faceH / 2, faceH - 100]
                : [100, faceH - 100];
          for (const cy of plateYs) {
            addHole('hinge-plate', 'inner', frontPinX, cy - 16, 5, 13, 'Hinge plate');
            addHole('hinge-plate', 'inner', frontPinX, cy + 16, 5, 13, 'Hinge plate');
          }
        }

        // Drawer slide 32mm pilot rows — one distinct row per actual drawer front
        if (drawerParts.length > 0 && faceW > 300) {
          drawerParts.forEach((dr, dIdx) => {
            const rawY = dr.mesh.pos[1] + dr.mesh.size[1] / 2 - p.mesh.pos[1];
            const slideY = Math.max(48, Math.min(faceH - 48, Math.round(rawY)));
            for (const step of [37, 165, 293]) {
              if (faceW - step > Math.max(37, backInsetFromBack)) {
                addHole(
                  'slide-pilot',
                  'inner',
                  mapX(faceW - step),
                  slideY,
                  5,
                  11,
                  `Slide D${dIdx + 1} pilot`
                );
              }
            }
          });
        }

        // Back-panel groove or rebate channel
        if (backMode === 'groove') {
          const gx = isRightSide ? faceW - grooveOffset - backT : grooveOffset;
          grooves.push({
            id: `${p.id}-grv`,
            face: 'inner',
            x: Math.max(0, gx),
            y: 0,
            w: backT,
            h: faceH,
            depth: grooveDepth,
            note: `Back groove ${backT}x${grooveDepth}mm`,
          });
        } else if (backMode === 'rebate' && rebateDepth > 0) {
          const gx = isRightSide ? faceW - backT : 0;
          grooves.push({
            id: `${p.id}-reb`,
            face: 'inner',
            x: Math.max(0, gx),
            y: 0,
            w: backT,
            h: faceH,
            depth: rebateDepth,
            note: `Back rebate ${backT}x${rebateDepth}mm`,
          });
        }
      } else if (p.role === 'door') {
        // Ø35mm hinge cup bores on hinged edge (left edge for doorLeft, right edge for doorRight)
        const isRight = p.mesh.frontKind === 'doorRight';
        const cupX = isRight ? faceW - 22.5 : 22.5;
        const cupYs =
          faceH > 1600
            ? [100, faceH * 0.36, faceH * 0.64, faceH - 100]
            : faceH > 950
              ? [100, faceH / 2, faceH - 100]
              : [100, faceH - 100];
        for (const cy of cupYs) {
          addHole('hinge-cup', 'inner', cupX, cy, 35, 12, 'Hinge cup Ø35');
        }
      } else if (p.role === 'bottom' || p.role === 'top' || p.role === 'rail') {
        // Only emit face holes for minifix cams or dowels (never bogus Ø8 holes for confirmat/screw)
        if (joinery === 'minifix' || joinery === 'dowel') {
          const camOffset = 34;
          const ys = faceH > 200 ? [37, faceH - 37] : [faceH / 2];
          for (const jy of ys) {
            if (joinery === 'minifix') {
              addHole('minifix-cam', 'inner', camOffset, jy, 15, 13, 'Minifix cam L');
              addHole('minifix-cam', 'inner', faceW - camOffset, jy, 15, 13, 'Minifix cam R');
            } else {
              addHole('dowel', 'inner', camOffset, jy, 8, 12, 'Dowel 8mm L');
              addHole('dowel', 'inner', faceW - camOffset, jy, 8, 12, 'Dowel 8mm R');
            }
          }
        }
        if (backMode === 'groove' && p.role !== 'rail') {
          grooves.push({
            id: `${p.id}-grv`,
            face: 'inner',
            x: 0,
            y: grooveOffset,
            w: faceW,
            h: backT,
            depth: grooveDepth,
            note: `Back groove ${backT}x${grooveDepth}mm`,
          });
        } else if (backMode === 'rebate' && rebateDepth > 0 && p.role !== 'rail') {
          grooves.push({
            id: `${p.id}-reb`,
            face: 'inner',
            x: 0,
            y: 0,
            w: faceW,
            h: backT,
            depth: rebateDepth,
            note: `Back rebate ${backT}x${rebateDepth}mm`,
          });
        }
      }

      if (holes.length > 0 || grooves.length > 0) {
        maps.push({
          partId: p.id,
          unitId: p.unitId,
          unitCode: p.unitCode,
          label: p.label,
          name: p.name,
          role: p.role,
          width: Math.round(faceW * 10) / 10,
          height: Math.round(faceH * 10) / 10,
          thickness: p.thickness,
          holes,
          grooves,
        });
      }
    }
  }

  return maps;
}

/** Layered AutoCAD R12 DXF export for a single panel's CNC machining map (mm). */
export function buildPanelDrillingDxf(map: PanelMachiningMap): string {
  const layerNames = new Set<string>(['PANEL', 'LABELS']);
  for (const h of map.holes) {
    layerNames.add(`DRILL_${Math.round(h.diameter)}_D${Math.round(h.depth)}`);
  }
  for (const g of map.grooves) {
    layerNames.add(`GROOVE_${Math.round(g.w)}_D${Math.round(g.depth)}`);
  }

  const layers = Array.from(layerNames);
  const lines: string[] = [
    '0', 'SECTION', '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1009',
    '9', '$INSUNITS', '70', '4',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LAYER', '70', String(layers.length),
  ];

  layers.forEach((name, idx) => {
    lines.push('0', 'LAYER', '2', name, '70', '0', '62', String((idx % 6) + 1), '6', 'CONTINUOUS');
  });
  lines.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');

  const rect = (layer: string, x: number, y: number, w: number, h: number) => {
    const seg = (x1: number, y1: number, x2: number, y2: number) => {
      lines.push('0', 'LINE', '8', layer, '10', x1.toFixed(2), '20', y1.toFixed(2), '30', '0', '11', x2.toFixed(2), '21', y2.toFixed(2), '31', '0');
    };
    seg(x, y, x + w, y);
    seg(x + w, y, x + w, y + h);
    seg(x + w, y + h, x, y + h);
    seg(x, y + h, x, y);
  };

  rect('PANEL', 0, 0, map.width, map.height);
  lines.push(
    '0', 'TEXT', '8', 'LABELS',
    '10', (map.width / 2).toFixed(2), '20', (map.height + 24).toFixed(2), '30', '0',
    '40', '18', '1', `${map.label} ${map.width}x${map.height}x${map.thickness}mm`
  );

  for (const h of map.holes) {
    const layer = `DRILL_${Math.round(h.diameter)}_D${Math.round(h.depth)}`;
    lines.push(
      '0', 'CIRCLE', '8', layer,
      '10', h.x.toFixed(2), '20', h.y.toFixed(2), '30', '0',
      '40', (h.diameter / 2).toFixed(2)
    );
  }

  for (const g of map.grooves) {
    const layer = `GROOVE_${Math.round(g.w)}_D${Math.round(g.depth)}`;
    rect(layer, g.x, g.y, g.w, g.h);
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n') + '\n';
}

export function buildMachiningCsv(maps: PanelMachiningMap[]): string {
  const rows: string[] = [
    'UnitCode,PartLabel,PanelW_mm,PanelH_mm,OpType,Face,X_mm,Y_mm,Diameter_mm,Depth_mm,GrooveW_mm,GrooveH_mm,Note',
  ];
  for (const m of maps) {
    for (const h of m.holes) {
      rows.push(
        [m.unitCode, m.label, m.width, m.height, h.kind, h.face, h.x, h.y, h.diameter, h.depth, '', '', `"${h.note}"`].join(',')
      );
    }
    for (const g of m.grooves) {
      rows.push(
        [m.unitCode, m.label, m.width, m.height, 'groove', g.face, g.x, g.y, '', g.depth, g.w, g.h, `"${g.note}"`].join(',')
      );
    }
  }
  return rows.join('\n');
}
