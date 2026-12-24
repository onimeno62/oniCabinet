import type { Part, Room, UnitTemplate } from '../model/types';
import { getApplianceCutoutSpec } from './cutouts';
import { getUnitDims } from './geometry';

export interface SlabCutout {
  sourceUnitCode: string;
  appliance: 'sink' | 'hob';
  x: number; // slab-local X (mm)
  z: number; // slab-local Z (mm)
  w: number;
  d: number;
  radius: number;
}

export interface SlabSeam {
  kind: 'max-length-butt' | 'l-corner-miter';
  worldX: number;
  worldZ: number;
  elevationY: number;
  warning?: string;
}

export interface MergedCountertopSlab {
  id: string;
  runLabel: string;
  unitIds: string[];
  unitCodes: string[];
  worldX: number; // start corner in world mm
  worldZ: number;
  elevationY: number; // underside Y in mm
  rotationY: number; // deg
  length: number; // local X span
  depth: number; // local Z span (includes front overhang)
  thickness: number;
  materialId: string;
  cutouts: SlabCutout[];
  splitOffsets: number[]; // local X positions where max-length butt joints occur
}

export interface MergedCountertopResult {
  slabs: MergedCountertopSlab[];
  seams: SlabSeam[];
  warnings: string[];
}

interface CounterPiece {
  plId: string;
  unitId: string;
  unitCode: string;
  tpl: UnitTemplate;
  rotY: number;
  posX: number;
  posY: number;
  posZ: number;
  width: number;
  depth: number;
  slabDepth: number;
  thickness: number;
  materialId: string;
  overhang: number;
}

/**
 * Pure detector that merges collinear contiguous base-cabinet countertops into continuous
 * slab runs up to maxSlabLength (default 3660mm stone/Corian standard), avoiding cutouts at seams.
 */
export function computeMergedCountertops(
  room: Room,
  templates: UnitTemplate[],
  partsByPlacement: Map<string, Part[]>,
  maxSlabLength = 3660
): MergedCountertopResult {
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  const pieces: CounterPiece[] = [];

  for (const pl of room.placements) {
    const tpl = tplMap.get(pl.unit.templateId);
    if (!tpl?.hasCountertop) continue;
    const parts = partsByPlacement.get(pl.id) ?? [];
    const ct = parts.find((p) => p.role === 'countertop');
    if (!ct) continue;
    const dims = getUnitDims(pl, tpl);
    const overhang = Math.max(0, ct.mesh.size[2] - dims.d);
    pieces.push({
      plId: pl.id,
      unitId: pl.unit.id,
      unitCode: pl.unit.code,
      tpl,
      rotY: Math.round(pl.rotationY),
      posX: pl.position[0],
      posY: pl.position[1] + ct.mesh.pos[1],
      posZ: pl.position[2],
      width: dims.w,
      depth: dims.d,
      slabDepth: ct.mesh.size[2],
      thickness: ct.mesh.size[1],
      materialId: ct.materialId,
      overhang,
    });
  }

  // Group by rotationY (axis-aligned runs) and back-edge plane coordinate + elevation
  const groups = new Map<string, CounterPiece[]>();
  for (const pc of pieces) {
    const normRot = ((pc.rotY % 360) + 360) % 360;
    const rad = (normRot * Math.PI) / 180;
    const nx = Math.round(Math.sin(rad));
    const nz = Math.round(Math.cos(rad));
    // Signed distance along normal
    const planeDist = Math.round((pc.posX * nx + pc.posZ * nz) / 20) * 20;
    const elev = Math.round(pc.posY / 10) * 10;
    const key = `${normRot}|${planeDist}|${elev}|${pc.materialId}`;
    const list = groups.get(key) ?? [];
    list.push(pc);
    groups.set(key, list);
  }

  const slabs: MergedCountertopSlab[] = [];
  const seams: SlabSeam[] = [];
  const warnings: string[] = [];
  let slabIdx = 0;

  for (const [, group] of groups.entries()) {
    const ref = group[0];
    const rad = (ref.rotY * Math.PI) / 180;
    const ux = Math.cos(rad); // local +X unit vector in world XZ
    const uz = -Math.sin(rad);

    // Project along local +X axis
    const sorted = [...group].sort(
      (a, b) => a.posX * ux + a.posZ * uz - (b.posX * ux + b.posZ * uz)
    );

    const runs: CounterPiece[][] = [];
    for (const pc of sorted) {
      const prevRun = runs[runs.length - 1];
      if (!prevRun) {
        runs.push([pc]);
        continue;
      }
      const last = prevRun[prevRun.length - 1];
      const lastEnd = last.posX * ux + last.posZ * uz + last.width;
      const curStart = pc.posX * ux + pc.posZ * uz;
      if (Math.abs(curStart - lastEnd) <= 30) {
        prevRun.push(pc);
      } else {
        runs.push([pc]);
      }
    }

    for (const run of runs) {
      slabIdx++;
      const origin = run[0];
      const totalLen =
        run[run.length - 1].posX * ux +
        run[run.length - 1].posZ * uz +
        run[run.length - 1].width -
        (origin.posX * ux + origin.posZ * uz);
      const maxDepth = Math.max(...run.map((p) => p.slabDepth));
      const cutouts: SlabCutout[] = [];

      for (const pc of run) {
        if (pc.tpl.appliance === 'sink' || pc.tpl.appliance === 'hob') {
          const offsetAlong =
            pc.posX * ux + pc.posZ * uz - (origin.posX * ux + origin.posZ * uz);
          const spec = getApplianceCutoutSpec(pc.tpl.appliance, pc.width, pc.depth, pc.overhang);
          cutouts.push({
            sourceUnitCode: pc.unitCode,
            appliance: pc.tpl.appliance,
            x: offsetAlong + spec.cutout.x,
            z: spec.cutout.z,
            w: spec.cutout.w,
            d: spec.cutout.d,
            radius: spec.cutout.radius,
          });
        }
      }

      // Compute split offsets if exceeding standard slab length (3660mm)
      const splitOffsets: number[] = [];
      if (totalLen > maxSlabLength) {
        let cursor = maxSlabLength;
        while (cursor < totalLen - 150) {
          let splitX = cursor;
          const conflict = cutouts.find((c) => splitX > c.x - 100 && splitX < c.x + c.w + 100);
          if (conflict) {
            // Try pulling back left of cutout
            splitX = Math.max(200, conflict.x - 120);
            warnings.push(
              `درز صفحه ${origin.unitCode} نزدیک برش ${conflict.sourceUnitCode} جابه‌جا شد (${Math.round(splitX)}mm).`
            );
          }
          splitOffsets.push(Math.round(splitX));
          seams.push({
            kind: 'max-length-butt',
            worldX: origin.posX + ux * splitX,
            worldZ: origin.posZ + uz * splitX,
            elevationY: origin.posY + origin.thickness,
          });
          cursor = splitX + maxSlabLength;
        }
      }

      slabs.push({
        id: `slab-${slabIdx}`,
        runLabel: `Slab #${slabIdx} (${run[0].unitCode}–${run[run.length - 1].unitCode})`,
        unitIds: run.map((p) => p.unitId),
        unitCodes: run.map((p) => p.unitCode),
        worldX: origin.posX,
        worldZ: origin.posZ,
        elevationY: origin.posY,
        rotationY: origin.rotY,
        length: Math.round(totalLen),
        depth: Math.round(maxDepth),
        thickness: origin.thickness,
        materialId: origin.materialId,
        cutouts,
        splitOffsets,
      });
    }
  }

  // Detect perpendicular L-corner joints between slab runs
  for (let i = 0; i < slabs.length; i++) {
    for (let j = i + 1; j < slabs.length; j++) {
      const a = slabs[i];
      const b = slabs[j];
      const dRot = Math.abs((((a.rotationY - b.rotationY) % 360) + 360) % 360);
      if (Math.abs(dRot - 90) > 10 && Math.abs(dRot - 270) > 10) continue;

      const radA = (a.rotationY * Math.PI) / 180;
      const aEnd: [number, number] = [
        a.worldX + Math.cos(radA) * a.length,
        a.worldZ - Math.sin(radA) * a.length,
      ];
      const dist = Math.min(
        Math.hypot(aEnd[0] - b.worldX, aEnd[1] - b.worldZ),
        Math.hypot(a.worldX - b.worldX, a.worldZ - b.worldZ)
      );
      if (dist <= 700) {
        seams.push({
          kind: 'l-corner-miter',
          worldX: (aEnd[0] + b.worldX) / 2,
          worldZ: (aEnd[1] + b.worldZ) / 2,
          elevationY: a.elevationY + a.thickness,
        });
      }
    }
  }

  return { slabs, seams, warnings };
}
