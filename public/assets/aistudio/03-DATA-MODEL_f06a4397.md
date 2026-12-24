# ۰۳ — مدل داده و خط لوله‌ی تولید قطعات

همه‌ی ابعاد **میلی‌متر**. محورها (فضای مدل): X=عرض، Y=ارتفاع (بالا)، Z=عمق (سمت جلو مثبت).
شناسه‌ها: `string` (nanoid). همه‌ی اشیای ذخیره‌شده `schemaVersion` دارند.

## انواع اصلی (core/model)
```ts
type ID = string;
type Mm = number;

interface Project {
  schemaVersion: number;
  id: ID; name: string; client?: string;
  rooms: Room[];
  materials: Material[];          // ورق‌ها
  edgeBands: EdgeBand[];
  hardwareCatalog: HardwareItem[];
  profiles: ConstructionProfile[]; // iran پیش‌فرض + سفارشی
  templates: UnitTemplate[];       // کتابخانه‌ی یونیت
  priceList: PriceList;
  settings: { currency: string; units: 'mm'; locale: 'fa'|'en' };
}

interface Room {
  id: ID; name: string;
  walls: Wall[]; openings: Opening[];      // در/پنجره
  obstacles: Obstacle[];                   // لوله، کنتور، ...
  floorHeight?: Mm; ceilingHeight: Mm;
  placements: Placement[];
}
interface Wall { id: ID; a: [Mm,Mm]; b: [Mm,Mm]; thickness: Mm; }
interface Opening { id: ID; wallId: ID; kind: 'door'|'window'; offset: Mm; width: Mm; height: Mm; sill: Mm; }

interface Placement {            // قرارگیری یک یونیت در اتاق
  id: ID; unit: UnitInstance;
  wallId?: ID; position: [Mm,Mm,Mm]; rotationY: number; // درجه
}

interface UnitInstance {
  id: ID; templateId: ID; profileId: ID;
  params: Record<string, number | string | boolean>;   // مقادیر پارامترهای قالب
  overrides?: PartOverride[];                          // تغییر دستی مجاز
  materialMap: Record<string /*role*/, ID /*material*/>; // نقش -> متریال
}
```

## قالب یونیت پارامتریک (declarative، JSON)
قالب‌ها **داده‌اند، نه کد**؛ تا Unit Builder آینده فقط همین JSON را ویرایش کند.
```ts
interface UnitTemplate {
  id: ID; name: string; category: 'base'|'wall'|'tall'|'wardrobe'|'corner'|'custom';
  params: ParamDef[];
  panels: PanelDef[];
  fronts: FrontDef[];       // درب و کشو
  hardware: HardwareRule[];
  constraints?: string[];   // عبارت‌های بولی؛ نقض => Warning
}
interface ParamDef {
  key: string; label: {fa:string; en:string};
  type: 'length'|'int'|'bool'|'enum'|'material';
  default: any; min?: number|string; max?: number|string; step?: number;
  options?: {value:any; label:{fa:string;en:string}}[];
}
interface PanelDef {
  id: string; role: PanelRole; name: {fa:string; en:string};
  // ابعاد و مکان با عبارت (متغیرها: params + کمیت‌های پروفایل مثل t, tBack, gap)
  size: { w: string; h: string; d: string };     // اندازه‌ی نهایی در فضای ۳بعدی
  pos:  { x: string; y: string; z: string };
  grain: 'length'|'width'|'none';                // جهت الیاف نسبت به بعد بلند
  edges: EdgeRuleRef;                            // ارجاع به قاعده‌ی لبه در پروفایل
  count?: string;                                // تکرار (مثلاً تعداد طبقه)، پیش‌فرض 1
  when?: string;                                 // شرط حضور
}
type PanelRole = 'side'|'top'|'bottom'|'shelf'|'back'|'divider'|'rail'|'plinth'|'door'|'drawerFront'|'drawerBox'|'other';
```

### نمونه: کابینت زمینی ساده (خلاصه)
```json
{
 "id":"base-simple","category":"base",
 "params":[
  {"key":"width","type":"length","default":600,"min":200,"max":1200},
  {"key":"height","type":"length","default":720,"min":300,"max":900},
  {"key":"depth","type":"length","default":560,"min":250,"max":700},
  {"key":"shelves","type":"int","default":1,"min":0,"max":5},
  {"key":"doors","type":"int","default":1,"min":0,"max":2}
 ],
 "panels":[
  {"id":"sideL","role":"side","size":{"w":"t","h":"height - plinth","d":"depth"},"pos":{"x":"0","y":"plinth","z":"0"},"grain":"length","edges":"side-front"},
  {"id":"sideR","role":"side","size":{"w":"t","h":"height - plinth","d":"depth"},"pos":{"x":"width - t","y":"plinth","z":"0"},"grain":"length","edges":"side-front"},
  {"id":"bottom","role":"bottom","size":{"w":"width - 2*t","h":"t","d":"depth - backInset"},"pos":{"x":"t","y":"plinth","z":"0"},"grain":"length","edges":"front-only"},
  {"id":"shelf","role":"shelf","count":"shelves","size":{"w":"width - 2*t - shelfGap","h":"t","d":"depth - backInset - shelfSetback"},"pos":{"x":"t + shelfGap/2","y":"plinth + t + (i+1)*(height-plinth-t)/(shelves+1)","z":"0"},"grain":"length","edges":"front-only","when":"shelves>0"},
  {"id":"back","role":"back","size":{"w":"width - 2*backRebate","h":"height - plinth - 2*backRebate","d":"tBack"},"pos":{"x":"backRebate","y":"plinth + backRebate","z":"depth - tBack"},"grain":"none","edges":"none"}
 ]
}
```
(`i` = اندیس تکرار؛ `t`, `tBack`, `plinth`, `backInset`, `backRebate`, `shelfGap`, `shelfSetback` از پروفایل ساخت می‌آیند.)

## خروجی تولید
```ts
interface Part {
  id: ID; unitId: ID; panelId: string; name: string; role: PanelRole;
  materialId: ID; thickness: Mm;
  finished: { length: Mm; width: Mm };   // ابعاد نهایی بعد از لبه‌چسب
  cut:      { length: Mm; width: Mm };   // ابعاد برش = نهایی - کسر لبه‌چسب
  qty: number; grain: 'length'|'width'|'none';
  edges: { L1: EdgeID|null; L2: EdgeID|null; W1: EdgeID|null; W2: EdgeID|null };
  mesh: { size:[Mm,Mm,Mm]; pos:[Mm,Mm,Mm] };   // برای ۳بعدی
  machining?: Op[];                      // سوراخ/شیار (فاز بعد)
  label: string;                         // کد قابل چاپ، مثل K03-P07
}
interface HardwareLine { itemId: ID; qty: number; unitId: ID; reason: string }
interface GenerateResult { parts: Part[]; hardware: HardwareLine[]; warnings: Warning[]; }

// تابع خالص و تعیینی:
declare function generate(u: UnitInstance, t: UnitTemplate, p: ConstructionProfile, ctx: Catalogs): GenerateResult;
```

## قواعد اعتبار
- `length` ≥ `width` در `cut`؛ جهت الیاف نسبت به `length` تعریف می‌شود.
- هر `Part` باید متریال معتبر داشته باشد؛ در غیر این‌صورت Warning (نه crash).
- `generate` همیشه همان خروجی را برای همان ورودی بدهد (تست snapshot).
