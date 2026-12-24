import { useRef, useState } from 'react';
import { Copy, Download, Upload, X, Check } from 'lucide-react';
import {
  ConstructionProfileSchema,
  diffProfiles,
  type ConstructionProfile,
} from '../core';
import { normalizeDigits } from '../i18n/format';
import type { Messages } from '../i18n/messages';

interface ProfileEditorModalProps {
  profiles: ConstructionProfile[];
  locale: 'fa' | 'en';
  onSaveProfile: (profile: ConstructionProfile) => void;
  onApplyToAll: (profileId: string) => void;
  onClose: () => void;
  t: Messages;
}

export function ProfileEditorModal({
  profiles,
  locale,
  onSaveProfile,
  onApplyToAll,
  onClose,
  t,
}: ProfileEditorModalProps) {
  const [selectedId, setSelectedId] = useState(profiles[0]?.id ?? '');
  const [draft, setDraft] = useState<ConstructionProfile>(() =>
    JSON.parse(JSON.stringify(profiles[0]))
  );
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const selectProfile = (p: ConstructionProfile) => {
    setSelectedId(p.id);
    setDraft(JSON.parse(JSON.stringify(p)));
    setMsg(null);
  };

  const baseProfile =
    profiles.find((p) => p.id === (draft.basedOn ?? 'iran-default')) ?? profiles[0];
  const diffs = diffProfiles(baseProfile, draft);

  const cloneEditable = () => {
    const cloned: ConstructionProfile = {
      ...JSON.parse(JSON.stringify(draft)),
      id: `custom-${Date.now()}`,
      name: {
        fa: `${draft.name.fa} (سفارشی)`,
        en: `${draft.name.en} (Custom)`,
      },
      locked: false,
      basedOn: draft.id,
      unverifiedDefaults: false,
    };
    onSaveProfile(cloned);
    selectProfile(cloned);
    setMsg(locale === 'fa' ? 'کپی جدید ساخته شد — اکنون قابل ویرایش است.' : 'Custom copy created.');
  };

  const handleSave = () => {
    if (draft.locked) {
      cloneEditable();
      return;
    }
    onSaveProfile(draft);
    setMsg(locale === 'fa' ? 'تغییرات ذخیره شد و یونیت‌ها بازتولید شدند.' : 'Saved and regenerated.');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.id}.profile.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = ConstructionProfileSchema.parse(JSON.parse(text));
      const imported: ConstructionProfile = { ...parsed, locked: false, id: `imported-${Date.now()}` };
      onSaveProfile(imported);
      selectProfile(imported);
      setMsg(locale === 'fa' ? 'پروفایل با موفقیت وارد شد.' : 'Profile imported.');
    } catch {
      setMsg(locale === 'fa' ? 'فایل JSON پروفایل معتبر نیست.' : 'Invalid profile JSON.');
    }
  };

  const numField = (label: string, val: number, onChange: (n: number) => void) => (
    <label className="flex flex-col gap-1 text-[11px]">
      <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
      <input
        type="text"
        dir="ltr"
        disabled={draft.locked}
        value={String(val)}
        onChange={(e) => {
          const n = Number(normalizeDigits(e.target.value));
          if (Number.isFinite(n) && n >= 0) onChange(n);
        }}
        className="font-mono-tech rounded-[4px] border px-2 py-1 text-xs disabled:opacity-60"
        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
      />
    </label>
  );

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[6px] border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
        >
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold">{t.profiles}</h2>
            {draft.unverifiedDefaults && (
              <span className="text-[11px]" style={{ color: 'var(--status-warning)' }}>
                · {t.unverifiedBadge}
              </span>
            )}
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--bg-hover)]">
            <X size={16} />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
          {/* Profile selector list */}
          <div
            className="flex flex-col gap-1.5 overflow-y-auto border-b p-3 md:col-span-3 md:border-b-0 md:border-l"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectProfile(p)}
                className="rounded-[4px] border p-2 text-start text-xs transition-colors"
                style={{
                  borderColor: selectedId === p.id ? 'var(--accent)' : 'var(--border-subtle)',
                  backgroundColor: selectedId === p.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                }}
              >
                <div className="font-medium">{p.name[locale]}</div>
                <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {p.thickness.body}mm · {p.backPanel.mode} · {p.locked ? 'قفل' : 'سفارشی'}
                </div>
              </button>
            ))}

            <div className="mt-2 flex flex-col gap-1.5 border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={cloneEditable}
                className="flex items-center justify-center gap-1.5 rounded-[4px] border py-1.5 text-xs font-medium hover:bg-[var(--bg-panel)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Copy size={13} />
                <span>{t.cloneProfile}</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-[4px] border py-1.5 text-xs hover:bg-[var(--bg-panel)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Upload size={13} />
                <span>{t.importJson}</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportJson(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={handleExportJson}
                className="flex items-center justify-center gap-1.5 rounded-[4px] border py-1.5 text-xs hover:bg-[var(--bg-panel)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Download size={13} />
                <span>{t.exportJson}</span>
              </button>
            </div>
          </div>

          {/* Profile fields & live diff */}
          <div className="flex flex-col gap-4 overflow-y-auto p-4 md:col-span-9">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">
                <span style={{ color: 'var(--text-secondary)' }}>نام پروفایل (فارسی)</span>
                <input
                  type="text"
                  disabled={draft.locked}
                  value={draft.name.fa}
                  onChange={(e) => setDraft({ ...draft, name: { ...draft.name, fa: e.target.value } })}
                  className="rounded-[4px] border px-2 py-1.5 text-xs disabled:opacity-60"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span style={{ color: 'var(--text-secondary)' }}>روش نصب پشت‌بند</span>
                <select
                  disabled={draft.locked}
                  value={draft.backPanel.mode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      backPanel: {
                        ...draft.backPanel,
                        mode: e.target.value as ConstructionProfile['backPanel']['mode'],
                      },
                    })
                  }
                  className="rounded-[4px] border px-2 py-1.5 text-xs disabled:opacity-60"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <option value="rebate">فرورفته / پخ‌دار (rebate)</option>
                  <option value="surface">روی بدنه / میخ‌کوب (surface)</option>
                  <option value="groove">داخل شیار (groove)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t pt-3 sm:grid-cols-5" style={{ borderColor: 'var(--border-subtle)' }}>
              {numField('ضخامت بدنه (mm)', draft.thickness.body, (v) =>
                setDraft({ ...draft, thickness: { ...draft.thickness, body: v } })
              )}
              {numField('ضخامت پشت‌بند (mm)', draft.thickness.back, (v) =>
                setDraft({ ...draft, thickness: { ...draft.thickness, back: v } })
              )}
              {numField('ضخامت درب (mm)', draft.thickness.front, (v) =>
                setDraft({ ...draft, thickness: { ...draft.thickness, front: v } })
              )}
              {numField('ضخامت طبقه (mm)', draft.thickness.shelf, (v) =>
                setDraft({ ...draft, thickness: { ...draft.thickness, shelf: v } })
              )}
              {numField('ضخامت کشو (mm)', draft.thickness.drawerBox, (v) =>
                setDraft({ ...draft, thickness: { ...draft.thickness, drawerBox: v } })
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 border-t pt-3 sm:grid-cols-4" style={{ borderColor: 'var(--border-subtle)' }}>
              {numField('ارتفاع پاخور/پایه (mm)', draft.plinth.height, (v) =>
                setDraft({ ...draft, plinth: { ...draft.plinth, height: v } })
              )}
              {numField('عقب‌نشینی پاخور (mm)', draft.plinth.setbackFront, (v) =>
                setDraft({ ...draft, plinth: { ...draft.plinth, setbackFront: v } })
              )}
              {numField('لقی طرفین طبقه (mm)', draft.shelf.gapSide, (v) =>
                setDraft({ ...draft, shelf: { ...draft.shelf, gapSide: v } })
              )}
              {numField('عقب‌نشینی طبقه (mm)', draft.shelf.setbackFront, (v) =>
                setDraft({ ...draft, shelf: { ...draft.shelf, setbackFront: v } })
              )}
              {numField('گپ بین درب‌ها (mm)', draft.fronts.gap, (v) =>
                setDraft({ ...draft, fronts: { ...draft.fronts, gap: v } })
              )}
              {numField('گپ کناری درب (mm)', draft.fronts.edgeGapSide, (v) =>
                setDraft({ ...draft, fronts: { ...draft.fronts, edgeGapSide: v } })
              )}
              {numField('خوراک اره (mm)', draft.saw.kerf, (v) =>
                setDraft({ ...draft, saw: { ...draft.saw, kerf: v } })
              )}
              {numField('ضخامت صفحه (mm)', draft.defaults.counterThickness, (v) =>
                setDraft({ ...draft, defaults: { ...draft.defaults, counterThickness: v } })
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 border-t pt-3 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={draft.locked}
                  checked={draft.edgeBanding.deductFromCut}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      edgeBanding: { ...draft.edgeBanding, deductFromCut: e.target.checked },
                    })
                  }
                />
                <span>کسر ضخامت نوار لبه‌چسب از ابعاد برش</span>
              </label>
              <label className="flex items-center gap-2">
                <span style={{ color: 'var(--text-secondary)' }}>نوع پاخور:</span>
                <select
                  disabled={draft.locked}
                  value={draft.plinth.style}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      plinth: { ...draft.plinth, style: e.target.value as 'legs' | 'panel' },
                    })
                  }
                  className="rounded-[4px] border px-2 py-1 text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <option value="legs">پایه تنظیمی</option>
                  <option value="panel">پاخور پانلی</option>
                </select>
              </label>
            </div>

            {/* Live diff table against base profile */}
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h3 className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {t.diffTitle}: {baseProfile.name[locale]}
              </h3>
              {diffs.length === 0 ? (
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {t.noDiff}
                </p>
              ) : (
                <table className="w-full border-collapse text-[11px]">
                  <thead style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}>
                    <tr>
                      <th className="px-2 py-1 text-start">قاعده</th>
                      <th className="px-2 py-1 text-end">مقدار پایه</th>
                      <th className="px-2 py-1 text-end">مقدار فعلی</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffs.map((d) => (
                      <tr key={d.path} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="px-2 py-1">{d.label[locale]}</td>
                        <td className="font-mono-tech px-2 py-1 text-end" dir="ltr" style={{ color: 'var(--text-muted)' }}>
                          {String(d.baseValue)}
                        </td>
                        <td className="font-mono-tech px-2 py-1 text-end font-semibold" dir="ltr" style={{ color: 'var(--accent)' }}>
                          {String(d.currentValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {msg && (
              <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--status-success)' }}>
                <Check size={14} />
                <span>{msg}</span>
              </div>
            )}
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
        >
          <button
            type="button"
            onClick={() => {
              onApplyToAll(draft.id);
              setMsg(locale === 'fa' ? 'پروفایل روی همه‌ی یونیت‌های پروژه اعمال شد.' : 'Applied to all units.');
            }}
            className="rounded-[4px] border px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-surface)]"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            اعمال به همه‌ی یونیت‌ها
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[4px] border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {t.close}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-[4px] px-4 py-1.5 text-xs font-medium"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              {draft.locked ? t.cloneProfile : t.save}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
