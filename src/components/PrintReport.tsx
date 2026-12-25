import type { AggregatedPartRow, EdgeBand, Part, Project, Room } from '../core';
import type { CostBreakdown } from '../core/costing';
import type { EdgeBandSummaryRow, HardwareSummaryRow } from '../core/cutlist';
import type { NestingResult } from '../core/nesting/guillotine';
import type { MergedCountertopResult } from '../core/room/countertops';
import type { ReportScope } from '../store/useProjectStore';
import { formatCurrency, formatJalaliDate, formatNum } from '../i18n/format';

interface PrintReportProps {
  project: Project;
  activeRoom?: Room;
  reportScope?: ReportScope;
  aggregated: AggregatedPartRow[];
  partsByPlacement: Map<string, Part[]>;
  edgeSummary: EdgeBandSummaryRow[];
  hardwareSummary: HardwareSummaryRow[];
  cost: CostBreakdown;
  nesting: NestingResult;
  mergedCountertops?: MergedCountertopResult;
  edgeBands: EdgeBand[];
  snapshots: string[];
}

export function PrintReport({
  project,
  activeRoom,
  reportScope = 'room',
  aggregated,
  partsByPlacement,
  edgeSummary,
  hardwareSummary,
  cost,
  nesting,
  mergedCountertops,
  edgeBands,
  snapshots,
}: PrintReportProps) {
  const bandMap = new Map(edgeBands.map((b) => [b.id, b]));
  const room = activeRoom ?? project.rooms[0];
  const scopedPlacements =
    reportScope === 'project'
      ? project.rooms.flatMap((r) => r.placements)
      : room.placements;
  const scopeLabel =
    reportScope === 'project' && project.rooms.length > 1
      ? `کل پروژه (${project.rooms.length} فضا)`
      : room.name;
  const pd = project.settings.persianDigits;
  const cur = project.settings.currency;
  const loc = project.settings.locale;
  const shop = project.shopProfile;

  const fmtEdge = (id: string | null) => (id ? bandMap.get(id)?.code ?? 'EB' : '-');

  return (
    <div className="print-only p-6" dir="rtl">
      {/* Branded Header */}
      <div className="mb-5 flex items-end justify-between border-b-2 border-[#1e1d1a] pb-3">
        <div className="flex items-center gap-3">
          {shop?.logoDataUrl && (
            <img src={shop.logoDataUrl} alt="Shop Logo" className="h-12 w-12 object-contain" />
          )}
          <div>
            {shop?.name && <div className="text-xs font-bold text-[#1e5b6b]">{shop.name}</div>}
            <h1 className="text-xl font-bold">{project.name}</h1>
            <p className="mt-0.5 text-[11px] text-[#555]">
              {shop?.phone || shop?.address
                ? `${shop.phone ? `تلفن: ${shop.phone}` : ''}${shop.phone && shop.address ? ' | ' : ''}${shop.address ?? ''}`
                : 'گزارش تولید، لیست قطعات و برآورد هزینه — oniCabinet'}
            </p>
          </div>
        </div>
        <div className="text-left text-xs text-[#444]">
          <div>تاریخ: {formatJalaliDate(project.updatedAt, loc, pd)}</div>
          <div>فضا: {scopeLabel} | تعداد یونیت: {scopedPlacements.length} | متراژ طول: {cost.linearMeters} متر</div>
          {shop?.validityDays && <div>اعتبار پیش‌فاکتور: {formatNum(shop.validityDays, { persian: pd, separator: false })} روز</div>}
        </div>
      </div>

      {/* Embedded 3D Snapshot Gallery */}
      {snapshots.length > 0 && (
        <div className="mb-5 break-inside-avoid">
          <h2 className="mb-2 text-sm font-bold">نمای سه‌بعدی طراحی</h2>
          <div className={snapshots.length === 1 ? 'grid grid-cols-1' : 'grid grid-cols-2 gap-3'}>
            {snapshots.map((src, i) => (
              <img
                key={i}
                src={src}
                alt={`3D View ${i + 1}`}
                className="max-h-[260px] w-full rounded border border-[#c9c7c0] object-cover"
              />
            ))}
          </div>
        </div>
      )}

      {/* Cut List */}
      <h2 className="mb-2 text-sm font-bold">۱. لیست قطعات برش (تجمیع‌شده)</h2>
      <table className="print-table mb-6">
        <thead>
          <tr>
            <th>کد</th>
            <th>یونیت</th>
            <th>نام قطعه</th>
            <th>متریال</th>
            <th>ضخامت</th>
            <th>طول برش</th>
            <th>عرض برش</th>
            <th>تعداد</th>
            <th>الیاف</th>
            <th>لبه‌چسب (L1/L2/W1/W2)</th>
          </tr>
        </thead>
        <tbody>
          {aggregated.map((r) => (
            <tr key={r.key}>
              <td className="font-mono-tech" dir="ltr">{r.label}</td>
              <td className="font-mono-tech" dir="ltr">{r.unitCodes.join(',')}</td>
              <td>{r.name}</td>
              <td>{r.materialName}</td>
              <td className="font-mono-tech" dir="ltr">{formatNum(r.thickness, { persian: pd, separator: false })}</td>
              <td className="font-mono-tech font-bold" dir="ltr">{formatNum(r.cutLength, { persian: pd, separator: false })}</td>
              <td className="font-mono-tech font-bold" dir="ltr">{formatNum(r.cutWidth, { persian: pd, separator: false })}</td>
              <td className="font-mono-tech font-bold" dir="ltr">{formatNum(r.qty, { persian: pd, separator: false })}</td>
              <td className="font-mono-tech" dir="ltr">{r.grain === 'length' ? 'L' : r.grain === 'width' ? 'W' : '-'}</td>
              <td className="font-mono-tech text-[10px]" dir="ltr">
                {fmtEdge(r.edges.L1)}/{fmtEdge(r.edges.L2)}/{fmtEdge(r.edges.W1)}/{fmtEdge(r.edges.W2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Continuous Merged Countertop Slabs */}
      {mergedCountertops && mergedCountertops.slabs.length > 0 && (
        <div className="mb-6 break-inside-avoid">
          <h2 className="mb-2 text-sm font-bold">صفحات روکابینتی یکپارچه و محل درزها</h2>
          <table className="print-table">
            <thead>
              <tr>
                <th>ردیف / یونیت‌ها</th>
                <th>طول × عمق × ضخامت (mm)</th>
                <th>تعداد برش</th>
                <th>تعداد درز طولی (3660mm)</th>
              </tr>
            </thead>
            <tbody>
              {mergedCountertops.slabs.map((slab) => (
                <tr key={slab.id}>
                  <td className="font-mono-tech" dir="ltr">{slab.runLabel}</td>
                  <td className="font-mono-tech" dir="ltr">{slab.length}×{slab.depth}×{slab.thickness}</td>
                  <td className="font-mono-tech" dir="ltr">{slab.cutouts.length}</td>
                  <td className="font-mono-tech" dir="ltr">{slab.splitOffsets.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {mergedCountertops.warnings.length > 0 && (
            <div className="mt-1 text-[10px] text-[#9a5f0f]">
              {mergedCountertops.warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Hardware & Edge + Cost Summary */}
      <div className="mb-6 grid grid-cols-2 gap-6">
        <div>
          <h2 className="mb-2 text-sm font-bold">۲. یراق‌آلات و نوار لبه‌چسب</h2>
          <table className="print-table mb-3">
            <thead>
              <tr>
                <th>شرح</th>
                <th>تعداد</th>
                <th>مبلغ</th>
              </tr>
            </thead>
            <tbody>
              {hardwareSummary.map((h) => (
                <tr key={h.itemId}>
                  <td>{h.name}</td>
                  <td className="font-mono-tech" dir="ltr">{h.qty} {h.unit}</td>
                  <td className="font-mono-tech" dir="ltr">{formatCurrency(h.qty * h.price, cur, pd, loc)}</td>
                </tr>
              ))}
              {edgeSummary.map((e) => (
                <tr key={e.bandId}>
                  <td>{e.name}</td>
                  <td className="font-mono-tech" dir="ltr">{e.totalMeters} m</td>
                  <td className="font-mono-tech" dir="ltr">{formatCurrency(e.totalMeters * e.pricePerMeter, cur, pd, loc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-bold">۳. خلاصه هزینه</h2>
          <table className="print-table">
            <tbody>
              <tr><td>ورق و متریال</td><td className="font-mono-tech" dir="ltr">{formatCurrency(cost.materialsTotal, cur, pd, loc)}</td></tr>
              <tr><td>نوار لبه‌چسب</td><td className="font-mono-tech" dir="ltr">{formatCurrency(cost.edgeBandsTotal, cur, pd, loc)}</td></tr>
              <tr><td>یراق‌آلات</td><td className="font-mono-tech" dir="ltr">{formatCurrency(cost.hardwareTotal, cur, pd, loc)}</td></tr>
              <tr><td>دستمزد و اجرا ({cost.laborBasisLabel})</td><td className="font-mono-tech" dir="ltr">{formatCurrency(cost.laborTotal + cost.profitAmount, cur, pd, loc)}</td></tr>
              <tr><td>حمل و نصب</td><td className="font-mono-tech" dir="ltr">{formatCurrency(cost.transport, cur, pd, loc)}</td></tr>
              {cost.discount > 0 && (
                <tr className="text-[#0f6b4b]">
                  <td>تخفیف</td>
                  <td className="font-mono-tech" dir="ltr">−{formatCurrency(cost.discount, cur, pd, loc)}</td>
                </tr>
              )}
              {cost.taxAmount > 0 && (
                <tr><td>مالیات و عوارض</td><td className="font-mono-tech" dir="ltr">{formatCurrency(cost.taxAmount, cur, pd, loc)}</td></tr>
              )}
              <tr className="font-bold"><td>جمع کل نهایی</td><td className="font-mono-tech" dir="ltr">{formatCurrency(cost.grandTotal, cur, pd, loc)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Unit-by-unit assembly sheets */}
      <div className="print-page-break">
        <h2 className="mb-3 text-sm font-bold">۴. برگه قطعات به‌تفکیک یونیت (مونتاژ کارگاه)</h2>
        <div className="grid grid-cols-2 gap-4">
          {scopedPlacements.map((pl) => {
            const parts = partsByPlacement.get(pl.id) ?? [];
            return (
              <div key={pl.id} className="break-inside-avoid border border-[#c9c7c0] p-2.5">
                <div className="mb-1.5 flex items-center justify-between border-b border-[#ddd] pb-1 text-xs font-bold">
                  <span>{pl.unit.code} — {pl.unit.name}</span>
                  <span className="font-mono-tech" dir="ltr">
                    {String(pl.unit.params.width)}×{String(pl.unit.params.height)}×{String(pl.unit.params.depth)}
                  </span>
                </div>
                <table className="print-table">
                  <tbody>
                    {parts.map((p, idx) => (
                      <tr key={`${p.id}-${idx}`}>
                        <td className="font-mono-tech text-[10px]" dir="ltr">{p.label}</td>
                        <td className="text-[10px]">{p.name}</td>
                        <td className="font-mono-tech text-[10px]" dir="ltr">{p.cut.length}×{p.cut.width}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </div>

      {/* Nesting SVG sheets */}
      {nesting.sheets.length > 0 && (
        <div className="print-page-break">
          <h2 className="mb-3 text-sm font-bold">۵. نقشه‌های برش ورق ({nesting.sheets.length} ورق — بهره‌وری {nesting.overallUtilizationPercent}%)</h2>
          {nesting.sheets.map((s) => (
            <div key={`${s.materialId}-${s.index}`} className="mb-4 break-inside-avoid">
              <div className="mb-1 text-xs font-semibold">
                {s.materialName} — ورق #{s.index} ({s.sheetLength}×{s.sheetWidth} mm) — بهره‌وری {s.utilizationPercent}%
              </div>
              <div dir="ltr">
                <svg viewBox={`0 0 ${s.sheetLength} ${s.sheetWidth}`} className="w-full border border-[#333]">
                  {s.placements.map((r, idx) => (
                    <g key={`${r.partId}-${idx}`}>
                      <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="#f4f3ef" stroke="#1e5b6b" strokeWidth={4} />
                      {r.w > 180 && r.h > 90 && (
                        <text x={r.x + r.w / 2} y={r.y + r.h / 2} textAnchor="middle" fontSize={42} fill="#111">
                          {r.label} ({Math.round(r.w)}×{Math.round(r.h)})
                        </text>
                      )}
                    </g>
                  ))}
                </svg>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Quote terms & warranty footer */}
      {(shop?.paymentTerms || shop?.warrantyNote) && (
        <div className="mt-6 break-inside-avoid border-t border-[#999] pt-3 text-[11px] text-[#333]">
          {shop.paymentTerms && (
            <div className="mb-1"><strong>شرایط پرداخت:</strong> {shop.paymentTerms}</div>
          )}
          {shop.warrantyNote && (
            <div><strong>گارانتی و تحویل:</strong> {shop.warrantyNote}</div>
          )}
        </div>
      )}
    </div>
  );
}
