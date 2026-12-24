import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Maximize2,
  MousePointer2,
  PenTool,
  RotateCw,
  Ruler,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Placement, Room, UnitTemplate, Wall } from '../core/model/types';
import {
  computeSnappedPosition,
  getPlacementBounds,
  getRoomBounds,
  getUnitDims,
  getWallLength,
  snapValue,
  type SnapGuide,
} from '../core/room/geometry';
import { getApplianceCutoutSpec } from '../core/room/cutouts';
import type { MergedCountertopResult } from '../core/room/countertops';
import type { RoomErgonomicsReport } from '../core/room/ergonomics';
import { getRoomCentroid, getUtilityWorldPose, OBSTACLE_META, UTILITY_META } from '../core/room/utilities';
import { formatNum } from '../i18n/format';

export type PlanTool = 'select' | 'drawWall' | 'measure';

interface Plan2DProps {
  room: Room;
  templates: UnitTemplate[];
  mergedCountertops?: MergedCountertopResult;
  ergonomics?: RoomErgonomicsReport;
  selectedUnitId: string | null;
  selectedWallId: string | null;
  selectedObstacleId?: string | null;
  selectedUtilityId?: string | null;
  snapGrid: number;
  persianDigits: boolean;
  onSelectUnit: (id: string | null) => void;
  onSelectWall: (id: string | null) => void;
  onSelectObstacle?: (id: string) => void;
  onSelectUtility?: (id: string) => void;
  onMoveUnit: (id: string, pos: [number, number, number]) => void;
  onMoveObstacle?: (id: string, x: number, z: number) => void;
  onMoveUtility?: (id: string, wallId: string, offset: number) => void;
  onResizeUnit: (id: string, width: number) => void;
  onRotateUnit: (id: string, rotationY: number) => void;
  onAddWallDirect: (a: [number, number], b: [number, number]) => void;
  onBeginDrag: () => void;
  onEndDrag: () => void;
}

type DragState =
  | {
      kind: 'move';
      id: string;
      startMouseX: number;
      startMouseY: number;
      startPos: [number, number, number];
      lastDir: 'x' | 'z';
    }
  | {
      kind: 'obstacle';
      id: string;
      startMouseX: number;
      startMouseY: number;
      startX: number;
      startZ: number;
    }
  | {
      kind: 'utility';
      id: string;
      height: number;
    }
  | {
      kind: 'resize';
      id: string;
      startMouseX: number;
      startWidth: number;
    }
  | {
      kind: 'pan';
      startMouseX: number;
      startMouseY: number;
      startPanX: number;
      startPanY: number;
    };

interface DimSegment {
  x1: number;
  x2: number;
  label: string;
  isGap: boolean;
}

function buildAxisChain(
  wall: Wall,
  placements: Placement[],
  tplMap: Map<string, UnitTemplate>
): { axis: 'horizontal' | 'vertical'; coord: number; start: number; end: number; segments: DimSegment[] } | null {
  const dx = wall.b[0] - wall.a[0];
  const dz = wall.b[1] - wall.a[1];
  const len = Math.hypot(dx, dz);
  if (len < 300) return null;

  const isHorizontal = Math.abs(dz) < 10;
  const isVertical = Math.abs(dx) < 10;
  if (!isHorizontal && !isVertical) return null;

  const floorUnits = placements.filter((pl) => pl.position[1] <= 1000);
  const intervals: Array<{ s: number; e: number; code: string }> = [];

  if (isHorizontal) {
    const wz = wall.a[1];
    const minW = Math.min(wall.a[0], wall.b[0]);
    const maxW = Math.max(wall.a[0], wall.b[0]);
    for (const pl of floorUnits) {
      const b = getPlacementBounds(pl, tplMap.get(pl.unit.templateId));
      const touches = Math.abs(b.minZ - wz) < 80 || Math.abs(b.maxZ - wz) < 80;
      if (!touches) continue;
      if (b.maxX > minW + 10 && b.minX < maxW - 10) {
        intervals.push({
          s: Math.max(minW, Math.round(b.minX)),
          e: Math.min(maxW, Math.round(b.maxX)),
          code: pl.unit.code,
        });
      }
    }
    if (intervals.length === 0) return null;
    intervals.sort((a, b) => a.s - b.s);
    const segments: DimSegment[] = [];
    let cursor = minW;
    for (const iv of intervals) {
      if (iv.s > cursor + 15) {
        segments.push({ x1: cursor, x2: iv.s, label: `${Math.round(iv.s - cursor)}`, isGap: true });
      }
      segments.push({ x1: iv.s, x2: iv.e, label: `${Math.round(iv.e - iv.s)}`, isGap: false });
      cursor = Math.max(cursor, iv.e);
    }
    if (maxW > cursor + 15) {
      segments.push({ x1: cursor, x2: maxW, label: `${Math.round(maxW - cursor)}`, isGap: true });
    }
    return { axis: 'horizontal', coord: wz, start: minW, end: maxW, segments };
  }

  // Vertical wall
  const wx = wall.a[0];
  const minW = Math.min(wall.a[1], wall.b[1]);
  const maxW = Math.max(wall.a[1], wall.b[1]);
  for (const pl of floorUnits) {
    const b = getPlacementBounds(pl, tplMap.get(pl.unit.templateId));
    const touches = Math.abs(b.maxX - wx) < 80 || Math.abs(b.minX - wx) < 80;
    if (!touches) continue;
    if (b.maxZ > minW + 10 && b.minZ < maxW - 10) {
      intervals.push({
        s: Math.max(minW, Math.round(b.minZ)),
        e: Math.min(maxW, Math.round(b.maxZ)),
        code: pl.unit.code,
      });
    }
  }
  if (intervals.length === 0) return null;
  intervals.sort((a, b) => a.s - b.s);
  const segments: DimSegment[] = [];
  let cursor = minW;
  for (const iv of intervals) {
    if (iv.s > cursor + 15) {
      segments.push({ x1: cursor, x2: iv.s, label: `${Math.round(iv.s - cursor)}`, isGap: true });
    }
    segments.push({ x1: iv.s, x2: iv.e, label: `${Math.round(iv.e - iv.s)}`, isGap: false });
    cursor = Math.max(cursor, iv.e);
  }
  if (maxW > cursor + 15) {
    segments.push({ x1: cursor, x2: maxW, label: `${Math.round(maxW - cursor)}`, isGap: true });
  }
  return { axis: 'vertical', coord: wx, start: minW, end: maxW, segments };
}

export function Plan2D({
  room,
  templates,
  mergedCountertops,
  ergonomics,
  selectedUnitId,
  selectedWallId,
  selectedObstacleId = null,
  selectedUtilityId = null,
  snapGrid,
  persianDigits,
  onSelectUnit,
  onSelectWall,
  onSelectObstacle,
  onSelectUtility,
  onMoveUnit,
  onMoveObstacle,
  onMoveUtility,
  onResizeUnit,
  onRotateUnit,
  onAddWallDirect,
  onBeginDrag,
  onEndDrag,
}: Plan2DProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(0.155); // px per mm
  const [pan, setPan] = useState({ x: 150, y: 120 });
  const [tool, setTool] = useState<PlanTool>('select');
  const [showErgo, setShowErgo] = useState(true);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [liveDim, setLiveDim] = useState<{ x: number; y: number; text: string } | null>(null);
  const [typedInput, setTypedInput] = useState('');

  // Wall drawing & measurement states
  const [wallStart, setWallStart] = useState<[number, number] | null>(null);
  const [wallHover, setWallHover] = useState<[number, number] | null>(null);
  const [measureA, setMeasureA] = useState<[number, number] | null>(null);
  const [measureB, setMeasureB] = useState<[number, number] | null>(null);
  const [measureLocked, setMeasureLocked] = useState(false);

  const dragRef = useRef<DragState | null>(null);

  const tplMap = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const roomBounds = useMemo(() => getRoomBounds(room), [room]);

  const snapPoints = useMemo(() => {
    const pts: Array<[number, number]> = [];
    for (const w of room.walls) {
      pts.push([w.a[0], w.a[1]], [w.b[0], w.b[1]]);
    }
    for (const pl of room.placements) {
      const b = getPlacementBounds(pl, tplMap.get(pl.unit.templateId));
      pts.push([b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]);
    }
    return pts;
  }, [room.walls, room.placements, tplMap]);

  const dimChains = useMemo(
    () =>
      room.walls
        .map((w) => ({ wallId: w.id, chain: buildAxisChain(w, room.placements, tplMap) }))
        .filter((x): x is { wallId: string; chain: NonNullable<ReturnType<typeof buildAxisChain>> } => x.chain !== null),
    [room.walls, room.placements, tplMap]
  );

  const clientToWorld = (clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const rect = svg.getBoundingClientRect();
    const wx = (clientX - rect.left - pan.x) / zoom;
    const wz = (clientY - rect.top - pan.y) / zoom;
    return [wx, wz];
  };

  const snapWorldPoint = (
    raw: [number, number],
    orthoFrom?: [number, number] | null
  ): [number, number] => {
    const thresholdMm = 110;
    let bestPt: [number, number] | null = null;
    let bestD = thresholdMm;
    for (const pt of snapPoints) {
      const dist = Math.hypot(pt[0] - raw[0], pt[1] - raw[1]);
      if (dist < bestD) {
        bestD = dist;
        bestPt = pt;
      }
    }
    if (bestPt) return [Math.round(bestPt[0]), Math.round(bestPt[1])];

    let x = snapValue(raw[0], Math.max(10, snapGrid));
    let z = snapValue(raw[1], Math.max(10, snapGrid));

    if (orthoFrom) {
      const dx = Math.abs(x - orthoFrom[0]);
      const dz = Math.abs(z - orthoFrom[1]);
      if (dx < dz * 0.22) x = orthoFrom[0];
      else if (dz < dx * 0.22) z = orthoFrom[1];
    }
    return [Math.round(x), Math.round(z)];
  };

  const fitView = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const w = svg.clientWidth || 800;
    const h = svg.clientHeight || 500;
    const rw = Math.max(2000, roomBounds.maxX - roomBounds.minX + 1000);
    const rh = Math.max(2000, roomBounds.maxZ - roomBounds.minZ + 1000);
    const newZoom = Math.min((w * 0.78) / rw, (h * 0.78) / rh);
    setZoom(newZoom);
    setPan({
      x: w / 2 - ((roomBounds.minX + roomBounds.maxX) / 2) * newZoom,
      y: h / 2 - ((roomBounds.minZ + roomBounds.maxZ) / 2) * newZoom,
    });
  };

  // Direct CAD-style numeric typing while dragging / resizing / drawing wall
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTarget = e.target as HTMLElement | null;
      if (activeTarget && (activeTarget.tagName === 'INPUT' || activeTarget.tagName === 'TEXTAREA' || activeTarget.tagName === 'SELECT')) {
        return;
      }

      if (e.key === 'Escape') {
        if (tool === 'drawWall' && wallStart) {
          setWallStart(null);
          setWallHover(null);
          setTypedInput('');
          e.stopPropagation();
        } else if (tool === 'measure' && measureA) {
          setMeasureA(null);
          setMeasureB(null);
          setMeasureLocked(false);
          e.stopPropagation();
        } else if (tool !== 'select') {
          setTool('select');
          e.stopPropagation();
        }
        return;
      }

      const canAcceptNumber =
        (tool === 'drawWall' && wallStart !== null) ||
        dragRef.current?.kind === 'resize' ||
        dragRef.current?.kind === 'move';

      if (!canAcceptNumber) return;

      if (/^[0-9]$/.test(e.key)) {
        setTypedInput((prev) => (prev.length < 6 ? prev + e.key : prev));
        e.preventDefault();
      } else if (e.key === 'Backspace' && typedInput.length > 0) {
        setTypedInput((prev) => prev.slice(0, -1));
        e.preventDefault();
        e.stopPropagation();
      } else if (e.key === 'Enter' && typedInput.length > 0) {
        const val = Number(typedInput);
        if (!Number.isFinite(val) || val <= 0) {
          setTypedInput('');
          return;
        }
        e.preventDefault();
        if (tool === 'drawWall' && wallStart && wallHover) {
          const dx = wallHover[0] - wallStart[0];
          const dz = wallHover[1] - wallStart[1];
          const len = Math.hypot(dx, dz) || 1;
          const ux = dx / len;
          const uz = dz / len;
          const end: [number, number] = [
            Math.round(wallStart[0] + ux * val),
            Math.round(wallStart[1] + uz * val),
          ];
          onAddWallDirect(wallStart, end);
          setWallStart(end);
          setWallHover(end);
        } else if (dragRef.current?.kind === 'resize') {
          const clamped = Math.max(250, Math.min(2800, val));
          onResizeUnit(dragRef.current.id, clamped);
          onEndDrag();
          dragRef.current = null;
          setLiveDim(null);
        } else if (dragRef.current?.kind === 'move') {
          const d = dragRef.current;
          const nextPos: [number, number, number] =
            d.lastDir === 'x'
              ? [d.startPos[0] + val, d.startPos[1], d.startPos[2]]
              : [d.startPos[0], d.startPos[1], d.startPos[2] + val];
          onMoveUnit(d.id, nextPos);
          onEndDrag();
          dragRef.current = null;
          setGuides([]);
          setLiveDim(null);
        }
        setTypedInput('');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [tool, wallStart, wallHover, measureA, typedInput, onAddWallDirect, onResizeUnit, onMoveUnit, onEndDrag]);

  const switchTool = (next: PlanTool) => {
    setTool(next);
    setTypedInput('');
    setWallStart(null);
    setWallHover(null);
    if (next !== 'measure') {
      setMeasureA(null);
      setMeasureB(null);
      setMeasureLocked(false);
    }
  };

  const handleSvgPointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) {
      // Right-click cancels active chain
      if (tool === 'drawWall') {
        setWallStart(null);
        setWallHover(null);
        setTypedInput('');
      }
      return;
    }

    if (tool === 'drawWall') {
      e.stopPropagation();
      const raw = clientToWorld(e.clientX, e.clientY);
      const pt = snapWorldPoint(raw, wallStart);
      if (!wallStart) {
        setWallStart(pt);
        setWallHover(pt);
      } else {
        const len = Math.hypot(pt[0] - wallStart[0], pt[1] - wallStart[1]);
        if (len >= 100) {
          onAddWallDirect(wallStart, pt);
          setWallStart(pt);
          setWallHover(pt);
        }
      }
      setTypedInput('');
      return;
    }

    if (tool === 'measure') {
      e.stopPropagation();
      const raw = clientToWorld(e.clientX, e.clientY);
      const pt = snapWorldPoint(raw, null);
      if (!measureA || measureLocked) {
        setMeasureA(pt);
        setMeasureB(pt);
        setMeasureLocked(false);
      } else {
        setMeasureB(pt);
        setMeasureLocked(true);
      }
      return;
    }

    // Default pan
    onSelectUnit(null);
    onSelectWall(null);
    dragRef.current = {
      kind: 'pan',
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (tool === 'drawWall') {
      const raw = clientToWorld(e.clientX, e.clientY);
      const pt = snapWorldPoint(raw, wallStart);
      setWallHover(pt);
      return;
    }

    if (tool === 'measure' && measureA && !measureLocked) {
      const raw = clientToWorld(e.clientX, e.clientY);
      const pt = snapWorldPoint(raw, null);
      setMeasureB(pt);
      return;
    }

    const d = dragRef.current;
    if (!d) return;

    if (d.kind === 'utility') {
      const [wx, wz] = clientToWorld(e.clientX, e.clientY);
      let bestWallId: string | null = null;
      let bestOffset = 0;
      let bestDist = Infinity;
      let bestPt: [number, number] = [wx, wz];

      for (const w of room.walls) {
        const dx = w.b[0] - w.a[0];
        const dz = w.b[1] - w.a[1];
        const len2 = dx * dx + dz * dz;
        if (len2 < 100) continue;
        const len = Math.sqrt(len2);
        const tRaw = ((wx - w.a[0]) * dx + (wz - w.a[1]) * dz) / len2;
        const tClamped = Math.max(0, Math.min(1, tRaw));
        const px = w.a[0] + dx * tClamped;
        const pz = w.a[1] + dz * tClamped;
        const dist = Math.hypot(wx - px, wz - pz);
        if (dist < bestDist) {
          bestDist = dist;
          bestWallId = w.id;
          bestOffset = Math.max(0, Math.min(Math.round(len), snapValue(tClamped * len, 10)));
          bestPt = [px, pz];
        }
      }
      if (bestWallId) {
        onMoveUtility?.(d.id, bestWallId, bestOffset);
        setLiveDim({
          x: bestPt[0],
          y: bestPt[1] - 135,
          text: `${formatNum(bestOffset, { persian: persianDigits, separator: false })} mm · h:${formatNum(d.height, { persian: persianDigits, separator: false })}`,
        });
      }
      return;
    }

    const dxPx = e.clientX - d.startMouseX;

    if (d.kind === 'pan') {
      const dyPx = e.clientY - d.startMouseY;
      setPan({ x: d.startPanX + dxPx, y: d.startPanY + dyPx });
      return;
    }

    if (d.kind === 'move') {
      const dyPx = e.clientY - d.startMouseY;
      d.lastDir = Math.abs(dxPx) >= Math.abs(dyPx) ? 'x' : 'z';
      const propX = d.startPos[0] + dxPx / zoom;
      const propZ = d.startPos[2] + dyPx / zoom;
      const snapped = computeSnappedPosition(d.id, propX, propZ, room, templates, snapGrid);
      setGuides(snapped.guides);
      onMoveUnit(d.id, [snapped.x, d.startPos[1], snapped.z]);
      setLiveDim({
        x: snapped.x,
        y: snapped.z - 120,
        text: `X:${formatNum(snapped.x, { persian: persianDigits, separator: false })}  Z:${formatNum(snapped.z, { persian: persianDigits, separator: false })}`,
      });
      return;
    }

    if (d.kind === 'obstacle') {
      const dyPx = e.clientY - d.startMouseY;
      const step = Math.max(10, snapGrid);
      const nextX = snapValue(d.startX + dxPx / zoom, step);
      const nextZ = snapValue(d.startZ + dyPx / zoom, step);
      onMoveObstacle?.(d.id, nextX, nextZ);
      setLiveDim({
        x: nextX,
        y: nextZ - 120,
        text: `X:${formatNum(nextX, { persian: persianDigits, separator: false })}  Z:${formatNum(nextZ, { persian: persianDigits, separator: false })}`,
      });
      return;
    }

    if (d.kind === 'resize') {
      const deltaMm = dxPx / zoom;
      const newW = Math.max(250, Math.min(2800, snapValue(d.startWidth + deltaMm, 10)));
      onResizeUnit(d.id, newW);
      const pl = room.placements.find((p) => p.id === d.id);
      if (pl) {
        setLiveDim({
          x: pl.position[0] + newW / 2,
          y: pl.position[2] - 110,
          text: `${formatNum(newW, { persian: persianDigits, separator: false })} mm`,
        });
      }
    }
  };

  const handlePointerUp = () => {
    if (
      dragRef.current &&
      (dragRef.current.kind === 'move' ||
        dragRef.current.kind === 'resize' ||
        dragRef.current.kind === 'obstacle' ||
        dragRef.current.kind === 'utility')
    ) {
      onEndDrag();
    }
    dragRef.current = null;
    setGuides([]);
    setLiveDim(null);
    setTypedInput('');
  };

  const startMove = (e: React.PointerEvent, pl: Placement) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    onSelectUnit(pl.id);
    onBeginDrag();
    dragRef.current = {
      kind: 'move',
      id: pl.id,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startPos: [...pl.position],
      lastDir: 'x',
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const startResize = (e: React.PointerEvent, pl: Placement, curW: number) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    onSelectUnit(pl.id);
    onBeginDrag();
    dragRef.current = {
      kind: 'resize',
      id: pl.id,
      startMouseX: e.clientX,
      startWidth: curW,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const selectedPlacement = room.placements.find((p) => p.id === selectedUnitId);

  const renderAppliancePlanSymbol = (
    appliance: UnitTemplate['appliance'],
    w: number,
    d: number,
    hasCountertop: boolean
  ) => {
    if (!appliance) return null;
    const overhang = hasCountertop ? 30 : 0;
    const spec = getApplianceCutoutSpec(appliance, w, d, overhang);
    const { outer, cutout } = spec;

    if (appliance === 'sink') {
      const bw = (cutout.w - 48) / 2;
      const deckH = 52;
      const bowlH = Math.max(120, cutout.d - deckH - 18);
      const bowlY = cutout.z + deckH + 6;
      const cutLabel = `${formatNum(Math.round(cutout.w), { persian: persianDigits, separator: false })}×${formatNum(Math.round(cutout.d), { persian: persianDigits, separator: false })}`;
      return (
        <g pointerEvents="none">
          {/* Outer stainless sink rim */}
          <rect
            x={outer.x}
            y={outer.z}
            width={outer.w}
            height={outer.d}
            rx={outer.radius}
            fill="var(--bg-surface)"
            fillOpacity={0.6}
            stroke="var(--accent)"
            strokeWidth={9}
          />
          {/* Actual countertop cutout hole (hatched + dashed cut line) */}
          <rect
            x={cutout.x}
            y={cutout.z}
            width={cutout.w}
            height={cutout.d}
            rx={cutout.radius}
            fill="url(#plan-cutout-hatch)"
            stroke="var(--status-error)"
            strokeWidth={10}
            strokeDasharray="24 14"
          />
          {/* Left & right recessed bowls */}
          <rect
            x={cutout.x + 12}
            y={bowlY}
            width={bw}
            height={bowlH}
            rx={14}
            fill="var(--bg-canvas)"
            fillOpacity={0.68}
            stroke="var(--accent)"
            strokeWidth={8}
          />
          <rect
            x={cutout.x + 36 + bw}
            y={bowlY}
            width={bw}
            height={bowlH}
            rx={14}
            fill="var(--bg-canvas)"
            fillOpacity={0.68}
            stroke="var(--accent)"
            strokeWidth={8}
          />
          {/* Drain circles */}
          <circle cx={cutout.x + 12 + bw / 2} cy={bowlY + bowlH * 0.42} r={22} fill="none" stroke="var(--accent)" strokeWidth={6} />
          <circle cx={cutout.x + 36 + bw + bw / 2} cy={bowlY + bowlH * 0.42} r={22} fill="none" stroke="var(--accent)" strokeWidth={6} />
          {/* Faucet deck & spout */}
          <circle cx={w / 2} cy={cutout.z + deckH * 0.52} r={16} fill="var(--accent)" />
          <line x1={w / 2} y1={cutout.z + deckH * 0.52} x2={w / 2} y2={cutout.z + deckH + 55} stroke="var(--accent)" strokeWidth={12} strokeLinecap="round" />
          {/* Cutout dimension tag */}
          <text
            x={w / 2}
            y={outer.z + outer.d - 16}
            textAnchor="middle"
            fontSize={58}
            fill="var(--status-error)"
            className="font-mono-tech"
            style={{ paintOrder: 'stroke', stroke: 'var(--bg-surface)', strokeWidth: 16 }}
          >
            CUT {cutLabel}
          </text>
        </g>
      );
    }

    if (appliance === 'hob') {
      const cutLabel = `${formatNum(Math.round(cutout.w), { persian: persianDigits, separator: false })}×${formatNum(Math.round(cutout.d), { persian: persianDigits, separator: false })}`;
      const knobY = outer.z + outer.d - 34;
      return (
        <g pointerEvents="none">
          {/* Outer tempered glass hob rim */}
          <rect
            x={outer.x}
            y={outer.z}
            width={outer.w}
            height={outer.d}
            rx={outer.radius}
            fill="var(--text-primary)"
            fillOpacity={0.08}
            stroke="var(--text-primary)"
            strokeWidth={10}
          />
          {/* Actual countertop stone cutout hole */}
          <rect
            x={cutout.x}
            y={cutout.z}
            width={cutout.w}
            height={cutout.d}
            rx={cutout.radius}
            fill="url(#plan-cutout-hatch)"
            stroke="var(--status-error)"
            strokeWidth={9}
            strokeDasharray="24 14"
          />
          {/* 5 gas burners */}
          <circle cx={w / 2} cy={outer.z + outer.d * 0.46} r={58} fill="none" stroke="var(--status-error)" strokeWidth={9} />
          <circle cx={w / 2} cy={outer.z + outer.d * 0.46} r={24} fill="var(--status-error)" fillOpacity={0.28} />
          <circle cx={outer.x + outer.w * 0.2} cy={outer.z + outer.d * 0.27} r={42} fill="none" stroke="var(--text-secondary)" strokeWidth={7} />
          <circle cx={outer.x + outer.w * 0.8} cy={outer.z + outer.d * 0.27} r={42} fill="none" stroke="var(--text-secondary)" strokeWidth={7} />
          <circle cx={outer.x + outer.w * 0.2} cy={outer.z + outer.d * 0.67} r={34} fill="none" stroke="var(--text-secondary)" strokeWidth={7} />
          <circle cx={outer.x + outer.w * 0.8} cy={outer.z + outer.d * 0.67} r={46} fill="none" stroke="var(--text-secondary)" strokeWidth={7} />
          {/* 5 front control knobs */}
          {[0, 1, 2, 3, 4].map((i) => (
            <circle
              key={i}
              cx={w / 2 + (i - 2) * (outer.w * 0.115)}
              cy={knobY}
              r={12}
              fill="var(--text-primary)"
              fillOpacity={0.65}
            />
          ))}
          {/* Cutout dimension tag */}
          <text
            x={w / 2}
            y={outer.z + 44}
            textAnchor="middle"
            fontSize={58}
            fill="var(--status-error)"
            className="font-mono-tech"
            style={{ paintOrder: 'stroke', stroke: 'var(--bg-surface)', strokeWidth: 16 }}
          >
            CUT {cutLabel}
          </text>
        </g>
      );
    }

    if (appliance === 'hood') {
      const duct = spec.duct;
      return (
        <g pointerEvents="none">
          {/* Bottom panel extractor cutout opening */}
          <rect
            x={cutout.x}
            y={cutout.z}
            width={cutout.w}
            height={cutout.d}
            rx={cutout.radius}
            fill="var(--status-warning)"
            fillOpacity={0.12}
            stroke="var(--status-warning)"
            strokeWidth={9}
            strokeDasharray="24 14"
          />
          {/* Top circular exhaust duct Ø150 cutout */}
          {duct && (
            <>
              <circle
                cx={duct.cx}
                cy={duct.cz}
                r={duct.diameter / 2}
                fill="var(--bg-surface)"
                fillOpacity={0.55}
                stroke="var(--status-error)"
                strokeWidth={9}
                strokeDasharray="20 12"
              />
              <line x1={duct.cx - duct.diameter / 2 - 18} y1={duct.cz} x2={duct.cx + duct.diameter / 2 + 18} y2={duct.cz} stroke="var(--status-error)" strokeWidth={5} />
              <line x1={duct.cx} y1={duct.cz - duct.diameter / 2 - 18} x2={duct.cx} y2={duct.cz + duct.diameter / 2 + 18} stroke="var(--status-error)" strokeWidth={5} />
              <text
                x={duct.cx}
                y={duct.cz - duct.diameter / 2 - 18}
                textAnchor="middle"
                fontSize={52}
                fill="var(--status-error)"
                className="font-mono-tech"
                style={{ paintOrder: 'stroke', stroke: 'var(--bg-surface)', strokeWidth: 14 }}
              >
                Ø{Math.round(duct.diameter)}
              </text>
            </>
          )}
        </g>
      );
    }

    if (appliance === 'oven') {
      return (
        <g pointerEvents="none">
          {/* Built-in oven niche cutout footprint */}
          <rect
            x={cutout.x}
            y={cutout.z}
            width={cutout.w}
            height={cutout.d}
            rx={cutout.radius}
            fill="url(#plan-cutout-hatch)"
            stroke="var(--status-error)"
            strokeWidth={8}
            strokeDasharray="22 14"
          />
          {/* Front stainless glass bezel strip */}
          <rect
            x={outer.x}
            y={d - 46}
            width={outer.w}
            height={30}
            fill="var(--status-error)"
            fillOpacity={0.35}
            stroke="var(--status-error)"
            strokeWidth={7}
          />
          {/* Oven front bar handle overhang */}
          <line
            x1={outer.x + 65}
            y1={d + 20}
            x2={outer.x + outer.w - 65}
            y2={d + 20}
            stroke="var(--status-error)"
            strokeWidth={11}
            strokeLinecap="round"
          />
          <text
            x={w / 2}
            y={cutout.z + 64}
            textAnchor="middle"
            fontSize={54}
            fill="var(--status-error)"
            className="font-mono-tech"
            style={{ paintOrder: 'stroke', stroke: 'var(--bg-surface)', strokeWidth: 14 }}
          >
            OVEN {Math.round(cutout.w)}
          </text>
        </g>
      );
    }
    return null;
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
      dir="ltr"
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg
        ref={svgRef}
        className={`h-full w-full ${tool === 'select' ? 'cursor-default' : 'cursor-crosshair'}`}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={(e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.12 : 0.89;
          setZoom((z) => Math.max(0.06, Math.min(0.65, z * factor)));
        }}
      >
        <defs>
          <pattern
            id="plan-grid-minor"
            width={100 * zoom}
            height={100 * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (100 * zoom)}
            y={pan.y % (100 * zoom)}
          >
            <path
              d={`M ${100 * zoom} 0 L 0 0 0 ${100 * zoom}`}
              fill="none"
              stroke="var(--grid-minor)"
              strokeWidth={1}
            />
          </pattern>
          <pattern
            id="plan-grid-major"
            width={500 * zoom}
            height={500 * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (500 * zoom)}
            y={pan.y % (500 * zoom)}
          >
            <path
              d={`M ${500 * zoom} 0 L 0 0 0 ${500 * zoom}`}
              fill="none"
              stroke="var(--grid-major)"
              strokeWidth={1}
            />
          </pattern>
          <pattern
            id="plan-cutout-hatch"
            width={64}
            height={64}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1={0}
              y1={0}
              x2={0}
              y2={64}
              stroke="var(--status-error)"
              strokeWidth={8}
              strokeOpacity={0.2}
            />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="url(#plan-grid-minor)" />
        <rect width="100%" height="100%" fill="url(#plan-grid-major)" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Automatic dimension chains along axis-aligned walls */}
          {dimChains.map(({ wallId, chain }) => {
            if (chain.axis === 'horizontal') {
              const y = chain.coord - 430;
              return (
                <g key={`chain-${wallId}`} pointerEvents="none">
                  <line x1={chain.start} y1={y} x2={chain.end} y2={y} stroke="var(--accent)" strokeWidth={8} />
                  {chain.segments.map((seg, i) => (
                    <g key={i}>
                      <line x1={seg.x1} y1={y - 48} x2={seg.x1} y2={y + 62} stroke="var(--accent)" strokeWidth={7} />
                      <text
                        x={(seg.x1 + seg.x2) / 2}
                        y={y - 26}
                        textAnchor="middle"
                        fontSize={86}
                        fill={seg.isGap ? 'var(--status-warning)' : 'var(--accent)'}
                        className="font-mono-tech"
                      >
                        {formatNum(Number(seg.label), { persian: persianDigits, separator: false })}
                      </text>
                    </g>
                  ))}
                  <line x1={chain.end} y1={y - 48} x2={chain.end} y2={y + 62} stroke="var(--accent)" strokeWidth={7} />
                </g>
              );
            }
            const x = chain.coord + 430;
            return (
              <g key={`chain-${wallId}`} pointerEvents="none">
                <line x1={x} y1={chain.start} x2={x} y2={chain.end} stroke="var(--accent)" strokeWidth={8} />
                {chain.segments.map((seg, i) => (
                  <g key={i}>
                    <line x1={x - 52} y1={seg.x1} x2={x + 52} y2={seg.x1} stroke="var(--accent)" strokeWidth={7} />
                    <text
                      x={x + 36}
                      y={(seg.x1 + seg.x2) / 2 + 28}
                      textAnchor="start"
                      fontSize={86}
                      fill={seg.isGap ? 'var(--status-warning)' : 'var(--accent)'}
                      className="font-mono-tech"
                    >
                      {formatNum(Number(seg.label), { persian: persianDigits, separator: false })}
                    </text>
                  </g>
                ))}
                <line x1={x - 52} y1={chain.end} x2={x + 52} y2={chain.end} stroke="var(--accent)" strokeWidth={7} />
              </g>
            );
          })}

          {/* Room walls */}
          {room.walls.map((wall) => {
            const len = getWallLength(wall);
            const angle = (Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]) * 180) / Math.PI;
            const isSel = selectedWallId === wall.id;
            const ops = room.openings.filter((o) => o.wallId === wall.id);
            return (
              <g
                key={wall.id}
                transform={`translate(${wall.a[0]}, ${wall.a[1]}) rotate(${angle})`}
                onPointerDown={(e) => {
                  if (tool !== 'select') return;
                  e.stopPropagation();
                  onSelectWall(wall.id);
                }}
                className={tool === 'select' ? 'cursor-pointer' : undefined}
              >
                <rect
                  x={0}
                  y={-wall.thickness}
                  width={len}
                  height={wall.thickness}
                  fill={isSel ? 'var(--accent)' : 'var(--text-primary)'}
                  fillOpacity={isSel ? 0.85 : 0.72}
                />
                {/* Dimension label outside wall */}
                <text
                  x={len / 2}
                  y={-wall.thickness - 85}
                  textAnchor="middle"
                  fontSize={106}
                  fill="var(--text-secondary)"
                  className="font-mono-tech"
                >
                  {formatNum(len, { persian: persianDigits, separator: false })} mm
                </text>

                {/* Openings (doors & windows) */}
                {ops.map((op) =>
                  op.kind === 'window' ? (
                    <g key={op.id} transform={`translate(${op.offset}, ${-wall.thickness})`}>
                      <rect x={0} y={0} width={op.width} height={wall.thickness} fill="var(--bg-surface)" />
                      <line x1={0} y1={wall.thickness * 0.35} x2={op.width} y2={wall.thickness * 0.35} stroke="var(--accent)" strokeWidth={18} />
                      <line x1={0} y1={wall.thickness * 0.65} x2={op.width} y2={wall.thickness * 0.65} stroke="var(--accent)" strokeWidth={18} />
                    </g>
                  ) : (
                    <g key={op.id} transform={`translate(${op.offset}, ${-wall.thickness})`}>
                      <rect x={0} y={0} width={op.width} height={wall.thickness} fill="var(--bg-canvas)" />
                      <line x1={0} y1={wall.thickness} x2={0} y2={wall.thickness + op.width} stroke="var(--text-secondary)" strokeWidth={18} />
                      <path
                        d={`M 0 ${wall.thickness + op.width} A ${op.width} ${op.width} 0 0 0 ${op.width} ${wall.thickness}`}
                        fill="none"
                        stroke="var(--text-muted)"
                        strokeWidth={12}
                        strokeDasharray="40 28"
                      />
                    </g>
                  )
                )}
              </g>
            );
          })}

          {/* Room obstacles (columns, pipe shafts, beams, radiators) */}
          {room.obstacles.map((obs) => {
            const isSel = selectedObstacleId === obs.id;
            const kind = obs.kind ?? 'column';
            const meta = OBSTACLE_META[kind];
            const isBeam = kind === 'beam';
            return (
              <g
                key={obs.id}
                onPointerDown={(e) => {
                  if (tool !== 'select') return;
                  e.stopPropagation();
                  onSelectObstacle?.(obs.id);
                  if (onMoveObstacle) {
                    onBeginDrag();
                    dragRef.current = {
                      kind: 'obstacle',
                      id: obs.id,
                      startMouseX: e.clientX,
                      startMouseY: e.clientY,
                      startX: obs.x,
                      startZ: obs.z,
                    };
                    (e.currentTarget as Element).setPointerCapture(e.pointerId);
                  }
                }}
                className={tool === 'select' ? 'cursor-move' : undefined}
              >
                <rect
                  x={obs.x}
                  y={obs.z}
                  width={obs.width}
                  height={obs.depth}
                  fill={meta.color}
                  fillOpacity={isBeam ? 0.22 : 0.42}
                  stroke={isSel ? 'var(--accent)' : meta.color}
                  strokeWidth={isSel ? 22 : 12}
                  strokeDasharray={isBeam ? '60 35' : undefined}
                />
                {!isBeam && (
                  <>
                    <line x1={obs.x} y1={obs.z} x2={obs.x + obs.width} y2={obs.z + obs.depth} stroke={meta.color} strokeWidth={8} opacity={0.7} />
                    <line x1={obs.x + obs.width} y1={obs.z} x2={obs.x} y2={obs.z + obs.depth} stroke={meta.color} strokeWidth={8} opacity={0.7} />
                  </>
                )}
                <text
                  x={obs.x + obs.width / 2}
                  y={obs.z + obs.depth / 2 + 28}
                  textAnchor="middle"
                  fontSize={72}
                  fontWeight={600}
                  fill="var(--text-primary)"
                  pointerEvents="none"
                >
                  {obs.label}
                </text>
              </g>
            );
          })}

          {/* Wall utility markers (plumbing, drain, gas, power, hood duct) */}
          {(() => {
            const center = getRoomCentroid(room.walls);
            return (room.utilities ?? []).map((ut) => {
              const wall = room.walls.find((w) => w.id === ut.wallId);
              if (!wall) return null;
              const pose = getUtilityWorldPose(wall, ut, center);
              if (!pose) return null;
              const meta = UTILITY_META[ut.kind];
              const isSel = selectedUtilityId === ut.id;
              const mx = pose.x + pose.nx * 88;
              const mz = pose.z + pose.nz * 88;
              return (
                <g
                  key={ut.id}
                  onPointerDown={(e) => {
                    if (tool !== 'select') return;
                    e.stopPropagation();
                    onSelectUtility?.(ut.id);
                    if (onMoveUtility) {
                      onBeginDrag();
                      dragRef.current = {
                        kind: 'utility',
                        id: ut.id,
                        height: ut.height,
                      };
                      (e.currentTarget as Element).setPointerCapture(e.pointerId);
                    }
                  }}
                  className={tool === 'select' ? 'cursor-grab active:cursor-grabbing' : undefined}
                >
                  <line x1={pose.x} y1={pose.z} x2={mx} y2={mz} stroke={meta.color} strokeWidth={12} />
                  <circle
                    cx={mx}
                    cy={mz}
                    r={isSel ? 82 : 66}
                    fill="var(--bg-surface)"
                    stroke={isSel ? 'var(--accent)' : meta.color}
                    strokeWidth={isSel ? 22 : 16}
                  />
                  <text
                    x={mx}
                    y={mz + 28}
                    textAnchor="middle"
                    fontSize={78}
                    fontWeight={700}
                    fill={meta.color}
                    pointerEvents="none"
                  >
                    {meta.short}
                  </text>
                  <title>{`${ut.label || meta.labelFa} — ${ut.height}mm`}</title>
                </g>
              );
            });
          })()}

          {/* Snap guides */}
          {guides.map((g, i) =>
            g.axis === 'x' ? (
              <line
                key={i}
                x1={g.value}
                y1={roomBounds.minZ - 400}
                x2={g.value}
                y2={roomBounds.maxZ + 600}
                stroke="var(--accent)"
                strokeWidth={12}
                strokeDasharray="36 24"
              />
            ) : (
              <line
                key={i}
                x1={roomBounds.minX - 400}
                y1={g.value}
                x2={roomBounds.maxX + 600}
                y2={g.value}
                stroke="var(--accent)"
                strokeWidth={12}
                strokeDasharray="36 24"
              />
            )
          )}

          {/* Floor-standing units first, then upper wall units with dashed outlines */}
          {[...room.placements]
            .sort((a, b) => a.position[1] - b.position[1])
            .map((pl) => {
              const tpl = tplMap.get(pl.unit.templateId);
              const { w, d } = getUnitDims(pl, tpl);
              const isUpper = pl.position[1] > 1000;
              const isSel = pl.id === selectedUnitId;
              const b = getPlacementBounds(pl, tpl);

              return (
                <g key={pl.id}>
                  <g
                    transform={`translate(${pl.position[0]}, ${pl.position[2]}) rotate(${-pl.rotationY})`}
                    onPointerDown={(e) => startMove(e, pl)}
                    className={tool === 'select' ? 'cursor-move' : undefined}
                  >
                    {/* Countertop overhang slab outline for base units */}
                    {!isUpper && tpl?.hasCountertop && (
                      <rect
                        x={0}
                        y={0}
                        width={w}
                        height={d + 30}
                        fill="var(--bg-surface)"
                        fillOpacity={isSel ? 0.25 : 0.4}
                        stroke="var(--text-muted)"
                        strokeWidth={9}
                        strokeDasharray="28 16"
                        pointerEvents="none"
                      />
                    )}

                    <rect
                      x={0}
                      y={0}
                      width={w}
                      height={d}
                      fill={isSel ? 'var(--accent-soft)' : isUpper ? 'none' : 'var(--bg-surface)'}
                      fillOpacity={isUpper ? 0 : 0.96}
                      stroke={isSel ? 'var(--accent)' : isUpper ? 'var(--status-warning)' : 'var(--text-primary)'}
                      strokeWidth={isSel ? 26 : 14}
                      strokeDasharray={isUpper ? '45 25' : undefined}
                    />

                    {/* Appliance cutout silhouette directly on countertop/panel */}
                    {renderAppliancePlanSymbol(tpl?.appliance, w, d, Boolean(tpl?.hasCountertop))}

                    {/* Front side double tick mark */}
                    <line
                      x1={25}
                      y1={d - 22}
                      x2={w - 25}
                      y2={d - 22}
                      stroke={isSel ? 'var(--accent)' : 'var(--text-muted)'}
                      strokeWidth={10}
                    />
                    {/* Code & size label */}
                    <text
                      x={w / 2}
                      y={isUpper ? d / 2 + (tpl?.appliance ? 65 : -15) : d / 2 - 26}
                      textAnchor="middle"
                      fontSize={tpl?.appliance ? 96 : 112}
                      fontWeight={600}
                      fill={isSel ? 'var(--accent)' : 'var(--text-primary)'}
                      className="font-mono-tech"
                      style={{ paintOrder: 'stroke', stroke: 'var(--bg-surface)', strokeWidth: 22 }}
                    >
                      {pl.unit.code}
                    </text>
                    {!tpl?.appliance && (
                      <text
                        x={w / 2}
                        y={isUpper ? d / 2 + 95 : d / 2 + 95}
                        textAnchor="middle"
                        fontSize={90}
                        fill="var(--text-secondary)"
                        className="font-mono-tech"
                        style={{ paintOrder: 'stroke', stroke: 'var(--bg-surface)', strokeWidth: 18 }}
                      >
                        {formatNum(w, { persian: persianDigits, separator: false })}×{formatNum(d, { persian: persianDigits, separator: false })}
                      </text>
                    )}

                    {/* Live width resize handle on right edge when selected & axis-aligned */}
                    {isSel && tool === 'select' && Math.abs(pl.rotationY) < 5 && (
                      <rect
                        x={w - 30}
                        y={d / 2 - 110}
                        width={60}
                        height={220}
                        rx={14}
                        fill="var(--accent)"
                        className="cursor-ew-resize"
                        onPointerDown={(e) => startResize(e, pl, w)}
                      />
                    )}
                  </g>

                  {isUpper && (
                    <title>{`${pl.unit.code} (y=${Math.round(b.minY)}mm)`}</title>
                  )}
                </g>
              );
            })}

          {/* Continuous countertop seam indicators (butt splits & L-corner miters) */}
          {mergedCountertops && mergedCountertops.seams.length > 0 && (
            <g pointerEvents="none">
              {mergedCountertops.seams.map((seam, idx) => (
                <g key={`seam-${idx}`} transform={`translate(${seam.worldX}, ${seam.worldZ})`}>
                  {seam.kind === 'max-length-butt' ? (
                    <>
                      <line x1={0} y1={-40} x2={0} y2={620} stroke="var(--status-error)" strokeWidth={18} strokeDasharray="36 22" />
                      <circle cx={0} cy={300} r={42} fill="var(--status-error)" fillOpacity={0.9} />
                      <text x={0} y={-85} textAnchor="middle" fontSize={78} fill="var(--status-error)" className="font-mono-tech">
                        JOINT
                      </text>
                    </>
                  ) : (
                    <>
                      <line x1={-280} y1={-280} x2={280} y2={280} stroke="var(--accent)" strokeWidth={16} strokeDasharray="40 24" />
                      <circle cx={0} cy={0} r={34} fill="var(--accent)" />
                      <text x={0} y={-75} textAnchor="middle" fontSize={72} fill="var(--accent)" className="font-mono-tech">
                        45°
                      </text>
                    </>
                  )}
                </g>
              ))}
            </g>
          )}

          {/* Ergonomics: Blocked Swing Zones, Overlaps & Work Triangle overlay */}
          {showErgo && ergonomics && (
            <g pointerEvents="none">
              {/* Blocked door/drawer swing clearance zones */}
              {ergonomics.swingZones
                .filter((z) => z.blocked)
                .map((z) => (
                  <polygon
                    key={`sw-${z.placementId}`}
                    points={z.poly.map(([x, zz]) => `${x},${zz}`).join(' ')}
                    fill="rgba(217,119,6,0.18)"
                    stroke="#d97706"
                    strokeWidth={18}
                    strokeDasharray="48 28"
                  />
                ))}

              {/* Overlapping unit highlight rings */}
              {ergonomics.overlappingPlacementIds.map((pid) => {
                const pl = room.placements.find((p) => p.id === pid);
                if (!pl) return null;
                const b = getPlacementBounds(pl, tplMap.get(pl.unit.templateId));
                return (
                  <rect
                    key={`ov-${pid}`}
                    x={b.minX - 18}
                    y={b.minZ - 18}
                    width={b.maxX - b.minX + 36}
                    height={b.maxZ - b.minZ + 36}
                    fill="rgba(220,38,38,0.16)"
                    stroke="#dc2626"
                    strokeWidth={24}
                    strokeDasharray="52 24"
                    rx={20}
                  />
                );
              })}

              {/* Work triangle legs & station markers */}
              {ergonomics.triangle.legs.map((leg) => {
                const col =
                  leg.status === 'optimal'
                    ? '#16a34a'
                    : leg.status === 'blocked'
                      ? '#dc2626'
                      : '#d97706';
                const mx = (leg.fromPoint[0] + leg.toPoint[0]) / 2;
                const mz = (leg.fromPoint[1] + leg.toPoint[1]) / 2;
                return (
                  <g key={`tri-${leg.from}-${leg.to}`}>
                    <line
                      x1={leg.fromPoint[0]}
                      y1={leg.fromPoint[1]}
                      x2={leg.toPoint[0]}
                      y2={leg.toPoint[1]}
                      stroke={col}
                      strokeWidth={22}
                      strokeDasharray={leg.status === 'blocked' ? '64 36' : '84 44'}
                      strokeOpacity={0.9}
                    />
                    <rect
                      x={mx - 230}
                      y={mz - 78}
                      width={460}
                      height={146}
                      rx={26}
                      fill="var(--bg-surface)"
                      stroke={col}
                      strokeWidth={16}
                    />
                    <text
                      x={mx}
                      y={mz + 22}
                      textAnchor="middle"
                      fontSize={92}
                      fontWeight={700}
                      fill={col}
                      className="font-mono-tech"
                    >
                      {formatNum(leg.lengthMm, { persian: persianDigits, separator: false })} mm
                    </text>
                  </g>
                );
              })}
              {Object.values(ergonomics.triangle.stations).map((st) => {
                if (!st) return null;
                return (
                  <g key={`stn-${st.kind}`} transform={`translate(${st.point[0]}, ${st.point[1]})`}>
                    <circle r={74} fill="var(--accent)" stroke="var(--bg-surface)" strokeWidth={18} />
                    <text
                      y={24}
                      textAnchor="middle"
                      fontSize={62}
                      fontWeight={700}
                      fill="var(--accent-text)"
                    >
                      {st.label.fa}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* Wall drawing live preview */}
          {tool === 'drawWall' && wallHover && (
            <g pointerEvents="none">
              <circle cx={wallHover[0]} cy={wallHover[1]} r={42} fill="var(--accent)" fillOpacity={0.5} />
              {wallStart && (
                <>
                  <line
                    x1={wallStart[0]}
                    y1={wallStart[1]}
                    x2={wallHover[0]}
                    y2={wallHover[1]}
                    stroke="var(--accent)"
                    strokeWidth={36}
                    strokeOpacity={0.65}
                    strokeDasharray="60 32"
                  />
                  <circle cx={wallStart[0]} cy={wallStart[1]} r={46} fill="var(--accent)" />
                  {(() => {
                    const dx = wallHover[0] - wallStart[0];
                    const dz = wallHover[1] - wallStart[1];
                    const len = Math.round(Math.hypot(dx, dz));
                    const ang = Math.round(((Math.atan2(dz, dx) * 180) / Math.PI + 360) % 360);
                    return (
                      <g transform={`translate(${(wallStart[0] + wallHover[0]) / 2}, ${(wallStart[1] + wallHover[1]) / 2 - 150})`}>
                        <rect x={-360} y={-90} width={720} height={150} rx={24} fill="var(--accent)" />
                        <text
                          x={0}
                          y={20}
                          textAnchor="middle"
                          fontSize={96}
                          fill="var(--accent-text)"
                          className="font-mono-tech"
                        >
                          {formatNum(len, { persian: persianDigits, separator: false })} mm · {ang}°
                        </text>
                      </g>
                    );
                  })()}
                </>
              )}
            </g>
          )}

          {/* Measurement tape overlay */}
          {measureA && measureB && (
            <g pointerEvents="none">
              <line
                x1={measureA[0]}
                y1={measureA[1]}
                x2={measureB[0]}
                y2={measureB[1]}
                stroke="var(--status-error)"
                strokeWidth={18}
                strokeDasharray="48 26"
              />
              <circle cx={measureA[0]} cy={measureA[1]} r={44} fill="var(--status-error)" />
              <circle cx={measureB[0]} cy={measureB[1]} r={44} fill="var(--status-error)" />
              {(() => {
                const dx = Math.round(Math.abs(measureB[0] - measureA[0]));
                const dz = Math.round(Math.abs(measureB[1] - measureA[1]));
                const dist = Math.round(Math.hypot(dx, dz));
                const mx = (measureA[0] + measureB[0]) / 2;
                const my = (measureA[1] + measureB[1]) / 2 - 150;
                return (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect x={-480} y={-95} width={960} height={160} rx={24} fill="var(--status-error)" />
                    <text
                      x={0}
                      y={18}
                      textAnchor="middle"
                      fontSize={94}
                      fill="#ffffff"
                      className="font-mono-tech"
                    >
                      {formatNum(dist, { persian: persianDigits, separator: false })}mm (ΔX:{dx} ΔZ:{dz})
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* Live dimension badge while dragging/resizing */}
          {liveDim && (
            <g transform={`translate(${liveDim.x}, ${liveDim.y})`} pointerEvents="none">
              <rect x={-320} y={-95} width={640} height={155} rx={24} fill="var(--text-primary)" />
              <text
                x={0}
                y={18}
                textAnchor="middle"
                fontSize={100}
                fill="var(--bg-surface)"
                className="font-mono-tech"
              >
                {liveDim.text}
              </text>
            </g>
          )}
        </g>
      </svg>

      {/* Top-center mode hint / typed CAD value */}
      {(tool !== 'select' || typedInput.length > 0) && (
        <div
          className="pointer-events-none absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-[6px] border px-3 py-1.5 text-[11px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--accent)',
            color: 'var(--text-primary)',
          }}
          dir="rtl"
        >
          {tool === 'drawWall' && (
            <span>{wallStart ? 'نقطه پایان را کلیک کنید یا عدد طول (mm) تایپ کرده Enter بزنید · Esc برای پایان' : 'نقطه شروع دیوار را روی پلان کلیک کنید'}</span>
          )}
          {tool === 'measure' && (
            <span>{measureA && !measureLocked ? 'نقطه دوم متر را کلیک کنید' : 'نقطه شروع اندازه‌گیری را کلیک کنید'}</span>
          )}
          {typedInput.length > 0 && (
            <span
              className="font-mono-tech rounded-[4px] px-2 py-0.5 font-semibold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              dir="ltr"
            >
              {typedInput} mm ↵
            </span>
          )}
        </div>
      )}

      {/* Bottom toolbar */}
      <div
        className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-[6px] border px-2 py-1 text-xs"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        dir="rtl"
      >
        {/* Plan tool selector */}
        <div
          className="flex items-center gap-0.5 rounded-[4px] border p-0.5"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
        >
          {(
            [
              { id: 'select', label: 'انتخاب', Icon: MousePointer2 },
              { id: 'drawWall', label: 'رسم دیوار', Icon: PenTool },
              { id: 'measure', label: 'متر', Icon: Ruler },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTool(id)}
              className="flex items-center gap-1 whitespace-nowrap rounded-[3px] px-2 py-1 text-[11px] font-medium transition-colors"
              style={
                tool === id
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Icon size={12} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="h-4 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(0.65, z * 1.2))}
          className="rounded-[4px] p-1 hover:bg-[var(--bg-panel)]"
          title="Zoom In"
        >
          <ZoomIn size={14} />
        </button>
        <span className="font-mono-tech min-w-[42px] text-center text-[11px]" style={{ color: 'var(--text-secondary)' }} dir="ltr">
          {Math.round(zoom * 620)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.06, z * 0.82))}
          className="rounded-[4px] p-1 hover:bg-[var(--bg-panel)]"
          title="Zoom Out"
        >
          <ZoomOut size={14} />
        </button>
        <button
          type="button"
          onClick={fitView}
          className="rounded-[4px] p-1 hover:bg-[var(--bg-panel)]"
          title="Fit Room"
        >
          <Maximize2 size={14} />
        </button>
        {ergonomics && (
          <>
            <div className="h-4 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
            <button
              type="button"
              onClick={() => setShowErgo((v) => !v)}
              title="نمایش مثلث کار و تداخل‌ها"
              className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
              style={
                showErgo
                  ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                  : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
              }
            >
              <Activity size={12} />
              <span>مثلث کار</span>
            </button>
          </>
        )}
        {selectedPlacement && tool === 'select' && (
          <>
            <div className="h-4 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
            <button
              type="button"
              onClick={() => onRotateUnit(selectedPlacement.id, (selectedPlacement.rotationY - 90 + 360) % 360)}
              className="flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11px] hover:bg-[var(--bg-panel)]"
            >
              <RotateCw size={13} />
              <span className="font-mono-tech" dir="ltr">{selectedPlacement.rotationY}°</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
