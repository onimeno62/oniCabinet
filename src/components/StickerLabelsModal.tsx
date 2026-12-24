import { useMemo, useState } from 'react';
import { Printer, Tag, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { EdgeBand, Material, Part } from '../core/model/types';
import { formatNum } from '../i18n/format';

function PartQrSvg({ payload, size = 44 }: { payload: string; size?: number }) {
  const qr = useMemo(() => {
    try {
      return QRCode.create(payload, { errorCorrectionLevel: 'M' });
    } catch {
      return null;
    }
  }, [payload]);

  if (!qr) return null;
  const count = qr.modules.size;
  const data = qr.modules.data;
  const rects: string[] = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (data[r * count + c]) {
        rects.push(`M${c},${r}h1v1h-1z`);
      }
    }
  }

  return (
    <svg
      viewBox={`-1 -1 ${count + 2} ${count + 2}`}
      width={size}
      height={size}
      className="shrink-0 rounded-[2px] border border-[#dcd9d1] bg-white"
      shapeRendering="crispEdges"
      aria-label="QR Code"
    >
      <path d={rects.join('')} fill="#111110" />
    </svg>
  );
}

interface StickerLabelsProps {
  projectName: string;
  parts: Part[];
  materials: Material[];
  edgeBands: EdgeBand[];
  persianDigits: boolean;
  locale: 'fa' | 'en';
}

function EdgeBandDiagram({
  edges,
  bandMap,
}: {
  edges: Part['edges'];
  bandMap: Map<string, EdgeBand>;
}) {
  const code = (id: string | null) => (id ? bandMap.get(id)?.code ?? 'EB' : null);
  const l1 = code(edges.L1);
  const l2 = code(edges.L2);
  const w1 = code(edges.W1);
  const w2 = code(edges.W2);

  return (
    <div dir="ltr" className="shrink-0">
      <svg viewBox="0 0 88 54" className="h-[46px] w-[76px]">
        <rect x={14} y={11} width={60} height={32} fill="#f8f7f3" stroke="#99968c" strokeWidth={1.2} />
        {/* L1 bottom (long edge) */}
        {l1 && <line x1={14} y1={43} x2={74} y2={43} stroke="#1e5b6b" strokeWidth={4} />}
        {/* L2 top (long edge) */}
        {l2 && <line x1={14} y1={11} x2={74} y2={11} stroke="#1e5b6b" strokeWidth={4} />}
        {/* W1 left (short edge) */}
        {w1 && <line x1={14} y1={11} x2={14} y2={43} stroke="#1e5b6b" strokeWidth={4} />}
        {/* W2 right (short edge) */}
        {w2 && <line x1={74} y1={11} x2={74} y2={43} stroke="#1e5b6b" strokeWidth={4} />}

        {l2 && (
          <text x={44} y={8} textAnchor="middle" fontSize={7.5} fill="#1e5b6b" fontWeight={700}>
            {l2}
          </text>
        )}
        {l1 && (
          <text x={44} y={52} textAnchor="middle" fontSize={7.5} fill="#1e5b6b" fontWeight={700}>
            {l1}
          </text>
        )}
        {w1 && (
          <text x={10} y={29} textAnchor="end" fontSize={6.8} fill="#1e5b6b" fontWeight={700}>
            {w1}
          </text>
        )}
        {w2 && (
          <text x={78} y={29} textAnchor="start" fontSize={6.8} fill="#1e5b6b" fontWeight={700}>
            {w2}
          </text>
        )}
      </svg>
    </div>
  );
}

export function StickerLabelsCard({
  part,
  matName,
  bandMap,
  persianDigits,
  locale,
}: {
  part: Part;
  matName: string;
  bandMap: Map<string, EdgeBand>;
  persianDigits: boolean;
  locale: 'fa' | 'en';
}) {
  const grainTag = part.grain === 'length' ? 'L ↔' : part.grain === 'width' ? 'W ↕' : '—';
  const eTag = (id: string | null) => (id ? bandMap.get(id)?.code ?? 'EB' : '-');
  const qrPayload = `${part.label}|${part.unitCode}|${part.cut.length}x${part.cut.width}x${part.thickness}|${part.materialId}|${eTag(part.edges.L1)}/${eTag(part.edges.L2)}/${eTag(part.edges.W1)}/${eTag(part.edges.W2)}`;

  return (
    <div
      className="break-inside-avoid rounded-[4px] border border-[#b9b6ac] bg-white p-2.5 text-[#1e1d1a]"
      dir="rtl"
    >
      <div className="mb-1 flex items-center justify-between gap-2 border-b border-[#e2e0d8] pb-1">
        <span className="font-mono-tech text-xs font-bold text-[#1e5b6b]" dir="ltr">
          {part.label}
        </span>
        <span className="font-mono-tech rounded-[2px] bg-[#f1f0ec] px-1.5 py-0.5 text-[10px] font-semibold" dir="ltr">
          {part.unitCode}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-semibold">{part.nameLocalized[locale]}</div>
          <div className="truncate text-[10px] text-[#59564e]">
            {matName} · {formatNum(part.thickness, { persian: persianDigits, separator: false })}mm
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-tech text-sm font-bold" dir="ltr">
              {formatNum(part.cut.length, { persian: persianDigits, separator: false })} × {formatNum(part.cut.width, { persian: persianDigits, separator: false })}
            </span>
            <span className="font-mono-tech text-[10px] text-[#767268]" dir="ltr">
              {grainTag}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <EdgeBandDiagram edges={part.edges} bandMap={bandMap} />
          <PartQrSvg payload={qrPayload} size={44} />
        </div>
      </div>
    </div>
  );
}

interface StickerLabelsModalProps extends StickerLabelsProps {
  onPrintLabels: () => void;
  onClose: () => void;
}

export function StickerLabelsModal({
  projectName,
  parts,
  materials,
  edgeBands,
  persianDigits,
  locale,
  onPrintLabels,
  onClose,
}: StickerLabelsModalProps) {
  const [unitFilter, setUnitFilter] = useState('all');
  const [matFilter, setMatFilter] = useState('all');

  const matMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const bandMap = useMemo(() => new Map(edgeBands.map((b) => [b.id, b])), [edgeBands]);

  const unitCodes = useMemo(
    () => Array.from(new Set(parts.map((p) => p.unitCode))).sort(),
    [parts]
  );

  const filtered = useMemo(
    () =>
      parts.filter((p) => {
        if (unitFilter !== 'all' && p.unitCode !== unitFilter) return false;
        if (matFilter !== 'all' && p.materialId !== matFilter) return false;
        return true;
      }),
    [parts, unitFilter, matFilter]
  );

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" dir="rtl">
      <div
        className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[6px] border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-2.5"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Tag size={15} style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-semibold">اتیکت‌های برش قطعات ({filtered.length} برچسب)</h2>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>— {projectName}</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-[4px] p-1 hover:bg-[var(--bg-hover)]">
            <X size={16} />
          </button>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="rounded-[4px] border px-2 py-1 text-[11px]"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              <option value="all">همه یونیت‌ها</option>
              {unitCodes.map((uc) => (
                <option key={uc} value={uc}>
                  {uc}
                </option>
              ))}
            </select>
            <select
              value={matFilter}
              onChange={(e) => setMatFilter(e.target.value)}
              className="rounded-[4px] border px-2 py-1 text-[11px]"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              <option value="all">همه متریال‌ها</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name[locale]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={onPrintLabels}
            className="flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Printer size={14} />
            <span>چاپ برچسب‌ها (A4)</span>
          </button>
        </div>

        <div
          className="flex-1 overflow-auto p-4"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((part, idx) => (
              <StickerLabelsCard
                key={`${part.id}-${idx}`}
                part={part}
                matName={matMap.get(part.materialId)?.name[locale] ?? part.materialId}
                bandMap={bandMap}
                persianDigits={persianDigits}
                locale={locale}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Print-only A4 sticker sheet rendered when printMode === 'labels' */
export function PrintStickersSheet({
  projectName,
  parts,
  materials,
  edgeBands,
  persianDigits,
  locale,
}: StickerLabelsProps) {
  const matMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const bandMap = useMemo(() => new Map(edgeBands.map((b) => [b.id, b])), [edgeBands]);

  return (
    <div className="print-only p-4" dir="rtl">
      <div className="mb-3 flex items-center justify-between border-b border-[#333] pb-1.5 text-xs">
        <span className="font-bold">اتیکت‌های برش قطعات — {projectName}</span>
        <span>تعداد: {parts.length} قطعه</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {parts.map((part, idx) => (
          <StickerLabelsCard
            key={`${part.id}-${idx}`}
            part={part}
            matName={matMap.get(part.materialId)?.name[locale] ?? part.materialId}
            bandMap={bandMap}
            persianDigits={persianDigits}
            locale={locale}
          />
        ))}
      </div>
    </div>
  );
}
