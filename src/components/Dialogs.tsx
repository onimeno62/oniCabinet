import { X } from 'lucide-react';
import type { StarterProjectKind } from '../core';
import type { Messages } from '../i18n/messages';

export function NewProjectModal({
  onSelectStarter,
  onClose,
  t,
}: {
  onSelectStarter: (kind: StarterProjectKind) => void;
  onClose: () => void;
  t: Messages;
}) {
  const options: Array<{ kind: StarterProjectKind; title: string; desc: string }> = [
    { kind: 'kitchen-l', title: 'آشپزخانه L شکل', desc: '۹ یونیت زمینی، دیواری و ایستاده آماده ویرایش' },
    { kind: 'kitchen-linear', title: 'آشپزخانه خطی', desc: '۶ یونیت استاندارد روی یک دیوار ۳ متری' },
    { kind: 'wardrobe-wall', title: 'کمد دیواری اتاق خواب', desc: 'کمد ریلی و کمد لولایی تمام‌قد' },
    { kind: 'empty', title: 'شروع از اتاق خالی', desc: 'اتاق ۴×۳ متر بدون یونیت برای طراحی از صفر' },
  ];

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="w-full max-w-lg rounded-[6px] border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
      >
        <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}>
          <h2 className="text-sm font-semibold">{t.newProject}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--bg-hover)]">
            <X size={16} />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2">
          {options.map((opt) => (
            <button
              key={opt.kind}
              type="button"
              onClick={() => {
                onSelectStarter(opt.kind);
                onClose();
              }}
              className="flex flex-col items-start gap-1 rounded-[5px] border p-3 text-start transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <span className="text-xs font-semibold">{opt.title}</span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {opt.desc}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ShortcutsModal({ onClose, t }: { onClose: () => void; t: Messages }) {
  const list = [
    { key: '1 / 2 / 3', desc: 'تغییر حالت پلان / ۳بعدی / نما' },
    { key: 'Ctrl + Z', desc: 'واگرد (Undo)' },
    { key: 'Ctrl + Y', desc: 'ازنو (Redo)' },
    { key: 'Delete', desc: 'حذف یونیت یا دیوار انتخاب‌شده' },
    { key: 'Escape', desc: 'بستن پنجره / لغو انتخاب' },
    { key: '?', desc: 'نمایش راهنمای میانبرها' },
  ];

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="w-full max-w-sm rounded-[6px] border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
      >
        <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}>
          <h2 className="text-sm font-semibold">{t.shortcuts}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--bg-hover)]">
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-col gap-2 p-4 text-xs">
          {list.map((row) => (
            <div key={row.key} className="flex items-center justify-between border-b pb-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <span>{row.desc}</span>
              <kbd
                dir="ltr"
                className="font-mono-tech rounded-[3px] border px-1.5 py-0.5 text-[10px]"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-panel)' }}
              >
                {row.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
