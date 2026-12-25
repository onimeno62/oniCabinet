export type ID = string;
export type Mm = number;

export type Locale = 'fa' | 'en';
export type LocalizedText = { fa: string; en: string };

export type PanelRole =
  | 'side'
  | 'top'
  | 'bottom'
  | 'shelf'
  | 'back'
  | 'divider'
  | 'rail'
  | 'plinth'
  | 'door'
  | 'drawerFront'
  | 'drawerBox'
  | 'countertop'
  | 'other';

export type GrainDirection = 'length' | 'width' | 'none';
export type MaterialFinish = 'matte' | 'gloss' | 'wood' | 'stone' | 'metal' | 'hdf';

export interface Material {
  id: ID;
  code: string;
  name: LocalizedText;
  thickness: Mm;
  sheetWidth: Mm; // shorter dimension or nominal width
  sheetLength: Mm; // longer dimension
  pricePerSheet: number;
  color: string;
  finish: MaterialFinish;
  grain: boolean;
  isBackPanel?: boolean;
  isCountertop?: boolean;
}

export interface EdgeBand {
  id: ID;
  code: string;
  name: LocalizedText;
  thickness: Mm;
  width: Mm;
  color: string;
  pricePerMeter: number;
}

export interface HardwareItem {
  id: ID;
  code: string;
  name: LocalizedText;
  unit: LocalizedText;
  price: number;
  category: 'hinge' | 'rail' | 'handle' | 'leg' | 'connector' | 'other';
}

export interface EdgeSpec {
  bandId: ID | null;
  thickness?: Mm;
}

export interface EdgeRule {
  L1?: string; // 'default' | 'thick' | 'none' | bandId
  L2?: string;
  W1?: string;
  W2?: string;
}

export interface SheetSize {
  id: ID;
  label: string;
  length: Mm;
  width: Mm;
}

export interface ConstructionProfile {
  id: ID;
  name: LocalizedText;
  locked?: boolean;
  basedOn?: ID;
  unverifiedDefaults?: boolean;
  note?: LocalizedText;
  thickness: {
    body: Mm;
    back: Mm;
    front: Mm;
    shelf: Mm;
    drawerBox: Mm;
  };
  backPanel: {
    mode: 'rebate' | 'surface' | 'groove';
    rebate: Mm;
    grooveDepth: Mm;
    grooveOffset: Mm;
  };
  plinth: {
    height: Mm;
    setbackFront: Mm;
    style: 'panel' | 'legs';
  };
  shelf: {
    gapSide: Mm;
    setbackFront: Mm;
    fixedOrAdjustable: 'fixed' | 'adjustable';
  };
  fronts: {
    gap: Mm;
    overlay: 'full' | 'half' | 'inset';
    edgeGapTop: Mm;
    edgeGapBottom: Mm;
    edgeGapSide: Mm;
  };
  joinery: {
    type: 'confirmat' | 'dowel' | 'minifix' | 'screw';
    spacing: Mm;
    edgeOffset: Mm;
  };
  edgeRules: Record<string, EdgeRule>;
  edgeBanding: {
    defaultBandId: ID;
    thickBandId: ID;
    defaultThickness: Mm;
    trimAllowance: Mm;
    deductFromCut: boolean;
  };
  sheets: SheetSize[];
  saw: {
    kerf: Mm;
    trim: {
      top: Mm;
      bottom: Mm;
      left: Mm;
      right: Mm;
    };
  };
  defaults: {
    baseHeight: Mm;
    baseDepth: Mm;
    wallDepth: Mm;
    wallHeight: Mm;
    wallBottomHeight: Mm;
    tallHeight: Mm;
    tallDepth: Mm;
    wardrobeHeight: Mm;
    wardrobeDepth: Mm;
    counterThickness: Mm;
    counterOverhang: Mm;
  };
  rounding: {
    mode: 'nearest' | 'up' | 'down';
    step: Mm;
  };
}

export interface ParamDef {
  key: string;
  label: LocalizedText;
  type: 'length' | 'int' | 'bool' | 'enum';
  default: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string | number; label: LocalizedText }[];
}

export interface PanelDef {
  id: string;
  role: PanelRole;
  name: LocalizedText;
  size: { w: string; h: string; d: string };
  pos: { x: string; y: string; z: string };
  grain: GrainDirection;
  edges: string;
  count?: string;
  when?: string;
  thicknessExpr?: string;
  materialRole?: 'body' | 'back' | 'front' | 'shelf' | 'drawerBox' | 'countertop';
  note?: LocalizedText;
  isFront?: boolean;
  frontKind?: 'doorLeft' | 'doorRight' | 'drawer' | 'slidingFront' | 'slidingBack';
  /** When set, parts sharing this key slide forward together with drawers in 3D */
  animSlideGroup?: string;
}

export interface HardwareRule {
  itemId: ID;
  qtyExpr: string;
  when?: string;
  reason: LocalizedText;
}

export type UnitCategory = 'base' | 'wall' | 'tall' | 'wardrobe' | 'corner' | 'custom';

export interface SlotAccessoryPlacement {
  kind:
    | 'oven'
    | 'microwave'
    | 'spice-rack'
    | 'pullout-bin'
    | 'dish-rack'
    | 'bottle-rack';
  slotId: string;
  /** Approximate unit-local bounding box (mm) */
  box: { x: number; y: number; z: number; w: number; h: number; d: number };
  /** Extra variant parameter (e.g. tiers count or bin count) */
  variant?: number;
}

export interface UnitTemplate {
  id: ID;
  name: LocalizedText;
  description: LocalizedText;
  category: UnitCategory;
  defaultElevation: Mm;
  hasCountertop?: boolean;
  appliance?: 'sink' | 'hob' | 'hood' | 'oven';
  accessories?: SlotAccessoryPlacement[];
  params: ParamDef[];
  panels: PanelDef[];
  hardware: HardwareRule[];
  constraints?: { expr: string; message: LocalizedText }[];
}

export interface PartOverride {
  panelId: string;
  cutLength?: Mm;
  cutWidth?: Mm;
  materialId?: ID;
  note?: string;
  locked?: boolean;
}

export interface ShopProfile {
  name: string;
  phone: string;
  address: string;
  logoDataUrl?: string;
  validityDays: number;
  paymentTerms: string;
  warrantyNote: string;
}

export type DoorProfileStyle = 'flat' | 'shaker' | 'glass-alu' | 'gola' | 'push-to-open';

export interface UnitInstance {
  id: ID;
  code: string; // e.g., K01, W01, C01
  name: string;
  templateId: ID;
  profileId: ID;
  doorProfile?: DoorProfileStyle;
  params: Record<string, number | string | boolean>;
  overrides?: PartOverride[];
  materialMap: Record<string, ID>;
}

export interface Wall {
  id: ID;
  label: string;
  a: [Mm, Mm]; // [x, z] in mm
  b: [Mm, Mm];
  thickness: Mm;
  height?: Mm;
}

export interface Opening {
  id: ID;
  wallId: ID;
  kind: 'door' | 'window';
  offset: Mm; // distance along wall from a
  width: Mm;
  height: Mm;
  sill: Mm; // 0 for doors, e.g. 900 for windows
}

export type ObstacleKind = 'column' | 'pipe-shaft' | 'beam' | 'radiator';

export interface Obstacle {
  id: ID;
  label: string;
  kind?: ObstacleKind;
  x: Mm;
  z: Mm;
  width: Mm;
  depth: Mm;
  height: Mm;
  /** Bottom elevation from floor (mm). Defaults to 0 (floor-standing column/radiator). */
  elevation?: Mm;
}

export type UtilityKind =
  | 'water-cold'
  | 'water-hot'
  | 'drain'
  | 'gas'
  | 'power'
  | 'hood-duct';

export interface UtilityPoint {
  id: ID;
  wallId: ID;
  kind: UtilityKind;
  /** Distance along wall from wall.a (mm) */
  offset: Mm;
  /** Height from floor (mm) */
  height: Mm;
  label?: string;
}

export interface Placement {
  id: ID;
  unit: UnitInstance;
  wallId?: ID;
  position: [Mm, Mm, Mm]; // [x, y, z] in room mm (back-left-bottom corner in local frame before rotationY)
  rotationY: number; // degrees, 0 = front faces +Z
}

export interface Room {
  id: ID;
  name: string;
  walls: Wall[];
  openings: Opening[];
  obstacles: Obstacle[];
  utilities?: UtilityPoint[];
  ceilingHeight: Mm;
  placements: Placement[];
}

export interface CostingSettings {
  sheetWastePercent: number; // e.g. 18
  edgeWastePercent: number; // e.g. 10
  laborMode: 'perUnit' | 'perLinearMeter' | 'fixed';
  laborRate: number;
  transport: number;
  profitPercent: number;
  discount: number;
  taxPercent: number;
  useNestingSheetCount: boolean;
}

export interface PriceList {
  materials: Record<ID, number>; // optional override price per sheet
  edgeBands: Record<ID, number>; // optional override price per meter
  hardware: Record<ID, number>; // optional override price per item
  costing: CostingSettings;
}

export interface ProjectSettings {
  currency: 'toman' | 'rial';
  units: 'mm';
  locale: Locale;
  persianDigits: boolean;
  snapGrid: Mm;
  roundingMode: 'nearest' | 'up' | 'down';
  roundingStep: Mm;
}

export type ProductionStage =
  | 'design'
  | 'cut'
  | 'edge'
  | 'cnc'
  | 'assembly'
  | 'ready'
  | 'installed';

export interface Project {
  schemaVersion: number;
  id: ID;
  name: string;
  client?: string;
  updatedAt: string;
  rooms: Room[];
  materials: Material[];
  edgeBands: EdgeBand[];
  hardwareCatalog: HardwareItem[];
  profiles: ConstructionProfile[];
  templates: UnitTemplate[];
  customUnits?: unknown[];
  productionStatuses?: Record<ID, ProductionStage>;
  priceList: PriceList;
  settings: ProjectSettings;
  shopProfile?: ShopProfile;
  hardwareBrandTier?: 'economy' | 'mid-fantoni' | 'premium-blum' | 'custom';
}

export interface PartEdges {
  L1: ID | null;
  L2: ID | null;
  W1: ID | null;
  W2: ID | null;
}

export interface Part {
  id: ID;
  unitId: ID;
  unitCode: string;
  unitName: string;
  panelId: string;
  name: string;
  nameLocalized: LocalizedText;
  role: PanelRole;
  materialId: ID;
  thickness: Mm;
  finished: { length: Mm; width: Mm };
  cut: { length: Mm; width: Mm };
  qty: number;
  grain: GrainDirection;
  edges: PartEdges;
  mesh: {
    size: [Mm, Mm, Mm]; // [w, h, d] in 3D space (X, Y, Z)
    pos: [Mm, Mm, Mm]; // [x, y, z] min corner in unit local space
    isFront?: boolean;
    frontKind?: PanelDef['frontKind'];
    animSlideGroup?: string;
    doorProfile?: DoorProfileStyle;
  };
  label: string;
  note?: string;
  overridden?: boolean;
  locked?: boolean;
}

export interface HardwareLine {
  itemId: ID;
  qty: number;
  unitId: ID;
  unitCode: string;
  reason: string;
}

export type WarningSeverity = 'error' | 'warning' | 'info';

export interface Warning {
  id: ID;
  severity: WarningSeverity;
  code: string;
  unitId?: ID;
  unitCode?: string;
  partLabel?: string;
  message: LocalizedText;
}

export interface GenerateResult {
  parts: Part[];
  hardware: HardwareLine[];
  warnings: Warning[];
}

export interface Catalogs {
  materials: Material[];
  edgeBands: EdgeBand[];
  hardwareCatalog: HardwareItem[];
}

export type ExportColumnKey =
  | 'label'
  | 'unit'
  | 'name'
  | 'material'
  | 'thickness'
  | 'length'
  | 'width'
  | 'qty'
  | 'grain'
  | 'rotate'
  | 'edge_L1'
  | 'edge_L2'
  | 'edge_W1'
  | 'edge_W2'
  | 'note';

export interface ExportMappingPreset {
  id: string;
  name: LocalizedText;
  delimiter: ',' | ';' | '\t';
  unit: 'mm' | 'cm';
  splitByMaterial: boolean;
  columns: { key: ExportColumnKey; header: string; enabled: boolean }[];
}

export interface AggregatedPartRow {
  key: string;
  label: string;
  labels: string[];
  unitCodes: string[];
  name: string;
  nameLocalized: LocalizedText;
  role: PanelRole;
  materialId: ID;
  materialName: string;
  materialCode: string;
  thickness: Mm;
  finishedLength: Mm;
  finishedWidth: Mm;
  cutLength: Mm;
  cutWidth: Mm;
  qty: number;
  grain: GrainDirection;
  canRotate: boolean;
  edges: PartEdges;
  note: string;
  areaM2: number;
}
