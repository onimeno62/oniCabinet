# ۰۴ — پروفایل ساخت (Construction Profile)

پروفایل مجموعه‌ی قواعدی است که **چگونگی ساخت** یک یونیت را تعیین می‌کند. قالب یونیت فقط به نام این کمیت‌ها ارجاع می‌دهد.
پروفایل‌ها: `iran` (پیش‌فرض، فقط‌خواندنی)، کپی‌های کاربر، پروفایل‌های سفارشی.

> ⚠️ **همه‌ی اعداد زیر پیشنهاد اولیه‌اند و باید توسط یک کارگاه‌دار ایرانی تأیید شوند** (بخش ۰۹). ایجنت سازنده نباید این اعداد را «حقیقت» فرض کند؛ آن‌ها داده‌اند، نه کد.

## ساختار
```ts
interface ConstructionProfile {
  id: ID; name: string; locked?: boolean; basedOn?: ID;
  thickness: { body: Mm; back: Mm; front: Mm; shelf: Mm };    // t, tBack, ...
  backPanel: { mode: 'rebate'|'surface'|'groove'; rebate: Mm; grooveDepth?: Mm; grooveOffset?: Mm };
  plinth: { height: Mm; setbackFront: Mm; style: 'panel'|'legs' };
  shelf: { gapSide: Mm; setbackFront: Mm; fixedOrAdjustable: 'fixed'|'adjustable' };
  fronts: { gap: Mm; overlay: 'full'|'half'|'inset'; edgeGapTop: Mm; edgeGapBottom: Mm };
  joinery: { type: 'confirmat'|'dowel'|'minifix'|'screw'; spacing: Mm; edgeOffset: Mm };
  edgeRules: Record<string, { L1?: EdgeSpec; L2?: EdgeSpec; W1?: EdgeSpec; W2?: EdgeSpec }>; // مثل "front-only"
  edgeBanding: { defaultThickness: Mm; trimAllowance: Mm }; // کسر از ابعاد برش
  sheets: SheetSize[];       // ابعاد ورق‌های موجود
  saw: { kerf: Mm; trim: { top: Mm; bottom: Mm; left: Mm; right: Mm } };
  defaults: { baseHeight: Mm; baseDepth: Mm; wallDepth: Mm; wallBottomHeight: Mm; counterThickness: Mm };
  rounding: { mode: 'nearest'|'up'|'down'; step: Mm };
}
```

## مقادیر پیش‌فرض پیشنهادی «ایران» (نیازمند تأیید)
| کمیت | مقدار آغازین | وضعیت |
|---|---|---|
| ضخامت بدنه | 16 یا 18 mm | ❓ تعیین با کارگاه‌دار |
| پشت‌بند | HDF/MDF نازک | ❓ ضخامت و روش نصب |
| ابعاد ورق | چند اندازه‌ی رایج بازار | ❓ لیست دقیق از تأمین‌کننده |
| خوراک اره | حدود 3–4 mm | ❓ |
| گپ درب‌ها | چند میلی‌متر | ❓ |
| ارتفاع/عمق استاندارد | از عرف کارگاه | ❓ |
| اتصال | کامفیرمت/دوبل | ❓ |

## رفتارها
- ویرایش پروفایل → همه‌ی یونیت‌های وابسته **فوراً** بازتولید شوند.
- نمایش «تفاوت با پروفایل پایه» (diff) برای اطمینان کاربر.
- override در سطح یک یونیت مجاز است ولی علامت‌گذاری و در خروجی قابل ردیابی باشد.
- ورود/خروج پروفایل به‌صورت JSON برای اشتراک بین کارگاه‌ها.

## تست‌های الزامی
- برای هر قاعده یک تست: تغییر مقدار → تغییر مورد انتظار در `Part.cut`.
- پروفایل `iran` باید اسنپ‌شات‌های «طلایی» (golden) برای ۵ یونیت مرجع داشته باشد که توسط انسان تأیید شده باشد.
