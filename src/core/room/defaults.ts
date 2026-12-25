import type {
  EdgeBand,
  HardwareItem,
  Material,
  Placement,
  PriceList,
  Project,
  Room,
} from '../model/types';
import { DEFAULT_PROFILES } from '../profiles/iran';
import { DEFAULT_TEMPLATES } from '../templates';

export const DEFAULT_MATERIALS: Material[] = [
  {
    id: 'mat-mel-white-16',
    code: 'MDF-W16',
    name: { fa: 'ملامینه سفید صابونی ۱۶ میل', en: 'White Melamine 16mm' },
    thickness: 16,
    sheetLength: 3660,
    sheetWidth: 1830,
    pricePerSheet: 2850000,
    color: '#F2F0EB',
    finish: 'matte',
    grain: false,
  },
  {
    id: 'mat-mel-oak-16',
    code: 'MDF-OK16',
    name: { fa: 'ام‌دی‌اف طرح بلوط گرم ۱۶ میل', en: 'Warm Oak MDF 16mm' },
    thickness: 16,
    sheetLength: 2800,
    sheetWidth: 1220,
    pricePerSheet: 3200000,
    color: '#B8946B',
    finish: 'wood',
    grain: true,
  },
  {
    id: 'mat-gloss-cream-16',
    code: 'HG-CR16',
    name: { fa: 'های‌گلاس کرم مات ۱۶ میل', en: 'Soft Cream High-Gloss 16mm' },
    thickness: 16,
    sheetLength: 2800,
    sheetWidth: 1220,
    pricePerSheet: 4400000,
    color: '#E7E0D2',
    finish: 'gloss',
    grain: false,
  },
  {
    id: 'mat-matte-slate-16',
    code: 'AC-SL16',
    name: { fa: 'فرامید خاکستری نفتی ۱۶ میل', en: 'Matte Slate Petrol 16mm' },
    thickness: 16,
    sheetLength: 2800,
    sheetWidth: 1220,
    pricePerSheet: 4650000,
    color: '#34474D',
    finish: 'matte',
    grain: false,
  },
  {
    id: 'mat-hdf-white-3',
    code: 'HDF-W03',
    name: { fa: 'اچ‌دی‌اف سفید پشت‌بند ۳ میل', en: 'White HDF Back 3mm' },
    thickness: 3,
    sheetLength: 2440,
    sheetWidth: 1220,
    pricePerSheet: 620000,
    color: '#EAE7E0',
    finish: 'hdf',
    grain: false,
    isBackPanel: true,
  },
  {
    id: 'mat-mel-white-18',
    code: 'MDF-W18',
    name: { fa: 'ملامینه سفید صابونی ۱۸ میل', en: 'White Melamine 18mm' },
    thickness: 18,
    sheetLength: 3660,
    sheetWidth: 1830,
    pricePerSheet: 3180000,
    color: '#F2F0EB',
    finish: 'matte',
    grain: false,
  },
  {
    id: 'mat-hdf-white-5',
    code: 'HDF-W05',
    name: { fa: 'اچ‌دی‌اف سفید پشت‌بند ۵ میل', en: 'White HDF Back 5mm' },
    thickness: 5,
    sheetLength: 2440,
    sheetWidth: 1220,
    pricePerSheet: 890000,
    color: '#EAE7E0',
    finish: 'hdf',
    grain: false,
    isBackPanel: true,
  },
  {
    id: 'mat-counter-stone',
    code: 'CT-ST32',
    name: { fa: 'صفحه کورین/کوارتز طوسی روشن ۳۲ میل', en: 'Light Stone Countertop 32mm' },
    thickness: 32,
    sheetLength: 3660,
    sheetWidth: 650,
    pricePerSheet: 6800000,
    color: '#DCDAD3',
    finish: 'stone',
    grain: false,
    isCountertop: true,
  },
];

export const DEFAULT_EDGE_BANDS: EdgeBand[] = [
  {
    id: 'eb-pvc-1',
    code: 'PVC-1W',
    name: { fa: 'نوار PVC سفید ۱ میلی‌متر', en: 'White PVC 1mm' },
    thickness: 1,
    width: 22,
    color: '#F2F0EB',
    pricePerMeter: 18000,
  },
  {
    id: 'eb-pvc-2',
    code: 'PVC-2F',
    name: { fa: 'نوار PVC همرنگ درب ۲ میلی‌متر', en: 'Matching Door PVC 2mm' },
    thickness: 2,
    width: 22,
    color: '#34474D',
    pricePerMeter: 34000,
  },
  {
    id: 'eb-pvc-oak',
    code: 'PVC-1OK',
    name: { fa: 'نوار PVC طرح بلوط ۱ میلی‌متر', en: 'Oak PVC 1mm' },
    thickness: 1,
    width: 22,
    color: '#B8946B',
    pricePerMeter: 22000,
  },
];

export const DEFAULT_HARDWARE: HardwareItem[] = [
  {
    id: 'hw-hinge',
    code: 'HW-HNG',
    name: { fa: 'لولا آرام‌بند کلیپسی', en: 'Soft-close Clip Hinge' },
    unit: { fa: 'عدد', en: 'pcs' },
    price: 95000,
    category: 'hinge',
  },
  {
    id: 'hw-rail',
    code: 'HW-RL45',
    name: { fa: 'ریل ساچمه‌ای آرام‌بند ۴۵ سانت', en: '45cm Soft-close Slide Pair' },
    unit: { fa: 'جفت', en: 'pair' },
    price: 380000,
    category: 'rail',
  },
  {
    id: 'hw-handle',
    code: 'HW-HDL',
    name: { fa: 'دستگیره شاخه‌ای آلومینیوم مات', en: 'Brushed Bar Handle' },
    unit: { fa: 'عدد', en: 'pcs' },
    price: 120000,
    category: 'handle',
  },
  {
    id: 'hw-leg',
    code: 'HW-LEG',
    name: { fa: 'پایه تنظیمی کابینت ۱۰ سانت', en: 'Adjustable Cabinet Leg 10cm' },
    unit: { fa: 'عدد', en: 'pcs' },
    price: 32000,
    category: 'leg',
  },
  {
    id: 'hw-shelf-pin',
    code: 'HW-PIN',
    name: { fa: 'میخک طبقه فلزی', en: 'Metal Shelf Pin' },
    unit: { fa: 'عدد', en: 'pcs' },
    price: 4500,
    category: 'connector',
  },
  {
    id: 'hw-confirmat',
    code: 'HW-CNF',
    name: { fa: 'پیچ کامفیرمت ۵×۵۰', en: 'Confirmat Screw 5x50' },
    unit: { fa: 'عدد', en: 'pcs' },
    price: 3500,
    category: 'connector',
  },
  {
    id: 'hw-hanger',
    code: 'HW-WBR',
    name: { fa: 'گوشواره آویز دیواری', en: 'Wall Mounting Bracket' },
    unit: { fa: 'عدد', en: 'pcs' },
    price: 45000,
    category: 'other',
  },
  {
    id: 'hw-closet-rod',
    code: 'HW-ROD',
    name: { fa: 'لوله رخت‌آویز کروم + فلنج', en: 'Chrome Hanging Rod & Flanges' },
    unit: { fa: 'ست', en: 'set' },
    price: 260000,
    category: 'other',
  },
  {
    id: 'hw-sliding-kit',
    code: 'HW-SLD',
    name: { fa: 'ست ریل و قرقره کمد ریلی', en: 'Sliding Wardrobe Track Kit' },
    unit: { fa: 'ست', en: 'set' },
    price: 1850000,
    category: 'rail',
  },
  {
    id: 'hw-spice-rack',
    code: 'HW-SPC',
    name: { fa: 'سوپرمارکت ادویه ریلی استیل', en: 'Pull-out Chrome Spice Rack' },
    unit: { fa: 'ست', en: 'set' },
    price: 2950000,
    category: 'other',
  },
  {
    id: 'hw-bottle-rack',
    code: 'HW-BTL',
    name: { fa: 'جابطری و روغن ریلی دوطبقه', en: 'Pull-out Bottle & Oil Caddy' },
    unit: { fa: 'ست', en: 'set' },
    price: 2450000,
    category: 'other',
  },
  {
    id: 'hw-pullout-bin',
    code: 'HW-BIN',
    name: { fa: 'سطل زباله ریلی دوقلو', en: 'Pull-out Dual Waste Bin' },
    unit: { fa: 'ست', en: 'set' },
    price: 3650000,
    category: 'other',
  },
  {
    id: 'hw-dish-rack',
    code: 'HW-DSH',
    name: { fa: 'آبچکان استیل دوقسمته دیواری', en: 'Stainless Upper Dish Rack' },
    unit: { fa: 'ست', en: 'set' },
    price: 1650000,
    category: 'other',
  },
  {
    id: 'hw-cnc-door',
    code: 'HW-CNC',
    name: { fa: 'ابزارخوری CNC درب شیکر / نئوکلاسیک', en: 'Shaker CNC Door Machining' },
    unit: { fa: 'لنگه', en: 'pcs' },
    price: 520000,
    category: 'other',
  },
  {
    id: 'hw-glass-vitrine',
    code: 'HW-GLS',
    name: { fa: 'فریم آلومینیوم + شیشه سکوریت ویترین ۴ میل', en: 'Alu Frame & 4mm Vitrine Glass' },
    unit: { fa: 'لنگه', en: 'pcs' },
    price: 2150000,
    category: 'other',
  },
  {
    id: 'hw-gola-profile',
    code: 'HW-GOL',
    name: { fa: 'پروفیل آلومینیومی گولا / دستگیره مخفی', en: 'Aluminum Gola Profile Rail' },
    unit: { fa: 'متر', en: 'm' },
    price: 490000,
    category: 'handle',
  },
  {
    id: 'hw-tip-on',
    code: 'HW-TIP',
    name: { fa: 'جک مگنتی فشاری (Tip-On)', en: 'Magnetic Push-to-Open Latch' },
    unit: { fa: 'عدد', en: 'pcs' },
    price: 165000,
    category: 'other',
  },
];

export const DEFAULT_PRICE_LIST: PriceList = {
  materials: {},
  edgeBands: {},
  hardware: {},
  costing: {
    sheetWastePercent: 18,
    edgeWastePercent: 10,
    laborMode: 'perLinearMeter',
    laborRate: 4500000,
    transport: 2500000,
    profitPercent: 20,
    discount: 0,
    taxPercent: 10,
    useNestingSheetCount: false,
  },
};

export type StarterProjectKind = 'kitchen-l' | 'kitchen-linear' | 'wardrobe-wall' | 'empty';

function makeBaseMatMap(frontId = 'mat-matte-slate-16', bodyId = 'mat-mel-white-16') {
  return {
    body: bodyId,
    shelf: bodyId,
    drawerBox: bodyId,
    back: 'mat-hdf-white-3',
    front: frontId,
    countertop: 'mat-counter-stone',
  };
}

function buildKitchenLRoom(): Room {
  const placements: Placement[] = [
    // North wall (z = 0, front faces +Z): 3600mm wide
    {
      id: 'pl-tall-1',
      wallId: 'wall-north',
      position: [0, 0, 0],
      rotationY: 0,
      unit: {
        id: 'u-tall-1',
        code: 'T01',
        name: 'ایستاده فر و مایکرو',
        templateId: 'tall-oven',
        profileId: 'iran-default',
        params: { width: 600, height: 2220, depth: 580 },
        materialMap: makeBaseMatMap('mat-mel-oak-16'),
      },
    },
    {
      id: 'pl-base-drw',
      wallId: 'wall-north',
      position: [600, 0, 0],
      rotationY: 0,
      unit: {
        id: 'u-base-drw',
        code: 'K01',
        name: 'کشوی سه‌طبقه',
        templateId: 'base-drawers',
        profileId: 'iran-default',
        params: { width: 600, height: 870, depth: 560, drawers: 3 },
        materialMap: makeBaseMatMap('mat-matte-slate-16'),
      },
    },
    {
      id: 'pl-base-sink',
      wallId: 'wall-north',
      position: [1200, 0, 0],
      rotationY: 0,
      unit: {
        id: 'u-base-sink',
        code: 'K02',
        name: 'زیرسینک دودرب',
        templateId: 'base-sink',
        profileId: 'iran-default',
        params: { width: 900, height: 870, depth: 560, doors: 2 },
        materialMap: makeBaseMatMap('mat-matte-slate-16'),
      },
    },
    {
      id: 'pl-base-stove',
      wallId: 'wall-north',
      position: [2100, 0, 0],
      rotationY: 0,
      unit: {
        id: 'u-base-stove',
        code: 'K03',
        name: 'زیرگاز کشودار',
        templateId: 'base-stove',
        profileId: 'iran-default',
        params: { width: 900, height: 870, depth: 560, drawers: 2 },
        materialMap: makeBaseMatMap('mat-matte-slate-16'),
      },
    },
    {
      id: 'pl-base-4',
      wallId: 'wall-north',
      position: [3000, 0, 0],
      rotationY: 0,
      unit: {
        id: 'u-base-4',
        code: 'K04',
        name: 'زمینی ۵۰ کنج',
        templateId: 'base-simple',
        profileId: 'iran-default',
        params: { width: 500, height: 870, depth: 560, shelves: 1, doors: 1 },
        materialMap: makeBaseMatMap('mat-matte-slate-16'),
      },
    },
    // West wall return (x = 0, facing +X, rotationY = 90)
    // Wait: with rotationY = -90 (or 270), local +Z maps to -X; with +90, local +Z maps to +X!
    // Check: x' = x*cos(90)+z*sin(90) = z, z' = -x*sin(90)+z*cos(90) = -x
    // So placed at [0, 0, 1200] with rotationY=90 goes from x: 0..560, z: 600..1200? Let's place along east wall (x = 3500) facing -X (rotationY = -90)
    // For rotationY = -90: cos=0, sin=-1 -> x' = -z, z' = x.
    // So placed at [3500, 0, 620] with w=600, d=560 -> x: [2940, 3500], z: [620, 1220], front faces -X!
    {
      id: 'pl-base-e1',
      wallId: 'wall-east',
      position: [3500, 0, 620],
      rotationY: -90,
      unit: {
        id: 'u-base-e1',
        code: 'K05',
        name: 'زمینی ضلع شرق ۱',
        templateId: 'base-simple',
        profileId: 'iran-default',
        params: { width: 600, height: 870, depth: 560, shelves: 1, doors: 2 },
        materialMap: makeBaseMatMap('mat-matte-slate-16'),
      },
    },
    {
      id: 'pl-base-e2',
      wallId: 'wall-east',
      position: [3500, 0, 1220],
      rotationY: -90,
      unit: {
        id: 'u-base-e2',
        code: 'K06',
        name: 'کشوی ضلع شرق ۲',
        templateId: 'base-drawers',
        profileId: 'iran-default',
        params: { width: 600, height: 870, depth: 560, drawers: 3 },
        materialMap: makeBaseMatMap('mat-matte-slate-16'),
      },
    },
    // Upper wall cabinets on north wall
    {
      id: 'pl-wall-1',
      wallId: 'wall-north',
      position: [600, 1500, 0],
      rotationY: 0,
      unit: {
        id: 'u-wall-1',
        code: 'W01',
        name: 'دیواری ۶۰',
        templateId: 'wall-simple',
        profileId: 'iran-default',
        params: { width: 600, height: 720, depth: 320, shelves: 1, doors: 2 },
        materialMap: makeBaseMatMap('mat-gloss-cream-16'),
      },
    },
    {
      id: 'pl-wall-2',
      wallId: 'wall-north',
      position: [1200, 1500, 0],
      rotationY: 0,
      unit: {
        id: 'u-wall-2',
        code: 'W02',
        name: 'دیواری آبچکان',
        templateId: 'wall-simple',
        profileId: 'iran-default',
        params: { width: 900, height: 720, depth: 320, shelves: 1, doors: 2 },
        materialMap: makeBaseMatMap('mat-gloss-cream-16'),
      },
    },
    {
      id: 'pl-wall-3',
      wallId: 'wall-north',
      position: [2100, 1620, 0],
      rotationY: 0,
      unit: {
        id: 'u-wall-3',
        code: 'W03',
        name: 'کابینت هود',
        templateId: 'wall-hood',
        profileId: 'iran-default',
        params: { width: 900, height: 600, depth: 320, doors: 2 },
        materialMap: makeBaseMatMap('mat-mel-oak-16'),
      },
    },
  ];

  return {
    id: 'room-kitchen',
    name: 'آشپزخانه اصلی',
    ceilingHeight: 2800,
    walls: [
      { id: 'wall-north', label: 'دیوار شمالی (A)', a: [0, 0], b: [3500, 0], thickness: 150 },
      { id: 'wall-east', label: 'دیوار شرقی (B)', a: [3500, 0], b: [3500, 2600], thickness: 150 },
      { id: 'wall-west', label: 'دیوار غربی (C)', a: [0, 0], b: [0, 2600], thickness: 150 },
    ],
    openings: [
      { id: 'op-win-1', wallId: 'wall-east', kind: 'window', offset: 1900, width: 550, height: 1100, sill: 1050 },
      { id: 'op-door-1', wallId: 'wall-west', kind: 'door', offset: 1400, width: 850, height: 2100, sill: 0 },
    ],
    obstacles: [],
    utilities: [
      { id: 'ut-cold-1', wallId: 'wall-north', kind: 'water-cold', offset: 1550, height: 500, label: 'آب سرد سینک' },
      { id: 'ut-hot-1', wallId: 'wall-north', kind: 'water-hot', offset: 1750, height: 500, label: 'آب گرم سینک' },
      { id: 'ut-drain-1', wallId: 'wall-north', kind: 'drain', offset: 1650, height: 420, label: 'فاضلاب سینک' },
      { id: 'ut-gas-1', wallId: 'wall-north', kind: 'gas', offset: 2550, height: 650, label: 'شیر گاز' },
      { id: 'ut-hood-1', wallId: 'wall-north', kind: 'hood-duct', offset: 2550, height: 2200, label: 'دودکش هود' },
      { id: 'ut-pwr-1', wallId: 'wall-east', kind: 'power', offset: 920, height: 1150, label: 'پریز روی صفحه' },
    ],
    placements,
  };
}

function buildLinearKitchenRoom(): Room {
  const placements: Placement[] = [
    {
      id: 'lin-1',
      wallId: 'wall-north',
      position: [0, 0, 0],
      rotationY: 0,
      unit: {
        id: 'ul-1',
        code: 'K01',
        name: 'زمینی کشودار',
        templateId: 'base-drawers',
        profileId: 'iran-default',
        params: { width: 600, height: 870, depth: 560, drawers: 3 },
        materialMap: makeBaseMatMap('mat-mel-oak-16'),
      },
    },
    {
      id: 'lin-2',
      wallId: 'wall-north',
      position: [600, 0, 0],
      rotationY: 0,
      unit: {
        id: 'ul-2',
        code: 'K02',
        name: 'زیرسینک',
        templateId: 'base-sink',
        profileId: 'iran-default',
        params: { width: 900, height: 870, depth: 560, doors: 2 },
        materialMap: makeBaseMatMap('mat-mel-oak-16'),
      },
    },
    {
      id: 'lin-3',
      wallId: 'wall-north',
      position: [1500, 0, 0],
      rotationY: 0,
      unit: {
        id: 'ul-3',
        code: 'K03',
        name: 'زمینی ساده',
        templateId: 'base-simple',
        profileId: 'iran-default',
        params: { width: 700, height: 870, depth: 560, shelves: 1, doors: 2 },
        materialMap: makeBaseMatMap('mat-mel-oak-16'),
      },
    },
    {
      id: 'lin-4',
      wallId: 'wall-north',
      position: [2200, 0, 0],
      rotationY: 0,
      unit: {
        id: 'ul-4',
        code: 'T01',
        name: 'ستون پنتری',
        templateId: 'tall-pantry',
        profileId: 'iran-default',
        params: { width: 600, height: 2220, depth: 580, shelves: 4, doors: 1 },
        materialMap: makeBaseMatMap('mat-gloss-cream-16'),
      },
    },
    {
      id: 'lin-w1',
      wallId: 'wall-north',
      position: [0, 1500, 0],
      rotationY: 0,
      unit: {
        id: 'ul-w1',
        code: 'W01',
        name: 'دیواری ۶۰',
        templateId: 'wall-simple',
        profileId: 'iran-default',
        params: { width: 600, height: 720, depth: 320, shelves: 1, doors: 2 },
        materialMap: makeBaseMatMap('mat-gloss-cream-16'),
      },
    },
    {
      id: 'lin-w2',
      wallId: 'wall-north',
      position: [600, 1500, 0],
      rotationY: 0,
      unit: {
        id: 'ul-w2',
        code: 'W02',
        name: 'دیواری آبچکان',
        templateId: 'wall-simple',
        profileId: 'iran-default',
        params: { width: 900, height: 720, depth: 320, shelves: 1, doors: 2 },
        materialMap: makeBaseMatMap('mat-gloss-cream-16'),
      },
    },
  ];
  return {
    id: 'room-linear',
    name: 'آشپزخانه خطی',
    ceilingHeight: 2800,
    walls: [
      { id: 'wall-north', label: 'دیوار اصلی (A)', a: [0, 0], b: [3000, 0], thickness: 150 },
      { id: 'wall-east', label: 'دیوار کناری (B)', a: [3000, 0], b: [3000, 2200], thickness: 150 },
    ],
    openings: [],
    obstacles: [],
    placements,
  };
}

function buildWardrobeRoom(): Room {
  return {
    id: 'room-wardrobe',
    name: 'اتاق خواب (دیوار کمد)',
    ceilingHeight: 2700,
    walls: [
      { id: 'wall-north', label: 'دیوار کمد (A)', a: [0, 0], b: [3200, 0], thickness: 150 },
      { id: 'wall-west', label: 'دیوار کناری (B)', a: [0, 0], b: [0, 2200], thickness: 150 },
    ],
    openings: [],
    obstacles: [],
    placements: [
      {
        id: 'wr-1',
        wallId: 'wall-north',
        position: [0, 0, 0],
        rotationY: 0,
        unit: {
          id: 'u-wr-1',
          code: 'C01',
          name: 'کمد ریلی اصلی',
          templateId: 'wardrobe-sliding',
          profileId: 'iran-default',
          params: { width: 1800, height: 2400, depth: 650, shelves: 4 },
          materialMap: makeBaseMatMap('mat-mel-oak-16'),
        },
      },
      {
        id: 'wr-2',
        wallId: 'wall-north',
        position: [1800, 0, 0],
        rotationY: 0,
        unit: {
          id: 'u-wr-2',
          code: 'C02',
          name: 'کمد لولایی کناری',
          templateId: 'wardrobe-hinged',
          profileId: 'iran-default',
          params: { width: 1200, height: 2400, depth: 600, shelves: 4, doors: 2 },
          materialMap: makeBaseMatMap('mat-gloss-cream-16'),
        },
      },
    ],
  };
}

function buildEmptyRoom(): Room {
  return {
    id: 'room-empty',
    name: 'اتاق جدید',
    ceilingHeight: 2800,
    walls: [
      { id: 'wall-north', label: 'دیوار شمالی (A)', a: [0, 0], b: [4000, 0], thickness: 150 },
      { id: 'wall-east', label: 'دیوار شرقی (B)', a: [4000, 0], b: [4000, 3000], thickness: 150 },
      { id: 'wall-west', label: 'دیوار غربی (C)', a: [0, 0], b: [0, 3000], thickness: 150 },
    ],
    openings: [],
    obstacles: [],
    placements: [],
  };
}

export function createRoomFromPreset(
  kind: StarterProjectKind = 'empty',
  customName?: string
): Room {
  const base =
    kind === 'kitchen-l'
      ? buildKitchenLRoom()
      : kind === 'kitchen-linear'
        ? buildLinearKitchenRoom()
        : kind === 'wardrobe-wall'
          ? buildWardrobeRoom()
          : buildEmptyRoom();

  const defaultNames: Record<StarterProjectKind, string> = {
    'kitchen-l': 'آشپزخانه L شکل',
    'kitchen-linear': 'آشپزخانه خطی',
    'wardrobe-wall': 'اتاق خواب (کمد)',
    empty: 'فضای جدید',
  };

  const suffix = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  const cloned: Room = JSON.parse(JSON.stringify(base));
  cloned.id = `room-${suffix}`;
  cloned.name = customName?.trim() || defaultNames[kind];

  // Ensure placement and unit IDs are globally unique across all rooms in a project
  cloned.placements = cloned.placements.map((pl, idx) => {
    const pid = `pl-${suffix}-${idx}`;
    return {
      ...pl,
      id: pid,
      unit: {
        ...pl.unit,
        id: `u-${pid}`,
      },
    };
  });

  return cloned;
}

export function createStarterProject(kind: StarterProjectKind = 'kitchen-l'): Project {
  const names: Record<StarterProjectKind, string> = {
    'kitchen-l': 'آشپزخانه L شکل — نمونه',
    'kitchen-linear': 'آشپزخانه خطی — نمونه',
    'wardrobe-wall': 'کمد دیواری اتاق خواب',
    empty: 'پروژه خالی جدید',
  };

  const room =
    kind === 'kitchen-l'
      ? buildKitchenLRoom()
      : kind === 'kitchen-linear'
        ? buildLinearKitchenRoom()
        : kind === 'wardrobe-wall'
          ? buildWardrobeRoom()
          : buildEmptyRoom();

  return {
    schemaVersion: 1,
    id: `proj-${kind}-${Date.now()}`,
    name: names[kind],
    client: '',
    updatedAt: new Date().toISOString(),
    rooms: [room],
    materials: DEFAULT_MATERIALS.map((m) => ({ ...m })),
    edgeBands: DEFAULT_EDGE_BANDS.map((e) => ({ ...e })),
    hardwareCatalog: DEFAULT_HARDWARE.map((h) => ({ ...h })),
    profiles: JSON.parse(JSON.stringify(DEFAULT_PROFILES)),
    templates: JSON.parse(JSON.stringify(DEFAULT_TEMPLATES)),
    priceList: JSON.parse(JSON.stringify(DEFAULT_PRICE_LIST)),
    settings: {
      currency: 'toman',
      units: 'mm',
      locale: 'fa',
      persianDigits: false,
      snapGrid: 50,
      roundingMode: 'nearest',
      roundingStep: 1,
    },
  };
}
