import { useEffect, useState } from 'react';
import { BookOpen, Copy, Trash2 } from 'lucide-react';
import type {
  ConstructionProfile,
  DoorProfileStyle,
  Material,
  Obstacle,
  ObstacleKind,
  Opening,
  Placement,
  Room,
  UnitTemplate,
  UtilityKind,
  UtilityPoint,
  Wall,
} from '../core/model/types';
import { OBSTACLE_KINDS, OBSTACLE_META, UTILITY_KINDS, UTILITY_META } from '../core/room/utilities';
import { normalizeDigits } from '../i18n/format';
import type { Messages } from '../i18n/messages';
import type { PartDelta, Selection } from '../store/useProjectStore';

interface InspectorProps {
  room: Room;
  selection: Selection;
  templates: UnitTemplate[];
  profiles: ConstructionProfile[];
  materials: Material[];
  lastDelta: PartDelta | null;
  snapGrid: number;
  locale: 'fa' | 'en';
  onUpdateUnitParam: (id: string, key: string, val: number | string | boolean) => void;
  onUpdateUnitMeta: (id: string, patch: Partial<{ code: string; name: string; profileId: string }>) => void;
  onUpdateUnitMaterial: (id: string, role: string, materialId: string) => void;
  onApplyMaterialMapToAll?: (materialMap: Record<string, string>) => void;
  onUpdateUnitDoorProfile: (id: string, style: DoorProfileStyle) => void;
  onApplyDoorProfileToAll: (style: DoorProfileStyle) => void;
  onUpdatePlacement: (id: string, patch: Partial<Placement>) => void;
  onDuplicateUnit: (id: string) => void;
  onDeleteUnit: (id: string) => void;
  onOpenAssemblyManual: (id: string) => void;
  onUpdateWall: (id: string, patch: Partial<Wall>) => void;
  onDeleteWall: (id: string) => void;
  onUpdateOpening: (id: string, patch: Partial<Opening>) => void;
  onDeleteOpening: (id: string) => void;
  onUpdateObstacle: (id: string, patch: Partial<Obstacle>) => void;
  onDeleteObstacle: (id: string) => void;
  onUpdateUtility: (id: string, patch: Partial<UtilityPoint>) => void;
  onDeleteUtility: (id: string) => void;
  onUpdateRoom: (patch: Partial<{ name: string; ceilingHeight: number }>) => void;
  onUpdateSnapGrid: (grid: number) => void;
  t: Messages;
}

function NumericInput({
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  const commitDraft = () => {
    const cleaned = normalizeDigits(draft).trim();
    if (cleaned === '' || cleaned === '-') {
      setDraft(String(value));
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped =
      min !== undefined && parsed < min ? min : max !== undefined && parsed > max ? max : parsed;
    setDraft(String(clamped));
    if (clamped !== value) onChange(clamped);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      dir="ltr"
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        commitDraft();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(String(value));
          setFocused(false);
          e.currentTarget.blur();
        }
      }}
      step={step}
      className="font-mono-tech w-full rounded-[4px] border px-2 py-1 text-xs"
      style={{
        backgroundColor: 'var(--bg-input)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    />
  );
}

export function Inspector({
  room,
  selection,
  templates,
  profiles,
  materials,
  lastDelta,
  snapGrid,
  locale,
  onUpdateUnitParam,
  onUpdateUnitMeta,
  onUpdateUnitMaterial,
  onApplyMaterialMapToAll,
  onUpdateUnitDoorProfile,
  onApplyDoorProfileToAll,
  onUpdatePlacement,
  onDuplicateUnit,
  onDeleteUnit,
  onOpenAssemblyManual,
  onUpdateWall,
  onDeleteWall,
  onUpdateOpening,
  onDeleteOpening,
  onUpdateObstacle,
  onDeleteObstacle,
  onUpdateUtility,
  onDeleteUtility,
  onUpdateRoom,
  onUpdateSnapGrid,
  t,
}: InspectorProps) {
  const unitPlacement =
    selection?.kind === 'unit' ? room.placements.find((p) => p.id === selection.id) : undefined;
  const template = unitPlacement
    ? templates.find((tp) => tp.id === unitPlacement.unit.templateId)
    : undefined;
  const wall =
    selection?.kind === 'wall' ? room.walls.find((w) => w.id === selection.id) : undefined;
  const opening =
    selection?.kind === 'opening' ? room.openings.find((o) => o.id === selection.id) : undefined;
  const obstacle =
    selection?.kind === 'obstacle' ? room.obstacles.find((o) => o.id === selection.id) : undefined;
  const utility =
    selection?.kind === 'utility' ? (room.utilities ?? []).find((u) => u.id === selection.id) : undefined;

  const sheetMaterials = materials.filter((m) => !m.isBackPanel && !m.isCountertop);
  const backMaterials = materials.filter((m) => m.isBackPanel || m.thickness <= 6);
  const counterMaterials = materials.filter((m) => m.isCountertop || m.thickness >= 25);

  return (
    <aside
      className="no-print flex h-full w-68 shrink-0 flex-col border-r"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      <div
        className="flex h-9 shrink-0 items-center justify-between border-b px-3 text-xs font-semibold"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
      >
        <span>{t.inspectorTitle}</span>
        {unitPlacement && (
          <span className="font-mono-tech text-[11px]" style={{ color: 'var(--accent)' }}>
            {unitPlacement.unit.code}
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 text-xs">
        {unitPlacement && template ? (
          <div className="flex flex-col gap-4">
            {/* Live part delta feedback */}
            {lastDelta && (
              <div
                className="flex flex-wrap items-center gap-2 rounded-[4px] border px-2.5 py-1.5 text-[11px]"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="font-medium">{t.deltaTitle}:</span>
                {lastDelta.changed > 0 && (
                  <span className="font-mono-tech" style={{ color: 'var(--accent)' }}>
                    ~{lastDelta.changed} {t.deltaChanged}
                  </span>
                )}
                {lastDelta.added > 0 && (
                  <span className="font-mono-tech" style={{ color: 'var(--status-success)' }}>
                    +{lastDelta.added} {t.deltaAdded}
                  </span>
                )}
                {lastDelta.removed > 0 && (
                  <span className="font-mono-tech" style={{ color: 'var(--status-error)' }}>
                    -{lastDelta.removed} {t.deltaRemoved}
                  </span>
                )}
              </div>
            )}

            {/* Meta */}
            <div className="grid grid-cols-3 gap-2">
              <label className="col-span-1 flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {t.unitCode}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={unitPlacement.unit.code}
                  onChange={(e) => onUpdateUnitMeta(unitPlacement.id, { code: e.target.value })}
                  className="font-mono-tech rounded-[4px] border px-2 py-1 text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </label>
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {t.unitName}
                </span>
                <input
                  type="text"
                  value={unitPlacement.unit.name}
                  onChange={(e) => onUpdateUnitMeta(unitPlacement.id, { name: e.target.value })}
                  className="rounded-[4px] border px-2 py-1 text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </label>
            </div>

            {/* Construction profile */}
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {t.profileLabel}
              </span>
              <select
                value={unitPlacement.unit.profileId}
                onChange={(e) => onUpdateUnitMeta(unitPlacement.id, { profileId: e.target.value })}
                className="rounded-[4px] border px-2 py-1.5 text-xs"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                {profiles.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name[locale]}
                  </option>
                ))}
              </select>
            </label>

            {/* Door Profile Style (Flat / Shaker CNC / Glass Vitrine / Gola / Push-to-Open) */}
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {locale === 'fa' ? 'سبک درب و دستگیره' : 'Door Profile Style'}
                </span>
                <button
                  type="button"
                  onClick={() => onApplyDoorProfileToAll(unitPlacement.unit.doorProfile ?? 'flat')}
                  className="rounded-[3px] border px-1.5 py-0.5 text-[10px] hover:opacity-80"
                  style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                >
                  {locale === 'fa' ? 'اعمال به همه' : 'Apply all'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'flat', fa: 'ساده مدرن', en: 'Modern Flat' },
                    { id: 'shaker', fa: 'شیکر / CNC', en: 'Shaker CNC' },
                    { id: 'glass-alu', fa: 'ویترین شیشه‌ای', en: 'Glass Vitrine' },
                    { id: 'gola', fa: 'مخفی (گولا)', en: 'Gola Channel' },
                    { id: 'push-to-open', fa: 'فشاری مگنتی', en: 'Push-to-Open' },
                  ] as const
                ).map((opt) => {
                  const cur = unitPlacement.unit.doorProfile ?? 'flat';
                  const active = cur === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateUnitDoorProfile(unitPlacement.id, opt.id)}
                      className={`flex items-center gap-1.5 rounded-[4px] border px-2 py-1.5 text-[11px] transition-colors ${opt.id === 'push-to-open' ? 'col-span-2' : ''}`}
                      style={
                        active
                          ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)', fontWeight: 600 }
                          : { borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)', color: 'var(--text-primary)' }
                      }
                    >
                      <svg viewBox="0 0 20 24" className="h-5 w-4 shrink-0" aria-hidden="true">
                        <rect
                          x={1.5}
                          y={1.5}
                          width={17}
                          height={21}
                          rx={1}
                          fill={opt.id === 'glass-alu' ? 'rgba(82,173,192,0.28)' : 'none'}
                          stroke="currentColor"
                          strokeWidth={opt.id === 'glass-alu' ? 2 : 1.4}
                        />
                        {opt.id === 'flat' && <line x1={14.5} y1={5} x2={14.5} y2={11} stroke="currentColor" strokeWidth={1.6} />}
                        {opt.id === 'shaker' && (
                          <>
                            <rect x={4.5} y={4.5} width={11} height={15} fill="none" stroke="currentColor" strokeWidth={1.1} />
                            <circle cx={15} cy={12} r={1.2} fill="currentColor" />
                          </>
                        )}
                        {opt.id === 'glass-alu' && (
                          <>
                            <line x1={4.5} y1={8.5} x2={10} y2={4} stroke="currentColor" strokeWidth={1.1} />
                            <line x1={6.5} y1={12} x2={13} y2={6.5} stroke="currentColor" strokeWidth={1.1} />
                          </>
                        )}
                        {opt.id === 'gola' && <rect x={2} y={2} width={16} height={3.5} fill="currentColor" />}
                      </svg>
                      <span className="truncate">{opt[locale]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Parametric dimensions */}
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="mb-2 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {t.parameters}
              </div>
              <div className="flex flex-col gap-2.5">
                {template.params.map((pd) => {
                  const val = Number(unitPlacement.unit.params[pd.key] ?? pd.default);
                  return (
                    <div key={pd.key} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span style={{ color: 'var(--text-secondary)' }}>{pd.label[locale]}</span>
                        <span className="font-mono-tech" dir="ltr" style={{ color: 'var(--text-primary)' }}>
                          {val}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={pd.min ?? 0}
                          max={pd.max ?? 1200}
                          step={pd.step ?? 1}
                          value={val}
                          onChange={(e) => onUpdateUnitParam(unitPlacement.id, pd.key, Number(e.target.value))}
                          className="cad-slider flex-1"
                        />
                        <div className="w-16 shrink-0">
                          <NumericInput
                            value={val}
                            min={pd.min}
                            max={pd.max}
                            step={pd.step}
                            onChange={(n) => onUpdateUnitParam(unitPlacement.id, pd.key, n)}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Materials by role */}
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {t.materialsByRole}
                </span>
                {onApplyMaterialMapToAll && (
                  <button
                    type="button"
                    onClick={() => onApplyMaterialMapToAll(unitPlacement.unit.materialMap)}
                    className="rounded-[3px] border px-1.5 py-0.5 text-[10px] hover:opacity-80"
                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  >
                    {locale === 'fa' ? 'اعمال به همه' : 'Apply all'}
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-2">
                {(
                  [
                    { role: 'body', label: t.bodyMat, list: sheetMaterials },
                    { role: 'front', label: t.frontMat, list: sheetMaterials },
                    { role: 'shelf', label: t.shelfMat, list: sheetMaterials },
                    { role: 'back', label: t.backMat, list: backMaterials },
                    ...(template.hasCountertop
                      ? [{ role: 'countertop', label: t.counterMat, list: counterMaterials }]
                      : []),
                  ] as const
                ).map(({ role, label, list }) => (
                  <label key={role} className="flex items-center justify-between gap-2">
                    <span className="shrink-0 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {label}
                    </span>
                    <select
                      value={unitPlacement.unit.materialMap[role] ?? list[0]?.id ?? ''}
                      onChange={(e) => onUpdateUnitMaterial(unitPlacement.id, role, e.target.value)}
                      className="max-w-[148px] truncate rounded-[4px] border px-1.5 py-1 text-[11px]"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    >
                      {list.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name[locale]}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>

            {/* Placement */}
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="mb-2 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {t.position}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <label className="flex flex-col gap-1">
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>X</span>
                  <NumericInput
                    value={Math.round(unitPlacement.position[0])}
                    onChange={(x) =>
                      onUpdatePlacement(unitPlacement.id, {
                        position: [x, unitPlacement.position[1], unitPlacement.position[2]],
                      })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>Y</span>
                  <NumericInput
                    value={Math.round(unitPlacement.position[1])}
                    min={0}
                    max={room.ceilingHeight}
                    onChange={(y) =>
                      onUpdatePlacement(unitPlacement.id, {
                        position: [unitPlacement.position[0], y, unitPlacement.position[2]],
                      })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>Z</span>
                  <NumericInput
                    value={Math.round(unitPlacement.position[2])}
                    onChange={(z) =>
                      onUpdatePlacement(unitPlacement.id, {
                        position: [unitPlacement.position[0], unitPlacement.position[1], z],
                      })
                    }
                  />
                </label>
              </div>
              <label className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{t.rotation}</span>
                <div className="flex items-center gap-1">
                  {[0, 90, 180, -90].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => onUpdatePlacement(unitPlacement.id, { rotationY: deg })}
                      className="font-mono-tech rounded-[3px] border px-1.5 py-0.5 text-[10px]"
                      style={
                        unitPlacement.rotationY === deg
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)', borderColor: 'var(--accent)' }
                          : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                      }
                    >
                      {deg}°
                    </button>
                  ))}
                </div>
              </label>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => onOpenAssemblyManual(unitPlacement.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-[4px] border py-1.5 text-xs font-medium hover:bg-[var(--accent-soft)]"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                <BookOpen size={13} />
                <span>{locale === 'fa' ? 'دفترچه مونتاژ' : 'Assembly Manual'}</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onDuplicateUnit(unitPlacement.id)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-[4px] border py-1.5 text-xs font-medium hover:bg-[var(--bg-panel)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <Copy size={13} />
                  <span>{t.duplicate}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteUnit(unitPlacement.id)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-[4px] border py-1.5 text-xs font-medium"
                  style={{
                    borderColor: 'var(--status-error)',
                    backgroundColor: 'var(--status-error-bg)',
                    color: 'var(--status-error)',
                  }}
                >
                  <Trash2 size={13} />
                  <span>{t.delete}</span>
                </button>
              </div>
            </div>
          </div>
        ) : wall ? (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>نام دیوار</span>
              <input
                type="text"
                value={wall.label}
                onChange={(e) => onUpdateWall(wall.id, { label: e.target.value })}
                className="rounded-[4px] border px-2 py-1 text-xs"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>A.X (mm)</span>
                <NumericInput value={wall.a[0]} onChange={(x) => onUpdateWall(wall.id, { a: [x, wall.a[1]] })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>A.Z (mm)</span>
                <NumericInput value={wall.a[1]} onChange={(z) => onUpdateWall(wall.id, { a: [wall.a[0], z] })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>B.X (mm)</span>
                <NumericInput value={wall.b[0]} onChange={(x) => onUpdateWall(wall.id, { b: [x, wall.b[1]] })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>B.Z (mm)</span>
                <NumericInput value={wall.b[1]} onChange={(z) => onUpdateWall(wall.id, { b: [wall.b[0], z] })} />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>ضخامت (mm)</span>
              <NumericInput value={wall.thickness} min={50} max={500} onChange={(th) => onUpdateWall(wall.id, { thickness: th })} />
            </label>
            <button
              type="button"
              onClick={() => onDeleteWall(wall.id)}
              className="mt-2 flex items-center justify-center gap-1 rounded-[4px] border py-1.5 text-xs font-medium"
              style={{ borderColor: 'var(--status-error)', backgroundColor: 'var(--status-error-bg)', color: 'var(--status-error)' }}
            >
              <Trash2 size={13} />
              <span>{t.delete}</span>
            </button>
          </div>
        ) : opening ? (
          <div className="flex flex-col gap-3">
            <div className="text-xs font-semibold">
              {opening.kind === 'door' ? t.addDoor : t.addWindow}
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>فاصله از ابتدای دیوار (mm)</span>
              <NumericInput value={opening.offset} min={0} onChange={(v) => onUpdateOpening(opening.id, { offset: v })} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>عرض</span>
                <NumericInput value={opening.width} min={300} max={3000} onChange={(v) => onUpdateOpening(opening.id, { width: v })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>ارتفاع</span>
                <NumericInput value={opening.height} min={300} max={2600} onChange={(v) => onUpdateOpening(opening.id, { height: v })} />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>ارتفاع از کف / آستانه (mm)</span>
              <NumericInput value={opening.sill} min={0} max={2000} onChange={(v) => onUpdateOpening(opening.id, { sill: v })} />
            </label>
            <button
              type="button"
              onClick={() => onDeleteOpening(opening.id)}
              className="mt-2 flex items-center justify-center gap-1 rounded-[4px] border py-1.5 text-xs font-medium"
              style={{ borderColor: 'var(--status-error)', backgroundColor: 'var(--status-error-bg)', color: 'var(--status-error)' }}
            >
              <Trash2 size={13} />
              <span>{t.delete}</span>
            </button>
          </div>
        ) : obstacle ? (
          <div className="flex flex-col gap-3">
            <div className="text-xs font-semibold">
              {locale === 'fa' ? 'ستون / مانع دیواری' : 'Obstacle'}
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>عنوان مانع</span>
              <input
                type="text"
                value={obstacle.label}
                onChange={(e) => onUpdateObstacle(obstacle.id, { label: e.target.value })}
                className="rounded-[4px] border px-2 py-1 text-xs"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>نوع مانع</span>
              <select
                value={obstacle.kind ?? 'column'}
                onChange={(e) => onUpdateObstacle(obstacle.id, { kind: e.target.value as ObstacleKind })}
                className="rounded-[4px] border px-2 py-1 text-xs"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                {OBSTACLE_KINDS.map((ok) => (
                  <option key={ok} value={ok}>
                    {locale === 'fa' ? OBSTACLE_META[ok].labelFa : OBSTACLE_META[ok].labelEn}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>X (mm)</span>
                <NumericInput value={obstacle.x} onChange={(v) => onUpdateObstacle(obstacle.id, { x: v })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>Z (mm)</span>
                <NumericInput value={obstacle.z} onChange={(v) => onUpdateObstacle(obstacle.id, { z: v })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>عرض (W)</span>
                <NumericInput value={obstacle.width} min={50} max={5000} onChange={(v) => onUpdateObstacle(obstacle.id, { width: v })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>عمق (D)</span>
                <NumericInput value={obstacle.depth} min={50} max={5000} onChange={(v) => onUpdateObstacle(obstacle.id, { depth: v })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>ارتفاع (H)</span>
                <NumericInput value={obstacle.height} min={50} max={4500} onChange={(v) => onUpdateObstacle(obstacle.id, { height: v })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>ارتفاع از کف</span>
                <NumericInput value={obstacle.elevation ?? 0} min={0} max={4000} onChange={(v) => onUpdateObstacle(obstacle.id, { elevation: v })} />
              </label>
            </div>
            <button
              type="button"
              onClick={() => onDeleteObstacle(obstacle.id)}
              className="mt-2 flex items-center justify-center gap-1 rounded-[4px] border py-1.5 text-xs font-medium"
              style={{ borderColor: 'var(--status-error)', backgroundColor: 'var(--status-error-bg)', color: 'var(--status-error)' }}
            >
              <Trash2 size={13} />
              <span>{t.delete}</span>
            </button>
          </div>
        ) : utility ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold"
                style={{ backgroundColor: UTILITY_META[utility.kind].color, color: '#ffffff' }}
              >
                {UTILITY_META[utility.kind].short}
              </span>
              <span>{locale === 'fa' ? 'نقطه تاسیسات دیواری' : 'Utility Point'}</span>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>برچسب</span>
              <input
                type="text"
                value={utility.label ?? ''}
                onChange={(e) => onUpdateUtility(utility.id, { label: e.target.value })}
                className="rounded-[4px] border px-2 py-1 text-xs"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>نوع تاسیسات</span>
              <select
                value={utility.kind}
                onChange={(e) => {
                  const nextKind = e.target.value as UtilityKind;
                  onUpdateUtility(utility.id, {
                    kind: nextKind,
                    height: UTILITY_META[nextKind].defaultHeight,
                  });
                }}
                className="rounded-[4px] border px-2 py-1 text-xs"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                {UTILITY_KINDS.map((uk) => (
                  <option key={uk} value={uk}>
                    {locale === 'fa' ? UTILITY_META[uk].labelFa : UTILITY_META[uk].labelEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>دیوار</span>
              <select
                value={utility.wallId}
                onChange={(e) => onUpdateUtility(utility.id, { wallId: e.target.value })}
                className="rounded-[4px] border px-2 py-1 text-xs"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                {room.walls.map((w) => (
                  <option key={w.id} value={w.id}>{w.label}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>فاصله از ابتدا</span>
                <NumericInput value={utility.offset} min={0} onChange={(v) => onUpdateUtility(utility.id, { offset: v })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>ارتفاع از کف</span>
                <NumericInput value={utility.height} min={0} max={room.ceilingHeight} onChange={(v) => onUpdateUtility(utility.id, { height: v })} />
              </label>
            </div>
            <button
              type="button"
              onClick={() => onDeleteUtility(utility.id)}
              className="mt-2 flex items-center justify-center gap-1 rounded-[4px] border py-1.5 text-xs font-medium"
              style={{ borderColor: 'var(--status-error)', backgroundColor: 'var(--status-error-bg)', color: 'var(--status-error)' }}
            >
              <Trash2 size={13} />
              <span>{t.delete}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t.selectHint}
            </p>
            <div className="flex flex-col gap-2.5 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {t.roomLabel}
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>نام فضا</span>
                <input
                  type="text"
                  value={room.name}
                  onChange={(e) => onUpdateRoom({ name: e.target.value })}
                  className="rounded-[4px] border px-2 py-1 text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{t.ceilingHeight}</span>
                <NumericInput
                  value={room.ceilingHeight}
                  min={2000}
                  max={4500}
                  onChange={(v) => onUpdateRoom({ ceilingHeight: v })}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{t.snapGrid}</span>
                <select
                  value={snapGrid}
                  onChange={(e) => onUpdateSnapGrid(Number(e.target.value))}
                  className="font-mono-tech rounded-[4px] border px-2 py-1 text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <option value={1}>1 mm</option>
                  <option value={10}>10 mm</option>
                  <option value={25}>25 mm</option>
                  <option value={50}>50 mm</option>
                  <option value={100}>100 mm</option>
                </select>
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
