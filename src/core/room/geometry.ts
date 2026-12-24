import type { Placement, Room, UnitTemplate, Wall, Warning } from '../model/types';

export interface Bounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export function getUnitDims(placement: Placement, template?: UnitTemplate): { w: number; h: number; d: number } {
  const getNum = (key: string, fallback: number) => {
    const v = placement.unit.params[key];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const def = template?.params.find((p) => p.key === key)?.default;
    return typeof def === 'number' ? def : fallback;
  };
  return {
    w: getNum('width', 600),
    h: getNum('height', 870),
    d: getNum('depth', 560),
  };
}

export function getPlacementBounds(placement: Placement, template?: UnitTemplate): Bounds2D {
  const { w, h, d } = getUnitDims(placement, template);
  const [px, py, pz] = placement.position;
  const rad = (placement.rotationY * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const corners: Array<[number, number]> = [
    [0, 0],
    [w, 0],
    [w, d],
    [0, d],
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const [lx, lz] of corners) {
    // Rotate around Y axis: (x, z) -> (x*cos + z*sin, -x*sin + z*cos)
    const wx = px + lx * cos + lz * sin;
    const wz = pz - lx * sin + lz * cos;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }

  return {
    minX,
    maxX,
    minZ,
    maxZ,
    minY: py,
    maxY: py + h,
  };
}

export function getWallLength(wall: Wall): number {
  const dx = wall.b[0] - wall.a[0];
  const dz = wall.b[1] - wall.a[1];
  return Math.hypot(dx, dz);
}

export function getRoomBounds(room: Room): { minX: number; maxX: number; minZ: number; maxZ: number } {
  if (room.walls.length === 0) {
    return { minX: 0, maxX: 4000, minZ: 0, maxZ: 3000 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const w of room.walls) {
    minX = Math.min(minX, w.a[0], w.b[0]);
    maxX = Math.max(maxX, w.a[0], w.b[0]);
    minZ = Math.min(minZ, w.a[1], w.b[1]);
    maxZ = Math.max(maxZ, w.a[1], w.b[1]);
  }
  return { minX, maxX, minZ, maxZ };
}

export function snapValue(val: number, grid: number): number {
  if (grid <= 0) return val;
  return Math.round(val / grid) * grid;
}

export function detectRoomOverlaps(room: Room, templates: UnitTemplate[]): Warning[] {
  const warnings: Warning[] = [];
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  const eps = 4; // tolerance in mm

  for (let i = 0; i < room.placements.length; i++) {
    const a = room.placements[i];
    const ba = getPlacementBounds(a, tplMap.get(a.unit.templateId));

    // Check ceiling height overflow
    if (ba.maxY > room.ceilingHeight + eps) {
      warnings.push({
        id: `ceil-${a.id}`,
        severity: 'error',
        code: 'CEILING_OVERFLOW',
        unitId: a.unit.id,
        unitCode: a.unit.code,
        message: {
          fa: `ارتفاع یونیت «${a.unit.name}» (${a.unit.code}) از ارتفاع سقف (${room.ceilingHeight}mm) بیشتر است.`,
          en: `Unit ${a.unit.code} exceeds ceiling height (${room.ceilingHeight}mm).`,
        },
      });
    }

    for (let j = i + 1; j < room.placements.length; j++) {
      const b = room.placements[j];
      const bb = getPlacementBounds(b, tplMap.get(b.unit.templateId));

      const overlapX = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
      const overlapY = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
      const overlapZ = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);

      if (overlapX > eps && overlapY > eps && overlapZ > eps) {
        warnings.push({
          id: `overlap-${a.id}-${b.id}`,
          severity: 'warning',
          code: 'UNIT_OVERLAP',
          unitId: a.unit.id,
          unitCode: `${a.unit.code}/${b.unit.code}`,
          message: {
            fa: `تداخل فیزیکی بین یونیت ${a.unit.code} (${a.unit.name}) و ${b.unit.code} (${b.unit.name}).`,
            en: `Physical overlap between ${a.unit.code} and ${b.unit.code}.`,
          },
        });
      }
    }
  }
  return warnings;
}

export function calculateLinearMeters(room: Room, templates: UnitTemplate[]): number {
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  let totalMm = 0;
  for (const p of room.placements) {
    const t = tplMap.get(p.unit.templateId);
    if (!t) continue;
    // Count floor-standing units for linear meter pricing convention
    if (t.category === 'base' || t.category === 'tall' || t.category === 'wardrobe') {
      totalMm += getUnitDims(p, t).w;
    }
  }
  return totalMm / 1000;
}

export interface SnapGuide {
  axis: 'x' | 'z';
  value: number;
  kind: 'wall' | 'unit' | 'grid';
}

export function computeSnappedPosition(
  targetId: string,
  proposedX: number,
  proposedZ: number,
  room: Room,
  templates: UnitTemplate[],
  grid: number
): { x: number; z: number; guides: SnapGuide[] } {
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  const current = room.placements.find((p) => p.id === targetId);
  if (!current) {
    return { x: snapValue(proposedX, grid), z: snapValue(proposedZ, grid), guides: [] };
  }

  const shifted: Placement = { ...current, position: [proposedX, current.position[1], proposedZ] };
  const curB = getPlacementBounds(shifted, tplMap.get(current.unit.templateId));
  const curW = curB.maxX - curB.minX;
  const curD = curB.maxZ - curB.minZ;
  const offsetX = curB.minX - proposedX;
  const offsetZ = curB.minZ - proposedZ;

  const snapDist = 65; // mm
  let bestDX = Infinity;
  let bestDZ = Infinity;
  let snappedX = proposedX;
  let snappedZ = proposedZ;
  const guides: SnapGuide[] = [];

  // Snap to walls
  for (const w of room.walls) {
    const isHorizontal = Math.abs(w.a[1] - w.b[1]) < 20;
    const isVertical = Math.abs(w.a[0] - w.b[0]) < 20;
    if (isHorizontal) {
      const wz = w.a[1];
      const dMin = Math.abs(curB.minZ - wz);
      const dMax = Math.abs(curB.maxZ - wz);
      if (dMin < snapDist && dMin < bestDZ) {
        bestDZ = dMin;
        snappedZ = wz - offsetZ;
        guides.push({ axis: 'z', value: wz, kind: 'wall' });
      }
      if (dMax < snapDist && dMax < bestDZ) {
        bestDZ = dMax;
        snappedZ = wz - curD - offsetZ;
        guides.push({ axis: 'z', value: wz, kind: 'wall' });
      }
    }
    if (isVertical) {
      const wx = w.a[0];
      const dMin = Math.abs(curB.minX - wx);
      const dMax = Math.abs(curB.maxX - wx);
      if (dMin < snapDist && dMin < bestDX) {
        bestDX = dMin;
        snappedX = wx - offsetX;
        guides.push({ axis: 'x', value: wx, kind: 'wall' });
      }
      if (dMax < snapDist && dMax < bestDX) {
        bestDX = dMax;
        snappedX = wx - curW - offsetX;
        guides.push({ axis: 'x', value: wx, kind: 'wall' });
      }
    }
  }

  // Snap to other units (same vertical band)
  for (const other of room.placements) {
    if (other.id === targetId) continue;
    const ob = getPlacementBounds(other, tplMap.get(other.unit.templateId));
    const xEdges = [
      { test: curB.minX, target: ob.maxX, newMin: ob.maxX },
      { test: curB.maxX, target: ob.minX, newMin: ob.minX - curW },
      { test: curB.minX, target: ob.minX, newMin: ob.minX },
      { test: curB.maxX, target: ob.maxX, newMin: ob.maxX - curW },
    ];
    for (const c of xEdges) {
      const dist = Math.abs(c.test - c.target);
      if (dist < snapDist && dist < bestDX) {
        bestDX = dist;
        snappedX = c.newMin - offsetX;
        guides.push({ axis: 'x', value: c.target, kind: 'unit' });
      }
    }
    const zEdges = [
      { test: curB.minZ, target: ob.maxZ, newMin: ob.maxZ },
      { test: curB.maxZ, target: ob.minZ, newMin: ob.minZ - curD },
      { test: curB.minZ, target: ob.minZ, newMin: ob.minZ },
      { test: curB.maxZ, target: ob.maxZ, newMin: ob.maxZ - curD },
    ];
    for (const c of zEdges) {
      const dist = Math.abs(c.test - c.target);
      if (dist < snapDist && dist < bestDZ) {
        bestDZ = dist;
        snappedZ = c.newMin - offsetZ;
        guides.push({ axis: 'z', value: c.target, kind: 'unit' });
      }
    }
  }

  if (bestDX === Infinity) snappedX = snapValue(proposedX, grid);
  if (bestDZ === Infinity) snappedZ = snapValue(proposedZ, grid);

  return { x: Math.round(snappedX), z: Math.round(snappedZ), guides: guides.slice(-2) };
}
