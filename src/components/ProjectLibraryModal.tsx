import { useState } from 'react';
import {
  Camera,
  Copy,
  FolderOpen,
  GitCompare,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { StarterProjectKind } from '../core';
import type { ProjectIndexEntry, ProjectSnapshot } from '../store/useProjectStore';
import { formatCurrency, formatJalaliDate, formatNum } from '../i18n/format';

interface ProjectLibraryModalProps {
  open: boolean;
  activeProjectId: string;
  projectsIndex: ProjectIndexEntry[];
  snapshots: ProjectSnapshot[];
  currency: 'toman' | 'rial';
  persianDigits: boolean;
  locale: 'fa' | 'en';
  onClose: () => void;
  onSwitchProject: (id: string) => void;
  onCreateProject: (kind: StarterProjectKind) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onSaveSnapshot: (label: string) => void;
  onRestoreSnapshot: (id: string) => void;
  onDeleteSnapshot: (id: string) => void;
}

export function ProjectLibraryModal({
  open,
  activeProjectId,
  projectsIndex,
  snapshots,
  currency,
  persianDigits,
  locale,
  onClose,
  onSwitchProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
}: ProjectLibraryModalProps) {
  const [tab, setTab] = useState<'projects' | 'snapshots'>('projects');
  const [snapLabel, setSnapLabel] = useState('');
  const [compareA, setCompareA] = useState<string>('');
  const [compareB, setCompareB] = useState<string>('');

  if (!open) return null;

  const snapA = snapshots.find((s) => s.id === compareA) ?? snapshots[0];
  const snapB = snapshots.find((s) => s.id === compareB) ?? snapshots[1];

  const renderDelta = (a: number, b: number, suffix = '') => {
    const d = b - a;
    if (Math.abs(d) < 0.001) return <span className="opacity-60">0{suffix}</span>;
    const color = d > 0 ? 'var(--status-error)' : 'var(--status-success)';
    return (
      <span className="font-mono-tech font-semibold" style={{ color }} dir="ltr">
        {d > 0 ? '+' : ''}
        {Math.round(d * 100) / 100}
        {suffix}
      </span>
    );
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-[820px] flex-col overflow-hidden rounded-[6px] border"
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
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <FolderOpen size={16} style={{ color: 'var(--accent)' }} />
              <h2 className="text-sm font-bold">پروژه‌ها و مقایسه نسخه‌ها</h2>
            </div>
            <div className="flex items-center gap-1 rounded-[4px] border p-0.5 text-[11px]" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
              <button
                type="button"
                onClick={() => setTab('projects')}
                className="whitespace-nowrap rounded-[3px] px-2.5 py-1"
                style={
                  tab === 'projects'
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                کتابخانه محلی ({projectsIndex.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('snapshots')}
                className="whitespace-nowrap rounded-[3px] px-2.5 py-1"
                style={
                  tab === 'snapshots'
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                نسخه‌های A / B ({snapshots.length})
              </button>
            </div>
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

        <div className="flex-1 overflow-y-auto p-4 text-xs">
          {tab === 'projects' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>شروع پروژه جدید:</span>
                {(
                  [
                    { kind: 'kitchen-l', label: 'آشپزخانه L' },
                    { kind: 'kitchen-linear', label: 'آشپزخانه خطی' },
                    { kind: 'wardrobe-wall', label: 'کمد دیواری' },
                    { kind: 'empty', label: 'اتاق خالی' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => {
                      onCreateProject(item.kind);
                      onClose();
                    }}
                    className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-[11px]"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
                  >
                    <Plus size={12} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                {projectsIndex.map((entry) => {
                  const active = entry.id === activeProjectId;
                  return (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border p-3"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-semibold">{entry.name}</span>
                          {active && (
                            <span className="text-[10px] font-semibold" style={{ color: 'var(--accent)' }}>
                              فعال
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {entry.client || 'بدون نام مشتری'} · {formatNum(entry.unitCount, { persian: persianDigits, separator: false })} یونیت · {formatJalaliDate(entry.updatedAt, locale, persianDigits)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!active && (
                          <button
                            type="button"
                            onClick={() => {
                              onSwitchProject(entry.id);
                              onClose();
                            }}
                            className="rounded-[4px] px-2.5 py-1 text-[11px] font-medium"
                            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                          >
                            باز کردن
                          </button>
                        )}
                        <button
                          type="button"
                          title="کپی پروژه"
                          onClick={() => onDuplicateProject(entry.id)}
                          className="rounded-[4px] border p-1.5"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          type="button"
                          title="حذف پروژه"
                          onClick={() => onDeleteProject(entry.id)}
                          className="rounded-[4px] border p-1.5"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-error)' }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'snapshots' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 rounded-[4px] border p-3" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
                <input
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                  placeholder="نام نسخه (مثلاً: طرح A هایگلاس یا طرح B ملامینه)"
                  className="min-w-[220px] flex-1 rounded-[4px] border px-2.5 py-1.5 text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    onSaveSnapshot(snapLabel || `نسخه ${snapshots.length + 1}`);
                    setSnapLabel('');
                  }}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 py-1.5 text-xs font-medium"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                >
                  <Camera size={13} />
                  <span>ذخیره نسخه فعلی</span>
                </button>
              </div>

              {snapshots.length === 0 ? (
                <div className="rounded-[4px] border p-6 text-center text-[11px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  هنوز هیچ نسخه‌ای برای مقایسه ذخیره نشده است. یک نسخه از طرح فعلی ذخیره کنید و سپس متریال یا چیدمان را تغییر داده و نسخه دوم را ذخیره نمایید.
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    {snapshots.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border px-3 py-2"
                        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                      >
                        <div>
                          <div className="font-semibold">{s.label}</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {formatCurrency(s.summary.grandTotal, currency, persianDigits, locale)} · {s.summary.sheetCount} ورق · {s.summary.linearMeters}m · {s.summary.unitCount} یونیت
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreSnapshot(s.id);
                              onClose();
                            }}
                            className="flex items-center gap-1 rounded-[4px] border px-2 py-1 text-[11px]"
                            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                          >
                            <RotateCcw size={11} />
                            <span>بازگردانی</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSnapshot(s.id)}
                            className="rounded-[4px] border p-1"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--status-error)' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {snapshots.length >= 2 && snapA && snapB && (
                    <div className="rounded-[4px] border p-3" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-panel)' }}>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--accent)' }}>
                          <GitCompare size={14} />
                          <span>مقایسه مستقیم</span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px]">
                          <select
                            value={snapA.id}
                            onChange={(e) => setCompareA(e.target.value)}
                            className="rounded-[4px] border px-2 py-0.5"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            {snapshots.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </select>
                          <span>در برابر</span>
                          <select
                            value={snapB.id}
                            onChange={(e) => setCompareB(e.target.value)}
                            className="rounded-[4px] border px-2 py-0.5"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            {snapshots.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="border-b text-right" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                            <th className="py-1">شاخص</th>
                            <th className="py-1">{snapA.label}</th>
                            <th className="py-1">{snapB.label}</th>
                            <th className="py-1">اختلاف (B − A)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                          <tr>
                            <td className="py-1.5">جمع کل</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{formatCurrency(snapA.summary.grandTotal, currency, persianDigits, locale)}</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{formatCurrency(snapB.summary.grandTotal, currency, persianDigits, locale)}</td>
                            <td className="py-1.5">{renderDelta(snapA.summary.grandTotal, snapB.summary.grandTotal)}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5">تعداد ورق</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapA.summary.sheetCount}</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapB.summary.sheetCount}</td>
                            <td className="py-1.5">{renderDelta(snapA.summary.sheetCount, snapB.summary.sheetCount)}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5">متراژ طول</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapA.summary.linearMeters} m</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapB.summary.linearMeters} m</td>
                            <td className="py-1.5">{renderDelta(snapA.summary.linearMeters, snapB.summary.linearMeters, 'm')}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5">نوار لبه‌چسب</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapA.summary.edgeMeters} m</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapB.summary.edgeMeters} m</td>
                            <td className="py-1.5">{renderDelta(snapA.summary.edgeMeters, snapB.summary.edgeMeters, 'm')}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5">تعداد یراق</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapA.summary.hardwareCount}</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapB.summary.hardwareCount}</td>
                            <td className="py-1.5">{renderDelta(snapA.summary.hardwareCount, snapB.summary.hardwareCount)}</td>
                          </tr>
                          <tr>
                            <td className="py-1.5">تعداد یونیت</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapA.summary.unitCount}</td>
                            <td className="font-mono-tech py-1.5" dir="ltr">{snapB.summary.unitCount}</td>
                            <td className="py-1.5">{renderDelta(snapA.summary.unitCount, snapB.summary.unitCount)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
