import type { ObstacleKind, UtilityKind, UtilityPoint, Wall } from '../model/types';
import { getWallLength } from './geometry';

export interface UtilityMeta {
  kind: UtilityKind;
  labelFa: string;
  labelEn: string;
  short: string;
  color: string;
  defaultHeight: number;
}

export const UTILITY_META: Record<UtilityKind, UtilityMeta> = {
  'water-cold': {
    kind: 'water-cold',
    labelFa: 'آب سرد',
    labelEn: 'Cold Water',
    short: 'C',
    color: '#2563eb',
    defaultHeight: 500,
  },
  'water-hot': {
    kind: 'water-hot',
    labelFa: 'آب گرم',
    labelEn: 'Hot Water',
    short: 'H',
    color: '#dc2626',
    defaultHeight: 500,
  },
  drain: {
    kind: 'drain',
    labelFa: 'فاضلاب',
    labelEn: 'Drain',
    short: 'D',
    color: '#64748b',
    defaultHeight: 420,
  },
  gas: {
    kind: 'gas',
    labelFa: 'شیر گاز',
    labelEn: 'Gas',
    short: 'G',
    color: '#d97706',
    defaultHeight: 650,
  },
  power: {
    kind: 'power',
    labelFa: 'پریز برق',
    labelEn: 'Power Outlet',
    short: '⚡',
    color: '#ca8a04',
    defaultHeight: 1150,
  },
  'hood-duct': {
    kind: 'hood-duct',
    labelFa: 'دودکش هود',
    labelEn: 'Hood Duct',
    short: '◎',
    color: '#0f766e',
    defaultHeight: 2200,
  },
};

export const UTILITY_KINDS: UtilityKind[] = [
  'water-cold',
  'water-hot',
  'drain',
  'gas',
  'power',
  'hood-duct',
];

export interface ObstacleMeta {
  kind: ObstacleKind;
  labelFa: string;
  labelEn: string;
  color: string;
  defaultWidth: number;
  defaultDepth: number;
  defaultHeight: number;
  defaultElevation: number;
}

export const OBSTACLE_META: Record<ObstacleKind, ObstacleMeta> = {
  column: {
    kind: 'column',
    labelFa: 'ستون سازه‌ای',
    labelEn: 'Column',
    color: '#7a756c',
    defaultWidth: 350,
    defaultDepth: 350,
    defaultHeight: 2800,
    defaultElevation: 0,
  },
  'pipe-shaft': {
    kind: 'pipe-shaft',
    labelFa: 'داکت تاسیسات',
    labelEn: 'Pipe Shaft',
    color: '#6b7280',
    defaultWidth: 400,
    defaultDepth: 250,
    defaultHeight: 2800,
    defaultElevation: 0,
  },
  beam: {
    kind: 'beam',
    labelFa: 'تیر سقف / کمر',
    labelEn: 'Ceiling Beam',
    color: '#8b8378',
    defaultWidth: 1600,
    defaultDepth: 300,
    defaultHeight: 350,
    defaultElevation: 2450,
  },
  radiator: {
    kind: 'radiator',
    labelFa: 'رادیاتور / شوفاژ',
    labelEn: 'Radiator',
    color: '#9ca3af',
    defaultWidth: 1000,
    defaultDepth: 120,
    defaultHeight: 600,
    defaultElevation: 120,
  },
};

export const OBSTACLE_KINDS: ObstacleKind[] = ['column', 'pipe-shaft', 'beam', 'radiator'];

export function getRoomCentroid(walls: Wall[]): [number, number] {
  if (walls.length === 0) return [1500, 1500];
  let sx = 0;
  let sz = 0;
  let cnt = 0;
  for (const w of walls) {
    sx += w.a[0] + w.b[0];
    sz += w.a[1] + w.b[1];
    cnt += 2;
  }
  return [sx / cnt, sz / cnt];
}

/**
 * Compute world-space XZ coordinate and inward normal of a wall utility point.
 */
export function getUtilityWorldPose(
  wall: Wall,
  util: UtilityPoint,
  roomCenter: [number, number]
): { x: number; z: number; nx: number; nz: number; angleRad: number } | null {
  const len = getWallLength(wall);
  if (len < 10) return null;
  const tx = (wall.b[0] - wall.a[0]) / len;
  const tz = (wall.b[1] - wall.a[1]) / len;
  let nx = -tz;
  let nz = tx;

  const midX = (wall.a[0] + wall.b[0]) / 2;
  const midZ = (wall.a[1] + wall.b[1]) / 2;
  if ((roomCenter[0] - midX) * nx + (roomCenter[1] - midZ) * nz < 0) {
    nx = -nx;
    nz = -nz;
  }

  const clamped = Math.max(0, Math.min(len, util.offset));
  return {
    x: wall.a[0] + tx * clamped,
    z: wall.a[1] + tz * clamped,
    nx,
    nz,
    angleRad: Math.atan2(tz, tx),
  };
}
