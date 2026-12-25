import { useEffect, useRef, useState } from 'react';
import { detectActiveBrandTier, parseProjectImportPayload } from './core';
import { formatCurrency } from './i18n/format';
import { MESSAGES } from './i18n/messages';
import { useProjectStore } from './store/useProjectStore';
import { TopBar, type ViewMode } from './components/TopBar';
import { RoomBar } from './components/RoomBar';
import { Sidebar } from './components/Sidebar';
import { Inspector } from './components/Inspector';
import { BottomDrawer, type DrawerTab } from './components/BottomDrawer';
import { Viewport3D } from './render3d/Viewport3D';
import { Plan2D } from './plan2d/Plan2D';
import { Elevation2D } from './plan2d/Elevation2D';
import { ProfileEditorModal } from './components/ProfileEditorModal';
import { MaterialsModal } from './components/MaterialsModal';
import { ExportModal } from './components/ExportModal';
import { NewProjectModal, ShortcutsModal } from './components/Dialogs';
import { PrintReport } from './components/PrintReport';
import { PrintStickersSheet, StickerLabelsModal } from './components/StickerLabelsModal';
import { UnitBuilderModal } from './components/UnitBuilderModal';
import { AutoLayoutModal } from './components/AutoLayoutModal';
import { ProjectLibraryModal } from './components/ProjectLibraryModal';
import { AssemblyManualModal, AssemblyManualPrintSheet } from './components/AssemblyManualModal';
import { ThemesAndBulkModal } from './components/ThemesAndBulkModal';
import { ProductionKanbanModal } from './components/ProductionKanbanModal';
import type { CustomSlotUnitDef } from './core';

export default function App() {
  const store = useProjectStore();
  const { project, room, derived, selection, setSelection } = store;

  const [mode, setMode] = useState<ViewMode>('3d');
  const [dark, setDark] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('cutlist');
  const [modal, setModal] = useState<
    | null
    | 'profiles'
    | 'materials'
    | 'export'
    | 'new'
    | 'shortcuts'
    | 'labels'
    | 'unitBuilder'
    | 'autoLayout'
    | 'library'
    | 'manual'
    | 'themes'
    | 'kanban'
  >(null);
  const [editingCustomUnit, setEditingCustomUnit] = useState<CustomSlotUnitDef | null>(null);
  const [manualUnitId, setManualUnitId] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<'report' | 'labels' | 'manual'>('report');
  const [snapshots, setSnapshots] = useState<string[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const handleCaptureSnapshot = (dataUrl: string) => {
    setSnapshots((prev) => [dataUrl, ...prev].slice(0, 4));
  };

  const triggerPrint = (target: 'report' | 'labels' | 'manual') => {
    setPrintMode(target);
    window.setTimeout(() => window.print(), 60);
  };

  const locale = project.settings.locale;
  const t = MESSAGES[locale];

  // Sync dark mode class and document dir/lang
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    document.documentElement.dir = locale === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }, [locale]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!inInput) {
          e.preventDefault();
          store.undo();
        }
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        if (!inInput) {
          e.preventDefault();
          store.redo();
        }
        return;
      }
      if (inInput) return;

      if (e.key === 'Escape') {
        if (modal) setModal(null);
        else if (presentationMode) setPresentationMode(false);
        else setSelection(null);
        return;
      }

      // Never trigger mode switches or Delete/Backspace actions while a modal is open
      if (modal || presentationMode) return;

      if (e.key === '1') setMode('plan');
      else if (e.key === '2') setMode('3d');
      else if (e.key === '3') setMode('elevation');
      else if (e.key === '?') setModal('shortcuts');
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        if (selection.kind === 'unit') store.deleteUnit(selection.id);
        else if (selection.kind === 'wall') store.deleteWall(selection.id);
        else if (selection.kind === 'opening') store.deleteOpening(selection.id);
        else if (selection.kind === 'obstacle') store.deleteObstacle(selection.id);
        else if (selection.kind === 'utility') store.deleteUtility(selection.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, presentationMode, selection, store, setSelection]);

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseProjectImportPayload(JSON.parse(text));
      store.loadProject(parsed.project, {
        offcuts: parsed.offcuts,
        historySnapshots: parsed.historySnapshots,
      });
      if (parsed.renderSnapshots.length > 0) {
        setSnapshots(parsed.renderSnapshots.slice(0, 4));
      }
      setImportError(null);
    } catch {
      setImportError(
        locale === 'fa'
          ? 'فایل پروژه نامعتبر است. لطفاً یک فایل .onicab یا بسته کامل معتبر انتخاب کنید.'
          : 'Invalid .onicab project or bundle file.'
      );
    }
  };

  const selectedUnitId = selection?.kind === 'unit' ? selection.id : null;
  const selectedWallId = selection?.kind === 'wall' ? selection.id : null;
  const selectedObstacleId = selection?.kind === 'obstacle' ? selection.id : null;
  const selectedUtilityId = selection?.kind === 'utility' ? selection.id : null;

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".onicab,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportFile(f);
          e.target.value = '';
        }}
      />

      {!presentationMode && (
        <>
          <TopBar
            projectName={project.name}
            onRenameProject={(name) => store.updateProjectMeta({ name })}
            mode={mode}
            onChangeMode={setMode}
            canUndo={store.canUndo}
            canRedo={store.canRedo}
            onUndo={store.undo}
            onRedo={store.redo}
            onNewProject={() => setModal('new')}
            onImportProject={() => importInputRef.current?.click()}
            onOpenProfiles={() => setModal('profiles')}
            onOpenMaterials={() => setModal('materials')}
            onOpenThemes={() => setModal('themes')}
            onOpenKanban={() => setModal('kanban')}
            onOpenPresentation={() => {
              setMode('3d');
              setPresentationMode(true);
            }}
            onOpenLibrary={() => setModal('library')}
            onOpenAutoLayout={() => setModal('autoLayout')}
            onOpenExport={() => setModal('export')}
            onOpenShortcuts={() => setModal('shortcuts')}
            dark={dark}
            onToggleDark={() => setDark((d) => !d)}
            locale={locale}
            onToggleLocale={() => store.updateSettings({ locale: locale === 'fa' ? 'en' : 'fa' })}
            t={t}
          />

          <RoomBar
            rooms={project.rooms}
            activeRoomId={store.activeRoomId}
            reportScope={store.reportScope}
            persianDigits={project.settings.persianDigits}
            locale={locale}
            onSwitchRoom={store.switchRoom}
            onAddRoom={store.addRoom}
            onDuplicateRoom={store.duplicateRoom}
            onRenameRoom={store.renameRoom}
            onDeleteRoom={store.deleteRoom}
            onChangeReportScope={store.setReportScope}
          />
        </>
      )}

      {store.storageError && (
        <div
          className="no-print flex items-center justify-between border-b px-4 py-1.5 text-xs font-medium"
          style={{
            backgroundColor: 'var(--status-error-bg)',
            borderColor: 'var(--status-error)',
            color: 'var(--status-error)',
          }}
        >
          <span>{store.storageError}</span>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setModal('export')} className="underline">
              {locale === 'fa' ? 'خروجی پشتیبان' : 'Export Backup'}
            </button>
            <button type="button" onClick={store.dismissStorageError} className="underline">
              {t.close}
            </button>
          </div>
        </div>
      )}

      {(importError || store.importWarning) && (
        <div
          className="no-print flex items-center justify-between border-b px-4 py-1.5 text-xs"
          style={{
            backgroundColor: importError ? 'var(--status-error-bg)' : 'var(--status-warning-bg)',
            borderColor: importError ? 'var(--status-error)' : 'var(--status-warning)',
            color: importError ? 'var(--status-error)' : 'var(--status-warning)',
          }}
        >
          <span>{importError ?? store.importWarning}</span>
          <button
            type="button"
            onClick={() => {
              setImportError(null);
              store.dismissImportWarning();
            }}
            className="underline"
          >
            {t.close}
          </button>
        </div>
      )}

      {/* Main workbench area: Right Sidebar | Center Viewport (>=60%) | Left Inspector */}
      <div className="no-print flex min-h-0 flex-1 overflow-hidden">
        {!presentationMode && (
        <Sidebar
          room={room}
          templates={project.templates}
          warnings={derived.allWarnings}
          selection={selection}
          persianDigits={project.settings.persianDigits}
          locale={locale}
          onSelect={setSelection}
          onAddUnit={store.addUnitFromTemplate}
          onDuplicateUnit={store.duplicateUnit}
          onDeleteUnit={store.deleteUnit}
          onAddWall={store.addWall}
          onAddOpening={store.addOpening}
          onAddObstacle={store.addObstacle}
          onAddUtility={store.addUtility}
          onOpenUnitBuilder={(tplId) => {
            if (tplId) {
              const found = store.customUnits.find((u) => u.id === tplId) ?? null;
              setEditingCustomUnit(found);
            } else {
              setEditingCustomUnit(null);
            }
            setModal('unitBuilder');
          }}
          onDeleteCustomUnit={store.deleteCustomUnit}
          t={t}
        />
        )}

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {mode === '3d' && (
            <Viewport3D
              room={room}
              templates={project.templates}
              partsByPlacement={derived.partsByPlacement}
              mergedCountertops={derived.mergedCountertops}
              ergonomics={derived.ergonomics}
              materials={project.materials}
              selectedUnitId={presentationMode ? null : selectedUnitId}
              snapGrid={project.settings.snapGrid}
              onSelectUnit={(id) => {
                if (!presentationMode) setSelection(id ? { kind: 'unit', id } : null);
              }}
              onMoveUnit={(id, pos) => {
                if (!presentationMode) store.updatePlacement(id, { position: pos }, false);
              }}
              onBeginDrag={store.beginDrag}
              onEndDrag={store.endDrag}
              onCaptureSnapshot={handleCaptureSnapshot}
              projectName={project.name}
              clientName={project.client}
              roomName={room.name}
              totalPriceLabel={formatCurrency(
                derived.cost.grandTotal,
                project.settings.currency,
                project.settings.persianDigits,
                locale
              )}
              presentationMode={presentationMode}
              onTogglePresentation={() => setPresentationMode((v) => !v)}
              dark={dark}
              t={t}
            />
          )}
          {mode === 'plan' && (
            <Plan2D
              room={room}
              templates={project.templates}
              mergedCountertops={derived.mergedCountertops}
              ergonomics={derived.ergonomics}
              selectedUnitId={selectedUnitId}
              selectedWallId={selectedWallId}
              selectedObstacleId={selectedObstacleId}
              selectedUtilityId={selectedUtilityId}
              snapGrid={project.settings.snapGrid}
              persianDigits={project.settings.persianDigits}
              onSelectUnit={(id) => setSelection(id ? { kind: 'unit', id } : null)}
              onSelectWall={(id) => setSelection(id ? { kind: 'wall', id } : null)}
              onSelectObstacle={(id) => setSelection({ kind: 'obstacle', id })}
              onSelectUtility={(id) => setSelection({ kind: 'utility', id })}
              onMoveUnit={(id, pos) => store.updatePlacement(id, { position: pos }, false)}
              onMoveObstacle={(id, x, z) => store.updateObstacle(id, { x, z }, false)}
              onMoveUtility={(id, wallId, offset) => store.updateUtility(id, { wallId, offset }, false)}
              onResizeUnit={(id, width) => store.updateUnitParam(id, 'width', width, false)}
              onRotateUnit={(id, rot) => store.updatePlacement(id, { rotationY: rot }, true)}
              onAddWallDirect={store.addWallDirect}
              onBeginDrag={store.beginDrag}
              onEndDrag={store.endDrag}
            />
          )}
          {mode === 'elevation' && (
            <Elevation2D
              room={room}
              templates={project.templates}
              profiles={project.profiles}
              partsByPlacement={derived.partsByPlacement}
              materials={project.materials}
              selectedUnitId={selectedUnitId}
              onSelectUnit={(id) => setSelection(id ? { kind: 'unit', id } : null)}
              onSelectObstacle={(id) => setSelection({ kind: 'obstacle', id })}
              onSelectUtility={(id) => setSelection({ kind: 'utility', id })}
              onMoveObstacle={(id, patch) => store.updateObstacle(id, patch, false)}
              onMoveUtility={(id, patch) => store.updateUtility(id, patch, false)}
              onBeginDrag={store.beginDrag}
              onEndDrag={store.endDrag}
              persianDigits={project.settings.persianDigits}
            />
          )}
        </main>

        {!presentationMode && (
        <Inspector
          room={room}
          selection={selection}
          templates={project.templates}
          profiles={project.profiles}
          materials={project.materials}
          lastDelta={store.lastDelta}
          snapGrid={project.settings.snapGrid}
          locale={locale}
          onUpdateUnitParam={store.updateUnitParam}
          onUpdateUnitMeta={store.updateUnitMeta}
          onUpdateUnitMaterial={store.updateUnitMaterial}
          onApplyMaterialMapToAll={store.applyMaterialMapToAll}
          onUpdateUnitDoorProfile={store.updateUnitDoorProfile}
          onApplyDoorProfileToAll={store.applyDoorProfileToAll}
          onUpdatePlacement={store.updatePlacement}
          onDuplicateUnit={store.duplicateUnit}
          onDeleteUnit={store.deleteUnit}
          onOpenAssemblyManual={(id) => {
            setManualUnitId(id);
            setModal('manual');
          }}
          onUpdateWall={store.updateWall}
          onDeleteWall={store.deleteWall}
          onUpdateOpening={store.updateOpening}
          onDeleteOpening={store.deleteOpening}
          onUpdateObstacle={store.updateObstacle}
          onDeleteObstacle={store.deleteObstacle}
          onUpdateUtility={store.updateUtility}
          onDeleteUtility={store.deleteUtility}
          onUpdateRoom={store.updateRoom}
          onUpdateSnapGrid={(snapGrid) => store.updateSettings({ snapGrid })}
          t={t}
        />
        )}
      </div>

      {!presentationMode && (
      <BottomDrawer
        open={drawerOpen}
        onToggleOpen={() => setDrawerOpen((o) => !o)}
        activeTab={drawerTab}
        onChangeTab={setDrawerTab}
        allParts={derived.allParts}
        aggregated={derived.aggregated}
        edgeSummary={derived.edgeSummary}
        hardwareSummary={derived.hardwareSummary}
        nesting={derived.nesting}
        machiningMaps={derived.machiningMaps}
        nestingStrategy={store.nestingStrategy}
        onChangeNestingStrategy={store.setNestingStrategy}
        savedOffcuts={store.savedOffcuts}
        useSavedOffcuts={store.useSavedOffcuts}
        onToggleUseSavedOffcuts={() => store.setUseSavedOffcuts((v) => !v)}
        onSaveOffcut={store.saveOffcut}
        onAddManualOffcut={store.addManualOffcut}
        onConsumeUsedOffcuts={store.consumeUsedOffcuts}
        onConfirmOffcut={store.confirmOffcut}
        activeProjectId={project.id}
        onRemoveOffcut={store.removeOffcut}
        onClearOffcuts={store.clearOffcuts}
        onUpsertPartOverride={store.upsertPartOverride}
        onClearPartOverride={store.clearPartOverride}
        cost={derived.cost}
        warnings={derived.allWarnings}
        ergonomics={derived.ergonomics}
        materials={project.materials}
        edgeBands={project.edgeBands}
        costingSettings={project.priceList.costing}
        currency={project.settings.currency}
        persianDigits={project.settings.persianDigits}
        locale={locale}
        onUpdateCosting={store.updateCosting}
        onSelectUnitById={(unitId) => {
          const targetRoomId = derived.unitToRoomId.get(unitId);
          if (targetRoomId && targetRoomId !== store.activeRoomId) {
            store.switchRoom(targetRoomId);
          }
          const targetRoom = targetRoomId
            ? project.rooms.find((r) => r.id === targetRoomId) ?? room
            : room;
          const pl = targetRoom.placements.find((p) => p.unit.id === unitId);
          if (pl) setSelection({ kind: 'unit', id: pl.id });
        }}
        onSelectPlacementById={(placementId) => {
          setSelection({ kind: 'unit', id: placementId });
        }}
        reportScope={store.reportScope}
        roomBreakdown={derived.roomBreakdown}
        onSwitchRoom={store.switchRoom}
        hardwareBrandTier={project.hardwareBrandTier ?? detectActiveBrandTier(project.hardwareCatalog)}
        hardwareCatalog={project.hardwareCatalog}
        onApplyHardwareBrandTier={store.applyHardwareBrandTier}
        onOpenPrint={() => triggerPrint('report')}
        onOpenLabels={() => setModal('labels')}
        t={t}
      />
      )}

      {/* Modals */}
      {modal === 'profiles' && (
        <ProfileEditorModal
          profiles={project.profiles}
          locale={locale}
          onSaveProfile={store.saveProfile}
          onApplyToAll={store.applyProfileToAll}
          onClose={() => setModal(null)}
          t={t}
        />
      )}
      {modal === 'materials' && (
        <MaterialsModal
          materials={project.materials}
          edgeBands={project.edgeBands}
          hardwareCatalog={project.hardwareCatalog}
          hardwareBrandTier={project.hardwareBrandTier ?? detectActiveBrandTier(project.hardwareCatalog)}
          onApplyHardwareBrandTier={store.applyHardwareBrandTier}
          onUpdateMaterial={store.updateMaterial}
          onUpdateEdgeBand={store.updateEdgeBand}
          onUpdateHardware={store.updateHardwareItem}
          onClose={() => setModal(null)}
          t={t}
        />
      )}
      {modal === 'export' && (
        <ExportModal
          project={project}
          activeRoom={room}
          aggregated={derived.aggregated}
          nesting={derived.nesting}
          cost={derived.cost}
          edgeSummary={derived.edgeSummary}
          hardwareSummary={derived.hardwareSummary}
          customUnits={store.customUnits}
          offcuts={store.savedOffcuts}
          historySnapshots={store.snapshots}
          snapshots={snapshots}
          onRemoveSnapshot={(idx) => setSnapshots((prev) => prev.filter((_, i) => i !== idx))}
          onUpdateShopProfile={store.updateShopProfile}
          onPrintPdf={() => triggerPrint('report')}
          onUpdateSettings={store.updateSettings}
          onClose={() => setModal(null)}
          t={t}
        />
      )}
      {modal === 'labels' && (
        <StickerLabelsModal
          projectName={project.name}
          parts={derived.allParts}
          materials={project.materials}
          edgeBands={project.edgeBands}
          persianDigits={project.settings.persianDigits}
          locale={locale}
          onPrintLabels={() => triggerPrint('labels')}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'new' && (
        <NewProjectModal
          onSelectStarter={store.newProject}
          onClose={() => setModal(null)}
          t={t}
        />
      )}
      {modal === 'shortcuts' && <ShortcutsModal onClose={() => setModal(null)} t={t} />}
      {modal === 'unitBuilder' && project.profiles[0] && (
        <UnitBuilderModal
          open
          initialDef={editingCustomUnit}
          profile={project.profiles[0]}
          materials={project.materials}
          edgeBands={project.edgeBands}
          hardwareCatalog={project.hardwareCatalog}
          priceList={project.priceList}
          currency={project.settings.currency}
          dark={dark}
          onClose={() => {
            setEditingCustomUnit(null);
            setModal(null);
          }}
          onSave={(def, addToRoom) => {
            store.saveCustomUnit(def, Boolean(addToRoom));
            setEditingCustomUnit(null);
            setModal(null);
          }}
        />
      )}
      {modal === 'autoLayout' && project.profiles[0] && (
        <AutoLayoutModal
          open
          room={room}
          templates={project.templates}
          profile={project.profiles[0]}
          onClose={() => setModal(null)}
          onApply={(placements, replaceWallId) => store.applyAutoLayout(placements, replaceWallId)}
        />
      )}
      {modal === 'library' && (
        <ProjectLibraryModal
          open
          activeProjectId={project.id}
          projectsIndex={store.projectsIndex}
          snapshots={store.snapshots}
          currency={project.settings.currency}
          persianDigits={project.settings.persianDigits}
          locale={locale}
          onClose={() => setModal(null)}
          onSwitchProject={store.switchProject}
          onCreateProject={store.createAndSwitchProject}
          onDuplicateProject={store.duplicateProjectById}
          onDeleteProject={store.deleteProjectById}
          onSaveSnapshot={store.saveSnapshot}
          onRestoreSnapshot={store.restoreSnapshot}
          onDeleteSnapshot={store.deleteSnapshot}
        />
      )}
      {modal === 'manual' && (
        <AssemblyManualModal
          open
          placements={room.placements}
          templates={project.templates}
          profiles={project.profiles}
          partsByPlacement={derived.partsByPlacement}
          hardwareByPlacement={derived.hardwareByPlacement}
          initialPlacementId={manualUnitId}
          onClose={() => setModal(null)}
          onPrintManual={() => triggerPrint('manual')}
        />
      )}
      {modal === 'themes' && (
        <ThemesAndBulkModal
          rooms={project.rooms}
          activeRoomId={store.activeRoomId}
          templates={project.templates}
          profiles={project.profiles}
          materials={project.materials}
          persianDigits={project.settings.persianDigits}
          locale={locale}
          onApplyTheme={store.applyMaterialTheme}
          onApplyBulkEdit={store.applyBulkEdit}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'kanban' && (
        <ProductionKanbanModal
          rooms={project.rooms}
          activeRoomId={store.activeRoomId}
          templates={project.templates}
          partsByPlacement={derived.partsByPlacement}
          warnings={derived.allWarnings}
          productionStatuses={project.productionStatuses ?? {}}
          persianDigits={project.settings.persianDigits}
          locale={locale}
          onSetStage={store.setUnitProductionStage}
          onBulkSetStage={store.bulkSetProductionStage}
          onSelectPlacement={(roomId, placementId) => {
            if (roomId !== store.activeRoomId) store.switchRoom(roomId);
            setSelection({ kind: 'unit', id: placementId });
          }}
          onClose={() => setModal(null)}
        />
      )}

      {/* Dedicated print-only layout (report OR A4 sticker labels OR assembly manual) */}
      {printMode === 'labels' ? (
        <PrintStickersSheet
          projectName={project.name}
          parts={derived.allParts}
          materials={project.materials}
          edgeBands={project.edgeBands}
          persianDigits={project.settings.persianDigits}
          locale={locale}
        />
      ) : printMode === 'manual' ? (
        <AssemblyManualPrintSheet
          projectName={project.name}
          placements={room.placements}
          templates={project.templates}
          profiles={project.profiles}
          partsByPlacement={derived.partsByPlacement}
          hardwareByPlacement={derived.hardwareByPlacement}
        />
      ) : (
        <PrintReport
          project={project}
          activeRoom={room}
          reportScope={store.reportScope}
          aggregated={derived.aggregated}
          partsByPlacement={derived.partsByPlacement}
          edgeSummary={derived.edgeSummary}
          hardwareSummary={derived.hardwareSummary}
          cost={derived.cost}
          nesting={derived.nesting}
          mergedCountertops={derived.mergedCountertops}
          edgeBands={project.edgeBands}
          snapshots={snapshots}
        />
      )}
    </div>
  );
}
