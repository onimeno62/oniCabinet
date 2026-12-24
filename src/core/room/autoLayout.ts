import type { ConstructionProfile, Placement, UnitTemplate, Wall } from '../model/types';
import { getWallLength } from './geometry';

export type AutoLayoutStyle = 'balanced' | 'storage' | 'compact';

export interface AutoLayoutOptions {
  wall: Wall;
  style: AutoLayoutStyle;
  includeUpper: boolean;
  includeSink: boolean;
  includeHob: boolean;
  includeTallOven: boolean;
  includeTallFridge: boolean;
  includeDishwasher: boolean;
  frontMaterialId: string;
  wallFrontMaterialId: string;
  bodyMaterialId: string;
  counterMaterialId: string;
  profile: ConstructionProfile;
  templates: UnitTemplate[];
}

export interface AutoLayoutProposal {
  placements: Placement[];
  usedBaseMm: number;
  wallLengthMm: number;
  fillerWidthMm: number;
  warnings: string[];
}

interface PlanSlot {
  templateId: string;
  width: number;
  elevation: number;
  depth: number;
  height: number;
  prefix: string;
  labelFa: string;
  extraParams?: Record<string, number | string | boolean>;
  frontMat: string;
}

/**
 * Pure deterministic wall-run kitchen auto-layout generator.
 * Places balanced base, appliance, tall, and upper cabinets aligned along any wall vector
 * and automatically calculates end filler strips to close residual wall gaps.
 */
export function generateWallAutoLayout(opts: AutoLayoutOptions): AutoLayoutProposal {
  const wallLen = getWallLength(opts.wall);
  const warnings: string[] = [];
  const tplMap = new Map(opts.templates.map((t) => [t.id, t]));

  const dx = opts.wall.b[0] - opts.wall.a[0];
  const dz = opts.wall.b[1] - opts.wall.a[1];
  const wallAngleRad = Math.atan2(dz, dx);
  // Three.js rotationY = -wallAngleRad maps local +X along wall a->b and local +Z inward
  const rotDeg = Math.round((-wallAngleRad * 180) / Math.PI);
  const ux = dx / Math.max(1, wallLen);
  const uz = dz / Math.max(1, wallLen);

  const baseSlots: PlanSlot[] = [];
  const upperSlots: PlanSlot[] = [];

  if (opts.includeTallFridge && tplMap.has('tall-fridge')) {
    baseSlots.push({
      templateId: 'tall-fridge',
      width: 900,
      elevation: 0,
      depth: 650,
      height: 2220,
      prefix: 'T',
      labelFa: 'باکس یخچال',
      frontMat: opts.frontMaterialId,
    });
  }
  if (opts.includeTallOven && tplMap.has('tall-oven')) {
    baseSlots.push({
      templateId: 'tall-oven',
      width: 600,
      elevation: 0,
      depth: 580,
      height: 2220,
      prefix: 'T',
      labelFa: 'ایستاده فر',
      frontMat: opts.frontMaterialId,
    });
  }

  const baseStartUpperOffset = baseSlots.reduce((s, x) => s + x.width, 0);

  if (opts.includeDishwasher && tplMap.has('base-dishwasher')) {
    baseSlots.push({
      templateId: 'base-dishwasher',
      width: 600,
      elevation: 0,
      depth: 560,
      height: 870,
      prefix: 'K',
      labelFa: 'فضای ظرفشویی',
      frontMat: opts.frontMaterialId,
    });
    if (opts.includeUpper) {
      upperSlots.push({
        templateId: 'wall-simple',
        width: 600,
        elevation: 1500,
        depth: 320,
        height: 720,
        prefix: 'W',
        labelFa: 'دیواری ۶۰',
        extraParams: { shelves: 1, doors: 2 },
        frontMat: opts.wallFrontMaterialId,
      });
    }
  }

  if (opts.includeSink && tplMap.has('base-sink')) {
    const w = opts.style === 'compact' ? 800 : 900;
    baseSlots.push({
      templateId: 'base-sink',
      width: w,
      elevation: 0,
      depth: 560,
      height: 870,
      prefix: 'K',
      labelFa: 'زیرسینک',
      extraParams: { doors: 2 },
      frontMat: opts.frontMaterialId,
    });
    if (opts.includeUpper) {
      upperSlots.push({
        templateId: 'wall-simple',
        width: w,
        elevation: 1500,
        depth: 320,
        height: 720,
        prefix: 'W',
        labelFa: 'دیواری آبچکان',
        extraParams: { shelves: 1, doors: 2 },
        frontMat: opts.wallFrontMaterialId,
      });
    }
  }

  // Work-prep drawer base between sink and hob for balanced ergonomics
  const usedSoFar = baseSlots.reduce((s, x) => s + x.width, 0);
  const hobW = opts.includeHob ? (opts.style === 'compact' ? 800 : 900) : 0;
  const remainingBeforePrep = wallLen - usedSoFar - hobW;

  if (remainingBeforePrep >= 550 && tplMap.has('base-drawers')) {
    const prepW =
      opts.style === 'storage' && remainingBeforePrep >= 1400
        ? 800
        : remainingBeforePrep >= 900
          ? 600
          : 500;
    baseSlots.push({
      templateId: 'base-drawers',
      width: prepW,
      elevation: 0,
      depth: 560,
      height: 870,
      prefix: 'K',
      labelFa: 'کشوی سه‌طبقه',
      extraParams: { drawers: 3 },
      frontMat: opts.frontMaterialId,
    });
    if (opts.includeUpper) {
      upperSlots.push({
        templateId: 'wall-simple',
        width: prepW,
        elevation: 1500,
        depth: 320,
        height: 720,
        prefix: 'W',
        labelFa: 'دیواری',
        extraParams: { shelves: 1, doors: prepW >= 600 ? 2 : 1 },
        frontMat: opts.wallFrontMaterialId,
      });
    }
  }

  if (opts.includeHob && tplMap.has('base-stove')) {
    baseSlots.push({
      templateId: 'base-stove',
      width: hobW,
      elevation: 0,
      depth: 560,
      height: 870,
      prefix: 'K',
      labelFa: 'زیرگاز',
      extraParams: { drawers: 2 },
      frontMat: opts.frontMaterialId,
    });
    if (opts.includeUpper && tplMap.has('wall-hood')) {
      upperSlots.push({
        templateId: 'wall-hood',
        width: hobW,
        elevation: 1620,
        depth: 320,
        height: 600,
        prefix: 'W',
        labelFa: 'کابینت هود',
        extraParams: { doors: 2 },
        frontMat: opts.wallFrontMaterialId,
      });
    }
  }

  // Fill remaining space with standard base cabinets
  let cursor = baseSlots.reduce((s, x) => s + x.width, 0);
  while (wallLen - cursor >= 400 && tplMap.has('base-simple')) {
    const avail = wallLen - cursor;
    const w = avail >= 850 ? 600 : avail >= 600 ? Math.floor(avail / 50) * 50 : Math.min(avail, 450);
    if (w < 300) break;
    baseSlots.push({
      templateId: 'base-simple',
      width: w,
      elevation: 0,
      depth: 560,
      height: 870,
      prefix: 'K',
      labelFa: 'زمینی ساده',
      extraParams: { shelves: 1, doors: w >= 600 ? 2 : 1 },
      frontMat: opts.frontMaterialId,
    });
    if (opts.includeUpper && tplMap.has('wall-simple')) {
      upperSlots.push({
        templateId: 'wall-simple',
        width: w,
        elevation: 1500,
        depth: 320,
        height: 720,
        prefix: 'W',
        labelFa: 'دیواری ساده',
        extraParams: { shelves: 1, doors: w >= 600 ? 2 : 1 },
        frontMat: opts.wallFrontMaterialId,
      });
    }
    cursor += w;
  }

  let fillerWidthMm = 0;
  if (cursor > wallLen) {
    warnings.push(`طول کابینت‌های انتخاب‌شده (${Math.round(cursor)}mm) بیشتر از طول دیوار (${Math.round(wallLen)}mm) است.`);
  } else {
    const residual = Math.round(wallLen - cursor);
    if (residual >= 30 && residual < 300 && tplMap.has('trim-filler')) {
      fillerWidthMm = residual;
      baseSlots.push({
        templateId: 'trim-filler',
        width: residual,
        elevation: 0,
        depth: 560,
        height: 770,
        prefix: 'F',
        labelFa: 'فیلر انتهایی',
        frontMat: opts.frontMaterialId,
      });
    } else if (residual >= 300) {
      warnings.push(`فضای خالی باقیمانده: ${residual}mm`);
    }
  }

  const placements: Placement[] = [];
  const counters: Record<string, number> = { K: 0, W: 0, T: 0, F: 0 };
  const stamp = Date.now();

  const emitSlot = (slot: PlanSlot, distAlong: number, seq: number) => {
    counters[slot.prefix] = (counters[slot.prefix] ?? 0) + 1;
    const code = `${slot.prefix}${String(counters[slot.prefix]).padStart(2, '0')}`;
    const id = `auto-${stamp}-${seq}-${Math.floor(Math.random() * 1000)}`;
    placements.push({
      id,
      wallId: opts.wall.id,
      position: [
        Math.round(opts.wall.a[0] + ux * distAlong),
        slot.elevation,
        Math.round(opts.wall.a[1] + uz * distAlong),
      ],
      rotationY: rotDeg,
      unit: {
        id: `u-${id}`,
        code,
        name: slot.labelFa,
        templateId: slot.templateId,
        profileId: opts.profile.id,
        params: {
          width: slot.width,
          height: slot.height,
          depth: slot.depth,
          ...(slot.extraParams ?? {}),
        },
        materialMap: {
          body: opts.bodyMaterialId,
          shelf: opts.bodyMaterialId,
          drawerBox: opts.bodyMaterialId,
          back: 'mat-hdf-white-3',
          front: slot.frontMat,
          countertop: opts.counterMaterialId,
        },
      },
    });
  };

  let seq = 0;
  let bDist = 0;
  for (const s of baseSlots) {
    emitSlot(s, bDist, ++seq);
    bDist += s.width;
  }

  let uDist = baseStartUpperOffset;
  for (const s of upperSlots) {
    emitSlot(s, uDist, ++seq);
    uDist += s.width;
  }

  return {
    placements,
    usedBaseMm: Math.round(bDist),
    wallLengthMm: Math.round(wallLen),
    fillerWidthMm,
    warnings,
  };
}
