import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Crosshair,
  Download,
  FileCode2,
  ListChecks,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Scissors,
  Search,
  Tag,
  Trash2,
  Unlock,
  Wrench,
} from 'lucide-react';
import {
  buildAllSheetsDxf,
  buildMachiningCsv,
  buildPanelDrillingDxf,
  buildSheetDxf,
  calculateTierHardwareTotal,
  detectActiveBrandTier,
  HARDWARE_BRAND_TIERS,
  type AggregatedPartRow,
  type CostingSettings,
  type DrillOpKind,
  type EdgeBand,
  type HardwareBrandTierId,
  type HardwareItem,
  type Material,
  type NestingResult,
  type NestingStrategy,
  type PanelMachiningMap,
  type Part,
  type PartOverride,
  type ReusableOffcut,
  type RoomErgonomicsReport,
  type Warning,
} from '../core';
import type { EdgeBandSummaryRow, HardwareSummaryRow } from '../core/cutlist';
import type { CostBreakdown } from '../core/costing';
import type { ReportScope, RoomBreakdownRow, SavedOffcut } from '../store/useProjectStore';
import { formatCurrency, formatNum, normalizeDigits } from '../i18n/format';
import type { Messages } from '../i18n/messages';

export type DrawerTab = 'cutlist' | 'hardware' | 'nesting' | 'drilling' | 'ergonomics' | 'cost' | 'warnings';

interface BottomDrawerProps {
  open: boolean;
  onToggleOpen: () => void;
  activeTab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  allParts: Part[];
  aggregated: AggregatedPartRow[];
  edgeSummary: EdgeBandSummaryRow[];
  hardwareSummary: HardwareSummaryRow[];
  nesting: NestingResult;
  machiningMaps: PanelMachiningMap[];
  nestingStrategy: NestingStrategy;
  onChangeNestingStrategy: (strategy: NestingStrategy) => void;
  savedOffcuts: SavedOffcut[];
  useSavedOffcuts: boolean;
  onToggleUseSavedOffcuts: () => void;
  onSaveOffcut: (offcut: ReusableOffcut) => void;
  onAddManualOffcut: (materialId: string, w: number, h: number, note?: string) => void;
  onConsumeUsedOffcuts: () => void;
  onConfirmOffcut?: (id: string) => void;
  activeProjectId?: string;
  onRemoveOffcut: (id: string) => void;
  onClearOffcuts: () => void;
  onUpsertPartOverride: (unitId: string, override: PartOverride) => void;
  onClearPartOverride: (unitId: string, panelId: string) => void;
  cost: CostBreakdown;
  warnings: Warning[];
  ergonomics: RoomErgonomicsReport;
  materials: Material[];
  edgeBands: EdgeBand[];
  costingSettings: CostingSettings;
  currency: 'toman' | 'rial';
  persianDigits: boolean;
  locale: 'fa' | 'en';
  onUpdateCosting: (patch: Partial<CostingSettings>) => void;
  onSelectUnitById: (unitId: string) => void;
  onSelectPlacementById: (placementId: string) => void;
  reportScope?: ReportScope;
  roomBreakdown?: RoomBreakdownRow[];
  onSwitchRoom?: (roomId: string) => void;
  hardwareBrandTier?: HardwareBrandTierId | 'custom';
  hardwareCatalog?: HardwareItem[];
  onApplyHardwareBrandTier?: (tierId: HardwareBrandTierId) => void;
  onOpenPrint: () => void;
  onOpenLabels: () => void;
  t: Messages;
}

export function BottomDrawer({
  open,
  onToggleOpen,
  activeTab,
  onChangeTab,
  allParts,
  aggregated,
  edgeSummary,
  hardwareSummary,
  nesting,
  machiningMaps,
  nestingStrategy,
  onChangeNestingStrategy,
  savedOffcuts,
  useSavedOffcuts,
  onToggleUseSavedOffcuts,
  onSaveOffcut,
  onAddManualOffcut,
  onConsumeUsedOffcuts,
  onConfirmOffcut,
  activeProjectId,
  onRemoveOffcut,
  onClearOffcuts,
  onUpsertPartOverride,
  onClearPartOverride,
  cost,
  warnings,
  ergonomics,
  materials,
  edgeBands,
  costingSettings,
  currency,
  persianDigits,
  locale,
  onUpdateCosting,
  onSelectUnitById,
  onSelectPlacementById,
  reportScope = 'room',
  roomBreakdown = [],
  onSwitchRoom,
  hardwareBrandTier,
  hardwareCatalog,
  onApplyHardwareBrandTier,
  onOpenPrint,
  onOpenLabels,
  t,
}: BottomDrawerProps) {
  const [grouped, setGrouped] = useState(true);
  const [search, setSearch] = useState('');
  const [matFilter, setMatFilter] = useState('all');
  const [sheetIdx, setSheetIdx] = useState(0);
  const [cutStepFilter, setCutStepFilter] = useState<'all' | number>('all');
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    cutLength: string;
    cutWidth: string;
    materialId: string;
    note: string;
  }>({ cutLength: '', cutWidth: '', materialId: '', note: '' });
  const [drillSearch, setDrillSearch] = useState('');
  const [selectedDrillId, setSelectedDrillId] = useState<string | null>(null);
  const [drillLayers, setDrillLayers] = useState({
    hinge: true,
    shelfPin: true,
    joinery: true,
    slide: true,
    groove: true,
  });
  const [ergoFilter, setErgoFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [offcutMatId, setOffcutMatId] = useState<string>(() => materials[0]?.id ?? 'mat-mel-white-16');
  const [offcutW, setOffcutW] = useState('1200');
  const [offcutH, setOffcutH] = useState('600');

  const filteredMachining = useMemo(() => {
    const q = drillSearch.trim().toLowerCase();
    if (!q) return machiningMaps;
    return machiningMaps.filter(
      (m) =>
        m.label.toLowerCase().includes(q) ||
        m.unitCode.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q)
    );
  }, [machiningMaps, drillSearch]);

  const activeMachining = useMemo(() => {
    if (filteredMachining.length === 0) return null;
    return filteredMachining.find((m) => m.partId === selectedDrillId) ?? filteredMachining[0];
  }, [filteredMachining, selectedDrillId]);

  const isHoleVisible = (kind: DrillOpKind) => {
    if (kind === 'hinge-cup' || kind === 'hinge-plate') return drillLayers.hinge;
    if (kind === 'shelf-pin') return drillLayers.shelfPin;
    if (kind === 'slide-pilot') return drillLayers.slide;
    return drillLayers.joinery;
  };

  const holeColor = (kind: DrillOpKind) => {
    if (kind === 'hinge-cup') return '#b4362a';
    if (kind === 'hinge-plate') return '#c97a16';
    if (kind === 'shelf-pin') return '#1e5b6b';
    if (kind === 'slide-pilot') return '#6b4ba1';
    return '#226640';
  };

  const bandMap = useMemo(() => new Map(edgeBands.map((b) => [b.id, b])), [edgeBands]);
  const matMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const partById = useMemo(() => new Map(allParts.map((p) => [p.id, p])), [allParts]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = grouped
      ? aggregated
      : allParts.map((p): AggregatedPartRow => {
          const m = matMap.get(p.materialId);
          return {
            key: p.id,
            label: p.label,
            labels: [p.label],
            unitCodes: [p.unitCode],
            name: p.name,
            nameLocalized: p.nameLocalized,
            role: p.role,
            materialId: p.materialId,
            materialName: m?.name[locale] ?? p.materialId,
            materialCode: m?.code ?? p.materialId,
            thickness: p.thickness,
            finishedLength: p.finished.length,
            finishedWidth: p.finished.width,
            cutLength: p.cut.length,
            cutWidth: p.cut.width,
            qty: p.qty,
            grain: p.grain,
            canRotate: !(m?.grain && p.grain !== 'none'),
            edges: p.edges,
            note: p.note ?? '',
            areaM2: (p.cut.length * p.cut.width) / 1_000_000,
          };
        });

    return list.filter((r) => {
      if (matFilter !== 'all' && r.materialId !== matFilter) return false;
      if (!q) return true;
      return (
        r.label.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.unitCodes.join(' ').toLowerCase().includes(q) ||
        r.materialName.toLowerCase().includes(q)
      );
    });
  }, [grouped, aggregated, allParts, matMap, search, matFilter, locale]);

  const fmtEdges = (e: AggregatedPartRow['edges']) => {
    const tag = (id: string | null) => (id ? bandMap.get(id)?.code ?? 'EB' : '-');
    return `${tag(e.L1)} / ${tag(e.L2)} / ${tag(e.W1)} / ${tag(e.W2)}`;
  };

  const activeSheet = nesting.sheets[Math.min(sheetIdx, Math.max(0, nesting.sheets.length - 1))];

  const triggerTextDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadSheetSvg = () => {
    if (!activeSheet) return;
    const svgEl = document.getElementById('nesting-active-svg');
    if (!svgEl) return;
    triggerTextDownload(
      svgEl.outerHTML,
      `sheet-${activeSheet.materialId}-${activeSheet.index}.svg`,
      'image/svg+xml;charset=utf-8'
    );
  };

  const downloadSheetDxf = () => {
    if (!activeSheet) return;
    triggerTextDownload(
      buildSheetDxf(activeSheet),
      `sheet-${activeSheet.materialId}-${activeSheet.index}.dxf`,
      'application/dxf;charset=utf-8'
    );
  };

  const downloadAllDxf = () => {
    if (nesting.sheets.length === 0) return;
    triggerTextDownload(
      buildAllSheetsDxf(nesting.sheets),
      'onicabinet-all-sheets.dxf',
      'application/dxf;charset=utf-8'
    );
  };

  const startEditPart = (p: Part) => {
    setEditingPartId(p.id);
    setEditDraft({
      cutLength: String(p.cut.length),
      cutWidth: String(p.cut.width),
      materialId: p.materialId,
      note: p.note ?? '',
    });
  };

  const saveEditPart = (p: Part) => {
    const len = Number(normalizeDigits(editDraft.cutLength));
    const wid = Number(normalizeDigits(editDraft.cutWidth));
    onUpsertPartOverride(p.unitId, {
      panelId: p.panelId,
      cutLength: Number.isFinite(len) && len > 0 ? Math.round(len) : p.cut.length,
      cutWidth: Number.isFinite(wid) && wid > 0 ? Math.round(wid) : p.cut.width,
      materialId: editDraft.materialId || p.materialId,
      note: editDraft.note.trim(),
      locked: true,
    });
    setEditingPartId(null);
  };

  return (
    <section
      className="no-print flex shrink-0 flex-col border-t transition-all"
      style={{
        height: open ? 276 : 36,
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Drawer tab bar */}
      <div
        className="flex h-9 shrink-0 items-center justify-between border-b px-2"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {(
            [
              { id: 'cutlist', label: t.tabCutlist, Icon: ListChecks, count: allParts.length },
              { id: 'hardware', label: t.tabHardware, Icon: Wrench, count: hardwareSummary.length },
              { id: 'nesting', label: t.tabNesting, Icon: Scissors, count: nesting.sheets.length },
              { id: 'drilling', label: 'سوراخ‌کاری CNC', Icon: Crosshair, count: machiningMaps.length },
              {
                id: 'ergonomics',
                label: locale === 'fa' ? 'ارگونومی' : 'Ergonomics',
                Icon: Activity,
                count: ergonomics.score,
              },
              { id: 'cost', label: t.tabCost, Icon: Coins, count: undefined },
              { id: 'warnings', label: t.tabWarnings, Icon: AlertTriangle, count: warnings.length },
            ] as const
          ).map(({ id, label, Icon, count }) => {
            const active = activeTab === id && open;
            const isWarn = id === 'warnings' && warnings.length > 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onChangeTab(id);
                  if (!open) onToggleOpen();
                }}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors"
                style={
                  active
                    ? { backgroundColor: 'var(--bg-surface)', color: isWarn ? 'var(--status-warning)' : 'var(--accent)' }
                    : { color: isWarn ? 'var(--status-warning)' : 'var(--text-secondary)' }
                }
              >
                <Icon size={13} />
                <span>{label}</span>
                {count !== undefined && (
                  <span className="font-mono-tech text-[10px] opacity-75">
                    {formatNum(count, { persian: persianDigits, separator: false })}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          {reportScope === 'project' && roomBreakdown.length > 1 && (
            <span
              className="hidden rounded-[3px] border px-1.5 py-0.5 text-[10px] font-medium lg:inline"
              style={{
                borderColor: 'var(--accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {locale === 'fa'
                ? `کل پروژه (${formatNum(roomBreakdown.length, { persian: persianDigits, separator: false })} فضا)`
                : `All (${roomBreakdown.length} spaces)`}
            </span>
          )}
          <div className="hidden items-center gap-2 text-[11px] sm:flex" style={{ color: 'var(--text-secondary)' }}>
            <span className="font-mono-tech">
              {formatNum(cost.totalPartsAreaM2, { persian: persianDigits, decimals: 2 })} m²
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tech font-medium" style={{ color: 'var(--text-primary)' }}>
              {formatCurrency(cost.grandTotal, currency, persianDigits, locale)}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenPrint}
            title={t.printPdf}
            className="flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11px] hover:bg-[var(--bg-surface)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Printer size={13} />
            <span className="hidden md:inline">{t.printPdf}</span>
          </button>
          <button
            type="button"
            onClick={onToggleOpen}
            className="rounded-[4px] p-1 hover:bg-[var(--bg-surface)]"
            style={{ color: 'var(--text-secondary)' }}
            aria-label="Toggle Drawer"
          >
            {open ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
        </div>
      </div>

      {/* Drawer body */}
      {open && (
        <div className="flex-1 overflow-auto">
          {activeTab === 'cutlist' && (
            <div className="flex h-full flex-col">
              <div
                className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-xs"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={12} className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 opacity-50" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t.searchParts}
                      className="w-48 rounded-[4px] border py-1 pr-7 pl-2 text-[11px]"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <select
                    value={matFilter}
                    onChange={(e) => setMatFilter(e.target.value)}
                    className="rounded-[4px] border px-2 py-1 text-[11px]"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="all">{t.allMaterials}</option>
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name[locale]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1 rounded-[4px] border p-0.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}>
                  <button
                    type="button"
                    onClick={() => setGrouped(true)}
                    className="rounded-[3px] px-2 py-0.5 text-[11px]"
                    style={grouped ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' } : { color: 'var(--text-secondary)' }}
                  >
                    {t.aggregateToggle}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGrouped(false)}
                    className="rounded-[3px] px-2 py-0.5 text-[11px]"
                    style={!grouped ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' } : { color: 'var(--text-secondary)' }}
                  >
                    {t.disaggregateToggle}
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0" style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <th className="px-2.5 py-1.5 text-start font-medium">{t.colLabel}</th>
                      <th className="px-2 py-1.5 text-start font-medium">{t.colUnit}</th>
                      <th className="px-2 py-1.5 text-start font-medium">{t.colName}</th>
                      <th className="px-2 py-1.5 text-start font-medium">{t.colMaterial}</th>
                      <th className="px-2 py-1.5 text-end font-medium">{t.colThickness}</th>
                      <th className="px-2 py-1.5 text-end font-medium">{t.colLength}</th>
                      <th className="px-2 py-1.5 text-end font-medium">{t.colWidth}</th>
                      <th className="px-2 py-1.5 text-end font-medium">{t.colQty}</th>
                      <th className="px-2 py-1.5 text-center font-medium">{t.colGrain}</th>
                      <th className="px-2 py-1.5 text-start font-medium">{t.colEdges} (L1/L2/W1/W2)</th>
                      <th className="px-2 py-1.5 text-start font-medium">{t.colNote}</th>
                      {!grouped && <th className="px-2 py-1.5 text-center font-medium">قفل / ویرایش</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, rowIdx) => {
                      const rawPart = !grouped ? partById.get(r.key) : undefined;
                      const isEditing = rawPart && editingPartId === rawPart.id;
                      return (
                        <tr
                          key={`${r.key}-${rowIdx}`}
                          className="border-b transition-colors hover:bg-[var(--bg-canvas)]"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: rawPart?.locked ? 'var(--accent-soft)' : undefined,
                          }}
                        >
                          <td className="font-mono-tech px-2.5 py-1" dir="ltr">
                            <span className="inline-flex items-center gap-1">
                              {rawPart?.locked && <Lock size={10} style={{ color: 'var(--accent)' }} />}
                              {r.label}
                            </span>
                          </td>
                          <td className="font-mono-tech px-2 py-1" dir="ltr" style={{ color: 'var(--accent)' }}>{r.unitCodes.join(',')}</td>
                          <td className="px-2 py-1 font-medium">{r.nameLocalized[locale]}</td>
                          <td className="px-2 py-1" style={{ color: 'var(--text-secondary)' }}>
                            {isEditing ? (
                              <select
                                value={editDraft.materialId}
                                onChange={(e) => setEditDraft((d) => ({ ...d, materialId: e.target.value }))}
                                className="rounded-[3px] border px-1 py-0.5 text-[10px]"
                                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                              >
                                {materials.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name[locale]}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              r.materialName
                            )}
                          </td>
                          <td className="font-mono-tech px-2 py-1 text-end" dir="ltr">{formatNum(r.thickness, { persian: persianDigits, separator: false })}</td>
                          <td className="font-mono-tech px-2 py-1 text-end font-semibold" dir="ltr">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.cutLength}
                                onChange={(e) => setEditDraft((d) => ({ ...d, cutLength: e.target.value }))}
                                className="w-14 rounded-[3px] border px-1 py-0.5 text-end text-[10px]"
                                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--accent)' }}
                              />
                            ) : (
                              formatNum(r.cutLength, { persian: persianDigits, separator: false })
                            )}
                          </td>
                          <td className="font-mono-tech px-2 py-1 text-end font-semibold" dir="ltr">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.cutWidth}
                                onChange={(e) => setEditDraft((d) => ({ ...d, cutWidth: e.target.value }))}
                                className="w-14 rounded-[3px] border px-1 py-0.5 text-end text-[10px]"
                                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--accent)' }}
                              />
                            ) : (
                              formatNum(r.cutWidth, { persian: persianDigits, separator: false })
                            )}
                          </td>
                          <td className="font-mono-tech px-2 py-1 text-end font-semibold" dir="ltr">{formatNum(r.qty, { persian: persianDigits, separator: false })}</td>
                          <td className="font-mono-tech px-2 py-1 text-center" dir="ltr">{r.grain === 'length' ? 'L' : r.grain === 'width' ? 'W' : '—'}</td>
                          <td className="font-mono-tech px-2 py-1 text-[10px]" dir="ltr" style={{ color: 'var(--text-secondary)' }}>{fmtEdges(r.edges)}</td>
                          <td className="px-2 py-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.note}
                                onChange={(e) => setEditDraft((d) => ({ ...d, note: e.target.value }))}
                                placeholder="یادداشت..."
                                className="w-24 rounded-[3px] border px-1 py-0.5 text-[10px]"
                                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                              />
                            ) : (
                              r.note
                            )}
                          </td>
                          {!grouped && rawPart && (
                            <td className="px-2 py-1 text-center">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => saveEditPart(rawPart)}
                                    className="rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium"
                                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                                  >
                                    ثبت
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingPartId(null)}
                                    className="rounded-[3px] border px-1.5 py-0.5 text-[10px]"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  >
                                    لغو
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEditPart(rawPart)}
                                    title="ویرایش دستی ابعاد برش"
                                    className="rounded-[3px] p-0.5 hover:bg-[var(--bg-panel)]"
                                    style={{ color: 'var(--text-secondary)' }}
                                  >
                                    <Pencil size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpsertPartOverride(rawPart.unitId, {
                                        panelId: rawPart.panelId,
                                        cutLength: rawPart.cut.length,
                                        cutWidth: rawPart.cut.width,
                                        materialId: rawPart.materialId,
                                        note: rawPart.note,
                                        locked: !rawPart.locked,
                                      })
                                    }
                                    title={rawPart.locked ? 'باز کردن قفل قطعه' : 'قفل کردن قطعه'}
                                    className="rounded-[3px] p-0.5 hover:bg-[var(--bg-panel)]"
                                    style={{ color: rawPart.locked ? 'var(--accent)' : 'var(--text-muted)' }}
                                  >
                                    {rawPart.locked ? <Lock size={11} /> : <Unlock size={11} />}
                                  </button>
                                  {(rawPart.overridden || rawPart.locked) && (
                                    <button
                                      type="button"
                                      onClick={() => onClearPartOverride(rawPart.unitId, rawPart.panelId)}
                                      title="بازگشت به محاسبه پارامتریک"
                                      className="rounded-[3px] p-0.5 hover:bg-[var(--bg-panel)]"
                                      style={{ color: 'var(--status-warning)' }}
                                    >
                                      <RotateCcw size={11} />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'hardware' && (() => {
            const activeTier: HardwareBrandTierId | 'custom' =
              hardwareBrandTier ?? (hardwareCatalog ? detectActiveBrandTier(hardwareCatalog) : 'custom');
            const activeHwTotal = Math.round(
              hardwareSummary.reduce((sum, h) => sum + h.qty * h.price, 0)
            );
            return (
              <div className="flex flex-col gap-3 p-3">
                {onApplyHardwareBrandTier && (
                  <div
                    className="rounded-[5px] border p-2.5"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {locale === 'fa'
                            ? 'پکیج برند یراق‌آلات (مقایسه زنده هزینه)'
                            : 'Hardware Brand Tier (Live Comparison)'}
                        </span>
                        {activeTier === 'custom' && (
                          <span
                            className="rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-secondary)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            {locale === 'fa' ? 'سفارشی' : 'Custom'}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {locale === 'fa' ? 'جمع یراق فعلی: ' : 'Current Total: '}
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {formatCurrency(activeHwTotal, currency, persianDigits, locale)}
                        </strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                      {HARDWARE_BRAND_TIERS.map((tier) => {
                        const tierTotal = calculateTierHardwareTotal(hardwareSummary, tier.id);
                        const delta = tierTotal - activeHwTotal;
                        const isActive = activeTier === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => onApplyHardwareBrandTier(tier.id)}
                            className="flex flex-col items-start justify-between rounded-[4px] border p-2.5 text-start transition-colors"
                            style={{
                              backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-surface)',
                              borderColor: isActive ? 'var(--accent)' : 'var(--border-subtle)',
                              boxShadow: isActive ? `inset 0 0 0 1px var(--accent)` : undefined,
                            }}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span
                                className="flex items-center gap-1.5 text-xs font-semibold"
                                style={{ color: isActive ? 'var(--accent)' : 'var(--text-primary)' }}
                              >
                                <span
                                  className="inline-block h-2 w-2 rounded-full"
                                  style={{ backgroundColor: tier.accentColor }}
                                />
                                {tier.name[locale]}
                              </span>
                              <span
                                className="rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium"
                                style={
                                  isActive
                                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                                    : { backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }
                                }
                              >
                                {isActive
                                  ? locale === 'fa'
                                    ? 'فعال'
                                    : 'Active'
                                  : locale === 'fa'
                                    ? 'اعمال پکیج'
                                    : 'Apply'}
                              </span>
                            </div>

                            <div className="mt-1 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                              {tier.brandNote[locale]} · {tier.warranty[locale]}
                            </div>

                            <div className="mt-2 flex w-full items-baseline justify-between gap-2">
                              <span className="font-mono-tech text-xs font-semibold" dir="ltr">
                                {formatCurrency(tierTotal, currency, persianDigits, locale)}
                              </span>
                              <span
                                className="font-mono-tech text-[10px] font-medium"
                                dir="ltr"
                                style={{
                                  color:
                                    delta === 0
                                      ? 'var(--text-secondary)'
                                      : delta < 0
                                        ? 'var(--status-success)'
                                        : 'var(--status-warning)',
                                }}
                              >
                                {delta === 0
                                  ? locale === 'fa'
                                    ? 'بدون تغییر'
                                    : 'Same'
                                  : `${delta > 0 ? '+' : '−'}${formatCurrency(
                                      Math.abs(delta),
                                      currency,
                                      persianDigits,
                                      locale
                                    )}`}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <h4 className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      یراق‌آلات پروژه
                    </h4>
                    <table className="w-full border-collapse text-[11px]">
                      <thead style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}>
                        <tr>
                          <th className="px-2 py-1 text-start font-medium">کد</th>
                          <th className="px-2 py-1 text-start font-medium">شرح</th>
                          <th className="px-2 py-1 text-end font-medium">تعداد</th>
                          <th className="px-2 py-1 text-end font-medium">مبلغ کل</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hardwareSummary.map((h) => (
                          <tr key={h.itemId} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                            <td className="font-mono-tech px-2 py-1.5" dir="ltr">{h.code}</td>
                            <td className="px-2 py-1.5">{h.name}</td>
                            <td className="font-mono-tech px-2 py-1.5 text-end font-semibold" dir="ltr">
                              {formatNum(h.qty, { persian: persianDigits, separator: false })} {h.unit}
                            </td>
                            <td className="font-mono-tech px-2 py-1.5 text-end" dir="ltr">
                              {formatCurrency(h.qty * h.price, currency, persianDigits, locale)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
              <div>
                <h4 className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  متراژ نوار لبه‌چسب (با {costingSettings.edgeWastePercent}% اتلاف)
                </h4>
                <table className="w-full border-collapse text-[11px]">
                  <thead style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}>
                    <tr>
                      <th className="px-2 py-1 text-start font-medium">کد</th>
                      <th className="px-2 py-1 text-start font-medium">نوار</th>
                      <th className="px-2 py-1 text-end font-medium">خالص (m)</th>
                      <th className="px-2 py-1 text-end font-medium">مصرفی (m)</th>
                      <th className="px-2 py-1 text-end font-medium">مبلغ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {edgeSummary.map((eb) => (
                      <tr key={eb.bandId} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="font-mono-tech px-2 py-1.5" dir="ltr">{eb.code}</td>
                        <td className="px-2 py-1.5">{eb.name}</td>
                        <td className="font-mono-tech px-2 py-1.5 text-end" dir="ltr">{eb.netMeters}</td>
                        <td className="font-mono-tech px-2 py-1.5 text-end font-semibold" dir="ltr">{eb.totalMeters}</td>
                        <td className="font-mono-tech px-2 py-1.5 text-end" dir="ltr">
                          {formatCurrency(eb.totalMeters * eb.pricePerMeter, currency, persianDigits, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
              </div>
            );
          })()}

          {activeTab === 'nesting' && (
            <div className="flex h-full flex-col gap-2 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {nesting.sheets.map((s, idx) => (
                    <button
                      key={`${s.materialId}-${s.index}`}
                      type="button"
                      onClick={() => {
                        setSheetIdx(idx);
                        setCutStepFilter('all');
                      }}
                      className="whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px]"
                      style={
                        idx === sheetIdx
                          ? { backgroundColor: s.isOffcut ? 'var(--status-success)' : 'var(--accent)', color: '#ffffff', borderColor: s.isOffcut ? 'var(--status-success)' : 'var(--accent)' }
                          : s.isOffcut
                            ? { borderColor: 'var(--status-success)', color: 'var(--status-success)', backgroundColor: 'var(--status-success-bg)' }
                            : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                      }
                    >
                      {s.isOffcut ? '♻ تیکه‌ورق ' : ''}{s.materialName.split(' ')[0]} #{s.index} ({s.utilizationPercent}%)
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {/* Strategy selector */}
                  <div
                    className="flex items-center gap-0.5 rounded-[4px] border p-0.5"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
                  >
                    {(
                      [
                        { id: 'balanced', label: 'متعادل' },
                        { id: 'rip-first', label: 'طولی اول' },
                        { id: 'cross-first', label: 'عرضی اول' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onChangeNestingStrategy(st.id)}
                        className="rounded-[3px] px-1.5 py-0.5 text-[10px] font-medium"
                        style={
                          nestingStrategy === st.id
                            ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                            : { color: 'var(--text-secondary)' }
                        }
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onToggleUseSavedOffcuts}
                    title="استفاده خودکار از تیکه‌ورق‌های انبار قبل از برش ورق نو"
                    className="flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[10px] font-medium transition-colors"
                    style={
                      useSavedOffcuts
                        ? { borderColor: 'var(--status-success)', color: 'var(--status-success)', backgroundColor: 'var(--status-success-bg)' }
                        : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                    }
                  >
                    <span>♻ انبار پرت ({savedOffcuts.length})</span>
                    {nesting.savedAreaM2 > 0 && (
                      <span className="font-mono-tech" dir="ltr">-{nesting.savedAreaM2}m²</span>
                    )}
                  </button>
                  <span>{t.sheetCount}: <strong className="font-mono-tech" style={{ color: 'var(--text-primary)' }}>{Object.values(nesting.sheetsByMaterial).reduce((a, b) => a + b, 0)}</strong></span>
                  <span>{t.utilization}: <strong className="font-mono-tech" style={{ color: 'var(--status-success)' }}>{nesting.overallUtilizationPercent}%</strong></span>
                  <button
                    type="button"
                    onClick={onOpenLabels}
                    className="flex items-center gap-1 rounded-[4px] border px-2 py-0.5 font-medium hover:bg-[var(--bg-panel)]"
                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
                  >
                    <Tag size={12} />
                    <span>چاپ اتیکت برش</span>
                  </button>
                  {activeSheet && (
                    <>
                      <button
                        type="button"
                        onClick={downloadSheetSvg}
                        className="flex items-center gap-1 rounded-[4px] border px-2 py-0.5 hover:bg-[var(--bg-panel)]"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        <Download size={12} />
                        <span>SVG</span>
                      </button>
                      <button
                        type="button"
                        onClick={downloadSheetDxf}
                        title="دانلود DXF این ورق"
                        className="flex items-center gap-1 rounded-[4px] border px-2 py-0.5 hover:bg-[var(--bg-panel)]"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        <FileCode2 size={12} />
                        <span>DXF</span>
                      </button>
                      <button
                        type="button"
                        onClick={downloadAllDxf}
                        title="دانلود DXF همه ورق‌ها"
                        className="flex items-center gap-1 rounded-[4px] border px-2 py-0.5 hover:bg-[var(--bg-panel)]"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        <FileCode2 size={12} />
                        <span>DXF همه</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {activeSheet ? (
                <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 md:grid-cols-12">
                  {/* Active nesting SVG with guillotine cut-line highlights */}
                  <div
                    className="flex min-h-0 items-center justify-center overflow-hidden rounded-[4px] border p-2 md:col-span-8"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                    dir="ltr"
                  >
                    <svg
                      id="nesting-active-svg"
                      viewBox={`0 0 ${activeSheet.sheetLength} ${activeSheet.sheetWidth}`}
                      className="h-full max-h-[175px] w-full"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        border: activeSheet.isOffcut ? '2px dashed var(--status-success)' : '1px solid var(--border-strong)',
                      }}
                    >
                      {/* Sheet trim border */}
                      <rect
                        x={activeSheet.trim.left}
                        y={activeSheet.trim.top}
                        width={activeSheet.sheetLength - activeSheet.trim.left - activeSheet.trim.right}
                        height={activeSheet.sheetWidth - activeSheet.trim.top - activeSheet.trim.bottom}
                        fill="none"
                        stroke="#9a978c"
                        strokeDasharray="16 12"
                        strokeWidth={4}
                      />
                      {/* Placed parts */}
                      {activeSheet.placements.map((r, rIdx) => (
                        <g key={`${r.partId}-${rIdx}`}>
                          <rect
                            x={r.x}
                            y={r.y}
                            width={r.w}
                            height={r.h}
                            fill={activeSheet.materialColor}
                            stroke="#1e5b6b"
                            strokeWidth={4}
                            fillOpacity={cutStepFilter === 'all' ? 1 : 0.78}
                          />
                          {r.w > 180 && r.h > 90 && (
                            <>
                              <text
                                x={r.x + r.w / 2}
                                y={r.y + r.h / 2 - 12}
                                textAnchor="middle"
                                fontSize={Math.min(54, r.h * 0.28)}
                                fontWeight={600}
                                fill="#1e1d1a"
                                style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 8 }}
                              >
                                {r.label}
                              </text>
                              <text
                                x={r.x + r.w / 2}
                                y={r.y + r.h / 2 + 34}
                                textAnchor="middle"
                                fontSize={Math.min(40, r.h * 0.22)}
                                fill="#33322e"
                                style={{ paintOrder: 'stroke', stroke: '#ffffff', strokeWidth: 6 }}
                              >
                                {Math.round(r.w)}×{Math.round(r.h)}
                              </text>
                            </>
                          )}
                        </g>
                      ))}

                      {/* Faint guillotine cut lines for all steps */}
                      {activeSheet.cutSteps.map((cs) => {
                        const isActive = cutStepFilter === cs.step;
                        const x1 = cs.axis === 'V' ? cs.pos : cs.start;
                        const y1 = cs.axis === 'V' ? cs.start : cs.pos;
                        const x2 = cs.axis === 'V' ? cs.pos : cs.end;
                        const y2 = cs.axis === 'V' ? cs.end : cs.pos;
                        if (isActive) return null;
                        return (
                          <line
                            key={`cut-${cs.step}`}
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke="#b4362a"
                            strokeWidth={cutStepFilter === 'all' ? 4 : 3}
                            strokeOpacity={cutStepFilter === 'all' ? 0.32 : 0.16}
                            strokeDasharray="18 14"
                          />
                        );
                      })}

                      {/* Active guillotine cut line highlight */}
                      {typeof cutStepFilter === 'number' && (() => {
                        const cs = activeSheet.cutSteps.find((c) => c.step === cutStepFilter);
                        if (!cs) return null;
                        const x1 = cs.axis === 'V' ? cs.pos : cs.start;
                        const y1 = cs.axis === 'V' ? cs.start : cs.pos;
                        const x2 = cs.axis === 'V' ? cs.pos : cs.end;
                        const y2 = cs.axis === 'V' ? cs.end : cs.pos;
                        const mx = (x1 + x2) / 2;
                        const my = (y1 + y2) / 2;
                        return (
                          <g key={`active-cut-${cs.step}`}>
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke="#c92a2a"
                              strokeWidth={14}
                              strokeDasharray="38 22"
                            />
                            <rect
                              x={mx - 125}
                              y={my - 46}
                              width={250}
                              height={92}
                              rx={18}
                              fill="#c92a2a"
                            />
                            <text
                              x={mx}
                              y={my + 16}
                              textAnchor="middle"
                              fontSize={54}
                              fontWeight={700}
                              fill="#ffffff"
                            >
                              #{cs.step} {cs.axis}@{Math.round(cs.pos)}
                            </text>
                          </g>
                        );
                      })()}
                    </svg>
                  </div>

                  {/* Step-by-step guillotine cut sequence panel */}
                  <div
                    className="flex min-h-0 flex-col rounded-[4px] border md:col-span-4"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div
                      className="flex shrink-0 items-center justify-between border-b px-2 py-1 text-[11px]"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
                    >
                      <span className="font-semibold">ترتیب برش گیوتین ({activeSheet.cutSteps.length})</span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (activeSheet.cutSteps.length === 0) return;
                            setCutStepFilter((prev) => {
                              if (prev === 'all') return 1;
                              return prev > 1 ? prev - 1 : activeSheet.cutSteps.length;
                            });
                          }}
                          className="rounded-[3px] p-0.5 hover:bg-[var(--bg-surface)]"
                          title="گام قبلی"
                        >
                          <ChevronRight size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCutStepFilter('all')}
                          className="rounded-[3px] px-1.5 py-0.5 text-[10px]"
                          style={
                            cutStepFilter === 'all'
                              ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                              : { color: 'var(--text-secondary)' }
                          }
                        >
                          همه
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeSheet.cutSteps.length === 0) return;
                            setCutStepFilter((prev) => {
                              if (prev === 'all') return 1;
                              return prev < activeSheet.cutSteps.length ? prev + 1 : 1;
                            });
                          }}
                          className="rounded-[3px] p-0.5 hover:bg-[var(--bg-surface)]"
                          title="گام بعدی"
                        >
                          <ChevronLeft size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-auto">
                      {activeSheet.cutSteps.map((cs) => {
                        const isSel = cutStepFilter === cs.step;
                        return (
                          <button
                            key={cs.step}
                            type="button"
                            onClick={() => setCutStepFilter(isSel ? 'all' : cs.step)}
                            className="flex w-full items-center justify-between gap-2 border-b px-2 py-1 text-start text-[10px] transition-colors hover:bg-[var(--bg-canvas)]"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: isSel ? 'var(--status-error-bg)' : undefined,
                              color: isSel ? 'var(--status-error)' : 'var(--text-primary)',
                            }}
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className="font-mono-tech shrink-0 rounded-[3px] px-1 font-semibold"
                                style={{
                                  backgroundColor: isSel ? 'var(--status-error)' : 'var(--bg-panel)',
                                  color: isSel ? '#ffffff' : 'var(--text-secondary)',
                                }}
                                dir="ltr"
                              >
                                {cs.step}
                              </span>
                              <span className="truncate">{cs.note}</span>
                            </div>
                            <span className="font-mono-tech shrink-0 opacity-85" dir="ltr">
                              {cs.axis}@{Math.round(cs.pos)} ({cs.length}mm)
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>قطعه‌ای برای چیدمان وجود ندارد.</p>
              )}
              {nesting.unplacedParts.length > 0 && (
                <div className="text-[11px]" style={{ color: 'var(--status-error)' }}>
                  {t.unplacedLabel}: {nesting.unplacedParts.map((u) => `${u.label} (${u.length}×${u.width})`).join('، ')}
                </div>
              )}

              {/* Reusable offcuts tracking bar & manual workshop remnant inventory */}
              <div className="grid shrink-0 grid-cols-1 gap-2 border-t pt-2 text-[10px] md:grid-cols-2" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="rounded-[4px] border p-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}>
                  <div className="mb-1 flex items-center justify-between font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <span>پرت‌های قابل استفاده این پروژه ({nesting.reusableOffcuts.length})</span>
                  </div>
                  {nesting.reusableOffcuts.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)' }}>پرت بالای 200×200mm در این چیدمان ایجاد نشده است.</span>
                  ) : (
                    <div className="flex max-h-[54px] flex-wrap gap-1 overflow-auto">
                      {nesting.reusableOffcuts.slice(0, 12).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => onSaveOffcut(o)}
                          title="ذخیره در انبار پرت کارگاه"
                          className="inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 hover:border-[var(--accent)]"
                          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                        >
                          <Plus size={10} style={{ color: 'var(--accent)' }} />
                          <span className="font-mono-tech" dir="ltr">
                            #{o.sheetIndex} {Math.round(o.w)}×{Math.round(o.h)} ({o.areaM2.toFixed(2)}m²)
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="rounded-[4px] border p-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <span>انبار تیکه‌ورق کارگاه ({savedOffcuts.length})</span>
                    <div className="flex items-center gap-2">
                      {nesting.usedOffcutIds.length > 0 && (
                        <button
                          type="button"
                          onClick={onConsumeUsedOffcuts}
                          className="rounded-[3px] border px-1.5 py-0.5 text-[10px]"
                          style={{ borderColor: 'var(--status-success)', color: 'var(--status-success)', backgroundColor: 'var(--status-success-bg)' }}
                        >
                          کسر مصرف‌شده ({nesting.usedOffcutIds.length})
                        </button>
                      )}
                      {savedOffcuts.length > 0 && (
                        <button
                          type="button"
                          onClick={onClearOffcuts}
                          className="text-[10px] underline"
                          style={{ color: 'var(--status-error)' }}
                        >
                          پاک‌سازی
                        </button>
                      )}
                    </div>
                  </div>
                  {/* Manual remnant entry row */}
                  <div className="mb-1.5 flex items-center gap-1">
                    <select
                      value={offcutMatId}
                      onChange={(e) => setOffcutMatId(e.target.value)}
                      className="min-w-0 flex-1 rounded-[3px] border px-1 py-0.5 text-[10px]"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    >
                      {materials.filter((m) => !m.isCountertop).map((m) => (
                        <option key={m.id} value={m.id}>{m.code} · {m.name[locale]}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={offcutW}
                      onChange={(e) => setOffcutW(e.target.value)}
                      placeholder="L"
                      className="font-mono-tech w-12 rounded-[3px] border px-1 py-0.5 text-[10px]"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                    <span>×</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={offcutH}
                      onChange={(e) => setOffcutH(e.target.value)}
                      placeholder="W"
                      className="font-mono-tech w-12 rounded-[3px] border px-1 py-0.5 text-[10px]"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const w = Number(normalizeDigits(offcutW));
                        const h = Number(normalizeDigits(offcutH));
                        if (Number.isFinite(w) && Number.isFinite(h) && w >= 120 && h >= 120) {
                          onAddManualOffcut(offcutMatId || materials[0]?.id || 'mat-mel-white-16', w, h);
                        }
                      }}
                      title="افزودن تیکه‌ورق به انبار"
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border"
                      style={{ borderColor: 'var(--accent)', color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
                    >
                      <Plus size={11} />
                    </button>
                  </div>
                  {savedOffcuts.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)' }}>ابعاد پرت را وارد کنید یا از پرت‌های سمت راست ذخیره کنید.</span>
                  ) : (
                    <div className="flex max-h-[38px] flex-wrap gap-1 overflow-auto">
                      {savedOffcuts.map((o) => {
                        const isUsed = nesting.usedOffcutIds.includes(o.id);
                        const pendingSameProject =
                          Boolean(activeProjectId && o.sourceProjectId === activeProjectId && !o.confirmedCut);
                        return (
                          <span
                            key={o.id}
                            className="inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5"
                            style={
                              isUsed
                                ? { borderColor: 'var(--status-success)', backgroundColor: 'var(--status-success-bg)', color: 'var(--status-success)' }
                                : pendingSameProject
                                  ? { borderColor: 'var(--status-warning)', backgroundColor: 'var(--status-warning-bg)', color: 'var(--status-warning)' }
                                  : { borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }
                            }
                            title={
                              pendingSameProject
                                ? 'از همین پروژه ذخیره شده — تا تأیید برش استفاده نمی‌شود'
                                : undefined
                            }
                          >
                            <span className="font-mono-tech" dir="ltr">
                              {isUsed ? '✓ ' : pendingSameProject ? '⏳ ' : ''}{Math.round(o.w)}×{Math.round(o.h)}
                            </span>
                            {pendingSameProject && onConfirmOffcut && (
                              <button
                                type="button"
                                onClick={() => onConfirmOffcut(o.id)}
                                className="rounded bg-black/10 px-1 text-[9px] font-medium hover:bg-black/20"
                                title="تأیید برش و آزادسازی برای مصرف"
                              >
                                تأیید
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onRemoveOffcut(o.id)}
                              className="opacity-70 hover:opacity-100"
                              title="حذف"
                            >
                              <Trash2 size={9} />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'cost' && (
            <div className="grid h-full grid-cols-1 gap-4 p-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label className="flex flex-col gap-0.5">
                    <span style={{ color: 'var(--text-secondary)' }}>{t.wasteSheet}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={costingSettings.sheetWastePercent}
                      onChange={(e) => {
                        const n = Number(normalizeDigits(e.target.value));
                        if (Number.isFinite(n)) onUpdateCosting({ sheetWastePercent: n });
                      }}
                      className="font-mono-tech rounded-[4px] border px-2 py-1"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span style={{ color: 'var(--text-secondary)' }}>{t.wasteEdge}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={costingSettings.edgeWastePercent}
                      onChange={(e) => {
                        const n = Number(normalizeDigits(e.target.value));
                        if (Number.isFinite(n)) onUpdateCosting({ edgeWastePercent: n });
                      }}
                      className="font-mono-tech rounded-[4px] border px-2 py-1"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span style={{ color: 'var(--text-secondary)' }}>{t.laborMode}</span>
                    <select
                      value={costingSettings.laborMode}
                      onChange={(e) => onUpdateCosting({ laborMode: e.target.value as CostingSettings['laborMode'] })}
                      className="rounded-[4px] border px-1.5 py-1"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    >
                      <option value="perLinearMeter">{t.laborPerMeter}</option>
                      <option value="perUnit">{t.laborPerUnit}</option>
                      <option value="fixed">{t.laborFixed}</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span style={{ color: 'var(--text-secondary)' }}>{t.laborRate}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={costingSettings.laborRate}
                      onChange={(e) => {
                        const n = Number(normalizeDigits(e.target.value));
                        if (Number.isFinite(n)) onUpdateCosting({ laborRate: n });
                      }}
                      className="font-mono-tech rounded-[4px] border px-2 py-1"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span style={{ color: 'var(--text-secondary)' }}>{t.transport}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={costingSettings.transport}
                      onChange={(e) => {
                        const n = Number(normalizeDigits(e.target.value));
                        if (Number.isFinite(n)) onUpdateCosting({ transport: n });
                      }}
                      className="font-mono-tech rounded-[4px] border px-2 py-1"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span style={{ color: 'var(--text-secondary)' }}>{t.profitPercent}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={costingSettings.profitPercent}
                      onChange={(e) => {
                        const n = Number(normalizeDigits(e.target.value));
                        if (Number.isFinite(n)) onUpdateCosting({ profitPercent: n });
                      }}
                      className="font-mono-tech rounded-[4px] border px-2 py-1"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </label>
                  <label className="col-span-2 flex items-center gap-2 pt-1 text-[11px]">
                    <input
                      type="checkbox"
                      checked={costingSettings.useNestingSheetCount}
                      onChange={(e) => onUpdateCosting({ useNestingSheetCount: e.target.checked })}
                    />
                    <span>{t.useNestingSheets}</span>
                  </label>
                </div>
              </div>

              <div className="md:col-span-7">
                <table className="w-full border-collapse text-[11px]">
                  <tbody>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-1">{t.subtotalMaterials} ({cost.materialLines.reduce((s, m) => s + m.billedSheets, 0)} ورق)</td>
                      <td className="font-mono-tech py-1 text-end" dir="ltr">{formatCurrency(cost.materialsTotal, currency, persianDigits, locale)}</td>
                    </tr>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-1">{t.subtotalEdges}</td>
                      <td className="font-mono-tech py-1 text-end" dir="ltr">{formatCurrency(cost.edgeBandsTotal, currency, persianDigits, locale)}</td>
                    </tr>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-1">{t.subtotalHardware}</td>
                      <td className="font-mono-tech py-1 text-end" dir="ltr">{formatCurrency(cost.hardwareTotal, currency, persianDigits, locale)}</td>
                    </tr>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-1">{t.subtotalLabor} ({cost.laborBasisLabel})</td>
                      <td className="font-mono-tech py-1 text-end" dir="ltr">{formatCurrency(cost.laborTotal, currency, persianDigits, locale)}</td>
                    </tr>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-1">{t.transport}</td>
                      <td className="font-mono-tech py-1 text-end" dir="ltr">{formatCurrency(cost.transport, currency, persianDigits, locale)}</td>
                    </tr>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-1">{t.profitLine} ({costingSettings.profitPercent}%)</td>
                      <td className="font-mono-tech py-1 text-end" dir="ltr">{formatCurrency(cost.profitAmount, currency, persianDigits, locale)}</td>
                    </tr>
                    <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-1">{t.taxLine} ({costingSettings.taxPercent}%)</td>
                      <td className="font-mono-tech py-1 text-end" dir="ltr">{formatCurrency(cost.taxAmount, currency, persianDigits, locale)}</td>
                    </tr>
                    <tr className="text-sm font-bold" style={{ color: 'var(--accent)' }}>
                      <td className="pt-2">{t.grandTotal}</td>
                      <td className="font-mono-tech pt-2 text-end" dir="ltr">{formatCurrency(cost.grandTotal, currency, persianDigits, locale)}</td>
                    </tr>
                  </tbody>
                </table>

                {roomBreakdown.length > 1 && (
                  <div
                    className="mt-3 rounded-[4px] border p-2"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
                  >
                    <div className="mb-1.5 text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      {locale === 'fa'
                        ? 'تفکیک فضاها (تخمینی بر اساس ضریب پرت — جمع کل از چیدمان برش می‌آید)'
                        : 'Per-Space Estimate (waste-% basis; grand total uses sheet nesting)'}
                    </div>
                    <table className="w-full border-collapse text-[10px]">
                      <thead>
                        <tr className="border-b opacity-75" style={{ borderColor: 'var(--border-subtle)' }}>
                          <th className="py-1 text-start font-medium">{locale === 'fa' ? 'فضا' : 'Space'}</th>
                          <th className="py-1 text-end font-medium">{locale === 'fa' ? 'یونیت' : 'Units'}</th>
                          <th className="py-1 text-end font-medium">{locale === 'fa' ? 'متراژ' : 'm'}</th>
                          <th className="py-1 text-end font-medium">{locale === 'fa' ? 'قطعه' : 'Parts'}</th>
                          <th className="py-1 text-end font-medium">{locale === 'fa' ? 'برآورد' : 'Estimate'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {roomBreakdown.map((rb) => (
                          <tr
                            key={rb.roomId}
                            onClick={() => onSwitchRoom?.(rb.roomId)}
                            className="cursor-pointer border-b last:border-b-0 hover:bg-[var(--bg-surface)]"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <td className="py-1 font-medium" style={{ color: 'var(--accent)' }}>{rb.roomName}</td>
                            <td className="font-mono-tech py-1 text-end">{formatNum(rb.unitCount, { persian: persianDigits, separator: false })}</td>
                            <td className="font-mono-tech py-1 text-end">{formatNum(rb.linearMeters, { persian: persianDigits, decimals: 2 })}</td>
                            <td className="font-mono-tech py-1 text-end">{formatNum(rb.partsCount, { persian: persianDigits, separator: false })}</td>
                            <td className="font-mono-tech py-1 text-end" dir="ltr">
                              {formatCurrency(rb.estimatedCost, currency, persianDigits, locale)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'drilling' && (
            <div className="flex h-full min-h-0 flex-col gap-1.5 p-2.5">
              <div
                className="flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[10px] font-medium"
                style={{
                  backgroundColor: 'var(--status-warning-bg)',
                  borderColor: 'var(--status-warning)',
                  color: 'var(--status-warning)',
                }}
              >
                <AlertTriangle size={12} />
                <span>
                  {locale === 'fa'
                    ? 'آزمایشی: قبل از ارسال نقشه سوراخ‌کاری یا DXF به دستگاه CNC، حتماً مختصات و آینه‌شدن بدنه‌ها را دستی بررسی کنید.'
                    : 'Experimental: Always verify drilling coordinates and mirroring manually before running CNC.'}
                </span>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-2 sm:flex-row">
              {/* Left panel selector */}
              <div
                className="flex w-full shrink-0 flex-col gap-1.5 rounded-[4px] border p-2 sm:w-56"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
              >
                <div className="relative">
                  <Search size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    value={drillSearch}
                    onChange={(e) => setDrillSearch(e.target.value)}
                    placeholder="جستجوی کد یونیت یا قطعه..."
                    className="w-full rounded-[4px] border py-1 pl-2 pr-7 text-[11px]"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
                  {filteredMachining.map((m, idx) => {
                    const isActive = activeMachining?.partId === m.partId;
                    return (
                      <button
                        key={`${m.partId}-${idx}`}
                        type="button"
                        onClick={() => setSelectedDrillId(m.partId)}
                        className="flex w-full items-center justify-between rounded-[3px] px-2 py-1 text-right text-[11px]"
                        style={
                          isActive
                            ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                            : { color: 'var(--text-primary)' }
                        }
                      >
                        <span className="truncate">{m.unitCode} · {m.name}</span>
                        <span className="font-mono-tech mr-1 shrink-0 text-[10px] opacity-80" dir="ltr">
                          {m.holes.length}h
                        </span>
                      </button>
                    );
                  })}
                  {filteredMachining.length === 0 && (
                    <div className="p-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      قطعه دارای سوراخ‌کاری یافت نشد.
                    </div>
                  )}
                </div>
              </div>

              {/* Right CAD viewer & exports */}
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { key: 'hinge', label: 'لولا Ø35/پایه', color: '#b4362a' },
                        { key: 'shelfPin', label: 'میخک 32mm', color: '#1e5b6b' },
                        { key: 'joinery', label: 'اتصال بدنه', color: '#226640' },
                        { key: 'slide', label: 'ریل کشو', color: '#6b4ba1' },
                        { key: 'groove', label: 'شیار پشت‌بند', color: '#9a5f0f' },
                      ] as const
                    ).map((l) => (
                      <button
                        key={l.key}
                        type="button"
                        onClick={() => setDrillLayers((prev) => ({ ...prev, [l.key]: !prev[l.key] }))}
                        className="flex items-center gap-1 whitespace-nowrap rounded-[3px] border px-2 py-0.5 text-[10px]"
                        style={
                          drillLayers[l.key]
                            ? { borderColor: l.color, backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                            : { borderColor: 'var(--border-subtle)', opacity: 0.45, color: 'var(--text-muted)' }
                        }
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: l.color }} />
                        <span>{l.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeMachining && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerTextDownload(
                            buildPanelDrillingDxf(activeMachining),
                            `drill-${activeMachining.unitCode}-${activeMachining.label}.dxf`,
                            'application/dxf;charset=utf-8'
                          )
                        }
                        className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px]"
                        style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                      >
                        <FileCode2 size={12} />
                        <span>DXF قطعه</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        triggerTextDownload(
                          buildMachiningCsv(machiningMaps),
                          'onicabinet-cnc-machining.csv',
                          'text/csv;charset=utf-8'
                        )
                      }
                      className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px]"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <Download size={12} />
                      <span>CSV کل</span>
                    </button>
                  </div>
                </div>

                {activeMachining && (
                  <div
                    className="flex min-h-0 flex-1 items-center gap-3 overflow-hidden rounded-[4px] border p-2"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                    dir="ltr"
                  >
                    <svg
                      viewBox={`-50 -50 ${activeMachining.width + 100} ${activeMachining.height + 100}`}
                      className="h-full max-h-[180px] flex-1"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={activeMachining.width}
                        height={activeMachining.height}
                        fill="var(--bg-surface)"
                        stroke="var(--text-primary)"
                        strokeWidth={3}
                      />
                      {drillLayers.groove &&
                        activeMachining.grooves.map((g) => (
                          <rect
                            key={g.id}
                            x={g.x}
                            y={activeMachining.height - g.y - g.h}
                            width={g.w}
                            height={g.h}
                            fill="rgba(154,95,15,0.22)"
                            stroke="#9a5f0f"
                            strokeWidth={2}
                          />
                        ))}
                      {activeMachining.holes.filter((h) => isHoleVisible(h.kind)).map((h) => (
                        <g key={h.id}>
                          <circle
                            cx={h.x}
                            cy={activeMachining.height - h.y}
                            r={Math.max(4, h.diameter / 2)}
                            fill={holeColor(h.kind)}
                            fillOpacity={0.28}
                            stroke={holeColor(h.kind)}
                            strokeWidth={2.2}
                          />
                          <title>{`${h.kind} Ø${h.diameter}×${h.depth}mm @ (${h.x}, ${h.y})`}</title>
                        </g>
                      ))}
                      <text
                        x={activeMachining.width / 2}
                        y={activeMachining.height + 34}
                        textAnchor="middle"
                        fontSize={26}
                        fill="var(--text-secondary)"
                        className="font-mono-tech"
                      >
                        {activeMachining.width} × {activeMachining.height} mm
                      </text>
                    </svg>
                    <div
                      className="hidden h-full w-44 shrink-0 overflow-y-auto border-l pl-2.5 text-[10px] lg:block"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <div className="mb-1 font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {activeMachining.label} ({activeMachining.thickness}mm)
                      </div>
                      <div>Holes: {activeMachining.holes.length}</div>
                      <div>Grooves: {activeMachining.grooves.length}</div>
                      <div className="mt-1.5 space-y-0.5 font-mono-tech">
                        {activeMachining.holes.filter((h) => isHoleVisible(h.kind)).slice(0, 14).map((h) => (
                          <div key={h.id}>
                            Ø{h.diameter} d{h.depth} · {Math.round(h.x)},{Math.round(h.y)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              </div>
            </div>
          )}

          {activeTab === 'ergonomics' && (() => {
            const gradeColor =
              ergonomics.grade === 'excellent'
                ? 'var(--status-success)'
                : ergonomics.grade === 'good'
                  ? 'var(--accent)'
                  : ergonomics.grade === 'fair'
                    ? 'var(--status-warning)'
                    : 'var(--status-error)';
            const gradeBg =
              ergonomics.grade === 'excellent'
                ? 'var(--status-success-bg)'
                : ergonomics.grade === 'good'
                  ? 'var(--accent-soft)'
                  : ergonomics.grade === 'fair'
                    ? 'var(--status-warning-bg)'
                    : 'var(--status-error-bg)';
            const gradeLabel =
              locale === 'fa'
                ? ergonomics.grade === 'excellent'
                  ? 'عالی'
                  : ergonomics.grade === 'good'
                    ? 'خوب'
                    : ergonomics.grade === 'fair'
                      ? 'متوسط'
                      : 'نیازمند اصلاح'
                : ergonomics.grade === 'excellent'
                  ? 'Excellent'
                  : ergonomics.grade === 'good'
                    ? 'Good'
                    : ergonomics.grade === 'fair'
                      ? 'Fair'
                      : 'Needs Work';
            const tri = ergonomics.triangle;
            const visibleIssues =
              ergoFilter === 'all'
                ? ergonomics.issues
                : ergonomics.issues.filter((i) => i.severity === ergoFilter);
            const stationColor = (status: string) =>
              status === 'optimal'
                ? '#16a34a'
                : status === 'blocked'
                  ? '#dc2626'
                  : '#d97706';

            return (
              <div className="flex h-full min-h-0 flex-col gap-2.5 overflow-hidden p-2.5 md:flex-row">
                {/* Summary score & work triangle schematic */}
                <div
                  className="flex w-full shrink-0 flex-col gap-2 rounded-[4px] border p-2.5 md:w-72"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="font-mono-tech flex h-11 w-11 items-center justify-center rounded-[6px] border text-lg font-bold"
                        style={{ borderColor: gradeColor, backgroundColor: gradeBg, color: gradeColor }}
                        dir="ltr"
                      >
                        {formatNum(ergonomics.score, { persian: persianDigits, separator: false })}
                      </div>
                      <div>
                        <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {locale === 'fa' ? 'امتیاز ارگونومی' : 'Ergonomics Score'}
                        </div>
                        <div className="text-[11px] font-medium" style={{ color: gradeColor }}>
                          {gradeLabel}
                        </div>
                      </div>
                    </div>
                    {ergonomics.minAisleMm !== null && (
                      <div className="text-left text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                        <div>{locale === 'fa' ? 'حداقل راهرو' : 'Min aisle'}</div>
                        <div
                          className="font-mono-tech font-semibold"
                          style={{ color: ergonomics.minAisleMm < 900 ? 'var(--status-warning)' : 'var(--status-success)' }}
                          dir="ltr"
                        >
                          {formatNum(ergonomics.minAisleMm, { persian: persianDigits, separator: false })} mm
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mini SVG Work Triangle diagram */}
                  <div
                    className="flex flex-1 flex-col justify-center rounded-[4px] border px-2 py-1.5"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="mb-1 flex items-center justify-between text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {locale === 'fa' ? 'مثلث کار آشپزخانه' : 'Work Triangle'}
                      </span>
                      <span className="font-mono-tech" dir="ltr">
                        {tri.complete
                          ? `${(tri.totalMm / 1000).toFixed(2)} m`
                          : locale === 'fa'
                            ? 'ناقص'
                            : 'Incomplete'}
                      </span>
                    </div>
                    {tri.legs.length > 0 ? (
                      <svg viewBox="0 0 240 94" className="h-[88px] w-full">
                        {(() => {
                          const coords: Record<string, [number, number]> = {
                            sink: [44, 72],
                            hob: [196, 72],
                            fridge: [120, 18],
                          };
                          return (
                            <>
                              {tri.legs.map((leg) => {
                                const p1 = coords[leg.from];
                                const p2 = coords[leg.to];
                                const col = stationColor(leg.status);
                                const mx = (p1[0] + p2[0]) / 2;
                                const my = (p1[1] + p2[1]) / 2;
                                return (
                                  <g key={`${leg.from}-${leg.to}`}>
                                    <line
                                      x1={p1[0]}
                                      y1={p1[1]}
                                      x2={p2[0]}
                                      y2={p2[1]}
                                      stroke={col}
                                      strokeWidth={2.5}
                                      strokeDasharray={leg.status === 'blocked' ? '5 3' : undefined}
                                    />
                                    <rect x={mx - 22} y={my - 8} width={44} height={15} rx={3} fill="var(--bg-surface)" stroke={col} strokeWidth={1} />
                                    <text x={mx} y={my + 3} textAnchor="middle" fontSize={9} fill={col} className="font-mono-tech">
                                      {(leg.lengthMm / 1000).toFixed(2)}m
                                    </text>
                                  </g>
                                );
                              })}
                              {(['sink', 'hob', 'fridge'] as const).map((k) => {
                                const [cx, cy] = coords[k];
                                const st = tri.stations[k];
                                const lbl =
                                  locale === 'fa'
                                    ? k === 'sink'
                                      ? 'سینک'
                                      : k === 'hob'
                                        ? 'گاز'
                                        : 'یخچال'
                                    : k === 'sink'
                                      ? 'Sink'
                                      : k === 'hob'
                                        ? 'Hob'
                                        : 'Fridge';
                                return (
                                  <g key={k}>
                                    <circle
                                      cx={cx}
                                      cy={cy}
                                      r={11}
                                      fill={st ? 'var(--accent)' : 'var(--bg-panel)'}
                                      stroke={st ? 'var(--accent)' : 'var(--border-subtle)'}
                                      strokeWidth={1.5}
                                    />
                                    <text
                                      x={cx}
                                      y={cy + 3}
                                      textAnchor="middle"
                                      fontSize={7.5}
                                      fontWeight={600}
                                      fill={st ? 'var(--accent-text)' : 'var(--text-muted)'}
                                    >
                                      {lbl}
                                    </text>
                                  </g>
                                );
                              })}
                            </>
                          );
                        })()}
                      </svg>
                    ) : (
                      <div className="py-3 text-center text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'fa'
                          ? 'برای محاسبه مثلث کار، حداقل دو مورد از سینک، گاز یا یخچال را اضافه کنید.'
                          : 'Add at least two of sink, hob, or fridge to compute the work triangle.'}
                      </div>
                    )}
                    {tri.missing.length > 0 && (
                      <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {locale === 'fa' ? 'موجود نیست: ' : 'Missing: '}
                        {tri.missing
                          .map((m) =>
                            locale === 'fa'
                              ? m === 'sink'
                                ? 'سینک'
                                : m === 'hob'
                                  ? 'گاز'
                                  : 'یخچال'
                              : m
                          )
                          .join('، ')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Filterable clickable issue list */}
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {(
                      [
                        { id: 'all', label: locale === 'fa' ? 'همه' : 'All', count: ergonomics.issues.length },
                        { id: 'error', label: locale === 'fa' ? 'برخورد / خطا' : 'Errors', count: ergonomics.errorCount },
                        { id: 'warning', label: locale === 'fa' ? 'هشدار فضا' : 'Warnings', count: ergonomics.warningCount },
                        { id: 'info', label: locale === 'fa' ? 'پیشنهاد' : 'Tips', count: ergonomics.infoCount },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setErgoFilter(f.id)}
                        className="flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[11px]"
                        style={
                          ergoFilter === f.id
                            ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-text)' }
                            : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                        }
                      >
                        <span>{f.label}</span>
                        <span className="font-mono-tech opacity-80">
                          {formatNum(f.count, { persian: persianDigits, separator: false })}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pl-1">
                    {visibleIssues.length === 0 ? (
                      <div
                        className="flex items-center gap-2 rounded-[4px] border px-3 py-2.5 text-xs"
                        style={{
                          borderColor: 'var(--status-success)',
                          backgroundColor: 'var(--status-success-bg)',
                          color: 'var(--status-success)',
                        }}
                      >
                        <CheckCircle2 size={15} />
                        <span>
                          {locale === 'fa'
                            ? 'چیدمان عالی است؛ هیچ برخورد یا خطای ارگونومی در این بخش یافت نشد.'
                            : 'Great layout! No collisions or ergonomics issues found here.'}
                        </span>
                      </div>
                    ) : (
                      visibleIssues.map((iss) => {
                        const col =
                          iss.severity === 'error'
                            ? 'var(--status-error)'
                            : iss.severity === 'warning'
                              ? 'var(--status-warning)'
                              : 'var(--accent)';
                        const bg =
                          iss.severity === 'error'
                            ? 'var(--status-error-bg)'
                            : iss.severity === 'warning'
                              ? 'var(--status-warning-bg)'
                              : 'var(--accent-soft)';
                        return (
                          <div
                            key={iss.id}
                            className="flex flex-wrap items-start justify-between gap-2 rounded-[4px] border px-3 py-2 text-xs"
                            style={{ borderColor: col, backgroundColor: bg }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 font-medium" style={{ color: col }}>
                                <AlertTriangle size={13} className="shrink-0" />
                                <span>{iss.message[locale]}</span>
                              </div>
                              <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                {iss.suggestion[locale]}
                              </div>
                            </div>
                            {iss.placementIds.length > 0 && (
                              <div className="flex shrink-0 items-center gap-1">
                                {iss.placementIds.slice(0, 3).map((pid, idx) => (
                                  <button
                                    key={pid}
                                    type="button"
                                    onClick={() => onSelectPlacementById(pid)}
                                    className="font-mono-tech rounded-[3px] border px-1.5 py-0.5 text-[10px] hover:opacity-80"
                                    style={{ borderColor: col, color: col, backgroundColor: 'var(--bg-surface)' }}
                                  >
                                    {iss.unitCodes[idx] ?? 'UNIT'}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === 'warnings' && (
            <div className="p-3">
              {warnings.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--status-success)' }}>
                  {t.noWarnings}
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {warnings.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 rounded-[4px] border px-3 py-2 text-xs"
                      style={{
                        borderColor: w.severity === 'error' ? 'var(--status-error)' : 'var(--status-warning)',
                        backgroundColor: w.severity === 'error' ? 'var(--status-error-bg)' : 'var(--status-warning-bg)',
                        color: w.severity === 'error' ? 'var(--status-error)' : 'var(--status-warning)',
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <AlertTriangle size={14} className="shrink-0" />
                        <span>{w.message[locale]}</span>
                      </div>
                      {w.unitId && (
                        <button
                          type="button"
                          onClick={() => onSelectUnitById(w.unitId!)}
                          className="font-mono-tech shrink-0 rounded-[3px] border px-2 py-0.5 text-[11px]"
                          style={{ borderColor: 'currentColor' }}
                        >
                          {w.unitCode}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
