import { useMemo, useState } from 'react';
import { Check, Layers, Sparkles, Wand2, X } from 'lucide-react';
import {
  BULK_TARGET_GROUPS,
  HARDWARE_BRAND_TIERS,
  matchesBulkGroup,
  MATERIAL_THEME_PRESETS,
  type BulkEditOptions,
  type BulkEditPatch,
  type BulkScope,
  type BulkTargetGroup,
  type ConstructionProfile,
  type DoorProfileStyle,
  type Material,
  type Room,
  type UnitTemplate,
} from '../core';
import { formatNum, normalizeDigits } from '../i18n/format';

interface ThemesAndBulkModalProps {
  rooms: Room[];
  activeRoomId: string;
  templates: UnitTemplate[];
  profiles: ConstructionProfile[];
  materials: Material[];
  persianDigits: boolean;
  locale: 'fa' | 'en';
  initialTab?: 'themes' | 'bulk';
  onApplyTheme: (
    themeId: string,
    options: { scope: BulkScope; includeDoorProfile: boolean; includeHardwareTier: boolean }
  ) => void;
  onApplyBulkEdit: (
    patch: BulkEditPatch,
    options: Omit<BulkEditOptions, 'roomId'>
  ) => number;
  onClose: () => void;
}

const DOOR_STYLE_LABELS: Record<DoorProfileStyle, { fa: string; en: string }> = {
  flat: { fa: 'ساده مدرن', en: 'Modern Flat' },
  shaker: { fa: 'شیکر / CNC', en: 'Shaker CNC' },
  'glass-alu': { fa: 'ویترین شیشه‌ای', en: 'Glass Vitrine' },
  gola: { fa: 'دستگیره مخفی (گولا)', en: 'Gola Channel' },
  'push-to-open': { fa: 'فشاری مگنتی', en: 'Push-to-Open' },
};

export function ThemesAndBulkModal({
  rooms,
  activeRoomId,
  templates,
  profiles,
  materials,
  persianDigits,
  locale,
  initialTab = 'themes',
  onApplyTheme,
  onApplyBulkEdit,
  onClose,
}: ThemesAndBulkModalProps) {
  const [tab, setTab] = useState<'themes' | 'bulk'>(initialTab);
  const [scope, setScope] = useState<BulkScope>('room');
  const [includeDoorProfile, setIncludeDoorProfile] = useState(true);
  const [includeHardwareTier, setIncludeHardwareTier] = useState(false);
  const [lastAppliedMsg, setLastAppliedMsg] = useState<string | null>(null);

  // Bulk edit states
  const [group, setGroup] = useState<BulkTargetGroup>('all');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [bodyMat, setBodyMat] = useState('');
  const [frontMat, setFrontMat] = useState('');
  const [shelfMat, setShelfMat] = useState('');
  const [backMat, setBackMat] = useState('');
  const [counterMat, setCounterMat] = useState('');
  const [doorProfile, setDoorProfile] = useState<'' | DoorProfileStyle>('');
  const [profileId, setProfileId] = useState('');
  const [depthDraft, setDepthDraft] = useState('');
  const [plinthDraft, setPlinthDraft] = useState('');

  const sheetMaterials = useMemo(
    () => materials.filter((m) => !m.isBackPanel && !m.isCountertop),
    [materials]
  );
  const backMaterials = useMemo(
    () => materials.filter((m) => m.isBackPanel || m.thickness <= 6),
    [materials]
  );
  const counterMaterials = useMemo(
    () => materials.filter((m) => m.isCountertop || m.thickness >= 25),
    [materials]
  );

  const tplMap = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);

  const scopeRooms = useMemo(
    () => (scope === 'project' ? rooms : rooms.filter((r) => r.id === activeRoomId)),
    [rooms, scope, activeRoomId]
  );

  const scopeUnitCount = useMemo(
    () => scopeRooms.reduce((sum, r) => sum + r.placements.length, 0),
    [scopeRooms]
  );

  const matchingUnits = useMemo(() => {
    const list: Array<{
      id: string;
      code: string;
      name: string;
      roomName: string;
      category: string;
      frontColor: string;
    }> = [];
    for (const r of scopeRooms) {
      for (const pl of r.placements) {
        const tpl = tplMap.get(pl.unit.templateId);
        if (!matchesBulkGroup(tpl, group)) continue;
        const frontMatId = pl.unit.materialMap.front ?? pl.unit.materialMap.body;
        const fMat = materials.find((m) => m.id === frontMatId);
        list.push({
          id: pl.id,
          code: pl.unit.code,
          name: pl.unit.name,
          roomName: r.name,
          category: tpl?.category ?? 'custom',
          frontColor: fMat?.color ?? '#E2E8F0',
        });
      }
    }
    return list;
  }, [scopeRooms, tplMap, group, materials]);

  const activeTargetIds = useMemo(
    () => matchingUnits.filter((u) => !excludedIds.has(u.id)).map((u) => u.id),
    [matchingUnits, excludedIds]
  );

  const hasBulkPatch = useMemo(() => {
    const d = depthDraft.trim() ? Number(normalizeDigits(depthDraft)) : NaN;
    const pl = plinthDraft.trim() ? Number(normalizeDigits(plinthDraft)) : NaN;
    return Boolean(
      bodyMat ||
        frontMat ||
        shelfMat ||
        backMat ||
        counterMat ||
        doorProfile ||
        profileId ||
        (Number.isFinite(d) && d >= 150) ||
        (Number.isFinite(pl) && pl >= 0)
    );
  }, [bodyMat, frontMat, shelfMat, backMat, counterMat, doorProfile, profileId, depthDraft, plinthDraft]);

  const handleApplyThemeClick = (themeId: string) => {
    const theme = MATERIAL_THEME_PRESETS.find((t) => t.id === themeId);
    onApplyTheme(themeId, { scope, includeDoorProfile, includeHardwareTier });
    if (theme) {
      setLastAppliedMsg(
        locale === 'fa'
          ? `تم «${theme.name.fa}» روی ${formatNum(scopeUnitCount, { persian: persianDigits, separator: false })} یونیت اعمال شد (برای بازگشت Ctrl+Z).`
          : `Applied "${theme.name.en}" to ${scopeUnitCount} units (Ctrl+Z to undo).`
      );
    }
  };

  const handleApplyBulkClick = () => {
    if (activeTargetIds.length === 0 || !hasBulkPatch) return;
    const parsedDepth = depthDraft.trim() ? Number(normalizeDigits(depthDraft)) : NaN;
    const parsedPlinth = plinthDraft.trim() ? Number(normalizeDigits(plinthDraft)) : NaN;
    const patch: BulkEditPatch = {
      ...(bodyMat ? { bodyMaterialId: bodyMat } : {}),
      ...(frontMat ? { frontMaterialId: frontMat } : {}),
      ...(shelfMat ? { shelfMaterialId: shelfMat } : {}),
      ...(backMat ? { backMaterialId: backMat } : {}),
      ...(counterMat ? { countertopMaterialId: counterMat } : {}),
      ...(doorProfile ? { doorProfile } : {}),
      ...(profileId ? { profileId } : {}),
      ...(Number.isFinite(parsedDepth) && parsedDepth >= 150 ? { depth: parsedDepth } : {}),
      ...(Number.isFinite(parsedPlinth) && parsedPlinth >= 0 ? { plinthHeight: parsedPlinth } : {}),
    };
    const count = onApplyBulkEdit(patch, {
      scope,
      group,
      selectedIds: activeTargetIds,
    });
    setLastAppliedMsg(
      locale === 'fa'
        ? `تغییرات گروهی روی ${formatNum(count, { persian: persianDigits, separator: false })} یونیت اعمال شد (برای بازگشت Ctrl+Z).`
        : `Updated ${count} units in bulk (Ctrl+Z to undo).`
    );
  };

  const toggleUnitId = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resetBulkFields = () => {
    setBodyMat('');
    setFrontMat('');
    setShelfMat('');
    setBackMat('');
    setCounterMat('');
    setDoorProfile('');
    setProfileId('');
    setDepthDraft('');
    setPlinthDraft('');
    setExcludedIds(new Set());
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[6px] border shadow-xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
        >
          <div className="flex items-center gap-2">
            <Wand2 size={16} style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold">
              {locale === 'fa' ? 'تم‌های متریال و ویرایش گروهی' : 'Material Themes & Bulk Edit'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:bg-[var(--bg-hover)]"
            aria-label={locale === 'fa' ? 'بستن' : 'Close'}
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs + Scope */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => {
                setTab('themes');
                setLastAppliedMsg(null);
              }}
              className="flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors"
              style={
                tab === 'themes'
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                  : { backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }
              }
            >
              <Sparkles size={13} />
              <span>{locale === 'fa' ? 'تم‌های آماده یک‌کلیکه' : 'One-Click Themes'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('bulk');
                setLastAppliedMsg(null);
              }}
              className="flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors"
              style={
                tab === 'bulk'
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                  : { backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }
              }
            >
              <Layers size={13} />
              <span>{locale === 'fa' ? 'ویرایش گروهی یونیت‌ها' : 'Bulk Unit Edit'}</span>
            </button>
          </div>

          <div
            className="flex items-center gap-1 rounded-[4px] border p-0.5 text-[11px]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => {
                setScope('room');
                setExcludedIds(new Set());
              }}
              className="rounded-[3px] px-2.5 py-1 font-medium transition-colors"
              style={
                scope === 'room'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              {locale === 'fa' ? 'این فضا' : 'This Room'}
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('project');
                setExcludedIds(new Set());
              }}
              className="rounded-[3px] px-2.5 py-1 font-medium transition-colors"
              style={
                scope === 'project'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              {locale === 'fa'
                ? `کل پروژه (${formatNum(rooms.length, { persian: persianDigits, separator: false })} فضا)`
                : `Whole Project (${rooms.length})`}
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {lastAppliedMsg && (
          <div
            className="flex items-center gap-2 border-b px-4 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
          >
            <Check size={14} />
            <span>{lastAppliedMsg}</span>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'themes' && (
            <div className="flex flex-col gap-4">
              <div
                className="flex flex-wrap items-center gap-4 rounded-[4px] border px-3 py-2 text-xs"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
              >
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeDoorProfile}
                    onChange={(e) => setIncludeDoorProfile(e.target.checked)}
                  />
                  <span>
                    {locale === 'fa' ? 'تغییر همزمان سبک درب و دستگیره' : 'Also update door profile style'}
                  </span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeHardwareTier}
                    onChange={(e) => setIncludeHardwareTier(e.target.checked)}
                  />
                  <span>
                    {locale === 'fa'
                      ? 'اعمال پکیج یراق‌آلات پیشنهادی تم'
                      : 'Also apply suggested hardware tier'}
                  </span>
                </label>
                <span className="ms-auto font-mono-tech text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {locale === 'fa'
                    ? `${formatNum(scopeUnitCount, { persian: persianDigits, separator: false })} یونیت هدف`
                    : `${scopeUnitCount} target units`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {MATERIAL_THEME_PRESETS.map((theme) => {
                  const tierMeta = HARDWARE_BRAND_TIERS.find((t) => t.id === theme.suggestedHardwareTier);
                  return (
                    <div
                      key={theme.id}
                      className="flex flex-col overflow-hidden rounded-[5px] border transition-colors hover:border-[var(--accent)]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {/* Visual Cabinet Swatch Preview */}
                      <div
                        className="relative flex h-28 flex-col justify-between p-2.5"
                        style={{ backgroundColor: 'var(--bg-panel)' }}
                      >
                        {/* Upper doors */}
                        <div className="flex h-10 gap-1.5 px-3">
                          {[0, 1, 2].map((i) => (
                            <div
                              key={i}
                              className="flex-1 rounded-[2px] border border-black/15 shadow-xs"
                              style={{ backgroundColor: theme.preview.wallColor }}
                            >
                              {theme.doorProfile === 'shaker' && (
                                <div className="m-1 h-[calc(100%-8px)] rounded-[1px] border border-black/15" />
                              )}
                            </div>
                          ))}
                        </div>
                        {/* Countertop strip */}
                        <div
                          className="mx-1 h-2.5 rounded-[1px] border border-black/15"
                          style={{ backgroundColor: theme.preview.counterColor }}
                        />
                        {/* Base doors */}
                        <div className="flex h-10 gap-1.5 px-1">
                          {[0, 1, 2].map((i) => (
                            <div
                              key={i}
                              className="relative flex-1 rounded-[2px] border border-black/15 shadow-xs"
                              style={{ backgroundColor: theme.preview.baseColor }}
                            >
                              {theme.doorProfile === 'gola' && (
                                <div className="h-1 w-full bg-black/30" />
                              )}
                              {theme.doorProfile === 'shaker' && (
                                <div className="m-1 h-[calc(100%-8px)] rounded-[1px] border border-black/20" />
                              )}
                            </div>
                          ))}
                        </div>
                        <span
                          className="absolute start-2 top-2 rounded-[3px] border px-1.5 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {theme.styleTag[locale]}
                        </span>
                      </div>

                      {/* Details */}
                      <div className="flex flex-1 flex-col gap-2 p-3">
                        <div className="text-xs font-semibold">{theme.name[locale]}</div>
                        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {theme.description[locale]}
                        </p>

                        <div
                          className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2 text-[10px]"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        >
                          <span>
                            {locale === 'fa' ? 'سبک درب: ' : 'Door: '}
                            <strong style={{ color: 'var(--text-primary)' }}>
                              {DOOR_STYLE_LABELS[theme.doorProfile][locale]}
                            </strong>
                          </span>
                          {tierMeta && (
                            <span>
                              {locale === 'fa' ? 'یراق: ' : 'HW: '}
                              <strong style={{ color: 'var(--text-primary)' }}>
                                {tierMeta.name[locale]}
                              </strong>
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleApplyThemeClick(theme.id)}
                          disabled={scopeUnitCount === 0}
                          className="mt-1 w-full rounded-[4px] px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
                          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                        >
                          {locale === 'fa' ? 'اعمال این تم' : 'Apply Theme'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'bulk' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Target selector */}
              <div className="flex flex-col gap-3 lg:col-span-5">
                <div className="flex flex-wrap gap-1.5">
                  {BULK_TARGET_GROUPS.map((g) => {
                    const active = group === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          setGroup(g.id);
                          setExcludedIds(new Set());
                        }}
                        className="rounded-[4px] border px-2.5 py-1 text-[11px] font-medium transition-colors"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                borderColor: 'var(--accent)',
                                color: 'var(--accent)',
                              }
                            : {
                                backgroundColor: 'var(--bg-panel)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {g.label[locale]}
                      </button>
                    );
                  })}
                </div>

                <div
                  className="flex flex-col overflow-hidden rounded-[5px] border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="flex items-center justify-between border-b px-3 py-2 text-[11px] font-medium"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
                  >
                    <span>
                      {locale === 'fa'
                        ? `یونیت‌های هدف (${formatNum(activeTargetIds.length, { persian: persianDigits, separator: false })} از ${formatNum(matchingUnits.length, { persian: persianDigits, separator: false })})`
                        : `Target Units (${activeTargetIds.length}/${matchingUnits.length})`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExcludedIds(
                          excludedIds.size > 0 ? new Set() : new Set(matchingUnits.map((u) => u.id))
                        )
                      }
                      className="text-[10px] underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      {excludedIds.size > 0
                        ? locale === 'fa'
                          ? 'انتخاب همه'
                          : 'Select All'
                        : locale === 'fa'
                          ? 'لغو همه'
                          : 'Clear All'}
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {matchingUnits.length === 0 ? (
                      <div className="p-4 text-center text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa'
                          ? 'هیچ یونیتی در این دسته وجود ندارد.'
                          : 'No units match this group.'}
                      </div>
                    ) : (
                      matchingUnits.map((u) => {
                        const checked = !excludedIds.has(u.id);
                        return (
                          <label
                            key={u.id}
                            className="flex cursor-pointer items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--bg-panel)]"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleUnitId(u.id)}
                            />
                            <span
                              className="h-3 w-3 shrink-0 rounded-[2px] border border-black/20"
                              style={{ backgroundColor: u.frontColor }}
                            />
                            <span className="font-mono-tech text-[11px] font-semibold" dir="ltr">
                              {u.code}
                            </span>
                            <span className="truncate">{u.name}</span>
                            {scope === 'project' && (
                              <span
                                className="ms-auto shrink-0 rounded-[3px] px-1.5 py-0.5 text-[10px]"
                                style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                              >
                                {u.roomName}
                              </span>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Bulk fields */}
              <div className="flex flex-col gap-3 lg:col-span-7">
                <div
                  className="rounded-[5px] border p-3"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <h4 className="text-xs font-semibold">
                      {locale === 'fa'
                        ? 'فیلدهای قابل تغییر (گزینه‌های خالی بدون تغییر می‌مانند)'
                        : 'Fields to Update (blank fields stay unchanged)'}
                    </h4>
                    <button
                      type="button"
                      onClick={resetBulkFields}
                      className="text-[11px] underline"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {locale === 'fa' ? 'پاک کردن فرم' : 'Reset'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'متریال بدنه' : 'Body Material'}
                      </span>
                      <select
                        value={bodyMat}
                        onChange={(e) => setBodyMat(e.target.value)}
                        className="rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="">{locale === 'fa' ? '— بدون تغییر —' : '— No change —'}</option>
                        {sheetMaterials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name[locale]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'متریال درب / نما' : 'Front / Door Material'}
                      </span>
                      <select
                        value={frontMat}
                        onChange={(e) => setFrontMat(e.target.value)}
                        className="rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="">{locale === 'fa' ? '— بدون تغییر —' : '— No change —'}</option>
                        {sheetMaterials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name[locale]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'متریال طبقات' : 'Shelf Material'}
                      </span>
                      <select
                        value={shelfMat}
                        onChange={(e) => setShelfMat(e.target.value)}
                        className="rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="">{locale === 'fa' ? '— بدون تغییر —' : '— No change —'}</option>
                        {sheetMaterials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name[locale]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'متریال پشت‌بند (HDF)' : 'Back Panel (HDF)'}
                      </span>
                      <select
                        value={backMat}
                        onChange={(e) => setBackMat(e.target.value)}
                        className="rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="">{locale === 'fa' ? '— بدون تغییر —' : '— No change —'}</option>
                        {backMaterials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name[locale]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'صفحه رویه (کانترتاپ)' : 'Countertop'}
                      </span>
                      <select
                        value={counterMat}
                        onChange={(e) => setCounterMat(e.target.value)}
                        className="rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="">{locale === 'fa' ? '— بدون تغییر —' : '— No change —'}</option>
                        {counterMaterials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name[locale]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'سبک درب و دستگیره' : 'Door Profile Style'}
                      </span>
                      <select
                        value={doorProfile}
                        onChange={(e) => setDoorProfile(e.target.value as '' | DoorProfileStyle)}
                        className="rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="">{locale === 'fa' ? '— بدون تغییر —' : '— No change —'}</option>
                        {(Object.keys(DOOR_STYLE_LABELS) as DoorProfileStyle[]).map((k) => (
                          <option key={k} value={k}>
                            {DOOR_STYLE_LABELS[k][locale]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 text-[11px] sm:col-span-2">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'پروفیل ساختاری (سیستم تولید)' : 'Construction Profile'}
                      </span>
                      <select
                        value={profileId}
                        onChange={(e) => setProfileId(e.target.value)}
                        className="rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="">{locale === 'fa' ? '— بدون تغییر —' : '— No change —'}</option>
                        {profiles.map((pr) => (
                          <option key={pr.id} value={pr.id}>
                            {pr.name[locale]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'عمق جدید (mm - اختیاری)' : 'Depth (mm - optional)'}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        placeholder={locale === 'fa' ? 'مثلاً 580' : 'e.g. 580'}
                        value={depthDraft}
                        onChange={(e) => setDepthDraft(e.target.value)}
                        className="font-mono-tech rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </label>

                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'ارتفاع پایه/پاخور (mm - اختیاری)' : 'Plinth Height (mm - optional)'}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        placeholder={locale === 'fa' ? 'مثلاً 100' : 'e.g. 100'}
                        value={plinthDraft}
                        onChange={(e) => setPlinthDraft(e.target.value)}
                        className="font-mono-tech rounded-[4px] border px-2 py-1.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleApplyBulkClick}
                    disabled={!hasBulkPatch || activeTargetIds.length === 0}
                    className="rounded-[4px] px-4 py-2 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                  >
                    {locale === 'fa'
                      ? `اعمال تغییرات روی ${formatNum(activeTargetIds.length, { persian: persianDigits, separator: false })} یونیت`
                      : `Apply to ${activeTargetIds.length} Units`}
                  </button>
                </div>
              </div>
            </div>
          )}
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
