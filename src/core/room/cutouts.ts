export type ApplianceCutoutKind = 'sink' | 'hob' | 'hood' | 'oven';

export interface RectCutoutMm {
  /** Offset from unit left edge (mm) */
  x: number;
  /** Offset from unit back edge (mm) */
  z: number;
  /** Cutout width along X (mm) */
  w: number;
  /** Cutout depth along Z (mm) */
  d: number;
  /** Corner radius (mm) */
  radius: number;
}

export interface CircleCutoutMm {
  /** Center X from unit left edge (mm) */
  cx: number;
  /** Center Z from unit back edge (mm) */
  cz: number;
  /** Diameter (mm) */
  diameter: number;
}

export interface ApplianceCutoutSpec {
  kind: ApplianceCutoutKind;
  /** Outer visible rim/appliance footprint in local unit XZ (mm) */
  outer: RectCutoutMm;
  /** Actual cut hole punched through countertop / bottom panel (mm) */
  cutout: RectCutoutMm;
  /** Optional circular duct cutout (e.g. Ø150mm on top of hood cabinet) */
  duct?: CircleCutoutMm;
  /** Short technical callout label */
  label: { fa: string; en: string };
}

/**
 * Single source of truth for appliance cutout dimensions (in mm) shared by
 * 2D Plan drafting and 3D countertop/panel ExtrudeGeometry cutouts.
 */
export function getApplianceCutoutSpec(
  kind: ApplianceCutoutKind,
  unitW: number,
  unitD: number,
  counterOverhang = 30
): ApplianceCutoutSpec {
  const counterD = unitD + counterOverhang;

  if (kind === 'sink') {
    const outerW = Math.max(260, Math.min(unitW - 80, 780));
    const outerD = Math.max(240, Math.min(unitD - 100, 480));
    const outerX = (unitW - outerW) / 2;
    const zCenter = Math.min(counterD - outerD / 2 - 45, Math.max(outerD / 2 + 45, unitD * 0.52));
    const outerZ = zCenter - outerD / 2;

    // Actual stone/countertop cutout inset ~18mm inside flange rim
    const inset = 18;
    const cutW = Math.max(200, outerW - inset * 2);
    const cutD = Math.max(180, outerD - inset * 2);

    return {
      kind,
      outer: { x: outerX, z: outerZ, w: outerW, d: outerD, radius: 14 },
      cutout: {
        x: outerX + inset,
        z: outerZ + inset,
        w: cutW,
        d: cutD,
        radius: 20,
      },
      label: { fa: 'برش سینک', en: 'Sink cutout' },
    };
  }

  if (kind === 'hob') {
    const outerW = Math.max(280, Math.min(unitW - 60, 840));
    const outerD = Math.max(240, Math.min(unitD - 70, 500));
    const outerX = (unitW - outerW) / 2;
    const zCenter = Math.min(counterD - outerD / 2 - 45, Math.max(outerD / 2 + 45, unitD * 0.52));
    const outerZ = zCenter - outerD / 2;

    // Standard hob stone cutout sits ~24mm inside tempered glass edge
    const insetX = 24;
    const insetZ = 22;
    return {
      kind,
      outer: { x: outerX, z: outerZ, w: outerW, d: outerD, radius: 10 },
      cutout: {
        x: outerX + insetX,
        z: outerZ + insetZ,
        w: Math.max(200, outerW - insetX * 2),
        d: Math.max(180, outerD - insetZ * 2),
        radius: 8,
      },
      label: { fa: 'برش گاز', en: 'Hob cutout' },
    };
  }

  if (kind === 'hood') {
    const outerW = Math.max(240, unitW - 36);
    const outerD = Math.max(180, unitD - 36);
    const outerX = (unitW - outerW) / 2;
    const outerZ = (unitD - outerD) / 2;

    // Built-in extractor bottom panel cutout
    const insetX = 34;
    const insetZ = 32;
    return {
      kind,
      outer: { x: outerX, z: outerZ, w: outerW, d: outerD, radius: 6 },
      cutout: {
        x: outerX + insetX,
        z: outerZ + insetZ,
        w: Math.max(160, outerW - insetX * 2),
        d: Math.max(120, outerD - insetZ * 2),
        radius: 6,
      },
      duct: {
        cx: unitW / 2,
        cz: Math.max(95, unitD * 0.42),
        diameter: Math.min(150, Math.max(90, unitD - 110)),
      },
      label: { fa: 'برش هود', en: 'Hood cutout' },
    };
  }

  // oven (built-in tall tower front cutout niche + rear vent)
  const apW = Math.max(420, unitW - 44);
  const apX = (unitW - apW) / 2;
  const nicheD = Math.max(300, unitD - 45);
  return {
    kind: 'oven',
    outer: { x: apX, z: 25, w: apW, d: nicheD, radius: 4 },
    cutout: { x: apX, z: 30, w: apW, d: Math.max(260, unitD - 30), radius: 4 },
    label: { fa: 'جای فر توکار', en: 'Oven niche' },
  };
}
