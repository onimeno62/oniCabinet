# ۰۲ — معماری

## استک پیشنهادی
- **زبان:** TypeScript (strict)
- **مونوریپو:** pnpm workspaces
- **UI:** React + Vite، Zustand (+immer patches برای undo/redo)، Radix UI primitives، CSS variables (توکن‌ها)، بدون فریمورک UI پرزرق‌وبرق
- **۳بعدی:** Three.js (با React Three Fiber برای صحنه)، آماده‌ی مهاجرت به WebGPU
- **۲بعدی (پلان):** Canvas/SVG سفارشی (یا Konva)؛ پلان باید دقیق و سریع باشد
- **هندسه:** منطق سبک خود برنامه (پانل‌ها جعبه‌اند). برای بولین/خروجی صنعتی در آینده: Manifold/Clipper2 (WASM)، OpenCascade.js
- **ذخیره‌سازی:** local-first، IndexedDB (Dexie)، فرمت فایل `.onicab` (JSON فشرده با schemaVersion)
- **تست:** Vitest (واحد)، fast-check (property-based)، Playwright (E2E)
- **i18n:** fa (پیش‌فرض، RTL) و en؛ تقویم شمسی؛ اعداد فارسی اختیاری
- **بعداً:** بک‌اند (حساب کاربری، ابر، همکاری)، nesting در Web Worker/WASM

## ساختار ریپو
```
oniCabinet/
  packages/
    core/          # بدون DOM. مدل، پارامتر، تولید قطعات، هزینه، برش
      src/model/       # انواع و schemaها (zod)
      src/params/      # ارزیاب امن عبارت
      src/generate/    # unit + profile -> parts/hardware
      src/profiles/    # پروفایل‌های پیش‌فرض (iran.json, ...)
      src/costing/
      src/cutlist/     # تجمیع، گروه‌بندی، export
      src/nesting/     # (فاز ۲)
      src/io/          # فرمت پروژه، migration نسخه
    render3d/      # ساخت صحنه‌ی Three از خروجی core
    plan2d/        # ویرایشگر پلان
    ui/            # کامپوننت‌ها و توکن‌ها
  apps/
    web/           # برنامه
  docs/            # همین اسناد
```
قاعده: `core` به هیچ بسته‌ی دیگری وابسته نیست. همه‌ی محاسبات ساخت/برش/هزینه فقط در `core`.

## جریان داده
```
Project (state, تنها منبع حقیقت)
  └─ Room[] ─ Placement[] ─ UnitInstance(params, templateRef, profileRef)
          │
          ▼  generate(unitInstance, template, profile)   // تابع خالص
      Part[] + Hardware[] + Fronts[]
          │
          ├─► render3d (مش)           ├─► cutlist (تجمیع)
          ├─► elevation/plan (نما)    ├─► costing
          └─► validation (هشدارها)    └─► export
```
- خروجی `generate` **کش** شود (کلید: hash پارامترها+قالب+پروفایل).
- تغییر یک یونیت فقط همان یونیت را بازتولید کند (incremental).

## تصمیم‌های فنی
- **ارزیاب عبارت:** پارسر ایمن (بدون `eval`/`Function`). مثال: `width - 2*t`, `ceil(height/350)`, `if(doors==2, width/2, width)`.
- **دقت:** محاسبات داخلی میلی‌متر؛ مقایسه با ε=0.01؛ گرد کردن فقط هنگام export با قاعده‌ی قابل تنظیم.
- **Undo/Redo:** patch-based، گروه‌بندی تعاملات (درگ = یک مرحله).
- **اعتبارسنجی:** هر تولید، لیست `Warning` برگرداند (قطعه بزرگ‌تر از ورق، عمق نامعتبر، تداخل یونیت‌ها).
- **عملکرد:** هدف ۶۰fps با ۵۰۰ پانل؛ از instancing و merge مش برای قطعات تکراری.
- **امنیت/حریم:** نسخه‌ی اول کاملاً کلاینتی؛ داده‌ای ارسال نمی‌شود.
