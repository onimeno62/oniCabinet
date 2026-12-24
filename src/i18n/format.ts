import type { Locale } from '../core/model/types';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

/**
 * Accept both Persian/Arabic and English digits inside any numeric input.
 */
export function normalizeDigits(input: string): string {
  let out = input;
  PERSIAN_DIGITS.forEach((pd, idx) => {
    out = out.replaceAll(pd, String(idx));
  });
  ARABIC_DIGITS.forEach((ad, idx) => {
    out = out.replaceAll(ad, String(idx));
  });
  return out.replace(/[,،\s]/g, '');
}

export function formatNum(
  value: number,
  options?: { persian?: boolean; decimals?: number; separator?: boolean }
): string {
  const decimals = options?.decimals;
  const sep = options?.separator ?? true;
  let str: string;
  if (decimals !== undefined) {
    str = value.toFixed(decimals);
    if (sep) {
      const [intP, decP] = str.split('.');
      str = Number(intP).toLocaleString('en-US') + (decP ? `.${decP}` : '');
    }
  } else {
    str = sep ? Math.round(value).toLocaleString('en-US') : String(Math.round(value));
  }
  return options?.persian ? toPersianDigits(str) : str;
}

export function formatCurrency(
  valueToman: number,
  currency: 'toman' | 'rial',
  persian: boolean,
  locale: Locale
): string {
  const amount = currency === 'rial' ? valueToman * 10 : valueToman;
  const unit =
    currency === 'rial'
      ? locale === 'fa'
        ? 'ریال'
        : 'IRR'
      : locale === 'fa'
        ? 'تومان'
        : 'Toman';
  return `${formatNum(amount, { persian, separator: true })} ${unit}`;
}

export function formatJalaliDate(iso: string, locale: Locale, persianDigits: boolean): string {
  try {
    const d = new Date(iso);
    if (locale === 'en') {
      return d.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
    }
    const formatted = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(d);
    return persianDigits ? formatted : normalizeDigitsKeepText(formatted);
  } catch {
    return iso.slice(0, 10);
  }
}

function normalizeDigitsKeepText(input: string): string {
  let out = input;
  PERSIAN_DIGITS.forEach((pd, idx) => {
    out = out.replaceAll(pd, String(idx));
  });
  return out;
}
