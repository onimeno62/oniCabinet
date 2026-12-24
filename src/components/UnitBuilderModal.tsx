import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Box,
  Columns2,
  Copy,
  DoorOpen,
  Droplets,
  Flame,
  LayoutGrid,
  Palette,
  Plus,
  Redo2,
  RotateCw,
  Rows2,
  Save,
  SlidersHorizontal,
  Trash2,
  Undo2,
  UtensilsCrossed,
  Wine,
  X,
} from 'lucide-react';
import {
  ACCESSORY_CATALOG,
  UNIT_BUILDER_PRESETS,
  compileSlotUnitToTemplate,
  computeSlotLayoutRects,
  countLeafNodes,
  createDefaultCustomSlotUnit,
  createSlotId,
  duplicateLeafInSplit,
  flipSplitAxis,
  generate,
  removeLeafById,
  removeSplitKeep,
  swapSplitChildren,
  validateSlotTree,
  type AccessoryCatalogItem,
  type AccessoryCategory,
  type AccessoryKind,
  type ConstructionProfile,
  type CustomSlotUnitDef,
  type EdgeBand,
  type HardwareItem,
  type Material,
  type PriceList,
  type SlotContent,
  type SlotLayoutDivider,
  type SlotNode,
  type UnitCategory,
  type UnitInstance,
} from '../core';
import { UnitMiniPreview3D, type MiniCameraPreset } from '../render3d/UnitMiniPreview3D';

interface UnitBuilderModalProps {
  open: boolean;
  initialDef?: CustomSlotUnitDef | null;
  profile: ConstructionProfile;
  materials: Material[];
  edgeBands: EdgeBand[];
  hardwareCatalog: HardwareItem[];
  priceList?: PriceList;
  currency?: 'toman' | 'rial';
  dark: boolean;
  onClose: () => void;
  onSave: (def: CustomSlotUnitDef, addToRoom?: boolean) => void;
}

type BuilderTab = 'structure' | 'catalog' | 'specs';

const DEFAULT_MAT_MAP: Record<string, string> = {
  body: 'mat-mel-white-16',
  shelf: 'mat-mel-white-16',
  drawerBox: 'mat-mel-white-16',
  back: 'mat-hdf-white-3',
  front: 'mat-matte-slate-16',
  countertop: 'mat-counter-stone',
};

const CONTENT_LABELS: Record<SlotContent['kind'], string> = {
  empty: 'فضای خالی',
  shelves: 'طبقه آزاد',
  doors: 'درب لولایی',
  drawers: 'کشو',
  'oven-niche': 'جای فر توکار',
  microwave: 'مایکروویو توکار',
  'spice-rack': 'سوپرمارکت ادویه',
  'bottle-rack': 'جابطری و روغن',
  'pullout-bin': 'سطل زباله ریلی',
  'dish-rack': 'آبچکان استیل',
  rod: 'میله رخت‌آویز',
};

const ACCESSORY_CATEGORY_LABELS: { id: 'all' | AccessoryCategory; label: string }[] = [
  { id: 'all', label: 'همه' },
  { id: 'appliance', label: 'تجهیزات برقی' },
  { id: 'cutout', label: 'برش صفحه' },
  { id: 'organizer', label: 'اکسسوری ریلی' },
];

function defaultContentForKind(kind: SlotContent['kind']): SlotContent {
  switch (kind) {
    case 'empty':
      return { kind: 'empty' };
    case 'shelves':
      return { kind: 'shelves', count: 2 };
    case 'doors':
      return { kind: 'doors', count: 2, withShelves: 1, hingeSide: 'left' };
    case 'drawers':
      return { kind: 'drawers', count: 3 };
    case 'oven-niche':
      return { kind: 'oven-niche', nicheHeight: 595 };
    case 'microwave':
      return { kind: 'microwave', nicheHeight: 385 };
    case 'spice-rack':
      return { kind: 'spice-rack', tiers: 3 };
    case 'bottle-rack':
      return { kind: 'bottle-rack' };
    case 'pullout-bin':
      return { kind: 'pullout-bin', bins: 2 };
    case 'dish-rack':
      return { kind: 'dish-rack' };
    case 'rod':
      return { kind: 'rod' };
  }
}

function mapAccessoryToSlotKind(kind: AccessoryKind): SlotContent['kind'] | null {
  switch (kind) {
    case 'oven':
      return 'oven-niche';
    case 'microwave':
      return 'microwave';
    case 'spice-rack':
      return 'spice-rack';
    case 'bottle-rack':
      return 'bottle-rack';
    case 'pullout-bin':
      return 'pullout-bin';
    case 'dish-rack':
      return 'dish-rack';
    default:
      return null;
  }
}

function renderAccessoryIcon(kind: AccessoryKind) {
  switch (kind) {
    case 'oven':
    case 'microwave':
      return <Box size={14} />;
    case 'sink-cutout':
      return <Droplets size={14} />;
    case 'hob-cutout':
      return <Flame size={14} />;
    case 'spice-rack':
      return <LayoutGrid size={14} />;
    case 'bottle-rack':
      return <Wine size={14} />;
    case 'pullout-bin':
      return <Trash2 size={14} />;
    case 'dish-rack':
      return <UtensilsCrossed size={14} />;
  }
}

function findFirstLeafId(node: SlotNode): string {
  if (node.type === 'leaf') return node.id;
  return findFirstLeafId(node.first);
}

function findLeafById(node: SlotNode, id: string): Extract<SlotNode, { type: 'leaf' }> | null {
  if (node.type === 'leaf') return node.id === id ? node : null;
  return findLeafById(node.first, id) ?? findLeafById(node.second, id);
}

function updateNode(
  root: SlotNode,
  targetId: string,
  updater: (n: SlotNode) => SlotNode
): SlotNode {
  if (root.id === targetId) return updater(root);
  if (root.type === 'split') {
    return {
      ...root,
      first: updateNode(root.first, targetId, updater),
      second: updateNode(root.second, targetId, updater),
    };
  }
  return root;
}

function collectSplits(
  node: SlotNode,
  innerW: number,
  innerH: number,
  bodyT: number,
  label = 'کل بدنه'
): Array<{
  node: Extract<SlotNode, { type: 'split' }>;
  label: string;
  containerW: number;
  containerH: number;
  firstMm: number;
  secondMm: number;
}> {
  if (node.type === 'leaf') return [];
  const r = Math.min(0.85, Math.max(0.15, node.ratio));
  const usable = (node.axis === 'v' ? innerW : innerH) - bodyT;
  const firstMm = Math.round(usable * r);
  const secondMm = Math.round(usable - firstMm);
  const firstRect =
    node.axis === 'v'
      ? { w: firstMm, h: innerH }
      : { w: innerW, h: firstMm };
  const secondRect =
    node.axis === 'v'
      ? { w: secondMm, h: innerH }
      : { w: innerW, h: secondMm };
  return [
    {
      node,
      label,
      containerW: innerW,
      containerH: innerH,
      firstMm,
      secondMm,
    },
    ...collectSplits(
      node.first,
      firstRect.w,
      firstRect.h,
      bodyT,
      node.axis === 'v' ? `${label} / چپ` : `${label} / پایین`
    ),
    ...collectSplits(
      node.second,
      secondRect.w,
      secondRect.h,
      bodyT,
      node.axis === 'v' ? `${label} / راست` : `${label} / بالا`
    ),
  ];
}

function formatMoney(amount: number, currency: 'toman' | 'rial'): string {
  const val = currency === 'rial' ? amount * 10 : amount;
  return `${Math.round(val).toLocaleString('en-US')} ${currency === 'rial' ? 'ریال' : 'تومان'}`;
}

export function UnitBuilderModal({
  open,
  initialDef,
  profile,
  materials,
  edgeBands,
  hardwareCatalog,
  priceList,
  currency = 'toman',
  dark,
  onClose,
  onSave,
}: UnitBuilderModalProps) {
  const [def, setDef] = useState<CustomSlotUnitDef>(() =>
    initialDef ? JSON.parse(JSON.stringify(initialDef)) : createDefaultCustomSlotUnit('base')
  );
  const [past, setPast] = useState<CustomSlotUnitDef[]>([]);
  const [future, setFuture] = useState<CustomSlotUnitDef[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string>(() => findFirstLeafId(def.root));
  const [activeTab, setActiveTab] = useState<BuilderTab>('structure');
  const [accCategoryFilter, setAccCategoryFilter] = useState<'all' | AccessoryCategory>('all');
  const [explode, setExplode] = useState(0);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [showBayHighlight, setShowBayHighlight] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<MiniCameraPreset>('iso');

  const svgRef = useRef<SVGSVGElement>(null);
  const dragStateRef = useRef<{ divider: SlotLayoutDivider; startSnapshot: CustomSlotUnitDef } | null>(null);

  const pushHistory = useCallback((next: CustomSlotUnitDef | ((prev: CustomSlotUnitDef) => CustomSlotUnitDef)) => {
    setDef((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      if (resolved === prev) return prev;
      setPast((h) => [...h.slice(-24), JSON.parse(JSON.stringify(prev))]);
      setFuture([]);
      return resolved;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setPast((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setFuture((f) => [JSON.parse(JSON.stringify(def)), ...f.slice(0, 24)]);
      setDef(previous);
      return h.slice(0, -1);
    });
  }, [def]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setPast((h) => [...h.slice(-24), JSON.parse(JSON.stringify(def))]);
      setDef(next);
      return f.slice(1);
    });
  }, [def]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleUndo, handleRedo]);

  const bodyT = profile.thickness.body;
  const plinthH = def.hasPlinth ? profile.plinth.height : 0;
  const innerW = Math.max(100, def.width - 2 * bodyT);
  const innerH = Math.max(100, def.height - plinthH - 2 * bodyT);

  const effectiveMaterialMap = useMemo(
    () => ({ ...DEFAULT_MAT_MAP, ...(def.materialMap ?? {}) }),
    [def.materialMap]
  );

  const compiled = useMemo(() => compileSlotUnitToTemplate(def, profile), [def, profile]);

  const layoutMap = useMemo(
    () => computeSlotLayoutRects(def.root, innerW, innerH, bodyT),
    [def.root, innerW, innerH, bodyT]
  );

  const splitRows = useMemo(
    () => collectSplits(def.root, innerW, innerH, bodyT),
    [def.root, innerW, innerH, bodyT]
  );

  const validationIssues = useMemo(
    () => validateSlotTree(def.root, innerW, innerH, bodyT),
    [def.root, innerW, innerH, bodyT]
  );

  const previewResult = useMemo(() => {
    const inst: UnitInstance = {
      id: `preview-${def.id}`,
      code: 'PV',
      name: def.nameFa,
      templateId: compiled.id,
      profileId: profile.id,
      params: { width: def.width, height: def.height, depth: def.depth },
      materialMap: effectiveMaterialMap,
    };
    return generate(inst, compiled, profile, { materials, edgeBands, hardwareCatalog });
  }, [def, compiled, profile, materials, edgeBands, hardwareCatalog, effectiveMaterialMap]);

  const costEstimate = useMemo(() => {
    const matMap = new Map(materials.map((m) => [m.id, m]));
    const hwMap = new Map(hardwareCatalog.map((h) => [h.id, h]));
    let areaM2 = 0;
    let matCost = 0;
    for (const p of previewResult.parts) {
      const a = ((p.cut.length * p.cut.width) / 1_000_000) * p.qty;
      areaM2 += a;
      const mat = matMap.get(p.materialId);
      if (mat) {
        const sheetArea = Math.max(0.01, (mat.sheetLength * mat.sheetWidth) / 1_000_000);
        const sheetPrice = priceList?.materials[mat.id] ?? mat.pricePerSheet;
        matCost += (a / sheetArea) * sheetPrice * 1.18;
      }
    }
    let hwCost = 0;
    for (const h of previewResult.hardware) {
      const item = hwMap.get(h.itemId);
      if (!item) continue;
      const unitPrice = priceList?.hardware[item.id] ?? item.price;
      hwCost += unitPrice * h.qty;
    }
    return {
      areaM2: Math.round(areaM2 * 100) / 100,
      matCost: Math.round(matCost),
      hwCost: Math.round(hwCost),
      total: Math.round(matCost + hwCost),
    };
  }, [previewResult, materials, hardwareCatalog, priceList]);

  const activeLeaf = useMemo(
    () => findLeafById(def.root, selectedSlotId) ?? findLeafById(def.root, findFirstLeafId(def.root)),
    [def.root, selectedSlotId]
  );
  const activeLeafId = activeLeaf?.id ?? '';
  const totalLeaves = useMemo(() => countLeafNodes(def.root), [def.root]);

  const highlightBox = useMemo(() => {
    if (!showBayHighlight || !activeLeafId) return null;
    const rect = layoutMap.leaves.find((l) => l.id === activeLeafId);
    if (!rect) return null;
    return {
      x: bodyT + rect.x,
      y: plinthH + bodyT + rect.y,
      w: rect.w,
      h: rect.h,
    };
  }, [showBayHighlight, activeLeafId, layoutMap.leaves, bodyT, plinthH]);

  // Pointer drag resizing for dividers inside the interactive 2D SVG schematic
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const st = dragStateRef.current;
      const svg = svgRef.current;
      if (!st || !svg) return;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const svgPt = pt.matrixTransform(ctm.inverse());
      const d = st.divider;
      const innerCoordX = svgPt.x - bodyT;
      const innerCoordY = def.height - svgPt.y - (plinthH + bodyT);
      let nextRatio: number;
      if (d.axis === 'v') {
        const usable = Math.max(1, d.parentW - bodyT);
        nextRatio = (innerCoordX - d.parentX - bodyT / 2) / usable;
      } else {
        const usable = Math.max(1, d.parentH - bodyT);
        nextRatio = (innerCoordY - d.parentY - bodyT / 2) / usable;
      }
      const clamped = Math.round(Math.min(0.85, Math.max(0.15, nextRatio)) * 100) / 100;
      setDef((prev) => ({
        ...prev,
        root: updateNode(prev.root, d.splitId, (n) =>
          n.type === 'split' ? { ...n, ratio: clamped } : n
        ),
      }));
    };
    const onUp = () => {
      const st = dragStateRef.current;
      if (!st) return;
      setPast((h) => [...h.slice(-24), st.startSnapshot]);
      setFuture([]);
      dragStateRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [bodyT, def.height, plinthH]);

  if (!open) return null;

  const setCategory = (category: UnitCategory) => {
    const isWall = category === 'wall';
    const isTall = category === 'tall' || category === 'wardrobe';
    pushHistory((prev) => ({
      ...prev,
      category,
      height: isWall ? 720 : isTall ? 2220 : 870,
      depth: isWall ? 320 : category === 'wardrobe' ? 600 : 560,
      elevation: isWall ? 1500 : 0,
      hasPlinth: !isWall,
      hasCountertop: category === 'base',
      countertopCutout: category === 'base' ? prev.countertopCutout ?? 'none' : 'none',
    }));
  };

  const applyPreset = (presetId: string) => {
    const preset = UNIT_BUILDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const built = preset.build();
    const nextDef: CustomSlotUnitDef = {
      ...built,
      id: def.id,
      createdAt: def.createdAt,
      materialMap: def.materialMap,
    };
    pushHistory(nextDef);
    setSelectedSlotId(findFirstLeafId(nextDef.root));
    setActiveTab('structure');
  };

  const applyAccessoryItem = (item: AccessoryCatalogItem) => {
    if (item.cutoutKind) {
      const ck = item.cutoutKind;
      pushHistory((prev) => {
        const isAlreadyActive = prev.hasCountertop && prev.countertopCutout === ck;
        return {
          ...prev,
          hasCountertop: isAlreadyActive ? prev.hasCountertop : true,
          countertopCutout: isAlreadyActive ? 'none' : ck,
        };
      });
      return;
    }
    const slotKind = mapAccessoryToSlotKind(item.kind);
    if (!slotKind || !activeLeafId) return;
    setSelectedSlotId(activeLeafId);
    pushHistory((prev) => ({
      ...prev,
      root: updateNode(prev.root, activeLeafId, () => ({
        id: activeLeafId,
        type: 'leaf',
        content: defaultContentForKind(slotKind),
      })),
    }));
  };

  const splitActiveLeaf = (axis: 'v' | 'h') => {
    if (!activeLeafId) return;
    const newId = createSlotId();
    pushHistory((prev) => ({
      ...prev,
      root: updateNode(prev.root, activeLeafId, (n) =>
        n.type === 'leaf'
          ? {
              id: createSlotId(),
              type: 'split',
              axis,
              ratio: 0.5,
              first: n,
              second: {
                id: newId,
                type: 'leaf',
                content: { kind: 'doors', count: 1, withShelves: 1, hingeSide: 'right' },
              },
            }
          : n
      ),
    }));
    setSelectedSlotId(newId);
  };

  const duplicateActiveLeaf = () => {
    if (!activeLeafId) return;
    pushHistory((prev) => {
      const res = duplicateLeafInSplit(prev.root, activeLeafId, def.category === 'tall' ? 'h' : 'v');
      setSelectedSlotId(res.newLeafId);
      return { ...prev, root: res.nextRoot };
    });
  };

  const deleteActiveLeaf = () => {
    if (!activeLeafId || totalLeaves <= 1) return;
    const res = removeLeafById(def.root, activeLeafId);
    if (!res) return;
    pushHistory((prev) => ({ ...prev, root: res.nextRoot }));
    setSelectedSlotId(res.focusLeafId);
  };

  const updateActiveContent = (nextContent: SlotContent) => {
    if (!activeLeafId) return;
    pushHistory((prev) => ({
      ...prev,
      root: updateNode(prev.root, activeLeafId, () => ({
        id: activeLeafId,
        type: 'leaf',
        content: nextContent,
      })),
    }));
  };

  const updateMaterialChoice = (role: string, matId: string) => {
    pushHistory((prev) => ({
      ...prev,
      materialMap: {
        ...DEFAULT_MAT_MAP,
        ...(prev.materialMap ?? {}),
        [role]: matId,
      },
    }));
  };

  const filteredAccessories =
    accCategoryFilter === 'all'
      ? ACCESSORY_CATALOG
      : ACCESSORY_CATALOG.filter((item) => item.category === accCategoryFilter);

  const boardMaterials = materials.filter((m) => !m.isBackPanel && !m.isCountertop);
  const counterMaterials = materials.filter((m) => m.isCountertop);

  const svgPadX = 36;
  const svgPadTop = def.hasCountertop ? 42 : 24;
  const svgPadBot = 28;
  const counterVisualH = def.hasCountertop ? profile.defaults.counterThickness : 0;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-3"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex h-[92vh] w-full max-w-[1260px] flex-col overflow-hidden rounded-[6px] border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Box size={16} style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold whitespace-nowrap">سازنده بصری یونیت سفارشی</h2>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>·</span>
            <span className="font-mono-tech text-[11px]" style={{ color: 'var(--text-secondary)' }} dir="ltr">
              {def.width}×{def.height}×{def.depth}mm
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>·</span>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {previewResult.parts.length} قطعه ({costEstimate.areaM2} m²)
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>·</span>
            <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--accent)' }}>
              {formatMoney(costEstimate.total, currency)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={past.length === 0}
              onClick={handleUndo}
              title="واگرد (Ctrl+Z)"
              className="flex items-center gap-1 rounded-[4px] border px-2 py-1 text-[11px] disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              disabled={future.length === 0}
              onClick={handleRedo}
              title="ازنو (Ctrl+Y)"
              className="flex items-center gap-1 rounded-[4px] border px-2 py-1 text-[11px] disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <Redo2 size={13} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="بستن"
              className="rounded-[4px] border p-1"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Main 2-column workspace */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Right: Editor controls */}
          <div
            className="flex min-h-0 flex-col border-l lg:col-span-7"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {/* Segmented tabs */}
            <div
              className="flex shrink-0 items-center justify-between border-b px-4 py-2"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'structure', label: 'ساختار و تقسیم‌بندی', icon: <Columns2 size={13} /> },
                    { id: 'catalog', label: 'اکسسوری، الگو و متریال', icon: <Palette size={13} /> },
                    { id: 'specs', label: 'ابعاد و لیست برش', icon: <SlidersHorizontal size={13} /> },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className="flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-3 py-1.5 text-[11px] font-medium transition-colors"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--accent)',
                              borderColor: 'var(--accent)',
                              color: 'var(--accent-text)',
                            }
                          : {
                              backgroundColor: 'var(--bg-panel)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="hidden text-[10px] sm:inline" style={{ color: 'var(--text-muted)' }}>
                {totalLeaves} بخش داخلی
              </span>
            </div>

            {/* Tab content */}
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
              {activeTab === 'structure' && (
                <>
                  {/* Quick outer dims strip */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <label className="flex flex-col gap-0.5 text-[10px]">
                      <span style={{ color: 'var(--text-muted)' }}>نوع یونیت</span>
                      <select
                        value={def.category}
                        onChange={(e) => setCategory(e.target.value as UnitCategory)}
                        className="rounded-[4px] border px-2 py-1 text-[11px]"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="base">زمینی</option>
                        <option value="wall">دیواری</option>
                        <option value="tall">ایستاده</option>
                        <option value="wardrobe">کمد</option>
                      </select>
                    </label>
                    {(
                      [
                        { key: 'width', label: 'عرض (mm)', min: 250, max: 2400 },
                        { key: 'height', label: 'ارتفاع (mm)', min: 300, max: 2600 },
                        { key: 'depth', label: 'عمق (mm)', min: 200, max: 900 },
                      ] as const
                    ).map((f) => (
                      <label key={f.key} className="flex flex-col gap-0.5 text-[10px]">
                        <span style={{ color: 'var(--text-muted)' }}>{f.label}</span>
                        <input
                          type="number"
                          min={f.min}
                          max={f.max}
                          step={10}
                          dir="ltr"
                          value={def[f.key]}
                          onChange={(e) =>
                            pushHistory((prev) => ({
                              ...prev,
                              [f.key]: Math.max(f.min, Math.min(f.max, Number(e.target.value) || f.min)),
                            }))
                          }
                          className="font-mono-tech rounded-[4px] border px-2 py-1 text-[11px]"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        />
                      </label>
                    ))}
                    <div className="flex flex-col justify-end gap-1 pb-0.5 text-[10px]">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={def.hasPlinth}
                          onChange={(e) => pushHistory((prev) => ({ ...prev, hasPlinth: e.target.checked }))}
                        />
                        <span>پایه / پاخور</span>
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={def.hasCountertop}
                          onChange={(e) =>
                            pushHistory((prev) => ({
                              ...prev,
                              hasCountertop: e.target.checked,
                              countertopCutout: e.target.checked ? prev.countertopCutout ?? 'none' : 'none',
                            }))
                          }
                        />
                        <span>صفحه رویه</span>
                      </label>
                    </div>
                  </div>

                  {/* Interactive 2D Visual Elevation Schematic */}
                  <div
                    className="flex flex-col items-center rounded-[4px] border p-2.5"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="mb-1.5 flex w-full items-center justify-between text-[10px]">
                      <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        نمای تعاملی بخش‌ها (کلیک برای انتخاب · کشیدن خطوط جداکننده برای تغییر اندازه)
                      </span>
                      <span className="font-mono-tech" style={{ color: 'var(--text-muted)' }} dir="ltr">
                        inner {Math.round(innerW)}×{Math.round(innerH)}mm
                      </span>
                    </div>
                    <div className="w-full" dir="ltr">
                      <svg
                        ref={svgRef}
                        viewBox={`${-svgPadX} ${-svgPadTop} ${def.width + svgPadX * 2} ${def.height + svgPadTop + svgPadBot}`}
                        className="mx-auto block h-[220px] w-full select-none"
                      >
                        {/* Outer cabinet frame */}
                        <rect
                          x={0}
                          y={0}
                          width={def.width}
                          height={def.height - plinthH}
                          fill={dark ? '#232320' : '#f7f5f0'}
                          stroke={dark ? '#69665e' : '#3d3b36'}
                          strokeWidth={Math.max(4, def.width * 0.005)}
                        />

                        {/* Plinth legs */}
                        {def.hasPlinth && (
                          <g>
                            <rect
                              x={28}
                              y={def.height - plinthH}
                              width={38}
                              height={plinthH}
                              fill={dark ? '#383733' : '#57544d'}
                            />
                            <rect
                              x={def.width - 66}
                              y={def.height - plinthH}
                              width={38}
                              height={plinthH}
                              fill={dark ? '#383733' : '#57544d'}
                            />
                          </g>
                        )}

                        {/* Countertop + cutout mark */}
                        {def.hasCountertop && (
                          <g>
                            <rect
                              x={0}
                              y={-counterVisualH}
                              width={def.width}
                              height={counterVisualH}
                              fill={dark ? '#5f5b52' : '#9c968b'}
                              stroke={dark ? '#8d887d' : '#4a4740'}
                              strokeWidth={2}
                            />
                            {(def.countertopCutout === 'sink' || def.countertopCutout === 'hob') && (
                              <rect
                                x={def.width * 0.14}
                                y={-counterVisualH + 4}
                                width={def.width * 0.72}
                                height={Math.max(10, counterVisualH - 8)}
                                fill={def.countertopCutout === 'sink' ? '#3d7d99' : '#26272a'}
                                opacity={0.85}
                              />
                            )}
                          </g>
                        )}

                        {/* Leaf bays */}
                        {layoutMap.leaves.map((leaf) => {
                          const rx = bodyT + leaf.x;
                          const ry = def.height - (plinthH + bodyT + leaf.y + leaf.h);
                          const isSel = leaf.id === activeLeafId;
                          const c = leaf.content;
                          const strokeCol = isSel ? (dark ? '#52adc0' : '#1e5b6b') : dark ? '#4d4a44' : '#b7b2a8';
                          const fillCol = isSel
                            ? dark
                              ? 'rgba(82,173,192,0.18)'
                              : 'rgba(30,91,107,0.13)'
                            : c.kind === 'oven-niche' || c.kind === 'microwave'
                              ? dark
                                ? '#17181b'
                                : '#2b2d30'
                              : dark
                                ? '#2c2c28'
                                : '#ffffff';
                          const labelCol =
                            c.kind === 'oven-niche' || c.kind === 'microwave'
                              ? '#f3f2ee'
                              : dark
                                ? '#e5e3dd'
                                : '#2d2b26';
                          const fontSize = Math.max(20, Math.min(34, Math.min(leaf.w, leaf.h) * 0.16));

                          return (
                            <g
                              key={leaf.id}
                              className="cursor-pointer"
                              onClick={() => setSelectedSlotId(leaf.id)}
                            >
                              <rect
                                x={rx}
                                y={ry}
                                width={Math.max(4, leaf.w)}
                                height={Math.max(4, leaf.h)}
                                fill={fillCol}
                                stroke={strokeCol}
                                strokeWidth={isSel ? 8 : 3}
                              />

                              {/* Visual pattern cues */}
                              {c.kind === 'drawers' &&
                                Array.from({ length: Math.max(0, c.count - 1) }).map((_, i) => {
                                  const yLine = ry + ((i + 1) * leaf.h) / c.count;
                                  return (
                                    <line
                                      key={i}
                                      x1={rx + 6}
                                      x2={rx + leaf.w - 6}
                                      y1={yLine}
                                      y2={yLine}
                                      stroke={strokeCol}
                                      strokeWidth={2.5}
                                    />
                                  );
                                })}

                              {c.kind === 'shelves' &&
                                Array.from({ length: c.count }).map((_, i) => {
                                  const yLine = ry + ((i + 1) * leaf.h) / (c.count + 1);
                                  return (
                                    <line
                                      key={i}
                                      x1={rx + 10}
                                      x2={rx + leaf.w - 10}
                                      y1={yLine}
                                      y2={yLine}
                                      stroke={dark ? '#8a867d' : '#7f7b72'}
                                      strokeDasharray="12 8"
                                      strokeWidth={3}
                                    />
                                  );
                                })}

                              {c.kind === 'doors' && c.count === 1 && (
                                <path
                                  d={
                                    c.hingeSide === 'right'
                                      ? `M ${rx + leaf.w} ${ry} L ${rx} ${ry + leaf.h / 2} L ${rx + leaf.w} ${ry + leaf.h}`
                                      : `M ${rx} ${ry} L ${rx + leaf.w} ${ry + leaf.h / 2} L ${rx} ${ry + leaf.h}`
                                  }
                                  fill="none"
                                  stroke={dark ? '#7999a3' : '#567c87'}
                                  strokeDasharray="10 8"
                                  strokeWidth={2.5}
                                />
                              )}

                              {c.kind === 'doors' && c.count === 2 && (
                                <g>
                                  <line
                                    x1={rx + leaf.w / 2}
                                    x2={rx + leaf.w / 2}
                                    y1={ry}
                                    y2={ry + leaf.h}
                                    stroke={strokeCol}
                                    strokeWidth={2.5}
                                  />
                                  <path
                                    d={`M ${rx} ${ry} L ${rx + leaf.w / 2} ${ry + leaf.h / 2} L ${rx} ${ry + leaf.h}`}
                                    fill="none"
                                    stroke={dark ? '#7999a3' : '#567c87'}
                                    strokeDasharray="10 8"
                                    strokeWidth={2}
                                  />
                                  <path
                                    d={`M ${rx + leaf.w} ${ry} L ${rx + leaf.w / 2} ${ry + leaf.h / 2} L ${rx + leaf.w} ${ry + leaf.h}`}
                                    fill="none"
                                    stroke={dark ? '#7999a3' : '#567c87'}
                                    strokeDasharray="10 8"
                                    strokeWidth={2}
                                  />
                                </g>
                              )}

                              {c.kind === 'rod' && (
                                <line
                                  x1={rx + 14}
                                  x2={rx + leaf.w - 14}
                                  y1={ry + Math.min(90, leaf.h * 0.16)}
                                  y2={ry + Math.min(90, leaf.h * 0.16)}
                                  stroke={dark ? '#9ec8d3' : '#2e5d6a'}
                                  strokeWidth={8}
                                />
                              )}

                              {(c.kind === 'spice-rack' || c.kind === 'bottle-rack' || c.kind === 'pullout-bin') && (
                                <rect
                                  x={rx + 12}
                                  y={ry + 12}
                                  width={Math.max(4, leaf.w - 24)}
                                  height={Math.max(4, leaf.h - 24)}
                                  fill="none"
                                  stroke="#b5772d"
                                  strokeDasharray="12 8"
                                  strokeWidth={3}
                                />
                              )}

                              {/* Centered bay label + dimensions */}
                              {leaf.w > 95 && leaf.h > 75 && (
                                <g>
                                  <text
                                    x={rx + leaf.w / 2}
                                    y={ry + leaf.h / 2 - fontSize * 0.28}
                                    textAnchor="middle"
                                    fontSize={fontSize}
                                    fontWeight={700}
                                    fill={labelCol}
                                    direction="rtl"
                                  >
                                    {CONTENT_LABELS[c.kind]}
                                  </text>
                                  <text
                                    x={rx + leaf.w / 2}
                                    y={ry + leaf.h / 2 + fontSize * 0.92}
                                    textAnchor="middle"
                                    fontSize={fontSize * 0.78}
                                    fontFamily="monospace"
                                    fill={c.kind === 'oven-niche' || c.kind === 'microwave' ? '#c8c6be' : dark ? '#9a968e' : '#6c685f'}
                                  >
                                    {Math.round(leaf.w)}×{Math.round(leaf.h)}
                                  </text>
                                </g>
                              )}
                            </g>
                          );
                        })}

                        {/* Draggable split divider bars */}
                        {layoutMap.dividers.map((d) => {
                          const rx = bodyT + d.x;
                          const ry = def.height - (plinthH + bodyT + d.y + d.h);
                          const hitPad = 14;
                          return (
                            <g
                              key={d.splitId}
                              style={{ cursor: d.axis === 'v' ? 'col-resize' : 'row-resize' }}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                (e.target as Element).setPointerCapture?.(e.pointerId);
                                dragStateRef.current = {
                                  divider: d,
                                  startSnapshot: JSON.parse(JSON.stringify(def)),
                                };
                              }}
                            >
                              <rect
                                x={rx}
                                y={ry}
                                width={d.w}
                                height={d.h}
                                fill={dark ? '#52adc0' : '#1e5b6b'}
                                opacity={0.8}
                              />
                              <rect
                                x={d.axis === 'v' ? rx - hitPad : rx}
                                y={d.axis === 'h' ? ry - hitPad : ry}
                                width={d.axis === 'v' ? d.w + hitPad * 2 : d.w}
                                height={d.axis === 'h' ? d.h + hitPad * 2 : d.h}
                                fill="transparent"
                              />
                            </g>
                          );
                        })}

                        {/* Overall width & height dimension lines */}
                        <text
                          x={def.width / 2}
                          y={def.height + 20}
                          textAnchor="middle"
                          fontSize={24}
                          fontFamily="monospace"
                          fill={dark ? '#a5a198' : '#57534a'}
                        >
                          W {def.width}mm
                        </text>
                        <text
                          x={-20}
                          y={def.height / 2}
                          textAnchor="middle"
                          fontSize={24}
                          fontFamily="monospace"
                          fill={dark ? '#a5a198' : '#57534a'}
                          transform={`rotate(-90 -20 ${def.height / 2})`}
                        >
                          H {def.height}mm
                        </text>
                      </svg>
                    </div>
                  </div>

                  {/* Selected Bay Inspector */}
                  {activeLeaf && (
                    <div
                      className="rounded-[4px] border p-3"
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        borderColor: 'var(--accent)',
                      }}
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          بخش انتخاب‌شده: {CONTENT_LABELS[activeLeaf.content.kind]}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => splitActiveLeaf('v')}
                            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[10px]"
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            <Columns2 size={11} />
                            <span>تقسیم ستونی</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => splitActiveLeaf('h')}
                            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[10px]"
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            <Rows2 size={11} />
                            <span>تقسیم ردیفی</span>
                          </button>
                          <button
                            type="button"
                            onClick={duplicateActiveLeaf}
                            title="تکثیر این بخش"
                            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[10px]"
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                          >
                            <Copy size={11} />
                            <span>تکثیر</span>
                          </button>
                          <button
                            type="button"
                            disabled={totalLeaves <= 1}
                            onClick={deleteActiveLeaf}
                            title="حذف این بخش و پر شدن با بخش مجاور"
                            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[10px] disabled:opacity-40"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--status-error)',
                              color: 'var(--status-error)',
                            }}
                          >
                            <Trash2 size={11} />
                            <span>حذف بخش</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                        <label className="flex items-center gap-1.5">
                          <span style={{ color: 'var(--text-muted)' }}>نوع محتوا:</span>
                          <select
                            value={activeLeaf.content.kind}
                            onChange={(e) =>
                              updateActiveContent(defaultContentForKind(e.target.value as SlotContent['kind']))
                            }
                            className="rounded-[4px] border px-2 py-1 text-[11px]"
                            style={{
                              backgroundColor: 'var(--bg-input)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {Object.entries(CONTENT_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </label>

                        {activeLeaf.content.kind === 'shelves' && (
                          <label className="flex items-center gap-1.5">
                            <span style={{ color: 'var(--text-muted)' }}>تعداد طبقه:</span>
                            <input
                              type="number"
                              min={1}
                              max={8}
                              value={activeLeaf.content.count}
                              onChange={(e) =>
                                updateActiveContent({
                                  kind: 'shelves',
                                  count: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                                })
                              }
                              className="font-mono-tech w-14 rounded-[4px] border px-1.5 py-1 text-center"
                              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                              dir="ltr"
                            />
                          </label>
                        )}

                        {activeLeaf.content.kind === 'doors' && (() => {
                          const dc = activeLeaf.content;
                          return (
                            <>
                              <select
                                value={dc.count}
                                onChange={(e) =>
                                  updateActiveContent({
                                    kind: 'doors',
                                    count: Number(e.target.value) === 1 ? 1 : 2,
                                    withShelves: dc.withShelves ?? 1,
                                    hingeSide: dc.hingeSide ?? 'left',
                                  })
                                }
                                className="rounded-[4px] border px-2 py-1"
                                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                              >
                                <option value={1}>تک‌درب</option>
                                <option value={2}>دودرب</option>
                              </select>
                              {dc.count === 1 && (
                                <select
                                  value={dc.hingeSide ?? 'left'}
                                  onChange={(e) =>
                                    updateActiveContent({
                                      kind: 'doors',
                                      count: 1,
                                      withShelves: dc.withShelves ?? 1,
                                      hingeSide: e.target.value === 'right' ? 'right' : 'left',
                                    })
                                  }
                                  className="rounded-[4px] border px-2 py-1"
                                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                                >
                                  <option value="left">لولا چپ</option>
                                  <option value="right">لولا راست</option>
                                </select>
                              )}
                              <label className="flex items-center gap-1">
                                <span style={{ color: 'var(--text-muted)' }}>طبقه:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={6}
                                  value={dc.withShelves ?? 1}
                                  onChange={(e) =>
                                    updateActiveContent({
                                      kind: 'doors',
                                      count: dc.count,
                                      withShelves: Math.max(0, Math.min(6, Number(e.target.value) || 0)),
                                      hingeSide: dc.hingeSide ?? 'left',
                                    })
                                  }
                                  className="font-mono-tech w-12 rounded-[4px] border px-1.5 py-1 text-center"
                                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                                  dir="ltr"
                                />
                              </label>
                            </>
                          );
                        })()}

                        {activeLeaf.content.kind === 'drawers' && (
                          <label className="flex items-center gap-1.5">
                            <span style={{ color: 'var(--text-muted)' }}>تعداد کشو:</span>
                            <input
                              type="number"
                              min={1}
                              max={6}
                              value={activeLeaf.content.count}
                              onChange={(e) =>
                                updateActiveContent({
                                  kind: 'drawers',
                                  count: Math.max(1, Math.min(6, Number(e.target.value) || 1)),
                                })
                              }
                              className="font-mono-tech w-14 rounded-[4px] border px-1.5 py-1 text-center"
                              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                              dir="ltr"
                            />
                          </label>
                        )}

                        {activeLeaf.content.kind === 'oven-niche' && (
                          <label className="flex items-center gap-1.5">
                            <span style={{ color: 'var(--text-muted)' }}>ارتفاع فر:</span>
                            <input
                              type="number"
                              min={420}
                              max={900}
                              step={5}
                              value={activeLeaf.content.nicheHeight}
                              onChange={(e) =>
                                updateActiveContent({
                                  kind: 'oven-niche',
                                  nicheHeight: Math.max(420, Math.min(900, Number(e.target.value) || 595)),
                                })
                              }
                              className="font-mono-tech w-16 rounded-[4px] border px-1.5 py-1 text-center"
                              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                              dir="ltr"
                            />
                            <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>mm</span>
                          </label>
                        )}

                        {activeLeaf.content.kind === 'microwave' && (
                          <label className="flex items-center gap-1.5">
                            <span style={{ color: 'var(--text-muted)' }}>ارتفاع مایکروویو:</span>
                            <input
                              type="number"
                              min={320}
                              max={600}
                              step={5}
                              value={activeLeaf.content.nicheHeight}
                              onChange={(e) =>
                                updateActiveContent({
                                  kind: 'microwave',
                                  nicheHeight: Math.max(320, Math.min(600, Number(e.target.value) || 385)),
                                })
                              }
                              className="font-mono-tech w-16 rounded-[4px] border px-1.5 py-1 text-center"
                              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                              dir="ltr"
                            />
                            <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }}>mm</span>
                          </label>
                        )}

                        {activeLeaf.content.kind === 'spice-rack' && (
                          <select
                            value={activeLeaf.content.tiers}
                            onChange={(e) =>
                              updateActiveContent({
                                kind: 'spice-rack',
                                tiers: Math.max(2, Math.min(4, Number(e.target.value) || 3)),
                              })
                            }
                            className="rounded-[4px] border px-2 py-1"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            <option value={2}>2 طبقه سبد</option>
                            <option value={3}>3 طبقه سبد</option>
                            <option value={4}>4 طبقه سبد</option>
                          </select>
                        )}

                        {activeLeaf.content.kind === 'pullout-bin' && (
                          <select
                            value={activeLeaf.content.bins}
                            onChange={(e) =>
                              updateActiveContent({
                                kind: 'pullout-bin',
                                bins: Number(e.target.value) === 1 ? 1 : 2,
                              })
                            }
                            className="rounded-[4px] border px-2 py-1"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            <option value={1}>تک‌سطل</option>
                            <option value={2}>دوقلو (تفکیک)</option>
                          </select>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Splits manager list */}
                  {splitRows.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        مدیریت جداکننده‌ها ({splitRows.length})
                      </div>
                      {splitRows.map(({ node, label, containerW, containerH, firstMm, secondMm }) => {
                        const usable = Math.max(100, (node.axis === 'v' ? containerW : containerH) - bodyT);
                        return (
                          <div
                            key={node.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border px-2.5 py-1.5 text-[11px]"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                                {label}
                              </span>
                              <span className="font-mono-tech text-[10px]" style={{ color: 'var(--text-muted)' }} dir="ltr">
                                {firstMm} | {secondMm}mm
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="range"
                                min={0.15}
                                max={0.85}
                                step={0.01}
                                value={node.ratio}
                                onChange={(e) => {
                                  const r = Number(e.target.value);
                                  setDef((prev) => ({
                                    ...prev,
                                    root: updateNode(prev.root, node.id, (n) =>
                                      n.type === 'split' ? { ...n, ratio: r } : n
                                    ),
                                  }));
                                }}
                                className="cad-slider w-20"
                              />
                              <input
                                type="number"
                                min={Math.round(usable * 0.15)}
                                max={Math.round(usable * 0.85)}
                                step={10}
                                value={firstMm}
                                onChange={(e) => {
                                  const target = Number(e.target.value);
                                  if (!Number.isFinite(target)) return;
                                  const r = Math.min(0.85, Math.max(0.15, target / usable));
                                  pushHistory((prev) => ({
                                    ...prev,
                                    root: updateNode(prev.root, node.id, (n) =>
                                      n.type === 'split' ? { ...n, ratio: Number(r.toFixed(3)) } : n
                                    ),
                                  }));
                                }}
                                title="اندازه بخش اول (mm)"
                                className="font-mono-tech w-14 rounded-[4px] border px-1 py-0.5 text-center text-[10px]"
                                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                                dir="ltr"
                              />
                              <button
                                type="button"
                                title="جابه‌جایی دو بخش"
                                onClick={() =>
                                  pushHistory((prev) => ({
                                    ...prev,
                                    root: swapSplitChildren(prev.root, node.id),
                                  }))
                                }
                                className="rounded-[4px] border p-1"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                              >
                                <ArrowLeftRight size={11} />
                              </button>
                              <button
                                type="button"
                                title="تبدیل ستونی ⇄ ردیفی"
                                onClick={() =>
                                  pushHistory((prev) => ({
                                    ...prev,
                                    root: flipSplitAxis(prev.root, node.id),
                                  }))
                                }
                                className="rounded-[4px] border p-1"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                              >
                                <RotateCw size={11} />
                              </button>
                              <button
                                type="button"
                                title="حذف جداکننده و نگه‌داشتن بخش اول"
                                onClick={() => {
                                  const res = removeSplitKeep(def.root, node.id, 'first');
                                  pushHistory((prev) => ({ ...prev, root: res.nextRoot }));
                                  setSelectedSlotId(res.focusLeafId);
                                }}
                                className="whitespace-nowrap rounded-[4px] border px-1.5 py-0.5 text-[10px]"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                              >
                                نگه‌داشتن {node.axis === 'v' ? 'چپ' : 'پایین'}
                              </button>
                              <button
                                type="button"
                                title="حذف جداکننده و نگه‌داشتن بخش دوم"
                                onClick={() => {
                                  const res = removeSplitKeep(def.root, node.id, 'second');
                                  pushHistory((prev) => ({ ...prev, root: res.nextRoot }));
                                  setSelectedSlotId(res.focusLeafId);
                                }}
                                className="whitespace-nowrap rounded-[4px] border px-1.5 py-0.5 text-[10px]"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                              >
                                نگه‌داشتن {node.axis === 'v' ? 'راست' : 'بالا'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'catalog' && (
                <>
                  {/* Quick Starter Presets */}
                  <div>
                    <div className="mb-1.5 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                      الگوهای آماده (شروع سریع)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      {UNIT_BUILDER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPreset(preset.id)}
                          className="rounded-[4px] border p-2 text-right transition-colors hover:border-[var(--accent)]"
                          style={{
                            backgroundColor: 'var(--bg-panel)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="text-[11px] font-semibold">{preset.label}</div>
                          <div className="line-clamp-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {preset.description}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Built-in Accessories & Appliances Catalog */}
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                        کاتالوگ تجهیزات و اکسسوری توکار
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {ACCESSORY_CATEGORY_LABELS.map((cat) => {
                          const active = accCategoryFilter === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setAccCategoryFilter(cat.id)}
                              className="whitespace-nowrap rounded-[4px] border px-2 py-0.5 text-[10px] font-medium"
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
                                      color: 'var(--text-secondary)',
                                    }
                              }
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {filteredAccessories.map((item) => {
                        const mappedKind = mapAccessoryToSlotKind(item.kind);
                        const isActive = item.cutoutKind
                          ? def.hasCountertop && def.countertopCutout === item.cutoutKind
                          : mappedKind !== null && activeLeaf?.content.kind === mappedKind;
                        const suitable = item.suitableCategories.includes(def.category);
                        return (
                          <button
                            key={item.kind}
                            type="button"
                            onClick={() => applyAccessoryItem(item)}
                            className="flex items-start gap-2 rounded-[4px] border p-2 text-right transition-colors"
                            style={
                              isActive
                                ? {
                                    backgroundColor: 'var(--accent-soft)',
                                    borderColor: 'var(--accent)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-subtle)',
                                    opacity: suitable ? 1 : 0.72,
                                  }
                            }
                            title={item.description.fa}
                          >
                            <span
                              className="mt-0.5 shrink-0"
                              style={{ color: isActive ? 'var(--accent)' : 'var(--text-secondary)' }}
                            >
                              {renderAccessoryIcon(item.kind)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate text-[11px] font-semibold">{item.name.fa}</span>
                                <span
                                  className="font-mono-tech shrink-0 text-[10px]"
                                  style={{ color: 'var(--text-muted)' }}
                                  dir="ltr"
                                >
                                  {item.recommendedW}×{item.recommendedH}
                                </span>
                              </div>
                              <div className="line-clamp-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {item.description.fa}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Material Pickers (live updates 3D preview & saved room placements) */}
                  <div
                    className="rounded-[4px] border p-3"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="mb-2 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                      متریال پیش‌فرض یونیت (نمایش زنده در سه‌بعدی)
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(
                        [
                          { role: 'body', label: 'بدنه و جداکننده‌ها', list: boardMaterials },
                          { role: 'front', label: 'درب و نمای کشو', list: boardMaterials },
                          { role: 'shelf', label: 'طبقات داخلی', list: boardMaterials },
                          ...(def.hasCountertop
                            ? [{ role: 'countertop', label: 'صفحه روکابینتی', list: counterMaterials.length ? counterMaterials : boardMaterials }]
                            : []),
                        ] as const
                      ).map((row) => (
                        <label key={row.role} className="flex flex-col gap-1 text-[11px]">
                          <span style={{ color: 'var(--text-muted)' }}>{row.label}</span>
                          <select
                            value={effectiveMaterialMap[row.role] ?? ''}
                            onChange={(e) => updateMaterialChoice(row.role, e.target.value)}
                            className="rounded-[4px] border px-2 py-1 text-[11px]"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            {row.list.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name.fa} ({m.thickness}mm)
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'specs' && (
                <>
                  {/* Meta & Names */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-muted)' }}>نام یونیت (فارسی)</span>
                      <input
                        value={def.nameFa}
                        onChange={(e) => setDef((prev) => ({ ...prev, nameFa: e.target.value }))}
                        className="rounded-[4px] border px-2 py-1 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-muted)' }}>نام انگلیسی</span>
                      <input
                        dir="ltr"
                        value={def.nameEn}
                        onChange={(e) => setDef((prev) => ({ ...prev, nameEn: e.target.value }))}
                        className="font-mono-tech rounded-[4px] border px-2 py-1 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px]">
                      <span style={{ color: 'var(--text-muted)' }}>ارتفاع نصب از کف (mm)</span>
                      <input
                        type="number"
                        min={0}
                        max={2200}
                        step={10}
                        dir="ltr"
                        value={def.elevation}
                        onChange={(e) =>
                          pushHistory((prev) => ({
                            ...prev,
                            elevation: Math.max(0, Math.min(2200, Number(e.target.value) || 0)),
                          }))
                        }
                        className="font-mono-tech rounded-[4px] border px-2 py-1 text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </label>
                  </div>

                  {/* Cutout select */}
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="flex items-center gap-1.5">
                      <span style={{ color: 'var(--text-muted)' }}>برش صفحه روکابینتی:</span>
                      <select
                        value={def.hasCountertop ? def.countertopCutout ?? 'none' : 'none'}
                        onChange={(e) => {
                          const val = e.target.value as 'none' | 'sink' | 'hob';
                          pushHistory((prev) => ({
                            ...prev,
                            hasCountertop: val === 'none' ? prev.hasCountertop : true,
                            countertopCutout: val,
                          }));
                        }}
                        className="rounded-[4px] border px-2 py-1 text-[11px]"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option value="none">بدون برش</option>
                        <option value="sink">برش سینک</option>
                        <option value="hob">برش گاز</option>
                      </select>
                    </label>
                  </div>

                  {/* Cost estimation strip */}
                  <div
                    className="grid grid-cols-3 gap-2 rounded-[4px] border p-3 text-center"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>برآورد متریال ورق</div>
                      <div className="text-xs font-bold tabular-nums">{formatMoney(costEstimate.matCost, currency)}</div>
                    </div>
                    <div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>برآورد یراق و اکسسوری</div>
                      <div className="text-xs font-bold tabular-nums">{formatMoney(costEstimate.hwCost, currency)}</div>
                    </div>
                    <div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>جمع تخمینی</div>
                      <div className="text-xs font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
                        {formatMoney(costEstimate.total, currency)}
                      </div>
                    </div>
                  </div>

                  {/* Cut list table */}
                  <div>
                    <div className="mb-1 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      لیست قطعات تولیدی ({previewResult.parts.length} قطعه)
                    </div>
                    <div
                      className="max-h-52 overflow-y-auto rounded-[4px] border"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <table className="w-full text-[11px]">
                        <thead style={{ backgroundColor: 'var(--bg-panel)' }}>
                          <tr className="text-right">
                            <th className="px-2 py-1 font-medium">کد</th>
                            <th className="px-2 py-1 font-medium">قطعه</th>
                            <th className="px-2 py-1 font-medium">ابعاد برش (mm)</th>
                            <th className="px-2 py-1 font-medium">تعداد</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previewResult.parts.map((p, idx) => (
                            <tr
                              key={`${p.id}-${idx}`}
                              className="border-t"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <td className="font-mono-tech px-2 py-1 text-[10px]" dir="ltr">{p.label}</td>
                              <td className="px-2 py-1">{p.name}</td>
                              <td className="font-mono-tech px-2 py-1" dir="ltr">
                                {p.cut.length}×{p.cut.width}×{p.thickness}
                              </td>
                              <td className="font-mono-tech px-2 py-1" dir="ltr">{p.qty}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Hardware list */}
                  <div>
                    <div className="mb-1 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      یراق‌آلات و اکسسوری ({previewResult.hardware.length} ردیف)
                    </div>
                    <div
                      className="max-h-36 overflow-y-auto rounded-[4px] border"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <table className="w-full text-[11px]">
                        <tbody>
                          {previewResult.hardware.map((h, idx) => {
                            const meta = hardwareCatalog.find((x) => x.id === h.itemId);
                            return (
                              <tr
                                key={`${h.itemId}-${idx}`}
                                className="border-t first:border-t-0"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                <td className="px-2 py-1">{meta?.name.fa ?? h.itemId}</td>
                                <td className="px-2 py-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  {h.reason}
                                </td>
                                <td className="font-mono-tech px-2 py-1 text-left" dir="ltr">
                                  {h.qty} {meta?.unit.fa ?? ''}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Left: Live 3D Studio Preview */}
          <div className="flex min-h-0 flex-col gap-2.5 p-4 lg:col-span-5" style={{ backgroundColor: 'var(--bg-canvas)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                پیش‌نمایش زنده سه‌بعدی
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowBayHighlight((v) => !v)}
                  className="whitespace-nowrap rounded-[4px] border px-2 py-1 text-[10px]"
                  style={
                    showBayHighlight
                      ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                      : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                  }
                >
                  کادر بخش
                </button>
                <button
                  type="button"
                  onClick={() => setDoorsOpen((v) => !v)}
                  className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-[11px] font-medium"
                  style={
                    doorsOpen
                      ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-text)' }
                      : { borderColor: 'var(--border-subtle)', color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface)' }
                  }
                >
                  <DoorOpen size={12} />
                  <span>{doorsOpen ? 'بستن درب و کشو' : 'باز کردن درب و کشو'}</span>
                </button>
              </div>
            </div>

            <div className="min-h-[280px] flex-1">
              <UnitMiniPreview3D
                parts={previewResult.parts}
                materials={materials}
                width={def.width}
                height={def.height}
                depth={def.depth}
                elevation={def.elevation}
                dark={dark}
                explode={explode}
                doorsOpen={doorsOpen}
                accessories={compiled.accessories}
                countertopCutout={def.hasCountertop ? def.countertopCutout ?? 'none' : 'none'}
                highlightBox={highlightBox}
                cameraPreset={cameraPreset}
                onCameraPresetChange={setCameraPreset}
              />
            </div>

            <label className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <span>نمای منفجر:</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={explode}
                onChange={(e) => setExplode(Number(e.target.value))}
                className="cad-slider flex-1"
              />
              <span className="font-mono-tech w-9 text-center" dir="ltr">
                {Math.round(explode * 100)}%
              </span>
            </label>

            {(validationIssues.length > 0 || previewResult.warnings.length > 0) && (
              <div
                className="max-h-24 space-y-1 overflow-y-auto rounded-[4px] border p-2 text-[11px]"
                style={{
                  backgroundColor: 'var(--status-warning-bg)',
                  borderColor: 'var(--status-warning)',
                  color: 'var(--status-warning)',
                }}
              >
                {validationIssues.map((msg, i) => (
                  <div key={`v-${i}`} className="flex items-center gap-1.5">
                    <AlertTriangle size={12} className="shrink-0" />
                    <span>{msg}</span>
                  </div>
                ))}
                {previewResult.warnings.map((w, i) => (
                  <div key={`w-${i}`} className="flex items-center gap-1.5">
                    <AlertTriangle size={12} className="shrink-0" />
                    <span>{w.message.fa}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex shrink-0 items-center justify-between border-t px-4 py-2.5"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-[4px] border px-3 py-1.5 text-xs"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            انصراف
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSave(def, false)}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-3 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              <Save size={13} />
              <span>ذخیره در کتابخانه</span>
            </button>
            <button
              type="button"
              onClick={() => onSave(def, true)}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 py-1.5 text-xs font-medium"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Plus size={13} />
              <span>ذخیره و افزودن به فضا</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
