import { useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Printer, X } from 'lucide-react';
import {
  buildUnitAssemblyManual,
  type AssemblyStep,
  type ConstructionProfile,
  type HardwareLine,
  type Part,
  type Placement,
  type UnitAssemblyManual,
  type UnitTemplate,
} from '../core';

interface AssemblyManualModalProps {
  open: boolean;
  placements: Placement[];
  templates: UnitTemplate[];
  profiles: ConstructionProfile[];
  partsByPlacement: Map<string, Part[]>;
  hardwareByPlacement: Map<string, HardwareLine[]>;
  initialPlacementId?: string | null;
  onClose: () => void;
  onPrintManual: () => void;
}

function ExplodedIsoDiagram({
  parts,
  step,
  width,
  height,
  depth,
}: {
  parts: Part[];
  step: AssemblyStep;
  width: number;
  height: number;
  depth: number;
}) {
  const isoX = (x: number, _y: number, z: number) => x * 0.85 - z * 0.55;
  const isoY = (x: number, y: number, z: number) => -(y * 0.85) + (x + z) * 0.25;

  const activeSet = new Set(step.partIds);
  const exp = step.explodeFactor;
  const cx0 = width / 2;
  const cy0 = height / 2;
  const cz0 = depth / 2;

  const drawBox = (p: Part, idx: number) => {
    const [sw, sh, sd] = p.mesh.size;
    const [px, py, pz] = p.mesh.pos;
    const isActive = activeSet.has(p.id);
    const dx = ((px + sw / 2 - cx0) * exp * (isActive ? 0.36 : 0.16));
    const dy = ((py + sh / 2 - cy0) * exp * 0.16) + (p.role === 'countertop' ? exp * 120 : 0);
    const dz = ((pz + sd / 2 - cz0) * exp * (p.mesh.isFront ? 0.6 : 0.25)) + (p.role === 'back' ? -exp * 110 : 0);

    const x0 = px + dx;
    const y0 = py + dy;
    const z0 = pz + dz;
    const x1 = x0 + sw;
    const y1 = y0 + sh;
    const z1 = z0 + sd;

    const pt = (x: number, y: number, z: number) => `${isoX(x, y, z).toFixed(1)},${isoY(x, y, z).toFixed(1)}`;
    const front = `${pt(x0, y0, z1)} ${pt(x1, y0, z1)} ${pt(x1, y1, z1)} ${pt(x0, y1, z1)}`;
    const top = `${pt(x0, y1, z0)} ${pt(x1, y1, z0)} ${pt(x1, y1, z1)} ${pt(x0, y1, z1)}`;
    const side = `${pt(x1, y0, z0)} ${pt(x1, y0, z1)} ${pt(x1, y1, z1)} ${pt(x1, y1, z0)}`;

    const fillMain = isActive ? 'rgba(30, 91, 107, 0.38)' : 'rgba(180, 176, 168, 0.22)';
    const fillTop = isActive ? 'rgba(82, 173, 192, 0.42)' : 'rgba(205, 201, 193, 0.26)';
    const stroke = isActive ? '#1e5b6b' : '#8a867c';
    const swLine = isActive ? 4 : 2;
    const opacity = isActive ? 1 : 0.42;

    return (
      <g key={`${p.id}-${idx}`} opacity={opacity}>
        <polygon points={side} fill={fillMain} stroke={stroke} strokeWidth={swLine} />
        <polygon points={top} fill={fillTop} stroke={stroke} strokeWidth={swLine} />
        <polygon points={front} fill={fillMain} stroke={stroke} strokeWidth={swLine} />
      </g>
    );
  };

  // Painter's sort back -> front
  const sorted = [...parts].sort(
    (a, b) => a.mesh.pos[2] + a.mesh.pos[1] * 0.2 - (b.mesh.pos[2] + b.mesh.pos[1] * 0.2)
  );

  return (
    <div className="h-full w-full" dir="ltr">
      <svg
        viewBox={`${-depth * 0.9 - 260} ${-height * 1.1 - 140} ${width + depth + 520} ${height + depth + 360}`}
        className="h-full w-full"
      >
        {sorted.map((p, idx) => drawBox(p, idx))}
      </svg>
    </div>
  );
}

export function AssemblyManualModal({
  open,
  placements,
  templates,
  profiles,
  partsByPlacement,
  hardwareByPlacement,
  initialPlacementId,
  onClose,
  onPrintManual,
}: AssemblyManualModalProps) {
  const [selectedId, setSelectedId] = useState<string>(initialPlacementId ?? placements[0]?.id ?? '');
  const [stepIdx, setStepIdx] = useState(0);

  const tplMap = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const profMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const activePlacement = placements.find((p) => p.id === selectedId) ?? placements[0];

  const manual = useMemo<UnitAssemblyManual | null>(() => {
    if (!activePlacement) return null;
    const tpl = tplMap.get(activePlacement.unit.templateId);
    const prof = profMap.get(activePlacement.unit.profileId) ?? profiles[0];
    const parts = partsByPlacement.get(activePlacement.id) ?? [];
    const hw = hardwareByPlacement.get(activePlacement.id) ?? [];
    if (!prof) return null;
    return buildUnitAssemblyManual(activePlacement, tpl, prof, parts, hw);
  }, [activePlacement, tplMap, profMap, profiles, partsByPlacement, hardwareByPlacement]);

  if (!open || !manual || !activePlacement) return null;

  const activeParts = partsByPlacement.get(activePlacement.id) ?? [];
  const safeStepIdx = Math.min(stepIdx, Math.max(0, manual.steps.length - 1));
  const step = manual.steps[safeStepIdx];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex h-[86vh] w-full max-w-[960px] flex-col overflow-hidden rounded-[6px] border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        <div
          className="flex shrink-0 items-center justify-between border-b px-4 py-2.5"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <BookOpen size={16} style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">دفترچه مونتاژ گام‌به‌گام</h2>
            <select
              value={activePlacement.id}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setStepIdx(0);
              }}
              className="rounded-[4px] border px-2 py-1 text-xs"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              {placements.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.unit.code} — {pl.unit.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrintManual}
              className="flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-xs"
              style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              <Printer size={13} />
              <span>چاپ A4 دفترچه</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-[4px] border p-1"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
          {/* Diagram */}
          <div
            className="flex min-h-[260px] items-center justify-center border-l p-4 md:col-span-7"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
          >
            {step && (
              <ExplodedIsoDiagram
                parts={activeParts}
                step={step}
                width={manual.width}
                height={manual.height}
                depth={manual.depth}
              />
            )}
          </div>

          {/* Step details */}
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4 md:col-span-5">
            <div className="text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
              مرحله {safeStepIdx + 1} از {manual.steps.length}
            </div>
            <h3 className="text-base font-bold">{step?.titleFa}</h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {step?.descriptionFa}
            </p>

            {step && step.fasteners.length > 0 && (
              <div className="rounded-[4px] border p-2.5 text-xs" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}>
                <div className="mb-1 text-[11px] font-semibold">یراق و ابزار مورد نیاز</div>
                <ul className="space-y-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {step.fasteners.map((f, i) => (
                    <li key={i}>• {f}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <div className="mb-1 font-semibold">قطعات درگیر در این مرحله:</div>
              <div className="space-y-0.5">
                {activeParts
                  .filter((p) => step?.partIds.includes(p.id))
                  .map((p, idx) => (
                    <div key={`${p.id}-${idx}`} className="flex justify-between rounded-[3px] border px-2 py-1" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span>{p.name}</span>
                      <span className="font-mono-tech" dir="ltr">
                        {p.label} · {p.cut.length}×{p.cut.width}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="mt-auto flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={safeStepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="flex items-center gap-1 rounded-[4px] border px-3 py-1.5 text-xs disabled:opacity-40"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <ChevronRight size={13} />
                <span>مرحله قبل</span>
              </button>
              <button
                type="button"
                disabled={safeStepIdx >= manual.steps.length - 1}
                onClick={() => setStepIdx((i) => Math.min(manual.steps.length - 1, i + 1))}
                className="flex items-center gap-1 rounded-[4px] px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                <span>مرحله بعد</span>
                <ChevronLeft size={13} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A4 Printable Assembly Booklet for all units in the room */
export function AssemblyManualPrintSheet({
  projectName,
  placements,
  templates,
  profiles,
  partsByPlacement,
  hardwareByPlacement,
}: {
  projectName: string;
  placements: Placement[];
  templates: UnitTemplate[];
  profiles: ConstructionProfile[];
  partsByPlacement: Map<string, Part[]>;
  hardwareByPlacement: Map<string, HardwareLine[]>;
}) {
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  const profMap = new Map(profiles.map((p) => [p.id, p]));

  return (
    <div className="print-only p-6" dir="rtl">
      <div className="mb-4 border-b-2 border-[#1e1d1a] pb-2">
        <h1 className="text-lg font-bold">دفترچه مونتاژ کارگاه — {projectName}</h1>
        <p className="text-[11px] text-[#555]">مراحل سرهم‌کردن یونیت‌ها با نقشه انفجاری و لیست یراق هر مرحله</p>
      </div>

      {placements.map((pl, pIdx) => {
        const tpl = tplMap.get(pl.unit.templateId);
        const prof = profMap.get(pl.unit.profileId) ?? profiles[0];
        if (!prof) return null;
        const parts = partsByPlacement.get(pl.id) ?? [];
        const hw = hardwareByPlacement.get(pl.id) ?? [];
        const manual = buildUnitAssemblyManual(pl, tpl, prof, parts, hw);
        return (
          <div key={pl.id} className={pIdx > 0 ? 'print-page-break' : ''}>
            <div className="mb-3 flex items-center justify-between border-b border-[#ccc] pb-1 text-sm font-bold">
              <span>{manual.unitCode} — {manual.unitName}</span>
              <span className="font-mono-tech text-xs" dir="ltr">
                {manual.width}×{manual.height}×{manual.depth} mm ({manual.backMode})
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {manual.steps.map((st) => (
                <div key={st.step} className="break-inside-avoid rounded border border-[#c9c7c0] p-2">
                  <div className="mb-1 text-xs font-bold text-[#1e5b6b]">
                    {st.step}. {st.titleFa}
                  </div>
                  <div className="mb-1.5 h-36 border border-[#e5e3dc] bg-[#faf9f6]">
                    <ExplodedIsoDiagram
                      parts={parts}
                      step={st}
                      width={manual.width}
                      height={manual.height}
                      depth={manual.depth}
                    />
                  </div>
                  <p className="text-[10px] leading-snug text-[#333]">{st.descriptionFa}</p>
                  {st.fasteners.length > 0 && (
                    <div className="mt-1 text-[10px] font-semibold text-[#555]">
                      یراق: {st.fasteners.join(' | ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
