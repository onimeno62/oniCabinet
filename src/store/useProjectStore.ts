import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  aggregateParts,
  analyzeRoomErgonomics,
  applyBrandTierToCatalog,
  applyBulkEditToProject,
  applyMaterialThemeToProject,
  calculateCost,
  calculateLinearMeters,
  compileSlotUnitToTemplate,
  computeMergedCountertops,
  createRoomFromPreset,
  createStarterProject,
  DEFAULT_HARDWARE,
  DEFAULT_PROFILES,
  DEFAULT_TEMPLATES,
  detectRoomOverlaps,
  generate,
  generatePanelMachining,
  getPlacementBounds,
  OBSTACLE_META,
  runGuillotineNesting,
  summarizeEdgeBands,
  summarizeHardware,
  UTILITY_META,
  type ApplyThemeOptions,
  type BulkEditOptions,
  type BulkEditPatch,
  type ConstructionProfile,
  type CostingSettings,
  type CustomSlotUnitDef,
  type DoorProfileStyle,
  type EdgeBand,
  type HardwareBrandTierId,
  type HardwareItem,
  type HardwareLine,
  type Material,
  type NestingStrategy,
  type Obstacle,
  type ObstacleKind,
  type Opening,
  type Part,
  type PartOverride,
  type Placement,
  type ProductionStage,
  type Project,
  type ReusableOffcut,
  type Room,
  type ShopProfile,
  type StarterProjectKind,
  type UnitTemplate,
  type UtilityKind,
  type UtilityPoint,
  type Wall,
  type Warning,
} from '../core';

const LEGACY_STORAGE_KEY = 'onicabinet_project_v1';
const PROJECTS_INDEX_KEY = 'onicabinet_projects_index_v1';
const PROJECT_DATA_PREFIX = 'onicabinet_project_data_';
const CUSTOM_UNITS_KEY = 'onicabinet_custom_units_v1';
const SNAPSHOTS_PREFIX = 'onicabinet_snapshots_v1_';
const OFFCUTS_KEY = 'onicabinet_offcuts_v1';
const ACTIVE_PROJECT_KEY = 'onicabinet_active_project_id_v1';
const MAX_HISTORY = 40;

export interface SavedOffcut extends ReusableOffcut {
  savedAt: string;
  sourceProjectId?: string;
  confirmedCut?: boolean;
}

export type ReportScope = 'room' | 'project';

export interface RoomBreakdownRow {
  roomId: string;
  roomName: string;
  unitCount: number;
  partsCount: number;
  linearMeters: number;
  estimatedCost: number;
}

export interface ProjectIndexEntry {
  id: string;
  name: string;
  client: string;
  updatedAt: string;
  unitCount: number;
  roomCount?: number;
}

export interface SnapshotSummary {
  grandTotal: number;
  linearMeters: number;
  sheetCount: number;
  edgeMeters: number;
  hardwareCount: number;
  unitCount: number;
}

export interface ProjectSnapshot {
  id: string;
  label: string;
  createdAt: string;
  project: Project;
  summary: SnapshotSummary;
}

function safeReadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function loadSavedOffcuts(): SavedOffcut[] {
  const parsed = safeReadJson<SavedOffcut[]>(OFFCUTS_KEY);
  return Array.isArray(parsed) ? parsed : [];
}

function loadCustomUnits(): CustomSlotUnitDef[] {
  const parsed = safeReadJson<CustomSlotUnitDef[]>(CUSTOM_UNITS_KEY);
  return Array.isArray(parsed) ? parsed : [];
}

function loadProjectsIndex(): ProjectIndexEntry[] {
  const parsed = safeReadJson<ProjectIndexEntry[]>(PROJECTS_INDEX_KEY);
  return Array.isArray(parsed) ? parsed : [];
}

function loadSnapshotsForProject(projectId: string): ProjectSnapshot[] {
  const parsed = safeReadJson<ProjectSnapshot[]>(`${SNAPSHOTS_PREFIX}${projectId}`);
  return Array.isArray(parsed) ? parsed : [];
}

function toIndexEntry(p: Project): ProjectIndexEntry {
  return {
    id: p.id,
    name: p.name || 'پروژه بدون نام',
    client: p.client || '',
    updatedAt: p.updatedAt || new Date().toISOString(),
    unitCount: p.rooms.reduce((sum, r) => sum + (r.placements?.length ?? 0), 0),
    roomCount: p.rooms.length,
  };
}

function mergeTemplatesAndProfiles(proj: Project, customUnits: CustomSlotUnitDef[]): Project {
  const customTemplates: UnitTemplate[] = customUnits.map((def) => compileSlotUnitToTemplate(def));
  const customIdSet = new Set(customTemplates.map((t) => t.id));
  const baseTemplates = (proj.templates ?? []).filter((t) => !customIdSet.has(t.id) && !t.id.startsWith('custom-'));
  const existingTplIds = new Set(baseTemplates.map((t) => t.id));
  const missingTpls = DEFAULT_TEMPLATES.filter((t) => !existingTplIds.has(t.id));

  const existingProfIds = new Set((proj.profiles ?? []).map((p) => p.id));
  const missingProfs = DEFAULT_PROFILES.filter((p) => !existingProfIds.has(p.id));

  const existingHwIds = new Set((proj.hardwareCatalog ?? []).map((h) => h.id));
  const missingHw = DEFAULT_HARDWARE.filter((h) => !existingHwIds.has(h.id));

  return {
    ...proj,
    templates: [...baseTemplates, ...missingTpls, ...customTemplates],
    profiles: [...(proj.profiles ?? []), ...missingProfs],
    hardwareCatalog: [...(proj.hardwareCatalog ?? []), ...missingHw],
  };
}

function sanitizeProject(proj: Project): Project {
  const seenPl = new Set<string>();
  const seenUnit = new Set<string>();
  let changed = false;

  const rooms = proj.rooms.map((r) => {
    const placements = r.placements.map((pl, idx) => {
      let nextPl = pl;
      if (!pl.id || seenPl.has(pl.id)) {
        changed = true;
        const newId = `${pl.id || 'pl'}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
        nextPl = { ...nextPl, id: newId };
      }
      seenPl.add(nextPl.id);

      if (!nextPl.unit.id || seenUnit.has(nextPl.unit.id)) {
        changed = true;
        const newUid = `${nextPl.unit.id || 'u'}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
        nextPl = { ...nextPl, unit: { ...nextPl.unit, id: newUid } };
      }
      seenUnit.add(nextPl.unit.id);
      return nextPl;
    });
    return { ...r, placements };
  });

  return changed ? { ...proj, rooms } : proj;
}

function isValidProject(p: unknown): p is Project {
  if (!p || typeof p !== 'object') return false;
  const candidate = p as Project;
  return candidate.schemaVersion === 1 && Array.isArray(candidate.rooms) && candidate.rooms.length > 0;
}

function loadBootstrapState(): {
  project: Project;
  projectsIndex: ProjectIndexEntry[];
  customUnits: CustomSlotUnitDef[];
} {
  const customUnits = loadCustomUnits();
  let index = loadProjectsIndex();
  const activeId = safeReadJson<string>(ACTIVE_PROJECT_KEY);

  // Try active project from library
  if (activeId) {
    const stored = safeReadJson<Project>(`${PROJECT_DATA_PREFIX}${activeId}`);
    if (isValidProject(stored)) {
      const normalized = sanitizeProject(mergeTemplatesAndProfiles(stored, customUnits));
      if (!index.some((e) => e.id === normalized.id)) {
        index = [toIndexEntry(normalized), ...index];
        safeWriteJson(PROJECTS_INDEX_KEY, index);
      }
      return { project: normalized, projectsIndex: index, customUnits };
    }
  }

  // Try first entry in index
  if (index.length > 0) {
    for (const entry of index) {
      const stored = safeReadJson<Project>(`${PROJECT_DATA_PREFIX}${entry.id}`);
      if (isValidProject(stored)) {
        const normalized = sanitizeProject(mergeTemplatesAndProfiles(stored, customUnits));
        safeWriteJson(ACTIVE_PROJECT_KEY, normalized.id);
        return { project: normalized, projectsIndex: index, customUnits };
      }
    }
  }

  // Migrate legacy single-project key seamlessly
  const legacy = safeReadJson<Project>(LEGACY_STORAGE_KEY);
  if (isValidProject(legacy)) {
    const normalized = sanitizeProject(mergeTemplatesAndProfiles(legacy, customUnits));
    const migratedIndex = [toIndexEntry(normalized)];
    safeWriteJson(`${PROJECT_DATA_PREFIX}${normalized.id}`, normalized);
    safeWriteJson(PROJECTS_INDEX_KEY, migratedIndex);
    safeWriteJson(ACTIVE_PROJECT_KEY, normalized.id);
    return { project: normalized, projectsIndex: migratedIndex, customUnits };
  }

  // Fresh starter project
  const starter = sanitizeProject(mergeTemplatesAndProfiles(createStarterProject('kitchen-l'), customUnits));
  const freshIndex = [toIndexEntry(starter)];
  safeWriteJson(`${PROJECT_DATA_PREFIX}${starter.id}`, starter);
  safeWriteJson(PROJECTS_INDEX_KEY, freshIndex);
  safeWriteJson(ACTIVE_PROJECT_KEY, starter.id);
  return { project: starter, projectsIndex: freshIndex, customUnits };
}

export interface PartDelta {
  added: number;
  removed: number;
  changed: number;
  timestamp: number;
}

export type Selection =
  | { kind: 'unit'; id: string }
  | { kind: 'wall'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'obstacle'; id: string }
  | { kind: 'utility'; id: string }
  | { kind: 'room' }
  | null;

function nextUnitCode(prefix: string, placements: Placement[]): string {
  let maxNum = 0;
  const re = new RegExp(`^${prefix}(\\d+)$`);
  for (const p of placements) {
    const m = re.exec(p.unit.code);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `${prefix}${String(maxNum + 1).padStart(2, '0')}`;
}

export function useProjectStore() {
  const bootstrapRef = useRef<ReturnType<typeof loadBootstrapState> | null>(null);
  if (!bootstrapRef.current) {
    bootstrapRef.current = loadBootstrapState();
  }

  const [project, setProject] = useState<Project>(bootstrapRef.current.project);
  const [projectsIndex, setProjectsIndex] = useState<ProjectIndexEntry[]>(bootstrapRef.current.projectsIndex);
  const [customUnits, setCustomUnits] = useState<CustomSlotUnitDef[]>(bootstrapRef.current.customUnits);
  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>(() =>
    loadSnapshotsForProject(bootstrapRef.current!.project.id)
  );
  const [past, setPast] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [lastDelta, setLastDelta] = useState<PartDelta | null>(null);
  const [nestingStrategy, setNestingStrategy] = useState<NestingStrategy>('balanced');
  const [savedOffcuts, setSavedOffcuts] = useState<SavedOffcut[]>(loadSavedOffcuts);
  const [useSavedOffcuts, setUseSavedOffcuts] = useState(true);
  const [activeRoomId, setActiveRoomId] = useState<string>(
    () => bootstrapRef.current!.project.rooms[0]?.id ?? ''
  );
  const [reportScope, setReportScope] = useState<ReportScope>('room');
  const [storageError, setStorageError] = useState<string | null>(null);
  const [importWarning, setImportWarning] = useState<string | null>(null);
  const prevPartSigRef = useRef<Map<string, string>>(new Map());

  // Persist active project to library storage + legacy key (debounced)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const ok1 = safeWriteJson(`${PROJECT_DATA_PREFIX}${project.id}`, project);
      const ok2 = safeWriteJson(LEGACY_STORAGE_KEY, project);
      const ok3 = safeWriteJson(ACTIVE_PROJECT_KEY, project.id);
      if (!ok1 || !ok2 || !ok3) {
        setStorageError(
          'حافظه مرورگر پر شده یا اجازه ذخیره‌سازی ندارد؛ تغییرات شما ذخیره خودکار نشد! لطفاً بلافاصله خروجی فایل .onicab بگیرید.'
        );
      } else {
        setStorageError(null);
      }

      setProjectsIndex((prev) => {
        const entry = toIndexEntry(project);
        const exists = prev.some((e) => e.id === project.id);
        const next = exists ? prev.map((e) => (e.id === project.id ? entry : e)) : [entry, ...prev];
        safeWriteJson(PROJECTS_INDEX_KEY, next);
        return next;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [project]);

  useEffect(() => {
    if (!safeWriteJson(OFFCUTS_KEY, savedOffcuts)) {
      setStorageError('ذخیره انبار تیکه‌ورق با خطا مواجه شد (حافظه مرورگر پر است).');
    }
  }, [savedOffcuts]);

  useEffect(() => {
    if (!safeWriteJson(CUSTOM_UNITS_KEY, customUnits)) {
      setStorageError('ذخیره یونیت‌های سفارشی با خطا مواجه شد (حافظه مرورگر پر است).');
    }
  }, [customUnits]);

  // Keep snapshots loaded in sync with active project id
  useEffect(() => {
    setSnapshots(loadSnapshotsForProject(project.id));
  }, [project.id]);

  const commit = useCallback(
    (updater: (prev: Project) => Project, recordHistory = true) => {
      setProject((prev) => {
        const next = { ...updater(prev), updatedAt: new Date().toISOString() };
        if (recordHistory) {
          setPast((p) => (p.length >= MAX_HISTORY ? [...p.slice(1), prev] : [...p, prev]));
          setFuture([]);
        }
        return next;
      });
    },
    []
  );

  // Batch drag commits: capture snapshot once at drag start
  const dragBaseRef = useRef<Project | null>(null);
  const beginDrag = useCallback(() => {
    dragBaseRef.current = project;
  }, [project]);
  const endDrag = useCallback(() => {
    if (dragBaseRef.current) {
      const base = dragBaseRef.current;
      dragBaseRef.current = null;
      setPast((p) => (p.length >= MAX_HISTORY ? [...p.slice(1), base] : [...p, base]));
      setFuture([]);
    }
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setFuture((f) => [project, ...f.slice(0, MAX_HISTORY - 1)]);
      setProject(previous);
      return p.slice(0, -1);
    });
  }, [project]);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), project]);
      setProject(next);
      return f.slice(1);
    });
  }, [project]);

  const room = project.rooms.find((r) => r.id === activeRoomId) ?? project.rooms[0];
  const currentRoomId = room.id;

  // Derived pure generation output (active room visuals + scoped room/project production tables)
  const derived = useMemo(() => {
    const catalogs = {
      materials: project.materials,
      edgeBands: project.edgeBands,
      hardwareCatalog: project.hardwareCatalog,
    };
    const tplMap = new Map(project.templates.map((t) => [t.id, t]));
    const profMap = new Map(project.profiles.map((p) => [p.id, p]));
    const defaultProfile = project.profiles[0];

    const scopeRooms = reportScope === 'project' ? project.rooms : [room];
    const allParts: Part[] = [];
    const allHardware: HardwareLine[] = [];
    const allWarnings: Warning[] = [];
    const partsByPlacement = new Map<string, Part[]>();
    const hardwareByPlacement = new Map<string, HardwareLine[]>();
    const profilesByUnit = new Map<string, ConstructionProfile>();
    const unitToRoomId = new Map<string, string>();
    const roomBreakdown: RoomBreakdownRow[] = [];

    let totalLinearMeters = 0;
    let totalUnitCount = 0;

    // Generate every room so roomBreakdown and cross-room selection stay accurate
    for (const r of project.rooms) {
      const rParts: Part[] = [];
      const rHw: HardwareLine[] = [];
      const rWarnings: Warning[] = [];

      for (const pl of r.placements) {
        unitToRoomId.set(pl.unit.id, r.id);
        const tpl = tplMap.get(pl.unit.templateId);
        const prof = profMap.get(pl.unit.profileId) ?? defaultProfile;
        if (!tpl || !prof) {
          if (!tpl) {
            rWarnings.push({
              id: `${pl.id}-missing-tpl`,
              severity: 'error',
              code: 'MISSING_TEMPLATE',
              unitId: pl.unit.id,
              unitCode: pl.unit.code,
              message: {
                fa: `قالب یونیت «${pl.unit.code}» (${pl.unit.templateId}) یافت نشد — این یونیت در لیست برش محاسبه نشده است.`,
                en: `Template "${pl.unit.templateId}" for unit ${pl.unit.code} is missing.`,
              },
            });
          }
          continue;
        }
        profilesByUnit.set(pl.unit.id, prof);

        const res = generate(pl.unit, tpl, prof, catalogs);
        rParts.push(...res.parts);
        rHw.push(...res.hardware);
        rWarnings.push(...res.warnings);
        partsByPlacement.set(pl.id, res.parts);
        hardwareByPlacement.set(pl.id, res.hardware);
      }

      const rLm = calculateLinearMeters(r, project.templates);
      const rEdge = summarizeEdgeBands(
        rParts,
        project.edgeBands,
        project.priceList.costing.edgeWastePercent,
        project.priceList.edgeBands
      );
      const rHwSum = summarizeHardware(rHw, project.hardwareCatalog, project.priceList.hardware);
      const rCost = calculateCost(
        rParts,
        project.materials,
        rEdge,
        rHwSum,
        project.priceList,
        r.placements.length,
        rLm
      );

      roomBreakdown.push({
        roomId: r.id,
        roomName: r.name,
        unitCount: r.placements.length,
        partsCount: rParts.reduce((s, p) => s + p.qty, 0),
        linearMeters: rLm,
        estimatedCost: Math.round(rCost.grandTotal),
      });

      const inScope = scopeRooms.some((sr) => sr.id === r.id);
      if (inScope) {
        allParts.push(...rParts);
        allHardware.push(...rHw);
        totalLinearMeters += rLm;
        totalUnitCount += r.placements.length;
        allWarnings.push(...rWarnings);
        allWarnings.push(...detectRoomOverlaps(r, project.templates));
      }
    }

    const linearMeters = Math.round(totalLinearMeters * 100) / 100;
    const aggregated = aggregateParts(allParts, project.materials);
    const edgeSummary = summarizeEdgeBands(
      allParts,
      project.edgeBands,
      project.priceList.costing.edgeWastePercent,
      project.priceList.edgeBands
    );
    const hardwareSummary = summarizeHardware(
      allHardware,
      project.hardwareCatalog,
      project.priceList.hardware
    );
    const eligibleOffcuts = useSavedOffcuts
      ? savedOffcuts.filter(
          (o) => !(o.sourceProjectId === project.id && !o.confirmedCut)
        )
      : [];
    const nesting = runGuillotineNesting(
      allParts,
      project.materials,
      defaultProfile,
      nestingStrategy,
      eligibleOffcuts
    );
    const cost = calculateCost(
      allParts,
      project.materials,
      edgeSummary,
      hardwareSummary,
      project.priceList,
      totalUnitCount,
      linearMeters,
      nesting.sheetsByMaterial
    );

    const machiningMaps = defaultProfile
      ? generatePanelMachining(allParts, defaultProfile, profilesByUnit)
      : [];
    const mergedCountertops = computeMergedCountertops(room, project.templates, partsByPlacement, 3660);
    const ergonomics = analyzeRoomErgonomics(room, project.templates);

    return {
      allParts,
      allHardware,
      allWarnings,
      partsByPlacement,
      hardwareByPlacement,
      aggregated,
      edgeSummary,
      hardwareSummary,
      linearMeters,
      nesting,
      cost,
      machiningMaps,
      mergedCountertops,
      ergonomics,
      roomBreakdown,
      unitToRoomId,
    };
  }, [project, room, reportScope, nestingStrategy, savedOffcuts, useSavedOffcuts]);

  // Track live part delta on every change
  useEffect(() => {
    const nextSig = new Map<string, string>();
    for (const p of derived.allParts) {
      nextSig.set(p.id, `${p.cut.length}x${p.cut.width}x${p.thickness}|${p.materialId}`);
    }
    const prev = prevPartSigRef.current;
    if (prev.size > 0) {
      let added = 0;
      let removed = 0;
      let changed = 0;
      for (const [id, sig] of nextSig.entries()) {
        const old = prev.get(id);
        if (!old) added++;
        else if (old !== sig) changed++;
      }
      for (const id of prev.keys()) {
        if (!nextSig.has(id)) removed++;
      }
      if (added > 0 || removed > 0 || changed > 0) {
        setLastDelta({ added, removed, changed, timestamp: Date.now() });
      }
    }
    prevPartSigRef.current = nextSig;
  }, [derived.allParts]);

  const activateProjectObject = useCallback(
    (rawProj: Project) => {
      const normalized = sanitizeProject(mergeTemplatesAndProfiles(rawProj, customUnits));
      setProject(normalized);
      setActiveRoomId(normalized.rooms[0]?.id ?? '');
      setPast([]);
      setFuture([]);
      setSelection(null);
      setLastDelta(null);
      prevPartSigRef.current = new Map();
      safeWriteJson(`${PROJECT_DATA_PREFIX}${normalized.id}`, normalized);
      safeWriteJson(ACTIVE_PROJECT_KEY, normalized.id);
      setProjectsIndex((prev) => {
        const entry = toIndexEntry(normalized);
        const exists = prev.some((e) => e.id === normalized.id);
        const next = exists ? prev.map((e) => (e.id === normalized.id ? entry : e)) : [entry, ...prev];
        safeWriteJson(PROJECTS_INDEX_KEY, next);
        return next;
      });
    },
    [customUnits]
  );

  // Project library actions
  const newProject = useCallback(
    (kind: StarterProjectKind) => {
      const proj = createStarterProject(kind);
      proj.id = `proj-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      activateProjectObject(proj);
    },
    [activateProjectObject]
  );

  const createAndSwitchProject = newProject;

  const loadProject = useCallback(
    (proj: Project, bundleExtras?: { offcuts?: unknown[]; historySnapshots?: unknown[] }) => {
      // Avoid overwriting an existing project when importing a duplicate project id
      const existsInLibrary = projectsIndex.some((e) => e.id === proj.id);
      const nextId =
        !proj.id || existsInLibrary
          ? `proj-imp-${Date.now()}-${Math.floor(Math.random() * 1000)}`
          : proj.id;

      // Restore bundled custom slot units (if present) and ensure their compiled templates exist
      const importedCustomUnits = Array.isArray(proj.customUnits)
        ? (proj.customUnits as CustomSlotUnitDef[])
        : [];
      const nextTemplates = [...proj.templates];
      const existingTplIds = new Set(nextTemplates.map((t) => t.id));
      for (const def of importedCustomUnits) {
        if (def && typeof def === 'object' && 'id' in def && !existingTplIds.has(def.id)) {
          try {
            nextTemplates.push(compileSlotUnitToTemplate(def));
            existingTplIds.add(def.id);
          } catch {
            // skip malformed custom unit def
          }
        }
      }
      if (importedCustomUnits.length > 0) {
        setCustomUnits((prev) => {
          const seen = new Set(prev.map((u) => u.id));
          const merged = [...prev];
          for (const def of importedCustomUnits) {
            if (def && typeof def === 'object' && 'id' in def && !seen.has(def.id)) {
              merged.push(def);
              seen.add(def.id);
            }
          }
          return merged;
        });
      }

      // Restore bundled offcuts without duplicating existing records
      let restoredOffcutsCount = 0;
      if (bundleExtras?.offcuts && bundleExtras.offcuts.length > 0) {
        const validOffcuts = bundleExtras.offcuts.filter((o): o is SavedOffcut => {
          if (!o || typeof o !== 'object') return false;
          const rec = o as Record<string, unknown>;
          return (
            typeof rec.id === 'string' &&
            typeof rec.materialId === 'string' &&
            typeof rec.length === 'number' &&
            typeof rec.width === 'number' &&
            rec.length > 0 &&
            rec.width > 0
          );
        });
        if (validOffcuts.length > 0) {
          setSavedOffcuts((prev) => {
            const seen = new Set(prev.map((o) => o.id));
            const next = [...prev];
            for (const item of validOffcuts) {
              if (!seen.has(item.id)) {
                next.push({
                  ...item,
                  sourceProjectId: item.sourceProjectId === proj.id ? nextId : item.sourceProjectId,
                });
                seen.add(item.id);
                restoredOffcutsCount++;
              }
            }
            return next;
          });
        }
      }

      // Persist bundled history snapshots so switching to nextId loads them immediately
      let restoredSnapsCount = 0;
      if (bundleExtras?.historySnapshots && bundleExtras.historySnapshots.length > 0) {
        const validSnaps = bundleExtras.historySnapshots.filter((s): s is ProjectSnapshot => {
          if (!s || typeof s !== 'object') return false;
          const rec = s as Record<string, unknown>;
          return typeof rec.id === 'string' && typeof rec.label === 'string' && isValidProject(rec.project);
        });
        if (validSnaps.length > 0) {
          safeWriteJson(`${SNAPSHOTS_PREFIX}${nextId}`, validSnaps);
          restoredSnapsCount = validSnaps.length;
        }
      }

      // Warn if any placement references an unknown templateId
      const missingTplCodes: string[] = [];
      for (const r of proj.rooms) {
        for (const pl of r.placements ?? []) {
          if (!existingTplIds.has(pl.unit.templateId)) {
            missingTplCodes.push(`${pl.unit.code} (${pl.unit.templateId})`);
          }
        }
      }
      const notes: string[] = [];
      if (missingTplCodes.length > 0) {
        notes.push(
          `هشدار: قالب برخی یونیت‌ها در فایل واردشده یافت نشد و در برش لحاظ نمی‌شوند: ${missingTplCodes.join('، ')}`
        );
      }
      if (existsInLibrary) {
        notes.push('یک پروژه با همین شناسه وجود داشت؛ نسخه واردشده با شناسه جدید ذخیره شد.');
      }
      if (restoredOffcutsCount > 0 || restoredSnapsCount > 0 || importedCustomUnits.length > 0) {
        const parts: string[] = [];
        if (importedCustomUnits.length > 0) parts.push(`${importedCustomUnits.length} یونیت سفارشی`);
        if (restoredOffcutsCount > 0) parts.push(`${restoredOffcutsCount} تیکه‌ورق`);
        if (restoredSnapsCount > 0) parts.push(`${restoredSnapsCount} نسخه تاریخچه`);
        if (parts.length > 0 && missingTplCodes.length === 0) {
          notes.push(`بسته کامل بازیابی شد: ${parts.join('، ')}.`);
        }
      }
      setImportWarning(notes.length > 0 ? notes.join(' | ') : null);

      const cloned: Project = {
        ...proj,
        id: nextId,
        templates: nextTemplates,
        shopProfile: proj.shopProfile,
        productionStatuses: proj.productionStatuses,
      };
      activateProjectObject(cloned);
    },
    [activateProjectObject, projectsIndex]
  );

  const switchProject = useCallback(
    (projectId: string) => {
      if (projectId === project.id) return;
      // Save current project immediately before switching
      safeWriteJson(`${PROJECT_DATA_PREFIX}${project.id}`, project);
      const target = safeReadJson<Project>(`${PROJECT_DATA_PREFIX}${projectId}`);
      if (isValidProject(target)) {
        activateProjectObject(target);
      }
    },
    [project, activateProjectObject]
  );

  const duplicateProjectById = useCallback(
    (projectId: string) => {
      const source =
        projectId === project.id ? project : safeReadJson<Project>(`${PROJECT_DATA_PREFIX}${projectId}`);
      if (!isValidProject(source)) return;
      const now = new Date().toISOString();
      const copy: Project = {
        ...JSON.parse(JSON.stringify(source)),
        id: `proj-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: `${source.name} (کپی)`,
        createdAt: now,
        updatedAt: now,
      };
      activateProjectObject(copy);
    },
    [project, activateProjectObject]
  );

  const deleteProjectById = useCallback(
    (projectId: string) => {
      try {
        localStorage.removeItem(`${PROJECT_DATA_PREFIX}${projectId}`);
        localStorage.removeItem(`${SNAPSHOTS_PREFIX}${projectId}`);
      } catch {
        // ignore
      }
      setProjectsIndex((prev) => {
        const remaining = prev.filter((e) => e.id !== projectId);
        if (projectId === project.id) {
          if (remaining.length > 0) {
            const nextProj = safeReadJson<Project>(`${PROJECT_DATA_PREFIX}${remaining[0].id}`);
            if (isValidProject(nextProj)) {
              activateProjectObject(nextProj);
              safeWriteJson(PROJECTS_INDEX_KEY, remaining);
              return remaining;
            }
          }
          const starter = sanitizeProject(
            mergeTemplatesAndProfiles(createStarterProject('kitchen-l'), customUnits)
          );
          starter.id = `proj-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          const nextIdx = [toIndexEntry(starter)];
          setProject(starter);
          setActiveRoomId(starter.rooms[0]?.id ?? '');
          setPast([]);
          setFuture([]);
          setSelection(null);
          safeWriteJson(`${PROJECT_DATA_PREFIX}${starter.id}`, starter);
          safeWriteJson(ACTIVE_PROJECT_KEY, starter.id);
          safeWriteJson(PROJECTS_INDEX_KEY, nextIdx);
          return nextIdx;
        }
        safeWriteJson(PROJECTS_INDEX_KEY, remaining);
        return remaining;
      });
    },
    [project.id, customUnits, activateProjectObject]
  );

  // Snapshots (Option A / B)
  const saveSnapshot = useCallback(
    (label: string) => {
      const sheetCount = Object.values(derived.nesting.sheetsByMaterial).reduce((s, n) => s + n, 0);
      const edgeMeters = derived.edgeSummary.reduce((s, e) => s + e.totalMeters, 0);
      const hardwareCount = derived.hardwareSummary.reduce((s, h) => s + h.qty, 0);
      const snap: ProjectSnapshot = {
        id: `snap-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        label: label.trim() || `نسخه ${snapshots.length + 1}`,
        createdAt: new Date().toISOString(),
        project: JSON.parse(JSON.stringify(project)),
        summary: {
          grandTotal: Math.round(derived.cost.grandTotal),
          linearMeters: Math.round(derived.cost.linearMeters * 100) / 100,
          sheetCount,
          edgeMeters: Math.round(edgeMeters * 10) / 10,
          hardwareCount,
          unitCount: room.placements.length,
        },
      };
      setSnapshots((prev) => {
        const next = [snap, ...prev].slice(0, 12);
        safeWriteJson(`${SNAPSHOTS_PREFIX}${project.id}`, next);
        return next;
      });
    },
    [derived, project, room.placements.length, snapshots.length]
  );

  const restoreSnapshot = useCallback(
    (snapshotId: string) => {
      const target = snapshots.find((s) => s.id === snapshotId);
      if (!target) return;
      const restored = sanitizeProject(mergeTemplatesAndProfiles(target.project, customUnits));
      commit(() => ({ ...restored, id: project.id }), true);
      setActiveRoomId(restored.rooms[0]?.id ?? '');
      setSelection(null);
    },
    [snapshots, customUnits, commit, project.id]
  );

  const deleteSnapshot = useCallback(
    (snapshotId: string) => {
      setSnapshots((prev) => {
        const next = prev.filter((s) => s.id !== snapshotId);
        safeWriteJson(`${SNAPSHOTS_PREFIX}${project.id}`, next);
        return next;
      });
    },
    [project.id]
  );

  // Custom Visual Slot Unit actions
  const saveCustomUnit = useCallback(
    (def: CustomSlotUnitDef, addToRoom = false) => {
      const compiled = compileSlotUnitToTemplate(def, project.profiles[0]);
      setCustomUnits((prev) => {
        const exists = prev.some((u) => u.id === def.id);
        return exists ? prev.map((u) => (u.id === def.id ? def : u)) : [...prev, def];
      });
      let addedId: string | null = null;
      commit(
        (p) => {
          const exists = p.templates.some((t) => t.id === compiled.id);
          const nextTemplates = exists
            ? p.templates.map((t) => (t.id === compiled.id ? compiled : t))
            : [...p.templates, compiled];
          if (!addToRoom) {
            return { ...p, templates: nextTemplates };
          }
          const r0 = p.rooms.find((r) => r.id === currentRoomId) ?? p.rooms[0];
          const prefix =
            compiled.category === 'wall'
              ? 'W'
              : compiled.category === 'tall'
                ? 'T'
                : compiled.category === 'wardrobe'
                  ? 'C'
                  : 'K';
          const code = nextUnitCode(prefix, r0.placements);
          const id = `pl-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
          addedId = id;
          const params: Record<string, number | string | boolean> = {};
          for (const pd of compiled.params) params[pd.key] = pd.default;
          const tplMap = new Map(nextTemplates.map((t) => [t.id, t]));
          let maxRight = 0;
          for (const pl of r0.placements) {
            const b = getPlacementBounds(pl, tplMap.get(pl.unit.templateId));
            if (Math.abs(pl.rotationY) < 10 && Math.abs(b.minY - compiled.defaultElevation) < 250) {
              maxRight = Math.max(maxRight, b.maxX);
            }
          }
          const northWall = r0.walls[0];
          const maxWallX = northWall ? Math.max(northWall.a[0], northWall.b[0]) : 3500;
          const w = typeof params.width === 'number' ? params.width : 600;
          const posX = maxRight + w <= maxWallX + 300 ? maxRight : 0;
          const matMap = {
            body: 'mat-mel-white-16',
            shelf: 'mat-mel-white-16',
            drawerBox: 'mat-mel-white-16',
            back: 'mat-hdf-white-3',
            front: compiled.category === 'wall' ? 'mat-gloss-cream-16' : 'mat-matte-slate-16',
            countertop: 'mat-counter-stone',
            ...(def.materialMap ?? {}),
          };
          const newPlacement: Placement = {
            id,
            wallId: northWall?.id,
            position: [posX, compiled.defaultElevation, 0],
            rotationY: 0,
            unit: {
              id: `u-${id}`,
              code,
              name: compiled.name.fa,
              templateId: compiled.id,
              profileId: p.profiles[0]?.id ?? 'iran-default',
              params,
              materialMap: matMap,
            },
          };
          return {
            ...p,
            templates: nextTemplates,
            rooms: p.rooms.map((r) =>
              r.id === r0.id ? { ...r, placements: [...r.placements, newPlacement] } : r
            ),
          };
        },
        addToRoom
      );
      if (addedId) setSelection({ kind: 'unit', id: addedId });
      return compiled;
    },
    [commit, project.profiles, currentRoomId]
  );

  const deleteCustomUnit = useCallback(
    (id: string) => {
      setCustomUnits((prev) => prev.filter((u) => u.id !== id));
      commit(
        (p) => ({
          ...p,
          templates: p.templates.filter((t) => t.id !== id),
          rooms: p.rooms.map((r) => ({
            ...r,
            placements: r.placements.filter((pl) => pl.unit.templateId !== id),
          })),
        }),
        true
      );
    },
    [commit]
  );

  // Smart Wall-Run Auto-Layout commit (single undoable step)
  const applyAutoLayout = useCallback(
    (placements: Placement[], replaceWallId?: string) => {
      commit((p) => {
        const target = p.rooms.find((r) => r.id === currentRoomId) ?? p.rooms[0];
        const existing = replaceWallId
          ? target.placements.filter((pl) => pl.wallId !== replaceWallId)
          : target.placements;
        const merged = [...existing, ...placements];
        const sanitized = sanitizeProject({
          ...p,
          rooms: p.rooms.map((r) => (r.id === target.id ? { ...r, placements: merged } : r)),
        });
        return sanitized;
      }, true);
      if (placements.length > 0) {
        setSelection({ kind: 'unit', id: placements[0].id });
      }
    },
    [commit, currentRoomId]
  );

  const updateProjectMeta = useCallback(
    (patch: Partial<Pick<Project, 'name' | 'client'>>) => {
      commit((p) => ({ ...p, ...patch }));
    },
    [commit]
  );

  const updateSettings = useCallback(
    (patch: Partial<Project['settings']>) => {
      commit((p) => ({ ...p, settings: { ...p.settings, ...patch } }), false);
    },
    [commit]
  );

  // Multi-room CRUD actions
  const switchRoom = useCallback((roomId: string) => {
    setActiveRoomId(roomId);
    setSelection(null);
  }, []);

  const addRoom = useCallback(
    (preset: StarterProjectKind = 'empty', customName?: string) => {
      const nextRoom: Room = createRoomFromPreset(preset, customName);
      commit((p) => ({
        ...p,
        rooms: [...p.rooms, nextRoom],
      }));
      setActiveRoomId(nextRoom.id);
      setSelection(null);
      return nextRoom.id;
    },
    [commit]
  );

  const duplicateRoom = useCallback(
    (roomId: string) => {
      let createdId: string | null = null;
      commit((p) => {
        const src = p.rooms.find((r) => r.id === roomId);
        if (!src) return p;
        const suffix = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
        const cloned: Room = JSON.parse(JSON.stringify(src));
        cloned.id = `room-${suffix}`;
        cloned.name = `${src.name} (کپی)`;
        cloned.placements = cloned.placements.map((pl, idx) => {
          const pid = `pl-${suffix}-${idx}`;
          return { ...pl, id: pid, unit: { ...pl.unit, id: `u-${pid}` } };
        });
        createdId = cloned.id;
        return { ...p, rooms: [...p.rooms, cloned] };
      });
      if (createdId) {
        setActiveRoomId(createdId);
        setSelection(null);
      }
    },
    [commit]
  );

  const renameRoom = useCallback(
    (roomId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) => (r.id === roomId ? { ...r, name: trimmed } : r)),
      }));
    },
    [commit]
  );

  const deleteRoom = useCallback(
    (roomId: string) => {
      let fallbackId: string | null = null;
      commit((p) => {
        if (p.rooms.length <= 1) return p;
        const remaining = p.rooms.filter((r) => r.id !== roomId);
        if (remaining.length === p.rooms.length) return p;
        fallbackId = remaining[0].id;
        return { ...p, rooms: remaining };
      });
      if (fallbackId && currentRoomId === roomId) {
        setActiveRoomId(fallbackId);
        setSelection(null);
      }
    },
    [commit, currentRoomId]
  );

  const updateRoom = useCallback(
    (patch: Partial<{ name: string; ceilingHeight: number }>) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) => (r.id === currentRoomId ? { ...r, ...patch } : r)),
      }));
    },
    [commit, currentRoomId]
  );

  const addUnitFromTemplate = useCallback(
    (templateId: string) => {
      const tpl = project.templates.find((t) => t.id === templateId);
      if (!tpl) return;
      const prefix =
        tpl.category === 'wall' ? 'W' : tpl.category === 'tall' ? 'T' : tpl.category === 'wardrobe' ? 'C' : 'K';
      const code = nextUnitCode(prefix, room.placements);
      const id = `pl-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const params: Record<string, number | string | boolean> = {};
      for (const pd of tpl.params) params[pd.key] = pd.default;

      // Find free X position along north wall
      const defaultElevation = tpl.defaultElevation;
      let maxRight = 0;
      const tplMap = new Map(project.templates.map((t) => [t.id, t]));
      for (const pl of room.placements) {
        const b = getPlacementBounds(pl, tplMap.get(pl.unit.templateId));
        if (Math.abs(pl.rotationY) < 10 && Math.abs(b.minY - defaultElevation) < 250) {
          maxRight = Math.max(maxRight, b.maxX);
        }
      }
      const northWall = room.walls[0];
      const maxWallX = northWall ? Math.max(northWall.a[0], northWall.b[0]) : 3500;
      const w = typeof params.width === 'number' ? params.width : 600;
      const posX = maxRight + w <= maxWallX + 300 ? maxRight : 0;

      const defaultFront =
        tpl.category === 'wall'
          ? 'mat-gloss-cream-16'
          : tpl.category === 'wardrobe'
            ? 'mat-mel-oak-16'
            : 'mat-matte-slate-16';

      const newPlacement: Placement = {
        id,
        wallId: northWall?.id,
        position: [posX, defaultElevation, 0],
        rotationY: 0,
        unit: {
          id: `u-${id}`,
          code,
          name: tpl.name.fa,
          templateId: tpl.id,
          profileId: project.profiles[0]?.id ?? 'iran-default',
          params,
          materialMap: {
            body: 'mat-mel-white-16',
            shelf: 'mat-mel-white-16',
            drawerBox: 'mat-mel-white-16',
            back: 'mat-hdf-white-3',
            front: defaultFront,
            countertop: 'mat-counter-stone',
          },
        },
      };

      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId ? { ...r, placements: [...r.placements, newPlacement] } : r
        ),
      }));
      setSelection({ kind: 'unit', id });
    },
    [project.templates, project.profiles, room.placements, room.walls, commit, currentRoomId]
  );

  const updatePlacement = useCallback(
    (placementId: string, patch: Partial<Placement>, recordHistory = true) => {
      commit(
        (p) => ({
          ...p,
          rooms: p.rooms.map((r) =>
            r.id === currentRoomId
              ? {
                  ...r,
                  placements: r.placements.map((pl) =>
                    pl.id === placementId ? { ...pl, ...patch } : pl
                  ),
                }
              : r
          ),
        }),
        recordHistory
      );
    },
    [commit, currentRoomId]
  );

  const updateUnitParam = useCallback(
    (placementId: string, key: string, value: number | string | boolean, recordHistory = true) => {
      commit(
        (p) => ({
          ...p,
          rooms: p.rooms.map((r) =>
            r.id === currentRoomId
              ? {
                  ...r,
                  placements: r.placements.map((pl) =>
                    pl.id === placementId
                      ? {
                          ...pl,
                          unit: {
                            ...pl.unit,
                            params: { ...pl.unit.params, [key]: value },
                          },
                        }
                      : pl
                  ),
                }
              : r
          ),
        }),
        recordHistory
      );
    },
    [commit, currentRoomId]
  );

  const updateUnitMeta = useCallback(
    (
      placementId: string,
      patch: Partial<{ code: string; name: string; profileId: string }>
    ) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? {
                ...r,
                placements: r.placements.map((pl) =>
                  pl.id === placementId ? { ...pl, unit: { ...pl.unit, ...patch } } : pl
                ),
              }
            : r
        ),
      }));
    },
    [commit, currentRoomId]
  );

  const updateUnitMaterial = useCallback(
    (placementId: string, role: string, materialId: string) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? {
                ...r,
                placements: r.placements.map((pl) =>
                  pl.id === placementId
                    ? {
                        ...pl,
                        unit: {
                          ...pl.unit,
                          materialMap: { ...pl.unit.materialMap, [role]: materialId },
                        },
                      }
                    : pl
                ),
              }
            : r
        ),
      }));
    },
    [commit, currentRoomId]
  );

  const updateUnitDoorProfile = useCallback(
    (placementId: string, doorProfile: DoorProfileStyle) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? {
                ...r,
                placements: r.placements.map((pl) =>
                  pl.id === placementId ? { ...pl, unit: { ...pl.unit, doorProfile } } : pl
                ),
              }
            : r
        ),
      }));
    },
    [commit, currentRoomId]
  );

  const applyDoorProfileToAll = useCallback(
    (doorProfile: DoorProfileStyle) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? {
                ...r,
                placements: r.placements.map((pl) => ({
                  ...pl,
                  unit: { ...pl.unit, doorProfile },
                })),
              }
            : r
        ),
      }));
    },
    [commit, currentRoomId]
  );

  const applyMaterialMapToAll = useCallback(
    (materialMap: Record<string, string>) => {
      commit((p) => {
        const tplMap = new Map(p.templates.map((t) => [t.id, t]));
        return {
          ...p,
          rooms: p.rooms.map((r) =>
            r.id === currentRoomId
              ? {
                  ...r,
                  placements: r.placements.map((pl) => {
                    const tpl = tplMap.get(pl.unit.templateId);
                    const nextMap = { ...pl.unit.materialMap };
                    for (const [role, matId] of Object.entries(materialMap)) {
                      if (role === 'countertop' && !tpl?.hasCountertop && !pl.unit.materialMap.countertop) {
                        continue;
                      }
                      nextMap[role] = matId;
                    }
                    return { ...pl, unit: { ...pl.unit, materialMap: nextMap } };
                  }),
                }
              : r
          ),
        };
      });
    },
    [commit, currentRoomId]
  );

  const applyMaterialTheme = useCallback(
    (themeId: string, options: Omit<ApplyThemeOptions, 'roomId'>) => {
      commit((p) => applyMaterialThemeToProject(p, themeId, { ...options, roomId: currentRoomId }).project);
    },
    [commit, currentRoomId]
  );

  const applyBulkEdit = useCallback(
    (patch: BulkEditPatch, options: Omit<BulkEditOptions, 'roomId'>) => {
      let count = 0;
      commit((p) => {
        const res = applyBulkEditToProject(p, patch, { ...options, roomId: currentRoomId });
        count = res.updatedCount;
        return res.project;
      });
      return count;
    },
    [commit, currentRoomId]
  );

  const duplicateUnit = useCallback(
    (placementId: string) => {
      const target = room.placements.find((pl) => pl.id === placementId);
      if (!target) return;
      const tpl = project.templates.find((t) => t.id === target.unit.templateId);
      const prefix = target.unit.code.replace(/\d+$/, '') || 'U';
      const code = nextUnitCode(prefix, room.placements);
      const w = typeof target.unit.params.width === 'number' ? target.unit.params.width : (tpl?.params[0]?.default as number) ?? 600;
      const id = `pl-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const clone: Placement = {
        ...JSON.parse(JSON.stringify(target)),
        id,
        position: [target.position[0] + w, target.position[1], target.position[2]],
      };
      clone.unit.id = `u-${id}`;
      clone.unit.code = code;
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId ? { ...r, placements: [...r.placements, clone] } : r
        ),
      }));
      setSelection({ kind: 'unit', id });
    },
    [room.placements, project.templates, commit, currentRoomId]
  );

  const deleteUnit = useCallback(
    (placementId: string) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? { ...r, placements: r.placements.filter((pl) => pl.id !== placementId) }
            : r
        ),
      }));
      setSelection((sel) => (sel?.kind === 'unit' && sel.id === placementId ? null : sel));
    },
    [commit, currentRoomId]
  );

  const addWall = useCallback(() => {
    const id = `wall-${Date.now()}`;
    const last = room.walls[room.walls.length - 1];
    const start: [number, number] = last ? [last.b[0], last.b[1]] : [0, 0];
    const wall: Wall = {
      id,
      label: `دیوار ${room.walls.length + 1}`,
      a: start,
      b: [start[0] + 2000, start[1]],
      thickness: 150,
    };
    commit((p) => ({
      ...p,
      rooms: p.rooms.map((r) => (r.id === currentRoomId ? { ...r, walls: [...r.walls, wall] } : r)),
    }));
    setSelection({ kind: 'wall', id });
  }, [room.walls, commit, currentRoomId]);

  const addWallDirect = useCallback(
    (a: [number, number], b: [number, number]) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 100) return;
      const id = `wall-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const wall: Wall = {
        id,
        label: `دیوار ${room.walls.length + 1}`,
        a: [Math.round(a[0]), Math.round(a[1])],
        b: [Math.round(b[0]), Math.round(b[1])],
        thickness: 150,
      };
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) => (r.id === currentRoomId ? { ...r, walls: [...r.walls, wall] } : r)),
      }));
      setSelection({ kind: 'wall', id });
    },
    [room.walls.length, commit, currentRoomId]
  );

  const updateWall = useCallback(
    (wallId: string, patch: Partial<Wall>) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? { ...r, walls: r.walls.map((w) => (w.id === wallId ? { ...w, ...patch } : w)) }
            : r
        ),
      }));
    },
    [commit, currentRoomId]
  );

  const deleteWall = useCallback(
    (wallId: string) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? {
                ...r,
                walls: r.walls.filter((w) => w.id !== wallId),
                openings: r.openings.filter((o) => o.wallId !== wallId),
              }
            : r
        ),
      }));
      setSelection((sel) => (sel?.kind === 'wall' && sel.id === wallId ? null : sel));
    },
    [commit, currentRoomId]
  );

  const addOpening = useCallback(
    (wallId: string, kind: 'door' | 'window') => {
      const id = `op-${Date.now()}`;
      const op: Opening = {
        id,
        wallId,
        kind,
        offset: 400,
        width: kind === 'door' ? 850 : 1200,
        height: kind === 'door' ? 2100 : 1100,
        sill: kind === 'door' ? 0 : 1000,
      };
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId ? { ...r, openings: [...r.openings, op] } : r
        ),
      }));
      setSelection({ kind: 'opening', id });
    },
    [commit, currentRoomId]
  );

  const updateOpening = useCallback(
    (openingId: string, patch: Partial<Opening>) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? {
                ...r,
                openings: r.openings.map((o) => (o.id === openingId ? { ...o, ...patch } : o)),
              }
            : r
        ),
      }));
    },
    [commit, currentRoomId]
  );

  const deleteOpening = useCallback(
    (openingId: string) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? { ...r, openings: r.openings.filter((o) => o.id !== openingId) }
            : r
        ),
      }));
      setSelection((sel) => (sel?.kind === 'opening' && sel.id === openingId ? null : sel));
    },
    [commit, currentRoomId]
  );

  // Obstacles (columns, pipe shafts, beams, radiators) CRUD
  const addObstacle = useCallback(
    (kind: ObstacleKind = 'column') => {
      const meta = OBSTACLE_META[kind];
      const id = `obs-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const obs: Obstacle = {
        id,
        label: `${meta.labelFa} ${room.obstacles.length + 1}`,
        kind,
        x: 0,
        z: 0,
        width: meta.defaultWidth,
        depth: meta.defaultDepth,
        height: meta.defaultHeight,
        elevation: meta.defaultElevation,
      };
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId ? { ...r, obstacles: [...r.obstacles, obs] } : r
        ),
      }));
      setSelection({ kind: 'obstacle', id });
    },
    [commit, currentRoomId, room.obstacles.length]
  );

  const updateObstacle = useCallback(
    (obstacleId: string, patch: Partial<Obstacle>, recordHistory = true) => {
      commit(
        (p) => ({
          ...p,
          rooms: p.rooms.map((r) =>
            r.id === currentRoomId
              ? {
                  ...r,
                  obstacles: r.obstacles.map((o) => (o.id === obstacleId ? { ...o, ...patch } : o)),
                }
              : r
          ),
        }),
        recordHistory
      );
    },
    [commit, currentRoomId]
  );

  const deleteObstacle = useCallback(
    (obstacleId: string) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? { ...r, obstacles: r.obstacles.filter((o) => o.id !== obstacleId) }
            : r
        ),
      }));
      setSelection((sel) => (sel?.kind === 'obstacle' && sel.id === obstacleId ? null : sel));
    },
    [commit, currentRoomId]
  );

  // Wall utility markers (plumbing, drain, gas, power, hood duct) CRUD
  const addUtility = useCallback(
    (wallId: string, kind: UtilityKind) => {
      const meta = UTILITY_META[kind];
      const targetWall = room.walls.find((w) => w.id === wallId) ?? room.walls[0];
      if (!targetWall) return;
      const wallLen = Math.hypot(targetWall.b[0] - targetWall.a[0], targetWall.b[1] - targetWall.a[1]);
      const id = `ut-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const ut: UtilityPoint = {
        id,
        wallId: targetWall.id,
        kind,
        offset: Math.round(Math.min(wallLen - 150, Math.max(200, wallLen / 2))),
        height: meta.defaultHeight,
        label: meta.labelFa,
      };
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId ? { ...r, utilities: [...(r.utilities ?? []), ut] } : r
        ),
      }));
      setSelection({ kind: 'utility', id });
    },
    [commit, currentRoomId, room.walls]
  );

  const updateUtility = useCallback(
    (utilityId: string, patch: Partial<UtilityPoint>, recordHistory = true) => {
      commit(
        (p) => ({
          ...p,
          rooms: p.rooms.map((r) =>
            r.id === currentRoomId
              ? {
                  ...r,
                  utilities: (r.utilities ?? []).map((u) =>
                    u.id === utilityId ? { ...u, ...patch } : u
                  ),
                }
              : r
          ),
        }),
        recordHistory
      );
    },
    [commit, currentRoomId]
  );

  const deleteUtility = useCallback(
    (utilityId: string) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? { ...r, utilities: (r.utilities ?? []).filter((u) => u.id !== utilityId) }
            : r
        ),
      }));
      setSelection((sel) => (sel?.kind === 'utility' && sel.id === utilityId ? null : sel));
    },
    [commit, currentRoomId]
  );

  const saveProfile = useCallback(
    (profile: ConstructionProfile) => {
      commit((p) => {
        const exists = p.profiles.some((pr) => pr.id === profile.id);
        return {
          ...p,
          profiles: exists
            ? p.profiles.map((pr) => (pr.id === profile.id ? profile : pr))
            : [...p.profiles, profile],
        };
      });
    },
    [commit]
  );

  const applyProfileToAll = useCallback(
    (profileId: string) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) =>
          r.id === currentRoomId
            ? {
                ...r,
                placements: r.placements.map((pl) => ({
                  ...pl,
                  unit: { ...pl.unit, profileId },
                })),
              }
            : r
        ),
      }));
    },
    [commit, currentRoomId]
  );

  const updateMaterial = useCallback(
    (mat: Material) => {
      commit((p) => {
        const exists = p.materials.some((m) => m.id === mat.id);
        return {
          ...p,
          materials: exists ? p.materials.map((m) => (m.id === mat.id ? mat : m)) : [...p.materials, mat],
        };
      });
    },
    [commit]
  );

  const updateEdgeBand = useCallback(
    (band: EdgeBand) => {
      commit((p) => {
        const exists = p.edgeBands.some((e) => e.id === band.id);
        return {
          ...p,
          edgeBands: exists ? p.edgeBands.map((e) => (e.id === band.id ? band : e)) : [...p.edgeBands, band],
        };
      });
    },
    [commit]
  );

  const updateHardwareItem = useCallback(
    (item: HardwareItem) => {
      commit((p) => ({
        ...p,
        hardwareBrandTier: 'custom',
        hardwareCatalog: p.hardwareCatalog.map((h) => (h.id === item.id ? item : h)),
      }));
    },
    [commit]
  );

  const applyHardwareBrandTier = useCallback(
    (tierId: HardwareBrandTierId) => {
      commit((p) => {
        const nextCatalog = applyBrandTierToCatalog(p.hardwareCatalog, tierId);
        // Clear per-item hardware price overrides so the selected brand preset takes full effect
        return {
          ...p,
          hardwareBrandTier: tierId,
          hardwareCatalog: nextCatalog,
          priceList: {
            ...p.priceList,
            hardware: {},
          },
        };
      }, true);
    },
    [commit]
  );

  const updateCosting = useCallback(
    (patch: Partial<CostingSettings>) => {
      commit((p) => ({
        ...p,
        priceList: {
          ...p.priceList,
          costing: { ...p.priceList.costing, ...patch },
        },
      }));
    },
    [commit]
  );

  const upsertPartOverride = useCallback(
    (unitOrPlacementId: string, override: PartOverride) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) => ({
          ...r,
          placements: r.placements.map((pl) => {
            if (pl.id !== unitOrPlacementId && pl.unit.id !== unitOrPlacementId) return pl;
            const existing = pl.unit.overrides ?? [];
            const idx = existing.findIndex((o) => o.panelId === override.panelId);
            const next =
              idx >= 0
                ? existing.map((o, k) => (k === idx ? { ...o, ...override } : o))
                : [...existing, override];
            return { ...pl, unit: { ...pl.unit, overrides: next } };
          }),
        })),
      }));
    },
    [commit]
  );

  const clearPartOverride = useCallback(
    (unitOrPlacementId: string, panelId: string) => {
      commit((p) => ({
        ...p,
        rooms: p.rooms.map((r) => ({
          ...r,
          placements: r.placements.map((pl) => {
            if (pl.id !== unitOrPlacementId && pl.unit.id !== unitOrPlacementId) return pl;
            const next = (pl.unit.overrides ?? []).filter((o) => o.panelId !== panelId);
            return { ...pl, unit: { ...pl.unit, overrides: next } };
          }),
        })),
      }));
    },
    [commit]
  );

  const updateShopProfile = useCallback(
    (patch: Partial<ShopProfile>) => {
      commit(
        (p) => {
          const base: ShopProfile = p.shopProfile ?? {
            name: '',
            phone: '',
            address: '',
            validityDays: 7,
            paymentTerms: '50% پیش‌پرداخت هنگام عقد قرارداد، 40% زمان تحویل و 10% پس از نصب.',
            warrantyNote: 'گارانتی 24 ماهه یراق‌آلات و اجرای نصب.',
          };
          return { ...p, shopProfile: { ...base, ...patch } };
        },
        false
      );
    },
    [commit]
  );

  const saveOffcut = useCallback(
    (offcut: ReusableOffcut) => {
      setSavedOffcuts((prev) => {
        const uid = `${offcut.materialId}-${Math.round(offcut.w)}x${Math.round(offcut.h)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        return [
          {
            ...offcut,
            id: uid,
            sourceProjectId: project.id,
            confirmedCut: false,
            savedAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    },
    [project.id]
  );

  const confirmOffcut = useCallback((id: string) => {
    setSavedOffcuts((prev) =>
      prev.map((o) => (o.id === id ? { ...o, confirmedCut: true } : o))
    );
  }, []);

  const addManualOffcut = useCallback(
    (materialId: string, w: number, h: number, note?: string) => {
      const mat = project.materials.find((m) => m.id === materialId);
      if (!mat) return;
      const rw = Math.round(Math.max(120, Math.min(mat.sheetLength, w)));
      const rh = Math.round(Math.max(120, Math.min(mat.sheetWidth, h)));
      const id = `man-${materialId}-${rw}x${rh}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const entry: SavedOffcut = {
        id,
        materialId,
        materialName: mat.name.fa,
        sheetIndex: 0,
        w: rw,
        h: rh,
        areaM2: Math.round(((rw * rh) / 1_000_000) * 100) / 100,
        note: note?.trim() || undefined,
        confirmedCut: true,
        savedAt: new Date().toISOString(),
      };
      setSavedOffcuts((prev) => [entry, ...prev]);
    },
    [project.materials]
  );

  const consumeUsedOffcuts = useCallback(() => {
    const usedSet = new Set(derived.nesting.usedOffcutIds);
    if (usedSet.size === 0) return;
    setSavedOffcuts((prev) => prev.filter((o) => !usedSet.has(o.id)));
  }, [derived.nesting.usedOffcutIds]);

  const removeOffcut = useCallback((id: string) => {
    setSavedOffcuts((prev) => prev.filter((o) => o.id !== id));
  }, []);

  const clearOffcuts = useCallback(() => {
    setSavedOffcuts([]);
  }, []);

  const setUnitProductionStage = useCallback(
    (placementId: string, stage: ProductionStage) => {
      commit((p) => ({
        ...p,
        productionStatuses: {
          ...(p.productionStatuses ?? {}),
          [placementId]: stage,
        },
      }));
    },
    [commit]
  );

  const bulkSetProductionStage = useCallback(
    (placementIds: string[], stage: ProductionStage) => {
      if (placementIds.length === 0) return;
      commit((p) => {
        const nextStatuses = { ...(p.productionStatuses ?? {}) };
        for (const id of placementIds) {
          nextStatuses[id] = stage;
        }
        return { ...p, productionStatuses: nextStatuses };
      });
    },
    [commit]
  );

  return {
    project,
    room,
    activeRoomId: currentRoomId,
    reportScope,
    setReportScope,
    switchRoom,
    addRoom,
    duplicateRoom,
    renameRoom,
    deleteRoom,
    derived,
    projectsIndex,
    customUnits,
    snapshots,
    selection,
    setSelection,
    lastDelta,
    nestingStrategy,
    setNestingStrategy,
    savedOffcuts,
    useSavedOffcuts,
    setUseSavedOffcuts,
    saveOffcut,
    confirmOffcut,
    addManualOffcut,
    consumeUsedOffcuts,
    removeOffcut,
    clearOffcuts,
    storageError,
    dismissStorageError: () => setStorageError(null),
    importWarning,
    dismissImportWarning: () => setImportWarning(null),
    setUnitProductionStage,
    bulkSetProductionStage,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    beginDrag,
    endDrag,
    newProject,
    createAndSwitchProject,
    loadProject,
    switchProject,
    duplicateProjectById,
    deleteProjectById,
    saveSnapshot,
    restoreSnapshot,
    deleteSnapshot,
    saveCustomUnit,
    deleteCustomUnit,
    applyAutoLayout,
    updateProjectMeta,
    updateSettings,
    updateRoom,
    addUnitFromTemplate,
    updatePlacement,
    updateUnitParam,
    updateUnitMeta,
    updateUnitMaterial,
    applyMaterialMapToAll,
    applyMaterialTheme,
    applyBulkEdit,
    updateUnitDoorProfile,
    applyDoorProfileToAll,
    upsertPartOverride,
    clearPartOverride,
    updateShopProfile,
    duplicateUnit,
    deleteUnit,
    addWall,
    addWallDirect,
    updateWall,
    deleteWall,
    addOpening,
    updateOpening,
    deleteOpening,
    addObstacle,
    updateObstacle,
    deleteObstacle,
    addUtility,
    updateUtility,
    deleteUtility,
    saveProfile,
    applyProfileToAll,
    updateMaterial,
    updateEdgeBand,
    updateHardwareItem,
    applyHardwareBrandTier,
    updateCosting,
  };
}
