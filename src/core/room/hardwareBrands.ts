import type { HardwareItem, LocalizedText } from '../model/types';
import type { HardwareSummaryRow } from '../cutlist';

export type HardwareBrandTierId = 'economy' | 'mid-fantoni' | 'premium-blum';

export interface HardwareBrandTier {
  id: HardwareBrandTierId;
  name: LocalizedText;
  brandNote: LocalizedText;
  warranty: LocalizedText;
  accentColor: string;
  prices: Record<string, number>;
}

export const HARDWARE_BRAND_TIERS: HardwareBrandTier[] = [
  {
    id: 'economy',
    name: { fa: 'پکیج اقتصادی', en: 'Economy Tier' },
    brandNote: { fa: 'یراق‌آلات استاندارد ایرانی / چینی درجه‌یک', en: 'Standard Value Hardware' },
    warranty: { fa: 'گارانتی ۱۲ ماهه', en: '12-month warranty' },
    accentColor: '#64748b',
    prices: {
      'hw-hinge': 62000,
      'hw-rail': 235000,
      'hw-handle': 85000,
      'hw-leg': 24000,
      'hw-shelf-pin': 3500,
      'hw-confirmat': 3000,
      'hw-hanger': 32000,
      'hw-closet-rod': 195000,
      'hw-sliding-kit': 1350000,
      'hw-spice-rack': 2100000,
      'hw-bottle-rack': 1780000,
      'hw-pullout-bin': 2650000,
      'hw-dish-rack': 1180000,
      'hw-gola-profile': 360000,
      'hw-tip-on': 110000,
    },
  },
  {
    id: 'mid-fantoni',
    name: { fa: 'میان‌رده (فانتونی / سامت)', en: 'Mid-Range (Fantoni / Samet)' },
    brandNote: { fa: 'تعادل عالی کیفیت، آرام‌بند نرم و قیمت', en: 'Balanced Soft-Close Quality' },
    warranty: { fa: 'گارانتی ۲۴ ماهه', en: '24-month warranty' },
    accentColor: '#1e5b6b',
    prices: {
      'hw-hinge': 95000,
      'hw-rail': 380000,
      'hw-handle': 120000,
      'hw-leg': 32000,
      'hw-shelf-pin': 4500,
      'hw-confirmat': 3500,
      'hw-hanger': 45000,
      'hw-closet-rod': 260000,
      'hw-sliding-kit': 1850000,
      'hw-spice-rack': 2950000,
      'hw-bottle-rack': 2450000,
      'hw-pullout-bin': 3650000,
      'hw-dish-rack': 1650000,
      'hw-gola-profile': 490000,
      'hw-tip-on': 165000,
    },
  },
  {
    id: 'premium-blum',
    name: { fa: 'لوکس (بلوم / هتیش)', en: 'Premium (Blum / Hettich)' },
    brandNote: { fa: 'ریل تاندم‌باکس و لولا اصلی اتریش / آلمان', en: 'Authentic Austrian / German Systems' },
    warranty: { fa: 'گارانتی مادام‌العمر عملکرد', en: 'Lifetime motion warranty' },
    accentColor: '#b45309',
    prices: {
      'hw-hinge': 285000,
      'hw-rail': 1480000,
      'hw-handle': 290000,
      'hw-leg': 58000,
      'hw-shelf-pin': 9000,
      'hw-confirmat': 5500,
      'hw-hanger': 115000,
      'hw-closet-rod': 520000,
      'hw-sliding-kit': 4950000,
      'hw-spice-rack': 7850000,
      'hw-bottle-rack': 6450000,
      'hw-pullout-bin': 8900000,
      'hw-dish-rack': 3950000,
      'hw-gola-profile': 980000,
      'hw-tip-on': 420000,
    },
  },
];

export function getHardwareBrandTier(id: HardwareBrandTierId): HardwareBrandTier {
  return HARDWARE_BRAND_TIERS.find((t) => t.id === id) ?? HARDWARE_BRAND_TIERS[1];
}

/**
 * Apply a brand tier's unit prices onto a hardware catalog copy.
 * Items not listed in the tier (e.g. CNC machining, vitrine glass) retain their current price.
 */
export function applyBrandTierToCatalog(
  catalog: HardwareItem[],
  tierId: HardwareBrandTierId
): HardwareItem[] {
  const tier = getHardwareBrandTier(tierId);
  return catalog.map((hw) => {
    const nextPrice = tier.prices[hw.id];
    if (nextPrice === undefined) return hw;
    return { ...hw, price: nextPrice };
  });
}

/**
 * Calculate total hardware cost of the current project summary under a given brand tier.
 */
export function calculateTierHardwareTotal(
  summary: HardwareSummaryRow[],
  tierId: HardwareBrandTierId
): number {
  const tier = getHardwareBrandTier(tierId);
  let total = 0;
  for (const row of summary) {
    const unitPrice = tier.prices[row.itemId] ?? row.price;
    total += row.qty * unitPrice;
  }
  return Math.round(total);
}

/**
 * Detect which brand tier (if any) matches the current catalog prices.
 */
export function detectActiveBrandTier(catalog: HardwareItem[]): HardwareBrandTierId | 'custom' {
  const keyIds = ['hw-hinge', 'hw-rail', 'hw-handle'];
  for (const tier of HARDWARE_BRAND_TIERS) {
    const allMatch = keyIds.every((id) => {
      const item = catalog.find((h) => h.id === id);
      return item && item.price === tier.prices[id];
    });
    if (allMatch) return tier.id;
  }
  return 'custom';
}
