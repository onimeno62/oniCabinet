import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { HARDWARE_BRAND_TIERS, type HardwareBrandTierId } from '../core';
import type { EdgeBand, HardwareItem, Material } from '../core/model/types';
import { normalizeDigits } from '../i18n/format';
import type { Messages } from '../i18n/messages';

interface MaterialsModalProps {
  materials: Material[];
  edgeBands: EdgeBand[];
  hardwareCatalog: HardwareItem[];
  hardwareBrandTier?: HardwareBrandTierId | 'custom';
  onApplyHardwareBrandTier?: (tierId: HardwareBrandTierId) => void;
  onUpdateMaterial: (m: Material) => void;
  onUpdateEdgeBand: (eb: EdgeBand) => void;
  onUpdateHardware: (hw: HardwareItem) => void;
  onClose: () => void;
  t: Messages;
}

export function MaterialsModal({
  materials,
  edgeBands,
  hardwareCatalog,
  hardwareBrandTier,
  onApplyHardwareBrandTier,
  onUpdateMaterial,
  onUpdateEdgeBand,
  onUpdateHardware,
  onClose,
  t,
}: MaterialsModalProps) {
  const [tab, setTab] = useState<'sheets' | 'edges' | 'hardware'>('sheets');

  const addSheet = () => {
    const newMat: Material = {
      id: `mat-custom-${Date.now()}`,
      code: `MDF-${materials.length + 1}`,
      name: { fa: 'ورق جدید سفارشی', en: 'Custom Sheet' },
      thickness: 16,
      sheetLength: 2800,
      sheetWidth: 1220,
      pricePerSheet: 3000000,
      color: '#C8C2B8',
      finish: 'matte',
      grain: false,
    };
    onUpdateMaterial(newMat);
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-[6px] border"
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
          <h2 className="text-sm font-semibold">{t.materials}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--bg-hover)]">
            <X size={16} />
          </button>
        </div>

        <div className="flex items-center justify-between border-b px-4 py-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex gap-1">
            {(
              [
                { id: 'sheets', label: 'ورق‌ها' },
                { id: 'edges', label: 'نوار لبه‌چسب' },
                { id: 'hardware', label: 'یراق‌آلات' },
              ] as const
            ).map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTab(tb.id)}
                className="rounded-[4px] px-3 py-1 text-xs font-medium"
                style={
                  tab === tb.id
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                    : { backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }
                }
              >
                {tb.label}
              </button>
            ))}
          </div>
          {tab === 'sheets' && (
            <button
              type="button"
              onClick={addSheet}
              className="flex items-center gap-1 rounded-[4px] border px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-panel)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Plus size={13} />
              <span>افزودن ورق</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-auto p-4">
          {tab === 'sheets' && (
            <table className="w-full border-collapse text-xs">
              <thead style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}>
                <tr>
                  <th className="px-2 py-1.5 text-start">رنگ</th>
                  <th className="px-2 py-1.5 text-start">نام ورق</th>
                  <th className="px-2 py-1.5 text-end">ضخامت</th>
                  <th className="px-2 py-1.5 text-end">طول ورق</th>
                  <th className="px-2 py-1.5 text-end">عرض ورق</th>
                  <th className="px-2 py-1.5 text-center">الیاف</th>
                  <th className="px-2 py-1.5 text-end">قیمت ورق (تومان)</th>
                </tr>
              </thead>
              <tbody>
                {materials.map((m) => (
                  <tr key={m.id} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="px-2 py-1.5">
                      <input
                        type="color"
                        value={m.color}
                        onChange={(e) => onUpdateMaterial({ ...m, color: e.target.value })}
                        className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={m.name.fa}
                        onChange={(e) =>
                          onUpdateMaterial({ ...m, name: { ...m.name, fa: e.target.value } })
                        }
                        className="w-48 rounded-[3px] border px-1.5 py-1 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-end">
                      <input
                        type="text"
                        dir="ltr"
                        value={m.thickness}
                        onChange={(e) => {
                          const n = Number(normalizeDigits(e.target.value));
                          if (n > 0) onUpdateMaterial({ ...m, thickness: n });
                        }}
                        className="font-mono-tech w-14 rounded-[3px] border px-1.5 py-1 text-end text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-end">
                      <input
                        type="text"
                        dir="ltr"
                        value={m.sheetLength}
                        onChange={(e) => {
                          const n = Number(normalizeDigits(e.target.value));
                          if (n > 100) onUpdateMaterial({ ...m, sheetLength: n });
                        }}
                        className="font-mono-tech w-18 rounded-[3px] border px-1.5 py-1 text-end text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-end">
                      <input
                        type="text"
                        dir="ltr"
                        value={m.sheetWidth}
                        onChange={(e) => {
                          const n = Number(normalizeDigits(e.target.value));
                          if (n > 100) onUpdateMaterial({ ...m, sheetWidth: n });
                        }}
                        className="font-mono-tech w-18 rounded-[3px] border px-1.5 py-1 text-end text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={m.grain}
                        onChange={(e) => onUpdateMaterial({ ...m, grain: e.target.checked })}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-end">
                      <input
                        type="text"
                        dir="ltr"
                        value={m.pricePerSheet}
                        onChange={(e) => {
                          const n = Number(normalizeDigits(e.target.value));
                          if (Number.isFinite(n) && n >= 0) onUpdateMaterial({ ...m, pricePerSheet: n });
                        }}
                        className="font-mono-tech w-28 rounded-[3px] border px-1.5 py-1 text-end text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'edges' && (
            <table className="w-full border-collapse text-xs">
              <thead style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}>
                <tr>
                  <th className="px-2 py-1.5 text-start">کد</th>
                  <th className="px-2 py-1.5 text-start">نام نوار</th>
                  <th className="px-2 py-1.5 text-end">ضخامت (mm)</th>
                  <th className="px-2 py-1.5 text-end">قیمت هر متر (تومان)</th>
                </tr>
              </thead>
              <tbody>
                {edgeBands.map((eb) => (
                  <tr key={eb.id} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="font-mono-tech px-2 py-1.5" dir="ltr">{eb.code}</td>
                    <td className="px-2 py-1.5">{eb.name.fa}</td>
                    <td className="px-2 py-1.5 text-end">
                      <input
                        type="text"
                        dir="ltr"
                        value={eb.thickness}
                        onChange={(e) => {
                          const n = Number(normalizeDigits(e.target.value));
                          if (Number.isFinite(n) && n >= 0) onUpdateEdgeBand({ ...eb, thickness: n });
                        }}
                        className="font-mono-tech w-16 rounded-[3px] border px-1.5 py-1 text-end text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-end">
                      <input
                        type="text"
                        dir="ltr"
                        value={eb.pricePerMeter}
                        onChange={(e) => {
                          const n = Number(normalizeDigits(e.target.value));
                          if (Number.isFinite(n) && n >= 0) onUpdateEdgeBand({ ...eb, pricePerMeter: n });
                        }}
                        className="font-mono-tech w-28 rounded-[3px] border px-1.5 py-1 text-end text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'hardware' && (
            <div className="flex flex-col gap-3">
              {onApplyHardwareBrandTier && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border p-2.5"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    اعمال سریع پکیج برند یراق‌آلات:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {HARDWARE_BRAND_TIERS.map((tier) => {
                      const active = hardwareBrandTier === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => onApplyHardwareBrandTier(tier.id)}
                          className="flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors"
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--accent)',
                                  borderColor: 'var(--accent)',
                                  color: 'var(--accent-text)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-primary)',
                                }
                          }
                        >
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: active ? 'var(--accent-text)' : tier.accentColor }}
                          />
                          <span>{tier.name.fa}</span>
                        </button>
                      );
                    })}
                    {hardwareBrandTier === 'custom' && (
                      <span
                        className="rounded-[4px] border px-2 py-1 text-[11px]"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        سفارشی
                      </span>
                    )}
                  </div>
                </div>
              )}
              <table className="w-full border-collapse text-xs">
              <thead style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}>
                <tr>
                  <th className="px-2 py-1.5 text-start">کد</th>
                  <th className="px-2 py-1.5 text-start">شرح یراق</th>
                  <th className="px-2 py-1.5 text-center">واحد</th>
                  <th className="px-2 py-1.5 text-end">قیمت واحد (تومان)</th>
                </tr>
              </thead>
              <tbody>
                {hardwareCatalog.map((hw) => (
                  <tr key={hw.id} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="font-mono-tech px-2 py-1.5" dir="ltr">{hw.code}</td>
                    <td className="px-2 py-1.5">{hw.name.fa}</td>
                    <td className="px-2 py-1.5 text-center">{hw.unit.fa}</td>
                    <td className="px-2 py-1.5 text-end">
                      <input
                        type="text"
                        dir="ltr"
                        value={hw.price}
                        onChange={(e) => {
                          const n = Number(normalizeDigits(e.target.value));
                          if (Number.isFinite(n) && n >= 0) onUpdateHardware({ ...hw, price: n });
                        }}
                        className="font-mono-tech w-28 rounded-[3px] border px-1.5 py-1 text-end text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </div>

        <div
          className="flex justify-end border-t px-4 py-2.5"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-[4px] px-4 py-1.5 text-xs font-medium"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
