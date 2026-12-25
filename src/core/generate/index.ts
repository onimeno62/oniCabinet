import type {
  Catalogs,
  ConstructionProfile,
  GenerateResult,
  HardwareLine,
  Material,
  Part,
  PartEdges,
  UnitInstance,
  UnitTemplate,
  Warning,
} from '../model/types';
import { evalBoolean, evalNumber, type EvalEnv } from '../params/expr';

function roundByProfile(value: number, mode: 'nearest' | 'up' | 'down', step: number): number {
  if (step <= 0 || !Number.isFinite(value)) return value;
  const scaled = value / step;
  if (mode === 'up') return Math.ceil(scaled - 1e-9) * step;
  if (mode === 'down') return Math.floor(scaled + 1e-9) * step;
  return Math.round(scaled) * step;
}

function roundInternal(v: number): number {
  return Math.round(v * 100) / 100;
}

function resolveEdgeId(spec: string | undefined, profile: ConstructionProfile): string | null {
  if (!spec || spec === 'none') return null;
  if (spec === 'default') return profile.edgeBanding.defaultBandId || null;
  if (spec === 'thick') return profile.edgeBanding.thickBandId || profile.edgeBanding.defaultBandId || null;
  return spec;
}

function getEdgeThickness(
  bandId: string | null,
  profile: ConstructionProfile,
  catalogs: Catalogs
): number {
  if (!bandId) return 0;
  const band = catalogs.edgeBands.find((e) => e.id === bandId);
  return band ? band.thickness : profile.edgeBanding.defaultThickness;
}

/**
 * Pure deterministic hash for caching generate() output.
 */
function cacheKey(
  unit: UnitInstance,
  template: UnitTemplate,
  profile: ConstructionProfile,
  catalogs: Catalogs
): string {
  return JSON.stringify({
    id: unit.id,
    code: unit.code,
    name: unit.name,
    dp: unit.doorProfile ?? 'flat',
    u: unit.params,
    m: unit.materialMap,
    o: unit.overrides,
    t: {
      id: template.id,
      cat: template.category,
      ct: template.hasCountertop,
      ap: template.appliance,
      ac: template.accessories,
      el: template.defaultElevation,
      pn: template.panels,
      hw: template.hardware,
      cn: template.constraints,
    },
    p: profile,
    c: {
      m: catalogs.materials.map((m) => [m.id, m.thickness, m.sheetLength, m.sheetWidth, m.grain]),
      e: catalogs.edgeBands.map((e) => [e.id, e.thickness]),
    },
  });
}

const generateCache = new Map<string, GenerateResult>();

export function clearGenerateCache(): void {
  generateCache.clear();
}

export function buildProfileEnv(
  unit: UnitInstance,
  template: UnitTemplate,
  profile: ConstructionProfile
): EvalEnv {
  const env: EvalEnv = {};

  // Populate template defaults first, then instance overrides
  for (const pd of template.params) {
    env[pd.key] = pd.default;
  }
  for (const [k, v] of Object.entries(unit.params)) {
    env[k] = v;
  }

  // Construction profile variables (03-DATA-MODEL & 04-CONSTRUCTION-PROFILE)
  const backModeNum =
    profile.backPanel.mode === 'surface' ? 1 : profile.backPanel.mode === 'groove' ? 2 : 0;
  const backInset =
    profile.backPanel.mode === 'groove'
      ? profile.backPanel.grooveOffset + profile.thickness.back
      : profile.backPanel.mode === 'rebate'
        ? profile.thickness.back
        : 0;
  const backRebate =
    profile.backPanel.mode === 'surface'
      ? 0
      : profile.backPanel.mode === 'groove'
        ? Math.max(0, profile.thickness.body - profile.backPanel.grooveDepth)
        : profile.backPanel.rebate;

  env.t = profile.thickness.body;
  env.tBack = profile.thickness.back;
  env.tFront = profile.thickness.front;
  env.tShelf = profile.thickness.shelf;
  env.tDrawer = profile.thickness.drawerBox;
  env.plinth = profile.plinth.height;
  env.plinthSetback = profile.plinth.setbackFront;
  env.plinthIsPanel = profile.plinth.style === 'panel' ? 1 : 0;
  env.backMode = backModeNum;
  env.backInset = backInset;
  env.backRebate = backRebate;
  env.grooveOffset = profile.backPanel.grooveOffset;
  env.grooveDepth = profile.backPanel.grooveDepth;
  env.shelfGap = profile.shelf.gapSide;
  env.shelfSetback = profile.shelf.setbackFront;
  env.frontGap = profile.fronts.gap;
  env.edgeGapTop = profile.fronts.edgeGapTop;
  env.edgeGapBottom = profile.fronts.edgeGapBottom;
  env.edgeGapSide = profile.fronts.edgeGapSide;
  env.counterT = profile.defaults.counterThickness;
  env.counterOverhang = profile.defaults.counterOverhang;
  env.i = 0;

  return env;
}

function findMaterial(
  role: string,
  unit: UnitInstance,
  catalogs: Catalogs,
  desiredThickness?: number
): Material | undefined {
  const mappedId = unit.materialMap[role] ?? unit.materialMap.body;
  if (mappedId) {
    const found = catalogs.materials.find((m) => m.id === mappedId);
    if (found) return found;
  }
  if (role === 'back') {
    if (desiredThickness !== undefined) {
      const exact = catalogs.materials.find(
        (m) => m.isBackPanel && Math.abs(m.thickness - desiredThickness) < 0.5
      );
      if (exact) return exact;
    }
    return catalogs.materials.find((m) => m.isBackPanel) ?? catalogs.materials[0];
  }
  if (role === 'countertop') {
    return catalogs.materials.find((m) => m.isCountertop) ?? catalogs.materials[0];
  }
  if (desiredThickness !== undefined) {
    const exact = catalogs.materials.find(
      (m) => !m.isBackPanel && !m.isCountertop && Math.abs(m.thickness - desiredThickness) < 0.5
    );
    if (exact) return exact;
  }
  return catalogs.materials[0];
}

/**
 * Pure, deterministic parametric cabinet generator:
 *   generate(unit, template, profile, catalogs) -> { parts, hardware, warnings }
 */
export function generate(
  unit: UnitInstance,
  template: UnitTemplate,
  profile: ConstructionProfile,
  catalogs: Catalogs
): GenerateResult {
  const key = cacheKey(unit, template, profile, catalogs);
  const cached = generateCache.get(key);
  if (cached) return cached;

  const parts: Part[] = [];
  const hardware: HardwareLine[] = [];
  const warnings: Warning[] = [];
  const baseEnv = buildProfileEnv(unit, template, profile);

  // Evaluate template constraints
  if (template.constraints) {
    template.constraints.forEach((c, idx) => {
      const check = evalBoolean(c.expr, baseEnv);
      if (check.error) {
        warnings.push({
          id: `${unit.id}-constraint-err-${idx}`,
          severity: 'warning',
          code: 'CONSTRAINT_EXPR_ERROR',
          unitId: unit.id,
          unitCode: unit.code,
          message: { fa: `خطا در عبارت محدودیت: ${check.error}`, en: `Constraint error: ${check.error}` },
        });
      } else if (!check.value) {
        warnings.push({
          id: `${unit.id}-constraint-${idx}`,
          severity: 'warning',
          code: 'CONSTRAINT_VIOLATION',
          unitId: unit.id,
          unitCode: unit.code,
          message: c.message,
        });
      }
    });
  }

  let partCounter = 1;

  for (const pdef of template.panels) {
    if (pdef.when) {
      const cond = evalBoolean(pdef.when, baseEnv);
      if (cond.error) {
        warnings.push({
          id: `${unit.id}-${pdef.id}-when`,
          severity: 'error',
          code: 'EXPR_ERROR',
          unitId: unit.id,
          unitCode: unit.code,
          message: { fa: `خطا در شرط قطعه ${pdef.name.fa}: ${cond.error}`, en: `Condition error in ${pdef.name.en}: ${cond.error}` },
        });
        continue;
      }
      if (!cond.value) continue;
    }

    const countRes = pdef.count ? evalNumber(pdef.count, baseEnv) : { value: 1 };
    const count = Math.max(0, Math.round(countRes.value));
    if (count === 0) continue;

    const matRole = pdef.materialRole ?? (pdef.role === 'back' ? 'back' : pdef.role === 'door' || pdef.role === 'drawerFront' ? 'front' : pdef.role === 'countertop' ? 'countertop' : 'body');
    const expectedT =
      matRole === 'back'
        ? profile.thickness.back
        : matRole === 'front'
          ? profile.thickness.front
          : matRole === 'shelf'
            ? profile.thickness.shelf
            : matRole === 'countertop'
              ? profile.defaults.counterThickness
              : profile.thickness.body;
    const mat = findMaterial(matRole, unit, catalogs, expectedT);
    if (!mat) {
      warnings.push({
        id: `${unit.id}-${pdef.id}-nomat`,
        severity: 'error',
        code: 'MISSING_MATERIAL',
        unitId: unit.id,
        unitCode: unit.code,
        message: {
          fa: `متریال معتبری برای قطعه «${pdef.name.fa}» تعریف نشده است.`,
          en: `No valid material found for panel "${pdef.name.en}".`,
        },
      });
      continue;
    }

    const edgeRule = profile.edgeRules[pdef.edges] ?? {};
    const edges: PartEdges = {
      L1: resolveEdgeId(edgeRule.L1, profile),
      L2: resolveEdgeId(edgeRule.L2, profile),
      W1: resolveEdgeId(edgeRule.W1, profile),
      W2: resolveEdgeId(edgeRule.W2, profile),
    };

    const deduct = profile.edgeBanding.deductFromCut ? 1 : 0;
    const edgeL1 = deduct * getEdgeThickness(edges.L1, profile, catalogs);
    const edgeL2 = deduct * getEdgeThickness(edges.L2, profile, catalogs);
    const edgeW1 = deduct * getEdgeThickness(edges.W1, profile, catalogs);
    const edgeW2 = deduct * getEdgeThickness(edges.W2, profile, catalogs);
    const trimAdd = deduct * profile.edgeBanding.trimAllowance;

    for (let idx = 0; idx < count; idx++) {
      const env: EvalEnv = { ...baseEnv, i: idx };
      const wRes = evalNumber(pdef.size.w, env);
      const hRes = evalNumber(pdef.size.h, env);
      const dRes = evalNumber(pdef.size.d, env);
      const xRes = evalNumber(pdef.pos.x, env);
      const yRes = evalNumber(pdef.pos.y, env);
      const zRes = evalNumber(pdef.pos.z, env);

      const err = wRes.error || hRes.error || dRes.error || xRes.error || yRes.error || zRes.error;
      if (err) {
        warnings.push({
          id: `${unit.id}-${pdef.id}-${idx}-expr`,
          severity: 'error',
          code: 'EXPR_ERROR',
          unitId: unit.id,
          unitCode: unit.code,
          message: { fa: `خطا در فرمول قطعه ${pdef.name.fa}: ${err}`, en: `Formula error in ${pdef.name.en}: ${err}` },
        });
        continue;
      }

      const dims = [Math.max(0, wRes.value), Math.max(0, hRes.value), Math.max(0, dRes.value)];
      // Thickness is the smallest axis; the other two define finished face length/width
      const sorted = [...dims].sort((a, b) => a - b);
      const thickness = roundInternal(sorted[0]);
      const finWidth = roundInternal(sorted[1]);
      const finLength = roundInternal(sorted[2]);

      if (finLength <= 0 || finWidth <= 0 || thickness <= 0) {
        warnings.push({
          id: `${unit.id}-${pdef.id}-${idx}-dim`,
          severity: 'error',
          code: 'INVALID_DIMENSION',
          unitId: unit.id,
          unitCode: unit.code,
          message: {
            fa: `ابعاد قطعه «${pdef.name.fa}» نامعتبر است (${finLength}×${finWidth}).`,
            en: `Invalid dimensions for "${pdef.name.en}" (${finLength}×${finWidth}).`,
          },
        });
        continue;
      }

      // Edge banding deduction: L1/L2 band the LONG edges (so they subtract from width),
      // W1/W2 band the SHORT edges (so they subtract from length).
      const rawCutLength = Math.max(1, finLength - edgeW1 - edgeW2 + trimAdd);
      const rawCutWidth = Math.max(1, finWidth - edgeL1 - edgeL2 + trimAdd);

      // Apply rounding only to cut dimensions; guarantee cut.length >= cut.width
      let cutLength = roundByProfile(rawCutLength, profile.rounding.mode, profile.rounding.step);
      let cutWidth = roundByProfile(rawCutWidth, profile.rounding.mode, profile.rounding.step);
      let finalEdges: PartEdges = { ...edges };

      // Check manual override
      const override = unit.overrides?.find((o) => o.panelId === pdef.id);
      let finalMat = mat;
      let overridden = false;
      let locked = false;
      let overrideNote: string | undefined;
      if (override) {
        if (override.cutLength !== undefined) {
          cutLength = override.cutLength;
          overridden = true;
        }
        if (override.cutWidth !== undefined) {
          cutWidth = override.cutWidth;
          overridden = true;
        }
        if (override.materialId) {
          const om = catalogs.materials.find((m) => m.id === override.materialId);
          if (om) {
            finalMat = om;
            overridden = true;
          }
        }
        if (override.note !== undefined) {
          overrideNote = override.note;
          overridden = true;
        }
        if (override.locked) {
          locked = true;
        }
      }

      if (cutWidth > cutLength) {
        const tmp = cutLength;
        cutLength = cutWidth;
        cutWidth = tmp;
        finalEdges = { L1: edges.W1, L2: edges.W2, W1: edges.L1, W2: edges.L2 };
      }

      const label = `${unit.code}-P${String(partCounter++).padStart(2, '0')}`;

      // Check sheet size overflow (accounting for saw trim margins)
      const usableLen = finalMat.sheetLength - profile.saw.trim.left - profile.saw.trim.right;
      const usableWid = finalMat.sheetWidth - profile.saw.trim.top - profile.saw.trim.bottom;
      const fitsNormal = cutLength <= usableLen && cutWidth <= usableWid;
      const fitsRotated = !finalMat.grain && cutWidth <= usableLen && cutLength <= usableWid;

      if (!fitsNormal && !fitsRotated && pdef.role !== 'countertop') {
        warnings.push({
          id: `${unit.id}-${label}-sheet`,
          severity: 'error',
          code: 'SHEET_OVERFLOW',
          unitId: unit.id,
          unitCode: unit.code,
          partLabel: label,
          message: {
            fa: `قطعه «${pdef.name.fa}» (${label}) با اندازه ${cutLength}×${cutWidth} از ورق مفید ${finalMat.name.fa} (${usableLen}×${usableWid}) بزرگ‌تر است — ابعاد را کم کنید یا ورق بزرگ‌تر انتخاب کنید.`,
            en: `Part "${pdef.name.en}" (${label}) ${cutLength}×${cutWidth}mm exceeds usable sheet ${finalMat.name.en} (${usableLen}×${usableWid}mm).`,
          },
        });
      }

      // Check material thickness vs profile calculated thickness
      if (pdef.role !== 'countertop' && Math.abs(thickness - finalMat.thickness) > 0.5) {
        warnings.push({
          id: `${unit.id}-${label}-thickness`,
          severity: 'error',
          code: 'THICKNESS_MISMATCH',
          unitId: unit.id,
          unitCode: unit.code,
          partLabel: label,
          message: {
            fa: `ضخامت قطعه «${pdef.name.fa}» (${thickness}mm) با ضخامت ورق انتخاب‌شده «${finalMat.name.fa}» (${finalMat.thickness}mm) همخوانی ندارد.`,
            en: `Part "${pdef.name.en}" thickness (${thickness}mm) mismatches material "${finalMat.name.en}" (${finalMat.thickness}mm).`,
          },
        });
      }

      // Check countertop slab width overflow (e.g. island or L-corner wider than 650mm standard slab)
      if (pdef.role === 'countertop' && finWidth > finalMat.sheetWidth + 1) {
        warnings.push({
          id: `${unit.id}-${label}-ct-width`,
          severity: 'warning',
          code: 'COUNTERTOP_OVERWIDTH',
          unitId: unit.id,
          unitCode: unit.code,
          partLabel: label,
          message: {
            fa: `عمق صفحه «${pdef.name.fa}» (${finWidth}mm) از عرض استاندارد ورق صفحه (${finalMat.sheetWidth}mm) بیشتر است — نیاز به ورق عریض یا درز/برش سفارشی دارید.`,
            en: `Countertop width (${finWidth}mm) exceeds slab width (${finalMat.sheetWidth}mm).`,
          },
        });
      }

      const suffixFa = count > 1 ? ` ${idx + 1}` : '';
      const suffixEn = count > 1 ? ` ${idx + 1}` : '';

      const dp = pdef.isFront ? (unit.doorProfile ?? 'flat') : undefined;
      const dpNote =
        dp === 'shaker'
          ? 'درب شیکر CNC (عرض قاب 62mm)'
          : dp === 'glass-alu'
            ? 'فریم آلومینیوم + شیشه ویترین 4mm'
            : dp === 'gola'
              ? 'بدون دستگیره · کانال گولا'
              : dp === 'push-to-open'
                ? 'بدون دستگیره · مگنت فشاری'
                : undefined;

      parts.push({
        id: `${unit.id}-${pdef.id}-${idx}`,
        unitId: unit.id,
        unitCode: unit.code,
        unitName: unit.name,
        panelId: pdef.id,
        name: `${pdef.name.fa}${suffixFa}`,
        nameLocalized: { fa: `${pdef.name.fa}${suffixFa}`, en: `${pdef.name.en}${suffixEn}` },
        role: pdef.role,
        materialId: finalMat.id,
        thickness,
        finished: { length: finLength, width: finWidth },
        cut: { length: roundInternal(cutLength), width: roundInternal(cutWidth) },
        qty: 1,
        grain: finalMat.grain ? pdef.grain : 'none',
        edges: finalEdges,
        mesh: {
          size: [roundInternal(wRes.value), roundInternal(hRes.value), roundInternal(dRes.value)],
          pos: [roundInternal(xRes.value), roundInternal(yRes.value), roundInternal(zRes.value)],
          isFront: pdef.isFront,
          frontKind: pdef.frontKind,
          animSlideGroup: pdef.animSlideGroup,
          doorProfile: dp,
        },
        label,
        note: overrideNote ?? (dpNote ? (pdef.note?.fa ? `${pdef.note.fa} · ${dpNote}` : dpNote) : pdef.note?.fa),
        overridden,
        locked,
      });
    }
  }

  // Evaluate hardware rules
  const doorProfile = unit.doorProfile ?? 'flat';
  const suppressHandles = doorProfile === 'gola' || doorProfile === 'push-to-open';
  for (const hrule of template.hardware) {
    if (suppressHandles && hrule.itemId === 'hw-handle') continue;
    if (hrule.when) {
      const cond = evalBoolean(hrule.when, baseEnv);
      if (cond.error || !cond.value) continue;
    }
    const qRes = evalNumber(hrule.qtyExpr, baseEnv);
    const qty = Math.max(0, Math.round(qRes.value));
    if (qty <= 0) continue;

    hardware.push({
      itemId: hrule.itemId,
      qty,
      unitId: unit.id,
      unitCode: unit.code,
      reason: hrule.reason.fa,
    });
  }

  // Door-profile specific hardware & CNC processing lines
  const frontParts = parts.filter((p) => p.mesh.isFront);
  if (frontParts.length > 0) {
    if (doorProfile === 'shaker') {
      hardware.push({
        itemId: 'hw-cnc-door',
        qty: frontParts.length,
        unitId: unit.id,
        unitCode: unit.code,
        reason: 'ابزارخوری CNC درب شیکر / نئوکلاسیک',
      });
    } else if (doorProfile === 'glass-alu') {
      hardware.push({
        itemId: 'hw-glass-vitrine',
        qty: frontParts.length,
        unitId: unit.id,
        unitCode: unit.code,
        reason: 'فریم آلومینیوم و شیشه سکوریت ویترین',
      });
    } else if (doorProfile === 'gola') {
      const widthMm = typeof baseEnv.width === 'number' ? baseEnv.width : 600;
      const drawersCount = frontParts.filter((p) => p.mesh.frontKind === 'drawer').length;
      const railsCount = Math.max(1, drawersCount > 0 ? drawersCount : 1);
      const meters = Math.max(1, Math.ceil((widthMm * railsCount) / 500) * 0.5);
      hardware.push({
        itemId: 'hw-gola-profile',
        qty: meters,
        unitId: unit.id,
        unitCode: unit.code,
        reason: 'پروفیل آلومینیومی گولا (بدون دستگیره)',
      });
    } else if (doorProfile === 'push-to-open') {
      hardware.push({
        itemId: 'hw-tip-on',
        qty: frontParts.length,
        unitId: unit.id,
        unitCode: unit.code,
        reason: 'مگنت فشاری Tip-On برای درب بدون دستگیره',
      });
    }
  }

  const result: GenerateResult = { parts, hardware, warnings };
  if (generateCache.size > 400) {
    generateCache.clear();
  }
  generateCache.set(key, result);
  return result;
}
