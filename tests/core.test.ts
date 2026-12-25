import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBrandTierToCatalog,
  applyBulkEditToProject,
  applyMaterialThemeToProject,
  buildProjectBundle,
  buildPurchaseOrder,
  buildPurchaseOrderCsv,
  buildPurchaseOrderWorkbookData,
  calculateCost,
  calculateLinearMeters,
  createStarterProject,
  detectActiveBrandTier,
  generate,
  generatePanelMachining,
  HARDWARE_BRAND_TIERS,
  MATERIAL_THEME_PRESETS,
  parseProjectImportPayload,
  ProjectSchema,
  summarizeEdgeBands,
  summarizeHardware,
} from '../src/core/index.ts';

function getCatalogs(proj: ReturnType<typeof createStarterProject>) {
  return {
    materials: proj.materials,
    edgeBands: proj.edgeBands,
    hardwareCatalog: proj.hardwareCatalog,
  };
}

describe('oniCabinet Core Manufacturing & Geometry', () => {
  it('includes 18mm MDF and 5mm HDF default materials and flags thickness mismatches', () => {
    const proj = createStarterProject('kitchen-l');
    assert.ok(proj.materials.some((m) => m.thickness === 18), 'Expected 18mm default material');
    assert.ok(proj.materials.some((m) => m.thickness === 5), 'Expected 5mm default back material');

    const pl = proj.rooms[0].placements[0];
    const tpl = proj.templates.find((t) => t.id === pl.unit.templateId)!;
    const baseProf = proj.profiles[0];
    const prof18 = {
      ...baseProf,
      thickness: { ...baseProf.thickness, body: 18, back: 5, shelf: 18, drawerBox: 18 },
    };
    const mat16 = proj.materials.find((m) => m.thickness === 16)!;
    const mismatchUnit = {
      ...pl.unit,
      profileId: prof18.id,
      materialMap: { ...pl.unit.materialMap, body: mat16.id },
    };

    const res = generate(mismatchUnit, tpl, prof18, getCatalogs(proj));
    assert.ok(
      res.warnings.some((w) => w.code === 'THICKNESS_MISMATCH'),
      'Expected THICKNESS_MISMATCH warning when 18mm profile uses 16mm material'
    );
  });

  it('invalidates generate cache when catalog material sheet dims change', () => {
    const proj = createStarterProject('kitchen-l');
    const pl = proj.rooms[0].placements[0];
    const tpl = proj.templates.find((t) => t.id === pl.unit.templateId)!;
    const prof = proj.profiles.find((p) => p.id === pl.unit.profileId) ?? proj.profiles[0];

    const first = generate(pl.unit, tpl, prof, getCatalogs(proj));
    const shrunkMaterials = proj.materials.map((m) => ({
      ...m,
      sheetLength: 200,
      sheetWidth: 200,
    }));
    const second = generate(pl.unit, tpl, prof, {
      ...getCatalogs(proj),
      materials: shrunkMaterials,
    });
    assert.ok(
      second.warnings.some((w) => w.code === 'SHEET_OVERFLOW') &&
        !first.warnings.some((w) => w.code === 'SHEET_OVERFLOW'),
      'Cache should invalidate when material sheet dimensions shrink'
    );
  });

  it('keeps base-island back panel clear of side panels and warns on wide countertops', () => {
    const proj = createStarterProject('kitchen-l');
    const tpl = proj.templates.find((t) => t.id === 'base-island')!;
    const prof = proj.profiles[0];
    const t = prof.thickness.body;
    const unit = {
      id: 'u-isl-test',
      code: 'ISL1',
      name: 'Island Test',
      templateId: tpl.id,
      profileId: prof.id,
      params: { width: 1200, depth: 900, height: 870, plinth: 100 },
      materialMap: {},
    };
    const res = generate(unit, tpl, prof, getCatalogs(proj));
    const backDecor = res.parts.find((p) => p.name === 'پنل نمای پشت جزیره')!;
    assert.ok(backDecor, 'Expected base-island back decor panel');
    assert.equal(
      backDecor.finished.length,
      1200 - 2 * t,
      'backDecor width must fit between both side panels'
    );
    assert.equal(backDecor.mesh.pos[0], t, 'backDecor X must start after left side');
    assert.ok(
      res.warnings.some((w) => w.code === 'COUNTERTOP_OVERWIDTH'),
      'Expected COUNTERTOP_OVERWIDTH warning for 900mm deep island'
    );
  });

  it('keeps base-corner-l bottom clear and includes second back panel', () => {
    const proj = createStarterProject('kitchen-l');
    const tpl = proj.templates.find((t) => t.id === 'base-corner-l')!;
    const prof = proj.profiles[0];
    const t = prof.thickness.body;
    const unit = {
      id: 'u-cor-test',
      code: 'C1',
      name: 'Corner Test',
      templateId: tpl.id,
      profileId: prof.id,
      params: { width: 900, depth: 900, height: 870, plinth: 100 },
      materialMap: {},
    };
    const res = generate(unit, tpl, prof, getCatalogs(proj));
    assert.ok(res.parts.some((p) => p.name === 'پشت‌بند ضلع راست'), 'Expected second back panel');
    const bottom = res.parts.find((p) => p.name === 'کف کنج')!;
    assert.ok(
      bottom.finished.width <= 900 - t,
      'Corner bottom depth must clear right/back panels'
    );
  });

  it('splits wardrobe-sliding back panels so they do not overflow default sheet width', () => {
    const proj = createStarterProject('wardrobe-wall');
    const tpl = proj.templates.find((t) => t.id === 'wardrobe-sliding')!;
    const prof = proj.profiles[0];
    const unit = {
      id: 'u-sw-test',
      code: 'SW1',
      name: 'Sliding Wardrobe Test',
      templateId: tpl.id,
      profileId: prof.id,
      params: { width: 2200, depth: 600, height: 2400, plinth: 100 },
      materialMap: {},
    };
    const res = generate(unit, tpl, prof, getCatalogs(proj));
    assert.ok(res.parts.some((p) => p.name === 'پشت‌بند چپ'), 'Expected left split back panel');
    assert.ok(res.parts.some((p) => p.name === 'پشت‌بند راست'), 'Expected right split back panel');
    assert.ok(
      !res.warnings.some((w) => w.code === 'SHEET_OVERFLOW'),
      'Split wardrobe backs should not overflow default sheet'
    );
  });
});

describe('oniCabinet Drilling & Machining Rules', () => {
  it('mirrors side panel drilling, emits distinct drawer slide rows, avoids bogus confirmat dowels, and adds rebate groove', () => {
    const proj = createStarterProject('kitchen-l');
    const tpl = proj.templates.find((t) => t.id === 'base-drawers')!;
    const baseProf = proj.profiles[0];
    const prof = {
      ...baseProf,
      joinery: { ...baseProf.joinery, type: 'confirmat' as const },
      backMode: 'rebate' as const,
    };
    const unit = {
      id: 'u-dr-test',
      code: 'DR1',
      name: 'Drawer Test',
      templateId: tpl.id,
      profileId: prof.id,
      params: { width: 600, depth: 560, height: 870, plinth: 100, drawers: 3 },
      materialMap: {},
    };
    const res = generate(unit, tpl, prof, getCatalogs(proj));
    const ops = generatePanelMachining(res.parts, prof, new Map([[unit.id, prof]]));

    const sides = ops.filter((m) => m.role === 'side');
    assert.ok(sides.length >= 2, 'Expected at least left and right side panels');
    const leftSide = sides.find((s) => s.name === 'sideL' || s.name.toLowerCase().includes('left')) ?? sides[0];
    const rightSide = sides.find((s) => s.partId !== leftSide.partId)!;

    assert.ok(leftSide.holes.length > 0 && rightSide.holes.length > 0, 'Both sides should have holes');
    const leftXs = new Set(leftSide.holes.map((h) => Math.round(h.x)));
    const rightXs = new Set(rightSide.holes.map((h) => Math.round(h.x)));
    const maxW = Math.round(leftSide.width);
    assert.ok(
      [...leftXs].some((x) => rightXs.has(maxW - x)),
      'Right side holes should be mirrored across panel width'
    );

    const slideYs = new Set(
      leftSide.holes.filter((h) => h.kind === 'slide-pilot').map((h) => Math.round(h.y))
    );
    assert.equal(slideYs.size, 3, 'Expected 3 distinct slide-pilot Y rows for 3 drawers');

    const allDowelHoles = ops.flatMap((m) => m.holes.filter((h) => h.kind === 'dowel'));
    assert.equal(allDowelHoles.length, 0, 'Confirmat joinery should not emit bogus dowel holes');

    assert.ok(leftSide.grooves.length > 0, 'Expected rebate groove on side panel when backMode=rebate');
  });
});

describe('oniCabinet Brand Tiers, Themes, PO & Bundle', () => {
  it('orders hardware brand tier totals and preserves tier in ProjectSchema', () => {
    const proj = createStarterProject('kitchen-l');
    const room = proj.rooms[0];
    const hwLines = room.placements.flatMap((pl) => {
      const tpl = proj.templates.find((t) => t.id === pl.unit.templateId)!;
      const prof = proj.profiles[0];
      return generate(pl.unit, tpl, prof, getCatalogs(proj)).hardware;
    });

    const totals = HARDWARE_BRAND_TIERS.map((tier) => {
      const rows = summarizeHardware(hwLines, proj.hardwareCatalog, tier.prices);
      return rows.reduce((s, r) => s + r.qty * r.price, 0);
    });
    assert.ok(totals[0] < totals[1] && totals[1] < totals[2], 'Expected economy < mid < premium totals');

    const premiumCatalog = applyBrandTierToCatalog(proj.hardwareCatalog, 'premium-blum');
    const updated = {
      ...proj,
      hardwareBrandTier: 'premium-blum' as const,
      hardwareCatalog: premiumCatalog,
      priceList: { ...proj.priceList, hardware: { ...HARDWARE_BRAND_TIERS[2].prices } },
    };
    const parsed = ProjectSchema.parse(JSON.parse(JSON.stringify(updated)));
    assert.equal(parsed.hardwareBrandTier, 'premium-blum');
    assert.equal(detectActiveBrandTier(parsed.hardwareCatalog), 'premium-blum');
  });

  it('applies material themes and bulk edits only within targeted room/group', () => {
    const proj = createStarterProject('kitchen-l');
    const theme = MATERIAL_THEME_PRESETS[0];
    const { project: themed } = applyMaterialThemeToProject(proj, theme.id, {
      scope: 'room',
      roomId: proj.rooms[0].id,
    });
    assert.ok(themed.materials.length >= proj.materials.length);

    const { project: bulk } = applyBulkEditToProject(
      themed,
      { depth: 340 },
      { scope: 'room', roomId: proj.rooms[0].id, group: 'wall' }
    );
    const walls = bulk.rooms[0].placements.filter((p) => p.unit.templateId.startsWith('wall-'));
    assert.ok(walls.every((w) => w.unit.params.depth === 340), 'Expected targeted wall units updated to 340mm');
  });

  it('builds supplier purchase orders without profit leak and round-trips complete bundles', () => {
    const proj = createStarterProject('kitchen-l');
    const room = proj.rooms[0];
    const parts: ReturnType<typeof generate>['parts'] = [];
    const hw: ReturnType<typeof generate>['hardware'] = [];
    for (const pl of room.placements) {
      const tpl = proj.templates.find((t) => t.id === pl.unit.templateId)!;
      const prof = proj.profiles.find((p) => p.id === pl.unit.profileId) ?? proj.profiles[0];
      const g = generate(pl.unit, tpl, prof, getCatalogs(proj));
      parts.push(...g.parts);
      hw.push(...g.hardware);
    }
    const edgeSummary = summarizeEdgeBands(parts, proj.edgeBands, proj.priceList.costing.edgeWastePercent, proj.priceList.edgeBands);
    const hwSummary = summarizeHardware(hw, proj.hardwareCatalog, proj.priceList.hardware);
    const lm = calculateLinearMeters(room, proj.templates);
    const cost = calculateCost(parts, proj.materials, edgeSummary, hwSummary, proj.priceList, room.placements.length, lm);

    const po = buildPurchaseOrder({ project: proj, cost, edgeSummary, hardwareSummary: hwSummary });
    assert.equal(po.grandTotal, po.sheetsTotal + po.edgeBandsTotal + po.hardwareTotal);
    assert.ok(po.grandTotal <= cost.grandTotal, 'PO total must not include internal profit/labor markup');

    const csv = buildPurchaseOrderCsv(po);
    assert.ok(csv.startsWith('\uFEFF'), 'PO CSV must begin with UTF-8 BOM for Persian Excel');

    const wb = buildPurchaseOrderWorkbookData(po);
    assert.ok(wb.summaryRows.length > 5 && wb.sheetOrderRows.length >= 2);

    const bundle = buildProjectBundle({
      project: proj,
      customUnits: [{ id: 'cu-1', name: 'Custom' }],
      offcuts: [{ id: 'off-1', materialId: proj.materials[0].id, length: 800, width: 400, thickness: 16 }],
      historySnapshots: [{ id: 's1', label: 'v1', project: proj }],
      renderSnapshots: ['data:image/png;base64,abc', 'javascript:unsafe'],
    });
    const parsedBundle = parseProjectImportPayload(JSON.parse(JSON.stringify(bundle)));
    assert.equal(parsedBundle.isBundle, true);
    assert.equal(parsedBundle.renderSnapshots.length, 1, 'Unsafe image URLs must be stripped');
    assert.equal(parsedBundle.offcuts.length, 1);

    const parsedLegacy = parseProjectImportPayload(JSON.parse(JSON.stringify(proj)));
    assert.equal(parsedLegacy.isBundle, false);
    assert.equal(parsedLegacy.project.id, proj.id);
  });
});
