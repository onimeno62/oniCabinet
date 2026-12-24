import type {
  ConstructionProfile,
  HardwareRule,
  PanelDef,
  SlotAccessoryPlacement,
  UnitCategory,
  UnitTemplate,
} from '../model/types';
import { getAccessoryByKind } from './accessories';

export type SlotContent =
  | { kind: 'empty' }
  | { kind: 'shelves'; count: number }
  | { kind: 'doors'; count: 1 | 2; withShelves?: number; hingeSide?: 'left' | 'right' }
  | { kind: 'drawers'; count: number }
  | { kind: 'oven-niche'; nicheHeight: number }
  | { kind: 'microwave'; nicheHeight: number }
  | { kind: 'spice-rack'; tiers: number }
  | { kind: 'bottle-rack' }
  | { kind: 'pullout-bin'; bins: 1 | 2 }
  | { kind: 'dish-rack' }
  | { kind: 'rod' };

export type SlotNode =
  | {
      id: string;
      type: 'leaf';
      content: SlotContent;
    }
  | {
      id: string;
      type: 'split';
      axis: 'h' | 'v'; // h = stacked rows (bottom -> top), v = side-by-side columns (left -> right)
      ratio: number; // fraction allocated to first child (0.15 .. 0.85)
      first: SlotNode;
      second: SlotNode;
    };

export interface CustomSlotUnitDef {
  id: string;
  nameFa: string;
  nameEn: string;
  category: UnitCategory;
  width: number;
  height: number;
  depth: number;
  elevation: number;
  hasPlinth: boolean;
  hasCountertop: boolean;
  countertopCutout?: 'none' | 'sink' | 'hob';
  materialMap?: Record<string, string>;
  root: SlotNode;
  createdAt: string;
}

export interface SlotBounds {
  x: string;
  y: string;
  w: string;
  h: string;
  estX: number;
  estY: number;
  estW: number;
  estH: number;
  outer: {
    left: boolean;
    right: boolean;
    bottom: boolean;
    top: boolean;
  };
}

export interface SlotLayoutLeaf {
  id: string;
  content: SlotContent;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SlotLayoutDivider {
  splitId: string;
  axis: 'h' | 'v';
  ratio: number;
  /** Bounds of parent container in mm from inner bottom-left origin */
  parentX: number;
  parentY: number;
  parentW: number;
  parentH: number;
  /** Divider center rect in mm */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SlotLayoutMap {
  leaves: SlotLayoutLeaf[];
  dividers: SlotLayoutDivider[];
}

export interface UnitBuilderPreset {
  id: string;
  label: string;
  description: string;
  category: UnitCategory;
  build: () => Omit<CustomSlotUnitDef, 'id' | 'createdAt'>;
}

export function createSlotId(): string {
  return `sl-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDefaultCustomSlotUnit(category: UnitCategory = 'base'): CustomSlotUnitDef {
  const isWall = category === 'wall';
  const isTall = category === 'tall' || category === 'wardrobe';
  const w = isTall ? 900 : 800;
  const h = isWall ? 720 : isTall ? 2220 : 870;
  const d = isWall ? 320 : category === 'wardrobe' ? 600 : 560;
  return {
    id: `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    nameFa: isWall ? 'دیواری سفارشی' : isTall ? 'ایستاده سفارشی' : 'زمینی سفارشی',
    nameEn: isWall ? 'Custom Wall Unit' : isTall ? 'Custom Tall Unit' : 'Custom Base Unit',
    category,
    width: w,
    height: h,
    depth: d,
    elevation: isWall ? 1500 : 0,
    hasPlinth: !isWall,
    hasCountertop: category === 'base',
    root: isWall
      ? { id: createSlotId(), type: 'leaf', content: { kind: 'doors', count: 2, withShelves: 1 } }
      : isTall
        ? {
            id: createSlotId(),
            type: 'split',
            axis: 'h',
            ratio: 0.45,
            first: { id: createSlotId(), type: 'leaf', content: { kind: 'drawers', count: 2 } },
            second: { id: createSlotId(), type: 'leaf', content: { kind: 'doors', count: 2, withShelves: 2 } },
          }
        : {
            id: createSlotId(),
            type: 'split',
            axis: 'v',
            ratio: 0.5,
            first: { id: createSlotId(), type: 'leaf', content: { kind: 'drawers', count: 2 } },
            second: { id: createSlotId(), type: 'leaf', content: { kind: 'doors', count: 1, withShelves: 1 } },
          },
    createdAt: new Date().toISOString(),
  };
}

export function validateSlotTree(
  node: SlotNode,
  innerW: number,
  innerH: number,
  bodyT = 16
): string[] {
  const issues: string[] = [];
  if (innerW < 100) issues.push(`عرض داخلی یک بخش کمتر از 100mm است (${Math.round(innerW)}mm).`);
  if (innerH < 100) issues.push(`ارتفاع داخلی یک بخش کمتر از 100mm است (${Math.round(innerH)}mm).`);

  if (node.type === 'leaf') {
    const c = node.content;
    const accKey =
      c.kind === 'oven-niche'
        ? 'oven'
        : c.kind === 'microwave' ||
            c.kind === 'spice-rack' ||
            c.kind === 'bottle-rack' ||
            c.kind === 'pullout-bin' ||
            c.kind === 'dish-rack'
          ? c.kind
          : null;
    if (accKey) {
      const meta = getAccessoryByKind(accKey);
      if (meta) {
        if (innerW < meta.minW) {
          issues.push(
            `عرض فضای "${meta.name.fa}" (${Math.round(innerW)}mm) کمتر از حداقل ${meta.minW}mm است.`
          );
        }
        if (innerH < meta.minH) {
          issues.push(
            `ارتفاع فضای "${meta.name.fa}" (${Math.round(innerH)}mm) کمتر از حداقل ${meta.minH}mm است.`
          );
        }
      }
    }
  } else {
    const r = Math.min(0.85, Math.max(0.15, node.ratio));
    if (node.axis === 'v') {
      const w1 = (innerW - bodyT) * r;
      const w2 = (innerW - bodyT) * (1 - r);
      issues.push(...validateSlotTree(node.first, w1, innerH, bodyT));
      issues.push(...validateSlotTree(node.second, w2, innerH, bodyT));
    } else {
      const h1 = (innerH - bodyT) * r;
      const h2 = (innerH - bodyT) * (1 - r);
      issues.push(...validateSlotTree(node.first, innerW, h1, bodyT));
      issues.push(...validateSlotTree(node.second, innerW, h2, bodyT));
    }
  }
  return issues;
}

/**
 * Computes exact mm rectangles for all leaf bays and split dividers in the visual schematic editor.
 */
export function computeSlotLayoutRects(
  root: SlotNode,
  innerW: number,
  innerH: number,
  bodyT = 16
): SlotLayoutMap {
  const leaves: SlotLayoutLeaf[] = [];
  const dividers: SlotLayoutDivider[] = [];

  const visit = (node: SlotNode, x: number, y: number, w: number, h: number) => {
    if (node.type === 'leaf') {
      leaves.push({ id: node.id, content: node.content, x, y, w, h });
      return;
    }
    const r = Math.min(0.85, Math.max(0.15, node.ratio));
    if (node.axis === 'v') {
      const w1 = Math.max(0, (w - bodyT) * r);
      const w2 = Math.max(0, w - bodyT - w1);
      dividers.push({
        splitId: node.id,
        axis: 'v',
        ratio: r,
        parentX: x,
        parentY: y,
        parentW: w,
        parentH: h,
        x: x + w1,
        y,
        w: bodyT,
        h,
      });
      visit(node.first, x, y, w1, h);
      visit(node.second, x + w1 + bodyT, y, w2, h);
    } else {
      const h1 = Math.max(0, (h - bodyT) * r);
      const h2 = Math.max(0, h - bodyT - h1);
      dividers.push({
        splitId: node.id,
        axis: 'h',
        ratio: r,
        parentX: x,
        parentY: y,
        parentW: w,
        parentH: h,
        x,
        y: y + h1,
        w,
        h: bodyT,
      });
      visit(node.first, x, y, w, h1);
      visit(node.second, x, y + h1 + bodyT, w, h2);
    }
  };

  visit(root, 0, 0, Math.max(0, innerW), Math.max(0, innerH));
  return { leaves, dividers };
}

export function cloneSlotTreeWithNewIds(node: SlotNode): SlotNode {
  if (node.type === 'leaf') {
    return { id: createSlotId(), type: 'leaf', content: { ...node.content } };
  }
  return {
    id: createSlotId(),
    type: 'split',
    axis: node.axis,
    ratio: node.ratio,
    first: cloneSlotTreeWithNewIds(node.first),
    second: cloneSlotTreeWithNewIds(node.second),
  };
}

function getFirstLeafId(node: SlotNode): string {
  return node.type === 'leaf' ? node.id : getFirstLeafId(node.first);
}

/**
 * Deletes a specific leaf node and cleanly collapses its parent split so the sibling fills the space.
 * Returns null if the target is the sole root leaf.
 */
export function removeLeafById(
  root: SlotNode,
  leafId: string
): { nextRoot: SlotNode; focusLeafId: string } | null {
  if (root.type === 'leaf') return null;

  let focusLeafId: string | null = null;
  const collapse = (node: SlotNode): SlotNode => {
    if (node.type === 'leaf') return node;
    if (node.first.type === 'leaf' && node.first.id === leafId) {
      focusLeafId = getFirstLeafId(node.second);
      return node.second;
    }
    if (node.second.type === 'leaf' && node.second.id === leafId) {
      focusLeafId = getFirstLeafId(node.first);
      return node.first;
    }
    return {
      ...node,
      first: collapse(node.first),
      second: collapse(node.second),
    };
  };

  const nextRoot = collapse(root);
  if (!focusLeafId) return null;
  return { nextRoot, focusLeafId };
}

export function removeSplitKeep(
  root: SlotNode,
  splitId: string,
  keep: 'first' | 'second'
): { nextRoot: SlotNode; focusLeafId: string } {
  let focusLeafId: string | null = null;
  const run = (node: SlotNode): SlotNode => {
    if (node.type === 'split' && node.id === splitId) {
      const kept = keep === 'first' ? node.first : node.second;
      focusLeafId = getFirstLeafId(kept);
      return kept;
    }
    if (node.type === 'split') {
      return {
        ...node,
        first: run(node.first),
        second: run(node.second),
      };
    }
    return node;
  };
  const nextRoot = run(root);
  return { nextRoot, focusLeafId: focusLeafId ?? getFirstLeafId(nextRoot) };
}

export function swapSplitChildren(root: SlotNode, splitId: string): SlotNode {
  if (root.type === 'leaf') return root;
  if (root.id === splitId) {
    return {
      ...root,
      ratio: Number((1 - root.ratio).toFixed(2)),
      first: root.second,
      second: root.first,
    };
  }
  return {
    ...root,
    first: swapSplitChildren(root.first, splitId),
    second: swapSplitChildren(root.second, splitId),
  };
}

export function flipSplitAxis(root: SlotNode, splitId: string): SlotNode {
  if (root.type === 'leaf') return root;
  if (root.id === splitId) {
    return {
      ...root,
      axis: root.axis === 'v' ? 'h' : 'v',
    };
  }
  return {
    ...root,
    first: flipSplitAxis(root.first, splitId),
    second: flipSplitAxis(root.second, splitId),
  };
}

export function duplicateLeafInSplit(
  root: SlotNode,
  leafId: string,
  axis: 'v' | 'h'
): { nextRoot: SlotNode; newLeafId: string } {
  const newLeafId = createSlotId();
  const run = (node: SlotNode): SlotNode => {
    if (node.type === 'leaf' && node.id === leafId) {
      return {
        id: createSlotId(),
        type: 'split',
        axis,
        ratio: 0.5,
        first: node,
        second: { id: newLeafId, type: 'leaf', content: { ...node.content } },
      };
    }
    if (node.type === 'split') {
      return {
        ...node,
        first: run(node.first),
        second: run(node.second),
      };
    }
    return node;
  };
  return { nextRoot: run(root), newLeafId };
}

export function countLeafNodes(node: SlotNode): number {
  if (node.type === 'leaf') return 1;
  return countLeafNodes(node.first) + countLeafNodes(node.second);
}

export const UNIT_BUILDER_PRESETS: UnitBuilderPreset[] = [
  {
    id: 'preset-base-drawer-door',
    label: 'زمینی کشو + درب',
    description: 'دوبخش ستونی: 3 کشو و تک‌درب با طبقه',
    category: 'base',
    build: () => ({
      nameFa: 'زمینی کشو و درب',
      nameEn: 'Base Drawer + Door',
      category: 'base',
      width: 900,
      height: 870,
      depth: 560,
      elevation: 0,
      hasPlinth: true,
      hasCountertop: true,
      countertopCutout: 'none',
      root: {
        id: createSlotId(),
        type: 'split',
        axis: 'v',
        ratio: 0.5,
        first: { id: createSlotId(), type: 'leaf', content: { kind: 'drawers', count: 3 } },
        second: { id: createSlotId(), type: 'leaf', content: { kind: 'doors', count: 1, withShelves: 1, hingeSide: 'right' } },
      },
    }),
  },
  {
    id: 'preset-base-3drawers',
    label: 'کشویی 3 کشو',
    description: 'کابینت زمینی تمام کشو استاندارد',
    category: 'base',
    build: () => ({
      nameFa: 'کشویی 3 کشو',
      nameEn: '3-Drawer Base',
      category: 'base',
      width: 800,
      height: 870,
      depth: 560,
      elevation: 0,
      hasPlinth: true,
      hasCountertop: true,
      countertopCutout: 'none',
      root: { id: createSlotId(), type: 'leaf', content: { kind: 'drawers', count: 3 } },
    }),
  },
  {
    id: 'preset-sink-spice',
    label: 'سینک + ادویه ریلی',
    description: 'برش سینک با سوپرمارکت ادویه کنار',
    category: 'base',
    build: () => ({
      nameFa: 'سینک با سوپرمارکت ادویه',
      nameEn: 'Sink + Spice Rack Base',
      category: 'base',
      width: 1000,
      height: 870,
      depth: 560,
      elevation: 0,
      hasPlinth: true,
      hasCountertop: true,
      countertopCutout: 'sink',
      root: {
        id: createSlotId(),
        type: 'split',
        axis: 'v',
        ratio: 0.22,
        first: { id: createSlotId(), type: 'leaf', content: { kind: 'spice-rack', tiers: 3 } },
        second: { id: createSlotId(), type: 'leaf', content: { kind: 'doors', count: 2, withShelves: 0 } },
      },
    }),
  },
  {
    id: 'preset-tall-oven-mw',
    label: 'ستون فر و مایکروویو',
    description: 'کشو پایین، فر، مایکروویو و کمد بالا',
    category: 'tall',
    build: () => ({
      nameFa: 'ستون فر و مایکروویو',
      nameEn: 'Oven & Microwave Tower',
      category: 'tall',
      width: 640,
      height: 2220,
      depth: 560,
      elevation: 0,
      hasPlinth: true,
      hasCountertop: false,
      countertopCutout: 'none',
      root: {
        id: createSlotId(),
        type: 'split',
        axis: 'h',
        ratio: 0.3,
        first: { id: createSlotId(), type: 'leaf', content: { kind: 'drawers', count: 2 } },
        second: {
          id: createSlotId(),
          type: 'split',
          axis: 'h',
          ratio: 0.42,
          first: { id: createSlotId(), type: 'leaf', content: { kind: 'oven-niche', nicheHeight: 595 } },
          second: {
            id: createSlotId(),
            type: 'split',
            axis: 'h',
            ratio: 0.48,
            first: { id: createSlotId(), type: 'leaf', content: { kind: 'microwave', nicheHeight: 385 } },
            second: { id: createSlotId(), type: 'leaf', content: { kind: 'doors', count: 1, withShelves: 1, hingeSide: 'left' } },
          },
        },
      },
    }),
  },
  {
    id: 'preset-wall-dish-rack',
    label: 'دیواری آبچکان',
    description: 'کابینت دیواری دودرب مجهز به آبچکان استیل',
    category: 'wall',
    build: () => ({
      nameFa: 'کابینت دیواری آبچکان',
      nameEn: 'Wall Dish Drainer',
      category: 'wall',
      width: 800,
      height: 720,
      depth: 320,
      elevation: 1500,
      hasPlinth: false,
      hasCountertop: false,
      countertopCutout: 'none',
      root: { id: createSlotId(), type: 'leaf', content: { kind: 'dish-rack' } },
    }),
  },
  {
    id: 'preset-wardrobe-combo',
    label: 'کمد لباس ترکیبی',
    description: 'رگال لباس چپ + کشو و طبقات راست',
    category: 'wardrobe',
    build: () => ({
      nameFa: 'کمد لباس ترکیبی',
      nameEn: 'Combo Wardrobe',
      category: 'wardrobe',
      width: 1200,
      height: 2400,
      depth: 600,
      elevation: 0,
      hasPlinth: true,
      hasCountertop: false,
      countertopCutout: 'none',
      root: {
        id: createSlotId(),
        type: 'split',
        axis: 'v',
        ratio: 0.55,
        first: { id: createSlotId(), type: 'leaf', content: { kind: 'rod' } },
        second: {
          id: createSlotId(),
          type: 'split',
          axis: 'h',
          ratio: 0.35,
          first: { id: createSlotId(), type: 'leaf', content: { kind: 'drawers', count: 3 } },
          second: { id: createSlotId(), type: 'leaf', content: { kind: 'shelves', count: 3 } },
        },
      },
    }),
  },
];

/**
 * Pure compiler: transforms a declarative visual slot tree into a standard parametric UnitTemplate.
 * This ensures custom units support 3D preview, exploded view, Plan, Elevation, Cut List, Nesting,
 * CNC Drilling, Assembly Manuals, QR Labels, and DXF export identically to built-in templates.
 */
export function compileSlotUnitToTemplate(
  def: CustomSlotUnitDef,
  profile?: ConstructionProfile
): UnitTemplate {
  const bodyT = profile?.thickness.body ?? 16;
  const plinthH = def.hasPlinth ? (profile?.plinth.height ?? 100) : 0;
  const panels: PanelDef[] = [];
  const hardware: HardwareRule[] = [];
  const accessories: SlotAccessoryPlacement[] = [];
  const plinthExpr = def.hasPlinth ? 'plinth' : '0';

  let hingeCount = 0;
  let slidePairs = 0;
  let handleCount = 0;
  let shelfPins = 0;
  let rodSets = 0;
  let spiceRacks = 0;
  let bottleRacks = 0;
  let pulloutBins = 0;
  let dishRacks = 0;

  // Carcass outer shell
  panels.push(
    {
      id: 'sideL',
      role: 'side',
      name: { fa: 'بدنه چپ', en: 'Left Side' },
      size: { w: 't', h: `height - ${plinthExpr}`, d: 'depth' },
      pos: { x: '0', y: plinthExpr, z: '0' },
      grain: 'length',
      edges: 'front-only',
      materialRole: 'body',
    },
    {
      id: 'sideR',
      role: 'side',
      name: { fa: 'بدنه راست', en: 'Right Side' },
      size: { w: 't', h: `height - ${plinthExpr}`, d: 'depth' },
      pos: { x: 'width - t', y: plinthExpr, z: '0' },
      grain: 'length',
      edges: 'front-only',
      materialRole: 'body',
    },
    {
      id: 'bottom',
      role: 'bottom',
      name: { fa: 'کف یونیت', en: 'Bottom' },
      size: { w: 'width - 2*t', h: 't', d: 'depth - backInset' },
      pos: { x: 't', y: plinthExpr, z: 'backInset' },
      grain: 'length',
      edges: 'front-only',
      materialRole: 'body',
    },
    def.hasCountertop
      ? {
          id: 'railF',
          role: 'rail',
          name: { fa: 'قید جلو', en: 'Front Rail' },
          size: { w: 'width - 2*t', h: 't', d: '90' },
          pos: { x: 't', y: 'height - t', z: 'depth - 90' },
          grain: 'length',
          edges: 'front-only',
          materialRole: 'body',
        }
      : {
          id: 'top',
          role: 'top',
          name: { fa: 'سقف یونیت', en: 'Top' },
          size: { w: 'width - 2*t', h: 't', d: 'depth - backInset' },
          pos: { x: 't', y: 'height - t', z: 'backInset' },
          grain: 'length',
          edges: 'front-only',
          materialRole: 'body',
        }
  );

  if (def.hasCountertop) {
    panels.push({
      id: 'railB',
      role: 'rail',
      name: { fa: 'قید پشت', en: 'Back Rail' },
      size: { w: 'width - 2*t', h: 't', d: '90' },
      pos: { x: 't', y: 'height - t', z: 'backInset' },
      grain: 'length',
      edges: 'none',
      materialRole: 'body',
    });
  }

  // Back panel
  panels.push({
    id: 'back',
    role: 'back',
    name: { fa: 'پشت‌بند', en: 'Back Panel' },
    size: {
      w: 'width - 2*backRebate',
      h: `height - ${plinthExpr} - 2*backRebate`,
      d: 'tBack',
    },
    pos: {
      x: 'backRebate',
      y: `${plinthExpr} + backRebate`,
      z: 'backMode == 1 ? -tBack : backMode == 2 ? grooveOffset : 0',
    },
    grain: 'length',
    edges: 'none',
    materialRole: 'back',
  });

  if (def.hasCountertop) {
    panels.push({
      id: 'counter',
      role: 'countertop',
      name: { fa: 'صفحه روکابینتی', en: 'Countertop' },
      size: { w: 'width', h: 'counterT', d: 'depth + counterOverhang' },
      pos: { x: '0', y: 'height', z: '0' },
      grain: 'length',
      edges: 'front-only',
      materialRole: 'countertop',
    });
  }

  let seq = 0;
  const walk = (node: SlotNode, b: SlotBounds) => {
    seq++;
    const tag = `s${seq}`;
    if (node.type === 'split') {
      const r = Math.min(0.85, Math.max(0.15, node.ratio)).toFixed(3);
      if (node.axis === 'v') {
        const w1 = `((${b.w}) - t) * ${r}`;
        const w2 = `(${b.w}) - t - (${w1})`;
        const divX = `(${b.x}) + (${w1})`;
        const x2 = `${divX} + t`;
        panels.push({
          id: `div-${tag}`,
          role: 'divider',
          name: { fa: `دیوایدر عمودی ${seq}`, en: `Vertical Divider ${seq}` },
          size: { w: 't', h: b.h, d: 'depth - backInset' },
          pos: { x: divX, y: b.y, z: 'backInset' },
          grain: 'length',
          edges: 'front-only',
          materialRole: 'body',
        });
        const estW1 = (b.estW - bodyT) * Number(r);
        walk(node.first, {
          x: b.x,
          y: b.y,
          w: w1,
          h: b.h,
          estX: b.estX,
          estY: b.estY,
          estW: estW1,
          estH: b.estH,
          outer: { ...b.outer, right: false },
        });
        walk(node.second, {
          x: x2,
          y: b.y,
          w: w2,
          h: b.h,
          estX: b.estX + estW1 + bodyT,
          estY: b.estY,
          estW: b.estW - bodyT - estW1,
          estH: b.estH,
          outer: { ...b.outer, left: false },
        });
      } else {
        const h1 = `((${b.h}) - t) * ${r}`;
        const h2 = `(${b.h}) - t - (${h1})`;
        const divY = `(${b.y}) + (${h1})`;
        const y2 = `${divY} + t`;
        panels.push({
          id: `hdiv-${tag}`,
          role: 'shelf',
          name: { fa: `صفحه افقی ثابت ${seq}`, en: `Fixed Shelf ${seq}` },
          size: { w: b.w, h: 't', d: 'depth - backInset' },
          pos: { x: b.x, y: divY, z: 'backInset' },
          grain: 'length',
          edges: 'front-only',
          materialRole: 'body',
        });
        const estH1 = (b.estH - bodyT) * Number(r);
        walk(node.first, {
          x: b.x,
          y: b.y,
          w: b.w,
          h: h1,
          estX: b.estX,
          estY: b.estY,
          estW: b.estW,
          estH: estH1,
          outer: { ...b.outer, top: false },
        });
        walk(node.second, {
          x: b.x,
          y: y2,
          w: b.w,
          h: h2,
          estX: b.estX,
          estY: b.estY + estH1 + bodyT,
          estW: b.estW,
          estH: b.estH - bodyT - estH1,
          outer: { ...b.outer, bottom: false },
        });
      }
      return;
    }

    // Outer vs shared inner divider front overlay expressions (eliminates 16mm overlapping doors/drawers!)
    const padL = b.outer.left ? '(t - edgeGapSide)' : '(t/2 - frontGap/2)';
    const padR = b.outer.right ? '(t - edgeGapSide)' : '(t/2 - frontGap/2)';
    const padB = b.outer.bottom ? '(t - edgeGapBottom)' : '(t/2 - frontGap/2)';
    const padT = b.outer.top ? '(t - edgeGapTop)' : '(t/2 - frontGap/2)';
    const frontX = `(${b.x}) - ${padL}`;
    const frontY = `(${b.y}) - ${padB}`;
    const frontW = `(${b.w}) + ${padL} + ${padR}`;
    const frontH = `(${b.h}) + ${padB} + ${padT}`;

    const c = node.content;
    if (c.kind === 'shelves' && c.count > 0) {
      shelfPins += c.count * 4;
      panels.push({
        id: `shelf-${tag}`,
        role: 'shelf',
        name: { fa: `طبقه بخش ${seq}`, en: `Shelf Zone ${seq}` },
        count: String(c.count),
        size: { w: `(${b.w}) - shelfGap`, h: 'tShelf', d: 'depth - backInset - shelfSetback' },
        pos: {
          x: `(${b.x}) + shelfGap/2`,
          y: `(${b.y}) + (i + 1) * (${b.h}) / (${c.count} + 1)`,
          z: 'backInset',
        },
        grain: 'length',
        edges: 'front-only',
        materialRole: 'shelf',
      });
    } else if (c.kind === 'doors') {
      const shCount = c.withShelves ?? 0;
      if (shCount > 0) {
        shelfPins += shCount * 4;
        panels.push({
          id: `shelf-${tag}`,
          role: 'shelf',
          name: { fa: `طبقه بخش ${seq}`, en: `Shelf Zone ${seq}` },
          count: String(shCount),
          size: { w: `(${b.w}) - shelfGap`, h: 'tShelf', d: 'depth - backInset - shelfSetback' },
          pos: {
            x: `(${b.x}) + shelfGap/2`,
            y: `(${b.y}) + (i + 1) * (${b.h}) / (${shCount} + 1)`,
            z: 'backInset',
          },
          grain: 'length',
          edges: 'front-only',
          materialRole: 'shelf',
        });
      }
      const hingesPerDoor = b.estH > 1500 ? 4 : b.estH > 900 ? 3 : 2;
      if (c.count === 1) {
        hingeCount += hingesPerDoor;
        handleCount += 1;
        panels.push({
          id: `door-${tag}`,
          role: 'door',
          name: { fa: `درب بخش ${seq}`, en: `Door Zone ${seq}` },
          size: { w: frontW, h: frontH, d: 'tFront' },
          pos: { x: frontX, y: frontY, z: 'depth + 2' },
          grain: 'length',
          edges: 'all-thick',
          materialRole: 'front',
          isFront: true,
          frontKind: c.hingeSide === 'right' ? 'doorRight' : 'doorLeft',
        });
      } else {
        hingeCount += hingesPerDoor * 2;
        handleCount += 2;
        const singleW = `((${frontW}) - frontGap) / 2`;
        panels.push(
          {
            id: `doorL-${tag}`,
            role: 'door',
            name: { fa: `درب چپ بخش ${seq}`, en: `Left Door Zone ${seq}` },
            size: { w: singleW, h: frontH, d: 'tFront' },
            pos: { x: frontX, y: frontY, z: 'depth + 2' },
            grain: 'length',
            edges: 'all-thick',
            materialRole: 'front',
            isFront: true,
            frontKind: 'doorLeft',
          },
          {
            id: `doorR-${tag}`,
            role: 'door',
            name: { fa: `درب راست بخش ${seq}`, en: `Right Door Zone ${seq}` },
            size: { w: singleW, h: frontH, d: 'tFront' },
            pos: {
              x: `${frontX} + (${singleW}) + frontGap`,
              y: frontY,
              z: 'depth + 2',
            },
            grain: 'length',
            edges: 'all-thick',
            materialRole: 'front',
            isFront: true,
            frontKind: 'doorRight',
          }
        );
      }
    } else if (c.kind === 'drawers' && c.count > 0) {
      slidePairs += c.count;
      handleCount += c.count;
      const n = c.count;
      const drwSlideGroup = `drw-${tag}`;
      const drwFrontH = `((${frontH}) - (${n - 1})*frontGap) / ${n}`;
      const drwBoxD = 'min(450, depth - backInset - 45)';
      const drwBoxH = `max(48, ((${b.h}) / ${n}) - 38)`;
      const drwBoxZ = `depth - (${drwBoxD}) - 6`;
      const drwBoxY = `(${b.y}) + i * ((${b.h}) / ${n}) + 16`;
      panels.push(
        {
          id: `drwFront-${tag}`,
          role: 'drawerFront',
          name: { fa: `نمای کشو بخش ${seq}`, en: `Drawer Front Zone ${seq}` },
          count: String(n),
          size: {
            w: frontW,
            h: drwFrontH,
            d: 'tFront',
          },
          pos: {
            x: frontX,
            y: `${frontY} + i * ((${drwFrontH}) + frontGap)`,
            z: 'depth + 2',
          },
          grain: 'length',
          edges: 'all-thick',
          materialRole: 'front',
          isFront: true,
          frontKind: 'drawer',
          animSlideGroup: drwSlideGroup,
        },
        {
          id: `drwBoxL-${tag}`,
          role: 'drawerBox',
          name: { fa: `دیواره کشو چپ ${seq}`, en: `Drawer Side L ${seq}` },
          count: String(n),
          size: { w: 'tDrawer', h: drwBoxH, d: drwBoxD },
          pos: { x: `(${b.x}) + 13`, y: drwBoxY, z: drwBoxZ },
          grain: 'length',
          edges: 'top-only',
          materialRole: 'drawerBox',
          animSlideGroup: drwSlideGroup,
        },
        {
          id: `drwBoxR-${tag}`,
          role: 'drawerBox',
          name: { fa: `دیواره کشو راست ${seq}`, en: `Drawer Side R ${seq}` },
          count: String(n),
          size: { w: 'tDrawer', h: drwBoxH, d: drwBoxD },
          pos: { x: `(${b.x}) + (${b.w}) - 13 - tDrawer`, y: drwBoxY, z: drwBoxZ },
          grain: 'length',
          edges: 'top-only',
          materialRole: 'drawerBox',
          animSlideGroup: drwSlideGroup,
        },
        {
          id: `drwBack-${tag}`,
          role: 'drawerBox',
          name: { fa: `پشت کشو ${seq}`, en: `Drawer Back ${seq}` },
          count: String(n),
          size: { w: `(${b.w}) - 26 - 2*tDrawer`, h: drwBoxH, d: 'tDrawer' },
          pos: { x: `(${b.x}) + 13 + tDrawer`, y: drwBoxY, z: drwBoxZ },
          grain: 'length',
          edges: 'top-only',
          materialRole: 'drawerBox',
          animSlideGroup: drwSlideGroup,
        },
        {
          id: `drwBot-${tag}`,
          role: 'drawerBox',
          name: { fa: `کف کشو ${seq}`, en: `Drawer Bottom ${seq}` },
          count: String(n),
          size: { w: `(${b.w}) - 26 - 2*tDrawer`, h: 'tBack', d: drwBoxD },
          pos: { x: `(${b.x}) + 13 + tDrawer`, y: `${drwBoxY} + 6`, z: drwBoxZ },
          grain: 'none',
          edges: 'none',
          materialRole: 'back',
          animSlideGroup: drwSlideGroup,
        }
      );
    } else if (c.kind === 'oven-niche') {
      const nicheH = Math.min(b.estH, Math.max(420, c.nicheHeight || 595));
      accessories.push({
        kind: 'oven',
        slotId: node.id,
        box: {
          x: Math.round(b.estX),
          y: Math.round(b.estY + Math.max(0, (b.estH - nicheH) / 2)),
          z: 20,
          w: Math.round(b.estW),
          h: Math.round(nicheH),
          d: Math.round(Math.max(300, def.depth - 20)),
        },
      });
    } else if (c.kind === 'microwave') {
      const mwH = Math.min(b.estH, Math.max(320, c.nicheHeight || 385));
      accessories.push({
        kind: 'microwave',
        slotId: node.id,
        box: {
          x: Math.round(b.estX),
          y: Math.round(b.estY + Math.max(0, (b.estH - mwH) / 2)),
          z: 20,
          w: Math.round(b.estW),
          h: Math.round(mwH),
          d: Math.round(Math.max(240, def.depth - 20)),
        },
      });
    } else if (c.kind === 'spice-rack' || c.kind === 'bottle-rack' || c.kind === 'pullout-bin') {
      if (c.kind === 'spice-rack') spiceRacks += 1;
      else if (c.kind === 'bottle-rack') bottleRacks += 1;
      else pulloutBins += 1;
      handleCount += 1;
      slidePairs += 1;

      panels.push({
        id: `accFront-${tag}`,
        role: 'drawerFront',
        name: {
          fa:
            c.kind === 'spice-rack'
              ? `درب سوپرمارکت ادویه ${seq}`
              : c.kind === 'bottle-rack'
                ? `درب جابطری ${seq}`
                : `درب سطل زباله ریلی ${seq}`,
          en: `${c.kind} Front ${seq}`,
        },
        size: {
          w: frontW,
          h: frontH,
          d: 'tFront',
        },
        pos: {
          x: frontX,
          y: frontY,
          z: 'depth + 2',
        },
        grain: 'length',
        edges: 'all-thick',
        materialRole: 'front',
        isFront: true,
        frontKind: 'drawer',
        animSlideGroup: `acc-${tag}`,
      });

      accessories.push({
        kind: c.kind,
        slotId: node.id,
        variant: c.kind === 'spice-rack' ? c.tiers : c.kind === 'pullout-bin' ? c.bins : 2,
        box: {
          x: Math.round(b.estX),
          y: Math.round(b.estY),
          z: 24,
          w: Math.round(b.estW),
          h: Math.round(b.estH),
          d: Math.round(Math.max(280, def.depth - 48)),
        },
      });
    } else if (c.kind === 'dish-rack') {
      dishRacks += 1;
      accessories.push({
        kind: 'dish-rack',
        slotId: node.id,
        box: {
          x: Math.round(b.estX),
          y: Math.round(b.estY),
          z: 18,
          w: Math.round(b.estW),
          h: Math.round(b.estH),
          d: Math.round(Math.max(200, def.depth - 38)),
        },
      });
    } else if (c.kind === 'rod') {
      rodSets += 1;
    }
  };

  walk(def.root, {
    x: 't',
    y: `${plinthExpr} + t`,
    w: 'width - 2*t',
    h: `height - ${plinthExpr} - 2*t`,
    estX: bodyT,
    estY: plinthH + bodyT,
    estW: def.width - 2 * bodyT,
    estH: def.height - plinthH - 2 * bodyT,
    outer: { left: true, right: true, bottom: true, top: true },
  });

  if (def.hasPlinth) {
    hardware.push({ itemId: 'hw-leg', qtyExpr: '4', reason: { fa: 'پایه کابینت سفارشی', en: 'Custom unit legs' } });
  }
  if (hingeCount > 0) {
    hardware.push({ itemId: 'hw-hinge', qtyExpr: String(hingeCount), reason: { fa: 'لولا درب‌های سفارشی', en: 'Door hinges' } });
  }
  if (slidePairs > 0) {
    hardware.push({ itemId: 'hw-rail', qtyExpr: String(slidePairs), reason: { fa: 'ریل کشوهای سفارشی', en: 'Drawer slides' } });
  }
  if (handleCount > 0) {
    hardware.push({ itemId: 'hw-handle', qtyExpr: String(handleCount), reason: { fa: 'دستگیره', en: 'Handles' } });
  }
  if (shelfPins > 0) {
    hardware.push({ itemId: 'hw-shelf-pin', qtyExpr: String(shelfPins), reason: { fa: 'میخک طبقه', en: 'Shelf pins' } });
  }
  if (rodSets > 0) {
    hardware.push({ itemId: 'hw-closet-rod', qtyExpr: String(rodSets), reason: { fa: 'میله رخت‌آویز', en: 'Hanging rod' } });
  }
  if (spiceRacks > 0) {
    hardware.push({ itemId: 'hw-spice-rack', qtyExpr: String(spiceRacks), reason: { fa: 'سوپرمارکت ادویه ریلی', en: 'Pull-out spice rack' } });
  }
  if (bottleRacks > 0) {
    hardware.push({ itemId: 'hw-bottle-rack', qtyExpr: String(bottleRacks), reason: { fa: 'جابطری و روغن ریلی', en: 'Pull-out bottle rack' } });
  }
  if (pulloutBins > 0) {
    hardware.push({ itemId: 'hw-pullout-bin', qtyExpr: String(pulloutBins), reason: { fa: 'سطل زباله ریلی دوقلو', en: 'Pull-out dual waste bin' } });
  }
  if (dishRacks > 0) {
    hardware.push({ itemId: 'hw-dish-rack', qtyExpr: String(dishRacks), reason: { fa: 'آبچکان استیل دیواری', en: 'Upper dish drainer rack' } });
  }
  hardware.push({ itemId: 'hw-confirmat', qtyExpr: '12', reason: { fa: 'اتصال بدنه', en: 'Carcass screws' } });

  const appliance =
    def.hasCountertop && (def.countertopCutout === 'sink' || def.countertopCutout === 'hob')
      ? def.countertopCutout
      : undefined;

  return {
    id: def.id,
    name: { fa: def.nameFa, en: def.nameEn },
    description: { fa: 'یونیت سفارشی ساخته‌شده با سازنده بصری', en: 'Custom unit built with Visual Slot Builder' },
    category: def.category,
    defaultElevation: def.elevation,
    hasCountertop: def.hasCountertop,
    appliance,
    accessories: accessories.length > 0 ? accessories : undefined,
    params: [
      { key: 'width', label: { fa: 'عرض', en: 'Width' }, type: 'length', default: def.width, min: 250, max: 2400, step: 10 },
      { key: 'height', label: { fa: 'ارتفاع', en: 'Height' }, type: 'length', default: def.height, min: 300, max: 2600, step: 10 },
      { key: 'depth', label: { fa: 'عمق', en: 'Depth' }, type: 'length', default: def.depth, min: 200, max: 900, step: 10 },
    ],
    panels,
    hardware,
  };
}
