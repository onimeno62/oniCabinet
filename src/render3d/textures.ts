import * as THREE from 'three';
import type { Material as CabMaterial } from '../core/model/types';

function seededNoise(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function makeWoodCanvasTexture(baseHex: string, maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = new THREE.Color(baseHex);
  const r = Math.round(base.r * 255);
  const g = Math.round(base.g * 255);
  const b = Math.round(base.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical wood grain fibers
  for (let x = 0; x < size; x += 1) {
    const wave =
      Math.sin(x * 0.09) * 0.35 +
      Math.sin(x * 0.27 + 1.3) * 0.25 +
      (seededNoise(x, 3) - 0.5) * 0.4;
    const delta = Math.round(wave * 24);
    ctx.fillStyle = `rgba(${Math.max(0, r + delta)},${Math.max(0, g + delta)},${Math.max(0, b + delta)},0.32)`;
    ctx.fillRect(x, 0, 1, size);
  }

  // Fine organic streaks
  for (let i = 0; i < 420; i++) {
    const px = seededNoise(i, 1) * size;
    const py = seededNoise(i, 2) * size;
    const len = 40 + seededNoise(i, 3) * 140;
    const dark = seededNoise(i, 4) > 0.4;
    ctx.fillStyle = dark ? 'rgba(55, 36, 18, 0.08)' : 'rgba(255, 240, 215, 0.06)';
    ctx.fillRect(px, py, 1.5, len);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeStoneCanvasTexture(baseHex: string, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const px = seededNoise(i, 10) * size;
    const py = seededNoise(i, 20) * size;
    const sz = 1 + seededNoise(i, 30) * 2.5;
    const tone = seededNoise(i, 40) > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(80,78,72,0.12)';
    ctx.fillStyle = tone;
    ctx.fillRect(px, py, sz, sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAniso;
  return tex;
}

export function makeFloorTileTexture(dark: boolean, maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = dark ? '#242422' : '#e6e3dc';
  ctx.fillRect(0, 0, size, size);

  // Subtle speckle on ceramic tile
  for (let i = 0; i < 900; i++) {
    const x = seededNoise(i, 7) * size;
    const y = seededNoise(i, 8) * size;
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.025)' : 'rgba(30,29,26,0.028)';
    ctx.fillRect(x, y, 3, 3);
  }

  // Grout lines (2x2 tiles per repeat = 1.2m)
  ctx.strokeStyle = dark ? '#1a1a18' : '#d2cec4';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, size / 2, size / 2);
  ctx.strokeRect(size / 2, 0, size / 2, size / 2);
  ctx.strokeRect(0, size / 2, size / 2, size / 2);
  ctx.strokeRect(size / 2, size / 2, size / 2, size / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCabinetMaterial(
  mat: CabMaterial,
  maxAniso: number,
  ownedTextures: THREE.Texture[]
): THREE.MeshPhysicalMaterial {
  if (mat.finish === 'wood') {
    const map = makeWoodCanvasTexture(mat.color, maxAniso);
    ownedTextures.push(map);
    return new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.58,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.5,
    });
  }
  if (mat.finish === 'gloss') {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(mat.color),
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
    });
  }
  if (mat.finish === 'stone') {
    const map = makeStoneCanvasTexture(mat.color, maxAniso);
    ownedTextures.push(map);
    return new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.32,
      metalness: 0.02,
      clearcoat: 0.25,
      clearcoatRoughness: 0.25,
    });
  }
  if (mat.finish === 'hdf') {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(mat.color),
      roughness: 0.85,
      metalness: 0.0,
    });
  }
  // Matte melamine / acryl
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(mat.color),
    roughness: 0.62,
    metalness: 0.0,
    clearcoat: 0.05,
    clearcoatRoughness: 0.6,
  });
}
