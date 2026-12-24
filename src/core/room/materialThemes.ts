import type {
  DoorProfileStyle,
  LocalizedText,
  Material,
  Placement,
  Project,
  UnitCategory,
  UnitTemplate,
} from '../model/types';
import { applyBrandTierToCatalog, type HardwareBrandTierId } from './hardwareBrands';

export type BulkScope = 'room' | 'project';
export type BulkTargetGroup = 'all' | 'base' | 'wall' | 'tall' | 'wardrobe' | 'corner';

export interface BulkTargetOption {
  id: BulkTargetGroup;
  label: LocalizedText;
}

export const BULK_TARGET_GROUPS: BulkTargetOption[] = [
  { id: 'all', label: { fa: 'همه یونیت‌ها', en: 'All Units' } },
  { id: 'base', label: { fa: 'یونیت‌های زمینی', en: 'Base Units' } },
  { id: 'wall', label: { fa: 'یونیت‌های دیواری', en: 'Wall Units' } },
  { id: 'tall', label: { fa: 'قدی و ایستاده', en: 'Tall Units' } },
  { id: 'wardrobe', label: { fa: 'کمدها', en: 'Wardrobes' } },
  { id: 'corner', label: { fa: 'کنج‌ها', en: 'Corner Units' } },
];

export interface MaterialThemePreset {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  styleTag: LocalizedText;
  bodyMaterialId: string;
  baseFrontMaterialId: string;
  wallFrontMaterialId: string;
  tallFrontMaterialId?: string;
  wardrobeFrontMaterialId?: string;
  shelfMaterialId: string;
  backMaterialId: string;
  countertopMaterialId: string;
  doorProfile: DoorProfileStyle;
  suggestedHardwareTier: HardwareBrandTierId;
  preview: {
    wallColor: string;
    baseColor: string;
    bodyColor: string;
    counterColor: string;
  };
  ensureMaterials?: Material[];
}

export const MATERIAL_THEME_PRESETS: MaterialThemePreset[] = [
  {
    id: 'modern-white-oak',
    name: { fa: 'مدرن سفید و بلوط گرم', en: 'Modern White & Warm Oak' },
    description: {
      fa: 'یونیت‌های زمینی بلوط گرم، دیواری کرم روشن، صفحه سنگ روشن با دستگیره گولا',
      en: 'Warm oak base units, cream gloss uppers, light stone countertop with gola channel',
    },
    styleTag: { fa: 'دورنگ مدرن', en: 'Two-Tone Modern' },
    bodyMaterialId: 'mat-mel-white-16',
    baseFrontMaterialId: 'mat-mel-oak-16',
    wallFrontMaterialId: 'mat-gloss-cream-16',
    tallFrontMaterialId: 'mat-mel-oak-16',
    wardrobeFrontMaterialId: 'mat-mel-oak-16',
    shelfMaterialId: 'mat-mel-white-16',
    backMaterialId: 'mat-hdf-white-3',
    countertopMaterialId: 'mat-counter-stone',
    doorProfile: 'gola',
    suggestedHardwareTier: 'mid-fantoni',
    preview: {
      wallColor: '#E7E0D2',
      baseColor: '#B8946B',
      bodyColor: '#F2F0EB',
      counterColor: '#DCDAD3',
    },
  },
  {
    id: 'neoclassic-shaker',
    name: { fa: 'نئوکلاسیک شیکر کرم', en: 'Neoclassic Cream Shaker' },
    description: {
      fa: 'درب‌های قاب‌دار CNC کرم یکدست، حس روشن و اصیل برای آشپزخانه و کمد',
      en: 'Full cream CNC shaker doors with timeless stone countertop',
    },
    styleTag: { fa: 'نئوکلاسیک CNC', en: 'Neoclassic CNC' },
    bodyMaterialId: 'mat-mel-white-16',
    baseFrontMaterialId: 'mat-gloss-cream-16',
    wallFrontMaterialId: 'mat-gloss-cream-16',
    tallFrontMaterialId: 'mat-gloss-cream-16',
    wardrobeFrontMaterialId: 'mat-gloss-cream-16',
    shelfMaterialId: 'mat-mel-white-16',
    backMaterialId: 'mat-hdf-white-3',
    countertopMaterialId: 'mat-counter-stone',
    doorProfile: 'shaker',
    suggestedHardwareTier: 'premium-blum',
    preview: {
      wallColor: '#E7E0D2',
      baseColor: '#E7E0D2',
      bodyColor: '#F2F0EB',
      counterColor: '#DCDAD3',
    },
  },
  {
    id: 'slate-luxe',
    name: { fa: 'لوکس نفتی و کرم', en: 'Slate Petrol & Cream' },
    description: {
      fa: 'کابینت زمینی خاکستری نفتی مات، دیواری کرم روشن و صفحه روشن ضدکنتراست',
      en: 'Matte petrol base cabinets balanced with soft cream gloss uppers',
    },
    styleTag: { fa: 'کنتراست لوکس', en: 'Luxe Contrast' },
    bodyMaterialId: 'mat-mel-white-16',
    baseFrontMaterialId: 'mat-matte-slate-16',
    wallFrontMaterialId: 'mat-gloss-cream-16',
    tallFrontMaterialId: 'mat-matte-slate-16',
    wardrobeFrontMaterialId: 'mat-gloss-cream-16',
    shelfMaterialId: 'mat-mel-white-16',
    backMaterialId: 'mat-hdf-white-3',
    countertopMaterialId: 'mat-counter-stone',
    doorProfile: 'gola',
    suggestedHardwareTier: 'premium-blum',
    preview: {
      wallColor: '#E7E0D2',
      baseColor: '#34474D',
      bodyColor: '#F2F0EB',
      counterColor: '#DCDAD3',
    },
  },
  {
    id: 'minimal-white',
    name: { fa: 'مینیمال تمام‌سفید مگنتی', en: 'Minimal Pure White' },
    description: {
      fa: 'یکدست سفید با بازشو فشاری مگنتی بدون دستگیره، ایده‌آل برای فضاهای کوچک',
      en: 'Seamless white melamine with push-to-open fronts for airy spaces',
    },
    styleTag: { fa: 'مینیمال', en: 'Minimalist' },
    bodyMaterialId: 'mat-mel-white-16',
    baseFrontMaterialId: 'mat-mel-white-16',
    wallFrontMaterialId: 'mat-mel-white-16',
    tallFrontMaterialId: 'mat-mel-white-16',
    wardrobeFrontMaterialId: 'mat-mel-white-16',
    shelfMaterialId: 'mat-mel-white-16',
    backMaterialId: 'mat-hdf-white-3',
    countertopMaterialId: 'mat-counter-stone',
    doorProfile: 'push-to-open',
    suggestedHardwareTier: 'economy',
    preview: {
      wallColor: '#F2F0EB',
      baseColor: '#F2F0EB',
      bodyColor: '#F2F0EB',
      counterColor: '#DCDAD3',
    },
  },
  {
    id: 'sage-greige-shaker',
    name: { fa: 'نئوکلاسیک سبز مریم‌گلی و گرژ', en: 'Sage Green & Warm Greige' },
    description: {
      fa: 'ترکیب ترند بازار: زمینی سبز مریم‌گلی مات با دیواری گرژ روشن و درب شیکر',
      en: 'Trending sage green base units paired with warm greige shaker uppers',
    },
    styleTag: { fa: 'ترند سال', en: 'Trending' },
    bodyMaterialId: 'mat-mel-white-16',
    baseFrontMaterialId: 'mat-matte-sage-16',
    wallFrontMaterialId: 'mat-matte-greige-16',
    tallFrontMaterialId: 'mat-matte-sage-16',
    wardrobeFrontMaterialId: 'mat-matte-greige-16',
    shelfMaterialId: 'mat-mel-white-16',
    backMaterialId: 'mat-hdf-white-3',
    countertopMaterialId: 'mat-counter-stone',
    doorProfile: 'shaker',
    suggestedHardwareTier: 'mid-fantoni',
    preview: {
      wallColor: '#CFC6B8',
      baseColor: '#6D7F73',
      bodyColor: '#F2F0EB',
      counterColor: '#DCDAD3',
    },
    ensureMaterials: [
      {
        id: 'mat-matte-sage-16',
        code: 'AC-SG16',
        name: { fa: 'سوپرمات سبز مریم‌گلی ۱۶ میل', en: 'Matte Sage Green 16mm' },
        thickness: 16,
        sheetLength: 2800,
        sheetWidth: 1220,
        pricePerSheet: 4750000,
        color: '#6D7F73',
        finish: 'matte',
        grain: false,
      },
      {
        id: 'mat-matte-greige-16',
        code: 'AC-GR16',
        name: { fa: 'سوپرمات طوسی گرم (گرژ) ۱۶ میل', en: 'Matte Warm Greige 16mm' },
        thickness: 16,
        sheetLength: 2800,
        sheetWidth: 1220,
        pricePerSheet: 4550000,
        color: '#CFC6B8',
        finish: 'matte',
        grain: false,
      },
    ],
  },
  {
    id: 'dark-walnut-anthracite',
    name: { fa: 'گردویی تیره و صفحه آنتراسیت', en: 'Dark Walnut & Anthracite' },
    description: {
      fa: 'حس گرم و معماری با روکش گردویی تیره، صفحه سنگی ذغالی و فرم ساده مدرن',
      en: 'Architectural walnut fronts anchored by a charcoal quartz countertop',
    },
    styleTag: { fa: 'مدرن تیره', en: 'Dark Modern' },
    bodyMaterialId: 'mat-mel-white-16',
    baseFrontMaterialId: 'mat-walnut-dark-16',
    wallFrontMaterialId: 'mat-matte-greige-16',
    tallFrontMaterialId: 'mat-walnut-dark-16',
    wardrobeFrontMaterialId: 'mat-walnut-dark-16',
    shelfMaterialId: 'mat-mel-white-16',
    backMaterialId: 'mat-hdf-white-3',
    countertopMaterialId: 'mat-counter-anthracite',
    doorProfile: 'flat',
    suggestedHardwareTier: 'premium-blum',
    preview: {
      wallColor: '#CFC6B8',
      baseColor: '#5B4636',
      bodyColor: '#F2F0EB',
      counterColor: '#3A3E42',
    },
    ensureMaterials: [
      {
        id: 'mat-walnut-dark-16',
        code: 'MDF-WN16',
        name: { fa: 'ام‌دی‌اف طرح گردو تیره ۱۶ میل', en: 'Dark Walnut MDF 16mm' },
        thickness: 16,
        sheetLength: 2800,
        sheetWidth: 1220,
        pricePerSheet: 3950000,
        color: '#5B4636',
        finish: 'wood',
        grain: true,
      },
      {
        id: 'mat-matte-greige-16',
        code: 'AC-GR16',
        name: { fa: 'سوپرمات طوسی گرم (گرژ) ۱۶ میل', en: 'Matte Warm Greige 16mm' },
        thickness: 16,
        sheetLength: 2800,
        sheetWidth: 1220,
        pricePerSheet: 4550000,
        color: '#CFC6B8',
        finish: 'matte',
        grain: false,
      },
      {
        id: 'mat-counter-anthracite',
        code: 'CT-AN32',
        name: { fa: 'صفحه کوارتز آنتراسیت ذغالی ۳۲ میل', en: 'Anthracite Quartz Countertop 32mm' },
        thickness: 32,
        sheetLength: 3660,
        sheetWidth: 650,
        pricePerSheet: 7900000,
        color: '#3A3E42',
        finish: 'stone',
        grain: false,
        isCountertop: true,
      },
    ],
  },
];

export function matchesBulkGroup(
  tpl: UnitTemplate | undefined,
  group: BulkTargetGroup
): boolean {
  if (group === 'all') return true;
  const cat: UnitCategory = tpl?.category ?? 'custom';
  if (group === 'base') return cat === 'base' || cat === 'custom';
  return cat === group;
}

function appendMissingMaterials(existing: Material[], toEnsure?: Material[]): Material[] {
  if (!toEnsure || toEnsure.length === 0) return existing;
  const existingIds = new Set(existing.map((m) => m.id));
  const missing = toEnsure.filter((m) => !existingIds.has(m.id));
  if (missing.length === 0) return existing;
  return [...existing, ...missing];
}

function pickThemeFrontMaterial(theme: MaterialThemePreset, tpl: UnitTemplate | undefined): string {
  const cat = tpl?.category ?? 'base';
  if (cat === 'wall') return theme.wallFrontMaterialId;
  if (cat === 'tall') return theme.tallFrontMaterialId ?? theme.baseFrontMaterialId;
  if (cat === 'wardrobe') return theme.wardrobeFrontMaterialId ?? theme.baseFrontMaterialId;
  return theme.baseFrontMaterialId;
}

export interface ApplyThemeOptions {
  scope: BulkScope;
  roomId: string;
  includeDoorProfile?: boolean;
  includeHardwareTier?: boolean;
}

export function applyMaterialThemeToProject(
  project: Project,
  themeId: string,
  options: ApplyThemeOptions
): { project: Project; updatedCount: number } {
  const theme = MATERIAL_THEME_PRESETS.find((t) => t.id === themeId);
  if (!theme) return { project, updatedCount: 0 };

  const nextMaterials = appendMissingMaterials(project.materials, theme.ensureMaterials);
  const tplMap = new Map(project.templates.map((t) => [t.id, t]));
  let updatedCount = 0;

  const nextRooms = project.rooms.map((room) => {
    if (options.scope === 'room' && room.id !== options.roomId) return room;
    return {
      ...room,
      placements: room.placements.map((pl) => {
        const tpl = tplMap.get(pl.unit.templateId);
        const frontId = pickThemeFrontMaterial(theme, tpl);
        const nextMap: Record<string, string> = {
          ...pl.unit.materialMap,
          body: theme.bodyMaterialId,
          front: frontId,
          shelf: theme.shelfMaterialId,
          back: theme.backMaterialId,
        };
        if (tpl?.hasCountertop || pl.unit.materialMap.countertop) {
          nextMap.countertop = theme.countertopMaterialId;
        }
        updatedCount += 1;
        return {
          ...pl,
          unit: {
            ...pl.unit,
            materialMap: nextMap,
            ...(options.includeDoorProfile !== false ? { doorProfile: theme.doorProfile } : {}),
          },
        };
      }),
    };
  });

  const nextHardware = options.includeHardwareTier
    ? applyBrandTierToCatalog(project.hardwareCatalog, theme.suggestedHardwareTier)
    : project.hardwareCatalog;

  return {
    updatedCount,
    project: {
      ...project,
      materials: nextMaterials,
      rooms: nextRooms,
      hardwareCatalog: nextHardware,
      ...(options.includeHardwareTier
        ? {
            hardwareBrandTier: theme.suggestedHardwareTier,
            priceList: { ...project.priceList, hardware: {} },
          }
        : {}),
    },
  };
}

export interface BulkEditPatch {
  bodyMaterialId?: string;
  frontMaterialId?: string;
  shelfMaterialId?: string;
  backMaterialId?: string;
  countertopMaterialId?: string;
  doorProfile?: DoorProfileStyle;
  profileId?: string;
  depth?: number;
  plinthHeight?: number;
}

export interface BulkEditOptions {
  scope: BulkScope;
  roomId: string;
  group: BulkTargetGroup;
  /** Optional explicit whitelist of placement IDs. If provided, only those are updated. */
  selectedIds?: string[];
}

function clampParamValue(tpl: UnitTemplate | undefined, key: string, value: number): number | null {
  if (!tpl) return null;
  const def = tpl.params.find((p) => p.key === key);
  if (!def) return null;
  let v = value;
  if (typeof def.min === 'number' && v < def.min) v = def.min;
  if (typeof def.max === 'number' && v > def.max) v = def.max;
  return v;
}

export function applyBulkEditToProject(
  project: Project,
  patch: BulkEditPatch,
  options: BulkEditOptions
): { project: Project; updatedCount: number } {
  const hasAnyChange =
    patch.bodyMaterialId !== undefined ||
    patch.frontMaterialId !== undefined ||
    patch.shelfMaterialId !== undefined ||
    patch.backMaterialId !== undefined ||
    patch.countertopMaterialId !== undefined ||
    patch.doorProfile !== undefined ||
    patch.profileId !== undefined ||
    patch.depth !== undefined ||
    patch.plinthHeight !== undefined;

  if (!hasAnyChange) return { project, updatedCount: 0 };

  const tplMap = new Map(project.templates.map((t) => [t.id, t]));
  const allowSet = options.selectedIds ? new Set(options.selectedIds) : null;
  let updatedCount = 0;

  const nextRooms = project.rooms.map((room) => {
    if (options.scope === 'room' && room.id !== options.roomId) return room;
    return {
      ...room,
      placements: room.placements.map((pl: Placement) => {
        const tpl = tplMap.get(pl.unit.templateId);
        if (!matchesBulkGroup(tpl, options.group)) return pl;
        if (allowSet && !allowSet.has(pl.id)) return pl;

        const nextMaterialMap = { ...pl.unit.materialMap };
        if (patch.bodyMaterialId) nextMaterialMap.body = patch.bodyMaterialId;
        if (patch.frontMaterialId) nextMaterialMap.front = patch.frontMaterialId;
        if (patch.shelfMaterialId) nextMaterialMap.shelf = patch.shelfMaterialId;
        if (patch.backMaterialId) nextMaterialMap.back = patch.backMaterialId;
        if (patch.countertopMaterialId && (tpl?.hasCountertop || pl.unit.materialMap.countertop)) {
          nextMaterialMap.countertop = patch.countertopMaterialId;
        }

        const nextParams = { ...pl.unit.params };
        if (patch.depth !== undefined) {
          const clamped = clampParamValue(tpl, 'depth', patch.depth);
          if (clamped !== null) nextParams.depth = clamped;
        }
        if (patch.plinthHeight !== undefined) {
          const clamped = clampParamValue(tpl, 'plinthHeight', patch.plinthHeight);
          if (clamped !== null) nextParams.plinthHeight = clamped;
        }

        updatedCount += 1;
        return {
          ...pl,
          unit: {
            ...pl.unit,
            materialMap: nextMaterialMap,
            params: nextParams,
            ...(patch.doorProfile !== undefined ? { doorProfile: patch.doorProfile } : {}),
            ...(patch.profileId !== undefined ? { profileId: patch.profileId } : {}),
          },
        };
      }),
    };
  });

  return {
    updatedCount,
    project: {
      ...project,
      rooms: nextRooms,
    },
  };
}
