import type { Locale } from '../core/model/types';

export interface Messages {
  appName: string;
  project: string;
  newProject: string;
  openProject: string;
  saveProject: string;
  undo: string;
  redo: string;
  modePlan: string;
  mode3D: string;
  modeElevation: string;
  profiles: string;
  materials: string;
  export: string;
  shortcuts: string;
  lightTheme: string;
  darkTheme: string;
  sidebarTree: string;
  sidebarLibrary: string;
  roomLabel: string;
  wallsLabel: string;
  openingsLabel: string;
  unitsLabel: string;
  addWall: string;
  addDoor: string;
  addWindow: string;
  emptyUnits: string;
  inspectorTitle: string;
  selectHint: string;
  unitCode: string;
  unitName: string;
  profileLabel: string;
  parameters: string;
  materialsByRole: string;
  bodyMat: string;
  frontMat: string;
  shelfMat: string;
  backMat: string;
  counterMat: string;
  position: string;
  rotation: string;
  elevation: string;
  duplicate: string;
  delete: string;
  deltaTitle: string;
  deltaAdded: string;
  deltaRemoved: string;
  deltaChanged: string;
  tabCutlist: string;
  tabHardware: string;
  tabNesting: string;
  tabCost: string;
  tabWarnings: string;
  aggregateToggle: string;
  disaggregateToggle: string;
  searchParts: string;
  allMaterials: string;
  colLabel: string;
  colUnit: string;
  colName: string;
  colMaterial: string;
  colThickness: string;
  colLength: string;
  colWidth: string;
  colQty: string;
  colGrain: string;
  colEdges: string;
  colNote: string;
  totalParts: string;
  totalArea: string;
  unitSheetBtn: string;
  printPdf: string;
  explodedView: string;
  doorsToggle: string;
  resetCamera: string;
  camPersp: string;
  camFront: string;
  camTop: string;
  camCorner: string;
  wallsTransparent: string;
  close: string;
  save: string;
  cancel: string;
  cloneProfile: string;
  importJson: string;
  exportJson: string;
  diffTitle: string;
  noDiff: string;
  unverifiedBadge: string;
  exportCsv: string;
  exportXlsx: string;
  exportSvg: string;
  exportProjectFile: string;
  persianDigits: string;
  currencyToman: string;
  currencyRial: string;
  catBase: string;
  catWall: string;
  catTall: string;
  catWardrobe: string;
  noWarnings: string;
  utilization: string;
  sheetCount: string;
  kerfLabel: string;
  offcutsLabel: string;
  unplacedLabel: string;
  wasteSheet: string;
  wasteEdge: string;
  laborMode: string;
  laborPerUnit: string;
  laborPerMeter: string;
  laborFixed: string;
  laborRate: string;
  transport: string;
  profitPercent: string;
  discount: string;
  taxPercent: string;
  useNestingSheets: string;
  grandTotal: string;
  subtotalMaterials: string;
  subtotalEdges: string;
  subtotalHardware: string;
  subtotalLabor: string;
  subtotalDirect: string;
  profitLine: string;
  discountLine: string;
  taxLine: string;
  ceilingHeight: string;
  snapGrid: string;
}

export const MESSAGES: Record<Locale, Messages> = {
  fa: {
    appName: 'oniCabinet',
    project: 'پروژه',
    newProject: 'پروژه جدید',
    openProject: 'باز کردن فایل',
    saveProject: 'ذخیره .onicab',
    undo: 'واگرد',
    redo: 'ازنو',
    modePlan: 'پلان ۲بعدی',
    mode3D: 'نمای ۳بعدی',
    modeElevation: 'نما (Elevation)',
    profiles: 'پروفایل ساخت',
    materials: 'متریال و قیمت',
    export: 'خروجی',
    shortcuts: 'میانبرها',
    lightTheme: 'روشن',
    darkTheme: 'تیره',
    sidebarTree: 'درخت پروژه',
    sidebarLibrary: 'کتابخانه یونیت',
    roomLabel: 'اتاق',
    wallsLabel: 'دیوارها',
    openingsLabel: 'در و پنجره',
    unitsLabel: 'یونیت‌ها',
    addWall: 'افزودن دیوار',
    addDoor: 'در',
    addWindow: 'پنجره',
    emptyUnits: 'هنوز یونیتی قرار نگرفته. از تب «کتابخانه یونیت» یک کابینت اضافه کنید.',
    inspectorTitle: 'مشخصات',
    selectHint: 'برای ویرایش ابعاد، متریال یا موقعیت، یک یونیت یا دیوار را انتخاب کنید.',
    unitCode: 'کد یونیت',
    unitName: 'نام یونیت',
    profileLabel: 'پروفایل ساخت',
    parameters: 'پارامترهای یونیت (mm)',
    materialsByRole: 'متریال اجزا',
    bodyMat: 'بدنه',
    frontMat: 'درب و نما',
    shelfMat: 'طبقه',
    backMat: 'پشت‌بند',
    counterMat: 'صفحه روکابینتی',
    position: 'موقعیت در اتاق (mm)',
    rotation: 'چرخش (درجه)',
    elevation: 'ارتفاع از کف (mm)',
    duplicate: 'کپی یونیت',
    delete: 'حذف',
    deltaTitle: 'تغییرات قطعات در آخرین ویرایش',
    deltaAdded: 'افزوده',
    deltaRemoved: 'حذف',
    deltaChanged: 'تغییر اندازه',
    tabCutlist: 'لیست قطعات',
    tabHardware: 'یراق و لبه‌چسب',
    tabNesting: 'نقشه برش',
    tabCost: 'برآورد هزینه',
    tabWarnings: 'هشدارها',
    aggregateToggle: 'تجمیع',
    disaggregateToggle: 'تفکیک',
    searchParts: 'جستجو در کد یا نام قطعه...',
    allMaterials: 'همه‌ی متریال‌ها',
    colLabel: 'کد',
    colUnit: 'یونیت',
    colName: 'نام قطعه',
    colMaterial: 'متریال',
    colThickness: 'ضخامت',
    colLength: 'طول برش',
    colWidth: 'عرض برش',
    colQty: 'تعداد',
    colGrain: 'الیاف',
    colEdges: 'لبه‌چسب',
    colNote: 'توضیح',
    totalParts: 'تعداد کل قطعات',
    totalArea: 'مساحت خالص',
    unitSheetBtn: 'برگ مونتاژ یونیت',
    printPdf: 'چاپ / PDF',
    explodedView: 'نمای انفجاری',
    doorsToggle: 'باز کردن درب‌ها',
    resetCamera: 'بازنشانی دوربین',
    camPersp: 'پرسپکتیو',
    camFront: 'روبه‌رو',
    camTop: 'بالا',
    camCorner: 'کنج',
    wallsTransparent: 'دیوار نیمه‌شفاف',
    close: 'بستن',
    save: 'ذخیره',
    cancel: 'انصراف',
    cloneProfile: 'کپی و ویرایش',
    importJson: 'ورود JSON',
    exportJson: 'خروج JSON',
    diffTitle: 'تفاوت با پروفایل پایه',
    noDiff: 'هیچ تفاوتی با پروفایل پایه وجود ندارد.',
    unverifiedBadge: 'مقادیر پیش‌فرض نیازمند تأیید کارگاه',
    exportCsv: 'دانلود CSV (اکسل/برش)',
    exportXlsx: 'دانلود XLSX (اکسل)',
    exportSvg: 'دانلود SVG',
    exportProjectFile: 'ذخیره فایل پروژه (.onicab)',
    persianDigits: 'اعداد فارسی',
    currencyToman: 'تومان',
    currencyRial: 'ریال',
    catBase: 'زمینی',
    catWall: 'دیواری',
    catTall: 'ایستاده',
    catWardrobe: 'کمد',
    noWarnings: 'هیچ هشدار یا خطایی وجود ندارد.',
    utilization: 'بهره‌وری برش',
    sheetCount: 'تعداد ورق',
    kerfLabel: 'خوراک اره',
    offcutsLabel: 'بقایای قابل استفاده',
    unplacedLabel: 'قطعات خارج از ابعاد ورق',
    wasteSheet: 'ضریب ضایعات ورق (%)',
    wasteEdge: 'ضریب ضایعات نوار (%)',
    laborMode: 'مبنای دستمزد',
    laborPerUnit: 'به‌ازای هر یونیت',
    laborPerMeter: 'به‌ازای متر طول',
    laborFixed: 'مقطوع پروژه',
    laborRate: 'نرخ دستمزد',
    transport: 'هزینه حمل و نصب',
    profitPercent: 'درصد سود (%)',
    discount: 'تخفیف',
    taxPercent: 'مالیات بر ارزش افزوده (%)',
    useNestingSheets: 'استفاده از تعداد ورق واقعی نقشه برش',
    grandTotal: 'جمع کل نهایی',
    subtotalMaterials: 'ورق و متریال',
    subtotalEdges: 'نوار لبه‌چسب',
    subtotalHardware: 'یراق‌آلات',
    subtotalLabor: 'دستمزد ساخت',
    subtotalDirect: 'جمع هزینه‌های مستقیم',
    profitLine: 'سود',
    discountLine: 'تخفیف',
    taxLine: 'مالیات',
    ceilingHeight: 'ارتفاع سقف (mm)',
    snapGrid: 'گام شبکه (mm)',
  },
  en: {
    appName: 'oniCabinet',
    project: 'Project',
    newProject: 'New Project',
    openProject: 'Open File',
    saveProject: 'Save .onicab',
    undo: 'Undo',
    redo: 'Redo',
    modePlan: '2D Plan',
    mode3D: '3D View',
    modeElevation: 'Elevation',
    profiles: 'Construction Profile',
    materials: 'Materials & Prices',
    export: 'Export',
    shortcuts: 'Shortcuts',
    lightTheme: 'Light',
    darkTheme: 'Dark',
    sidebarTree: 'Project Tree',
    sidebarLibrary: 'Unit Library',
    roomLabel: 'Room',
    wallsLabel: 'Walls',
    openingsLabel: 'Openings',
    unitsLabel: 'Units',
    addWall: 'Add Wall',
    addDoor: 'Door',
    addWindow: 'Window',
    emptyUnits: 'No units placed yet. Add a cabinet from the Unit Library tab.',
    inspectorTitle: 'Inspector',
    selectHint: 'Select a unit or wall to edit its dimensions, materials, or placement.',
    unitCode: 'Unit Code',
    unitName: 'Unit Name',
    profileLabel: 'Construction Profile',
    parameters: 'Parameters (mm)',
    materialsByRole: 'Materials by Role',
    bodyMat: 'Carcass',
    frontMat: 'Front / Doors',
    shelfMat: 'Shelves',
    backMat: 'Back Panel',
    counterMat: 'Countertop',
    position: 'Position (mm)',
    rotation: 'Rotation (deg)',
    elevation: 'Elevation Y (mm)',
    duplicate: 'Duplicate',
    delete: 'Delete',
    deltaTitle: 'Cut-list delta from last edit',
    deltaAdded: 'added',
    deltaRemoved: 'removed',
    deltaChanged: 'resized',
    tabCutlist: 'Cut List',
    tabHardware: 'Hardware & Edge',
    tabNesting: 'Nesting',
    tabCost: 'Cost',
    tabWarnings: 'Warnings',
    aggregateToggle: 'Grouped',
    disaggregateToggle: 'Single',
    searchParts: 'Search part code or name...',
    allMaterials: 'All materials',
    colLabel: 'Code',
    colUnit: 'Unit',
    colName: 'Part Name',
    colMaterial: 'Material',
    colThickness: 'Thick.',
    colLength: 'Cut L',
    colWidth: 'Cut W',
    colQty: 'Qty',
    colGrain: 'Grain',
    colEdges: 'Edges',
    colNote: 'Note',
    totalParts: 'Total parts',
    totalArea: 'Net area',
    unitSheetBtn: 'Unit Assembly Sheet',
    printPdf: 'Print / PDF',
    explodedView: 'Exploded View',
    doorsToggle: 'Open Fronts',
    resetCamera: 'Reset Camera',
    camPersp: 'Persp',
    camFront: 'Front',
    camTop: 'Top',
    camCorner: 'Corner',
    wallsTransparent: 'Ghost Walls',
    close: 'Close',
    save: 'Save',
    cancel: 'Cancel',
    cloneProfile: 'Clone & Edit',
    importJson: 'Import JSON',
    exportJson: 'Export JSON',
    diffTitle: 'Diff vs Base Profile',
    noDiff: 'No differences from base profile.',
    unverifiedBadge: 'Defaults pending workshop verification',
    exportCsv: 'Download CSV',
    exportXlsx: 'Download XLSX',
    exportSvg: 'Download SVG',
    exportProjectFile: 'Save Project (.onicab)',
    persianDigits: 'Persian Digits',
    currencyToman: 'Toman',
    currencyRial: 'Rial',
    catBase: 'Base',
    catWall: 'Wall',
    catTall: 'Tall',
    catWardrobe: 'Wardrobe',
    noWarnings: 'No warnings or errors.',
    utilization: 'Yield',
    sheetCount: 'Sheets',
    kerfLabel: 'Kerf',
    offcutsLabel: 'Reusable Offcuts',
    unplacedLabel: 'Oversized Parts',
    wasteSheet: 'Sheet waste (%)',
    wasteEdge: 'Edge waste (%)',
    laborMode: 'Labor basis',
    laborPerUnit: 'Per unit',
    laborPerMeter: 'Per linear meter',
    laborFixed: 'Fixed total',
    laborRate: 'Labor rate',
    transport: 'Transport & install',
    profitPercent: 'Profit (%)',
    discount: 'Discount',
    taxPercent: 'Tax (%)',
    useNestingSheets: 'Use actual nesting sheet counts',
    grandTotal: 'Grand Total',
    subtotalMaterials: 'Sheet Materials',
    subtotalEdges: 'Edge Banding',
    subtotalHardware: 'Hardware',
    subtotalLabor: 'Labor',
    subtotalDirect: 'Direct Subtotal',
    profitLine: 'Profit',
    discountLine: 'Discount',
    taxLine: 'Tax',
    ceilingHeight: 'Ceiling Height (mm)',
    snapGrid: 'Snap Grid (mm)',
  },
};
