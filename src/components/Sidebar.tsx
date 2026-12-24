import { useState } from 'react';
import { Copy, Plus, Trash2, AlertTriangle, Layers, PackagePlus, Pencil } from 'lucide-react';
import type {
  ObstacleKind,
  Room,
  UnitCategory,
  UnitTemplate,
  UtilityKind,
  Warning,
} from '../core/model/types';
import { getUnitDims, getWallLength } from '../core/room/geometry';
import { OBSTACLE_KINDS, OBSTACLE_META, UTILITY_KINDS, UTILITY_META } from '../core/room/utilities';
import type { Messages } from '../i18n/messages';
import { formatNum } from '../i18n/format';
import type { Selection } from '../store/useProjectStore';
import { UnitThumbSvg } from './UnitThumbSvg';

interface SidebarProps {
  room: Room;
  templates: UnitTemplate[];
  warnings: Warning[];
  selection: Selection;
  persianDigits: boolean;
  locale: 'fa' | 'en';
  onSelect: (sel: Selection) => void;
  onAddUnit: (templateId: string) => void;
  onDuplicateUnit: (id: string) => void;
  onDeleteUnit: (id: string) => void;
  onAddWall: () => void;
  onAddOpening: (wallId: string, kind: 'door' | 'window') => void;
  onAddObstacle: (kind: ObstacleKind) => void;
  onAddUtility: (wallId: string, kind: UtilityKind) => void;
  onOpenUnitBuilder: (templateId?: string) => void;
  onDeleteCustomUnit: (templateId: string) => void;
  t: Messages;
}

export function Sidebar({
  room,
  templates,
  warnings,
  selection,
  persianDigits,
  locale,
  onSelect,
  onAddUnit,
  onDuplicateUnit,
  onDeleteUnit,
  onAddWall,
  onAddOpening,
  onAddObstacle,
  onAddUtility,
  onOpenUnitBuilder,
  onDeleteCustomUnit,
  t,
}: SidebarProps) {
  const [tab, setTab] = useState<'tree' | 'library'>('library');
  const [catFilter, setCatFilter] = useState<'all' | UnitCategory>('all');

  const tplMap = new Map(templates.map((tp) => [tp.id, tp]));
  const warnByUnit = new Set(warnings.filter((w) => w.unitId).map((w) => w.unitId!));

  const filteredTemplates =
    catFilter === 'all' ? templates : templates.filter((tp) => tp.category === catFilter);

  return (
    <aside
      className="no-print flex h-full w-64 shrink-0 flex-col border-l"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Top tab toggle */}
      <div
        className="flex shrink-0 border-b p-1"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
      >
        <button
          type="button"
          onClick={() => setTab('library')}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-[4px] py-1.5 text-xs font-medium transition-colors"
          style={
            tab === 'library'
              ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
              : { color: 'var(--text-secondary)' }
          }
        >
          <PackagePlus size={13} />
          <span>{t.sidebarLibrary}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('tree')}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-[4px] py-1.5 text-xs font-medium transition-colors"
          style={
            tab === 'tree'
              ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
              : { color: 'var(--text-secondary)' }
          }
        >
          <Layers size={13} />
          <span>{t.sidebarTree}</span>
          <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>
            ({room.placements.length})
          </span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-2.5">
        {tab === 'library' ? (
          <div className="flex flex-col gap-2">
            {/* Category filter */}
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: locale === 'fa' ? 'همه' : 'All' },
                  { id: 'base', label: t.catBase },
                  { id: 'wall', label: t.catWall },
                  { id: 'tall', label: t.catTall },
                  { id: 'wardrobe', label: t.catWardrobe },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatFilter(c.id)}
                  className="rounded-[4px] border px-2 py-0.5 text-[11px] transition-colors"
                  style={
                    catFilter === c.id
                      ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                      : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                  }
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Custom Unit Builder CTA */}
            <button
              type="button"
              onClick={() => onOpenUnitBuilder()}
              className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px] border border-dashed px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--accent-soft)]"
              style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              <Plus size={13} />
              <span>{locale === 'fa' ? 'یونیت سفارشی (سازنده بصری)' : 'New Custom Unit'}</span>
            </button>

            {/* Template cards */}
            <div className="flex flex-col gap-1.5">
              {filteredTemplates.map((tpl) => {
                const w = tpl.params.find((p) => p.key === 'width')?.default;
                const h = tpl.params.find((p) => p.key === 'height')?.default;
                const d = tpl.params.find((p) => p.key === 'depth')?.default;
                const isCustom = tpl.id.startsWith('custom-');
                return (
                  <div
                    key={tpl.id}
                    onClick={() => onAddUnit(tpl.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onAddUnit(tpl.id);
                      }
                    }}
                    className="group flex cursor-pointer items-start gap-2.5 rounded-[5px] border p-2 text-start transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-canvas)]"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div style={{ color: 'var(--text-secondary)' }} className="pt-0.5 group-hover:text-[var(--accent)]">
                      <UnitThumbSvg templateId={tpl.id} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-medium">{tpl.name[locale]}</span>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {isCustom && (
                            <>
                              <button
                                type="button"
                                title={locale === 'fa' ? 'ویرایش یونیت سفارشی' : 'Edit custom unit'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenUnitBuilder(tpl.id);
                                }}
                                className="rounded p-0.5 hover:bg-[var(--bg-panel)]"
                                style={{ color: 'var(--accent)' }}
                              >
                                <Pencil size={11} />
                              </button>
                              <button
                                type="button"
                                title={locale === 'fa' ? 'حذف یونیت سفارشی' : 'Delete custom unit'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteCustomUnit(tpl.id);
                                }}
                                className="rounded p-0.5 hover:bg-[var(--bg-panel)]"
                                style={{ color: 'var(--status-error)' }}
                              >
                                <Trash2 size={11} />
                              </button>
                            </>
                          )}
                          <Plus size={13} className="shrink-0 opacity-40 group-hover:opacity-100" style={{ color: 'var(--accent)' }} />
                        </div>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {tpl.description[locale]}
                      </p>
                      <div className="font-mono-tech mt-1 text-[10px]" style={{ color: 'var(--text-secondary)' }} dir="ltr">
                        {w} × {h} × {d} mm
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 text-xs">
            {/* Room & Walls */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onSelect({ kind: 'room' })}
                  className="text-[11px] font-semibold"
                  style={{ color: selection?.kind === 'room' ? 'var(--accent)' : 'var(--text-secondary)' }}
                >
                  {t.roomLabel}: {room.name}
                </button>
                <button
                  type="button"
                  onClick={onAddWall}
                  className="flex items-center gap-0.5 rounded-[3px] px-1.5 py-0.5 text-[10px] hover:bg-[var(--bg-panel)]"
                  style={{ color: 'var(--accent)' }}
                >
                  <Plus size={11} />
                  <span>{t.addWall}</span>
                </button>
              </div>
              <div className="flex flex-col gap-1">
                {room.walls.map((w) => {
                  const isSel = selection?.kind === 'wall' && selection.id === w.id;
                  return (
                    <div
                      key={w.id}
                      onClick={() => onSelect({ kind: 'wall', id: w.id })}
                      className="flex cursor-pointer items-center justify-between rounded-[4px] border px-2 py-1.5 transition-colors"
                      style={{
                        borderColor: isSel ? 'var(--accent)' : 'var(--border-subtle)',
                        backgroundColor: isSel ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      <span className="truncate text-[11px]">{w.label}</span>
                      <div className="flex items-center gap-1">
                        <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {formatNum(getWallLength(w), { persian: persianDigits, separator: false })}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddOpening(w.id, 'door');
                          }}
                          className="rounded px-1 text-[10px] hover:bg-[var(--bg-panel)]"
                          style={{ color: 'var(--text-secondary)' }}
                          title={t.addDoor}
                        >
                          +{t.addDoor}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddOpening(w.id, 'window');
                          }}
                          className="rounded px-1 text-[10px] hover:bg-[var(--bg-panel)]"
                          style={{ color: 'var(--text-secondary)' }}
                          title={t.addWindow}
                        >
                          +{t.addWindow}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {room.openings.map((op) => {
                  const isSel = selection?.kind === 'opening' && selection.id === op.id;
                  return (
                    <div
                      key={op.id}
                      onClick={() => onSelect({ kind: 'opening', id: op.id })}
                      className="mr-3 flex cursor-pointer items-center justify-between rounded-[4px] border border-dashed px-2 py-1 text-[11px]"
                      style={{
                        borderColor: isSel ? 'var(--accent)' : 'var(--border-subtle)',
                        backgroundColor: isSel ? 'var(--accent-soft)' : 'transparent',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <span>{op.kind === 'door' ? t.addDoor : t.addWindow}</span>
                      <span className="font-mono-tech text-[10px]" dir="ltr">
                        {op.width}×{op.height}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Obstacles (columns, pipe shafts, beams, radiators) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {locale === 'fa' ? 'ستون‌ها و موانع' : 'Obstacles'} ({room.obstacles.length})
                </span>
              </div>
              <div className="mb-1.5 flex flex-wrap gap-1">
                {OBSTACLE_KINDS.map((ok) => (
                  <button
                    key={ok}
                    type="button"
                    onClick={() => onAddObstacle(ok)}
                    className="rounded-[3px] border px-1.5 py-0.5 text-[10px] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    + {locale === 'fa' ? OBSTACLE_META[ok].labelFa.split(' ')[0] : OBSTACLE_META[ok].labelEn}
                  </button>
                ))}
              </div>
              {room.obstacles.length > 0 && (
                <div className="flex flex-col gap-1">
                  {room.obstacles.map((obs) => {
                    const isSel = selection?.kind === 'obstacle' && selection.id === obs.id;
                    const meta = OBSTACLE_META[obs.kind ?? 'column'];
                    return (
                      <div
                        key={obs.id}
                        onClick={() => onSelect({ kind: 'obstacle', id: obs.id })}
                        className="flex cursor-pointer items-center justify-between rounded-[4px] border px-2 py-1 text-[11px]"
                        style={{
                          borderColor: isSel ? 'var(--accent)' : 'var(--border-subtle)',
                          backgroundColor: isSel ? 'var(--accent-soft)' : 'transparent',
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="inline-block h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: meta.color }} />
                          <span className="truncate">{obs.label}</span>
                        </div>
                        <span className="font-mono-tech shrink-0 text-[10px]" style={{ color: 'var(--text-muted)' }} dir="ltr">
                          {obs.width}×{obs.depth}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Wall utility points (plumbing, drain, gas, power, hood duct) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {locale === 'fa' ? 'نقاط تاسیسات' : 'Utilities'} ({(room.utilities ?? []).length})
                </span>
              </div>
              <div className="mb-1.5 flex flex-wrap gap-1">
                {UTILITY_KINDS.map((uk) => {
                  const meta = UTILITY_META[uk];
                  const targetWallId =
                    selection?.kind === 'wall' ? selection.id : room.walls[0]?.id;
                  return (
                    <button
                      key={uk}
                      type="button"
                      disabled={!targetWallId}
                      onClick={() => targetWallId && onAddUtility(targetWallId, uk)}
                      className="inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[10px] hover:border-[var(--accent)] disabled:opacity-40"
                      style={{ borderColor: 'var(--border-subtle)', color: meta.color }}
                    >
                      <span className="font-bold">{meta.short}</span>
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? meta.labelFa : meta.labelEn}
                      </span>
                    </button>
                  );
                })}
              </div>
              {(room.utilities ?? []).length > 0 && (
                <div className="flex flex-col gap-1">
                  {(room.utilities ?? []).map((ut) => {
                    const isSel = selection?.kind === 'utility' && selection.id === ut.id;
                    const meta = UTILITY_META[ut.kind];
                    return (
                      <div
                        key={ut.id}
                        onClick={() => onSelect({ kind: 'utility', id: ut.id })}
                        className="flex cursor-pointer items-center justify-between rounded-[4px] border px-2 py-1 text-[11px]"
                        style={{
                          borderColor: isSel ? 'var(--accent)' : 'var(--border-subtle)',
                          backgroundColor: isSel ? 'var(--accent-soft)' : 'transparent',
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold"
                            style={{ backgroundColor: meta.color, color: '#ffffff' }}
                          >
                            {meta.short}
                          </span>
                          <span className="truncate">{ut.label || meta.labelFa}</span>
                        </div>
                        <span className="font-mono-tech shrink-0 text-[10px]" style={{ color: 'var(--text-muted)' }} dir="ltr">
                          h:{ut.height}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Units list */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {t.unitsLabel} ({room.placements.length})
              </div>
              {room.placements.length === 0 ? (
                <p className="rounded-[4px] border border-dashed p-3 text-[11px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  {t.emptyUnits}
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  {room.placements.map((pl) => {
                    const tpl = tplMap.get(pl.unit.templateId);
                    const dims = getUnitDims(pl, tpl);
                    const isSel = selection?.kind === 'unit' && selection.id === pl.id;
                    const hasWarn = warnByUnit.has(pl.unit.id);
                    return (
                      <div
                        key={pl.id}
                        onClick={() => onSelect({ kind: 'unit', id: pl.id })}
                        className="group flex cursor-pointer items-center justify-between gap-1.5 rounded-[4px] border px-2 py-1.5 transition-colors"
                        style={{
                          borderColor: isSel ? 'var(--accent)' : 'var(--border-subtle)',
                          backgroundColor: isSel ? 'var(--accent-soft)' : 'transparent',
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-tech text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                              {pl.unit.code}
                            </span>
                            <span className="truncate text-[11px]">{pl.unit.name}</span>
                            {hasWarn && (
                              <AlertTriangle size={12} style={{ color: 'var(--status-warning)' }} className="shrink-0" />
                            )}
                          </div>
                          <div className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }} dir="ltr">
                            {dims.w}×{dims.h}×{dims.d}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateUnit(pl.id);
                            }}
                            title={t.duplicate}
                            className="rounded p-1 hover:bg-[var(--bg-panel)]"
                          >
                            <Copy size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteUnit(pl.id);
                            }}
                            title={t.delete}
                            className="rounded p-1 hover:bg-[var(--status-error-bg)]"
                            style={{ color: 'var(--status-error)' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
