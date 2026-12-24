import type { ConstructionProfile, Material, Part } from '../model/types';

export interface NestedRect {
  partId: string;
  label: string;
  name: string;
  unitCode: string;
  x: number;
  y: number;
  w: number; // along sheet length (X)
  h: number; // along sheet width (Y)
  rotated: boolean;
  grain: 'length' | 'width' | 'none';
}

export interface FreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CutStep {
  step: number;
  axis: 'V' | 'H'; // V = vertical rip cut (constant X), H = horizontal cross cut (constant Y)
  pos: number; // X for V, Y for H
  start: number; // Y1 for V, X1 for H
  end: number; // Y2 for V, X2 for H
  length: number;
  note: string;
}

export interface NestedSheet {
  index: number;
  materialId: string;
  materialName: string;
  materialColor: string;
  sheetLength: number;
  sheetWidth: number;
  trim: { top: number; bottom: number; left: number; right: number };
  kerf: number;
  isOffcut?: boolean;
  offcutId?: string;
  placements: NestedRect[];
  offcuts: FreeRect[];
  cutSteps: CutStep[];
  usedAreaM2: number;
  totalAreaM2: number;
  utilizationPercent: number;
}

export type NestingStrategy = 'balanced' | 'rip-first' | 'cross-first';

export interface ReusableOffcut {
  id: string;
  materialId: string;
  materialName: string;
  sheetIndex: number;
  w: number;
  h: number;
  areaM2: number;
  note?: string;
}

export interface NestingResult {
  strategy: NestingStrategy;
  sheets: NestedSheet[];
  sheetsByMaterial: Record<string, number>;
  usedOffcutIds: string[];
  savedAreaM2: number;
  reusableOffcuts: ReusableOffcut[];
  unplacedParts: { label: string; name: string; length: number; width: number; materialName: string }[];
  overallUtilizationPercent: number;
}

interface PackItem {
  partId: string;
  label: string;
  name: string;
  unitCode: string;
  length: number;
  width: number;
  canRotate: boolean;
  grain: 'length' | 'width' | 'none';
}

/**
 * Pure deterministic guillotine sheet packer.
 * Respects saw kerf, sheet edge trims, and grain rotation locks.
 */
export function runGuillotineNesting(
  parts: Part[],
  materials: Material[],
  profile: ConstructionProfile,
  strategy: NestingStrategy = 'balanced',
  stockOffcuts: ReusableOffcut[] = []
): NestingResult {
  const matMap = new Map<string, Material>();
  for (const m of materials) matMap.set(m.id, m);

  const kerf = Math.max(0, profile.saw.kerf);
  const trim = profile.saw.trim;

  // Group parts by material (excluding countertops which are linear slabs)
  const byMat = new Map<string, PackItem[]>();
  for (const p of parts) {
    if (p.role === 'countertop') continue;
    const mat = matMap.get(p.materialId);
    if (!mat) continue;
    const list = byMat.get(p.materialId) ?? [];
    for (let q = 0; q < p.qty; q++) {
      list.push({
        partId: p.qty > 1 ? `${p.id}#${q}` : p.id,
        label: p.label,
        name: p.name,
        unitCode: p.unitCode,
        length: p.cut.length,
        width: p.cut.width,
        canRotate: !(mat.grain && p.grain !== 'none'),
        grain: p.grain,
      });
    }
    byMat.set(p.materialId, list);
  }

  const allSheets: NestedSheet[] = [];
  const sheetsByMaterial: Record<string, number> = {};
  const usedOffcutIds: string[] = [];
  let savedAreaM2 = 0;
  const unplacedParts: NestingResult['unplacedParts'] = [];

  for (const [matId, items] of byMat.entries()) {
    const mat = matMap.get(matId)!;
    const usableW = Math.max(10, mat.sheetLength - trim.left - trim.right);
    const usableH = Math.max(10, mat.sheetWidth - trim.top - trim.bottom);

    // Sort by area desc, then longest side desc (deterministic FFD heuristic)
    items.sort((a, b) => {
      const areaDiff = b.length * b.width - a.length * a.width;
      if (areaDiff !== 0) return areaDiff;
      return Math.max(b.length, b.width) - Math.max(a.length, a.width);
    });

    interface OpenSheet {
      placements: NestedRect[];
      freeRects: FreeRect[];
      cutSteps: CutStep[];
      isOffcut?: boolean;
      offcutId?: string;
      sheetLength: number;
      sheetWidth: number;
    }
    const openSheets: OpenSheet[] = [];

    // Seed matching saved workshop remnants smallest-first (best-fit remnant reuse)
    const matRemnants = stockOffcuts
      .filter((o) => o.materialId === matId && o.w >= 120 && o.h >= 120)
      .slice()
      .sort((a, b) => a.w * a.h - b.w * b.h);
    const remnantSheets: OpenSheet[] = matRemnants.map((o) => ({
      placements: [],
      freeRects: [{ x: 0, y: 0, w: o.w, h: o.h }],
      cutSteps: [],
      isOffcut: true,
      offcutId: o.id,
      sheetLength: o.w,
      sheetWidth: o.h,
    }));

    const tryPlace = (sheet: OpenSheet, item: PackItem): boolean => {
      let bestScore = Infinity;
      let bestIdx = -1;
      let bestRot = false;
      let bestW = 0;
      let bestH = 0;

      for (let i = 0; i < sheet.freeRects.length; i++) {
        const fr = sheet.freeRects[i];
        const orientations: Array<{ w: number; h: number; rot: boolean }> = [
          { w: item.length, h: item.width, rot: false },
        ];
        if (item.canRotate && item.length !== item.width) {
          orientations.push({ w: item.width, h: item.length, rot: true });
        }

        for (const o of orientations) {
          if (o.w <= fr.w + 1e-6 && o.h <= fr.h + 1e-6) {
            // Best Short Side Fit (BSSF)
            const leftover = Math.min(fr.w - o.w, fr.h - o.h);
            const wasteArea = fr.w * fr.h - o.w * o.h;
            const score = leftover * 10000 + wasteArea * 0.001;
            if (score < bestScore) {
              bestScore = score;
              bestIdx = i;
              bestRot = o.rot;
              bestW = o.w;
              bestH = o.h;
            }
          }
        }
      }

      if (bestIdx === -1) return false;

      const fr = sheet.freeRects.splice(bestIdx, 1)[0];
      sheet.placements.push({
        partId: item.partId,
        label: item.label,
        name: item.name,
        unitCode: item.unitCode,
        x: Math.round(fr.x * 10) / 10,
        y: Math.round(fr.y * 10) / 10,
        w: bestW,
        h: bestH,
        rotated: bestRot,
        grain: item.grain,
      });

      // Guillotine split (maximize larger remaining continuous offcut) & record exact saw steps
      const remRight = fr.w - bestW - kerf;
      const remTop = fr.h - bestH - kerf;

      const recordCut = (axis: 'V' | 'H', pos: number, start: number, end: number, note: string) => {
        const len = Math.round(end - start);
        if (len <= 0) return;
        sheet.cutSteps.push({
          step: sheet.cutSteps.length + 1,
          axis,
          pos: Math.round(pos * 10) / 10,
          start: Math.round(start * 10) / 10,
          end: Math.round(end * 10) / 10,
          length: len,
          note,
        });
      };

      if (remRight > 0 && remTop > 0) {
        const verticalFirst =
          strategy === 'rip-first'
            ? true
            : strategy === 'cross-first'
              ? false
              : remRight * fr.h >= fr.w * remTop;
        if (verticalFirst) {
          // Vertical split first (rip cut along full free height)
          recordCut('V', fr.x + bestW + kerf / 2, fr.y, fr.y + fr.h, `${item.label} (برش طولی)`);
          recordCut('H', fr.y + bestH + kerf / 2, fr.x, fr.x + bestW, `${item.label} (برش عرضی)`);
          sheet.freeRects.push({ x: fr.x + bestW + kerf, y: fr.y, w: remRight, h: fr.h });
          sheet.freeRects.push({ x: fr.x, y: fr.y + bestH + kerf, w: bestW, h: remTop });
        } else {
          // Horizontal split first (cross cut along full free width)
          recordCut('H', fr.y + bestH + kerf / 2, fr.x, fr.x + fr.w, `${item.label} (برش عرضی)`);
          recordCut('V', fr.x + bestW + kerf / 2, fr.y, fr.y + bestH, `${item.label} (برش طولی)`);
          sheet.freeRects.push({ x: fr.x, y: fr.y + bestH + kerf, w: fr.w, h: remTop });
          sheet.freeRects.push({ x: fr.x + bestW + kerf, y: fr.y, w: remRight, h: bestH });
        }
      } else if (remRight > 0) {
        recordCut('V', fr.x + bestW + kerf / 2, fr.y, fr.y + fr.h, `${item.label} (برش طولی)`);
        sheet.freeRects.push({ x: fr.x + bestW + kerf, y: fr.y, w: remRight, h: fr.h });
      } else if (remTop > 0) {
        recordCut('H', fr.y + bestH + kerf / 2, fr.x, fr.x + fr.w, `${item.label} (برش عرضی)`);
        sheet.freeRects.push({ x: fr.x, y: fr.y + bestH + kerf, w: fr.w, h: remTop });
      }

      return true;
    };

    for (const item of items) {
      const fitsNormal = item.length <= usableW && item.width <= usableH;
      const fitsRotated = item.canRotate && item.width <= usableW && item.length <= usableH;
      if (!fitsNormal && !fitsRotated) {
        unplacedParts.push({
          label: item.label,
          name: item.name,
          length: item.length,
          width: item.width,
          materialName: mat.name.fa,
        });
        continue;
      }

      let placed = false;
      // 1) Try saved workshop remnants first (smallest-area-first already sorted)
      for (const rs of remnantSheets) {
        if (tryPlace(rs, item)) {
          placed = true;
          break;
        }
      }
      // 2) Try already-open fresh full sheets
      if (!placed) {
        for (const s of openSheets) {
          if (tryPlace(s, item)) {
            placed = true;
            break;
          }
        }
      }
      // 3) Open a brand-new full sheet
      if (!placed) {
        const fresh: OpenSheet = {
          placements: [],
          freeRects: [{ x: trim.left, y: trim.top, w: usableW, h: usableH }],
          cutSteps: [],
          isOffcut: false,
          sheetLength: mat.sheetLength,
          sheetWidth: mat.sheetWidth,
        };
        if (tryPlace(fresh, item)) {
          openSheets.push(fresh);
        }
      }
    }

    const usedRemnants = remnantSheets.filter((rs) => rs.placements.length > 0);
    // Count ONLY fresh full sheets toward purchase/costing sheetsByMaterial
    sheetsByMaterial[matId] = openSheets.length;

    // Push used remnants first so saw operator cuts leftovers before breaking a fresh sheet
    const orderedSheets = [...usedRemnants, ...openSheets];
    orderedSheets.forEach((s, idx) => {
      const sheetLen = s.sheetLength;
      const sheetWid = s.sheetWidth;
      const sheetAreaM2 = (sheetLen * sheetWid) / 1_000_000;
      const usedM2 = s.placements.reduce((sum, p) => sum + (p.w * p.h) / 1_000_000, 0);
      if (s.isOffcut && s.offcutId) {
        usedOffcutIds.push(s.offcutId);
        savedAreaM2 += usedM2;
      }
      const offcuts = s.freeRects
        .filter((r) => r.w >= 120 && r.h >= 120)
        .sort((a, b) => b.w * b.h - a.w * a.h);
      allSheets.push({
        index: idx + 1,
        materialId: matId,
        materialName: mat.name.fa,
        materialColor: mat.color,
        sheetLength: sheetLen,
        sheetWidth: sheetWid,
        trim: s.isOffcut ? { top: 0, bottom: 0, left: 0, right: 0 } : trim,
        kerf,
        isOffcut: s.isOffcut,
        offcutId: s.offcutId,
        placements: s.placements,
        offcuts,
        cutSteps: s.cutSteps,
        usedAreaM2: Math.round(usedM2 * 100) / 100,
        totalAreaM2: Math.round(sheetAreaM2 * 100) / 100,
        utilizationPercent: Math.round((usedM2 / Math.max(0.01, sheetAreaM2)) * 1000) / 10,
      });
    });
  }

  const reusableOffcuts: ReusableOffcut[] = [];
  for (const sh of allSheets) {
    if (sh.isOffcut) continue;
    sh.offcuts.forEach((o, oi) => {
      if (o.w >= 200 && o.h >= 200) {
        reusableOffcuts.push({
          id: `${sh.materialId}-s${sh.index}-o${oi + 1}`,
          materialId: sh.materialId,
          materialName: sh.materialName,
          sheetIndex: sh.index,
          w: Math.round(o.w),
          h: Math.round(o.h),
          areaM2: Math.round(((o.w * o.h) / 1_000_000) * 100) / 100,
        });
      }
    });
  }
  reusableOffcuts.sort((a, b) => b.areaM2 - a.areaM2);

  const sumUsed = allSheets.reduce((s, sh) => s + sh.usedAreaM2, 0);
  const sumTotal = allSheets.reduce((s, sh) => s + sh.totalAreaM2, 0);

  return {
    strategy,
    sheets: allSheets,
    sheetsByMaterial,
    usedOffcutIds,
    savedAreaM2: Math.round(savedAreaM2 * 100) / 100,
    reusableOffcuts,
    unplacedParts,
    overallUtilizationPercent: sumTotal > 0 ? Math.round((sumUsed / sumTotal) * 1000) / 10 : 0,
  };
}
