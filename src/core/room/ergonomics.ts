import type {
  LocalizedText,
  Opening,
  Placement,
  Room,
  UnitTemplate,
  Wall,
} from '../model/types';
import { getPlacementBounds, getUnitDims, getWallLength } from './geometry';
import { getUtilityWorldPose, UTILITY_META } from './utilities';

export type ErgoSeverity = 'error' | 'warning' | 'info';

export type ErgoIssueKind =
  | 'unit-overlap'
  | 'ceiling-overflow'
  | 'window-clash'
  | 'door-clash'
  | 'obstacle-clash'
  | 'utility-mismatch'
  | 'swing-blocked'
  | 'narrow-aisle'
  | 'appliance-heat'
  | 'appliance-splash'
  | 'hob-wall-clearance'
  | 'triangle-leg'
  | 'triangle-perimeter'
  | 'triangle-blocked';

export interface ErgonomicsIssue {
  id: string;
  kind: ErgoIssueKind;
  severity: ErgoSeverity;
  placementIds: string[];
  unitCodes: string[];
  message: LocalizedText;
  suggestion: LocalizedText;
  /** Optional world-space rectangle in XZ (mm) highlighting a blocked swing/clash zone */
  highlightBox?: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export type TriangleStationKind = 'sink' | 'hob' | 'fridge';

export interface TriangleStation {
  kind: TriangleStationKind;
  label: LocalizedText;
  placementId: string;
  unitCode: string;
  /** Work point at front-center of appliance (mm in XZ) */
  point: [number, number];
  /** Center of unit footprint (mm in XZ) */
  center: [number, number];
}

export type LegStatus = 'optimal' | 'short' | 'long' | 'blocked';

export interface TriangleLeg {
  from: TriangleStationKind;
  to: TriangleStationKind;
  fromPoint: [number, number];
  toPoint: [number, number];
  lengthMm: number;
  status: LegStatus;
  blockedByCodes: string[];
}

export interface WorkTriangleResult {
  complete: boolean;
  stations: Partial<Record<TriangleStationKind, TriangleStation>>;
  legs: TriangleLeg[];
  totalMm: number;
  perimeterStatus: 'optimal' | 'short' | 'long' | 'incomplete';
  missing: TriangleStationKind[];
}

export interface SwingZone {
  placementId: string;
  unitCode: string;
  depthMm: number;
  poly: Array<[number, number]>;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  blocked: boolean;
}

export interface RoomErgonomicsReport {
  score: number;
  grade: 'excellent' | 'good' | 'fair' | 'needs-work';
  issues: ErgonomicsIssue[];
  triangle: WorkTriangleResult;
  overlappingPlacementIds: string[];
  swingZones: SwingZone[];
  minAisleMm: number | null;
  errorCount: number;
  warningCount: number;
  infoCount: number;
}

const TRIM_TEMPLATE_IDS = new Set(['trim-filler', 'trim-plinth', 'trim-crown']);
const MIN_LEG_MM = 1200;
const MAX_LEG_MM = 2700;
const MIN_PERIM_MM = 4000;
const MAX_PERIM_MM = 7900;
const MIN_AISLE_MM = 900;
const IDEAL_AISLE_MM = 1050;

function isTrimUnit(pl: Placement, tpl?: UnitTemplate): boolean {
  if (TRIM_TEMPLATE_IDS.has(pl.unit.templateId)) return true;
  if (tpl && TRIM_TEMPLATE_IDS.has(tpl.id)) return true;
  return false;
}

/** Transform unit-local (lx, lz) into world XZ (mm) using placement rotationY */
function localToWorldXZ(pl: Placement, lx: number, lz: number): [number, number] {
  const rad = (pl.rotationY * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    pl.position[0] + lx * cos + lz * sin,
    pl.position[2] - lx * sin + lz * cos,
  ];
}

function getUnitFrontNormal(pl: Placement): [number, number] {
  const rad = (pl.rotationY * Math.PI) / 180;
  return [Math.sin(rad), Math.cos(rad)];
}

function getUnitFootprintPoly(pl: Placement, tpl?: UnitTemplate): Array<[number, number]> {
  const { w, d } = getUnitDims(pl, tpl);
  return [
    localToWorldXZ(pl, 0, 0),
    localToWorldXZ(pl, w, 0),
    localToWorldXZ(pl, w, d),
    localToWorldXZ(pl, 0, d),
  ];
}

function getPolyBounds(poly: Array<[number, number]>): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

/** Separating Axis Theorem (SAT) overlap test for two convex 2D polygons with tolerance */
function polygonsOverlap(
  a: Array<[number, number]>,
  b: Array<[number, number]>,
  toleranceMm = 4
): boolean {
  const polys = [a, b];
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const edgeX = p2[0] - p1[0];
      const edgeZ = p2[1] - p1[1];
      const len = Math.hypot(edgeX, edgeZ);
      if (len < 1e-6) continue;
      const nx = -edgeZ / len;
      const nz = edgeX / len;

      let minA = Infinity;
      let maxA = -Infinity;
      for (const [x, z] of a) {
        const proj = x * nx + z * nz;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }

      let minB = Infinity;
      let maxB = -Infinity;
      for (const [x, z] of b) {
        const proj = x * nx + z * nz;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }

      if (Math.min(maxA, maxB) - Math.max(minA, minB) <= toleranceMm) {
        return false;
      }
    }
  }
  return true;
}

/** Check whether segment p1->p2 intersects segment q1->q2 */
function segmentsIntersect(
  p1: [number, number],
  p2: [number, number],
  q1: [number, number],
  q2: [number, number]
): boolean {
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const d1 = cross(q1, q2, p1);
  const d2 = cross(q1, q2, p2);
  const d3 = cross(p1, p2, q1);
  const d4 = cross(p1, p2, q2);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  return false;
}

function segmentIntersectsPoly(
  a: [number, number],
  b: [number, number],
  poly: Array<[number, number]>
): boolean {
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    if (segmentsIntersect(a, b, p1, p2)) return true;
  }
  return false;
}

/** Build a world-space rectangle for a wall opening oriented inward toward the room center */
function getOpeningBox(
  wall: Wall,
  op: Opening,
  roomCenter: [number, number]
): {
  poly: Array<[number, number]>;
  minY: number;
  maxY: number;
} | null {
  const len = getWallLength(wall);
  if (len < 10) return null;
  const tx = (wall.b[0] - wall.a[0]) / len;
  const tz = (wall.b[1] - wall.a[1]) / len;
  let nx = -tz;
  let nz = tx;

  const midX = (wall.a[0] + wall.b[0]) / 2;
  const midZ = (wall.a[1] + wall.b[1]) / 2;
  const toCenterX = roomCenter[0] - midX;
  const toCenterZ = roomCenter[1] - midZ;
  if (toCenterX * nx + toCenterZ * nz < 0) {
    nx = -nx;
    nz = -nz;
  }

  const s = Math.max(0, op.offset);
  const e = Math.min(len, op.offset + op.width);
  if (e <= s) return null;

  const padIn = op.kind === 'door' ? 750 : 340;
  const padOut = 120;

  const p1: [number, number] = [wall.a[0] + tx * s - nx * padOut, wall.a[1] + tz * s - nz * padOut];
  const p2: [number, number] = [wall.a[0] + tx * e - nx * padOut, wall.a[1] + tz * e - nz * padOut];
  const p3: [number, number] = [wall.a[0] + tx * e + nx * padIn, wall.a[1] + tz * e + nz * padIn];
  const p4: [number, number] = [wall.a[0] + tx * s + nx * padIn, wall.a[1] + tz * s + nz * padIn];

  return {
    poly: [p1, p2, p3, p4],
    minY: op.sill,
    maxY: op.sill + op.height,
  };
}

function getSwingDepthMm(pl: Placement, tpl?: UnitTemplate): number {
  const id = pl.unit.templateId.toLowerCase();
  const name = pl.unit.name.toLowerCase();
  if (id.includes('fridge') || name.includes('یخچال')) return 680;
  if (id.includes('dishwasher') || name.includes('ظرفشویی')) return 620;
  if (id.includes('oven') || tpl?.appliance === 'oven') return 580;
  if (id.includes('sliding') || name.includes('ریلی')) return 0; // sliding doors need zero swing arc
  if (id.includes('drawer') || name.includes('کشو')) return 480;
  if (tpl?.category === 'wall') return 360;
  if (tpl?.category === 'wardrobe') return 540;
  const { w } = getUnitDims(pl, tpl);
  const doors = typeof pl.unit.params.doors === 'number' ? pl.unit.params.doors : 2;
  if (doors <= 0 && !tpl?.accessories?.length) return 0;
  const leafW = doors >= 2 ? w / doors : w;
  return Math.round(Math.min(620, Math.max(320, leafW * 0.92)));
}

function detectStationKind(pl: Placement, tpl?: UnitTemplate): TriangleStationKind | null {
  const id = pl.unit.templateId.toLowerCase();
  const name = pl.unit.name.toLowerCase();
  const tplName = (tpl?.name.fa ?? '').toLowerCase();
  const tplNameEn = (tpl?.name.en ?? '').toLowerCase();

  if (
    tpl?.appliance === 'sink' ||
    id.includes('sink') ||
    name.includes('سینک') ||
    tplName.includes('سینک') ||
    tplNameEn.includes('sink')
  ) {
    return 'sink';
  }
  if (
    tpl?.appliance === 'hob' ||
    id.includes('hob') ||
    id.includes('stove') ||
    name.includes('گاز') ||
    name.includes('اجاق') ||
    tplName.includes('گاز') ||
    tplNameEn.includes('hob')
  ) {
    return 'hob';
  }
  if (
    id.includes('fridge') ||
    name.includes('یخچال') ||
    tplName.includes('یخچال') ||
    tplNameEn.includes('fridge') ||
    tplNameEn.includes('refrigerator')
  ) {
    return 'fridge';
  }
  return null;
}

function isHeatUnit(pl: Placement, tpl?: UnitTemplate): boolean {
  const id = pl.unit.templateId.toLowerCase();
  const name = pl.unit.name.toLowerCase();
  return (
    tpl?.appliance === 'hob' ||
    tpl?.appliance === 'oven' ||
    Boolean(tpl?.accessories?.some((a) => a.kind === 'oven' || a.kind === 'microwave')) ||
    id.includes('hob') ||
    id.includes('oven') ||
    name.includes('گاز') ||
    name.includes('فر')
  );
}

function minDistanceBetweenBoxesXZ(
  a: { minX: number; maxX: number; minZ: number; maxZ: number },
  b: { minX: number; maxX: number; minZ: number; maxZ: number }
): number {
  const dx = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX));
  const dz = Math.max(0, Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ));
  return Math.hypot(dx, dz);
}

export function analyzeRoomErgonomics(
  room: Room,
  templates: UnitTemplate[]
): RoomErgonomicsReport {
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  const wallMap = new Map(room.walls.map((w) => [w.id, w]));
  const issues: ErgonomicsIssue[] = [];
  const overlappingSet = new Set<string>();
  const swingZones: SwingZone[] = [];

  const activePlacements = room.placements.filter((pl) => !isTrimUnit(pl, tplMap.get(pl.unit.templateId)));
  const geom = activePlacements.map((pl) => {
    const tpl = tplMap.get(pl.unit.templateId);
    const dims = getUnitDims(pl, tpl);
    const bounds = getPlacementBounds(pl, tpl);
    const poly = getUnitFootprintPoly(pl, tpl);
    const center = localToWorldXZ(pl, dims.w / 2, dims.d / 2);
    const frontCenter = localToWorldXZ(pl, dims.w / 2, dims.d);
    const normal = getUnitFrontNormal(pl);
    return { pl, tpl, dims, bounds, poly, center, frontCenter, normal };
  });

  // 1. Ceiling height & Unit-to-Unit physical overlaps (SAT + Y band)
  for (let i = 0; i < geom.length; i++) {
    const a = geom[i];

    if (a.bounds.maxY > room.ceilingHeight + 4) {
      issues.push({
        id: `ceil-${a.pl.id}`,
        kind: 'ceiling-overflow',
        severity: 'error',
        placementIds: [a.pl.id],
        unitCodes: [a.pl.unit.code],
        message: {
          fa: `ارتفاع یونیت ${a.pl.unit.code} (${Math.round(a.bounds.maxY)}mm) از سقف (${room.ceilingHeight}mm) بیشتر است.`,
          en: `Unit ${a.pl.unit.code} (${Math.round(a.bounds.maxY)}mm) exceeds ceiling (${room.ceilingHeight}mm).`,
        },
        suggestion: {
          fa: 'ارتفاع یونیت یا فاصله از کف را کاهش دهید.',
          en: 'Reduce unit height or elevation.',
        },
      });
    }

    for (let j = i + 1; j < geom.length; j++) {
      const b = geom[j];
      const overlapY = Math.min(a.bounds.maxY, b.bounds.maxY) - Math.max(a.bounds.minY, b.bounds.minY);
      if (overlapY <= 4) continue;

      if (polygonsOverlap(a.poly, b.poly, 6)) {
        overlappingSet.add(a.pl.id);
        overlappingSet.add(b.pl.id);
        issues.push({
          id: `ov-${a.pl.id}-${b.pl.id}`,
          kind: 'unit-overlap',
          severity: 'error',
          placementIds: [a.pl.id, b.pl.id],
          unitCodes: [a.pl.unit.code, b.pl.unit.code],
          message: {
            fa: `تداخل فیزیکی بین یونیت ${a.pl.unit.code} و ${b.pl.unit.code}.`,
            en: `Physical overlap between ${a.pl.unit.code} and ${b.pl.unit.code}.`,
          },
          suggestion: {
            fa: 'موقعیت یا عرض یکی از دو یونیت را جابه‌جا کنید.',
            en: 'Shift or resize one of the overlapping units.',
          },
        });
      }
    }
  }

  // 2. Obstacles collision check (respects vertical elevation range for beams/radiators)
  for (const obs of room.obstacles) {
    const obsMinY = obs.elevation ?? 0;
    const obsMaxY = obsMinY + obs.height;
    const obsPoly: Array<[number, number]> = [
      [obs.x, obs.z],
      [obs.x + obs.width, obs.z],
      [obs.x + obs.width, obs.z + obs.depth],
      [obs.x, obs.z + obs.depth],
    ];
    for (const a of geom) {
      const overlapY = Math.min(a.bounds.maxY, obsMaxY) - Math.max(a.bounds.minY, obsMinY);
      if (overlapY <= 4) continue;
      if (polygonsOverlap(a.poly, obsPoly, 6)) {
        overlappingSet.add(a.pl.id);
        issues.push({
          id: `obs-${obs.id}-${a.pl.id}`,
          kind: 'obstacle-clash',
          severity: 'error',
          placementIds: [a.pl.id],
          unitCodes: [a.pl.unit.code],
          message: {
            fa: `برخورد یونیت ${a.pl.unit.code} با مانع «${obs.label}».`,
            en: `Unit ${a.pl.unit.code} collides with obstacle "${obs.label}".`,
          },
          suggestion: {
            fa: 'یونیت را از محدوده ستون یا مانع خارج کنید یا ابعاد مانع را اصلاح نمایید.',
            en: 'Move unit clear of the column or obstacle.',
          },
        });
      }
    }
  }

  // 2b. Wall utility alignment & safety checks
  const utilCenter: [number, number] = (() => {
    if (room.walls.length === 0) return [1500, 1500];
    let sx = 0;
    let sz = 0;
    let cnt = 0;
    for (const w of room.walls) {
      sx += w.a[0] + w.b[0];
      sz += w.a[1] + w.b[1];
      cnt += 2;
    }
    return [sx / cnt, sz / cnt];
  })();
  for (const ut of room.utilities ?? []) {
    const wall = wallMap.get(ut.wallId);
    if (!wall) continue;
    const pose = getUtilityWorldPose(wall, ut, utilCenter);
    if (!pose) continue;
    const meta = UTILITY_META[ut.kind];
    const lbl = ut.label || meta.labelFa;

    const findNearestAppliance = (kind: 'sink' | 'hob' | 'hood', maxDist: number) => {
      let best: { pl: Placement; dist: number } | null = null;
      for (const a of geom) {
        if (a.tpl?.appliance !== kind) continue;
        const cx = (a.bounds.minX + a.bounds.maxX) / 2;
        const cz = (a.bounds.minZ + a.bounds.maxZ) / 2;
        const d = Math.hypot(cx - pose.x, cz - pose.z);
        if (d <= maxDist && (!best || d < best.dist)) {
          best = { pl: a.pl, dist: d };
        }
      }
      return best;
    };

    if (ut.kind === 'water-cold' || ut.kind === 'water-hot' || ut.kind === 'drain') {
      if (!findNearestAppliance('sink', 650)) {
        issues.push({
          id: `ut-sink-${ut.id}`,
          kind: 'utility-mismatch',
          severity: 'warning',
          placementIds: [],
          unitCodes: [],
          message: {
            fa: `نقطه «${lbl}» با هیچ یونیت سینکی هم‌راستا نیست.`,
            en: `Utility "${meta.labelEn}" is not aligned with any sink unit.`,
          },
          suggestion: {
            fa: 'یونیت زیرسینک را مقابل لوله‌کشی آب و فاضلاب قرار دهید.',
            en: 'Align a sink base cabinet with the plumbing point.',
          },
        });
      }
    } else if (ut.kind === 'gas') {
      if (!findNearestAppliance('hob', 700)) {
        issues.push({
          id: `ut-gas-${ut.id}`,
          kind: 'utility-mismatch',
          severity: 'warning',
          placementIds: [],
          unitCodes: [],
          message: {
            fa: `نقطه «${lbl}» نزدیک هیچ یونیت اجاق گازی نیست.`,
            en: `Gas point "${meta.labelEn}" is not near any hob unit.`,
          },
          suggestion: {
            fa: 'یونیت زیرگاز را نزدیک شیر گاز جانمایی کنید.',
            en: 'Move the hob cabinet closer to the gas valve.',
          },
        });
      }
    } else if (ut.kind === 'hood-duct') {
      if (!findNearestAppliance('hood', 700) && !findNearestAppliance('hob', 700)) {
        issues.push({
          id: `ut-hood-${ut.id}`,
          kind: 'utility-mismatch',
          severity: 'info',
          placementIds: [],
          unitCodes: [],
          message: {
            fa: `خروجی «${lbl}» با موقعیت هود یا اجاق هم‌راستا نیست.`,
            en: `Hood duct "${meta.labelEn}" is not aligned with any hood or hob.`,
          },
          suggestion: {
            fa: 'دودکش هود را بالای اجاق گاز تنظیم کنید.',
            en: 'Align the hood duct above the hob.',
          },
        });
      }
    } else if (ut.kind === 'power') {
      const nearSink = findNearestAppliance('sink', 420);
      if (nearSink && ut.height >= 850 && ut.height <= 1250) {
        issues.push({
          id: `ut-pwr-wet-${ut.id}`,
          kind: 'utility-mismatch',
          severity: 'warning',
          placementIds: [nearSink.pl.id],
          unitCodes: [nearSink.pl.unit.code],
          message: {
            fa: `پریز «${lbl}» خیلی نزدیک محدوده مرطوب سینک (${nearSink.pl.unit.code}) است.`,
            en: `Power outlet "${meta.labelEn}" is too close to sink wet zone (${nearSink.pl.unit.code}).`,
          },
          suggestion: {
            fa: 'پریز برق را حداقل 50 سانتی‌متر از مرکز سینک فاصله دهید.',
            en: 'Move power outlet at least 500mm away from the sink.',
          },
        });
      }
    }
  }

  // 3. Wall Openings (Window & Room Door) clash checks
  const roomCenter: [number, number] = utilCenter;
  for (const op of room.openings) {
    const wall = wallMap.get(op.wallId);
    if (!wall) continue;
    const box = getOpeningBox(wall, op, roomCenter);
    if (!box) continue;

    for (const a of geom) {
      const overlapY = Math.min(a.bounds.maxY, box.maxY) - Math.max(a.bounds.minY, box.minY);
      if (overlapY <= 25) continue;
      if (!polygonsOverlap(a.poly, box.poly, 10)) continue;

      if (op.kind === 'door') {
        issues.push({
          id: `door-${op.id}-${a.pl.id}`,
          kind: 'door-clash',
          severity: 'error',
          placementIds: [a.pl.id],
          unitCodes: [a.pl.unit.code],
          message: {
            fa: `یونیت ${a.pl.unit.code} مسیر در ورودی اتاق را مسدود کرده است.`,
            en: `Unit ${a.pl.unit.code} blocks a room door opening.`,
          },
          suggestion: {
            fa: 'یونیت را حداقل ۸۰ سانت از دهانه در فاصله دهید.',
            en: 'Keep cabinets clear of the doorway arc.',
          },
        });
      } else {
        issues.push({
          id: `win-${op.id}-${a.pl.id}`,
          kind: 'window-clash',
          severity: a.tpl?.category === 'wall' || a.tpl?.category === 'tall' ? 'error' : 'warning',
          placementIds: [a.pl.id],
          unitCodes: [a.pl.unit.code],
          message: {
            fa: `تداخل یونیت ${a.pl.unit.code} با پنجره (ارتفاع زیر پنجره ${op.sill}mm).`,
            en: `Unit ${a.pl.unit.code} clashes with window (sill ${op.sill}mm).`,
          },
          suggestion: {
            fa: a.tpl?.category === 'wall'
              ? 'کابینت دیواری را از جلوی پنجره حذف یا جابه‌جا کنید.'
              : 'ارتفاع کابینت زمینی را زیر لب پنجره تنظیم کنید.',
            en: 'Adjust height or move unit away from the window.',
          },
        });
      }
    }
  }

  // 4. Door/Drawer Swing Clearance & Opposing Aisle Width
  let minAisleMm: number | null = null;
  for (const a of geom) {
    const swingDepth = getSwingDepthMm(a.pl, a.tpl);
    if (swingDepth <= 0) continue;

    // Slight horizontal inset (20mm) avoids false hits with flush side-adjacent units
    const inset = Math.min(24, a.dims.w * 0.08);
    const poly: Array<[number, number]> = [
      localToWorldXZ(a.pl, inset, a.dims.d + 10),
      localToWorldXZ(a.pl, a.dims.w - inset, a.dims.d + 10),
      localToWorldXZ(a.pl, a.dims.w - inset, a.dims.d + swingDepth),
      localToWorldXZ(a.pl, inset, a.dims.d + swingDepth),
    ];
    const sBounds = getPolyBounds(poly);
    let blocked = false;

    for (const b of geom) {
      if (b.pl.id === a.pl.id) continue;
      // Ignore units in a completely different vertical band
      const overlapY = Math.min(a.bounds.maxY, b.bounds.maxY) - Math.max(a.bounds.minY, b.bounds.minY);
      if (overlapY <= 40) continue;

      if (polygonsOverlap(poly, b.poly, 12)) {
        // Ignore flush adjacent units at corners only if they sit side-by-side behind the front plane
        blocked = true;
        issues.push({
          id: `sw-${a.pl.id}-${b.pl.id}`,
          kind: 'swing-blocked',
          severity: 'warning',
          placementIds: [a.pl.id, b.pl.id],
          unitCodes: [a.pl.unit.code, b.pl.unit.code],
          message: {
            fa: `فضای باز شدن درب/کشوی ${a.pl.unit.code} با ${b.pl.unit.code} تداخل دارد.`,
            en: `Door/drawer swing of ${a.pl.unit.code} is blocked by ${b.pl.unit.code}.`,
          },
          suggestion: {
            fa: 'فاصله یا فیلر کنج حداقل ۵۰mm اضافه کنید یا محل جزیره/یونیت روبه‌رو را اصلاح کنید.',
            en: 'Add a corner filler strip or increase clearance in front of the cabinet.',
          },
          highlightBox: sBounds,
        });
      }
    }

    swingZones.push({
      placementId: a.pl.id,
      unitCode: a.pl.unit.code,
      depthMm: swingDepth,
      poly,
      bounds: sBounds,
      blocked,
    });
  }

  // Opposing floor-unit aisle clearance check (facing each other roughly opposite)
  const floorGeom = geom.filter((g) => g.bounds.minY < 200);
  for (let i = 0; i < floorGeom.length; i++) {
    const a = floorGeom[i];
    for (let j = i + 1; j < floorGeom.length; j++) {
      const b = floorGeom[j];
      const dot = a.normal[0] * b.normal[0] + a.normal[1] * b.normal[1];
      if (dot > -0.7) continue; // not facing opposite directions

      const vecX = b.frontCenter[0] - a.frontCenter[0];
      const vecZ = b.frontCenter[1] - a.frontCenter[1];
      const forwardDist = vecX * a.normal[0] + vecZ * a.normal[1];
      if (forwardDist <= 50) continue; // behind each other

      // Perpendicular alignment check
      const lateralDist = Math.abs(-vecX * a.normal[1] + vecZ * a.normal[0]);
      if (lateralDist > (a.dims.w + b.dims.w) / 2) continue;

      if (minAisleMm === null || forwardDist < minAisleMm) {
        minAisleMm = Math.round(forwardDist);
      }

      if (forwardDist < MIN_AISLE_MM) {
        issues.push({
          id: `aisle-${a.pl.id}-${b.pl.id}`,
          kind: 'narrow-aisle',
          severity: 'warning',
          placementIds: [a.pl.id, b.pl.id],
          unitCodes: [a.pl.unit.code, b.pl.unit.code],
          message: {
            fa: `راهروی بین ${a.pl.unit.code} و ${b.pl.unit.code} فقط ${Math.round(forwardDist)}mm است (حداقل استاندارد ${MIN_AISLE_MM}mm).`,
            en: `Aisle between ${a.pl.unit.code} and ${b.pl.unit.code} is ${Math.round(forwardDist)}mm (min ${MIN_AISLE_MM}mm).`,
          },
          suggestion: {
            fa: `فاصله را به ${IDEAL_AISLE_MM}–1200mm برسانید تا رفت‌وآمد و باز شدن درب‌ها راحت باشد.`,
            en: `Increase walkway to ${IDEAL_AISLE_MM}–1200mm for comfortable circulation.`,
          },
        });
      }
    }
  }

  // 5. Appliance Safety & Adjacency Rules
  const stations: Partial<Record<TriangleStationKind, TriangleStation>> = {};
  for (const g of geom) {
    const kind = detectStationKind(g.pl, g.tpl);
    if (kind && !stations[kind]) {
      stations[kind] = {
        kind,
        label:
          kind === 'sink'
            ? { fa: 'سینک', en: 'Sink' }
            : kind === 'hob'
              ? { fa: 'گاز', en: 'Hob' }
              : { fa: 'یخچال', en: 'Fridge' },
        placementId: g.pl.id,
        unitCode: g.pl.unit.code,
        point: g.frontCenter,
        center: g.center,
      };
    }
  }

  const sinkGeom = stations.sink ? geom.find((g) => g.pl.id === stations.sink!.placementId) : undefined;
  const hobGeom = stations.hob ? geom.find((g) => g.pl.id === stations.hob!.placementId) : undefined;
  const fridgeGeom = stations.fridge ? geom.find((g) => g.pl.id === stations.fridge!.placementId) : undefined;

  if (sinkGeom && hobGeom) {
    const gap = minDistanceBetweenBoxesXZ(sinkGeom.bounds, hobGeom.bounds);
    if (gap < 300) {
      issues.push({
        id: 'app-sink-hob',
        kind: 'appliance-splash',
        severity: 'warning',
        placementIds: [sinkGeom.pl.id, hobGeom.pl.id],
        unitCodes: [sinkGeom.pl.unit.code, hobGeom.pl.unit.code],
        message: {
          fa: `فاصله سینک (${sinkGeom.pl.unit.code}) و گاز (${hobGeom.pl.unit.code}) فقط ${Math.round(gap)}mm است.`,
          en: `Sink (${sinkGeom.pl.unit.code}) and hob (${hobGeom.pl.unit.code}) are only ${Math.round(gap)}mm apart.`,
        },
        suggestion: {
          fa: 'حداقل ۴۵–۶۰ سانت فضای کار خشک بین سینک و گاز در نظر بگیرید.',
          en: 'Provide at least 450–600mm of prep counter between sink and hob.',
        },
      });
    }
  }

  if (fridgeGeom) {
    for (const g of geom) {
      if (g.pl.id === fridgeGeom.pl.id) continue;
      if (!isHeatUnit(g.pl, g.tpl)) continue;
      const gap = minDistanceBetweenBoxesXZ(fridgeGeom.bounds, g.bounds);
      if (gap < 150) {
        issues.push({
          id: `app-heat-${g.pl.id}`,
          kind: 'appliance-heat',
          severity: 'warning',
          placementIds: [fridgeGeom.pl.id, g.pl.id],
          unitCodes: [fridgeGeom.pl.unit.code, g.pl.unit.code],
          message: {
            fa: `یخچال (${fridgeGeom.pl.unit.code}) چسبیده به منبع گرما (${g.pl.unit.code}) قرار گرفته است.`,
            en: `Fridge (${fridgeGeom.pl.unit.code}) is directly adjacent to heat source (${g.pl.unit.code}).`,
          },
          suggestion: {
            fa: 'حداقل ۱۵–۳۰ سانت یونیت عایق یا کشو بین یخچال و گاز/فر قرار دهید.',
            en: 'Insert at least a 150–300mm buffer cabinet between fridge and hob/oven.',
          },
        });
      }
    }
  }

  // Hob side clearance to perpendicular wall
  if (hobGeom) {
    for (const wall of room.walls) {
      if (wall.id === hobGeom.pl.wallId) continue;
      const len = getWallLength(wall);
      if (len < 100) continue;
      const tx = (wall.b[0] - wall.a[0]) / len;
      const tz = (wall.b[1] - wall.a[1]) / len;
      // Compute distance from hob center to wall line segment
      const vx = hobGeom.center[0] - wall.a[0];
      const vz = hobGeom.center[1] - wall.a[1];
      const proj = Math.max(0, Math.min(len, vx * tx + vz * tz));
      const cx = wall.a[0] + tx * proj;
      const cz = wall.a[1] + tz * proj;
      const distToCenter = Math.hypot(hobGeom.center[0] - cx, hobGeom.center[1] - cz);
      const halfSpan = Math.max(hobGeom.dims.w, hobGeom.dims.d) / 2;
      const sideGap = distToCenter - halfSpan;
      // Check it's actually a perpendicular/side wall (not the back wall)
      const wDotN = Math.abs(-tz * hobGeom.normal[0] + tx * hobGeom.normal[1]);
      if (wDotN < 0.45 && sideGap >= -20 && sideGap < 120) {
        issues.push({
          id: `hob-wall-${wall.id}`,
          kind: 'hob-wall-clearance',
          severity: 'info',
          placementIds: [hobGeom.pl.id],
          unitCodes: [hobGeom.pl.unit.code],
          message: {
            fa: `یونیت گاز (${hobGeom.pl.unit.code}) خیلی نزدیک دیوار جانبی است.`,
            en: `Hob (${hobGeom.pl.unit.code}) sits very close to a side wall.`,
          },
          suggestion: {
            fa: 'برای ایمنی و راحتی دسته قابلمه حداقل ۱۵۰–۲۰۰mm فاصله از دیوار کناری بگذارید.',
            en: 'Keep 150–200mm clearance from side walls for pan handles.',
          },
        });
      }
    }
  }

  // 6. Kitchen Work Triangle (Sink <-> Hob <-> Fridge)
  const required: TriangleStationKind[] = ['sink', 'hob', 'fridge'];
  const missing = required.filter((k) => !stations[k]);
  const legs: TriangleLeg[] = [];
  let totalMm = 0;

  const pairs: Array<[TriangleStationKind, TriangleStationKind]> = [
    ['sink', 'hob'],
    ['hob', 'fridge'],
    ['fridge', 'sink'],
  ];

  for (const [fromK, toK] of pairs) {
    const a = stations[fromK];
    const b = stations[toK];
    if (!a || !b) continue;

    const lengthMm = Math.round(Math.hypot(b.point[0] - a.point[0], b.point[1] - a.point[1]));
    totalMm += lengthMm;

    // Check if any tall/island floor unit physically cuts across the straight walking leg
    const blockedByCodes: string[] = [];
    for (const g of geom) {
      if (g.pl.id === a.placementId || g.pl.id === b.placementId) continue;
      if (g.bounds.minY > 300) continue; // ignore wall cabinets
      if (segmentIntersectsPoly(a.point, b.point, g.poly)) {
        blockedByCodes.push(g.pl.unit.code);
      }
    }

    let status: LegStatus = 'optimal';
    if (blockedByCodes.length > 0) status = 'blocked';
    else if (lengthMm < MIN_LEG_MM) status = 'short';
    else if (lengthMm > MAX_LEG_MM) status = 'long';

    legs.push({
      from: fromK,
      to: toK,
      fromPoint: a.point,
      toPoint: b.point,
      lengthMm,
      status,
      blockedByCodes,
    });

    if (status === 'blocked') {
      issues.push({
        id: `tri-blk-${fromK}-${toK}`,
        kind: 'triangle-blocked',
        severity: 'warning',
        placementIds: [a.placementId, b.placementId],
        unitCodes: [a.unitCode, b.unitCode, ...blockedByCodes],
        message: {
          fa: `مسیر مثلث کار بین ${a.label.fa} و ${b.label.fa} توسط ${blockedByCodes.join('، ')} قطع شده است.`,
          en: `Work triangle leg (${a.label.en}–${b.label.en}) is obstructed by ${blockedByCodes.join(', ')}.`,
        },
        suggestion: {
          fa: 'جزیره یا ستون را جابه‌جا کنید تا مسیر حرکت مستقیم بماند.',
          en: 'Shift the island or tall cabinet to keep the walkway clear.',
        },
      });
    } else if (status === 'long') {
      issues.push({
        id: `tri-lng-${fromK}-${toK}`,
        kind: 'triangle-leg',
        severity: 'info',
        placementIds: [a.placementId, b.placementId],
        unitCodes: [a.unitCode, b.unitCode],
        message: {
          fa: `ضلع ${a.label.fa} تا ${b.label.fa} بلند است (${(lengthMm / 1000).toFixed(2)}m > 2.7m).`,
          en: `Leg ${a.label.en}–${b.label.en} is long (${(lengthMm / 1000).toFixed(2)}m > 2.7m).`,
        },
        suggestion: {
          fa: 'فاصله استاندارد هر ضلع مثلث کار بین ۱.۲ تا ۲.۷ متر است.',
          en: 'Optimal triangle leg length is between 1.2m and 2.7m.',
        },
      });
    } else if (status === 'short') {
      issues.push({
        id: `tri-sht-${fromK}-${toK}`,
        kind: 'triangle-leg',
        severity: 'info',
        placementIds: [a.placementId, b.placementId],
        unitCodes: [a.unitCode, b.unitCode],
        message: {
          fa: `ضلع ${a.label.fa} تا ${b.label.fa} کوتاه است (${(lengthMm / 1000).toFixed(2)}m < 1.2m).`,
          en: `Leg ${a.label.en}–${b.label.en} is tight (${(lengthMm / 1000).toFixed(2)}m < 1.2m).`,
        },
        suggestion: {
          fa: 'برای فضای کار راحت‌تر، فاصله را حداقل ۱.۲ متر کنید.',
          en: 'Try to keep at least 1.2m between primary stations.',
        },
      });
    }
  }

  const complete = missing.length === 0;
  let perimeterStatus: WorkTriangleResult['perimeterStatus'] = 'incomplete';
  if (complete) {
    if (totalMm < MIN_PERIM_MM) perimeterStatus = 'short';
    else if (totalMm > MAX_PERIM_MM) perimeterStatus = 'long';
    else perimeterStatus = 'optimal';

    if (perimeterStatus !== 'optimal') {
      issues.push({
        id: 'tri-perim',
        kind: 'triangle-perimeter',
        severity: 'info',
        placementIds: [],
        unitCodes: [],
        message: {
          fa: `محیط مثلث کار ${(totalMm / 1000).toFixed(2)} متر است (بازه ایده‌آل ۴ تا ۷.۹ متر).`,
          en: `Work triangle perimeter is ${(totalMm / 1000).toFixed(2)}m (ideal 4.0–7.9m).`,
        },
        suggestion: {
          fa: 'با جابه‌جایی جزئی سینک، گاز یا یخچال به بهینه‌ترین ارگونومی برسید.',
          en: 'Fine-tune sink, hob, or fridge positions for better workflow.',
        },
      });
    }
  }

  // 7. Compute 0–100 Ergonomics Score
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  let score = 100;
  score -= errorCount * 18;
  score -= warningCount * 8;
  score -= infoCount * 3;
  if (!complete && geom.length >= 3) score -= 5;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const grade: RoomErgonomicsReport['grade'] =
    score >= 88 ? 'excellent' : score >= 70 ? 'good' : score >= 50 ? 'fair' : 'needs-work';

  // Sort issues: errors first, then warnings, then infos
  const rank: Record<ErgoSeverity, number> = { error: 0, warning: 1, info: 2 };
  issues.sort((a, b) => rank[a.severity] - rank[b.severity]);

  return {
    score,
    grade,
    issues,
    triangle: {
      complete,
      stations,
      legs,
      totalMm,
      perimeterStatus,
      missing,
    },
    overlappingPlacementIds: Array.from(overlappingSet),
    swingZones,
    minAisleMm,
    errorCount,
    warningCount,
    infoCount,
  };
}
