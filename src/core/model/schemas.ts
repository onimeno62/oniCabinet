import { z } from 'zod';

const LocalizedTextSchema = z.object({
  fa: z.string(),
  en: z.string(),
});

const MaterialSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: LocalizedTextSchema,
  thickness: z.number().positive(),
  sheetWidth: z.number().positive(),
  sheetLength: z.number().positive(),
  pricePerSheet: z.number().nonnegative(),
  color: z.string(),
  finish: z.enum(['matte', 'gloss', 'wood', 'stone', 'metal', 'hdf']),
  grain: z.boolean(),
  isBackPanel: z.boolean().optional(),
  isCountertop: z.boolean().optional(),
});

const EdgeBandSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: LocalizedTextSchema,
  thickness: z.number().nonnegative(),
  width: z.number().positive(),
  color: z.string(),
  pricePerMeter: z.number().nonnegative(),
});

const HardwareItemSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: LocalizedTextSchema,
  unit: LocalizedTextSchema,
  price: z.number().nonnegative(),
  category: z.enum(['hinge', 'rail', 'handle', 'leg', 'connector', 'other']),
});

export const ConstructionProfileSchema = z.object({
  id: z.string(),
  name: LocalizedTextSchema,
  locked: z.boolean().optional(),
  basedOn: z.string().optional(),
  unverifiedDefaults: z.boolean().optional(),
  note: LocalizedTextSchema.optional(),
  thickness: z.object({
    body: z.number().positive(),
    back: z.number().positive(),
    front: z.number().positive(),
    shelf: z.number().positive(),
    drawerBox: z.number().positive(),
  }),
  backPanel: z.object({
    mode: z.enum(['rebate', 'surface', 'groove']),
    rebate: z.number().nonnegative(),
    grooveDepth: z.number().nonnegative(),
    grooveOffset: z.number().nonnegative(),
  }),
  plinth: z.object({
    height: z.number().nonnegative(),
    setbackFront: z.number().nonnegative(),
    style: z.enum(['panel', 'legs']),
  }),
  shelf: z.object({
    gapSide: z.number().nonnegative(),
    setbackFront: z.number().nonnegative(),
    fixedOrAdjustable: z.enum(['fixed', 'adjustable']),
  }),
  fronts: z.object({
    gap: z.number().nonnegative(),
    overlay: z.enum(['full', 'half', 'inset']),
    edgeGapTop: z.number().nonnegative(),
    edgeGapBottom: z.number().nonnegative(),
    edgeGapSide: z.number().nonnegative(),
  }),
  joinery: z.object({
    type: z.enum(['confirmat', 'dowel', 'minifix', 'screw']),
    spacing: z.number().positive(),
    edgeOffset: z.number().nonnegative(),
  }),
  edgeRules: z.record(
    z.string(),
    z.object({
      L1: z.string().optional(),
      L2: z.string().optional(),
      W1: z.string().optional(),
      W2: z.string().optional(),
    })
  ),
  edgeBanding: z.object({
    defaultBandId: z.string(),
    thickBandId: z.string(),
    defaultThickness: z.number().nonnegative(),
    trimAllowance: z.number().nonnegative(),
    deductFromCut: z.boolean(),
  }),
  sheets: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      length: z.number().positive(),
      width: z.number().positive(),
    })
  ),
  saw: z.object({
    kerf: z.number().nonnegative(),
    trim: z.object({
      top: z.number().nonnegative(),
      bottom: z.number().nonnegative(),
      left: z.number().nonnegative(),
      right: z.number().nonnegative(),
    }),
  }),
  defaults: z.object({
    baseHeight: z.number().positive(),
    baseDepth: z.number().positive(),
    wallDepth: z.number().positive(),
    wallHeight: z.number().positive(),
    wallBottomHeight: z.number().nonnegative(),
    tallHeight: z.number().positive(),
    tallDepth: z.number().positive(),
    wardrobeHeight: z.number().positive(),
    wardrobeDepth: z.number().positive(),
    counterThickness: z.number().nonnegative(),
    counterOverhang: z.number().nonnegative(),
  }),
  rounding: z.object({
    mode: z.enum(['nearest', 'up', 'down']),
    step: z.number().positive(),
  }),
});

export const ProjectSchema = z.object({
  schemaVersion: z.number().int().positive(),
  id: z.string(),
  name: z.string(),
  client: z.string().optional(),
  updatedAt: z.string(),
  rooms: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      walls: z.array(z.any()),
      openings: z.array(z.any()),
      obstacles: z.array(z.any()),
      utilities: z.array(z.any()).optional(),
      ceilingHeight: z.number().positive(),
      placements: z.array(z.any()),
    })
  ).min(1),
  materials: z.array(MaterialSchema),
  edgeBands: z.array(EdgeBandSchema),
  hardwareCatalog: z.array(HardwareItemSchema),
  hardwareBrandTier: z.enum(['economy', 'mid-fantoni', 'premium-blum', 'custom']).optional(),
  profiles: z.array(ConstructionProfileSchema),
  templates: z.array(z.any()),
  customUnits: z.array(z.any()).optional(),
  productionStatuses: z
    .record(
      z.string(),
      z.enum(['design', 'cut', 'edge', 'cnc', 'assembly', 'ready', 'installed'])
    )
    .optional(),
  shopProfile: z
    .object({
      name: z.string(),
      phone: z.string().optional(),
      address: z.string().optional(),
      logoDataUrl: z.string().optional(),
      validityDays: z.number().optional(),
      termsText: z.string().optional(),
    })
    .optional(),
  priceList: z.object({
    materials: z.record(z.string(), z.number().nonnegative()),
    edgeBands: z.record(z.string(), z.number().nonnegative()),
    hardware: z.record(z.string(), z.number().nonnegative()),
    costing: z.object({
      sheetWastePercent: z.number().nonnegative(),
      edgeWastePercent: z.number().nonnegative(),
      laborMode: z.enum(['perUnit', 'perLinearMeter', 'fixed']),
      laborRate: z.number().nonnegative(),
      transport: z.number().nonnegative(),
      profitPercent: z.number().nonnegative(),
      discount: z.number().nonnegative(),
      taxPercent: z.number().nonnegative(),
      useNestingSheetCount: z.boolean(),
    }),
  }),
  settings: z.object({
    currency: z.enum(['toman', 'rial']),
    units: z.literal('mm'),
    locale: z.enum(['fa', 'en']),
    persianDigits: z.boolean(),
    snapGrid: z.number().positive(),
    roundingMode: z.enum(['nearest', 'up', 'down']),
    roundingStep: z.number().positive(),
  }),
});
