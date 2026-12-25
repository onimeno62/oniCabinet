import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Activity,
  Box,
  Camera,
  DoorClosed,
  DoorOpen,
  Eye,
  EyeOff,
  Grid2X2,
  Images,
  Lamp,
  Lightbulb,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Video,
} from 'lucide-react';
import type { Material as CabMaterial, Part, Room, UnitTemplate } from '../core/model/types';
import { computeSnappedPosition, getPlacementBounds, getRoomBounds, getWallLength } from '../core/room/geometry';
import { getApplianceCutoutSpec } from '../core/room/cutouts';
import type { MergedCountertopResult } from '../core/room/countertops';
import type { RoomErgonomicsReport } from '../core/room/ergonomics';
import { getRoomCentroid, getUtilityWorldPose, OBSTACLE_META, UTILITY_META } from '../core/room/utilities';
import type { Messages } from '../i18n/messages';
import {
  buildAccessoryBoxGroup,
  buildApplianceGroup,
  buildCutoutSlabGeometry,
  buildMultiCutoutSlabGeometry,
} from './appliances';
import {
  buildCabinetLightingGroup,
  buildCeilingSpotlightsGroup,
  buildUnitAmbientShadows,
  createLightConeTexture,
  createSoftRectShadowTexture,
  createWarmWashTexture,
  type LightingOptions,
} from './lighting';
import { buildStyledFrontGroup } from './doorProfiles';
import { createCabinetMaterial, makeFloorTileTexture } from './textures';

const SCALE = 0.001; // mm -> meters

interface Viewport3DProps {
  room: Room;
  templates: UnitTemplate[];
  partsByPlacement: Map<string, Part[]>;
  mergedCountertops?: MergedCountertopResult;
  ergonomics?: RoomErgonomicsReport;
  materials: CabMaterial[];
  selectedUnitId: string | null;
  snapGrid: number;
  onSelectUnit: (placementId: string | null) => void;
  onMoveUnit: (id: string, pos: [number, number, number]) => void;
  onBeginDrag: () => void;
  onEndDrag: () => void;
  onCaptureSnapshot?: (dataUrl: string) => void;
  projectName?: string;
  clientName?: string;
  roomName?: string;
  totalPriceLabel?: string;
  presentationMode?: boolean;
  onTogglePresentation?: () => void;
  dark: boolean;
  t: Messages;
}

type CameraPreset = 'persp' | 'front' | 'top' | 'corner';

export function Viewport3D({
  room,
  templates,
  partsByPlacement,
  mergedCountertops,
  ergonomics,
  materials,
  selectedUnitId,
  snapGrid,
  onSelectUnit,
  onMoveUnit,
  onBeginDrag,
  onEndDrag,
  onCaptureSnapshot,
  projectName,
  clientName,
  roomName,
  totalPriceLabel,
  presentationMode = false,
  onTogglePresentation,
  dark,
  t,
}: Viewport3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [explode, setExplode] = useState(0);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [ghostWalls, setGhostWalls] = useState(false);
  const [showBacksplash, setShowBacksplash] = useState(true);
  const [mergeTops, setMergeTops] = useState(true);
  const [ceilingSpots, setCeilingSpots] = useState(true);
  const [interiorLights, setInteriorLights] = useState(true);
  const [eveningMode, setEveningMode] = useState(false);
  const [showErgoOverlay, setShowErgoOverlay] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>('persp');
  const [dragReadout, setDragReadout] = useState<string | null>(null);
  const [snapFlash, setSnapFlash] = useState(false);
  const [turntablePlaying, setTurntablePlaying] = useState(false);
  const [recordingTurntable, setRecordingTurntable] = useState(false);
  const [showPriceInPresentation, setShowPriceInPresentation] = useState(true);
  const [presentNotice, setPresentNotice] = useState<string | null>(null);
  const turntableRef = useRef(false);
  turntableRef.current = turntablePlaying;

  // Keep latest props & callbacks in refs so scene never tears down on UI updates
  const propsRef = useRef({
    room,
    templates,
    partsByPlacement,
    mergedCountertops,
    ergonomics,
    materials,
    selectedUnitId,
    snapGrid,
    onSelectUnit,
    onMoveUnit,
    onBeginDrag,
    onEndDrag,
    onCaptureSnapshot,
    dark,
    explode,
    doorsOpen,
    ghostWalls,
    showBacksplash,
    mergeTops,
    ceilingSpots,
    interiorLights,
    eveningMode,
    showErgoOverlay,
  });
  propsRef.current = {
    room,
    templates,
    partsByPlacement,
    mergedCountertops,
    ergonomics,
    materials,
    selectedUnitId,
    snapGrid,
    onSelectUnit,
    onMoveUnit,
    onBeginDrag,
    onEndDrag,
    onCaptureSnapshot,
    dark,
    explode,
    doorsOpen,
    ghostWalls,
    showBacksplash,
    mergeTops,
    ceilingSpots,
    interiorLights,
    eveningMode,
    showErgoOverlay,
  };

  const apiRef = useRef<{
    rebuildScene: () => void;
    updateTheme: () => void;
    setPreset: (preset: CameraPreset) => void;
    captureSnapshot: () => string | null;
    captureAnglePack: () => string[];
    recordTurntableVideo: (filenameBase: string) => void;
    kickRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL per threejs skill
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const bgLight = new THREE.Color('#eae8e2');
    const bgDark = new THREE.Color('#161614');
    scene.background = propsRef.current.dark ? bgDark : bgLight;
    scene.fog = new THREE.Fog(propsRef.current.dark ? '#161614' : '#eae8e2', 11, 24);

    // Studio RoomEnvironment PMREM
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.05,
      60
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 1.0;
    controls.maxDistance = 16;

    // Warm key + cool hemisphere studio rig
    const hemiLight = new THREE.HemisphereLight('#dfe9f2', '#c8b9a6', 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff4e3', 1.38);
    keyLight.position.set(4.5, 6.8, 5.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 3.5;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#c9dce8', 0.45);
    fillLight.position.set(-4, 3.2, 2.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#f8efe4', 0.34);
    rimLight.position.set(0.5, 3.6, -4.5);
    scene.add(rimLight);

    // Procedural reusable shadow & volumetric light textures
    const ambientShadowTex = createSoftRectShadowTexture(0.54);
    const lightConeTex = createLightConeTexture();
    const warmWashTex = createWarmWashTexture();

    // Dynamic groups
    const roomGroup = new THREE.Group();
    const unitsGroup = new THREE.Group();
    const floorGroup = new THREE.Group();
    const lightingGroup = new THREE.Group();
    scene.add(floorGroup);
    scene.add(roomGroup);
    scene.add(unitsGroup);
    scene.add(lightingGroup);

    const ownedTextures: THREE.Texture[] = [];
    const ownedDisposables: Array<{ dispose: () => void }> = [];
    let floorTex: THREE.CanvasTexture | null = null;
    let floorMat: THREE.MeshStandardMaterial | null = null;
    let gridHelper: THREE.GridHelper | null = null;

    const buildFloor = () => {
      while (floorGroup.children.length > 0) {
        floorGroup.remove(floorGroup.children[0]);
      }
      floorTex?.dispose();
      floorMat?.dispose();
      gridHelper?.geometry.dispose();

      floorTex = makeFloorTileTexture(propsRef.current.dark, maxAniso);
      floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.78,
        metalness: 0.02,
      });
      const floorGeo = new THREE.PlaneGeometry(18, 18);
      ownedDisposables.push(floorGeo);
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(1.75, -0.003, 1.3);
      floorMesh.receiveShadow = true;
      floorGroup.add(floorMesh);

      gridHelper = new THREE.GridHelper(
        14,
        28,
        propsRef.current.dark ? 0x3a3a35 : 0xcac6bc,
        propsRef.current.dark ? 0x262622 : 0xdcd9d1
      );
      gridHelper.position.set(1.75, 0.001, 1.3);
      const gridMat = gridHelper.material as THREE.Material;
      gridMat.polygonOffset = true;
      gridMat.polygonOffsetFactor = -1;
      floorGroup.add(gridHelper);
    };

    // Camera transition state
    const camTargetPos = new THREE.Vector3();
    const camTargetLook = new THREE.Vector3();
    let camTransitioning = false;

    const getCenter = () => {
      const b = getRoomBounds(propsRef.current.room);
      return {
        cx: ((b.minX + b.maxX) / 2) * SCALE,
        cz: ((b.minZ + b.maxZ) / 2) * SCALE,
        span: Math.max(2.6, Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) * SCALE),
      };
    };

    const setPreset = (preset: CameraPreset, instant = false) => {
      const { cx, cz, span } = getCenter();
      if (preset === 'front') {
        camTargetPos.set(cx, 1.35, cz + span * 1.18);
        camTargetLook.set(cx, 1.05, cz - 0.5);
      } else if (preset === 'top') {
        camTargetPos.set(cx, span * 1.35, cz + 0.35);
        camTargetLook.set(cx, 0, cz);
      } else if (preset === 'corner') {
        camTargetPos.set(cx - span * 0.85, 2.55, cz + span * 0.85);
        camTargetLook.set(cx + 0.3, 0.95, cz - 0.25);
      } else {
        camTargetPos.set(cx - span * 0.48, 2.25, cz + span * 1.05);
        camTargetLook.set(cx + 0.1, 0.95, cz - 0.25);
      }
      if (instant) {
        camera.position.copy(camTargetPos);
        controls.target.copy(camTargetLook);
        controls.update();
        camTransitioning = false;
      } else {
        camTransitioning = true;
      }
      requestRender();
    };

    // On-demand render scheduler with software-WebGL pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // fallback below
      }
      frameId = window.setTimeout(cb, 80);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        if (camTransitioning) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetLook.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetLook.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetLook.z, 7, dt);
          if (
            camera.position.distanceTo(camTargetPos) < 0.01 &&
            controls.target.distanceTo(camTargetLook) < 0.01
          ) {
            camTransitioning = false;
          } else {
            renderDirty = true;
          }
        } else if (turntableRef.current) {
          const offset = camera.position.clone().sub(controls.target);
          offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.55 * dt);
          camera.position.copy(controls.target).add(offset);
          renderDirty = true;
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      camTransitioning = false;
      if (turntableRef.current) {
        turntableRef.current = false;
        setTurntablePlaying(false);
      }
    });

    const clearDynamic = (group: THREE.Group) => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.LineSegments).isLineSegments) {
          (obj as THREE.Mesh).geometry?.dispose();
        }
      });
      while (group.children.length > 0) group.remove(group.children[0]);
    };

    const disposeOwnedMaterials = () => {
      ownedTextures.forEach((tex) => tex.dispose());
      ownedTextures.length = 0;
      ownedDisposables.forEach((d) => d.dispose());
      ownedDisposables.length = 0;
    };

    const clickableMeshes: THREE.Object3D[] = [];

    const rebuildScene = () => {
      clearDynamic(roomGroup);
      clearDynamic(unitsGroup);
      clearDynamic(lightingGroup);
      disposeOwnedMaterials();
      clickableMeshes.length = 0;

      const {
        room: curRoom,
        templates: curTemplates,
        partsByPlacement: partsMap,
        materials: cabMats,
        selectedUnitId: selId,
        dark: isDark,
        explode: expAmt,
        doorsOpen: openFronts,
        ghostWalls: isGhost,
        showBacksplash: hasBacksplash,
        ceilingSpots: useCeilingSpots,
        interiorLights: useInteriorLights,
        eveningMode: isEvening,
      } = propsRef.current;
      const tplMap = new Map(curTemplates.map((tp) => [tp.id, tp]));

      // Adjust global ambient/daylight mood so spotlights & cabinet interior LEDs pop realistically
      const eveningBg = new THREE.Color('#1c1b19');
      const targetBg = isEvening ? eveningBg : isDark ? bgDark : bgLight;
      scene.background = targetBg;
      scene.fog = new THREE.Fog(isEvening ? '#1c1b19' : isDark ? '#161614' : '#eae8e2', 10, 24);
      hemiLight.intensity = isEvening ? 0.28 : 0.72;
      keyLight.intensity = isEvening ? 0.46 : 1.38;
      fillLight.intensity = isEvening ? 0.16 : 0.45;
      rimLight.intensity = isEvening ? 0.24 : 0.34;
      renderer.toneMappingExposure = isEvening ? 1.12 : 1.05;

      // Tighten directional shadow frustum around active room bounds for crisp ambient shadows
      const rb = getRoomBounds(curRoom);
      const rcx = ((rb.minX + rb.maxX) / 2) * SCALE;
      const rcz = ((rb.minZ + rb.maxZ) / 2) * SCALE;
      const halfSpan = Math.max(2.6, Math.max(rb.maxX - rb.minX, rb.maxZ - rb.minZ) * SCALE * 0.72);
      keyLight.position.set(rcx + halfSpan * 1.1, 6.2, rcz + halfSpan * 1.25);
      keyLight.target.position.set(rcx, 0.8, rcz);
      scene.add(keyLight.target);
      keyLight.shadow.camera.left = -halfSpan;
      keyLight.shadow.camera.right = halfSpan;
      keyLight.shadow.camera.top = halfSpan;
      keyLight.shadow.camera.bottom = -halfSpan;
      keyLight.shadow.camera.updateProjectionMatrix();

      const lightingOpts: LightingOptions = {
        ceilingSpots: useCeilingSpots,
        interiorLights: useInteriorLights,
        eveningMode: isEvening,
        dark: isDark,
        isSoftwareGl,
        remainingPointLights: 6,
        ownedDisposables,
      };

      // Build PBR material cache
      const matCache = new Map<string, THREE.MeshPhysicalMaterial>();
      for (const cm of cabMats) {
        const m = createCabinetMaterial(cm, maxAniso, ownedTextures);
        matCache.set(cm.id, m);
        ownedDisposables.push(m);
      }

      const handleMat = new THREE.MeshPhysicalMaterial({
        color: '#2a2b2e',
        metalness: 0.9,
        roughness: 0.25,
      });
      const legMat = new THREE.MeshStandardMaterial({
        color: '#242527',
        roughness: 0.7,
        metalness: 0.2,
      });
      const edgeLineMat = new THREE.LineBasicMaterial({
        color: isDark ? 0x111110 : 0x5f5c54,
        transparent: true,
        opacity: 0.35,
      });
      const selectedLineMat = new THREE.LineBasicMaterial({
        color: isDark ? 0x52adc0 : 0x1e5b6b,
      });
      const wallMat = new THREE.MeshStandardMaterial({
        color: isDark ? '#2a2a26' : '#f2f0ea',
        roughness: 0.92,
        metalness: 0.0,
        transparent: isGhost,
        opacity: isGhost ? 0.32 : 1.0,
      });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#b8d4e0',
        roughness: 0.08,
        metalness: 0.0,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const doorFrameMat = new THREE.MeshStandardMaterial({
        color: isDark ? '#4c463d' : '#d5cfc4',
        roughness: 0.65,
      });

      ownedDisposables.push(handleMat, legMat, edgeLineMat, selectedLineMat, wallMat, glassMat, doorFrameMat);

      // Build walls with openings
      const ceilingH = curRoom.ceilingHeight * SCALE;
      for (const wall of curRoom.walls) {
        const len = getWallLength(wall);
        if (len < 10) continue;
        const lenM = len * SCALE;
        const thickM = wall.thickness * SCALE;
        const wallH = (wall.height ?? curRoom.ceilingHeight) * SCALE;

        const wallAngle = Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]);
        const wg = new THREE.Group();
        wg.position.set(wall.a[0] * SCALE, 0, wall.a[1] * SCALE);
        wg.rotation.y = -wallAngle;

        const ops = curRoom.openings
          .filter((o) => o.wallId === wall.id)
          .sort((a, b) => a.offset - b.offset);

        if (ops.length === 0) {
          const geo = new THREE.BoxGeometry(lenM, wallH, thickM);
          const mesh = new THREE.Mesh(geo, wallMat);
          mesh.position.set(lenM / 2, wallH / 2, -thickM / 2);
          mesh.receiveShadow = true;
          wg.add(mesh);
        } else {
          // Segmented wall around doors & windows
          let cursor = 0;
          for (const op of ops) {
            const oStart = Math.max(0, Math.min(lenM, op.offset * SCALE));
            const oWidth = Math.min(lenM - oStart, op.width * SCALE);
            const oSill = op.sill * SCALE;
            const oHeight = Math.min(wallH - oSill, op.height * SCALE);

            if (oStart > cursor + 0.005) {
              const segW = oStart - cursor;
              const geo = new THREE.BoxGeometry(segW, wallH, thickM);
              const mesh = new THREE.Mesh(geo, wallMat);
              mesh.position.set(cursor + segW / 2, wallH / 2, -thickM / 2);
              mesh.receiveShadow = true;
              wg.add(mesh);
            }
            // Sill below window
            if (oSill > 0.005) {
              const geo = new THREE.BoxGeometry(oWidth, oSill, thickM);
              const mesh = new THREE.Mesh(geo, wallMat);
              mesh.position.set(oStart + oWidth / 2, oSill / 2, -thickM / 2);
              mesh.receiveShadow = true;
              wg.add(mesh);
            }
            // Lintel above opening
            const topH = wallH - (oSill + oHeight);
            if (topH > 0.005) {
              const geo = new THREE.BoxGeometry(oWidth, topH, thickM);
              const mesh = new THREE.Mesh(geo, wallMat);
              mesh.position.set(oStart + oWidth / 2, oSill + oHeight + topH / 2, -thickM / 2);
              mesh.receiveShadow = true;
              wg.add(mesh);
            }
            // Glass pane or door leaf
            if (op.kind === 'window') {
              const gGeo = new THREE.BoxGeometry(oWidth - 0.04, oHeight - 0.04, 0.02);
              const gMesh = new THREE.Mesh(gGeo, glassMat);
              gMesh.position.set(oStart + oWidth / 2, oSill + oHeight / 2, -thickM / 2);
              wg.add(gMesh);
            } else {
              const dGeo = new THREE.BoxGeometry(oWidth - 0.04, oHeight - 0.02, 0.045);
              const dMesh = new THREE.Mesh(dGeo, doorFrameMat);
              dMesh.position.set(oStart + oWidth / 2, oHeight / 2, -thickM / 2);
              wg.add(dMesh);
            }
            cursor = oStart + oWidth;
          }
          if (lenM > cursor + 0.005) {
            const segW = lenM - cursor;
            const geo = new THREE.BoxGeometry(segW, wallH, thickM);
            const mesh = new THREE.Mesh(geo, wallMat);
            mesh.position.set(cursor + segW / 2, wallH / 2, -thickM / 2);
            mesh.receiveShadow = true;
            wg.add(mesh);
          }
        }

        // Subtle skirting line at ceiling
        const topLineGeo = new THREE.BoxGeometry(lenM, 0.015, thickM + 0.006);
        const topLine = new THREE.Mesh(topLineGeo, doorFrameMat);
        topLine.position.set(lenM / 2, ceilingH, -thickM / 2);
        wg.add(topLine);

        // Optional visual backsplash band (y = 900..1500mm) on kitchen walls with base cabinets
        if (hasBacksplash && !isGhost) {
          const backGeo = new THREE.BoxGeometry(lenM, 0.6, 0.012);
          const backMat = new THREE.MeshPhysicalMaterial({
            color: isDark ? '#3a3d40' : '#dfe3e4',
            roughness: 0.28,
            metalness: 0.05,
            clearcoat: 0.35,
            clearcoatRoughness: 0.25,
          });
          ownedDisposables.push(backMat);
          const backMesh = new THREE.Mesh(backGeo, backMat);
          backMesh.position.set(lenM / 2, 1.2, 0.006);
          backMesh.receiveShadow = true;
          wg.add(backMesh);

          // Subtle horizontal grout lines for architectural tile scale
          const groutMat = new THREE.LineBasicMaterial({
            color: isDark ? 0x26282a : 0xbac0c2,
            transparent: true,
            opacity: 0.55,
          });
          ownedDisposables.push(groutMat);
          for (let gy = 0.9; gy <= 1.501; gy += 0.15) {
            const linePts = [
              new THREE.Vector3(0, gy, 0.013),
              new THREE.Vector3(lenM, gy, 0.013),
            ];
            wg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), groutMat));
          }
          for (let gx = 0; gx <= lenM; gx += 0.3) {
            const linePts = [
              new THREE.Vector3(gx, 0.9, 0.013),
              new THREE.Vector3(gx, 1.5, 0.013),
            ];
            wg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), groutMat));
          }
        }

        roomGroup.add(wg);
      }

      // Render room obstacles (columns, pipe shafts, beams, radiators)
      for (const obs of curRoom.obstacles) {
        const meta = OBSTACLE_META[obs.kind ?? 'column'];
        const obsW = Math.max(0.02, obs.width * SCALE);
        const obsD = Math.max(0.02, obs.depth * SCALE);
        const obsH = Math.max(0.02, obs.height * SCALE);
        const obsElev = (obs.elevation ?? 0) * SCALE;
        const obsMat = new THREE.MeshStandardMaterial({
          color: obs.kind === 'radiator' ? (isDark ? '#8c929c' : '#d8dce0') : (isDark ? '#545049' : meta.color),
          roughness: obs.kind === 'radiator' ? 0.35 : 0.88,
          metalness: obs.kind === 'radiator' ? 0.55 : 0.04,
          transparent: obs.kind === 'beam',
          opacity: obs.kind === 'beam' ? 0.82 : 1,
        });
        ownedDisposables.push(obsMat);
        const obsGeo = new THREE.BoxGeometry(obsW, obsH, obsD);
        const obsMesh = new THREE.Mesh(obsGeo, obsMat);
        obsMesh.position.set(
          obs.x * SCALE + obsW / 2,
          obsElev + obsH / 2,
          obs.z * SCALE + obsD / 2
        );
        obsMesh.castShadow = true;
        obsMesh.receiveShadow = true;
        roomGroup.add(obsMesh);
        const oEdges = new THREE.LineSegments(new THREE.EdgesGeometry(obsGeo), edgeLineMat);
        oEdges.position.copy(obsMesh.position);
        roomGroup.add(oEdges);
      }

      // Render wall utility rough-in markers (plumbing, drain, gas, power, hood duct)
      const roomCenter3D = getRoomCentroid(curRoom.walls);
      for (const ut of curRoom.utilities ?? []) {
        const wall = curRoom.walls.find((w) => w.id === ut.wallId);
        if (!wall) continue;
        const pose = getUtilityWorldPose(wall, ut, roomCenter3D);
        if (!pose) continue;
        const meta = UTILITY_META[ut.kind];
        const utMat = new THREE.MeshStandardMaterial({
          color: meta.color,
          roughness: 0.35,
          metalness: 0.25,
          emissive: meta.color,
          emissiveIntensity: 0.18,
        });
        ownedDisposables.push(utMat);
        const isPower = ut.kind === 'power';
        const isHood = ut.kind === 'hood-duct';
        const utGeo = isPower
          ? new THREE.BoxGeometry(0.085, 0.085, 0.024)
          : new THREE.CylinderGeometry(isHood ? 0.075 : 0.036, isHood ? 0.075 : 0.036, 0.03, 18);
        const utMesh = new THREE.Mesh(utGeo, utMat);
        const outDist = 0.022;
        utMesh.position.set(
          (pose.x + pose.nx * outDist * 1000) * SCALE,
          ut.height * SCALE,
          (pose.z + pose.nz * outDist * 1000) * SCALE
        );
        if (isPower) {
          utMesh.rotation.y = Math.atan2(pose.nx, pose.nz);
        } else {
          utMesh.rotation.x = Math.PI / 2;
          utMesh.rotation.z = -Math.atan2(pose.nx, pose.nz);
        }
        roomGroup.add(utMesh);
      }

      // Build cabinet placements from pure generate() parts
      for (const pl of curRoom.placements) {
        const parts = partsMap.get(pl.id) ?? [];
        const unitGroup = new THREE.Group();
        unitGroup.position.set(
          pl.position[0] * SCALE,
          pl.position[1] * SCALE,
          pl.position[2] * SCALE
        );
        unitGroup.rotation.y = (pl.rotationY * Math.PI) / 180;
        unitGroup.userData.placementId = pl.id;

        const isSelected = selId === pl.id;
        const unitW = (typeof pl.unit.params.width === 'number' ? pl.unit.params.width : 600) * SCALE;
        const unitH = (typeof pl.unit.params.height === 'number' ? pl.unit.params.height : 870) * SCALE;
        const unitD = (typeof pl.unit.params.depth === 'number' ? pl.unit.params.depth : 560) * SCALE;
        const ucx = unitW / 2;
        const ucy = unitH / 2;
        const ucz = unitD / 2;

        // Cylindrical legs for floor-standing units with plinth
        if (pl.position[1] === 0 && parts.some((p) => p.role === 'side' && p.mesh.pos[1] >= 40)) {
          const plinthY = Math.min(...parts.filter((p) => p.role === 'side').map((p) => p.mesh.pos[1])) * SCALE;
          if (plinthY > 0.04) {
            const legPositions: Array<[number, number]> = [
              [0.055, 0.06],
              [unitW - 0.055, 0.06],
              [0.055, unitD - 0.09],
              [unitW - 0.055, unitD - 0.09],
            ];
            for (const [lx, lz] of legPositions) {
              const lGeo = new THREE.CylinderGeometry(0.022, 0.026, plinthY, 10);
              const lMesh = new THREE.Mesh(lGeo, legMat);
              lMesh.position.set(lx, plinthY / 2, lz);
              lMesh.castShadow = !isSoftwareGl;
              unitGroup.add(lMesh);
            }
          }
        }

        const useMergedSlabs = Boolean(
          propsRef.current.mergeTops &&
            propsRef.current.mergedCountertops &&
            propsRef.current.mergedCountertops.slabs.length > 0 &&
            expAmt < 0.05
        );

        for (const part of parts) {
          if (useMergedSlabs && part.role === 'countertop') continue;
          const [sw, sh, sd] = part.mesh.size;
          const [px, py, pz] = part.mesh.pos;
          if (sw <= 0 || sh <= 0 || sd <= 0) continue;

          const wM = sw * SCALE;
          const hM = sh * SCALE;
          const dM = sd * SCALE;
          let cx = (px + sw / 2) * SCALE;
          let cy = (py + sh / 2) * SCALE;
          let cz = (pz + sd / 2) * SCALE;

          // Exploded view displacement
          if (expAmt > 0) {
            const factor = expAmt * 0.45;
            cx += (cx - ucx) * factor;
            cy += (cy - ucy) * factor * 0.65;
            cz += (cz - ucz) * factor * (part.mesh.isFront ? 1.8 : 1.0);
            if (part.role === 'back') cz -= expAmt * 0.18;
            if (part.role === 'countertop') cy += expAmt * 0.18;
          }

          const tpl = tplMap.get(pl.unit.templateId);
          const mat = matCache.get(part.materialId) ?? matCache.values().next().value;
          const unitWmm = unitW / SCALE;
          const unitDmm = unitD / SCALE;
          const counterOverhangMm = Math.max(0, sd - unitDmm);

          let geo: THREE.BufferGeometry;
          let hasCutout = false;
          if (part.role === 'countertop' && (tpl?.appliance === 'sink' || tpl?.appliance === 'hob')) {
            const spec = getApplianceCutoutSpec(tpl.appliance, unitWmm, unitDmm, counterOverhangMm);
            geo = buildCutoutSlabGeometry(wM, hM, dM, {
              kind: 'rect',
              x: (spec.cutout.x - px) * SCALE,
              z: (spec.cutout.z - pz) * SCALE,
              w: spec.cutout.w * SCALE,
              d: spec.cutout.d * SCALE,
              r: spec.cutout.radius * SCALE,
            });
            hasCutout = true;
          } else if (part.role === 'bottom' && tpl?.appliance === 'hood') {
            const spec = getApplianceCutoutSpec('hood', unitWmm, unitDmm, 0);
            geo = buildCutoutSlabGeometry(wM, hM, dM, {
              kind: 'rect',
              x: (spec.cutout.x - px) * SCALE,
              z: (spec.cutout.z - pz) * SCALE,
              w: spec.cutout.w * SCALE,
              d: spec.cutout.d * SCALE,
              r: spec.cutout.radius * SCALE,
            });
            hasCutout = true;
          } else if (part.role === 'top' && tpl?.appliance === 'hood') {
            const spec = getApplianceCutoutSpec('hood', unitWmm, unitDmm, 0);
            if (spec.duct) {
              geo = buildCutoutSlabGeometry(wM, hM, dM, {
                kind: 'circle',
                cx: (spec.duct.cx - px) * SCALE,
                cz: (spec.duct.cz - pz) * SCALE,
                radius: (spec.duct.diameter * SCALE) / 2,
              });
              hasCutout = true;
            } else {
              geo = new THREE.BoxGeometry(wM, hM, dM);
            }
          } else {
            geo = new THREE.BoxGeometry(wM, hM, dM);
          }

          const partPivot = new THREE.Group();
          partPivot.position.set(cx, cy, cz);
          void hasCutout;

          // Door swing / drawer slide / sliding door preview
          const isDrawerSlidePart =
            part.mesh.frontKind === 'drawer' ||
            (part.role === 'drawerBox' && Boolean(part.mesh.animSlideGroup));
          if (openFronts && isDrawerSlidePart) {
            partPivot.position.z += Math.min(0.28, unitD * 0.52);
          }

          if (part.mesh.isFront) {
            if (!mat) continue;
            const dp = part.mesh.doorProfile ?? pl.unit.doorProfile ?? 'flat';
            const isUpperUnit = pl.position[1] > 1000;
            const isTallUnit = unitH > 1.5;

            if (openFronts && part.mesh.frontKind === 'slidingFront') {
              partPivot.position.x -= unitW * 0.34;
            } else if (openFronts && part.mesh.frontKind === 'slidingBack') {
              partPivot.position.x += unitW * 0.28;
            }

            const styled = buildStyledFrontGroup(
              geo,
              wM,
              hM,
              dM,
              mat,
              part.mesh.frontKind,
              dp,
              isUpperUnit,
              isTallUnit,
              pl.id,
              handleMat,
              edgeLineMat,
              isSoftwareGl,
              ownedDisposables
            );

            if (openFronts && part.mesh.frontKind === 'doorRight') {
              partPivot.position.x += wM / 2;
              partPivot.rotation.y = THREE.MathUtils.degToRad(58);
              styled.group.position.x = -wM / 2;
            } else if (openFronts && part.mesh.frontKind === 'doorLeft') {
              partPivot.position.x -= wM / 2;
              partPivot.rotation.y = THREE.MathUtils.degToRad(-58);
              styled.group.position.x = wM / 2;
            }

            partPivot.add(styled.group);
            clickableMeshes.push(...styled.hitMeshes);
            unitGroup.add(partPivot);
            continue;
          }

          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = !isSoftwareGl && part.role !== 'back';
          mesh.receiveShadow = true;
          mesh.userData.placementId = pl.id;
          partPivot.add(mesh);
          clickableMeshes.push(mesh);

          // Subtle architectural edge seams
          const edgesGeo = new THREE.EdgesGeometry(geo);
          mesh.add(new THREE.LineSegments(edgesGeo, edgeLineMat));

          unitGroup.add(partPivot);
        }

        // Procedural multi-part kitchen appliances (sink, gas hob, hood, built-in oven)
        const tpl = tplMap.get(pl.unit.templateId);
        if (tpl?.appliance && expAmt < 0.05) {
          const sideParts = parts.filter((p) => p.role === 'side');
          const plinthY =
            sideParts.length > 0 ? Math.min(...sideParts.map((p) => p.mesh.pos[1])) * SCALE : 0.1;
          const counterPart = parts.find((p) => p.role === 'countertop');
          const counterT = counterPart ? counterPart.mesh.size[1] * SCALE : 0;
          const counterOverhang = counterPart ? Math.max(0, counterPart.mesh.size[2] * SCALE - unitD) : 0.03;
          const topSurfaceH = counterPart
            ? (counterPart.mesh.pos[1] + counterPart.mesh.size[1]) * SCALE
            : unitH;
          const applianceGroup = buildApplianceGroup(
            tpl.appliance,
            unitW,
            topSurfaceH,
            unitD,
            counterT,
            plinthY,
            isSoftwareGl,
            ownedDisposables,
            counterOverhang
          );
          unitGroup.add(applianceGroup);
        }

        // Built-in slot accessories & pull-out kitchen organizers (oven, microwave, spice rack, bin, dish rack)
        if (tpl?.accessories && tpl.accessories.length > 0 && expAmt < 0.05) {
          const openAmt = openFronts ? 1 : 0;
          for (const acc of tpl.accessories) {
            const accGroup = buildAccessoryBoxGroup(
              acc,
              unitD,
              openAmt,
              isSoftwareGl,
              ownedDisposables
            );
            unitGroup.add(accGroup);
          }
        }

        // Realistic soft ambient contact shadows (floor AO, wall crease, and wall-cabinet drop shadow)
        if (expAmt < 0.05) {
          const isFloorUnit = pl.position[1] <= 10;
          const isWallUnit = tpl?.category === 'wall' || pl.position[1] > 1000;
          unitGroup.add(
            buildUnitAmbientShadows(
              unitW,
              unitH,
              unitD,
              isFloorUnit,
              isWallUnit,
              ambientShadowTex,
              isEvening,
              ownedDisposables
            )
          );

          // Cabinet interior LED strip lighting & under-cabinet backsplash task lighting
          unitGroup.add(
            buildCabinetLightingGroup(
              unitW,
              unitH,
              unitD,
              parts,
              tpl,
              openFronts,
              lightConeTex,
              warmWashTex,
              lightingOpts
            )
          );
        }

        // Crisp accent selection outline around selected unit
        if (isSelected) {
          const boxGeo = new THREE.BoxGeometry(unitW + 0.016, unitH + 0.016, unitD + 0.028);
          const outline = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), selectedLineMat);
          outline.position.set(unitW / 2, unitH / 2, unitD / 2 + 0.008);
          unitGroup.add(outline);
        }

        unitsGroup.add(unitGroup);
      }

      // Recessed ceiling spotlight track, fixtures, volumetric cones & SpotLights
      if (!isGhost) {
        lightingGroup.add(buildCeilingSpotlightsGroup(curRoom, lightConeTex, lightingOpts));
      }

      // Render continuous merged countertop slabs with joint seams when enabled
      const mergedData = propsRef.current.mergedCountertops;
      if (propsRef.current.mergeTops && mergedData && mergedData.slabs.length > 0 && expAmt < 0.05) {
        const seamMat = new THREE.MeshBasicMaterial({ color: 0xb4362a });
        ownedDisposables.push(seamMat);
        for (const slab of mergedData.slabs) {
          const wM = slab.length * SCALE;
          const hM = slab.thickness * SCALE;
          const dM = slab.depth * SCALE;
          if (wM <= 0 || hM <= 0 || dM <= 0) continue;

          const holes = slab.cutouts.map((c) => ({
            kind: 'rect' as const,
            x: c.x * SCALE,
            z: c.z * SCALE,
            w: c.w * SCALE,
            d: c.d * SCALE,
            r: c.radius * SCALE,
          }));
          const geo =
            holes.length > 0
              ? buildMultiCutoutSlabGeometry(wM, hM, dM, holes)
              : new THREE.BoxGeometry(wM, hM, dM);
          ownedDisposables.push(geo);

          const mat = matCache.get(slab.materialId) ?? matCache.values().next().value;
          const slabGroup = new THREE.Group();
          slabGroup.position.set(slab.worldX * SCALE, slab.elevationY * SCALE, slab.worldZ * SCALE);
          slabGroup.rotation.y = THREE.MathUtils.degToRad(slab.rotationY);

          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(wM / 2, hM / 2, dM / 2);
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = true;
          slabGroup.add(mesh);

          const edgeGeo = new THREE.EdgesGeometry(geo);
          ownedDisposables.push(edgeGeo);
          mesh.add(new THREE.LineSegments(edgeGeo, edgeLineMat));

          // Max-length butt joint seam indicator lines on top surface
          for (const splitX of slab.splitOffsets) {
            const sGeo = new THREE.BoxGeometry(0.004, 0.002, dM);
            ownedDisposables.push(sGeo);
            const sMesh = new THREE.Mesh(sGeo, seamMat);
            sMesh.position.set(splitX * SCALE, hM + 0.001, dM / 2);
            slabGroup.add(sMesh);
          }

          unitsGroup.add(slabGroup);
        }
      }

      // Ergonomics 3D overlay: Work-triangle floor ribbons, station discs & collision highlights
      const ergoData = propsRef.current.ergonomics;
      if (propsRef.current.showErgoOverlay && ergoData) {
        for (const leg of ergoData.triangle.legs) {
          const col =
            leg.status === 'optimal'
              ? 0x16a34a
              : leg.status === 'blocked'
                ? 0xdc2626
                : 0xd97706;
          const x1 = leg.fromPoint[0] * SCALE;
          const z1 = leg.fromPoint[1] * SCALE;
          const x2 = leg.toPoint[0] * SCALE;
          const z2 = leg.toPoint[1] * SCALE;
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len > 0.05) {
            const barGeo = new THREE.BoxGeometry(len, 0.008, 0.028);
            const barMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 });
            ownedDisposables.push(barGeo, barMat);
            const bar = new THREE.Mesh(barGeo, barMat);
            bar.position.set((x1 + x2) / 2, 0.016, (z1 + z2) / 2);
            bar.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
            unitsGroup.add(bar);
          }
        }
        for (const st of Object.values(ergoData.triangle.stations)) {
          if (!st) continue;
          const discGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.016, 24);
          const discMat = new THREE.MeshBasicMaterial({
            color: st.kind === 'sink' ? 0x1e5b6b : st.kind === 'hob' ? 0xd97706 : 0x2563eb,
            transparent: true,
            opacity: 0.9,
          });
          ownedDisposables.push(discGeo, discMat);
          const disc = new THREE.Mesh(discGeo, discMat);
          disc.position.set(st.point[0] * SCALE, 0.02, st.point[1] * SCALE);
          unitsGroup.add(disc);
        }
        for (const pid of ergoData.overlappingPlacementIds) {
          const pl = curRoom.placements.find((p) => p.id === pid);
          if (!pl) continue;
          const b = getPlacementBounds(pl, tplMap.get(pl.unit.templateId));
          const bw = (b.maxX - b.minX) * SCALE + 0.03;
          const bh = (b.maxY - b.minY) * SCALE + 0.03;
          const bd = (b.maxZ - b.minZ) * SCALE + 0.03;
          const cGeo = new THREE.BoxGeometry(bw, bh, bd);
          const cMat = new THREE.MeshBasicMaterial({
            color: 0xdc2626,
            transparent: true,
            opacity: 0.16,
            depthWrite: false,
          });
          const cLineMat = new THREE.LineBasicMaterial({ color: 0xdc2626 });
          ownedDisposables.push(cGeo, cMat, cLineMat);
          const cMesh = new THREE.Mesh(cGeo, cMat);
          cMesh.position.set(
            ((b.minX + b.maxX) / 2) * SCALE,
            ((b.minY + b.maxY) / 2) * SCALE,
            ((b.minZ + b.maxZ) / 2) * SCALE
          );
          cMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(cGeo), cLineMat));
          unitsGroup.add(cMesh);
        }
        for (const z of ergoData.swingZones) {
          if (!z.blocked) continue;
          const bw = (z.bounds.maxX - z.bounds.minX) * SCALE;
          const bd = (z.bounds.maxZ - z.bounds.minZ) * SCALE;
          if (bw <= 0.02 || bd <= 0.02) continue;
          const sGeo = new THREE.PlaneGeometry(bw, bd);
          const sMat = new THREE.MeshBasicMaterial({
            color: 0xd97706,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          ownedDisposables.push(sGeo, sMat);
          const sMesh = new THREE.Mesh(sGeo, sMat);
          sMesh.rotation.x = -Math.PI / 2;
          sMesh.position.set(
            ((z.bounds.minX + z.bounds.maxX) / 2) * SCALE,
            0.018,
            ((z.bounds.minZ + z.bounds.maxZ) / 2) * SCALE
          );
          unitsGroup.add(sMesh);
        }
      }

      requestRender();
    };

    const updateTheme = () => {
      const bg = propsRef.current.dark ? bgDark : bgLight;
      scene.background = bg;
      scene.fog = new THREE.Fog(propsRef.current.dark ? '#161614' : '#eae8e2', 11, 24);
      buildFloor();
      rebuildScene();
    };

    // Raycasting click selection & direct 3D floor-plane dragging on selected unit
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const dragHitPoint = new THREE.Vector3();
    let downX = 0;
    let downY = 0;
    let dragState: {
      id: string;
      startY: number;
      offsetX: number;
      offsetZ: number;
      moved: boolean;
    } | null = null;

    const updatePointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      if (e.button !== 0) return;

      const selId = propsRef.current.selectedUnitId;
      if (!selId) return;

      updatePointer(e);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0 && hits[0].object.userData.placementId === selId) {
        const pl = propsRef.current.room.placements.find((p) => p.id === selId);
        if (!pl) return;
        dragPlane.set(new THREE.Vector3(0, 1, 0), -pl.position[1] * SCALE);
        if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
          dragState = {
            id: selId,
            startY: pl.position[1],
            offsetX: pl.position[0] * SCALE - dragHitPoint.x,
            offsetZ: pl.position[2] * SCALE - dragHitPoint.z,
            moved: false,
          };
          controls.enabled = false;
          propsRef.current.onBeginDrag();
          renderer.domElement.setPointerCapture(e.pointerId);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragState) return;
      updatePointer(e);
      if (!raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) return;

      const rawXmm = (dragHitPoint.x + dragState.offsetX) / SCALE;
      const rawZmm = (dragHitPoint.z + dragState.offsetZ) / SCALE;
      const snapped = computeSnappedPosition(
        dragState.id,
        rawXmm,
        rawZmm,
        propsRef.current.room,
        propsRef.current.templates,
        propsRef.current.snapGrid
      );
      dragState.moved = true;
      propsRef.current.onMoveUnit(dragState.id, [snapped.x, dragState.startY, snapped.z]);
      setDragReadout(`X: ${snapped.x} mm · Z: ${snapped.z} mm`);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragState) {
        controls.enabled = true;
        try {
          renderer.domElement.releasePointerCapture(e.pointerId);
        } catch {
          // ignore if not captured
        }
        if (dragState.moved) {
          propsRef.current.onEndDrag();
        }
        dragState = null;
        setDragReadout(null);
        return;
      }

      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      updatePointer(e);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData.placementId as string | undefined;
        propsRef.current.onSelectUnit(pid ?? null);
      } else {
        propsRef.current.onSelectUnit(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver for crisp panel resizing
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    buildFloor();
    rebuildScene();
    setPreset('persp', true);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const captureSnapshot = () => {
      try {
        controls.update();
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };

    const captureAnglePack = (): string[] => {
      const savedPos = camera.position.clone();
      const savedTarget = controls.target.clone();
      const urls: string[] = [];
      try {
        for (const pr of ['persp', 'front', 'corner', 'top'] as CameraPreset[]) {
          setPreset(pr, true);
          controls.update();
          renderer.render(scene, camera);
          urls.push(renderer.domElement.toDataURL('image/png'));
        }
      } catch {
        // ignore capture error
      } finally {
        camera.position.copy(savedPos);
        controls.target.copy(savedTarget);
        camTransitioning = false;
        controls.update();
        renderer.render(scene, camera);
      }
      return urls;
    };

    const recordTurntableVideo = (filenameBase: string) => {
      if (typeof MediaRecorder === 'undefined' || !renderer.domElement.captureStream) {
        setPresentNotice('مرورگر شما از ضبط ویدیو پشتیبانی نمی‌کند — از دکمه «ثبت ۴ زاویه» استفاده کنید.');
        window.setTimeout(() => setPresentNotice(null), 3500);
        return;
      }
      const stream = renderer.domElement.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      let recorder: MediaRecorder;
      try {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      } catch {
        setPresentNotice('امکان شروع ضبط ویدیو وجود نداشت.');
        window.setTimeout(() => setPresentNotice(null), 3000);
        return;
      }
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        setRecordingTurntable(false);
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filenameBase.replace(/\s+/g, '-')}-360.webm`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        setPresentNotice('ویدیوی چرخش ۳۶۰° ذخیره و دانلود شد.');
        window.setTimeout(() => setPresentNotice(null), 3000);
      };

      // Pause interactive turntable so only the recorder drives camera motion
      if (turntableRef.current) {
        turntableRef.current = false;
        setTurntablePlaying(false);
      }
      camTransitioning = false;

      setRecordingTurntable(true);
      setPresentNotice('در حال ضبط ویدیوی چرخش ۳۶۰° (۶ ثانیه)...');
      recorder.start();

      const startPos = camera.position.clone().sub(controls.target);
      const startTime = performance.now();
      const durationMs = 6000;
      const step = () => {
        if (recorder.state !== 'recording') return;
        const elapsed = performance.now() - startTime;
        const tNorm = Math.min(1, elapsed / durationMs);
        const rotated = startPos.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), tNorm * Math.PI * 2);
        camera.position.copy(controls.target).add(rotated);
        controls.update();
        renderer.render(scene, camera);
        if (tNorm < 1) {
          window.requestAnimationFrame(step);
        } else {
          recorder.stop();
        }
      };
      window.requestAnimationFrame(step);
    };

    const kickRender = () => {
      requestRender();
    };

    apiRef.current = {
      rebuildScene,
      updateTheme,
      setPreset,
      captureSnapshot,
      captureAnglePack,
      recordTurntableVideo,
      kickRender,
    };

    return () => {
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      clearDynamic(roomGroup);
      clearDynamic(unitsGroup);
      clearDynamic(lightingGroup);
      disposeOwnedMaterials();
      ambientShadowTex.dispose();
      lightConeTex.dispose();
      warmWashTex.dispose();
      floorTex?.dispose();
      floorMat?.dispose();
      envRT.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    apiRef.current?.rebuildScene();
  }, [
    room,
    templates,
    partsByPlacement,
    mergedCountertops,
    ergonomics,
    materials,
    selectedUnitId,
    explode,
    doorsOpen,
    ghostWalls,
    showBacksplash,
    mergeTops,
    ceilingSpots,
    interiorLights,
    eveningMode,
    showErgoOverlay,
  ]);

  useEffect(() => {
    apiRef.current?.updateTheme();
  }, [dark]);

  const handlePreset = (p: CameraPreset) => {
    setTurntablePlaying(false);
    setActivePreset(p);
    apiRef.current?.setPreset(p);
  };

  const toggleTurntable = () => {
    setTurntablePlaying((prev) => {
      const next = !prev;
      turntableRef.current = next;
      if (next) apiRef.current?.kickRender();
      return next;
    });
  };

  const handleCapturePack = () => {
    if (!onCaptureSnapshot || !apiRef.current) return;
    const urls = apiRef.current.captureAnglePack();
    // Prepending each shot reverses order; iterate backwards so hero 'persp' stays first
    [...urls].reverse().forEach((u) => onCaptureSnapshot(u));
    setPresentNotice(`${urls.length} تصویر از زوایای اصلی برای پیش‌فاکتور PDF ثبت شد.`);
    window.setTimeout(() => setPresentNotice(null), 2800);
  };

  return (
    <div className="relative h-full w-full overflow-hidden" dir="ltr">
      {/* Dedicated WebGL canvas mount */}
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {dragReadout && (
        <div
          className="font-mono-tech pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-[4px] border px-3 py-1 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          {dragReadout}
        </div>
      )}

      {/* Client Presentation Mode Header Overlay */}
      {presentationMode && (
        <div
          className="pointer-events-auto absolute top-4 right-4 left-4 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border px-4 py-2.5 shadow-lg backdrop-blur-md"
          style={{
            backgroundColor: dark ? 'rgba(20, 22, 24, 0.78)' : 'rgba(255, 255, 255, 0.85)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
          dir="rtl"
        >
          <div>
            <div className="text-sm font-bold">{projectName ?? 'طرح کابینت'}</div>
            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {[roomName, clientName ? `مشتری: ${clientName}` : null].filter(Boolean).join(' · ') || 'نمای ارائه سه‌بعدی'}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {totalPriceLabel && (
              <div className="flex items-center gap-1.5">
                {showPriceInPresentation && (
                  <div
                    className="rounded-[5px] border px-3 py-1 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                  >
                    برآورد پروژه: <span className="font-mono-tech" dir="ltr">{totalPriceLabel}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowPriceInPresentation((v) => !v)}
                  className="rounded-[4px] border px-2 py-1 text-[10px]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  {showPriceInPresentation ? 'مخفی‌کردن قیمت' : 'نمایش قیمت'}
                </button>
              </div>
            )}
            {onTogglePresentation && (
              <button
                type="button"
                onClick={() => {
                  setTurntablePlaying(false);
                  onTogglePresentation();
                }}
                className="flex items-center gap-1 rounded-[4px] border px-2.5 py-1 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <Minimize2 size={13} />
                <span>خروج (Esc)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {presentNotice && (
        <div
          className="pointer-events-none absolute top-18 left-1/2 -translate-x-1/2 rounded-[5px] border px-3.5 py-1.5 text-xs font-medium shadow-md"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
          dir="rtl"
        >
          {presentNotice}
        </div>
      )}

      {/* Compact bottom-center viewport toolbar (zero side-flank occlusion) */}
      <div
        className="pointer-events-auto absolute bottom-3 left-1/2 flex max-w-[96%] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-[6px] border px-3 py-1.5 text-xs shadow-sm"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
        dir="rtl"
      >
        {/* Camera presets */}
        <div className="flex items-center gap-0.5 rounded-[4px] border p-0.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel)' }}>
          {(['persp', 'front', 'top', 'corner'] as CameraPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handlePreset(preset)}
              className="whitespace-nowrap rounded-[3px] px-2 py-1 text-[11px] font-medium transition-colors"
              style={
                activePreset === preset
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              {preset === 'persp'
                ? t.camPersp
                : preset === 'front'
                  ? t.camFront
                  : preset === 'top'
                    ? t.camTop
                    : t.camCorner}
            </button>
          ))}
        </div>

        <div className="h-4 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

        {/* Doors open/close */}
        <button
          type="button"
          onClick={() => setDoorsOpen((v) => !v)}
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
          style={
            doorsOpen
              ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          {doorsOpen ? <DoorOpen size={13} /> : <DoorClosed size={13} />}
          <span>{t.doorsToggle}</span>
        </button>

        {/* Ghost walls */}
        <button
          type="button"
          onClick={() => setGhostWalls((v) => !v)}
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
          style={
            ghostWalls
              ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          {ghostWalls ? <EyeOff size={13} /> : <Eye size={13} />}
          <span>{t.wallsTransparent}</span>
        </button>

        {/* Backsplash toggle */}
        <button
          type="button"
          onClick={() => setShowBacksplash((v) => !v)}
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
          style={
            showBacksplash
              ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          <Grid2X2 size={13} />
          <span>بک‌اسپلش</span>
        </button>

        {/* Continuous merged countertops toggle */}
        <button
          type="button"
          onClick={() => setMergeTops((v) => !v)}
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
          style={
            mergeTops
              ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          <span>صفحه یکپارچه</span>
        </button>

        <div className="h-4 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

        {/* Ceiling spotlights toggle */}
        <button
          type="button"
          onClick={() => setCeilingSpots((v) => !v)}
          title="نمایش هالوژن‌های سقفی و مخروط نور"
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
          style={
            ceilingSpots
              ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          <Lamp size={13} />
          <span>هالوژن سقف</span>
        </button>

        {/* Cabinet interior & under-cabinet LED toggle */}
        <button
          type="button"
          onClick={() => setInteriorLights((v) => !v)}
          title="نورپردازی LED داخل کابینت و زیرکابینتی"
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
          style={
            interiorLights
              ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          <Lightbulb size={13} />
          <span>نور داخلی</span>
        </button>

        {/* Evening / Daylight mood toggle */}
        <button
          type="button"
          onClick={() => setEveningMode((v) => !v)}
          title="تغییر حال‌وهوای روشنایی روز / شب"
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
          style={
            eveningMode
              ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-text)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          {eveningMode ? <Moon size={13} /> : <Sun size={13} />}
          <span>{eveningMode ? 'نور شب' : 'نور روز'}</span>
        </button>

        {/* Ergonomics & work-triangle 3D overlay */}
        {ergonomics && (
          <button
            type="button"
            onClick={() => setShowErgoOverlay((v) => !v)}
            title="نمایش مثلث کار و مناطق برخورد در نمای سه‌بعدی"
            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
            style={
              showErgoOverlay
                ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
            }
          >
            <Activity size={13} />
            <span>مثلث کار</span>
          </button>
        )}

        {/* Capture 3D snapshot for quote PDF */}
        {onCaptureSnapshot && (
          <button
            type="button"
            onClick={() => {
              const url = apiRef.current?.captureSnapshot();
              if (url) {
                onCaptureSnapshot(url);
                setSnapFlash(true);
                window.setTimeout(() => setSnapFlash(false), 900);
              }
            }}
            title="ثبت تصویر سه‌بعدی برای درج در PDF پیش‌فاکتور"
            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
            style={
              snapFlash
                ? { backgroundColor: 'var(--status-success-bg)', borderColor: 'var(--status-success)', color: 'var(--status-success)' }
                : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
            }
          >
            <Camera size={13} />
            <span>{snapFlash ? 'ذخیره شد' : 'ثبت تصویر'}</span>
          </button>
        )}

        <div className="h-4 w-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

        {/* Exploded view slider */}
        <label className="flex items-center gap-1.5 whitespace-nowrap text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <Box size={13} />
          <span>{t.explodedView}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={explode}
            onChange={(e) => setExplode(Number(e.target.value))}
            className="cad-slider w-20"
          />
        </label>

        <button
          type="button"
          onClick={toggleTurntable}
          title="چرخش خودکار ۳۶۰ درجه (Turntable)"
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
          style={
            turntablePlaying
              ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-text)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          {turntablePlaying ? <Pause size={13} /> : <Play size={13} />}
          <span>{turntablePlaying ? 'توقف ۳۶۰°' : 'چرخش ۳۶۰°'}</span>
        </button>

        {onCaptureSnapshot && (
          <button
            type="button"
            onClick={handleCapturePack}
            title="ثبت همزمان ۴ زاویه اصلی (سه‌بعدی، روبرو، گوشه، بالا) برای PDF"
            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            <Images size={13} />
            <span>۴ زاویه</span>
          </button>
        )}

        <button
          type="button"
          disabled={recordingTurntable}
          onClick={() => apiRef.current?.recordTurntableVideo(projectName ?? 'onicabinet')}
          title="ضبط و دانلود ویدیوی چرخش ۳۶۰° (WebM)"
          className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] transition-colors disabled:opacity-50"
          style={
            recordingTurntable
              ? { backgroundColor: 'var(--status-error-bg)', borderColor: 'var(--status-error)', color: 'var(--status-error)' }
              : { borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
          }
        >
          <Video size={13} />
          <span>{recordingTurntable ? 'در حال ضبط...' : 'ویدیو ۳۶۰°'}</span>
        </button>

        {onTogglePresentation && !presentationMode && (
          <button
            type="button"
            onClick={onTogglePresentation}
            title="حالت تمام‌صفحه ارائه به مشتری"
            className="flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-2 py-1 text-[11px] font-medium transition-colors"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <Maximize2 size={13} />
            <span>ارائه</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setExplode(0);
            setDoorsOpen(false);
            setTurntablePlaying(false);
            handlePreset('persp');
          }}
          title={t.resetCamera}
          className="rounded-[4px] border p-1 transition-colors"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <RotateCcw size={13} />
        </button>
      </div>
    </div>
  );
}
