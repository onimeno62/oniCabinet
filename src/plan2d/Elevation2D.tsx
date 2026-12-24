import { useMemo, useRef, useState } from 'react';
import { Download, Layers, Ruler } from 'lucide-react';
import type {
  ConstructionProfile,
  Material,
  Part,
  Placement,
  Room,
  UnitTemplate,
} from '../core/model/types';
import { getApplianceCutoutSpec } from '../core/room/cutouts';
import { getUnitDims, getWallLength } from '../core/room/geometry';
import { getRoomCentroid, OBSTACLE_META, UTILITY_META } from '../core/room/utilities';
import { formatNum } from '../i18n/format';

interface Elevation2DProps {
  room: Room;
  templates: UnitTemplate[];
  profiles: ConstructionProfile[];
  partsByPlacement: Map<string, Part[]>;
  materials: Material[];
  selectedUnitId: string | null;
  onSelectUnit: (id: string | null) => void;
  onSelectObstacle?: (id: string) => void;
  onSelectUtility?: (id: string) => void;
  onMoveUtility?: (id: string, patch: { offset?: number; height?: number }) => void;
  onMoveObstacle?: (id: string, patch: { x?: number; z?: number; elevation?: number }) => void;
  onBeginDrag?: () => void;
  onEndDrag?: () => void;
  persianDigits: boolean;
}

interface WallProjectedUnit {
  pl: Placement;
  wallX: number; // start X along wall in mm
  projW: number; // projected front width along wall in mm
  baseY: number;
  unitH: number;
}

function projectUnitsToWall(
  room: Room,
  wallIdx: number,
  tplMap: Map<string, UnitTemplate>
): WallProjectedUnit[] {
  const wall = room.walls[wallIdx];
  if (!wall) return [];

  const dx = wall.b[0] - wall.a[0];
  const dz = wall.b[1] - wall.a[1];
  const len = Math.hypot(dx, dz);
  if (len < 1) return [];

  // Unit vector along wall a->b and inward normal (-dz, dx)
  const ux = dx / len;
  const uz = dz / len;
  const nx = -uz;
  const nz = ux;

  const out: WallProjectedUnit[] = [];

  for (const pl of room.placements) {
    const tpl = tplMap.get(pl.unit.templateId);
    const dims = getUnitDims(pl, tpl);
    const rad = (pl.rotationY * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    // Local forward vector (+Z rotated around Y by rotY) -> (sin, cos)
    const fx = sin;
    const fz = cos;

    // 4 footprint corners of unit in world XZ
    const localCorners: Array<[number, number]> = [
      [0, 0],
      [dims.w, 0],
      [dims.w, dims.d],
      [0, dims.d],
    ];
    let minU = Infinity;
    let maxU = -Infinity;
    let minN = Infinity;
    let maxN = -Infinity;

    for (const [lx, lz] of localCorners) {
      // Three.js Y-rotation maps (lx, lz) -> (lx*cos + lz*sin, -lx*sin + lz*cos)
      const wx = pl.position[0] + lx * cos + lz * sin;
      const wz = pl.position[2] - lx * sin + lz * cos;
      const rx = wx - wall.a[0];
      const rz = wz - wall.a[1];
      const u = rx * ux + rz * uz;
      const n = rx * nx + rz * nz;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (n < minN) minN = n;
      if (n > maxN) maxN = n;
    }

    const overlapsWall = maxU > 5 && minU < len - 5;
    const dotInward = fx * nx + fz * nz;
    const nearPositiveSide = Math.abs(minN) < 220 && dotInward > 0.65;
    const nearNegativeSide = Math.abs(maxN) < 220 && dotInward < -0.65;
    const explicitlyOnWall = pl.wallId === wall.id && overlapsWall && Math.min(Math.abs(minN), Math.abs(maxN)) < 260;

    if (explicitlyOnWall || (overlapsWall && (nearPositiveSide || nearNegativeSide))) {
      out.push({
        pl,
        wallX: minU,
        projW: Math.max(50, maxU - minU),
        baseY: pl.position[1],
        unitH: dims.h,
      });
    }
  }

  return out;
}

function CrossSectionView({
  pl,
  tpl,
  profile,
  parts,
  persianDigits,
  svgRef,
}: {
  pl: Placement | undefined;
  tpl: UnitTemplate | undefined;
  profile: ConstructionProfile | undefined;
  parts: Part[];
  persianDigits: boolean;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  if (!pl || !profile) {
    return (
      <div
        className="flex h-full w-full items-center justify-center p-6 text-xs"
        style={{ color: 'var(--text-muted)' }}
      >
        برای مشاهده مقطع جانبی فنی، یک یونیت را انتخاب کنید.
      </div>
    );
  }

  const dims = getUnitDims(pl, tpl);
  const unitH = dims.h;
  const unitD = dims.d;
  const t = profile.thickness.body;
  const backT = profile.thickness.back;
  const plinthH = pl.position[1] === 0 && tpl?.category !== 'wall' ? profile.plinth.height : 0;
  const plinthSetback = profile.plinth.setbackFront;
  const backSetback = profile.backPanel.grooveOffset;
  const grooveDepth = profile.backPanel.grooveDepth;
  const backMount = profile.backPanel.mode;
  const doorT = profile.thickness.front;
  const shelfSetback = profile.shelf.setbackFront;

  const counterPart = parts.find((p) => p.role === 'countertop');
  const counterT = counterPart ? counterPart.mesh.size[1] : 0;
  const counterOverhang = counterPart ? Math.max(0, counterPart.mesh.size[2] - unitD) : 0;
  const shelfCount = parts.filter((p) => p.role === 'shelf').length;
  const drawerParts = parts.filter((p) => p.mesh.frontKind === 'drawer');

  // Coordinate space: origin at floor-back (x=0 is wall/back, y=0 is unit bottom, y goes UP, SVG flips Y)
  const totalH = unitH + counterT;
  const padL = 175;
  const padR = 230;
  const padT = 135;
  const padB = 155;
  const vbW = unitD + counterOverhang + doorT + padL + padR;
  const vbH = totalH + padT + padB;

  const sx = (zMm: number) => padL + zMm;
  const sy = (yMm: number) => padT + totalH - yMm;

  const carcassBottom = plinthH;
  const carcassTop = unitH;
  const carcassH = carcassTop - carcassBottom;
  const backZ =
    backMount === 'surface'
      ? -backT
      : backMount === 'rebate'
        ? 0
        : backSetback;
  const backBottom = backMount === 'groove' ? carcassBottom + t - grooveDepth : carcassBottom;
  const backTop = backMount === 'groove' ? carcassTop - t + grooveDepth : carcassTop;

  const fmt = (n: number) => formatNum(Math.round(n), { persian: persianDigits, separator: false });

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${vbW} ${vbH}`}
      className="h-full max-h-[680px] w-full max-w-[920px]"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 4,
      }}
    >
      <defs>
        <pattern id="sec-hatch" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="16" stroke="var(--text-secondary)" strokeWidth="2.5" strokeOpacity="0.45" />
        </pattern>
      </defs>

      {/* Wall line at z=0 */}
      <rect
        x={sx(-58)}
        y={sy(totalH + 55)}
        width={58}
        height={totalH + 95}
        fill="url(#sec-hatch)"
        stroke="var(--text-primary)"
        strokeWidth={3}
      />
      {/* Floor line */}
      <line x1={sx(-58)} y1={sy(0)} x2={sx(unitD + counterOverhang + 90)} y2={sy(0)} stroke="var(--text-primary)" strokeWidth={4} />

      {/* Plinth / Leg */}
      {plinthH > 0 && (
        <g>
          <rect
            x={sx(unitD - plinthSetback - t)}
            y={sy(plinthH)}
            width={t}
            height={plinthH}
            fill="#d9d5cb"
            stroke="#3a3832"
            strokeWidth={2.5}
          />
          <rect
            x={sx(75)}
            y={sy(plinthH)}
            width={44}
            height={plinthH}
            fill="#55534d"
            opacity={0.75}
          />
        </g>
      )}

      {/* Side panel outline (background reference) */}
      <rect
        x={sx(0)}
        y={sy(carcassTop)}
        width={unitD}
        height={carcassH}
        fill="rgba(232,229,221,0.35)"
        stroke="var(--text-secondary)"
        strokeWidth={2}
        strokeDasharray="10 6"
      />

      {/* Bottom panel */}
      <rect
        x={sx(backMount === 'rebate' ? backT : 0)}
        y={sy(carcassBottom + t)}
        width={unitD - (backMount === 'rebate' ? backT : 0)}
        height={t}
        fill="url(#sec-hatch)"
        stroke="var(--text-primary)"
        strokeWidth={2.5}
      />

      {/* Top panel or stretchers */}
      {counterPart ? (
        <>
          <rect
            x={sx(backMount === 'rebate' ? backT : 0)}
            y={sy(carcassTop)}
            width={90}
            height={t}
            fill="url(#sec-hatch)"
            stroke="var(--text-primary)"
            strokeWidth={2.5}
          />
          <rect
            x={sx(unitD - 90)}
            y={sy(carcassTop)}
            width={90}
            height={t}
            fill="url(#sec-hatch)"
            stroke="var(--text-primary)"
            strokeWidth={2.5}
          />
        </>
      ) : (
        <rect
          x={sx(backMount === 'rebate' ? backT : 0)}
          y={sy(carcassTop)}
          width={unitD - (backMount === 'rebate' ? backT : 0)}
          height={t}
          fill="url(#sec-hatch)"
          stroke="var(--text-primary)"
          strokeWidth={2.5}
        />
      )}

      {/* Back panel (exact groove / rebate / surface mount!) */}
      <rect
        x={sx(backZ)}
        y={sy(backTop)}
        width={Math.max(4, backT)}
        height={backTop - backBottom}
        fill="#1e5b6b"
        fillOpacity={0.85}
        stroke="#0e3843"
        strokeWidth={1.8}
      />

      {/* Groove pocket callout markers */}
      {backMount === 'groove' && (
        <>
          <rect
            x={sx(backZ - 1)}
            y={sy(carcassBottom + t)}
            width={backT + 2}
            height={grooveDepth}
            fill="#c92a2a"
            fillOpacity={0.65}
          />
          <rect
            x={sx(backZ - 1)}
            y={sy(carcassTop - t + grooveDepth)}
            width={backT + 2}
            height={grooveDepth}
            fill="#c92a2a"
            fillOpacity={0.65}
          />
        </>
      )}

      {/* Shelves */}
      {Array.from({ length: shelfCount }).map((_, i) => {
        const usableH = carcassH - t * 2;
        const shelfY = carcassBottom + t + (usableH * (i + 1)) / (shelfCount + 1);
        const shelfStart = backMount === 'groove' ? backZ + backT : backMount === 'rebate' ? backT : 0;
        const shelfD = Math.max(80, unitD - shelfStart - shelfSetback);
        return (
          <rect
            key={i}
            x={sx(shelfStart)}
            y={sy(shelfY + t / 2)}
            width={shelfD}
            height={t}
            fill="#e6e2d8"
            stroke="var(--text-primary)"
            strokeWidth={2}
          />
        );
      })}

      {/* Front door / drawers */}
      {drawerParts.length > 0 ? (
        drawerParts.map((dp, idx) => {
          const [, dh] = dp.mesh.size;
          const [, dy] = dp.mesh.pos;
          return (
            <g key={`${dp.id}-${idx}`}>
              <rect
                x={sx(unitD + 2)}
                y={sy(dy + dh)}
                width={doorT}
                height={dh}
                fill="#5a7680"
                fillOpacity={0.85}
                stroke="var(--text-primary)"
                strokeWidth={2}
              />
              {/* Drawer side box */}
              <rect
                x={sx(unitD - 450)}
                y={sy(dy + dh * 0.72)}
                width={450}
                height={dh * 0.56}
                fill="none"
                stroke="#1e5b6b"
                strokeWidth={2}
                strokeDasharray="12 8"
              />
              <text
                x={sx(unitD - 225)}
                y={sy(dy + dh * 0.44)}
                textAnchor="middle"
                fontSize={18}
                fill="#1e5b6b"
              >
                D{idx + 1}
              </text>
            </g>
          );
        })
      ) : (
        <rect
          x={sx(unitD + 2)}
          y={sy(carcassTop - profile.fronts.edgeGapTop)}
          width={doorT}
          height={carcassH - profile.fronts.edgeGapTop - profile.fronts.edgeGapBottom}
          fill="#5a7680"
          fillOpacity={0.8}
          stroke="var(--text-primary)"
          strokeWidth={2.5}
        />
      )}

      {/* Countertop with front overhang */}
      {counterPart && (
        <rect
          x={sx(0)}
          y={sy(totalH)}
          width={unitD + counterOverhang}
          height={counterT}
          fill="#bdb9af"
          stroke="var(--text-primary)"
          strokeWidth={2.5}
        />
      )}

      {/* Dimensions: Total Depth */}
      <line x1={sx(0)} y1={sy(totalH + 62)} x2={sx(unitD)} y2={sy(totalH + 62)} stroke="var(--text-secondary)" strokeWidth={2.5} />
      <line x1={sx(0)} y1={sy(totalH + 78)} x2={sx(0)} y2={sy(totalH + 46)} stroke="var(--text-secondary)" strokeWidth={2.5} />
      <line x1={sx(unitD)} y1={sy(totalH + 78)} x2={sx(unitD)} y2={sy(totalH + 46)} stroke="var(--text-secondary)" strokeWidth={2.5} />
      <text
        x={sx(unitD / 2)}
        y={sy(totalH + 74)}
        textAnchor="middle"
        fontSize={24}
        fill="var(--text-primary)"
        className="font-mono-tech"
      >
        D = {fmt(unitD)} mm
      </text>

      {/* Overhang callout */}
      {counterOverhang > 0 && (
        <text
          x={sx(unitD + counterOverhang / 2 + 12)}
          y={sy(totalH + 26)}
          textAnchor="start"
          fontSize={18}
          fill="#1e5b6b"
          className="font-mono-tech"
        >
          +{fmt(counterOverhang)}mm
        </text>
      )}

      {/* Right vertical dimensions: Total height + Plinth + Countertop */}
      <line x1={sx(unitD + counterOverhang + 78)} y1={sy(0)} x2={sx(unitD + counterOverhang + 78)} y2={sy(totalH)} stroke="var(--text-secondary)" strokeWidth={2.5} />
      <text
        x={sx(unitD + counterOverhang + 106)}
        y={sy(totalH / 2)}
        textAnchor="middle"
        fontSize={24}
        fill="var(--text-primary)"
        transform={`rotate(-90 ${sx(unitD + counterOverhang + 106)} ${sy(totalH / 2)})`}
        className="font-mono-tech"
      >
        H = {fmt(totalH)} mm
      </text>

      {plinthH > 0 && (
        <text
          x={sx(unitD - plinthSetback - 12)}
          y={sy(plinthH / 2 - 6)}
          textAnchor="end"
          fontSize={18}
          fill="var(--text-secondary)"
          className="font-mono-tech"
        >
          plinth {fmt(plinthH)} · setback {fmt(plinthSetback)}
        </text>
      )}

      {/* Back-mount specification callout */}
      <line
        x1={sx(backZ + backT / 2)}
        y1={sy(carcassBottom + carcassH * 0.25)}
        x2={sx(backZ - 95)}
        y2={sy(carcassBottom + carcassH * 0.25 - 40)}
        stroke="#1e5b6b"
        strokeWidth={2}
      />
      <text
        x={sx(-102)}
        y={sy(carcassBottom + carcassH * 0.25 - 44)}
        textAnchor="end"
        fontSize={18}
        fill="#1e5b6b"
        fontWeight={600}
      >
        Back {fmt(backT)}mm
      </text>
      <text
        x={sx(-102)}
        y={sy(carcassBottom + carcassH * 0.25 - 66)}
        textAnchor="end"
        fontSize={16}
        fill="var(--text-secondary)"
      >
        {backMount === 'groove'
          ? `groove ${fmt(grooveDepth)}mm @ ${fmt(backSetback)}mm`
          : backMount === 'rebate'
            ? 'rebate (rabbet)'
            : 'surface mount'}
      </text>

      {/* Bottom caption */}
      <text
        x={vbW / 2}
        y={vbH - 52}
        textAnchor="middle"
        fontSize={26}
        fontWeight={600}
        fill="var(--text-primary)"
      >
        {pl.unit.code} — {pl.unit.name} ({profile.name.fa})
      </text>
      <text
        x={vbW / 2}
        y={vbH - 22}
        textAnchor="middle"
        fontSize={18}
        fill="var(--text-secondary)"
        className="font-mono-tech"
      >
        body {fmt(t)}mm · front {fmt(doorT)}mm · shelf setback {fmt(shelfSetback)}mm
        {counterT > 0 ? ` · counter ${fmt(counterT)}mm` : ''}
      </text>
    </svg>
  );
}

export function Elevation2D({
  room,
  templates,
  profiles,
  partsByPlacement,
  materials,
  selectedUnitId,
  onSelectUnit,
  onSelectObstacle,
  onSelectUtility,
  onMoveUtility,
  onMoveObstacle,
  onBeginDrag,
  onEndDrag,
  persianDigits,
}: Elevation2DProps) {
  const [wallIdx, setWallIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'elevation' | 'section'>('elevation');
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<
    | { kind: 'utility'; id: string }
    | {
        kind: 'obstacle';
        id: string;
        startSvgX: number;
        startSvgY: number;
        startX: number;
        startZ: number;
        startElev: number;
        obsH: number;
        ux: number;
        uz: number;
      }
    | null
  >(null);

  const clientToSvg = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const res = pt.matrixTransform(ctm.inverse());
    return [res.x, res.y];
  };

  const tplMap = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const profMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const matMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);

  const wall = room.walls[wallIdx] ?? room.walls[0];
  if (!wall) return null;

  const wallLen = getWallLength(wall);
  const wallH = wall.height ?? room.ceilingHeight;

  const projectedUnits = projectUnitsToWall(room, wallIdx, tplMap);
  const selectedPl = room.placements.find((p) => p.id === selectedUnitId) ?? projectedUnits[0]?.pl;

  const padX = 340;
  const padTop = 270;
  const padBottom = 380;
  const vbW = wallLen + padX * 2;
  const vbH = wallH + padTop + padBottom;

  // Vertical elevation datum markers collected from units on this wall
  const datumSet = new Set<number>([0, wallH]);
  for (const u of projectedUnits) {
    const parts = partsByPlacement.get(u.pl.id) ?? [];
    const counter = parts.find((p) => p.role === 'countertop');
    if (u.baseY === 0) {
      const side = parts.find((p) => p.role === 'side');
      if (side && side.mesh.pos[1] >= 40) datumSet.add(Math.round(side.mesh.pos[1]));
      datumSet.add(Math.round(u.baseY + u.unitH + (counter ? counter.mesh.size[1] : 0)));
    } else {
      datumSet.add(Math.round(u.baseY));
      datumSet.add(Math.round(u.baseY + u.unitH));
    }
  }
  const datums = Array.from(datumSet).sort((a, b) => a - b);

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const content = svgRef.current.outerHTML;
    const blob = new Blob([content], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      viewMode === 'section'
        ? `section-${selectedPl?.unit.code ?? 'unit'}.svg`
        : `elevation-${wall.id}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fmt = (n: number) => formatNum(Math.round(n), { persian: persianDigits, separator: false });

  return (
    <div className="relative flex h-full w-full flex-col" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Top bar: wall selector + elevation/cross-section mode toggle + export */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-xs"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {viewMode === 'elevation' &&
            room.walls.map((w, idx) => {
              const count = projectUnitsToWall(room, idx, tplMap).length;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWallIdx(idx)}
                  className="whitespace-nowrap rounded-[4px] px-2.5 py-1 text-[11px] font-medium transition-colors"
                  style={
                    idx === wallIdx
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                      : { color: 'var(--text-secondary)', backgroundColor: 'var(--bg-panel)' }
                  }
                >
                  {w.label}
                  {count > 0 && <span className="font-mono-tech mr-1 opacity-75">({count})</span>}
                </button>
              );
            })}
          {viewMode === 'section' && selectedPl && (
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              مقطع جانبی: <strong className="font-mono-tech" style={{ color: 'var(--text-primary)' }}>{selectedPl.unit.code}</strong> — {selectedPl.unit.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center gap-0.5 rounded-[4px] border p-0.5"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('elevation')}
              className="flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px] font-medium"
              style={
                viewMode === 'elevation'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Layers size={12} />
              <span>نما روبرو</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('section')}
              className="flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px] font-medium"
              style={
                viewMode === 'section'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Ruler size={12} />
              <span>مقطع جانبی</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportSvg}
            className="flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Download size={13} />
            <span>SVG</span>
          </button>
        </div>
      </div>

      {/* Drawing canvas */}
      <div className="flex flex-1 items-center justify-center overflow-auto p-4" dir="ltr">
        {viewMode === 'section' ? (
          <CrossSectionView
            pl={selectedPl}
            tpl={selectedPl ? tplMap.get(selectedPl.unit.templateId) : undefined}
            profile={
              selectedPl
                ? profMap.get(selectedPl.unit.profileId) ?? profiles[0]
                : profiles[0]
            }
            parts={selectedPl ? partsByPlacement.get(selectedPl.id) ?? [] : []}
            persianDigits={persianDigits}
            svgRef={svgRef}
          />
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${vbW} ${vbH}`}
            onPointerMove={(e) => {
              const d = dragRef.current;
              if (!d) return;
              const pt = clientToSvg(e.clientX, e.clientY);
              if (!pt) return;
              const [sx, sy] = pt;
              if (d.kind === 'utility' && onMoveUtility) {
                const offset = Math.max(0, Math.min(Math.round(wallLen), Math.round((sx - padX) / 10) * 10));
                const height = Math.max(0, Math.min(Math.round(wallH), Math.round((padTop + wallH - sy) / 10) * 10));
                onMoveUtility(d.id, { offset, height });
              } else if (d.kind === 'obstacle' && onMoveObstacle) {
                const ds = Math.round((sx - d.startSvgX) / 10) * 10;
                const dyElev = Math.round((d.startSvgY - sy) / 10) * 10;
                const nextElev = Math.max(0, Math.min(Math.max(0, wallH - d.obsH), d.startElev + dyElev));
                onMoveObstacle(d.id, {
                  x: Math.round(d.startX + d.ux * ds),
                  z: Math.round(d.startZ + d.uz * ds),
                  elevation: nextElev,
                });
              }
            }}
            onPointerUp={() => {
              if (dragRef.current) {
                onEndDrag?.();
                dragRef.current = null;
              }
            }}
            onPointerCancel={() => {
              if (dragRef.current) {
                onEndDrag?.();
                dragRef.current = null;
              }
            }}
            className="h-full max-h-[680px] w-full max-w-[1140px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 4,
            }}
          >
            <defs>
              <pattern
                id="elev-cutout-hatch"
                width="36"
                height="36"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line x1="0" y1="0" x2="0" y2="36" stroke="#c92a2a" strokeWidth="4" strokeOpacity="0.45" />
              </pattern>
            </defs>

            {/* Wall rectangle */}
            <rect
              x={padX}
              y={padTop}
              width={wallLen}
              height={wallH}
              fill="var(--bg-canvas)"
              stroke="var(--text-primary)"
              strokeWidth={10}
            />

            {/* Top overall width dimension */}
            <line x1={padX} y1={padTop - 95} x2={padX + wallLen} y2={padTop - 95} stroke="var(--text-secondary)" strokeWidth={5} />
            <line x1={padX} y1={padTop - 130} x2={padX} y2={padTop - 60} stroke="var(--text-secondary)" strokeWidth={5} />
            <line x1={padX + wallLen} y1={padTop - 130} x2={padX + wallLen} y2={padTop - 60} stroke="var(--text-secondary)" strokeWidth={5} />
            <text
              x={padX + wallLen / 2}
              y={padTop - 122}
              textAnchor="middle"
              fontSize={72}
              fill="var(--text-primary)"
              className="font-mono-tech"
            >
              {fmt(wallLen)} mm
            </text>

            {/* Left vertical ceiling height dimension */}
            <line x1={padX - 110} y1={padTop} x2={padX - 110} y2={padTop + wallH} stroke="var(--text-secondary)" strokeWidth={5} />
            <text
              x={padX - 142}
              y={padTop + wallH / 2}
              textAnchor="middle"
              fontSize={68}
              fill="var(--text-primary)"
              transform={`rotate(-90 ${padX - 142} ${padTop + wallH / 2})`}
              className="font-mono-tech"
            >
              {fmt(wallH)} mm
            </text>

            {/* Right vertical datum chain (plinth, countertop, upper bottom/top, ceiling) */}
            <line
              x1={padX + wallLen + 110}
              y1={padTop}
              x2={padX + wallLen + 110}
              y2={padTop + wallH}
              stroke="var(--text-secondary)"
              strokeWidth={4}
            />
            {datums.map((yMm, i) => {
              const py = padTop + wallH - yMm;
              const prev = i > 0 ? datums[i - 1] : null;
              const gap = prev !== null ? yMm - prev : 0;
              return (
                <g key={yMm}>
                  <line
                    x1={padX + wallLen + 72}
                    y1={py}
                    x2={padX + wallLen + 148}
                    y2={py}
                    stroke="#1e5b6b"
                    strokeWidth={5}
                  />
                  <text
                    x={padX + wallLen + 162}
                    y={py + 18}
                    fontSize={52}
                    fill="#1e5b6b"
                    fontWeight={600}
                    className="font-mono-tech"
                  >
                    {fmt(yMm)}
                  </text>
                  {prev !== null && gap >= 160 && (
                    <text
                      x={padX + wallLen + 78}
                      y={padTop + wallH - (prev + yMm) / 2 + 15}
                      textAnchor="end"
                      fontSize={44}
                      fill="var(--text-secondary)"
                      className="font-mono-tech"
                    >
                      Δ{fmt(gap)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Wall openings */}
            {room.openings
              .filter((o) => o.wallId === wall.id)
              .map((op) => {
                const ox = padX + op.offset;
                const oy = padTop + wallH - op.sill - op.height;
                return (
                  <g key={op.id}>
                    <rect
                      x={ox}
                      y={oy}
                      width={op.width}
                      height={op.height}
                      fill={op.kind === 'window' ? 'rgba(82,173,192,0.16)' : 'rgba(130,120,105,0.16)'}
                      stroke="var(--text-secondary)"
                      strokeWidth={8}
                    />
                    <text
                      x={ox + op.width / 2}
                      y={oy + op.height / 2}
                      textAnchor="middle"
                      fontSize={58}
                      fill="var(--text-secondary)"
                    >
                      {op.kind === 'window' ? 'Window' : 'Door'}
                    </text>
                  </g>
                );
              })}

            {/* Obstacles projected onto active wall */}
            {(() => {
              const len = getWallLength(wall);
              if (len < 10) return null;
              const ux = (wall.b[0] - wall.a[0]) / len;
              const uz = (wall.b[1] - wall.a[1]) / len;
              const center = getRoomCentroid(room.walls);
              let nx = -uz;
              let nz = ux;
              const midX = (wall.a[0] + wall.b[0]) / 2;
              const midZ = (wall.a[1] + wall.b[1]) / 2;
              if ((center[0] - midX) * nx + (center[1] - midZ) * nz < 0) {
                nx = -nx;
                nz = -nz;
              }
              return room.obstacles.map((obs) => {
                const corners: [number, number][] = [
                  [obs.x, obs.z],
                  [obs.x + obs.width, obs.z],
                  [obs.x + obs.width, obs.z + obs.depth],
                  [obs.x, obs.z + obs.depth],
                ];
                let minD = Infinity;
                let maxD = -Infinity;
                let minS = Infinity;
                let maxS = -Infinity;
                for (const [cx, cz] of corners) {
                  const dx = cx - wall.a[0];
                  const dz = cz - wall.a[1];
                  const s = dx * ux + dz * uz;
                  const dist = dx * nx + dz * nz;
                  if (s < minS) minS = s;
                  if (s > maxS) maxS = s;
                  if (dist < minD) minD = dist;
                  if (dist > maxD) maxD = dist;
                }
                if (minD > 800 || maxD < -150) return null;
                const s0 = Math.max(0, minS);
                const s1 = Math.min(len, maxS);
                if (s1 - s0 < 20) return null;
                const elev = obs.elevation ?? 0;
                const meta = OBSTACLE_META[obs.kind ?? 'column'];
                return (
                  <g
                    key={obs.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectObstacle?.(obs.id);
                      const pt = clientToSvg(e.clientX, e.clientY);
                      if (onMoveObstacle && pt) {
                        onBeginDrag?.();
                        dragRef.current = {
                          kind: 'obstacle',
                          id: obs.id,
                          startSvgX: pt[0],
                          startSvgY: pt[1],
                          startX: obs.x,
                          startZ: obs.z,
                          startElev: elev,
                          obsH: obs.height,
                          ux,
                          uz,
                        };
                        (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      }
                    }}
                    className="cursor-move"
                  >
                    <rect
                      x={padX + s0}
                      y={padTop + wallH - elev - obs.height}
                      width={s1 - s0}
                      height={obs.height}
                      fill={meta.color}
                      fillOpacity={0.22}
                      stroke={meta.color}
                      strokeWidth={10}
                      strokeDasharray="40 24"
                    />
                    <text
                      x={padX + (s0 + s1) / 2}
                      y={padTop + wallH - elev - obs.height / 2}
                      textAnchor="middle"
                      fontSize={52}
                      fontWeight={600}
                      fill="var(--text-primary)"
                      pointerEvents="none"
                    >
                      {obs.label}
                    </text>
                  </g>
                );
              });
            })()}

            {/* Wall utility rough-in markers */}
            {(room.utilities ?? [])
              .filter((u) => u.wallId === wall.id)
              .map((ut) => {
                const meta = UTILITY_META[ut.kind];
                const ux = padX + ut.offset;
                const uy = padTop + wallH - ut.height;
                return (
                  <g
                    key={ut.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectUtility?.(ut.id);
                      if (onMoveUtility) {
                        onBeginDrag?.();
                        dragRef.current = { kind: 'utility', id: ut.id };
                        (e.currentTarget as Element).setPointerCapture(e.pointerId);
                      }
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <line
                      x1={ux}
                      y1={padTop + wallH}
                      x2={ux}
                      y2={uy}
                      stroke={meta.color}
                      strokeWidth={5}
                      strokeDasharray="24 18"
                      opacity={0.75}
                      pointerEvents="none"
                    />
                    <circle
                      cx={ux}
                      cy={uy}
                      r={48}
                      fill="var(--bg-surface)"
                      stroke={meta.color}
                      strokeWidth={10}
                    />
                    <text
                      x={ux}
                      y={uy + 19}
                      textAnchor="middle"
                      fontSize={52}
                      fontWeight={700}
                      fill={meta.color}
                      pointerEvents="none"
                    >
                      {meta.short}
                    </text>
                    <text
                      x={ux}
                      y={uy - 62}
                      textAnchor="middle"
                      fontSize={44}
                      fontWeight={600}
                      fill={meta.color}
                      className="font-mono-tech"
                      pointerEvents="none"
                    >
                      {formatNum(ut.height, { persian: persianDigits, separator: false })}mm
                    </text>
                    <title>{`${ut.label || meta.labelFa} — ${ut.height}mm (برای جابه‌جایی بکشید)`}</title>
                  </g>
                );
              })}

            {/* Units in elevation */}
            {projectedUnits.map(({ pl, wallX, projW, baseY, unitH }) => {
              const parts = partsByPlacement.get(pl.id) ?? [];
              const tpl = tplMap.get(pl.unit.templateId);
              const baseX = padX + wallX;
              const isSel = pl.id === selectedUnitId;
              const dims = getUnitDims(pl, tpl);
              const unitW = dims.w;
              const scaleX = unitW > 0 ? projW / unitW : 1;

              const counterPart = parts.find((p) => p.role === 'countertop');
              const counterTopY = padTop + wallH - baseY - unitH - (counterPart ? counterPart.mesh.size[1] : 0);

              return (
                <g
                  key={pl.id}
                  onClick={() => onSelectUnit(pl.id)}
                  className="cursor-pointer"
                >
                  {/* Carcass box outline */}
                  <rect
                    x={baseX}
                    y={padTop + wallH - baseY - unitH}
                    width={projW}
                    height={unitH}
                    fill="var(--bg-surface)"
                    stroke={isSel ? 'var(--accent)' : 'var(--text-primary)'}
                    strokeWidth={isSel ? 12 : 6}
                  />

                  {/* Front panels & countertop */}
                  {parts
                    .filter((p) => p.mesh.isFront || p.role === 'countertop' || p.role === 'plinth')
                    .map((p, pIdx) => {
                      const [sw, sh] = p.mesh.size;
                      const [px, py] = p.mesh.pos;
                      const rx = baseX + Math.min(projW - 10, px * scaleX);
                      const rw = Math.max(8, Math.min(projW, sw * scaleX));
                      const ry = padTop + wallH - baseY - py - sh;
                      const mat = matMap.get(p.materialId);
                      const dp = p.mesh.isFront ? (p.mesh.doorProfile ?? pl.unit.doorProfile ?? 'flat') : undefined;
                      const isGlass = dp === 'glass-alu';
                      const isShaker = dp === 'shaker';
                      const isGola = dp === 'gola';
                      const isPush = dp === 'push-to-open';
                      const rwInset = Math.min(62 * scaleX, rw * 0.22, sh * 0.22);
                      const isUpperUnit = baseY > 1000;
                      return (
                        <g key={`${p.id}-${pIdx}`}>
                          <rect
                            x={rx}
                            y={ry}
                            width={rw}
                            height={sh}
                            fill={isGlass ? '#cbe0e6' : (mat?.color ?? '#eceae4')}
                            fillOpacity={isGlass ? 0.45 : 0.92}
                            stroke={isSel ? 'var(--accent)' : isGlass ? '#3b3f44' : '#4c4a44'}
                            strokeWidth={isGlass ? 12 : 5}
                          />
                          {isShaker && rw > rwInset * 2.2 && sh > rwInset * 2.2 && (
                            <rect
                              x={rx + rwInset}
                              y={ry + rwInset}
                              width={rw - rwInset * 2}
                              height={sh - rwInset * 2}
                              fill="rgba(0,0,0,0.06)"
                              stroke="#5c5952"
                              strokeWidth={4}
                            />
                          )}
                          {isGlass && rw > 28 && sh > 28 && (
                            <g stroke="#52adc0" strokeWidth={5} opacity={0.5}>
                              <line x1={rx + rw * 0.16} y1={ry + sh * 0.34} x2={rx + rw * 0.42} y2={ry + sh * 0.12} />
                              <line x1={rx + rw * 0.24} y1={ry + sh * 0.46} x2={rx + rw * 0.56} y2={ry + sh * 0.18} />
                            </g>
                          )}
                          {isGola && (
                            <rect
                              x={rx + 2}
                              y={isUpperUnit ? ry + sh - 24 : ry + 2}
                              width={Math.max(4, rw - 4)}
                              height={22}
                              fill="#2a2d30"
                              opacity={0.85}
                            />
                          )}
                          {isPush && p.mesh.frontKind && (
                            <circle
                              cx={p.mesh.frontKind === 'doorLeft' ? rx + rw - 24 : p.mesh.frontKind === 'doorRight' ? rx + 24 : rx + rw / 2}
                              cy={isUpperUnit ? ry + sh - 24 : ry + 24}
                              r={10}
                              fill="#666"
                              opacity={0.55}
                            />
                          )}
                          {p.mesh.frontKind === 'doorLeft' && (
                            <polyline
                              points={`${rx},${ry} ${rx + rw},${ry + sh / 2} ${rx},${ry + sh}`}
                              fill="none"
                              stroke="#555"
                              strokeWidth={4}
                              strokeDasharray="24 18"
                              opacity={0.55}
                            />
                          )}
                          {p.mesh.frontKind === 'doorRight' && (
                            <polyline
                              points={`${rx + rw},${ry} ${rx},${ry + sh / 2} ${rx + rw},${ry + sh}`}
                              fill="none"
                              stroke="#555"
                              strokeWidth={4}
                              strokeDasharray="24 18"
                              opacity={0.55}
                            />
                          )}
                          {p.mesh.frontKind === 'drawer' && !isGola && !isPush && (
                            <line
                              x1={rx + rw * 0.3}
                              y1={ry + sh * 0.38}
                              x2={rx + rw * 0.7}
                              y2={ry + sh * 0.38}
                              stroke="#2b2b28"
                              strokeWidth={9}
                            />
                          )}
                        </g>
                      );
                    })}

                  {/* Front appliance & cutout graphics */}
                  {tpl?.appliance === 'sink' && (() => {
                    const spec = getApplianceCutoutSpec('sink', unitW, dims.d, 30);
                    const cx = baseX + (spec.cutout.x + spec.cutout.w / 2) * scaleX;
                    const cutW = spec.cutout.w * scaleX;
                    return (
                      <g>
                        {/* Cutout mark dashed rectangle just below countertop */}
                        <rect
                          x={cx - cutW / 2}
                          y={counterTopY + 12}
                          width={cutW}
                          height={Math.min(180, unitH * 0.24)}
                          fill="url(#elev-cutout-hatch)"
                          stroke="#c92a2a"
                          strokeWidth={5}
                          strokeDasharray="20 12"
                        />
                        {/* Faucet neck */}
                        <path
                          d={`M ${cx} ${counterTopY} L ${cx} ${counterTopY - 190} Q ${cx} ${counterTopY - 250} ${cx + 68} ${counterTopY - 230} L ${cx + 80} ${counterTopY - 155}`}
                          fill="none"
                          stroke="#2b2b28"
                          strokeWidth={18}
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  })()}

                  {tpl?.appliance === 'hob' && (() => {
                    const spec = getApplianceCutoutSpec('hob', unitW, dims.d, 30);
                    const cx = baseX + (spec.cutout.x + spec.cutout.w / 2) * scaleX;
                    const cutW = spec.cutout.w * scaleX;
                    return (
                      <g>
                        <rect
                          x={cx - cutW / 2}
                          y={counterTopY - 24}
                          width={cutW}
                          height={28}
                          fill="#25272b"
                          stroke="#111"
                          strokeWidth={4}
                        />
                        <rect
                          x={cx - cutW / 2}
                          y={counterTopY + 6}
                          width={cutW}
                          height={44}
                          fill="url(#elev-cutout-hatch)"
                          stroke="#c92a2a"
                          strokeWidth={4}
                          strokeDasharray="16 10"
                        />
                        {[0.2, 0.35, 0.5, 0.65, 0.8].map((t) => (
                          <rect
                            key={t}
                            x={cx - cutW / 2 + cutW * t - 26}
                            y={counterTopY - 58}
                            width={52}
                            height={34}
                            rx={6}
                            fill="#333"
                          />
                        ))}
                      </g>
                    );
                  })()}

                  {tpl?.appliance === 'hood' && (() => {
                    const spec = getApplianceCutoutSpec('hood', unitW, dims.d, 0);
                    const cx = baseX + projW / 2;
                    const hoodBotY = padTop + wallH - baseY;
                    const cutW = spec.cutout.w * scaleX;
                    return (
                      <g>
                        {/* Bottom aperture mark */}
                        <rect
                          x={cx - cutW / 2}
                          y={hoodBotY - 28}
                          width={cutW}
                          height={28}
                          fill="#2c2e33"
                          stroke="#c92a2a"
                          strokeWidth={5}
                          strokeDasharray="16 10"
                        />
                        {/* Ø150 duct riser */}
                        <rect
                          x={cx - 75 * scaleX}
                          y={padTop + wallH - baseY - unitH - 180}
                          width={150 * scaleX}
                          height={180}
                          fill="rgba(30,91,107,0.12)"
                          stroke="#1e5b6b"
                          strokeWidth={5}
                          strokeDasharray="20 12"
                        />
                        <text
                          x={cx}
                          y={padTop + wallH - baseY - unitH - 72}
                          textAnchor="middle"
                          fontSize={44}
                          fill="#1e5b6b"
                          className="font-mono-tech"
                        >
                          Ø150
                        </text>
                      </g>
                    );
                  })()}

                  {tpl?.appliance === 'oven' && (() => {
                    const ovenW = projW * 0.88;
                    const ox = baseX + (projW - ovenW) / 2;
                    const oy = padTop + wallH - baseY - unitH * 0.56;
                    const oh = Math.min(585, unitH * 0.34);
                    return (
                      <g>
                        <rect x={ox} y={oy} width={ovenW} height={oh} fill="#1f2226" stroke="#111" strokeWidth={6} />
                        <rect x={ox + 28} y={oy + 125} width={ovenW - 56} height={oh - 165} fill="#0e1114" stroke="#666" strokeWidth={4} />
                        <line x1={ox + 50} y1={oy + 96} x2={ox + ovenW - 50} y2={oy + 96} stroke="#cfd4da" strokeWidth={14} />
                        <circle cx={ox + ovenW * 0.25} cy={oy + 48} r={16} fill="#bbb" />
                        <circle cx={ox + ovenW * 0.75} cy={oy + 48} r={16} fill="#bbb" />
                      </g>
                    );
                  })()}

                  {tpl?.id === 'tall-fridge' && (
                    <g pointerEvents="none">
                      <line
                        x1={baseX + 20}
                        y1={padTop + wallH - baseY - unitH * 0.34}
                        x2={baseX + projW - 20}
                        y2={padTop + wallH - baseY - unitH * 0.34}
                        stroke="#444"
                        strokeWidth={5}
                        strokeDasharray="24 14"
                      />
                      <text
                        x={baseX + projW / 2}
                        y={padTop + wallH - baseY - unitH * 0.56}
                        textAnchor="middle"
                        fontSize={56}
                        fill="#1e5b6b"
                        fontWeight={600}
                      >
                        FRIDGE
                      </text>
                    </g>
                  )}

                  {/* Unit code label */}
                  <text
                    x={baseX + projW / 2}
                    y={padTop + wallH - baseY - unitH / 2}
                    textAnchor="middle"
                    fontSize={64}
                    fontWeight={600}
                    fill="#1e1d1a"
                    style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 14 }}
                    className="font-mono-tech"
                  >
                    {pl.unit.code}
                  </text>

                  {/* Bottom width dimension for base/tall units */}
                  {baseY === 0 && (
                    <g>
                      <line
                        x1={baseX}
                        y1={padTop + wallH + 115}
                        x2={baseX + projW}
                        y2={padTop + wallH + 115}
                        stroke="var(--text-secondary)"
                        strokeWidth={4}
                      />
                      <text
                        x={baseX + projW / 2}
                        y={padTop + wallH + 185}
                        textAnchor="middle"
                        fontSize={58}
                        fill="var(--text-primary)"
                        className="font-mono-tech"
                      >
                        {fmt(projW)}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
