import { useMemo, useState } from 'react';
import {
  FileCode2,
  FileJson,
  FileSpreadsheet,
  ImagePlus,
  PackageCheck,
  Printer,
  ShoppingCart,
  Trash2,
  X,
  FileText,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  buildAllSheetsDxf,
  buildCsvString,
  buildExportMatrix,
  buildPlanDxf,
  buildProjectBundle,
  buildPurchaseOrder,
  buildPurchaseOrderCsv,
  buildPurchaseOrderWorkbookData,
  DEFAULT_EXPORT_PRESETS,
  type AggregatedPartRow,
  type CostBreakdown,
  type EdgeBandSummaryRow,
  type ExportMappingPreset,
  type HardwareSummaryRow,
  type NestingResult,
  type Project,
  type Room,
  type ShopProfile,
} from '../core';
import type { Messages } from '../i18n/messages';
import { formatCurrency } from '../i18n/format';

interface ExportModalProps {
  project: Project;
  activeRoom?: Room;
  aggregated: AggregatedPartRow[];
  nesting: NestingResult;
  cost: CostBreakdown;
  edgeSummary: EdgeBandSummaryRow[];
  hardwareSummary: HardwareSummaryRow[];
  customUnits?: unknown[];
  offcuts?: unknown[];
  historySnapshots?: unknown[];
  snapshots: string[];
  onRemoveSnapshot: (idx: number) => void;
  onUpdateShopProfile: (patch: Partial<ShopProfile>) => void;
  onPrintPdf: () => void;
  onUpdateSettings: (patch: Partial<Project['settings']>) => void;
  onClose: () => void;
  t: Messages;
}

export function ExportModal({
  project,
  activeRoom,
  aggregated,
  nesting,
  cost,
  edgeSummary,
  hardwareSummary,
  customUnits,
  offcuts,
  historySnapshots,
  snapshots,
  onRemoveSnapshot,
  onUpdateShopProfile,
  onPrintPdf,
  onUpdateSettings,
  onClose,
  t,
}: ExportModalProps) {
  const [preset, setPreset] = useState<ExportMappingPreset>(() =>
    JSON.parse(JSON.stringify(DEFAULT_EXPORT_PRESETS[0]))
  );
  const shop: ShopProfile = project.shopProfile ?? {
    name: '',
    phone: '',
    address: '',
    validityDays: 7,
    paymentTerms: '50% پیش‌پرداخت هنگام عقد قرارداد، 40% زمان تحویل و 10% پس از نصب.',
    warrantyNote: 'گارانتی 24 ماهه یراق‌آلات و اجرای نصب.',
  };

  const catalogs = {
    materials: project.materials,
    edgeBands: project.edgeBands,
    hardwareCatalog: project.hardwareCatalog,
  };

  const [includeAllOffcuts, setIncludeAllOffcuts] = useState(true);

  const po = useMemo(
    () => buildPurchaseOrder({ project, cost, edgeSummary, hardwareSummary }),
    [project, cost, edgeSummary, hardwareSummary]
  );

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const safeSlug = project.name.trim().replace(/\s+/g, '-') || project.id;

  const handleExportCsv = () => {
    const csv = buildCsvString(aggregated, preset, catalogs);
    triggerDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `${project.id}-cutlist.csv`
    );
  };

  const handleExportXlsx = () => {
    const wb = XLSX.utils.book_new();
    if (preset.splitByMaterial) {
      const byMat = new Map<string, AggregatedPartRow[]>();
      for (const r of aggregated) {
        const list = byMat.get(r.materialName) ?? [];
        list.push(r);
        byMat.set(r.materialName, list);
      }
      for (const [matName, rows] of byMat.entries()) {
        const { headers, data } = buildExportMatrix(rows, preset, catalogs);
        const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
        XLSX.utils.book_append_sheet(wb, ws, matName.slice(0, 28));
      }
    } else {
      const { headers, data } = buildExportMatrix(aggregated, preset, catalogs);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
      XLSX.utils.book_append_sheet(wb, ws, 'CutList');
    }
    XLSX.writeFile(wb, `${project.id}-cutlist.xlsx`);
  };

  const handleExportPoCsv = () => {
    const csv = buildPurchaseOrderCsv(po);
    triggerDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `${safeSlug}-PO.csv`
    );
  };

  const handleExportPoXlsx = () => {
    const data = buildPurchaseOrderWorkbookData(po);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data.summaryRows), 'خلاصه سفارش');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data.sheetOrderRows), 'سفارش ورق');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data.edgeOrderRows), 'نوار لبه');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data.hardwareOrderRows), 'یراق‌آلات');
    XLSX.writeFile(wb, `${safeSlug}-PO.xlsx`);
  };

  const handleExportProject = () => {
    const payload = customUnits && customUnits.length > 0 ? { ...project, customUnits } : project;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${safeSlug}.onicab`);
  };

  const handleExportCompleteBundle = () => {
    const packedOffcuts = includeAllOffcuts ? (offcuts ?? []) : [];
    const bundle = buildProjectBundle({
      project,
      customUnits: customUnits ?? [],
      offcuts: packedOffcuts,
      historySnapshots: historySnapshots ?? [],
      renderSnapshots: snapshots,
    });
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${safeSlug}-bundle.onicab`);
  };

  const handleExportPlanDxf = () => {
    const targetRoom = activeRoom ?? project.rooms[0];
    const dxf = buildPlanDxf(targetRoom, project.templates);
    triggerDownload(
      new Blob([dxf], { type: 'application/dxf;charset=utf-8' }),
      `${project.id}-${targetRoom.id}-plan.dxf`
    );
  };

  const handleExportSheetsDxf = () => {
    const dxf = buildAllSheetsDxf(nesting.sheets);
    triggerDownload(
      new Blob([dxf], { type: 'application/dxf;charset=utf-8' }),
      `${project.id}-sheets.dxf`
    );
  };

  const handleLogoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateShopProfile({ logoDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[6px] border"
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
          <h2 className="text-sm font-semibold">{t.export}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-[var(--bg-hover)]">
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto p-4 text-xs">
          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex flex-col items-center gap-1.5 rounded-[5px] border p-3 font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <FileText size={18} style={{ color: 'var(--accent)' }} />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportXlsx}
              className="flex flex-col items-center gap-1.5 rounded-[5px] border p-3 font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <FileSpreadsheet size={18} style={{ color: 'var(--status-success)' }} />
              <span>Excel (XLSX)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                window.setTimeout(onPrintPdf, 120);
              }}
              className="flex flex-col items-center gap-1.5 rounded-[5px] border p-3 font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Printer size={18} style={{ color: 'var(--text-primary)' }} />
              <span>{t.printPdf}</span>
            </button>
            <button
              type="button"
              onClick={handleExportPlanDxf}
              className="flex flex-col items-center gap-1.5 rounded-[5px] border p-3 font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <FileCode2 size={18} style={{ color: 'var(--accent)' }} />
              <span>DXF پلان (CAD)</span>
            </button>
            <button
              type="button"
              onClick={handleExportSheetsDxf}
              disabled={nesting.sheets.length === 0}
              className="flex flex-col items-center gap-1.5 rounded-[5px] border p-3 font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <FileCode2 size={18} style={{ color: 'var(--status-success)' }} />
              <span>DXF ورق‌ها (CNC)</span>
            </button>
            <button
              type="button"
              onClick={handleExportProject}
              className="flex flex-col items-center gap-1.5 rounded-[5px] border p-3 font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <FileJson size={18} style={{ color: 'var(--status-warning)' }} />
              <span>.onicab</span>
            </button>
          </div>

          {/* Supplier PO & Complete Single-File Bundle */}
          <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                <ShoppingCart size={13} style={{ color: 'var(--accent)' }} />
                سفارش خرید تامین‌کننده (PO) و بسته کامل پروژه
              </span>
              <span className="font-mono-tech text-[11px]" style={{ color: 'var(--accent)' }} dir="ltr">
                {formatCurrency(po.grandTotal, project.settings.currency, project.settings.persianDigits, project.settings.locale)}
              </span>
            </div>

            <div
              className="mb-2.5 flex flex-wrap items-center gap-3 rounded-[5px] border px-2.5 py-1.5 text-[11px]"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
            >
              <span>ورق: <strong className="font-mono-tech">{po.sheetRows.length}</strong> قلم</span>
              <span>نوار لبه: <strong className="font-mono-tech">{po.edgeRows.length}</strong> قلم</span>
              <span>یراق‌آلات: <strong className="font-mono-tech">{po.hardwareRows.length}</strong> قلم</span>
              <span className="mr-auto text-[10px]">بدون افشای سود و دستمزد داخلی</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={handleExportPoXlsx}
                disabled={po.rows.length === 0}
                className="flex flex-col items-center gap-1 rounded-[5px] border p-2.5 font-medium transition-colors hover:border-[var(--status-success)] hover:bg-[var(--accent-soft)] disabled:opacity-40"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <FileSpreadsheet size={16} style={{ color: 'var(--status-success)' }} />
                <span>سفارش خرید Excel</span>
                <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>۴ شیت تفکیک‌شده</span>
              </button>
              <button
                type="button"
                onClick={handleExportPoCsv}
                disabled={po.rows.length === 0}
                className="flex flex-col items-center gap-1 rounded-[5px] border p-2.5 font-medium transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-40"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <FileText size={16} style={{ color: 'var(--accent)' }} />
                <span>سفارش خرید CSV</span>
                <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>سازگار با اکسل فارسی</span>
              </button>
              <button
                type="button"
                onClick={handleExportCompleteBundle}
                className="flex flex-col items-center gap-1 rounded-[5px] border p-2.5 font-medium transition-colors hover:border-[var(--status-warning)] hover:bg-[var(--accent-soft)]"
                style={{ borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
              >
                <PackageCheck size={16} style={{ color: 'var(--accent)' }} />
                <span>بسته کامل تک‌فایلی</span>
                <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  {project.rooms.length} فضا · {(customUnits ?? []).length} سفارشی · {(historySnapshots ?? []).length} تاریخچه
                </span>
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={includeAllOffcuts}
                  onChange={(e) => setIncludeAllOffcuts(e.target.checked)}
                />
                <span>شامل انبار تیکه‌ورق ({(offcuts ?? []).length} قطعه) در بسته کامل</span>
              </label>
              <span>تصاویر سه‌بعدی پیوست: {snapshots.length}</span>
            </div>
          </div>

          {/* Shop Branding & Proposal PDF Settings */}
          <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                مشخصات برند فروشگاه / پیش‌فاکتور PDF
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[11px] hover:bg-[var(--bg-panel)]" style={{ borderColor: 'var(--border-subtle)' }}>
                <ImagePlus size={12} style={{ color: 'var(--accent)' }} />
                <span>{shop.logoDataUrl ? 'تغییر لوگو' : 'آپلود لوگو'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLogoUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
              <input
                type="text"
                placeholder="نام کارگاه یا فروشگاه"
                value={shop.name}
                onChange={(e) => onUpdateShopProfile({ name: e.target.value })}
                className="rounded-[4px] border px-2 py-1"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="text"
                dir="ltr"
                placeholder="تلفن تماس"
                value={shop.phone}
                onChange={(e) => onUpdateShopProfile({ phone: e.target.value })}
                className="font-mono-tech rounded-[4px] border px-2 py-1"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="number"
                min={1}
                placeholder="اعتبار (روز)"
                value={shop.validityDays}
                onChange={(e) => onUpdateShopProfile({ validityDays: Math.max(1, Number(e.target.value) || 7) })}
                className="font-mono-tech rounded-[4px] border px-2 py-1"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="text"
                placeholder="آدرس کارگاه / نمایشگاه"
                value={shop.address}
                onChange={(e) => onUpdateShopProfile({ address: e.target.value })}
                className="rounded-[4px] border px-2 py-1 sm:col-span-3"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="text"
                placeholder="شرایط پرداخت"
                value={shop.paymentTerms}
                onChange={(e) => onUpdateShopProfile({ paymentTerms: e.target.value })}
                className="rounded-[4px] border px-2 py-1 sm:col-span-2"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="text"
                placeholder="توضیحات گارانتی"
                value={shop.warrantyNote}
                onChange={(e) => onUpdateShopProfile({ warrantyNote: e.target.value })}
                className="rounded-[4px] border px-2 py-1"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            {snapshots.length > 0 && (
              <div className="mt-2.5">
                <span className="mb-1 block text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  تصاویر سه‌بعدی پیوست به PDF ({snapshots.length})
                </span>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {snapshots.map((src, idx) => (
                    <div key={idx} className="relative shrink-0 overflow-hidden rounded-[4px] border" style={{ borderColor: 'var(--border-subtle)' }}>
                      <img src={src} alt={`3D Snapshot ${idx + 1}`} className="h-14 w-24 object-cover" />
                      <button
                        type="button"
                        onClick={() => onRemoveSnapshot(idx)}
                        className="absolute top-0.5 right-0.5 rounded bg-black/60 p-0.5 text-white hover:bg-black/80"
                        title="حذف تصویر"
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Column Mapper */}
          <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                نگاشت ستون‌ها برای برنامه‌های برش (Column Mapper)
              </span>
              <select
                value={preset.id}
                onChange={(e) => {
                  const found = DEFAULT_EXPORT_PRESETS.find((p) => p.id === e.target.value);
                  if (found) setPreset(JSON.parse(JSON.stringify(found)));
                }}
                className="rounded-[4px] border px-2 py-1 text-[11px]"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                {DEFAULT_EXPORT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name.fa}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-4 text-[11px]">
              <label className="flex items-center gap-1.5">
                <span style={{ color: 'var(--text-secondary)' }}>واحد:</span>
                <select
                  value={preset.unit}
                  onChange={(e) => setPreset({ ...preset, unit: e.target.value as 'mm' | 'cm' })}
                  className="rounded-[3px] border px-1.5 py-0.5"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <option value="mm">mm</option>
                  <option value="cm">cm</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                <span style={{ color: 'var(--text-secondary)' }}>جداکننده:</span>
                <select
                  value={preset.delimiter}
                  onChange={(e) =>
                    setPreset({ ...preset, delimiter: e.target.value as ',' | ';' | '\t' })
                  }
                  className="rounded-[3px] border px-1.5 py-0.5"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <option value=",">Comma (,)</option>
                  <option value=";">Semicolon (;)</option>
                  <option value={"\t"}>Tab</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={preset.splitByMaterial}
                  onChange={(e) => setPreset({ ...preset, splitByMaterial: e.target.checked })}
                />
                <span>تفکیک شیت Excel به‌ازای هر متریال</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {preset.columns.map((col, idx) => (
                <div
                  key={col.key}
                  className="flex items-center gap-1.5 rounded-[4px] border px-2 py-1"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <input
                    type="checkbox"
                    checked={col.enabled}
                    onChange={(e) => {
                      const next = [...preset.columns];
                      next[idx] = { ...col, enabled: e.target.checked };
                      setPreset({ ...preset, columns: next });
                    }}
                  />
                  <input
                    type="text"
                    value={col.header}
                    onChange={(e) => {
                      const next = [...preset.columns];
                      next[idx] = { ...col, header: e.target.value };
                      setPreset({ ...preset, columns: next });
                    }}
                    className="w-full bg-transparent text-[11px] outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Display Preferences */}
          <div className="flex flex-wrap items-center gap-4 border-t pt-3 text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={project.settings.persianDigits}
                onChange={(e) => onUpdateSettings({ persianDigits: e.target.checked })}
              />
              <span>{t.persianDigits}</span>
            </label>
            <label className="flex items-center gap-1.5">
              <span style={{ color: 'var(--text-secondary)' }}>واحد پول:</span>
              <select
                value={project.settings.currency}
                onChange={(e) =>
                  onUpdateSettings({ currency: e.target.value as 'toman' | 'rial' })
                }
                className="rounded-[3px] border px-1.5 py-0.5"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <option value="toman">{t.currencyToman}</option>
                <option value="rial">{t.currencyRial}</option>
              </select>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
