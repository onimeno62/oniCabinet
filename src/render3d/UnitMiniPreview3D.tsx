import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Material, Part, SlotAccessoryPlacement } from '../core/model/types';
import { getApplianceCutoutSpec } from '../core/room/cutouts';
import { buildAccessoryBoxGroup, buildApplianceGroup, buildCutoutSlabGeometry } from './appliances';

const SCALE = 0.001;

export type MiniCameraPreset = 'iso' | 'front' | 'side' | 'top' | 'open-inside';

interface UnitMiniPreview3DProps {
  parts: Part[];
  materials?: Material[];
  accessories?: SlotAccessoryPlacement[];
  countertopCutout?: 'none' | 'sink' | 'hob';
  width: number;
  height: number;
  depth: number;
  elevation?: number;
  dark: boolean;
  explode?: number;
  doorsOpen?: boolean;
  /** Optional subtle highlight of the currently selected slot leaf in unit-local mm */
  highlightBox?: { x: number; y: number; w: number; h: number } | null;
  cameraPreset?: MiniCameraPreset;
  onCameraPresetChange?: (preset: MiniCameraPreset) => void;
}

const ROLE_COLORS: Record<string, string> = {
  side: '#dcd8cf',
  bottom: '#d2cec4',
  top: '#d2cec4',
  rail: '#cbc6ba',
  back: '#eceae4',
  divider: '#d5d1c7',
  shelf: '#e4e0d8',
  door: '#3b6a78',
  drawerFront: '#2f5d6b',
  drawerBox: '#cfcac0',
  countertop: '#8e8a80',
  plinth: '#4a4945',
  other: '#3b6a78',
};

function detectSoftwareGl(): boolean {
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
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0,0,0,0.38)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface DynamicFrontHandle {
  kind: 'doorLeft' | 'doorRight' | 'drawer';
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  halfW: number;
  maxSlide: number;
}

const PRESET_BUTTONS: { id: MiniCameraPreset; label: string }[] = [
  { id: 'iso', label: 'سه‌ربع' },
  { id: 'front', label: 'روبرو' },
  { id: 'side', label: 'پهلو' },
  { id: 'top', label: 'بالا' },
];

export function UnitMiniPreview3D({
  parts,
  materials,
  accessories,
  countertopCutout = 'none',
  width,
  height,
  depth,
  elevation = 0,
  dark,
  explode = 0,
  doorsOpen = false,
  highlightBox = null,
  cameraPreset,
  onCameraPresetChange,
}: UnitMiniPreview3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fallback2D, setFallback2D] = useState(false);
  const [localPreset, setLocalPreset] = useState<MiniCameraPreset>('iso');

  const activePreset = cameraPreset ?? localPreset;

  const apiRef = useRef<{
    rebuild: () => void;
    updateTheme: () => void;
    setOpenTarget: (openAmt: number) => void;
    applyCameraPreset: (preset: MiniCameraPreset) => void;
  } | null>(null);

  const dataRef = useRef({
    parts,
    materials,
    accessories,
    countertopCutout,
    width,
    height,
    depth,
    elevation,
    dark,
    explode,
    doorsOpen,
    highlightBox,
  });
  dataRef.current = {
    parts,
    materials,
    accessories,
    countertopCutout,
    width,
    height,
    depth,
    elevation,
    dark,
    explode,
    doorsOpen,
    highlightBox,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftware = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftware,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setFallback2D(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftware;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 400, container.clientHeight || 340);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(dataRef.current.dark ? '#181816' : '#eae8e2');

    // Studio environment reflection for realistic chrome, steel, glass, and gloss MDF
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.04,
      30
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftware;
    controls.dampingFactor = 0.09;
    controls.minDistance = 0.45;
    controls.maxDistance = 7.5;

    // 3-point warm/cool studio lighting rig
    scene.add(new THREE.HemisphereLight('#eef5fa', '#c5b8a7', 0.88));
    const key = new THREE.DirectionalLight('#fff6ea', 1.35);
    key.position.set(2.4, 3.4, 2.8);
    key.castShadow = !isSoftware;
    if (key.castShadow) {
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 10;
      key.shadow.camera.left = -2;
      key.shadow.camera.right = 2;
      key.shadow.camera.top = 2.8;
      key.shadow.camera.bottom = -1;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
    }
    scene.add(key);

    const fill = new THREE.DirectionalLight('#bdd4e0', 0.55);
    fill.position.set(-2.4, 1.8, 1.6);
    scene.add(fill);

    const rim = new THREE.DirectionalLight('#f8efe4', 0.42);
    rim.position.set(0.2, 2.2, -2.8);
    scene.add(rim);

    // Ground grid & contact shadow
    const gridColorMain = dataRef.current.dark ? 0x454440 : 0x918e85;
    const gridColorSub = dataRef.current.dark ? 0x2a2926 : 0xd0ccc3;
    let grid = new THREE.GridHelper(3.4, 17, gridColorMain, gridColorSub);
    grid.position.y = 0;
    scene.add(grid);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.6, 1.2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: dataRef.current.dark ? 0.55 : 0.42,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.001;
    scene.add(shadowPlane);

    const group = new THREE.Group();
    scene.add(group);

    const edgeMat = new THREE.LineBasicMaterial({
      color: dataRef.current.dark ? 0x0f0f0e : 0x3b3934,
      transparent: true,
      opacity: 0.42,
    });

    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];
    const ownedDisposables: Array<{ dispose: () => void }> = [];
    const animatedFronts: DynamicFrontHandle[] = [];
    const pulloutAccGroups: Array<{ group: THREE.Group; baseZ: number; maxSlide: number }> = [];

    let disposed = false;
    let frameReq = 0;
    let renderBusy = false;
    let renderDirty = false;
    let currentOpenAmt = dataRef.current.doorsOpen ? 1 : 0;
    let targetOpenAmt = currentOpenAmt;
    let lastSpanKey = '';
    let lastTime = performance.now();

    const applyOpenTransforms = (amt: number) => {
      for (const f of animatedFronts) {
        if (f.kind === 'drawer') {
          f.pivot.position.z = f.baseZ + f.maxSlide * amt;
        } else if (f.kind === 'doorLeft') {
          const rad = THREE.MathUtils.degToRad(-64 * amt);
          f.pivot.position.x = f.baseX - f.halfW;
          f.pivot.rotation.y = rad;
          f.mesh.position.x = f.halfW;
        } else if (f.kind === 'doorRight') {
          const rad = THREE.MathUtils.degToRad(64 * amt);
          f.pivot.position.x = f.baseX + f.halfW;
          f.pivot.rotation.y = rad;
          f.mesh.position.x = -f.halfW;
        }
      }
      for (const acc of pulloutAccGroups) {
        acc.group.position.z = acc.baseZ + acc.maxSlide * amt;
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameReq = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameReq = window.setTimeout(cb, 24);
          }
        };
        frameReq = window.setTimeout(poll, 6);
      } else {
        frameReq = window.setTimeout(cb, 24);
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameReq = requestAnimationFrame(() => {
        frameReq = 0;
        if (disposed) {
          renderBusy = false;
          return;
        }
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let needsMore = false;
        if (isSoftware) {
          if (Math.abs(currentOpenAmt - targetOpenAmt) > 0.001) {
            currentOpenAmt = targetOpenAmt;
            applyOpenTransforms(currentOpenAmt);
          }
        } else {
          if (Math.abs(currentOpenAmt - targetOpenAmt) > 0.002) {
            currentOpenAmt = THREE.MathUtils.damp(currentOpenAmt, targetOpenAmt, 10, dt);
            applyOpenTransforms(currentOpenAmt);
            needsMore = true;
          } else if (currentOpenAmt !== targetOpenAmt) {
            currentOpenAmt = targetOpenAmt;
            applyOpenTransforms(currentOpenAmt);
          }
        }

        if (controls.enableDamping) controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMore) {
            renderDirty = false;
            requestRender();
          }
        };
        if (isSoftware) afterDraw(done);
        else done();
      });
    };

    const disposeGroup = () => {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
      for (const g of ownedGeos) g.dispose();
      ownedGeos.length = 0;
      for (const m of ownedMats) m.dispose();
      ownedMats.length = 0;
      for (const d of ownedDisposables) d.dispose();
      ownedDisposables.length = 0;
      animatedFronts.length = 0;
      pulloutAccGroups.length = 0;
    };

    const applyCameraPreset = (preset: MiniCameraPreset) => {
      const { width: uW, height: uH, depth: uD } = dataRef.current;
      const wM = uW * SCALE;
      const hM = uH * SCALE;
      const dM = uD * SCALE;
      const cy0 = hM / 2;
      const span = Math.max(0.85, Math.hypot(wM, hM, dM));

      if (preset === 'front') {
        camera.position.set(0, cy0 + hM * 0.04, span * 1.85);
        controls.target.set(0, cy0, 0);
      } else if (preset === 'side') {
        camera.position.set(span * 1.85, cy0 + hM * 0.08, span * 0.12);
        controls.target.set(0, cy0, 0);
      } else if (preset === 'top') {
        camera.position.set(0, span * 1.95 + cy0, span * 0.35);
        controls.target.set(0, cy0 * 0.55, 0);
      } else {
        camera.position.set(span * 1.1, span * 0.62 + cy0 * 0.25, span * 1.55);
        controls.target.set(0, cy0, 0);
      }
      controls.update();
      requestRender();
    };

    const rebuild = () => {
      disposeGroup();
      const {
        parts: list,
        materials: matList,
        accessories: accList,
        countertopCutout: cutoutKind,
        width: uW,
        height: uH,
        depth: uD,
        elevation: uElev,
        explode: exp,
        doorsOpen: openF,
        highlightBox: hBox,
      } = dataRef.current;

      targetOpenAmt = openF ? 1 : 0;
      if (isSoftware) {
        currentOpenAmt = targetOpenAmt;
      }

      const cx0 = (uW * SCALE) / 2;
      const cy0 = (uH * SCALE) / 2;
      const cz0 = (uD * SCALE) / 2;

      // Resize contact shadow under unit footprint
      shadowPlane.scale.set(Math.max(0.65, uW * SCALE * 1.45) / 1.6, Math.max(0.55, uD * SCALE * 1.65) / 1.2, 1);

      const unitRoot = new THREE.Group();
      unitRoot.position.set(-cx0, 0, -cz0);
      group.add(unitRoot);

      const matCatalog = new Map<string, Material>();
      if (matList) {
        for (const m of matList) matCatalog.set(m.id, m);
      }

      const matCache = new Map<string, THREE.MeshPhysicalMaterial>();
      const getMat = (part: Part) => {
        const keyId = `${part.materialId}:${part.role}`;
        let m = matCache.get(keyId);
        if (!m) {
          const info = matCatalog.get(part.materialId);
          const isFront = part.role === 'door' || part.role === 'drawerFront' || part.role === 'other';
          const isCounter = part.role === 'countertop';
          const isGloss = info?.finish === 'gloss';
          const isMetal = info?.finish === 'metal';
          const isStone = info?.finish === 'stone';
          const fallbackHex = ROLE_COLORS[part.role] ?? '#d8d4cb';
          m = new THREE.MeshPhysicalMaterial({
            color: info?.color ?? fallbackHex,
            roughness: isGloss ? 0.14 : isMetal ? 0.28 : isStone || isCounter ? 0.42 : isFront ? 0.36 : 0.72,
            metalness: isMetal ? 0.78 : isStone || isCounter ? 0.04 : isGloss ? 0.06 : 0.02,
            clearcoat: isGloss ? 0.85 : isStone || isCounter ? 0.25 : 0,
            clearcoatRoughness: isGloss ? 0.08 : 0.25,
          });
          matCache.set(keyId, m);
          ownedMats.push(m);
        }
        return m;
      };

      const handleMat = new THREE.MeshStandardMaterial({
        color: '#252628',
        metalness: 0.82,
        roughness: 0.26,
      });
      const legMat = new THREE.MeshStandardMaterial({
        color: '#2b2b29',
        roughness: 0.55,
        metalness: 0.15,
      });
      ownedMats.push(handleMat, legMat);

      // Cylindrical cabinet legs when side panels start above plinth
      const sideParts = list.filter((p) => p.role === 'side');
      if (sideParts.length > 0) {
        const plinthMm = Math.min(...sideParts.map((p) => p.mesh.pos[1]));
        if (plinthMm >= 40) {
          const legH = plinthMm * SCALE;
          const legPositions: Array<[number, number]> = [
            [0.055, 0.065],
            [uW * SCALE - 0.055, 0.065],
            [0.055, uD * SCALE - 0.085],
            [uW * SCALE - 0.055, uD * SCALE - 0.085],
          ];
          const lGeo = new THREE.CylinderGeometry(0.02, 0.024, legH, 12);
          ownedGeos.push(lGeo);
          for (const [lx, lz] of legPositions) {
            const leg = new THREE.Mesh(lGeo, legMat);
            leg.position.set(lx, legH / 2 - exp * 0.06, lz);
            leg.castShadow = !isSoftware;
            unitRoot.add(leg);
          }
        }
      }

      const maxDrawerSlide = Math.min(0.28, uD * SCALE * 0.52);

      for (const p of list) {
        const [sw, sh, sd] = p.mesh.size;
        const [px, py, pz] = p.mesh.pos;
        if (sw <= 0 || sh <= 0 || sd <= 0) continue;

        const wM = sw * SCALE;
        const hM = sh * SCALE;
        const dM = sd * SCALE;
        let x = (px + sw / 2) * SCALE;
        let y = (py + sh / 2) * SCALE;
        let z = (pz + sd / 2) * SCALE;

        if (exp > 0) {
          const f = exp * 0.45;
          x += (x - cx0) * f;
          y += (y - cy0) * f * 0.48;
          z += (z - cz0) * f * (p.mesh.isFront ? 1.8 : 1.0);
          if (p.role === 'back') z -= exp * 0.16;
          if (p.role === 'countertop') y += exp * 0.14;
          if (p.role === 'drawerBox') z += exp * 0.24;
        }

        let geo: THREE.BufferGeometry;
        if (p.role === 'countertop' && (cutoutKind === 'sink' || cutoutKind === 'hob')) {
          const overhangMm = Math.max(0, sd - uD);
          const spec = getApplianceCutoutSpec(cutoutKind, uW, uD, overhangMm);
          geo = buildCutoutSlabGeometry(wM, hM, dM, {
            kind: 'rect',
            x: (spec.cutout.x - px) * SCALE,
            z: (spec.cutout.z - pz) * SCALE,
            w: spec.cutout.w * SCALE,
            d: spec.cutout.d * SCALE,
            r: spec.cutout.radius * SCALE,
          });
        } else {
          geo = new THREE.BoxGeometry(wM, hM, dM);
        }
        const edgeGeo = new THREE.EdgesGeometry(geo);
        ownedGeos.push(geo, edgeGeo);

        const pivot = new THREE.Group();
        pivot.position.set(x, y, z);

        const mesh = new THREE.Mesh(geo, getMat(p));
        mesh.castShadow = !isSoftware && p.role !== 'back';
        mesh.receiveShadow = true;
        const edges = new THREE.LineSegments(edgeGeo, edgeMat);
        mesh.add(edges);

        // Register dynamic door swings and full drawer box slides (front + sides + back + bottom!)
        const isDrawerPart =
          p.mesh.frontKind === 'drawer' ||
          (p.role === 'drawerBox' && Boolean(p.mesh.animSlideGroup));

        if (isDrawerPart) {
          animatedFronts.push({
            kind: 'drawer',
            pivot,
            mesh,
            baseX: x,
            baseZ: z,
            halfW: wM / 2,
            maxSlide: maxDrawerSlide,
          });
        } else if (p.mesh.isFront && p.mesh.frontKind === 'doorLeft') {
          animatedFronts.push({
            kind: 'doorLeft',
            pivot,
            mesh,
            baseX: x,
            baseZ: z,
            halfW: wM / 2,
            maxSlide: 0,
          });
        } else if (p.mesh.isFront && p.mesh.frontKind === 'doorRight') {
          animatedFronts.push({
            kind: 'doorRight',
            pivot,
            mesh,
            baseX: x,
            baseZ: z,
            halfW: wM / 2,
            maxSlide: 0,
          });
        }

        if (p.mesh.isFront) {
          const isDrawerFront = p.mesh.frontKind === 'drawer';
          const barGeo = new THREE.BoxGeometry(
            isDrawerFront ? Math.min(0.18, wM * 0.34) : 0.011,
            isDrawerFront ? 0.011 : Math.min(0.15, hM * 0.24),
            0.02
          );
          ownedGeos.push(barGeo);
          const bar = new THREE.Mesh(barGeo, handleMat);
          if (isDrawerFront) {
            bar.position.set(0, hM * 0.16, dM / 2 + 0.012);
          } else {
            const hy = uElev > 1000 ? -hM * 0.28 : uH > 1500 ? 0 : hM * 0.24;
            if (p.mesh.frontKind === 'doorLeft') {
              bar.position.set(wM / 2 - 0.032, hy, dM / 2 + 0.012);
            } else {
              bar.position.set(-wM / 2 + 0.032, hy, dM / 2 + 0.012);
            }
          }
          mesh.add(bar);
        }

        pivot.add(mesh);
        unitRoot.add(pivot);
      }

      // Render countertop appliance model (sink / gas hob) — smoothly rides countertop during explode
      if (cutoutKind === 'sink' || cutoutKind === 'hob') {
        const ct = list.find((p) => p.role === 'countertop');
        if (ct) {
          const topSurfaceH = (ct.mesh.pos[1] + ct.mesh.size[1]) * SCALE;
          const counterT = ct.mesh.size[1] * SCALE;
          const overhang = Math.max(0, ct.mesh.size[2] - uD) * SCALE;
          const apGroup = buildApplianceGroup(
            cutoutKind,
            uW * SCALE,
            topSurfaceH,
            uD * SCALE,
            counterT,
            0.1,
            isSoftware,
            ownedDisposables,
            overhang
          );
          if (exp > 0) apGroup.position.y += exp * 0.2;
          unitRoot.add(apGroup);
        }
      }

      // Render built-in slot appliances & pull-out organizers — stay visible & slide out cleanly!
      if (accList && accList.length > 0) {
        for (const acc of accList) {
          const isPullout =
            acc.kind === 'spice-rack' || acc.kind === 'bottle-rack' || acc.kind === 'pullout-bin';
          const accGroup = buildAccessoryBoxGroup(
            acc,
            uD * SCALE,
            0, // We animate group.position.z smoothly via pulloutAccGroups
            isSoftware,
            ownedDisposables
          );
          const baseZ = exp > 0 ? exp * 0.26 : 0;
          accGroup.position.z = baseZ;
          if (isPullout) {
            pulloutAccGroups.push({
              group: accGroup,
              baseZ,
              maxSlide: maxDrawerSlide,
            });
          }
          unitRoot.add(accGroup);
        }
      }

      // Subtle wireframe outline on the selected slot leaf bay so edits are unmistakable
      if (hBox && hBox.w > 20 && hBox.h > 20) {
        const hlGeo = new THREE.EdgesGeometry(
          new THREE.BoxGeometry(hBox.w * SCALE, hBox.h * SCALE, uD * SCALE * 0.96)
        );
        const hlMat = new THREE.LineBasicMaterial({
          color: dataRef.current.dark ? 0x52adc0 : 0x1e5b6b,
          transparent: true,
          opacity: 0.72,
        });
        ownedGeos.push(hlGeo);
        ownedMats.push(hlMat);
        const hl = new THREE.LineSegments(hlGeo, hlMat);
        hl.position.set(
          (hBox.x + hBox.w / 2) * SCALE,
          (hBox.y + hBox.h / 2) * SCALE,
          uD * SCALE * 0.5 + 0.015
        );
        unitRoot.add(hl);
      }

      // Apply current animation state immediately so rebuild never flashes shut when doors are open
      applyOpenTransforms(currentOpenAmt);

      // Auto-frame camera on initial mount or when overall cabinet envelope jumps sharply (e.g. category switch)
      const spanBucket = `${Math.round(uW / 250)}-${Math.round(uH / 350)}-${Math.round(uD / 250)}`;
      if (lastSpanKey !== spanBucket) {
        lastSpanKey = spanBucket;
        applyCameraPreset(activePreset);
      } else {
        requestRender();
      }
    };

    const updateTheme = () => {
      const isDark = dataRef.current.dark;
      scene.background = new THREE.Color(isDark ? '#181816' : '#eae8e2');
      edgeMat.color.setHex(isDark ? 0x0f0f0e : 0x3b3934);
      shadowMat.opacity = isDark ? 0.55 : 0.42;

      scene.remove(grid);
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      grid = new THREE.GridHelper(
        3.4,
        17,
        isDark ? 0x454440 : 0x918e85,
        isDark ? 0x2a2926 : 0xd0ccc3
      );
      scene.add(grid);
      requestRender();
    };

    const setOpenTarget = (amt: number) => {
      targetOpenAmt = amt;
      if (isSoftware) {
        currentOpenAmt = amt;
        applyOpenTransforms(amt);
      }
      requestRender();
    };

    apiRef.current = { rebuild, updateTheme, setOpenTarget, applyCameraPreset };
    rebuild();

    controls.addEventListener('change', requestRender);

    const onLost = (e: Event) => {
      e.preventDefault();
      setFallback2D(true);
    };
    const onRestored = () => {
      setFallback2D(false);
      rebuild();
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const ro = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(10, container.clientWidth);
      const h = Math.max(10, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    return () => {
      disposed = true;
      if (frameReq) {
        cancelAnimationFrame(frameReq);
        clearTimeout(frameReq);
      }
      ro.disconnect();
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      controls.dispose();
      disposeGroup();
      edgeMat.dispose();
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      envTarget.texture.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Structural/geometry changes trigger full rebuild
  useEffect(() => {
    apiRef.current?.rebuild();
  }, [parts, materials, accessories, countertopCutout, width, height, depth, elevation, explode, highlightBox]);

  // Open/close toggle animates smoothly without tearing down meshes
  useEffect(() => {
    apiRef.current?.setOpenTarget(doorsOpen ? 1 : 0);
  }, [doorsOpen]);

  useEffect(() => {
    apiRef.current?.updateTheme();
  }, [dark]);

  const handlePresetClick = (preset: MiniCameraPreset) => {
    setLocalPreset(preset);
    onCameraPresetChange?.(preset);
    apiRef.current?.applyCameraPreset(preset);
  };

  // 2D front elevation fallback if WebGL is unavailable or context lost
  const fallbackParts = useMemo(
    () => parts.filter((p) => p.role !== 'back' && p.role !== 'drawerBox'),
    [parts]
  );

  if (fallback2D) {
    return (
      <div
        className="flex h-full w-full items-center justify-center rounded-[4px] border p-4"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        dir="ltr"
      >
        <svg viewBox={`-40 -40 ${width + 80} ${height + 80}`} className="h-full max-h-[360px] w-full">
          {fallbackParts.map((p, idx) => {
            const isFront = p.role === 'door' || p.role === 'drawerFront';
            return (
              <rect
                key={`${p.id}-${idx}`}
                x={p.mesh.pos[0]}
                y={height - p.mesh.pos[1] - p.mesh.size[1]}
                width={Math.max(4, p.mesh.size[0])}
                height={Math.max(4, p.mesh.size[1])}
                fill={isFront ? 'rgba(30,91,107,0.22)' : 'rgba(180,175,165,0.45)'}
                stroke={isFront ? '#1e5b6b' : '#59564e'}
                strokeWidth={3}
              />
            );
          })}
          {accessories?.map((acc, idx) => (
            <rect
              key={`${acc.slotId}-${idx}`}
              x={acc.box.x}
              y={height - acc.box.y - acc.box.h}
              width={acc.box.w}
              height={acc.box.h}
              fill="rgba(180,54,42,0.18)"
              stroke="#b4362a"
              strokeWidth={3}
              strokeDasharray="12 8"
            />
          ))}
        </svg>
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-[4px] border"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div ref={mountRef} className="h-full w-full" />
      {/* Flat camera angle bar at bottom inside preview (no backdrop-blur over WebGL) */}
      <div
        className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[4px] border p-0.5"
        style={{
          backgroundColor: dark ? 'rgba(24,24,22,0.92)' : 'rgba(255,255,255,0.92)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {PRESET_BUTTONS.map((btn) => {
          const active = activePreset === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => handlePresetClick(btn.id)}
              className="whitespace-nowrap rounded-[3px] px-2 py-0.5 text-[10px] font-medium transition-colors"
              style={
                active
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              {btn.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
