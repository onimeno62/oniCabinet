import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Locale, Room, StarterProjectKind } from '../core';
import type { ReportScope } from '../store/useProjectStore';
import { formatNum } from '../i18n/format';

interface RoomBarProps {
  rooms: Room[];
  activeRoomId: string;
  reportScope: ReportScope;
  persianDigits: boolean;
  locale: Locale;
  onSwitchRoom: (roomId: string) => void;
  onAddRoom: (preset: StarterProjectKind, name?: string) => void;
  onDuplicateRoom: (roomId: string) => void;
  onRenameRoom: (roomId: string, name: string) => void;
  onDeleteRoom: (roomId: string) => void;
  onChangeReportScope: (scope: ReportScope) => void;
}

const PRESETS: { id: StarterProjectKind; labelFa: string; labelEn: string }[] = [
  { id: 'empty', labelFa: 'فضای خالی جدید', labelEn: 'Empty Space' },
  { id: 'kitchen-l', labelFa: 'آشپزخانه L شکل', labelEn: 'L-Shaped Kitchen' },
  { id: 'kitchen-linear', labelFa: 'آشپزخانه خطی', labelEn: 'Linear Kitchen' },
  { id: 'wardrobe-wall', labelFa: 'اتاق خواب (کمد دیواری)', labelEn: 'Bedroom Wardrobe' },
];

export function RoomBar({
  rooms,
  activeRoomId,
  reportScope,
  persianDigits,
  locale,
  onSwitchRoom,
  onAddRoom,
  onDuplicateRoom,
  onRenameRoom,
  onDeleteRoom,
  onChangeReportScope,
}: RoomBarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId) inputRef.current?.focus();
  }, [editingId]);

  useEffect(() => {
    if (!addOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setAddOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [addOpen]);

  const totalUnits = rooms.reduce((sum, r) => sum + r.placements.length, 0);

  const commitRename = () => {
    if (editingId && editDraft.trim()) {
      onRenameRoom(editingId, editDraft.trim());
    }
    setEditingId(null);
  };

  return (
    <div
      className="no-print relative flex h-8 shrink-0 items-center justify-between gap-2 border-b px-2.5 text-[11px]"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-secondary)',
      }}
    >
      {/* Left/Start: Room tabs + Add button */}
      <div className="flex min-w-0 items-center gap-1">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
          {rooms.map((r) => {
            const active = r.id === activeRoomId;
            const isEditing = editingId === r.id;
            return (
              <div
                key={r.id}
                className="group flex shrink-0 items-center gap-1 rounded-t-[4px] border border-b-0 px-2 py-0.5 transition-colors"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--accent)',
                        boxShadow: 'inset 0 -2px 0 var(--accent)',
                      }
                    : {
                        backgroundColor: 'transparent',
                        borderColor: 'transparent',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                {isEditing ? (
                  <div className="flex items-center gap-0.5">
                    <input
                      ref={inputRef}
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        else if (e.key === 'Escape') setEditingId(null);
                      }}
                      onBlur={commitRename}
                      className="w-28 rounded-[3px] border px-1 py-0 text-[11px]"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--accent)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        commitRename();
                      }}
                      className="p-0.5"
                      title={locale === 'fa' ? 'تایید' : 'Save'}
                    >
                      <Check size={10} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSwitchRoom(r.id)}
                    onDoubleClick={() => {
                      setEditingId(r.id);
                      setEditDraft(r.name);
                    }}
                    className="flex items-center gap-1.5 whitespace-nowrap py-0.5 font-medium"
                    title={locale === 'fa' ? 'برای تغییر نام دوبار کلیک کنید' : 'Double-click to rename'}
                  >
                    <span>{r.name}</span>
                    <span
                      className="font-mono-tech rounded-[3px] px-1 text-[9px] opacity-80"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: active ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {formatNum(r.placements.length, { persian: persianDigits, separator: false })}
                    </span>
                  </button>
                )}

                {active && !isEditing && (
                  <div className="flex items-center gap-0.5 opacity-75">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(r.id);
                        setEditDraft(r.name);
                      }}
                      title={locale === 'fa' ? 'تغییر نام فضا' : 'Rename space'}
                      className="rounded-[2px] p-0.5 hover:bg-[var(--bg-panel)]"
                    >
                      <Pencil size={10} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateRoom(r.id)}
                      title={locale === 'fa' ? 'تکثیر فضا' : 'Duplicate space'}
                      className="rounded-[2px] p-0.5 hover:bg-[var(--bg-panel)]"
                    >
                      <Copy size={10} />
                    </button>
                    {rooms.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteRoom(r.id)}
                        title={locale === 'fa' ? 'حذف فضا' : 'Delete space'}
                        className="rounded-[2px] p-0.5 hover:bg-[var(--bg-panel)]"
                        style={{ color: 'var(--status-error)' }}
                      >
                        <Trash2 size={10} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add space button + popover */}
        <div className="relative shrink-0" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setAddOpen((o) => !o)}
            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border border-dashed px-2 py-0.5 text-[10px] font-medium transition-colors hover:bg-[var(--bg-surface)]"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
          >
            <Plus size={11} />
            <span>{locale === 'fa' ? 'افزودن فضا' : 'Add space'}</span>
          </button>

          {addOpen && (
            <div
              className="absolute top-full z-40 mt-1 w-56 rounded-[6px] border p-2 shadow-lg"
              style={{
                [locale === 'fa' ? 'right' : 'left']: 0,
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                <span>{locale === 'fa' ? 'افزودن فضای جدید به پروژه' : 'Add New Space'}</span>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded p-0.5 opacity-60 hover:opacity-100"
                >
                  <X size={11} />
                </button>
              </div>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={locale === 'fa' ? 'نام دلخواه (مثلاً اتاق مستر)' : 'Custom name (optional)'}
                className="mb-2 w-full rounded-[4px] border px-2 py-1 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <div className="flex flex-col gap-1">
                {PRESETS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => {
                      onAddRoom(pr.id, newName.trim() || undefined);
                      setNewName('');
                      setAddOpen(false);
                    }}
                    className="flex items-center justify-between rounded-[4px] border px-2 py-1.5 text-start text-[11px] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span>{locale === 'fa' ? pr.labelFa : pr.labelEn}</span>
                    <Plus size={11} style={{ color: 'var(--accent)' }} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right/End: Scope toggle (Active Space vs Whole Project) */}
      <div className="flex shrink-0 items-center gap-1.5">
        <Layers size={12} className="opacity-65" />
        <span className="hidden text-[10px] sm:inline" style={{ color: 'var(--text-muted)' }}>
          {locale === 'fa' ? 'گزارش و برش:' : 'Scope:'}
        </span>
        <div
          className="flex items-center gap-0.5 rounded-[4px] border p-0.5"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <button
            type="button"
            onClick={() => onChangeReportScope('room')}
            className="whitespace-nowrap rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium transition-colors"
            style={
              reportScope === 'room'
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            {locale === 'fa' ? 'این فضا' : 'This space'}
          </button>
          <button
            type="button"
            onClick={() => onChangeReportScope('project')}
            className="whitespace-nowrap rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium transition-colors"
            style={
              reportScope === 'project'
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            {locale === 'fa'
              ? `کل پروژه (${formatNum(rooms.length, { persian: persianDigits, separator: false })} · ${formatNum(totalUnits, { persian: persianDigits, separator: false })})`
              : `Project (${rooms.length} · ${totalUnits})`}
          </button>
        </div>
      </div>
    </div>
  );
}
