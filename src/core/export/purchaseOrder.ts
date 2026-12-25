import type { CostBreakdown } from '../costing';
import type { EdgeBandSummaryRow, HardwareSummaryRow } from '../cutlist';
import type { Project } from '../model/types';
import { HARDWARE_BRAND_TIERS } from '../room/hardwareBrands';

export type PurchaseOrderCategory = 'sheets' | 'edgeBands' | 'hardware';

export interface PurchaseOrderRow {
  rowNum: number;
  category: PurchaseOrderCategory;
  categoryLabel: string;
  code: string;
  description: string;
  spec: string;
  unit: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
  note: string;
}

export interface PurchaseOrder {
  generatedAt: string;
  projectName: string;
  clientName: string;
  shopName: string;
  shopPhone: string;
  currency: 'toman' | 'rial';
  hardwareTierLabel: string;
  rows: PurchaseOrderRow[];
  sheetRows: PurchaseOrderRow[];
  edgeRows: PurchaseOrderRow[];
  hardwareRows: PurchaseOrderRow[];
  sheetsTotal: number;
  edgeBandsTotal: number;
  hardwareTotal: number;
  grandTotal: number;
}

function csvCell(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildPurchaseOrder(params: {
  project: Project;
  cost: CostBreakdown;
  edgeSummary: EdgeBandSummaryRow[];
  hardwareSummary: HardwareSummaryRow[];
}): PurchaseOrder {
  const { project, cost, edgeSummary, hardwareSummary } = params;
  const matById = new Map(project.materials.map((m) => [m.id, m]));
  const tierMeta = project.hardwareBrandTier
    ? HARDWARE_BRAND_TIERS.find((t) => t.id === project.hardwareBrandTier) ?? null
    : null;
  const hardwareTierLabel = tierMeta ? tierMeta.name.fa : 'سفارشی';

  const sheetRows: PurchaseOrderRow[] = [];
  const edgeRows: PurchaseOrderRow[] = [];
  const hardwareRows: PurchaseOrderRow[] = [];
  let rowNum = 1;

  for (const ml of cost.materialLines) {
    const mat = matById.get(ml.materialId);
    const dims = mat ? `${mat.sheetLength}×${mat.sheetWidth}×${ml.thickness}mm` : `${ml.thickness}mm`;
    const noteParts: string[] = [];
    if (ml.actualSheets !== undefined) {
      noteParts.push(`چیدمان برش: ${ml.actualSheets} ورق`);
    }
    noteParts.push(`تخمین پرت: ${ml.estimatedSheets} ورق`);
    if (mat?.grain) noteParts.push('راه‌دار');

    sheetRows.push({
      rowNum: rowNum++,
      category: 'sheets',
      categoryLabel: 'ورق و ام‌دی‌اف',
      code: ml.code,
      description: ml.name,
      spec: dims,
      unit: 'ورق',
      qty: ml.billedSheets,
      unitPrice: ml.pricePerSheet,
      subtotal: ml.subtotal,
      note: noteParts.join(' | '),
    });
  }

  for (const er of edgeSummary) {
    const orderMeters = Math.ceil(er.totalMeters * 10) / 10;
    const subtotal = Math.round(er.totalMeters * er.pricePerMeter);
    edgeRows.push({
      rowNum: rowNum++,
      category: 'edgeBands',
      categoryLabel: 'نوار لبه (PVC)',
      code: er.code,
      description: er.name,
      spec: `عرض ${er.width}mm · ضخامت ${er.thickness}mm`,
      unit: 'متر طول',
      qty: orderMeters,
      unitPrice: er.pricePerMeter,
      subtotal,
      note: `خالص ${er.netMeters}م (با پرت ${orderMeters}م)`,
    });
  }

  for (const hr of hardwareSummary) {
    const subtotal = Math.round(hr.qty * hr.price);
    hardwareRows.push({
      rowNum: rowNum++,
      category: 'hardware',
      categoryLabel: 'یراق‌آلات و متعلقات',
      code: hr.code,
      description: hr.name,
      spec: tierMeta ? `رده: ${tierMeta.name.fa}` : '',
      unit: hr.unit,
      qty: hr.qty,
      unitPrice: hr.price,
      subtotal,
      note: '',
    });
  }

  const rows = [...sheetRows, ...edgeRows, ...hardwareRows];
  const sheetsTotal = Math.round(sheetRows.reduce((s, r) => s + r.subtotal, 0));
  const edgeBandsTotal = Math.round(edgeRows.reduce((s, r) => s + r.subtotal, 0));
  const hardwareTotal = Math.round(hardwareRows.reduce((s, r) => s + r.subtotal, 0));

  return {
    generatedAt: new Date().toISOString(),
    projectName: project.name,
    clientName: project.client ?? '',
    shopName: project.shopProfile?.name ?? '',
    shopPhone: project.shopProfile?.phone ?? '',
    currency: project.settings.currency,
    hardwareTierLabel,
    rows,
    sheetRows,
    edgeRows,
    hardwareRows,
    sheetsTotal,
    edgeBandsTotal,
    hardwareTotal,
    grandTotal: sheetsTotal + edgeBandsTotal + hardwareTotal,
  };
}

export function buildPurchaseOrderCsv(po: PurchaseOrder): string {
  const currencyLabel = po.currency === 'rial' ? 'ریال' : 'تومان';
  const headers = [
    'ردیف',
    'گروه',
    'کد کالا',
    'شرح کالا',
    'مشخصات فنی',
    'واحد',
    'مقدار سفارش',
    `قیمت واحد (${currencyLabel})`,
    `جمع کل (${currencyLabel})`,
    'توضیحات',
  ];

  const lines = [headers.map(csvCell).join(',')];
  for (const r of po.rows) {
    lines.push(
      [
        r.rowNum,
        r.categoryLabel,
        r.code,
        r.description,
        r.spec,
        r.unit,
        r.qty,
        r.unitPrice,
        r.subtotal,
        r.note,
      ]
        .map(csvCell)
        .join(',')
    );
  }
  lines.push(
    ['', 'جمع کل سفارش خرید', '', po.projectName, '', '', '', '', po.grandTotal, `رده یراق: ${po.hardwareTierLabel}`]
      .map(csvCell)
      .join(',')
  );

  // Prepend UTF-8 BOM so Microsoft Excel renders Persian characters properly
  return `\uFEFF${lines.join('\r\n')}`;
}

export interface PurchaseOrderWorkbookData {
  summaryRows: (string | number)[][];
  sheetOrderRows: (string | number)[][];
  edgeOrderRows: (string | number)[][];
  hardwareOrderRows: (string | number)[][];
}

export function buildPurchaseOrderWorkbookData(po: PurchaseOrder): PurchaseOrderWorkbookData {
  const cur = po.currency === 'rial' ? 'ریال' : 'تومان';
  const dateLabel = new Date(po.generatedAt).toLocaleDateString('fa-IR');

  const summaryRows: (string | number)[][] = [
    ['سفارش خرید تامین‌کننده (Purchase Order)', 'oniCabinet'],
    ['نام پروژه', po.projectName],
    ['نام کارفرما / مشتری', po.clientName || '-'],
    ['نام کارگاه / سفارش‌دهنده', po.shopName || '-'],
    ['تلفن تماس', po.shopPhone || '-'],
    ['تاریخ صدور', dateLabel],
    ['رده یراق‌آلات', po.hardwareTierLabel],
    ['واحد پول', cur],
    [],
    ['گروه کالا', 'تعداد قلم', `جمع مبلغ (${cur})`],
    ['ورق و ام‌دی‌اف', po.sheetRows.length, po.sheetsTotal],
    ['نوار لبه (PVC)', po.edgeRows.length, po.edgeBandsTotal],
    ['یراق‌آلات و متعلقات', po.hardwareRows.length, po.hardwareTotal],
    ['جمع کل سفارش خرید', po.rows.length, po.grandTotal],
  ];

  const buildDetailTable = (items: PurchaseOrderRow[]): (string | number)[][] => [
    ['ردیف', 'کد کالا', 'شرح کالا', 'مشخصات فنی', 'واحد', 'مقدار سفارش', `قیمت واحد (${cur})`, `جمع کل (${cur})`, 'توضیحات'],
    ...items.map((r, i) => [
      i + 1,
      r.code,
      r.description,
      r.spec,
      r.unit,
      r.qty,
      r.unitPrice,
      r.subtotal,
      r.note,
    ]),
    ['', '', 'جمع بخش', '', '', '', '', items.reduce((s, r) => s + r.subtotal, 0), ''],
  ];

  return {
    summaryRows,
    sheetOrderRows: buildDetailTable(po.sheetRows),
    edgeOrderRows: buildDetailTable(po.edgeRows),
    hardwareOrderRows: buildDetailTable(po.hardwareRows),
  };
}
