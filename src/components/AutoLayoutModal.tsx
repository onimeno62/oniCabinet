import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Sparkles, X } from 'lucide-react';
import {
  generateWallAutoLayout,
  getWallLength,
  type AutoLayoutStyle,
  type ConstructionProfile,
  type Placement,
  type Room,
  type UnitTemplate,
} from '../core';

interface AutoLayoutModalProps {
  open: boolean;
  room: Room;
  templates: UnitTemplate[];
  profile: ConstructionProfile;
  onClose: () => void;
  onApply: (placements: Placement[], replaceWallId?: string) => void;
}

export function AutoLayoutModal({
  open,
  room,
  templates,
  profile,
  onClose,
  onApply,
}: AutoLayoutModalProps) {
  const [wallId, setWallId] = useState<string>(room.walls[0]?.id ?? '');
  const [style, setStyle] = useState<AutoLayoutStyle>('balanced');
  const [includeUpper, setIncludeUpper] = useState(true);
  const [includeSink, setIncludeSink] = useState(true);
  const [includeHob, setIncludeHob] = useState(true);
  const [includeTallOven, setIncludeTallOven] = useState(false);
  const [includeTallFridge, setIncludeTallFridge] = useState(false);
  const [includeDishwasher, setIncludeDishwasher] = useState(true);
  const [replaceExisting, setReplaceExisting] = useState(true);

  const selectedWall = room.walls.find((w) => w.id === wallId) ?? room.walls[0];

  const proposal = useMemo(() => {
    if (!selectedWall) return null;
    return generateWallAutoLayout({
      wall: selectedWall,
      style,
      includeUpper,
      includeSink,
      includeHob,
      includeTallOven,
      includeTallFridge,
      includeDishwasher,
      frontMaterialId: 'mat-matte-slate-16',
      wallFrontMaterialId: 'mat-gloss-cream-16',
      bodyMaterialId: 'mat-mel-white-16',
      counterMaterialId: 'mat-counter-stone',
      profile,
      templates,
    });
  }, [
    selectedWall,
    style,
    includeUpper,
    includeSink,
    includeHob,
    includeTallOven,
    includeTallFridge,
    includeDishwasher,
    profile,
    templates,
  ]);

  if (!open || !selectedWall || !proposal) return null;

  const wallLen = Math.max(1, getWallLength(selectedWall));
  const ux = (selectedWall.b[0] - selectedWall.a[0]) / wallLen;
  const uz = (selectedWall.b[1] - selectedWall.a[1]) / wallLen;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-[760px] flex-col overflow-hidden rounded-[6px] border"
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
          <div className="flex items-center gap-2">
            <Sparkles size={16} style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">چیدمان هوشمند دیوار</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[4px] border p-1"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span style={{ color: 'var(--text-muted)' }}>دیوار هدف</span>
              <select
                value={selectedWall.id}
                onChange={(e) => setWallId(e.target.value)}
                className="rounded-[4px] border px-2.5 py-1.5"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                {room.walls.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label} ({Math.round(getWallLength(w))} mm)
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span style={{ color: 'var(--text-muted)' }}>الگوی چیدمان</span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'balanced', label: 'متعادل' },
                    { id: 'storage', label: 'ذخیره‌سازی' },
                    { id: 'compact', label: 'فشرده' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStyle(st.id)}
                    className="whitespace-nowrap rounded-[4px] border px-2 py-1.5 text-[11px] font-medium"
                    style={
                      style === st.id
                        ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-text)' }
                        : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                    }
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-[4px] border p-3 sm:grid-cols-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}>
            {(
              [
                { label: 'کابینت‌های دیواری', checked: includeUpper, set: setIncludeUpper },
                { label: 'یونیت زیرسینک', checked: includeSink, set: setIncludeSink },
                { label: 'یونیت زیرگاز و هود', checked: includeHob, set: setIncludeHob },
                { label: 'ماشین ظرفشویی', checked: includeDishwasher, set: setIncludeDishwasher },
                { label: 'ایستاده فر توکار', checked: includeTallOven, set: setIncludeTallOven },
                { label: 'باکس یخچال', checked: includeTallFridge, set: setIncludeTallFridge },
              ] as const
            ).map((opt) => (
              <label key={opt.label} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={opt.checked}
                  onChange={(e) => opt.set(e.target.checked)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>

          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            <span>جایگزین کردن یونیت‌های فعلی این دیوار (قابل بازگشت با Undo)</span>
          </label>

          {/* Elevation preview strip */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <span>پیش‌نمایش نما ({proposal.placements.length} یونیت)</span>
              <span className="font-mono-tech" dir="ltr">
                {proposal.usedBaseMm} / {proposal.wallLengthMm} mm
                {proposal.fillerWidthMm > 0 ? ` · filler ${proposal.fillerWidthMm}mm` : ''}
              </span>
            </div>
            <div
              className="overflow-x-auto rounded-[4px] border p-2"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              dir="ltr"
            >
              <svg viewBox={`-60 -60 ${wallLen + 120} 2520`} className="h-44 w-full">
                <rect x={0} y={0} width={wallLen} height={2400} fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth={12} />
                {proposal.placements.map((pl) => {
                  const dx = pl.position[0] - selectedWall.a[0];
                  const dz = pl.position[2] - selectedWall.a[1];
                  const x = dx * ux + dz * uz;
                  const w = Number(pl.unit.params.width) || 600;
                  const h = Number(pl.unit.params.height) || 870;
                  const yTop = 2400 - pl.position[1] - h;
                  const isUpper = pl.position[1] >= 1200;
                  const isFiller = pl.unit.templateId === 'trim-filler';
                  return (
                    <g key={pl.id}>
                      <rect
                        x={x}
                        y={yTop}
                        width={w}
                        height={h}
                        fill={
                          isFiller
                            ? 'rgba(154,95,15,0.28)'
                            : isUpper
                              ? 'rgba(30,91,107,0.14)'
                              : 'rgba(30,91,107,0.24)'
                        }
                        stroke={isFiller ? '#9a5f0f' : '#1e5b6b'}
                        strokeWidth={14}
                      />
                      {w >= 260 && (
                        <text
                          x={x + w / 2}
                          y={yTop + h / 2 - 20}
                          textAnchor="middle"
                          fontSize={100}
                          fontWeight={700}
                          fill="var(--text-primary)"
                          className="font-mono-tech"
                        >
                          {pl.unit.code}
                        </text>
                      )}
                      {w >= 320 && (
                        <text
                          x={x + w / 2}
                          y={yTop + h / 2 + 100}
                          textAnchor="middle"
                          fontSize={80}
                          fill="var(--text-secondary)"
                          className="font-mono-tech"
                        >
                          {w}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {proposal.warnings.length > 0 && (
            <div
              className="space-y-1 rounded-[4px] border p-2.5 text-[11px]"
              style={{
                backgroundColor: 'var(--status-warning-bg)',
                borderColor: 'var(--status-warning)',
                color: 'var(--status-warning)',
              }}
            >
              {proposal.warnings.map((w, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <AlertTriangle size={12} />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className="flex shrink-0 items-center justify-end gap-2 border-t px-4 py-2.5"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-[4px] border px-3 py-1.5 text-xs"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(proposal.placements, replaceExisting ? selectedWall.id : undefined);
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Check size={13} />
            <span>اعمال چیدمان ({proposal.placements.length} یونیت)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
