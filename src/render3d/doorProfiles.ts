import * as THREE from 'three';
import type { DoorProfileStyle, PanelDef } from '../core/model/types';

export interface StyledFrontResult {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
}

interface Disposable {
  dispose: () => void;
}

/**
 * Builds crisp, multi-part 3D cabinet front geometry for:
 *  - 'flat'         : Modern slab door with bar handle
 *  - 'shaker'       : Recessed CNC panel with raised rails & stiles + classic knob/bar pull
 *  - 'glass-alu'    : Slim anodized aluminum frame with translucent smoked reflective glass
 *  - 'gola'         : Handleless slab front with recessed dark aluminum Gola/J-pull channel
 *  - 'push-to-open' : Pure minimalist handleless front
 */
export function buildStyledFrontGroup(
  baseGeo: THREE.BufferGeometry,
  wM: number,
  hM: number,
  dM: number,
  mat: THREE.Material,
  frontKind: PanelDef['frontKind'],
  doorProfile: DoorProfileStyle,
  isUpper: boolean,
  isTall: boolean,
  placementId: string,
  handleMat: THREE.Material,
  edgeLineMat: THREE.LineBasicMaterial,
  isSoftwareGl: boolean,
  ownedDisposables: Disposable[]
): StyledFrontResult {
  const group = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];

  const registerMesh = (mesh: THREE.Mesh, cast = true) => {
    mesh.castShadow = !isSoftwareGl && cast;
    mesh.receiveShadow = true;
    mesh.userData.placementId = placementId;
    hitMeshes.push(mesh);
    group.add(mesh);
  };

  // --- 1. GLASS VITRINE (Anodized aluminum perimeter frame + smoked reflective glass) ---
  if (doorProfile === 'glass-alu' && wM > 0.08 && hM > 0.08) {
    const fw = Math.min(0.026, wM * 0.14, hM * 0.14);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x3b3f44,
      metalness: 0.78,
      roughness: 0.34,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xc8d9df,
      metalness: 0.08,
      roughness: 0.07,
      transparent: true,
      opacity: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.9,
      depthWrite: false,
    });
    ownedDisposables.push(frameMat, glassMat);

    // 4 frame rails/stiles
    const topGeo = new THREE.BoxGeometry(wM, fw, dM);
    const sideGeo = new THREE.BoxGeometry(fw, Math.max(0.01, hM - 2 * fw), dM);
    const glassGeo = new THREE.BoxGeometry(
      Math.max(0.01, wM - 2 * fw + 0.004),
      Math.max(0.01, hM - 2 * fw + 0.004),
      0.005
    );
    ownedDisposables.push(topGeo, sideGeo, glassGeo);

    const topMesh = new THREE.Mesh(topGeo, frameMat);
    topMesh.position.set(0, hM / 2 - fw / 2, 0);
    registerMesh(topMesh);

    const botMesh = new THREE.Mesh(topGeo, frameMat);
    botMesh.position.set(0, -hM / 2 + fw / 2, 0);
    registerMesh(botMesh);

    const leftMesh = new THREE.Mesh(sideGeo, frameMat);
    leftMesh.position.set(-wM / 2 + fw / 2, 0, 0);
    registerMesh(leftMesh);

    const rightMesh = new THREE.Mesh(sideGeo, frameMat);
    rightMesh.position.set(wM / 2 - fw / 2, 0, 0);
    registerMesh(rightMesh);

    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.set(0, 0, dM * 0.1);
    glassMesh.userData.placementId = placementId;
    glassMesh.castShadow = false;
    hitMeshes.push(glassMesh);
    group.add(glassMesh);

    // Subtle slim outline around aluminum frame
    const edgeGeo = new THREE.EdgesGeometry(baseGeo);
    ownedDisposables.push(edgeGeo);
    group.add(new THREE.LineSegments(edgeGeo, edgeLineMat));

    // Integrated slim finger-pull handle on vitrine frame
    if (frontKind === 'doorLeft' || frontKind === 'doorRight') {
      const hGeo = new THREE.BoxGeometry(0.01, Math.min(0.14, hM * 0.22), 0.018);
      ownedDisposables.push(hGeo);
      const hy = isUpper ? -hM * 0.32 : isTall ? 0 : hM * 0.28;
      const hx = frontKind === 'doorLeft' ? wM / 2 - fw / 2 : -wM / 2 + fw / 2;
      const hMesh = new THREE.Mesh(hGeo, frameMat);
      hMesh.position.set(hx, hy, dM / 2 + 0.01);
      group.add(hMesh);
    }

    return { group, hitMeshes };
  }

  // --- 2. SHAKER / NEOCLASSICAL (Recessed inner panel + 4 crisp raised frame members) ---
  if (doorProfile === 'shaker' && wM > 0.14 && hM > 0.14) {
    const rw = Math.min(0.062, wM * 0.22, hM * 0.24);
    const frameThick = Math.max(0.006, dM * 0.38);
    const backThick = Math.max(0.008, dM - frameThick);

    const backGeo = new THREE.BoxGeometry(wM, hM, backThick);
    const topGeo = new THREE.BoxGeometry(wM, rw, frameThick);
    const sideGeo = new THREE.BoxGeometry(rw, Math.max(0.01, hM - 2 * rw), frameThick);
    ownedDisposables.push(backGeo, topGeo, sideGeo);

    const backMesh = new THREE.Mesh(backGeo, mat);
    backMesh.position.set(0, 0, -dM / 2 + backThick / 2);
    registerMesh(backMesh);

    const fz = dM / 2 - frameThick / 2;
    const topRail = new THREE.Mesh(topGeo, mat);
    topRail.position.set(0, hM / 2 - rw / 2, fz);
    registerMesh(topRail);

    const botRail = new THREE.Mesh(topGeo, mat);
    botRail.position.set(0, -hM / 2 + rw / 2, fz);
    registerMesh(botRail);

    const leftStile = new THREE.Mesh(sideGeo, mat);
    leftStile.position.set(-wM / 2 + rw / 2, 0, fz);
    registerMesh(leftStile);

    const rightStile = new THREE.Mesh(sideGeo, mat);
    rightStile.position.set(wM / 2 - rw / 2, 0, fz);
    registerMesh(rightStile);

    // Outer seam + crisp inner recessed pocket shadow frame
    const outerEdges = new THREE.EdgesGeometry(baseGeo);
    const innerBox = new THREE.BoxGeometry(
      Math.max(0.02, wM - 2 * rw),
      Math.max(0.02, hM - 2 * rw),
      frameThick
    );
    const innerEdges = new THREE.EdgesGeometry(innerBox);
    innerBox.dispose();
    ownedDisposables.push(outerEdges, innerEdges);

    group.add(new THREE.LineSegments(outerEdges, edgeLineMat));
    const innerLines = new THREE.LineSegments(innerEdges, edgeLineMat);
    innerLines.position.z = fz;
    group.add(innerLines);

    // Classic satin brass/nickel hardware
    const knobMat = new THREE.MeshStandardMaterial({
      color: 0xc2a266,
      metalness: 0.85,
      roughness: 0.28,
    });
    ownedDisposables.push(knobMat);

    if (frontKind === 'drawer') {
      const pullGeo = new THREE.BoxGeometry(Math.min(0.16, wM * 0.3), 0.016, 0.024);
      ownedDisposables.push(pullGeo);
      const pull = new THREE.Mesh(pullGeo, knobMat);
      pull.position.set(0, 0, dM / 2 + 0.014);
      group.add(pull);
    } else if (frontKind === 'doorLeft' || frontKind === 'doorRight') {
      const knobGeo = new THREE.CylinderGeometry(0.014, 0.01, 0.022, 16);
      ownedDisposables.push(knobGeo);
      const knob = new THREE.Mesh(knobGeo, knobMat);
      knob.rotation.x = Math.PI / 2;
      const hy = isUpper ? -hM * 0.32 : isTall ? 0 : hM * 0.3;
      const hx = frontKind === 'doorLeft' ? wM / 2 - rw / 2 : -wM / 2 + rw / 2;
      knob.position.set(hx, hy, dM / 2 + 0.012);
      group.add(knob);
    }

    return { group, hitMeshes };
  }

  // --- 3. FLAT / GOLA / PUSH-TO-OPEN (Clean full slab base) ---
  const mainMesh = new THREE.Mesh(baseGeo, mat);
  registerMesh(mainMesh);
  const edgeGeo = new THREE.EdgesGeometry(baseGeo);
  ownedDisposables.push(edgeGeo);
  group.add(new THREE.LineSegments(edgeGeo, edgeLineMat));

  if (doorProfile === 'gola') {
    // Recessed brushed dark-aluminum J-pull / Gola grip channel strip
    const golaMat = new THREE.MeshStandardMaterial({
      color: 0x2a2d30,
      metalness: 0.72,
      roughness: 0.38,
    });
    const chH = 0.022;
    const chGeo = new THREE.BoxGeometry(wM, chH, 0.012);
    ownedDisposables.push(golaMat, chGeo);
    const channel = new THREE.Mesh(chGeo, golaMat);
    const cy = isUpper ? -hM / 2 + chH / 2 : hM / 2 - chH / 2;
    channel.position.set(0, cy, dM / 2 - 0.002);
    group.add(channel);

    // Thin anodized bevel highlight lip
    const lipGeo = new THREE.BoxGeometry(wM, 0.004, 0.014);
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0x7b8085,
      metalness: 0.85,
      roughness: 0.25,
    });
    ownedDisposables.push(lipGeo, lipMat);
    const lip = new THREE.Mesh(lipGeo, lipMat);
    lip.position.set(0, isUpper ? -hM / 2 + chH : hM / 2 - chH, dM / 2 + 0.001);
    group.add(lip);

    return { group, hitMeshes };
  }

  if (doorProfile === 'push-to-open') {
    // Completely pure minimalist handleless slab
    return { group, hitMeshes };
  }

  // --- 4. FLAT (Default slab + modern brushed bar handle) ---
  if (frontKind === 'drawer') {
    const hGeo = new THREE.BoxGeometry(Math.min(0.22, wM * 0.36), 0.012, 0.022);
    ownedDisposables.push(hGeo);
    const hMesh = new THREE.Mesh(hGeo, handleMat);
    hMesh.position.set(0, hM * 0.14, dM / 2 + 0.014);
    group.add(hMesh);
  } else if (frontKind === 'doorLeft') {
    const hGeo = new THREE.BoxGeometry(0.012, Math.min(0.18, hM * 0.26), 0.022);
    ownedDisposables.push(hGeo);
    const hMesh = new THREE.Mesh(hGeo, handleMat);
    const hy = isUpper ? -hM * 0.32 : isTall ? 0 : hM * 0.28;
    hMesh.position.set(wM / 2 - 0.034, hy, dM / 2 + 0.014);
    group.add(hMesh);
  } else if (frontKind === 'doorRight') {
    const hGeo = new THREE.BoxGeometry(0.012, Math.min(0.18, hM * 0.26), 0.022);
    ownedDisposables.push(hGeo);
    const hMesh = new THREE.Mesh(hGeo, handleMat);
    const hy = isUpper ? -hM * 0.32 : isTall ? 0 : hM * 0.28;
    hMesh.position.set(-wM / 2 + 0.034, hy, dM / 2 + 0.014);
    group.add(hMesh);
  }

  return { group, hitMeshes };
}
