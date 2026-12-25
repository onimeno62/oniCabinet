import { ProjectSchema } from '../model/schemas';
import type { Project } from '../model/types';

export const BUNDLE_FORMAT_ID = 'onicabinet-bundle' as const;
export const BUNDLE_VERSION = 1 as const;

export interface BundleMetadata {
  roomCount: number;
  unitCount: number;
  customUnitCount: number;
  offcutCount: number;
  historySnapshotCount: number;
  renderImageCount: number;
}

export interface ProjectBundlePayload {
  format: typeof BUNDLE_FORMAT_ID;
  version: typeof BUNDLE_VERSION;
  exportedAt: string;
  metadata: BundleMetadata;
  project: Project;
  customUnits: unknown[];
  offcuts: unknown[];
  historySnapshots: unknown[];
  renderSnapshots: string[];
}

export interface ParsedProjectImport {
  isBundle: boolean;
  exportedAt: string | null;
  project: Project;
  customUnits: unknown[];
  offcuts: unknown[];
  historySnapshots: unknown[];
  renderSnapshots: string[];
}

export function buildProjectBundle(params: {
  project: Project;
  customUnits?: unknown[];
  offcuts?: unknown[];
  historySnapshots?: unknown[];
  renderSnapshots?: string[];
}): ProjectBundlePayload {
  const customUnits = params.customUnits ?? [];
  const offcuts = params.offcuts ?? [];
  const historySnapshots = params.historySnapshots ?? [];
  const renderSnapshots = params.renderSnapshots ?? [];

  const unitCount = params.project.rooms.reduce((s, r) => s + r.placements.length, 0);
  const projectWithCustom: Project =
    customUnits.length > 0 ? { ...params.project, customUnits } : params.project;

  return {
    format: BUNDLE_FORMAT_ID,
    version: BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    metadata: {
      roomCount: params.project.rooms.length,
      unitCount,
      customUnitCount: customUnits.length,
      offcutCount: offcuts.length,
      historySnapshotCount: historySnapshots.length,
      renderImageCount: renderSnapshots.length,
    },
    project: projectWithCustom,
    customUnits,
    offcuts,
    historySnapshots,
    renderSnapshots,
  };
}

export function parseProjectImportPayload(raw: unknown): ParsedProjectImport {
  if (
    raw &&
    typeof raw === 'object' &&
    'format' in raw &&
    (raw as { format?: unknown }).format === BUNDLE_FORMAT_ID &&
    'project' in raw
  ) {
    const bundle = raw as Partial<ProjectBundlePayload>;
    const parsedProject = ProjectSchema.parse(bundle.project) as Project;
    const customUnits = Array.isArray(bundle.customUnits)
      ? bundle.customUnits
      : Array.isArray(parsedProject.customUnits)
        ? parsedProject.customUnits
        : [];
    const offcuts = Array.isArray(bundle.offcuts) ? bundle.offcuts : [];
    const historySnapshots = Array.isArray(bundle.historySnapshots) ? bundle.historySnapshots : [];
    const renderSnapshots = Array.isArray(bundle.renderSnapshots)
      ? bundle.renderSnapshots.filter((u): u is string => typeof u === 'string' && u.startsWith('data:image/'))
      : [];

    return {
      isBundle: true,
      exportedAt: typeof bundle.exportedAt === 'string' ? bundle.exportedAt : null,
      project: { ...parsedProject, customUnits: customUnits.length > 0 ? customUnits : parsedProject.customUnits },
      customUnits,
      offcuts,
      historySnapshots,
      renderSnapshots,
    };
  }

  const parsedProject = ProjectSchema.parse(raw) as Project;
  return {
    isBundle: false,
    exportedAt: null,
    project: parsedProject,
    customUnits: Array.isArray(parsedProject.customUnits) ? parsedProject.customUnits : [],
    offcuts: [],
    historySnapshots: [],
    renderSnapshots: [],
  };
}
