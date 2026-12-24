import type {
  AggregatedPartRow,
  Catalogs,
  EdgeBand,
  ExportColumnKey,
  ExportMappingPreset,
  HardwareItem,
  HardwareLine,
  Material,
  Part,
} from '../model/types';

export interface EdgeBandSummaryRow {
  bandId: string;
  code: string;
  name: string;
  thickness: number;
  width: number;
  color: string;
  netMeters: number;
  totalMeters: number; // with waste factor
  pricePerMeter: number;
}

export interface HardwareSummaryRow {
  itemId: string;
  code: string;
  name: string;
  unit: string;
  qty: number;
  price: number;
  byUnit: Record<string, number>;
}

export function aggregateParts(parts: Part[], materials: Material[]): AggregatedPartRow[] {
  const matMap = new Map<string, Material>();
  for (const m of materials) matMap.set(m.id, m);

  const grouped = new Map<string, AggregatedPartRow>();

  for (const part of parts) {
    const mat = matMap.get(part.materialId);
    const key = [
      part.materialId,
      part.thickness,
      part.cut.length,
      part.cut.width,
      part.grain,
      part.edges.L1 ?? '',
      part.edges.L2 ?? '',
      part.edges.W1 ?? '',
      part.edges.W2 ?? '',
      part.nameLocalized.fa,
    ].join('|');

    const area = (part.cut.length * part.cut.width) / 1_000_000;
    const existing = grouped.get(key);
    if (existing) {
      existing.qty += part.qty;
      existing.labels.push(part.label);
      if (!existing.unitCodes.includes(part.unitCode)) {
        existing.unitCodes.push(part.unitCode);
      }
      existing.areaM2 += area * part.qty;
      existing.label =
        existing.labels.length > 2
          ? `${existing.labels[0]}..${existing.labels[existing.labels.length - 1]}`
          : existing.labels.join(', ');
    } else {
      grouped.set(key, {
        key,
        label: part.label,
        labels: [part.label],
        unitCodes: [part.unitCode],
        name: part.name,
        nameLocalized: part.nameLocalized,
        role: part.role,
        materialId: part.materialId,
        materialName: mat?.name.fa ?? part.materialId,
        materialCode: mat?.code ?? part.materialId,
        thickness: part.thickness,
        finishedLength: part.finished.length,
        finishedWidth: part.finished.width,
        cutLength: part.cut.length,
        cutWidth: part.cut.width,
        qty: part.qty,
        grain: part.grain,
        canRotate: !(mat?.grain && part.grain !== 'none'),
        edges: { ...part.edges },
        note: part.note ?? '',
        areaM2: area * part.qty,
      });
    }
  }

  return Array.from(grouped.values()).sort((a, b) => {
    if (a.materialName !== b.materialName) return a.materialName.localeCompare(b.materialName, 'fa');
    if (a.thickness !== b.thickness) return b.thickness - a.thickness;
    if (a.cutLength !== b.cutLength) return b.cutLength - a.cutLength;
    return b.cutWidth - a.cutWidth;
  });
}

export function summarizeEdgeBands(
  parts: Part[],
  edgeBands: EdgeBand[],
  wastePercent: number,
  priceOverrides: Record<string, number>
): EdgeBandSummaryRow[] {
  const bandMap = new Map<string, EdgeBand>();
  for (const b of edgeBands) bandMap.set(b.id, b);

  const mmByBand = new Map<string, number>();

  for (const part of parts) {
    const qty = part.qty;
    const add = (id: string | null, mm: number) => {
      if (!id) return;
      mmByBand.set(id, (mmByBand.get(id) ?? 0) + mm * qty);
    };
    add(part.edges.L1, part.cut.length);
    add(part.edges.L2, part.cut.length);
    add(part.edges.W1, part.cut.width);
    add(part.edges.W2, part.cut.width);
  }

  const rows: EdgeBandSummaryRow[] = [];
  for (const [bandId, totalMm] of mmByBand.entries()) {
    const band = bandMap.get(bandId);
    if (!band) continue;
    const netMeters = totalMm / 1000;
    const totalMeters = netMeters * (1 + Math.max(0, wastePercent) / 100);
    rows.push({
      bandId,
      code: band.code,
      name: band.name.fa,
      thickness: band.thickness,
      width: band.width,
      color: band.color,
      netMeters: Math.round(netMeters * 100) / 100,
      totalMeters: Math.round(totalMeters * 100) / 100,
      pricePerMeter: priceOverrides[bandId] ?? band.pricePerMeter,
    });
  }

  return rows.sort((a, b) => b.totalMeters - a.totalMeters);
}

export function summarizeHardware(
  lines: HardwareLine[],
  catalog: HardwareItem[],
  priceOverrides: Record<string, number>
): HardwareSummaryRow[] {
  const itemMap = new Map<string, HardwareItem>();
  for (const i of catalog) itemMap.set(i.id, i);

  const grouped = new Map<string, HardwareSummaryRow>();
  for (const line of lines) {
    const item = itemMap.get(line.itemId);
    const existing = grouped.get(line.itemId);
    if (existing) {
      existing.qty += line.qty;
      existing.byUnit[line.unitCode] = (existing.byUnit[line.unitCode] ?? 0) + line.qty;
    } else {
      grouped.set(line.itemId, {
        itemId: line.itemId,
        code: item?.code ?? line.itemId,
        name: item?.name.fa ?? line.itemId,
        unit: item?.unit.fa ?? 'عدد',
        qty: line.qty,
        price: priceOverrides[line.itemId] ?? item?.price ?? 0,
        byUnit: { [line.unitCode]: line.qty },
      });
    }
  }

  return Array.from(grouped.values()).sort((a, b) => a.code.localeCompare(b.code));
}

export const DEFAULT_EXPORT_PRESETS: ExportMappingPreset[] = [
  {
    id: 'oni-standard-fa',
    name: { fa: 'استاندارد oniCabinet (فارسی)', en: 'oniCabinet Standard (FA)' },
    delimiter: ',',
    unit: 'mm',
    splitByMaterial: false,
    columns: [
      { key: 'label', header: 'کد قطعه', enabled: true },
      { key: 'unit', header: 'یونیت', enabled: true },
      { key: 'name', header: 'نام قطعه', enabled: true },
      { key: 'material', header: 'متریال', enabled: true },
      { key: 'thickness', header: 'ضخامت', enabled: true },
      { key: 'length', header: 'طول برش', enabled: true },
      { key: 'width', header: 'عرض برش', enabled: true },
      { key: 'qty', header: 'تعداد', enabled: true },
      { key: 'grain', header: 'جهت الیاف', enabled: true },
      { key: 'rotate', header: 'چرخش مجاز', enabled: true },
      { key: 'edge_L1', header: 'نوار طول ۱', enabled: true },
      { key: 'edge_L2', header: 'نوار طول ۲', enabled: true },
      { key: 'edge_W1', header: 'نوار عرض ۱', enabled: true },
      { key: 'edge_W2', header: 'نوار عرض ۲', enabled: true },
      { key: 'note', header: 'توضیح', enabled: true },
    ],
  },
  {
    id: 'cutlist-optimizer',
    name: { fa: 'فرمت CutList Optimizer (انگلیسی)', en: 'CutList Optimizer Format' },
    delimiter: ',',
    unit: 'mm',
    splitByMaterial: true,
    columns: [
      { key: 'length', header: 'Length', enabled: true },
      { key: 'width', header: 'Width', enabled: true },
      { key: 'qty', header: 'Qty', enabled: true },
      { key: 'material', header: 'Material', enabled: true },
      { key: 'label', header: 'Label', enabled: true },
      { key: 'rotate', header: 'Enabled', enabled: false },
      { key: 'edge_L1', header: 'Top', enabled: true },
      { key: 'edge_L2', header: 'Bottom', enabled: true },
      { key: 'edge_W1', header: 'Left', enabled: true },
      { key: 'edge_W2', header: 'Right', enabled: true },
      { key: 'unit', header: 'Unit', enabled: false },
      { key: 'name', header: 'Name', enabled: false },
      { key: 'thickness', header: 'Thickness', enabled: false },
      { key: 'grain', header: 'Grain', enabled: false },
      { key: 'note', header: 'Note', enabled: false },
    ],
  },
  {
    id: 'simple-saw-csv',
    name: { fa: 'کارگاهی ساده (طول، عرض، تعداد، نام)', en: 'Workshop Simple' },
    delimiter: ';',
    unit: 'cm',
    splitByMaterial: true,
    columns: [
      { key: 'length', header: 'طول', enabled: true },
      { key: 'width', header: 'عرض', enabled: true },
      { key: 'qty', header: 'تعداد', enabled: true },
      { key: 'name', header: 'نام قطعه', enabled: true },
      { key: 'edge_L1', header: 'نوار طول', enabled: true },
      { key: 'edge_W1', header: 'نوار عرض', enabled: true },
      { key: 'material', header: 'جنس ورق', enabled: true },
      { key: 'label', header: 'کد', enabled: false },
      { key: 'unit', header: 'یونیت', enabled: false },
      { key: 'thickness', header: 'ضخامت', enabled: false },
      { key: 'grain', header: 'الیاف', enabled: false },
      { key: 'rotate', header: 'چرخش', enabled: false },
      { key: 'edge_L2', header: 'L2', enabled: false },
      { key: 'edge_W2', header: 'W2', enabled: false },
      { key: 'note', header: 'توضیح', enabled: false },
    ],
  },
];

function escapeCsvCell(value: string | number, delimiter: string): string {
  const s = String(value);
  if (s.includes(delimiter) || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildExportMatrix(
  rows: AggregatedPartRow[],
  preset: ExportMappingPreset,
  catalogs: Catalogs
): { headers: string[]; data: (string | number)[][] } {
  const bandCode = (id: string | null) => {
    if (!id) return '';
    return catalogs.edgeBands.find((b) => b.id === id)?.code ?? id;
  };

  const scale = preset.unit === 'cm' ? 0.1 : 1;
  const fmtDim = (mm: number) => Math.round(mm * scale * 100) / 100;

  const activeCols = preset.columns.filter((c) => c.enabled);
  const headers = activeCols.map((c) => c.header);

  const cellValue = (row: AggregatedPartRow, key: ExportColumnKey): string | number => {
    switch (key) {
      case 'label':
        return row.label;
      case 'unit':
        return row.unitCodes.join('+');
      case 'name':
        return row.name;
      case 'material':
        return row.materialName;
      case 'thickness':
        return row.thickness;
      case 'length':
        return fmtDim(row.cutLength);
      case 'width':
        return fmtDim(row.cutWidth);
      case 'qty':
        return row.qty;
      case 'grain':
        return row.grain === 'length' ? 'L' : row.grain === 'width' ? 'W' : '-';
      case 'rotate':
        return row.canRotate ? 'YES' : 'NO';
      case 'edge_L1':
        return bandCode(row.edges.L1);
      case 'edge_L2':
        return bandCode(row.edges.L2);
      case 'edge_W1':
        return bandCode(row.edges.W1);
      case 'edge_W2':
        return bandCode(row.edges.W2);
      case 'note':
        return row.note;
    }
  };

  const data = rows.map((r) => activeCols.map((c) => cellValue(r, c.key)));
  return { headers, data };
}

export function buildCsvString(
  rows: AggregatedPartRow[],
  preset: ExportMappingPreset,
  catalogs: Catalogs
): string {
  const { headers, data } = buildExportMatrix(rows, preset, catalogs);
  const d = preset.delimiter;
  const lines = [
    headers.map((h) => escapeCsvCell(h, d)).join(d),
    ...data.map((row) => row.map((cell) => escapeCsvCell(cell, d)).join(d)),
  ];
  // UTF-8 BOM for proper Persian rendering in Microsoft Excel
  return '\uFEFF' + lines.join('\r\n');
}
