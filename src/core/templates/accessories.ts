import type { LocalizedText, UnitCategory } from '../model/types';

export type AccessoryKind =
  | 'oven'
  | 'microwave'
  | 'sink-cutout'
  | 'hob-cutout'
  | 'spice-rack'
  | 'pullout-bin'
  | 'dish-rack'
  | 'bottle-rack';

export type AccessoryCategory = 'appliance' | 'cutout' | 'organizer';

export interface AccessoryCatalogItem {
  kind: AccessoryKind;
  category: AccessoryCategory;
  name: LocalizedText;
  description: LocalizedText;
  recommendedW: number;
  recommendedH: number;
  recommendedD: number;
  minW: number;
  minH: number;
  suitableCategories: UnitCategory[];
  /** Present when this item punches a cutout in the unit countertop */
  cutoutKind?: 'sink' | 'hob';
  /** Hardware item ID emitted into the BOM when installed */
  hardwareItemId?: string;
}

export const ACCESSORY_CATALOG: AccessoryCatalogItem[] = [
  {
    kind: 'oven',
    category: 'appliance',
    name: { fa: 'فر توکار 60 سانت', en: 'Built-in Oven 60cm' },
    description: {
      fa: 'نیش فر توکار با درب شیشه‌ای مشکی، نمایشگر و دستگیره استیل',
      en: 'Recessed built-in oven niche with black glass door, LED clock, and steel handle',
    },
    recommendedW: 595,
    recommendedH: 595,
    recommendedD: 540,
    minW: 550,
    minH: 560,
    suitableCategories: ['tall', 'base'],
  },
  {
    kind: 'microwave',
    category: 'appliance',
    name: { fa: 'مایکروویو توکار 38 سانت', en: 'Built-in Microwave 38cm' },
    description: {
      fa: 'نیش مایکروویو توکار با قاب استیل و پنل لمسی',
      en: 'Compact built-in microwave with stainless trim bezel and touch strip',
    },
    recommendedW: 595,
    recommendedH: 385,
    recommendedD: 380,
    minW: 500,
    minH: 340,
    suitableCategories: ['tall', 'wall'],
  },
  {
    kind: 'sink-cutout',
    category: 'cutout',
    name: { fa: 'سینک دو لگن + برش صفحه', en: 'Double Sink Cutout' },
    description: {
      fa: 'برش واقعی روی صفحه روکابینتی به همراه لگن‌های استیل و شیرآلات',
      en: 'Punched countertop cutout with recessed double stainless bowls and faucet',
    },
    recommendedW: 800,
    recommendedH: 200,
    recommendedD: 500,
    minW: 550,
    minH: 150,
    suitableCategories: ['base'],
    cutoutKind: 'sink',
  },
  {
    kind: 'hob-cutout',
    category: 'cutout',
    name: { fa: 'گاز صفحه‌ای + برش صفحه', en: 'Gas Hob Cutout' },
    description: {
      fa: 'برش صفحه برای اجاق گاز صفحه‌ای شیشه‌ای پنج‌شعله',
      en: 'Countertop cutout with 5-burner tempered glass gas hob and cast-iron grates',
    },
    recommendedW: 840,
    recommendedH: 80,
    recommendedD: 500,
    minW: 500,
    minH: 80,
    suitableCategories: ['base'],
    cutoutKind: 'hob',
  },
  {
    kind: 'spice-rack',
    category: 'organizer',
    name: { fa: 'سوپرمارکت ادویه ریلی', en: 'Pull-out Spice Rack' },
    description: {
      fa: 'سبد استیل چندطبقه ریلی با قابلیت باز شدن کامل در نمای سه‌بعدی',
      en: 'Multi-tier chrome wire pull-out spice basket with slides and jars',
    },
    recommendedW: 200,
    recommendedH: 560,
    recommendedD: 450,
    minW: 130,
    minH: 420,
    suitableCategories: ['base', 'tall'],
    hardwareItemId: 'hw-spice-rack',
  },
  {
    kind: 'bottle-rack',
    category: 'organizer',
    name: { fa: 'جابطری و روغن ریلی', en: 'Pull-out Bottle Rack' },
    description: {
      fa: 'سبد باریک دوطبقه مخصوص بطری روغن و سس روی ریل ساچمه‌ای',
      en: 'Narrow two-tier chrome pull-out oil and bottle caddy on full-extension slides',
    },
    recommendedW: 150,
    recommendedH: 580,
    recommendedD: 450,
    minW: 120,
    minH: 480,
    suitableCategories: ['base'],
    hardwareItemId: 'hw-bottle-rack',
  },
  {
    kind: 'pullout-bin',
    category: 'organizer',
    name: { fa: 'سطل زباله ریلی دوقلو', en: 'Pull-out Dual Waste Bin' },
    description: {
      fa: 'مکانیزم سطل تفکیک زباله ریلی با شاسی فلزی',
      en: 'Under-counter sliding dual waste & recycling bin carriage',
    },
    recommendedW: 400,
    recommendedH: 480,
    recommendedD: 460,
    minW: 320,
    minH: 380,
    suitableCategories: ['base'],
    hardwareItemId: 'hw-pullout-bin',
  },
  {
    kind: 'dish-rack',
    category: 'organizer',
    name: { fa: 'آبچکان استیل دیواری', en: 'Upper Dish Drainer Rack' },
    description: {
      fa: 'آبچکان دوقسمته استیل ضدزنگ با سینی چکه برای کابینت دیواری',
      en: 'Two-tier stainless dish & glass drainer rack with drip tray for wall cabinets',
    },
    recommendedW: 800,
    recommendedH: 420,
    recommendedD: 280,
    minW: 450,
    minH: 340,
    suitableCategories: ['wall'],
    hardwareItemId: 'hw-dish-rack',
  },
];

export function getAccessoryByKind(kind: AccessoryKind): AccessoryCatalogItem | undefined {
  return ACCESSORY_CATALOG.find((a) => a.kind === kind);
}
