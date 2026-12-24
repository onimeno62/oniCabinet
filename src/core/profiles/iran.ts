import type { ConstructionProfile } from '../model/types';

/**
 * Default Iranian construction profile (initial suggested values).
 * Per 04-CONSTRUCTION-PROFILE.md & 09-OPEN-QUESTIONS.md, these values are editable data
 * and marked as pending final workshop verification.
 */
export const IRAN_DEFAULT_PROFILE: ConstructionProfile = {
  id: 'iran-default',
  name: {
    fa: 'پروفایل ایران (۱۶ میلی‌متر ملامینه)',
    en: 'Iran Standard (16mm Melamine)',
  },
  locked: true,
  unverifiedDefaults: true,
  note: {
    fa: 'مقادیر آغازین پیشنهادی عرف کارگاه ایران — قبل از تولید نهایی با کارگاه خود تطبیق دهید.',
    en: 'Suggested baseline defaults for Iranian workshops — verify before production.',
  },
  thickness: {
    body: 16,
    back: 3,
    front: 16,
    shelf: 16,
    drawerBox: 16,
  },
  backPanel: {
    mode: 'rebate',
    rebate: 8,
    grooveDepth: 8,
    grooveOffset: 16,
  },
  plinth: {
    height: 100,
    setbackFront: 50,
    style: 'legs',
  },
  shelf: {
    gapSide: 2,
    setbackFront: 15,
    fixedOrAdjustable: 'adjustable',
  },
  fronts: {
    gap: 3,
    overlay: 'full',
    edgeGapTop: 2,
    edgeGapBottom: 2,
    edgeGapSide: 1.5,
  },
  joinery: {
    type: 'confirmat',
    spacing: 300,
    edgeOffset: 37,
  },
  edgeRules: {
    'front-only': { L1: 'default' },
    'side-front': { L1: 'default' },
    'all-sides': { L1: 'thick', L2: 'thick', W1: 'thick', W2: 'thick' },
    'all-thin': { L1: 'default', L2: 'default', W1: 'default', W2: 'default' },
    'front-and-top': { L1: 'default', W1: 'default' },
    'none': {},
  },
  edgeBanding: {
    defaultBandId: 'eb-pvc-1',
    thickBandId: 'eb-pvc-2',
    defaultThickness: 1,
    trimAllowance: 0,
    deductFromCut: true,
  },
  sheets: [
    { id: 'sheet-366-183', label: '3660×1830', length: 3660, width: 1830 },
    { id: 'sheet-280-122', label: '2800×1220', length: 2800, width: 1220 },
    { id: 'sheet-244-122', label: '2440×1220', length: 2440, width: 1220 },
  ],
  saw: {
    kerf: 4,
    trim: { top: 10, bottom: 10, left: 10, right: 10 },
  },
  defaults: {
    baseHeight: 870, // carcass 770 + plinth 100 (with 30mm counter = 900)
    baseDepth: 560,
    wallDepth: 320,
    wallHeight: 720,
    wallBottomHeight: 1500,
    tallHeight: 2220,
    tallDepth: 580,
    wardrobeHeight: 2400,
    wardrobeDepth: 600,
    counterThickness: 32,
    counterOverhang: 30,
  },
  rounding: {
    mode: 'nearest',
    step: 1,
  },
};

export const IRAN_18MM_PROFILE: ConstructionProfile = {
  ...IRAN_DEFAULT_PROFILE,
  id: 'iran-18mm',
  name: {
    fa: 'پروفایل ایران (۱۸ میلی‌متر / دوبل‌شیار)',
    en: 'Iran Heavy (18mm / Grooved Back)',
  },
  locked: true,
  basedOn: 'iran-default',
  unverifiedDefaults: true,
  thickness: {
    body: 18,
    back: 5,
    front: 18,
    shelf: 18,
    drawerBox: 16,
  },
  backPanel: {
    mode: 'groove',
    rebate: 9,
    grooveDepth: 10,
    grooveOffset: 18,
  },
  edgeBanding: {
    ...IRAN_DEFAULT_PROFILE.edgeBanding,
    defaultThickness: 1,
    deductFromCut: true,
  },
  saw: {
    kerf: 3.2,
    trim: { top: 15, bottom: 15, left: 15, right: 15 },
  },
};

export const SURFACE_BACK_PROFILE: ConstructionProfile = {
  ...IRAN_DEFAULT_PROFILE,
  id: 'workshop-surface-back',
  name: {
    fa: 'کارگاهی (پشت‌بند روی بدنه / ۳ میلی‌متر)',
    en: 'Workshop (Surface Back / 3mm)',
  },
  locked: true,
  basedOn: 'iran-default',
  unverifiedDefaults: true,
  backPanel: {
    mode: 'surface',
    rebate: 0,
    grooveDepth: 0,
    grooveOffset: 0,
  },
  plinth: {
    height: 120,
    setbackFront: 45,
    style: 'panel',
  },
  fronts: {
    gap: 2,
    overlay: 'full',
    edgeGapTop: 2,
    edgeGapBottom: 2,
    edgeGapSide: 1,
  },
};

export const IRAN_16MM_GROOVE_PROFILE: ConstructionProfile = {
  ...IRAN_DEFAULT_PROFILE,
  id: 'iran-16mm-groove',
  name: {
    fa: 'پروفایل ایران (۱۶ میلی‌متر / شیاری ۳ میل)',
    en: 'Iran Standard (16mm / 3mm Grooved Back)',
  },
  locked: true,
  basedOn: 'iran-default',
  unverifiedDefaults: true,
  backPanel: {
    mode: 'groove',
    rebate: 8,
    grooveDepth: 8,
    grooveOffset: 16,
  },
};

export const DEFAULT_PROFILES: ConstructionProfile[] = [
  IRAN_DEFAULT_PROFILE,
  IRAN_16MM_GROOVE_PROFILE,
  IRAN_18MM_PROFILE,
  SURFACE_BACK_PROFILE,
];

export interface ProfileDiffItem {
  path: string;
  label: { fa: string; en: string };
  baseValue: string | number | boolean;
  currentValue: string | number | boolean;
}

export function diffProfiles(base: ConstructionProfile, current: ConstructionProfile): ProfileDiffItem[] {
  const fields: Array<{
    path: string;
    label: { fa: string; en: string };
    get: (p: ConstructionProfile) => string | number | boolean;
  }> = [
    { path: 'thickness.body', label: { fa: 'ضخامت بدنه (mm)', en: 'Body thickness (mm)' }, get: (p) => p.thickness.body },
    { path: 'thickness.back', label: { fa: 'ضخامت پشت‌بند (mm)', en: 'Back thickness (mm)' }, get: (p) => p.thickness.back },
    { path: 'thickness.front', label: { fa: 'ضخامت درب (mm)', en: 'Front thickness (mm)' }, get: (p) => p.thickness.front },
    { path: 'thickness.shelf', label: { fa: 'ضخامت طبقه (mm)', en: 'Shelf thickness (mm)' }, get: (p) => p.thickness.shelf },
    { path: 'thickness.drawerBox', label: { fa: 'ضخامت بدنه کشو (mm)', en: 'Drawer box thickness (mm)' }, get: (p) => p.thickness.drawerBox },
    { path: 'backPanel.mode', label: { fa: 'روش نصب پشت‌بند', en: 'Back panel mode' }, get: (p) => p.backPanel.mode },
    { path: 'backPanel.rebate', label: { fa: 'مقدار پخ/دوبل پشت‌بند (mm)', en: 'Back rebate (mm)' }, get: (p) => p.backPanel.rebate },
    { path: 'backPanel.grooveDepth', label: { fa: 'عمق شیار پشت‌بند (mm)', en: 'Groove depth (mm)' }, get: (p) => p.backPanel.grooveDepth },
    { path: 'backPanel.grooveOffset', label: { fa: 'فاصله شیار از پشت (mm)', en: 'Groove offset (mm)' }, get: (p) => p.backPanel.grooveOffset },
    { path: 'plinth.height', label: { fa: 'ارتفاع پایه/پاخور (mm)', en: 'Plinth height (mm)' }, get: (p) => p.plinth.height },
    { path: 'plinth.setbackFront', label: { fa: 'عقب‌نشینی پاخور (mm)', en: 'Plinth setback (mm)' }, get: (p) => p.plinth.setbackFront },
    { path: 'plinth.style', label: { fa: 'نوع پاخور', en: 'Plinth style' }, get: (p) => p.plinth.style },
    { path: 'shelf.gapSide', label: { fa: 'لقی طرفین طبقه (mm)', en: 'Shelf side gap (mm)' }, get: (p) => p.shelf.gapSide },
    { path: 'shelf.setbackFront', label: { fa: 'عقب‌نشینی طبقه از جلو (mm)', en: 'Shelf front setback (mm)' }, get: (p) => p.shelf.setbackFront },
    { path: 'fronts.gap', label: { fa: 'فاصله بین درب‌ها (mm)', en: 'Front gap (mm)' }, get: (p) => p.fronts.gap },
    { path: 'fronts.edgeGapTop', label: { fa: 'گپ بالای درب (mm)', en: 'Front top gap (mm)' }, get: (p) => p.fronts.edgeGapTop },
    { path: 'fronts.edgeGapBottom', label: { fa: 'گپ پایین درب (mm)', en: 'Front bottom gap (mm)' }, get: (p) => p.fronts.edgeGapBottom },
    { path: 'fronts.edgeGapSide', label: { fa: 'گپ کناری درب (mm)', en: 'Front side gap (mm)' }, get: (p) => p.fronts.edgeGapSide },
    { path: 'joinery.type', label: { fa: 'نوع اتصال', en: 'Joinery type' }, get: (p) => p.joinery.type },
    { path: 'edgeBanding.deductFromCut', label: { fa: 'کسر لبه‌چسب از ابعاد برش', en: 'Deduct edge band from cut' }, get: (p) => p.edgeBanding.deductFromCut },
    { path: 'edgeBanding.trimAllowance', label: { fa: 'حاشیه تریم لبه‌چسب (mm)', en: 'Edge trim allowance (mm)' }, get: (p) => p.edgeBanding.trimAllowance },
    { path: 'saw.kerf', label: { fa: 'خوراک اره (mm)', en: 'Saw kerf (mm)' }, get: (p) => p.saw.kerf },
    { path: 'saw.trim.top', label: { fa: 'تریم لبه ورق (بالا) (mm)', en: 'Sheet trim top (mm)' }, get: (p) => p.saw.trim.top },
    { path: 'defaults.counterThickness', label: { fa: 'ضخامت صفحه کابینت (mm)', en: 'Counter thickness (mm)' }, get: (p) => p.defaults.counterThickness },
  ];

  const diffs: ProfileDiffItem[] = [];
  for (const f of fields) {
    const bv = f.get(base);
    const cv = f.get(current);
    if (bv !== cv) {
      diffs.push({ path: f.path, label: f.label, baseValue: bv, currentValue: cv });
    }
  }
  return diffs;
}
