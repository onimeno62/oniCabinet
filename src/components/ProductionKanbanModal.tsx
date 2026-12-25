import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  X,
} from 'lucide-react';
import type { Part, ProductionStage, Room, UnitTemplate, Warning } from '../core';
import { formatNum } from '../i18n/format';

export const PRODUCTION_STAGES: Array<{
  id: ProductionStage;
  fa: string;
  en: string;
  color: string;
}> = [
  { id: 'design', fa: 'طراحی و تایید', en: 'Design', color: '#64748b' },
  { id: 'cut', fa: 'برش خورده', en: 'Cut', color: '#0284c7' },
  { id: 'edge', fa: 'نوار لبه‌چسب', en: 'Edgeband', color: '#7c3aed' },
  { id: 'cnc', fa: 'CNC و سوراخ‌کاری', en: 'CNC', color: '#d97706' },
  { id: 'assembly', fa: 'مونتاژ کارگاه', en: 'Assembly', color: '#0f766e' },
  { id: 'ready', fa: 'آماده ارسال', en: 'Ready', color: '#15803d' },
  { id: 'installed', fa: 'نصب شده', en: 'Installed', color: '#166534' },
];

interface ProductionKanbanModalProps {
  rooms: Room[];
  activeRoomId: string;
  templates: UnitTemplate[];
  partsByPlacement: Map<string, Part[]>;
  warnings: Warning[];
  productionStatuses: Record<string, ProductionStage>;
  persianDigits: boolean;
  locale: 'fa' | 'en';
  onSetStage: (placementId: string, stage: ProductionStage) => void;
  onBulkSetStage: (placementIds: string[], stage: ProductionStage) => void;
  onSelectPlacement: (roomId: string, placementId: string) => void;
  onClose: () => void;
}

export function ProductionKanbanModal({
  rooms,
  activeRoomId,
  templates,
  partsByPlacement,
  warnings,
  productionStatuses,
  persianDigits,
  locale,
  onSetStage,
  onBulkSetStage,
  onSelectPlacement,
  onClose,
}: ProductionKanbanModalProps) {
  const [scope, setScope] = useState<'room' | 'project'>(rooms.length > 1 ? 'project' : 'room');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<ProductionStage | null>(null);

  const tplMap = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);

  const errorCountByUnitId = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of warnings) {
      if (w.severity !== 'error' || !w.unitId) continue;
      map.set(w.unitId, (map.get(w.unitId) ?? 0) + 1);
    }
    return map;
  }, [warnings]);

  const totalErrors = useMemo(
    () => warnings.filter((w) => w.severity === 'error').length,
    [warnings]
  );

  const cards = useMemo(() => {
    const targetRooms = scope === 'project' ? rooms : rooms.filter((r) => r.id === activeRoomId);
    return targetRooms.flatMap((r) =>
      r.placements.map((pl) => {
        const tpl = tplMap.get(pl.unit.templateId);
        const parts = partsByPlacement.get(pl.id) ?? [];
        const stage: ProductionStage = productionStatuses[pl.id] ?? 'design';
        const w = typeof pl.unit.params.width === 'number' ? pl.unit.params.width : 0;
        const h = typeof pl.unit.params.height === 'number' ? pl.unit.params.height : 0;
        const d = typeof pl.unit.params.depth === 'number' ? pl.unit.params.depth : 0;
        return {
          placementId: pl.id,
          unitId: pl.unit.id,
          roomId: r.id,
          roomName: r.name,
          code: pl.unit.code,
          name: pl.unit.name,
          category: tpl?.category ?? 'custom',
          dims: `${w}×${h}×${d}`,
          partsCount: parts.reduce((s, p) => s + p.qty, 0),
          errorCount: errorCountByUnitId.get(pl.unit.id) ?? 0,
          stage,
        };
      })
    );
  }, [rooms, scope, activeRoomId, tplMap, partsByPlacement, productionStatuses, errorCountByUnitId]);

  const cardsByStage = useMemo(() => {
    const map = new Map<ProductionStage, typeof cards>();
    for (const s of PRODUCTION_STAGES) map.set(s.id, []);
    for (const c of cards) {
      map.get(c.stage)?.push(c);
    }
    return map;
  }, [cards]);

  const doneCount = cards.filter((c) => c.stage === 'ready' || c.stage === 'installed').length;
  const progressPct = cards.length > 0 ? Math.round((doneCount / cards.length) * 100) : 0;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div
        className="flex h-[88vh] w-full max-w-[1380px] flex-col overflow-hidden rounded-[6px] border shadow-xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
        >
          <div className="flex items-center gap-2.5">
            <ClipboardList size={17} style={{ color: 'var(--accent)' }} />
            <div>
              <h2 className="text-sm font-semibold">
                {locale === 'fa' ? 'تابلوی کانبان پیگیری تولید کارگاه' : 'Workshop Production Kanban'}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {locale === 'fa'
                  ? 'کارت‌ها را بین ستون‌ها بکشید یا با دکمه‌های جهت مرحله هر یونیت را به‌روزرسانی کنید.'
                  : 'Drag cards between columns or use arrows to advance each unit.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {totalErrors > 0 ? (
              <div
                className="flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--status-error-bg)',
                  borderColor: 'var(--status-error)',
                  color: 'var(--status-error)',
                }}
              >
                <AlertTriangle size={13} />
                <span>
                  {locale === 'fa'
                    ? `${formatNum(totalErrors, { persian: persianDigits, separator: false })} خطای پیش از تولید`
                    : `${totalErrors} pre-production errors`}
                </span>
              </div>
            ) : (
              <div
                className="flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--status-success-bg)',
                  borderColor: 'var(--status-success)',
                  color: 'var(--status-success)',
                }}
              >
                <CheckCircle2 size={13} />
                <span>{locale === 'fa' ? 'آماده تولید بدون خطای بحرانی' : 'Ready for production'}</span>
              </div>
            )}

            {rooms.length > 1 && (
              <div
                className="flex rounded-[4px] border p-0.5 text-[11px]"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setScope('room')}
                  className="rounded-[3px] px-2.5 py-1 font-medium"
                  style={
                    scope === 'room'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  {locale === 'fa' ? 'این فضا' : 'This Room'}
                </button>
                <button
                  type="button"
                  onClick={() => setScope('project')}
                  className="rounded-[3px] px-2.5 py-1 font-medium"
                  style={
                    scope === 'project'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  {locale === 'fa' ? 'کل پروژه' : 'Whole Project'}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 hover:bg-[var(--bg-hover)]"
              aria-label={locale === 'fa' ? 'بستن' : 'Close'}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Overall Progress Strip */}
        <div
          className="flex items-center gap-3 border-b px-4 py-2 text-xs"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <span className="shrink-0 font-medium" style={{ color: 'var(--text-secondary)' }}>
            {locale === 'fa'
              ? `پیشرفت کل: ${formatNum(doneCount, { persian: persianDigits, separator: false })} از ${formatNum(cards.length, { persian: persianDigits, separator: false })} یونیت آماده/نصب (${formatNum(progressPct, { persian: persianDigits, separator: false })}٪)`
              : `Progress: ${doneCount}/${cards.length} ready or installed (${progressPct}%)`}
          </span>
          <div
            className="h-2 flex-1 overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-panel)' }}
          >
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--status-success)' }}
            />
          </div>
        </div>

        {/* Kanban Columns */}
        <div className="flex flex-1 gap-2.5 overflow-x-auto p-3">
          {PRODUCTION_STAGES.map((stage, stageIdx) => {
            const list = cardsByStage.get(stage.id) ?? [];
            const nextStage = PRODUCTION_STAGES[stageIdx + 1];
            const isOver = dragOverStage === stage.id;
            return (
              <div
                key={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(stage.id);
                }}
                onDragLeave={() => {
                  if (dragOverStage === stage.id) setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const pid = e.dataTransfer.getData('text/plain') || draggingId;
                  if (pid) onSetStage(pid, stage.id);
                  setDraggingId(null);
                  setDragOverStage(null);
                }}
                className="flex min-w-[210px] flex-1 flex-col overflow-hidden rounded-[5px] border transition-colors"
                style={{
                  backgroundColor: isOver ? 'var(--accent-soft)' : 'var(--bg-panel)',
                  borderColor: isOver ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                {/* Column Header */}
                <div
                  className="flex items-center justify-between gap-2 border-b px-2.5 py-2"
                  style={{ borderColor: 'var(--border-subtle)', borderTop: `3px solid ${stage.color}` }}
                >
                  <span className="text-xs font-semibold">{stage[locale]}</span>
                  <span
                    className="font-mono-tech rounded-[3px] px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                  >
                    {formatNum(list.length, { persian: persianDigits, separator: false })}
                  </span>
                </div>

                {/* Cards */}
                <div className="flex-1 space-y-2 overflow-y-auto p-2">
                  {list.length === 0 ? (
                    <div
                      className="rounded-[4px] border border-dashed p-3 text-center text-[10px]"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                    >
                      {locale === 'fa' ? 'خالی' : 'Empty'}
                    </div>
                  ) : (
                    list.map((c) => {
                      const prev = PRODUCTION_STAGES[stageIdx - 1];
                      const next = PRODUCTION_STAGES[stageIdx + 1];
                      return (
                        <div
                          key={c.placementId}
                          draggable
                          onDragStart={(e) => {
                            setDraggingId(c.placementId);
                            e.dataTransfer.setData('text/plain', c.placementId);
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverStage(null);
                          }}
                          className="cursor-grab rounded-[4px] border p-2 text-xs shadow-xs active:cursor-grabbing"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: c.errorCount > 0 ? 'var(--status-error)' : 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectPlacement(c.roomId, c.placementId);
                                onClose();
                              }}
                              className="font-mono-tech text-[11px] font-bold hover:underline"
                              dir="ltr"
                              style={{ color: 'var(--accent)' }}
                              title={locale === 'fa' ? 'نمایش و انتخاب یونیت' : 'Focus unit'}
                            >
                              {c.code}
                            </button>
                            {c.errorCount > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded-[3px] px-1 py-0.5 text-[9px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--status-error-bg)',
                                  color: 'var(--status-error)',
                                }}
                                title={
                                  locale === 'fa'
                                    ? 'این یونیت دارای خطای بررسی پیش از تولید است'
                                    : 'Has pre-production errors'
                                }
                              >
                                <AlertTriangle size={9} />
                                {c.errorCount}
                              </span>
                            )}
                          </div>

                          <div className="mt-0.5 truncate text-[11px] font-medium">{c.name}</div>

                          <div
                            className="mt-1 flex items-center justify-between text-[10px]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <span className="font-mono-tech" dir="ltr">{c.dims}</span>
                            <span>
                              {formatNum(c.partsCount, { persian: persianDigits, separator: false })}{' '}
                              {locale === 'fa' ? 'قطعه' : 'pcs'}
                            </span>
                          </div>

                          {scope === 'project' && rooms.length > 1 && (
                            <div
                              className="mt-1 truncate text-[10px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {c.roomName}
                            </div>
                          )}

                          <div
                            className="mt-2 flex items-center justify-between border-t pt-1.5"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <button
                              type="button"
                              disabled={!prev}
                              onClick={() => prev && onSetStage(c.placementId, prev.id)}
                              className="inline-flex items-center gap-0.5 rounded-[3px] px-1.5 py-0.5 text-[10px] hover:bg-[var(--bg-panel)] disabled:opacity-25"
                              title={prev ? prev[locale] : undefined}
                            >
                              {locale === 'fa' ? <ArrowRight size={11} /> : <ArrowLeft size={11} />}
                              <span>{locale === 'fa' ? 'قبلی' : 'Prev'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={!next}
                              onClick={() => next && onSetStage(c.placementId, next.id)}
                              className="inline-flex items-center gap-0.5 rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium hover:bg-[var(--accent-soft)] disabled:opacity-25"
                              style={{ color: next ? 'var(--accent)' : undefined }}
                              title={next ? next[locale] : undefined}
                            >
                              <span>{locale === 'fa' ? 'بعدی' : 'Next'}</span>
                              {locale === 'fa' ? <ArrowLeft size={11} /> : <ArrowRight size={11} />}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Column Bulk Advance */}
                {nextStage && list.length > 0 && (
                  <div className="border-t p-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={() =>
                        onBulkSetStage(
                          list.map((c) => c.placementId),
                          nextStage.id
                        )
                      }
                      className="w-full rounded-[3px] border px-2 py-1 text-[10px] font-medium transition-colors hover:bg-[var(--accent-soft)]"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
                    >
                      {locale === 'fa'
                        ? `انتقال همه به «${nextStage.fa}»`
                        : `Move all → ${nextStage.en}`}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          className="flex justify-end border-t px-4 py-2.5"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-[4px] border px-4 py-1.5 text-xs font-medium hover:bg-[var(--bg-surface)]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {locale === 'fa' ? 'بستن' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
