import {
  Box,
  ClipboardList,
  Download,
  FolderOpen,
  FolderPlus,
  Keyboard,
  LayoutGrid,
  Moon,
  Palette,
  Presentation,
  Redo2,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { Messages } from '../i18n/messages';
import type { Locale } from '../core/model/types';

export type ViewMode = 'plan' | '3d' | 'elevation';

interface TopBarProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  mode: ViewMode;
  onChangeMode: (mode: ViewMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onNewProject: () => void;
  onImportProject: () => void;
  onOpenProfiles: () => void;
  onOpenMaterials: () => void;
  onOpenThemes: () => void;
  onOpenKanban: () => void;
  onOpenPresentation: () => void;
  onOpenLibrary: () => void;
  onOpenAutoLayout: () => void;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  dark: boolean;
  onToggleDark: () => void;
  locale: Locale;
  onToggleLocale: () => void;
  t: Messages;
}

export function TopBar({
  projectName,
  onRenameProject,
  mode,
  onChangeMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onNewProject,
  onImportProject,
  onOpenProfiles,
  onOpenMaterials,
  onOpenThemes,
  onOpenKanban,
  onOpenPresentation,
  onOpenLibrary,
  onOpenAutoLayout,
  onOpenExport,
  onOpenShortcuts,
  dark,
  onToggleDark,
  locale,
  onToggleLocale,
  t,
}: TopBarProps) {
  return (
    <header
      className="no-print flex h-12 shrink-0 items-center justify-between gap-3 border-b px-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Zone 1: Brand + Project name + Undo/Redo */}
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="font-mono-tech shrink-0 text-[15px] font-semibold tracking-tight whitespace-nowrap"
          style={{ color: 'var(--accent)' }}
        >
          oniCabinet
        </span>
        <div className="h-4 w-px shrink-0" style={{ backgroundColor: 'var(--border-subtle)' }} />
        <input
          type="text"
          value={projectName}
          onChange={(e) => onRenameProject(e.target.value)}
          aria-label={t.project}
          className="w-40 truncate rounded-[4px] border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium hover:border-[var(--border-subtle)] focus:border-[var(--accent)] focus:bg-[var(--bg-input)] lg:w-52"
        />
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title={`${t.undo} (Ctrl+Z)`}
            className="rounded-[4px] p-1.5 transition-colors hover:bg-[var(--bg-panel)] disabled:opacity-35"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title={`${t.redo} (Ctrl+Y)`}
            className="rounded-[4px] p-1.5 transition-colors hover:bg-[var(--bg-panel)] disabled:opacity-35"
          >
            <Redo2 size={14} />
          </button>
          <button
            type="button"
            onClick={onNewProject}
            title={t.newProject}
            className="rounded-[4px] p-1.5 transition-colors hover:bg-[var(--bg-panel)]"
          >
            <FolderPlus size={14} />
          </button>
          <button
            type="button"
            onClick={onImportProject}
            title={t.openProject}
            className="rounded-[4px] p-1.5 transition-colors hover:bg-[var(--bg-panel)]"
          >
            <Upload size={14} />
          </button>
        </div>
      </div>

      {/* Zone 2: Mode segmented control (Plan / 3D / Elevation) */}
      <div
        className="flex shrink-0 items-center gap-0.5 rounded-[5px] border p-0.5"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        {(
          [
            { id: 'plan', label: t.modePlan, Icon: LayoutGrid },
            { id: '3d', label: t.mode3D, Icon: Box },
            { id: 'elevation', label: t.modeElevation, Icon: Ruler },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeMode(id)}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-[4px] px-2.5 py-1 text-xs font-medium transition-colors"
              style={
                active
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)', boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Icon size={13} />
              <span className="hidden sm:inline">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Zone 3: Domain tools + Primary export action */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenLibrary}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-panel)] lg:flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <FolderOpen size={13} />
          <span>{locale === 'fa' ? 'پروژه‌ها' : 'Projects'}</span>
        </button>
        <button
          type="button"
          onClick={onOpenAutoLayout}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-panel)] lg:flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
        >
          <Sparkles size={13} />
          <span>{locale === 'fa' ? 'چیدمان خودکار' : 'Auto-Layout'}</span>
        </button>
        <button
          type="button"
          onClick={onOpenProfiles}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-panel)] md:flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <SlidersHorizontal size={13} />
          <span>{t.profiles}</span>
        </button>
        <button
          type="button"
          onClick={onOpenMaterials}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-panel)] md:flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <Palette size={13} />
          <span>{t.materials}</span>
        </button>
        <button
          type="button"
          onClick={onOpenThemes}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-panel)] md:flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
        >
          <Wand2 size={13} />
          <span>{locale === 'fa' ? 'تم و گروهی' : 'Themes'}</span>
        </button>
        <button
          type="button"
          onClick={onOpenKanban}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-panel)] lg:flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <ClipboardList size={13} />
          <span>{locale === 'fa' ? 'کانبان تولید' : 'Kanban'}</span>
        </button>
        <button
          type="button"
          onClick={onOpenPresentation}
          className="hidden items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-panel)] xl:flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
        >
          <Presentation size={13} />
          <span>{locale === 'fa' ? 'حالت ارائه' : 'Present'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleLocale}
          title="FA / EN"
          className="font-mono-tech rounded-[4px] border px-2 py-1 text-[11px] font-medium uppercase hover:bg-[var(--bg-panel)]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          {locale === 'fa' ? 'EN' : 'FA'}
        </button>
        <button
          type="button"
          onClick={onToggleDark}
          title={dark ? t.lightTheme : t.darkTheme}
          className="rounded-[4px] border p-1.5 hover:bg-[var(--bg-panel)]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          {dark ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          title={t.shortcuts}
          className="hidden rounded-[4px] border p-1.5 hover:bg-[var(--bg-panel)] sm:inline-flex"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <Keyboard size={14} />
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className="flex items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 py-1.5 text-xs font-medium transition-colors"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
        >
          <Download size={13} />
          <span>{t.export}</span>
        </button>
      </div>
    </header>
  );
}
