import * as THREE from 'three';
import type { Part, Room, UnitTemplate } from '../core/model/types';
import { getRoomBounds } from '../core/room/geometry';

const SCALE = 0.001;

export interface LightingOptions {
  /** Soft warm ceiling downlights & volumetric cones */
  ceilingSpots: boolean;
  /** Cabinet interior LED strips + under-cabinet task wash */
  interiorLights: boolean;
  /** Warm moody evening ambiance so spotlights & LEDs pop */
  eveningMode: boolean;
  dark: boolean;
  isSoftwareGl: boolean;
  /** Budget tracker to avoid exceeding WebGL point/spot uniform limits */
  remainingPointLights: number;
  ownedDisposables: Array<{ dispose: () => void }>;
}

/**
 * Generates a soft rectangular ambient occlusion shadow texture (dark center -> transparent edge).
 * Zero external files — purely procedural 2D canvas.
 */
export function createSoftRectShadowTexture(
  strength = 0.52
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const pad = 34;
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.14,
      size / 2,
      size / 2,
      size * 0.52
    );
    grad.addColorStop(0, `rgba(18,16,14,${strength})`);
    grad.addColorStop(0.55, `rgba(18,16,14,${strength * 0.55})`);
    grad.addColorStop(0.82, `rgba(18,16,14,${strength * 0.16})`);
    grad.addColorStop(1, 'rgba(18,16,14,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Extra crisp dark core right under cabinet footprint for tight contact AO
    ctx.fillStyle = `rgba(14,12,10,${strength * 0.34})`;
    ctx.filter = 'blur(12px)';
    ctx.fillRect(pad, pad, size - pad * 2, size - pad * 2);
    ctx.filter = 'none';
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a vertical fade texture for subtle volumetric light cones & under-cabinet LED wash.
 */
export function createLightConeTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,232,190,0.92)');
    grad.addColorStop(0.28, 'rgba(255,226,174,0.42)');
    grad.addColorStop(0.7, 'rgba(255,220,165,0.12)');
    grad.addColorStop(1, 'rgba(255,215,155,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a radial warm wash decal for under-cabinet backsplash illumination.
 */
export function createWarmWashTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(w / 2, 0, 8, w / 2, 22, h * 0.96);
    grad.addColorStop(0, 'rgba(255,228,176,0.95)');
    grad.addColorStop(0.45, 'rgba(255,218,158,0.42)');
    grad.addColorStop(1, 'rgba(255,212,148,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds subtle ambient contact shadows directly beneath and behind a cabinet unit.
 * Works identically on GPU and software WebGL so every unit sits firmly grounded.
 */
export function buildUnitAmbientShadows(
  unitW: number,
  unitH: number,
  unitD: number,
  isFloorUnit: boolean,
  isWallUnit: boolean,
  shadowTex: THREE.CanvasTexture,
  eveningMode: boolean,
  ownedDisposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  const baseOpacity = eveningMode ? 0.62 : 0.44;

  // Floor contact AO shadow directly under base / tall / wardrobe cabinets
  if (isFloorUnit) {
    const padX = 0.24;
    const padZ = 0.28;
    const geo = new THREE.PlaneGeometry(unitW + padX, unitD + padZ);
    const mat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: baseOpacity,
    });
    ownedDisposables.push(geo, mat);
    const plane = new THREE.Mesh(geo, mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(unitW / 2, 0.0025, unitD / 2 + 0.05);
    group.add(plane);
  }

  // Soft back-wall crease ambient shadow directly behind the unit
  const backGeo = new THREE.PlaneGeometry(unitW + 0.16, unitH + 0.12);
  const backMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: isWallUnit ? baseOpacity * 0.62 : baseOpacity * 0.45,
  });
  ownedDisposables.push(backGeo, backMat);
  const backPlane = new THREE.Mesh(backGeo, backMat);
  backPlane.position.set(unitW / 2, unitH / 2, 0.002);
  group.add(backPlane);

  // Wall-cabinet drop shadow projected gently below onto the backsplash
  if (isWallUnit) {
    const dropGeo = new THREE.PlaneGeometry(unitW + 0.1, 0.22);
    const dropMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: eveningMode ? 0.22 : 0.34,
    });
    ownedDisposables.push(dropGeo, dropMat);
    const dropPlane = new THREE.Mesh(dropGeo, dropMat);
    dropPlane.position.set(unitW / 2, -0.075, 0.015);
    group.add(dropPlane);
  }

  return group;
}

/**
 * Builds warm cabinet interior LED strip lighting (and under-cabinet task wash for wall units).
 */
export function buildCabinetLightingGroup(
  unitW: number,
  unitH: number,
  unitD: number,
  parts: Part[],
  tpl: UnitTemplate | undefined,
  doorsOpen: boolean,
  coneTex: THREE.CanvasTexture,
  washTex: THREE.CanvasTexture,
  opts: LightingOptions
): THREE.Group {
  const group = new THREE.Group();
  if (!opts.interiorLights) return group;

  const sideParts = parts.filter((p) => p.role === 'side');
  if (sideParts.length === 0) return group;

  const bodyT = sideParts[0].mesh.size[0] * SCALE;
  const innerMinY = Math.min(...sideParts.map((p) => p.mesh.pos[1])) * SCALE + bodyT;
  const innerMaxY = Math.max(...sideParts.map((p) => p.mesh.pos[1] + p.mesh.size[1])) * SCALE - bodyT;
  const innerH = innerMaxY - innerMinY;
  const innerW = Math.max(0.12, unitW - bodyT * 2 - 0.016);

  const isWall = tpl?.category === 'wall';
  const isTall = tpl?.category === 'tall' || tpl?.category === 'wardrobe';
  const hasInterior = isWall || isTall || tpl?.appliance === 'oven' || Boolean(tpl?.accessories?.length);

  const aluMat = new THREE.MeshStandardMaterial({
    color: '#9aa0a6',
    metalness: 0.85,
    roughness: 0.28,
  });
  const ledIntensity = opts.eveningMode ? 3.2 : 2.1;
  const ledMat = new THREE.MeshStandardMaterial({
    color: '#fff9eb',
    emissive: new THREE.Color('#ffdaa0'),
    emissiveIntensity: doorsOpen ? ledIntensity * 1.15 : ledIntensity * 0.72,
    roughness: 0.2,
  });
  opts.ownedDisposables.push(aluMat, ledMat);

  // Recessed interior LED strip along the upper front interior rail
  if (hasInterior && innerH > 0.22) {
    const stripGeo = new THREE.BoxGeometry(innerW, 0.008, 0.016);
    const diffuserGeo = new THREE.BoxGeometry(innerW - 0.01, 0.005, 0.012);
    opts.ownedDisposables.push(stripGeo, diffuserGeo);

    const railZ = Math.max(0.08, unitD - 0.058);
    const stripMesh = new THREE.Mesh(stripGeo, aluMat);
    stripMesh.position.set(unitW / 2, innerMaxY - 0.005, railZ);
    group.add(stripMesh);

    const diffuser = new THREE.Mesh(diffuserGeo, ledMat);
    diffuser.position.set(unitW / 2, innerMaxY - 0.0085, railZ);
    group.add(diffuser);

    // Tall cabinets & wardrobes get twin vertical recessed side LED channels
    if (isTall && innerH > 1.2) {
      const vGeo = new THREE.BoxGeometry(0.008, innerH - 0.06, 0.012);
      opts.ownedDisposables.push(vGeo);
      for (const sideX of [bodyT + 0.006, unitW - bodyT - 0.006]) {
        const vStrip = new THREE.Mesh(vGeo, ledMat);
        vStrip.position.set(sideX, innerMinY + innerH / 2, unitD - 0.055);
        group.add(vStrip);
      }
    }

    // Soft additive interior warm back-wall glow card (zero shader cost, works on software GL)
    if (doorsOpen || opts.eveningMode) {
      const glowH = Math.min(innerH - 0.02, 0.56);
      const glowGeo = new THREE.PlaneGeometry(innerW, glowH);
      const glowMat = new THREE.MeshBasicMaterial({
        map: coneTex,
        color: '#ffdfaa',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: doorsOpen ? (opts.eveningMode ? 0.34 : 0.2) : 0.1,
      });
      opts.ownedDisposables.push(glowGeo, glowMat);
      const glowPlane = new THREE.Mesh(glowGeo, glowMat);
      glowPlane.position.set(unitW / 2, innerMaxY - glowH / 2 - 0.004, 0.035);
      group.add(glowPlane);
    }

    // Real warm interior PointLight for open cabinets (budget-capped to stay fast everywhere)
    if (doorsOpen && opts.remainingPointLights > 0) {
      opts.remainingPointLights -= 1;
      const pLight = new THREE.PointLight(
        '#ffe4b8',
        opts.eveningMode ? 1.55 : 0.85,
        isTall ? 2.2 : 1.4,
        2
      );
      pLight.position.set(unitW / 2, innerMaxY - 0.08, Math.max(0.14, unitD * 0.58));
      group.add(pLight);
    }
  }

  // Under-cabinet linear task LED beneath wall units illuminating backsplash & stone countertop
  if (isWall) {
    const stripW = Math.max(0.18, unitW - 0.06);
    const barGeo = new THREE.BoxGeometry(stripW, 0.008, 0.018);
    const bar = new THREE.Mesh(barGeo, aluMat);
    bar.position.set(unitW / 2, -0.004, 0.065);
    group.add(bar);

    const lensGeo = new THREE.BoxGeometry(stripW - 0.01, 0.005, 0.014);
    const lens = new THREE.Mesh(lensGeo, ledMat);
    lens.position.set(unitW / 2, -0.0075, 0.065);
    group.add(lens);
    opts.ownedDisposables.push(barGeo, lensGeo);

    // Warm soft radial wash projected down the backsplash wall right under the cabinet
    const washGeo = new THREE.PlaneGeometry(unitW * 1.18, 0.46);
    const washMat = new THREE.MeshBasicMaterial({
      map: washTex,
      color: '#ffdfaa',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: opts.eveningMode ? 0.56 : 0.24,
    });
    opts.ownedDisposables.push(washGeo, washMat);
    const washPlane = new THREE.Mesh(washGeo, washMat);
    washPlane.position.set(unitW / 2, -0.23, 0.018);
    group.add(washPlane);

    // Real downward warm task PointLight beneath wall unit (budget-capped)
    if (opts.remainingPointLights > 0) {
      opts.remainingPointLights -= 1;
      const taskLight = new THREE.PointLight(
        '#ffe5bc',
        opts.eveningMode ? 1.65 : 0.72,
        1.75,
        2
      );
      taskLight.position.set(unitW / 2, -0.06, 0.19);
      group.add(taskLight);
    }
  }

  return group;
}

/**
 * Builds architectural recessed ceiling spotlight track & fixtures with real SpotLights
 * and subtle volumetric light cones aimed toward the countertop/kitchen work zone.
 */
export function buildCeilingSpotlightsGroup(
  room: Room,
  coneTex: THREE.CanvasTexture,
  opts: LightingOptions
): THREE.Group {
  const group = new THREE.Group();
  if (!opts.ceilingSpots) return group;

  const b = getRoomBounds(room);
  const minX = b.minX * SCALE;
  const maxX = b.maxX * SCALE;
  const minZ = b.minZ * SCALE;
  const maxZ = b.maxZ * SCALE;
  const roomW = Math.max(2.0, maxX - minX);
  const roomD = Math.max(2.0, maxZ - minZ);
  const ceilY = Math.max(2.3, room.ceilingHeight * SCALE);
  const cx = (minX + maxX) / 2;

  // Slim matte anodized track rail suspended slightly below ceiling height along main run
  const trackZ = minZ + Math.min(0.95, roomD * 0.36);
  const trackLen = Math.max(1.2, roomW - 0.55);

  const trackMat = new THREE.MeshStandardMaterial({
    color: opts.dark ? '#232426' : '#323437',
    metalness: 0.78,
    roughness: 0.32,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: opts.dark ? '#38393c' : '#262729',
    metalness: 0.85,
    roughness: 0.25,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fff8ea',
    emissive: new THREE.Color('#ffdca4'),
    emissiveIntensity: opts.eveningMode ? 3.8 : 2.6,
    roughness: 0.15,
  });
  opts.ownedDisposables.push(trackMat, bezelMat, bulbMat);

  const trackGeo = new THREE.BoxGeometry(trackLen, 0.022, 0.042);
  opts.ownedDisposables.push(trackGeo);
  const trackMesh = new THREE.Mesh(trackGeo, trackMat);
  trackMesh.position.set(cx, ceilY - 0.015, trackZ);
  group.add(trackMesh);

  // Determine 3 or 4 evenly spaced recessed ceiling spotlight positions
  const spotCount = roomW >= 3.2 ? 4 : 3;
  const fixtureGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.036, 20);
  const ringGeo = new THREE.TorusGeometry(0.048, 0.006, 8, 22);
  const lensGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.006, 18);
  const coneGeo = new THREE.CylinderGeometry(0.038, 0.56, ceilY - 0.88, 24, 1, true);
  opts.ownedDisposables.push(fixtureGeo, ringGeo, lensGeo, coneGeo);

  const coneOpacity = opts.eveningMode ? 0.11 : opts.dark ? 0.075 : 0.035;
  const coneMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    color: '#ffdfaa',
    transparent: true,
    opacity: coneOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  opts.ownedDisposables.push(coneMat);

  const spotIntensity = opts.eveningMode ? 4.4 : 2.1;

  for (let i = 0; i < spotCount; i++) {
    const sx = cx - trackLen * 0.4 + (i * (trackLen * 0.8)) / (spotCount - 1);

    const fixture = new THREE.Group();
    fixture.position.set(sx, ceilY - 0.03, trackZ);

    const can = new THREE.Mesh(fixtureGeo, bezelMat);
    fixture.add(can);

    const ring = new THREE.Mesh(ringGeo, trackMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.017;
    fixture.add(ring);

    const lens = new THREE.Mesh(lensGeo, bulbMat);
    lens.position.y = -0.018;
    fixture.add(lens);

    group.add(fixture);

    // Subtle volumetric light beam cone sweeping down toward worktop
    const cone = new THREE.Mesh(coneGeo, coneMat);
    const coneLen = ceilY - 0.88;
    cone.position.set(sx, ceilY - 0.035 - coneLen / 2, trackZ - 0.08);
    cone.rotation.x = THREE.MathUtils.degToRad(5.5);
    group.add(cone);

    // Real SpotLight (shadow casting enabled on outer 2 lights when GPU available, keeping <= 3 total casters)
    const spot = new THREE.SpotLight('#ffebd0', spotIntensity, ceilY * 2.4, Math.PI / 5.2, 0.65, 1.55);
    spot.position.set(sx, ceilY - 0.04, trackZ);
    spot.target.position.set(sx, 0.85, trackZ - 0.36);

    if (!opts.isSoftwareGl && (i === 0 || i === spotCount - 1)) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.camera.near = 0.4;
      spot.shadow.camera.far = ceilY + 2.2;
      spot.shadow.bias = -0.0004;
      spot.shadow.normalBias = 0.02;
    }

    group.add(spot);
    group.add(spot.target);
  }

  return group;
}
