import type { ConstructionProfile, HardwareLine, Part, Placement, UnitTemplate } from '../model/types';

export interface AssemblyStep {
  step: number;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  activeRoles: Part['role'][];
  partIds: string[];
  fasteners: string[];
  explodeFactor: number;
}

export interface UnitAssemblyManual {
  placementId: string;
  unitCode: string;
  unitName: string;
  width: number;
  height: number;
  depth: number;
  backMode: ConstructionProfile['backPanel']['mode'];
  steps: AssemblyStep[];
}

export function buildUnitAssemblyManual(
  pl: Placement,
  tpl: UnitTemplate | undefined,
  profile: ConstructionProfile,
  parts: Part[],
  hardware: HardwareLine[]
): UnitAssemblyManual {
  const width = typeof pl.unit.params.width === 'number' ? pl.unit.params.width : 600;
  const height = typeof pl.unit.params.height === 'number' ? pl.unit.params.height : 870;
  const depth = typeof pl.unit.params.depth === 'number' ? pl.unit.params.depth : 560;
  const hwCount = (id: string) => hardware.filter((h) => h.itemId === id).reduce((s, h) => s + h.qty, 0);

  const stages: Array<{
    titleFa: string;
    titleEn: string;
    descFa: string;
    descEn: string;
    roles: Part['role'][];
    explode: number;
    fasteners: () => string[];
  }> = [
    {
      titleFa: 'آماده‌سازی بدنه، کف و پایه‌ها',
      titleEn: 'Prepare Sides, Bottom & Legs',
      descFa: 'صفحات چپ، راست و کف را بر اساس نوار لبه‌چسب جلو مرتب کرده و پایه‌ها یا سوراخ‌های اتصال را نصب کنید.',
      descEn: 'Orient left, right, and bottom panels with banded front edges facing forward and install legs or joinery.',
      roles: ['side', 'bottom', 'plinth'],
      explode: 0.75,
      fasteners: () => {
        const legs = hwCount('hw-leg');
        const cnf = Math.min(8, hwCount('hw-confirmat'));
        return [legs > 0 ? `${legs}× پایه تنظیمی` : '', cnf > 0 ? `${cnf}× پیچ اتصال` : ''].filter(Boolean);
      },
    },
    {
      titleFa: 'نصب قیدهای بالایی و سقف',
      titleEn: 'Attach Top Panel or Stretcher Rails',
      descFa: 'قید جلو و پشت (یا سقف کامل در یونیت دیواری/ایستاده) را گونیا ببندید و قطرها را کنترل کنید.',
      descEn: 'Fasten top panel or front/rear stretcher rails and check squareness across diagonals.',
      roles: ['top', 'rail'],
      explode: 0.55,
      fasteners: () => [`${Math.max(4, Math.round(hwCount('hw-confirmat') * 0.4))}× ${profile.joinery.type}`],
    },
    {
      titleFa: 'جاگذاری پشت‌بند',
      titleEn: 'Install Back Panel',
      descFa:
        profile.backPanel.mode === 'groove'
          ? `پشت‌بند ${profile.thickness.back}mm را داخل شیار ${profile.backPanel.grooveDepth}mm در فاصله ${profile.backPanel.grooveOffset}mm از پشت بلغزانید.`
          : profile.backPanel.mode === 'rebate'
            ? `پشت‌بند را در لبه فارسی/دوبل شده پشت قرار داده و با منگنه یا پیچ ریز مهار کنید.`
            : 'پشت‌بند را روی لبه عقبی یونیت تراز و میخ/پیچ کنید.',
      descEn: `Mount ${profile.thickness.back}mm back panel using ${profile.backPanel.mode} method and re-check squareness.`,
      roles: ['back'],
      explode: 0.8,
      fasteners: () => [profile.backPanel.mode === 'groove' ? 'شیار CNC' : 'منگنه/پیچ پشت‌بند'],
    },
    {
      titleFa: 'دیوایدر و طبقات داخلی',
      titleEn: 'Insert Dividers & Shelves',
      descFa: 'دیوایدرهای ثابت را ببندید و میخک طبقات را در سوراخ‌های سیستم 32 میلی‌متری قرار دهید.',
      descEn: 'Secure vertical dividers and insert shelf pins into the 32mm vertical rows.',
      roles: ['divider', 'shelf'],
      explode: 0.45,
      fasteners: () => {
        const pins = hwCount('hw-shelf-pin');
        return pins > 0 ? [`${pins}× میخک طبقه`] : [];
      },
    },
    {
      titleFa: 'مونتاژ کشوها و ریل‌ها',
      titleEn: 'Assemble Drawer Boxes & Slides',
      descFa: 'ریل‌های ساچمه‌ای را هم‌تراز در عمق 37mm از لبه جلو ببندید و باکس کشوها را مونتاژ کنید.',
      descEn: 'Mount drawer slides starting at 37mm front setback, assemble drawer boxes, and test glide.',
      roles: ['drawerBox', 'drawerFront'],
      explode: 0.65,
      fasteners: () => {
        const rails = hwCount('hw-rail');
        return rails > 0 ? [`${rails} جفت ریل`] : [];
      },
    },
    {
      titleFa: 'نصب درب‌ها، لولاها و دستگیره',
      titleEn: 'Hang Doors, Hinges & Handles',
      descFa: 'کاسه لولا Ø35mm را روی درب ببندید، پایه لولا را روی بدنه پیچ کنید و درزها را با پیچ رگلاژ تنظیم نمایید.',
      descEn: 'Press Ø35mm hinge cups, clip doors onto mounting plates, and adjust uniform reveal gaps.',
      roles: ['door', 'other'],
      explode: 0.6,
      fasteners: () => {
        const h = hwCount('hw-hinge');
        const hd = hwCount('hw-handle');
        return [h > 0 ? `${h}× لولا آرام‌بند` : '', hd > 0 ? `${hd}× دستگیره` : ''].filter(Boolean);
      },
    },
    {
      titleFa: 'نصب صفحه روکابینتی و آب‌بندی',
      titleEn: 'Fit Countertop & Seal Cutouts',
      descFa: 'صفحه را روی قیدهای بالایی پیچ کنید و در صورت وجود سینک یا گاز، لبه‌های برش‌خورده را با چسب آکواریوم آب‌بندی نمایید.',
      descEn: 'Fasten countertop from underneath the stretcher rails and silicone-seal any sink or hob cutout edges.',
      roles: ['countertop'],
      explode: 0.5,
      fasteners: () => (tpl?.hasCountertop ? ['4× پیچ زیرقید', 'چسب سیلیکون آب‌بندی'] : []),
    },
  ];

  const steps: AssemblyStep[] = [];
  for (const st of stages) {
    const matched = parts.filter((p) => st.roles.includes(p.role));
    if (matched.length === 0) continue;
    steps.push({
      step: steps.length + 1,
      titleFa: st.titleFa,
      titleEn: st.titleEn,
      descriptionFa: st.descFa,
      descriptionEn: st.descEn,
      activeRoles: st.roles,
      partIds: matched.map((m) => m.id),
      fasteners: st.fasteners(),
      explodeFactor: st.explode,
    });
  }

  return {
    placementId: pl.id,
    unitCode: pl.unit.code,
    unitName: pl.unit.name,
    width,
    height,
    depth,
    backMode: profile.backPanel.mode,
    steps,
  };
}
