import type {
  CostingSettings,
  Material,
  Part,
  PriceList,
} from '../model/types';
import type { EdgeBandSummaryRow, HardwareSummaryRow } from '../cutlist';

export interface MaterialCostLine {
  materialId: string;
  code: string;
  name: string;
  thickness: number;
  netAreaM2: number;
  grossAreaM2: number;
  sheetAreaM2: number;
  estimatedSheets: number;
  actualSheets?: number;
  billedSheets: number;
  pricePerSheet: number;
  subtotal: number;
}

export interface CostBreakdown {
  materialLines: MaterialCostLine[];
  materialsTotal: number;
  edgeBandsTotal: number;
  hardwareTotal: number;
  laborTotal: number;
  laborBasisLabel: string;
  transport: number;
  directSubtotal: number;
  profitAmount: number;
  discount: number;
  beforeTax: number;
  taxAmount: number;
  grandTotal: number;
  totalPartsAreaM2: number;
  linearMeters: number;
}

export function calculateCost(
  parts: Part[],
  materials: Material[],
  edgeRows: EdgeBandSummaryRow[],
  hardwareRows: HardwareSummaryRow[],
  priceList: PriceList,
  unitCount: number,
  linearMeters: number,
  nestingSheetCounts?: Record<string, number>
): CostBreakdown {
  const settings: CostingSettings = priceList.costing;
  const matMap = new Map<string, Material>();
  for (const m of materials) matMap.set(m.id, m);

  const areaByMat = new Map<string, number>();
  let totalPartsAreaM2 = 0;

  for (const p of parts) {
    const a = ((p.cut.length * p.cut.width) / 1_000_000) * p.qty;
    totalPartsAreaM2 += a;
    areaByMat.set(p.materialId, (areaByMat.get(p.materialId) ?? 0) + a);
  }

  const materialLines: MaterialCostLine[] = [];
  let materialsTotal = 0;

  for (const [matId, netArea] of areaByMat.entries()) {
    const mat = matMap.get(matId);
    if (!mat) continue;
    const sheetAreaM2 = (mat.sheetLength * mat.sheetWidth) / 1_000_000;
    const grossAreaM2 = netArea * (1 + Math.max(0, settings.sheetWastePercent) / 100);
    const estimatedSheets = Math.max(1, Math.ceil(grossAreaM2 / Math.max(0.01, sheetAreaM2)));
    const actualSheets = nestingSheetCounts?.[matId];
    const billedSheets =
      settings.useNestingSheetCount && actualSheets !== undefined ? actualSheets : estimatedSheets;
    const pricePerSheet = priceList.materials[matId] ?? mat.pricePerSheet;
    const subtotal = Math.round(billedSheets * pricePerSheet);
    materialsTotal += subtotal;

    materialLines.push({
      materialId: matId,
      code: mat.code,
      name: mat.name.fa,
      thickness: mat.thickness,
      netAreaM2: Math.round(netArea * 100) / 100,
      grossAreaM2: Math.round(grossAreaM2 * 100) / 100,
      sheetAreaM2: Math.round(sheetAreaM2 * 100) / 100,
      estimatedSheets,
      actualSheets,
      billedSheets,
      pricePerSheet,
      subtotal,
    });
  }

  materialLines.sort((a, b) => b.subtotal - a.subtotal);

  const edgeBandsTotal = Math.round(
    edgeRows.reduce((sum, r) => sum + r.totalMeters * r.pricePerMeter, 0)
  );
  const hardwareTotal = Math.round(
    hardwareRows.reduce((sum, r) => sum + r.qty * r.price, 0)
  );

  let laborTotal = 0;
  let laborBasisLabel = '';
  if (settings.laborMode === 'perUnit') {
    laborTotal = Math.round(unitCount * settings.laborRate);
    laborBasisLabel = `${unitCount} یونیت`;
  } else if (settings.laborMode === 'perLinearMeter') {
    laborTotal = Math.round(linearMeters * settings.laborRate);
    laborBasisLabel = `${Math.round(linearMeters * 100) / 100} متر طول`;
  } else {
    laborTotal = Math.round(settings.laborRate);
    laborBasisLabel = 'مقطوع پروژه';
  }

  const transport = Math.round(settings.transport);
  const directSubtotal = materialsTotal + edgeBandsTotal + hardwareTotal + laborTotal + transport;
  const profitAmount = Math.round(directSubtotal * (Math.max(0, settings.profitPercent) / 100));
  const discount = Math.round(Math.max(0, settings.discount));
  const beforeTax = Math.max(0, directSubtotal + profitAmount - discount);
  const taxAmount = Math.round(beforeTax * (Math.max(0, settings.taxPercent) / 100));
  const grandTotal = beforeTax + taxAmount;

  return {
    materialLines,
    materialsTotal,
    edgeBandsTotal,
    hardwareTotal,
    laborTotal,
    laborBasisLabel,
    transport,
    directSubtotal,
    profitAmount,
    discount,
    beforeTax,
    taxAmount,
    grandTotal,
    totalPartsAreaM2: Math.round(totalPartsAreaM2 * 100) / 100,
    linearMeters: Math.round(linearMeters * 100) / 100,
  };
}
