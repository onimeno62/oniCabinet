import * as THREE from 'three';
import { getApplianceCutoutSpec, type ApplianceCutoutKind } from '../core/room/cutouts';

export type ApplianceKind = ApplianceCutoutKind;

export type SlabHole =
  | { kind: 'rect'; x: number; z: number; w: number; d: number; r: number }
  | { kind: 'circle'; cx: number; cz: number; radius: number };

const MM = 0.001;

function makeRoundedRectPathCW(x: number, y: number, w: number, h: number, radius: number): THREE.Path {
  const r = Math.min(Math.max(0.002, radius), w / 2 - 0.002, h / 2 - 0.002);
  const p = new THREE.Path();
  // Start bottom-left, travel clockwise: up -> right -> down -> left
  p.moveTo(x + r, y);
  p.quadraticCurveTo(x, y, x, y + r);
  p.lineTo(x, y + h - r);
  p.quadraticCurveTo(x, y + h, x + r, y + h);
  p.lineTo(x + w - r, y + h);
  p.quadraticCurveTo(x + w, y + h, x + w, y + h - r);
  p.lineTo(x + w, y + r);
  p.quadraticCurveTo(x + w, y, x + w - r, y);
  p.closePath();
  return p;
}

/**
 * Builds an extruded horizontal slab (countertop / hood bottom / hood top) centered at (0,0,0)
 * like BoxGeometry(wM, hM, dM), with a real punched rectangular or circular cutout hole.
 * Hole coordinates are relative to the slab's own [0..wM, 0..dM] back-left corner.
 */
export function buildMultiCutoutSlabGeometry(
  wM: number,
  hM: number,
  dM: number,
  holes: SlabHole[]
): THREE.BufferGeometry {
  // Keep outer slab strictly CCW in 2D (x ∈ [0, wM], y ∈ [-dM, 0]) so rotateX(-PI/2) maps y→-z → z∈[0, dM]
  const shape = new THREE.Shape();
  shape.moveTo(0, -dM);
  shape.lineTo(wM, -dM);
  shape.lineTo(wM, 0);
  shape.lineTo(0, 0);
  shape.closePath();

  const margin = 0.014;
  for (const hole of holes) {
    if (hole.kind === 'rect') {
      const hx = Math.max(margin, Math.min(wM - margin - 0.04, hole.x));
      const hz = Math.max(margin, Math.min(dM - margin - 0.04, hole.z));
      const hw = Math.max(0.04, Math.min(wM - hx - margin, hole.w));
      const hd = Math.max(0.04, Math.min(dM - hz - margin, hole.d));
      // Map Z ∈ [hz, hz + hd] to 2D Y ∈ [-(hz + hd), -hz]
      shape.holes.push(makeRoundedRectPathCW(hx, -(hz + hd), hw, hd, hole.r));
    } else {
      const maxR = Math.max(0.02, Math.min(wM, dM) / 2 - margin);
      const r = Math.min(hole.radius, maxR);
      const cx = Math.max(r + margin, Math.min(wM - r - margin, hole.cx));
      const cy = -Math.max(r + margin, Math.min(dM - r - margin, hole.cz));
      const circle = new THREE.Path();
      circle.absarc(cx, cy, r, 0, Math.PI * 2, true); // CW hole
      shape.holes.push(circle);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: hM,
    bevelEnabled: false,
    curveSegments: 20,
    steps: 1,
  });

  // Rotate so extrusion axis +Z points upward along +Y, and Y ∈ [-dM, 0] maps to Z ∈ [0, dM]
  geo.rotateX(-Math.PI / 2);
  // Center like BoxGeometry(wM, hM, dM)
  geo.translate(-wM / 2, -hM / 2, -dM / 2);

  // Normalize planar UVs so stone/melamine CanvasTextures scale naturally across top/bottom faces
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const safeW = Math.max(0.001, wM);
  const safeD = Math.max(0.001, dM);
  const safeH = Math.max(0.001, hM);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + safeW / 2;
    const y = pos.getY(i) + safeH / 2;
    const z = pos.getZ(i) + safeD / 2;
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.5) {
      uv.setXY(i, x / safeW, z / safeD);
    } else if (Math.abs(norm.getZ(i)) > 0.5) {
      uv.setXY(i, x / safeW, y / safeH);
    } else {
      uv.setXY(i, z / safeD, y / safeH);
    }
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function buildCutoutSlabGeometry(
  wM: number,
  hM: number,
  dM: number,
  hole: SlabHole
): THREE.BufferGeometry {
  return buildMultiCutoutSlabGeometry(wM, hM, dM, [hole]);
}

/**
 * Builds procedural multi-part architectural appliance models in unit-local space (meters).
 * Origin matches the cabinet placement corner: [0..unitW, 0..unitH, 0..unitD].
 */
export function buildApplianceGroup(
  kind: ApplianceKind,
  unitW: number,
  unitH: number,
  unitD: number,
  counterT: number,
  plinthY: number,
  isSoftwareGl: boolean,
  ownedDisposables: Array<{ dispose: () => void }>,
  counterOverhang = 0.03
): THREE.Group {
  const group = new THREE.Group();
  group.name = `appliance-${kind}`;

  const regMat = <T extends THREE.Material>(m: T): T => {
    ownedDisposables.push(m);
    return m;
  };
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedDisposables.push(g);
    return g;
  };

  const steelMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: '#cfd4d8',
      metalness: 0.92,
      roughness: 0.24,
      clearcoat: 0.15,
    })
  );
  const basinWallMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: '#8f969c',
      metalness: 0.86,
      roughness: 0.34,
      side: THREE.DoubleSide,
    })
  );
  const darkSteelMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: '#464a4f',
      metalness: 0.88,
      roughness: 0.34,
    })
  );
  const blackGlassMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: '#121417',
      metalness: 0.25,
      roughness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
    })
  );
  const castIronMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#202124',
      metalness: 0.65,
      roughness: 0.72,
    })
  );
  const cavityMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#1a1c1f',
      metalness: 0.25,
      roughness: 0.6,
    })
  );
  const cutEdgeTrimMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#2b2d30',
      metalness: 0.45,
      roughness: 0.55,
    })
  );
  const ledMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#fff6df',
      emissive: new THREE.Color('#ffe8b8'),
      emissiveIntensity: 1.8,
      roughness: 0.3,
    })
  );

  const spec = getApplianceCutoutSpec(kind, unitW / MM, unitD / MM, counterOverhang / MM);
  const cx = unitW / 2;
  const topY = unitH; // countertop upper surface

  if (kind === 'sink') {
    const rimW = spec.outer.w * MM;
    const rimD = spec.outer.d * MM;
    const rimX = spec.outer.x * MM;
    const rimZ = spec.outer.z * MM;
    const zCenter = rimZ + rimD / 2;

    const cutW = spec.cutout.w * MM;
    const cutD = spec.cutout.d * MM;
    const cutX = spec.cutout.x * MM;
    const cutZ = spec.cutout.z * MM;
    const rimT = 0.007;

    // Outer stainless flange frame WITH real cutout hole so bowls drop cleanly through
    const rimFrameGeo = regGeo(
      buildCutoutSlabGeometry(rimW, rimT, rimD, {
        kind: 'rect',
        x: cutX - rimX,
        z: cutZ - rimZ,
        w: cutW,
        d: cutD,
        r: spec.cutout.radius * MM,
      })
    );
    const rimPlate = new THREE.Mesh(rimFrameGeo, steelMat);
    rimPlate.position.set(cx, topY + rimT / 2 + 0.001, zCenter);
    rimPlate.receiveShadow = true;
    rimPlate.castShadow = !isSoftwareGl;
    group.add(rimPlate);

    // Real recessed double stainless bowls dropping downward through the countertop cutout
    const bowlDepth = Math.max(0.145, Math.min(0.195, counterT + 0.14));
    const dividerT = 0.022;
    const bowlW = (cutW - dividerT) / 2;
    const faucetDeckD = 0.052;
    const bowlD = Math.max(0.14, cutD - faucetDeckD);
    const bowlZCenter = cutZ + faucetDeckD + bowlD / 2;
    const wallT = 0.006;

    // Faucet deck strip inside cutout rear edge
    const deck = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(cutW, 0.01, faucetDeckD)),
      steelMat
    );
    deck.position.set(cx, topY - 0.004, cutZ + faucetDeckD / 2);
    deck.receiveShadow = true;
    group.add(deck);

    // Divider bridge between left & right basins
    const divider = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(dividerT, bowlDepth, bowlD)),
      basinWallMat
    );
    divider.position.set(cx, topY - bowlDepth / 2, bowlZCenter);
    group.add(divider);

    // Outer basin wrapper walls (front, back, left, right)
    const frontWall = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(cutW, bowlDepth, wallT)),
      basinWallMat
    );
    frontWall.position.set(cx, topY - bowlDepth / 2, cutZ + cutD - wallT / 2);
    group.add(frontWall);

    const backWall = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(cutW, bowlDepth, wallT)),
      basinWallMat
    );
    backWall.position.set(cx, topY - bowlDepth / 2, cutZ + faucetDeckD + wallT / 2);
    group.add(backWall);

    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(wallT, bowlDepth, bowlD)),
        basinWallMat
      );
      sideWall.position.set(
        cx + side * (cutW / 2 - wallT / 2),
        topY - bowlDepth / 2,
        bowlZCenter
      );
      group.add(sideWall);

      const bx = cx + side * (bowlW / 2 + dividerT / 2);
      const bottom = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(bowlW, wallT, bowlD)),
        darkSteelMat
      );
      bottom.position.set(bx, topY - bowlDepth + wallT / 2, bowlZCenter);
      bottom.receiveShadow = true;
      group.add(bottom);

      // Recessed drain & stainless strainer ring
      const drain = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 18)),
        castIronMat
      );
      drain.position.set(bx, topY - bowlDepth + wallT + 0.002, bowlZCenter - bowlD * 0.14);
      group.add(drain);

      const strainer = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 12)),
        steelMat
      );
      strainer.position.set(bx, topY - bowlDepth + wallT + 0.003, bowlZCenter - bowlD * 0.14);
      group.add(strainer);
    }

    // Faucet mounted cleanly on recessed stainless deck
    const faucetZ = cutZ + faucetDeckD * 0.52;
    const faucetBaseY = topY + 0.001;
    const base = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.022, 0.026, 0.052, 16)),
      steelMat
    );
    base.position.set(cx, faucetBaseY + 0.026, faucetZ);
    base.castShadow = !isSoftwareGl;
    group.add(base);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, faucetBaseY + 0.048, faucetZ),
      new THREE.Vector3(cx, faucetBaseY + 0.25, faucetZ + 0.01),
      new THREE.Vector3(cx, faucetBaseY + 0.31, faucetZ + 0.095),
      new THREE.Vector3(cx, faucetBaseY + 0.26, faucetZ + 0.195),
      new THREE.Vector3(cx, faucetBaseY + 0.185, faucetZ + 0.21),
    ]);
    const spout = new THREE.Mesh(
      regGeo(new THREE.TubeGeometry(curve, 24, 0.01, 10, false)),
      steelMat
    );
    spout.castShadow = !isSoftwareGl;
    group.add(spout);

    const nozzle = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.012, 0.011, 0.014, 12)),
      darkSteelMat
    );
    nozzle.position.set(cx, faucetBaseY + 0.18, faucetZ + 0.21);
    group.add(nozzle);

    const leverStem = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.028, 10)),
      steelMat
    );
    leverStem.rotation.z = Math.PI / 2;
    leverStem.position.set(cx + 0.032, faucetBaseY + 0.052, faucetZ);
    group.add(leverStem);

    const leverHandle = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.012, 0.008, 0.095)),
      steelMat
    );
    leverHandle.position.set(cx + 0.048, faucetBaseY + 0.052, faucetZ + 0.032);
    group.add(leverHandle);
  } else if (kind === 'hob') {
    const hobW = spec.outer.w * MM;
    const hobD = spec.outer.d * MM;
    const zCenter = spec.outer.z * MM + hobD / 2;
    const cutW = spec.cutout.w * MM;
    const cutD = spec.cutout.d * MM;
    const glassH = 0.012;

    // Recessed metal chassis fitted inside the countertop cutout hole
    const chassisH = Math.max(0.048, counterT + 0.02);
    const chassis = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(cutW - 0.006, chassisH, cutD - 0.006)),
      cutEdgeTrimMat
    );
    chassis.position.set(cx, topY - chassisH / 2 + 0.001, spec.cutout.z * MM + cutD / 2);
    group.add(chassis);

    // Tempered black glass cooktop overlapping stone cutout flange
    const glass = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(hobW, glassH, hobD)),
      blackGlassMat
    );
    glass.position.set(cx, topY + glassH / 2 + 0.002, zCenter);
    glass.castShadow = !isSoftwareGl;
    glass.receiveShadow = true;
    group.add(glass);

    // Thin stainless bevel trim
    const trim = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(hobW + 0.012, 0.005, hobD + 0.012)),
      darkSteelMat
    );
    trim.position.set(cx, topY + 0.003, zCenter);
    group.add(trim);

    // 5-burner Iranian gas hob layout (center wok burner + 4 corners)
    const burners: Array<[number, number, number]> = [
      [0, 0, 0.066],
      [-hobW * 0.30, -hobD * 0.22, 0.046],
      [-hobW * 0.30, hobD * 0.16, 0.038],
      [hobW * 0.30, -hobD * 0.22, 0.046],
      [hobW * 0.30, hobD * 0.16, 0.052],
    ];
    for (const [bxOff, bzOff, r] of burners) {
      const bx = cx + bxOff;
      const bz = zCenter + bzOff;
      const by = topY + glassH + 0.003;

      const cap = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(r * 0.72, r * 0.85, 0.018, 18)),
        castIronMat
      );
      cap.position.set(bx, by + 0.009, bz);
      cap.castShadow = !isSoftwareGl;
      group.add(cap);

      const ring = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(r * 1.18, 0.0055, 8, 22)),
        castIronMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(bx, by + 0.022, bz);
      group.add(ring);

      for (const rot of [0, Math.PI / 2]) {
        const bar = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(r * 2.55, 0.007, 0.008)),
          castIronMat
        );
        bar.position.set(bx, by + 0.022, bz);
        bar.rotation.y = rot;
        group.add(bar);
      }
    }

    // 5 metallic rotary control knobs along front edge
    const knobZ = zCenter + hobD / 2 - 0.038;
    for (let i = 0; i < 5; i++) {
      const kx = cx + (i - 2) * (hobW * 0.115);
      const knob = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.016, 0.019, 0.022, 14)),
        steelMat
      );
      knob.position.set(kx, topY + glassH + 0.012, knobZ);
      group.add(knob);
    }
  } else if (kind === 'hood') {
    const hoodW = spec.outer.w * MM;
    const hoodD = spec.outer.d * MM;
    const cutW = spec.cutout.w * MM;
    const cutD = spec.cutout.d * MM;
    const bottomY = 0.004;

    // Outer stainless flange framing the bottom panel cutout
    const flangeGeo = regGeo(
      buildCutoutSlabGeometry(hoodW, 0.014, hoodD, {
        kind: 'rect',
        x: (hoodW - cutW) / 2,
        z: (hoodD - cutD) / 2,
        w: cutW,
        d: cutD,
        r: 0.006,
      })
    );
    const flange = new THREE.Mesh(flangeGeo, darkSteelMat);
    flange.position.set(cx, bottomY, unitD / 2);
    flange.castShadow = !isSoftwareGl;
    group.add(flange);

    // Dark recessed extractor chamber visible inside the hood cutout
    const chamberH = Math.min(0.24, Math.max(0.14, unitH * 0.35));
    const chamber = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(cutW - 0.008, chamberH, cutD - 0.008)),
      cavityMat
    );
    chamber.position.set(cx, chamberH / 2 + 0.016, unitD / 2);
    group.add(chamber);

    // Front glass visor lip
    const visor = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(hoodW, 0.014, 0.062)),
      blackGlassMat
    );
    visor.position.set(cx, bottomY - 0.008, unitD - 0.02);
    group.add(visor);

    // Two stainless mesh grease filters recessed inside the cutout opening
    const filterW = (cutW - 0.036) / 2;
    const filterD = cutD * 0.72;
    for (const side of [-1, 1]) {
      const filter = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(filterW, 0.008, filterD)),
        steelMat
      );
      filter.position.set(cx + side * (filterW / 2 + 0.009), bottomY + 0.008, unitD / 2);
      group.add(filter);
    }

    // Warm under-hood LED accent strip
    const led = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(cutW * 0.8, 0.006, 0.018)),
      ledMat
    );
    led.position.set(cx, bottomY - 0.009, unitD * 0.16);
    group.add(led);

    // Circular brushed-steel exhaust duct collar exiting through top Ø150mm cutout
    if (spec.duct) {
      const dr = (spec.duct.diameter * MM) / 2;
      const ductH = Math.max(0.16, unitH - chamberH + 0.06);
      const ductCollar = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(dr, dr, ductH, 24, 1, true)),
        basinWallMat
      );
      ductCollar.position.set(spec.duct.cx * MM, unitH - ductH / 2 + 0.055, spec.duct.cz * MM);
      group.add(ductCollar);

      // Duct rim lip flush at top cutout
      const rim = new THREE.Mesh(
        regGeo(new THREE.TorusGeometry(dr, 0.006, 8, 28)),
        darkSteelMat
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.set(spec.duct.cx * MM, unitH + 0.003, spec.duct.cz * MM);
      group.add(rim);
    }
  } else if (kind === 'oven') {
    const apW = spec.outer.w * MM;
    const frontZ = unitD + 0.004;

    const ovenH = 0.59;
    const ovenCenterY = plinthY + 0.68 + 0.016 + 0.595 / 2;

    // Dark recessed niche cutout frame lining the oven opening
    const nicheCollar = new THREE.Mesh(
      regGeo(
        buildCutoutSlabGeometry(apW + 0.024, 0.032, ovenH + 0.02, {
          kind: 'rect',
          x: 0.012,
          z: 0.01,
          w: apW,
          d: ovenH,
          r: 0.004,
        })
      ),
      cutEdgeTrimMat
    );
    nicheCollar.rotation.x = Math.PI / 2;
    nicheCollar.position.set(cx, ovenCenterY, unitD - 0.012);
    group.add(nicheCollar);

    // Outer stainless frame for oven
    const ovenFrame = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(apW, ovenH, 0.022)),
      steelMat
    );
    ovenFrame.position.set(cx, ovenCenterY, frontZ);
    ovenFrame.castShadow = !isSoftwareGl;
    group.add(ovenFrame);

    // Dark glass viewing window
    const ovenGlass = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(apW - 0.055, ovenH - 0.155, 0.014)),
      blackGlassMat
    );
    ovenGlass.position.set(cx, ovenCenterY - 0.042, frontZ + 0.01);
    group.add(ovenGlass);

    // Dark recessed cavity hint behind glass
    const cavity = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(apW - 0.12, ovenH - 0.24, 0.006)),
      cavityMat
    );
    cavity.position.set(cx, ovenCenterY - 0.042, frontZ + 0.015);
    group.add(cavity);

    // Control bezel bar + 2 rotary knobs + LED clock display
    const bezel = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(apW - 0.02, 0.088, 0.012)),
      blackGlassMat
    );
    bezel.position.set(cx, ovenCenterY + ovenH / 2 - 0.054, frontZ + 0.01);
    group.add(bezel);

    for (const side of [-1, 1]) {
      const knob = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 14)),
        steelMat
      );
      knob.rotation.x = Math.PI / 2;
      knob.position.set(cx + side * (apW * 0.30), ovenCenterY + ovenH / 2 - 0.054, frontZ + 0.022);
      group.add(knob);
    }

    const display = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.11, 0.032, 0.006)),
      ledMat
    );
    display.position.set(cx, ovenCenterY + ovenH / 2 - 0.054, frontZ + 0.016);
    group.add(display);

    // Oven horizontal bar handle
    const handleBar = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.0085, 0.0085, apW - 0.09, 10)),
      steelMat
    );
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(cx, ovenCenterY + ovenH / 2 - 0.135, frontZ + 0.048);
    group.add(handleBar);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.014, 0.014, 0.034)),
        steelMat
      );
      post.position.set(cx + side * (apW * 0.38), ovenCenterY + ovenH / 2 - 0.135, frontZ + 0.03);
      group.add(post);
    }

    // Built-in microwave stacked above oven inside recessed niche frame
    const mwH = 0.38;
    const mwCenterY = plinthY + 0.68 + 0.032 + 0.595 + 0.385 / 2;
    if (mwCenterY + mwH / 2 < unitH - 0.08) {
      const mwTrim = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(apW + 0.018, mwH + 0.014, 0.028)),
        cutEdgeTrimMat
      );
      mwTrim.position.set(cx, mwCenterY, unitD - 0.004);
      group.add(mwTrim);

      const mwFrame = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(apW, mwH, 0.02)),
        steelMat
      );
      mwFrame.position.set(cx, mwCenterY, frontZ);
      mwFrame.castShadow = !isSoftwareGl;
      group.add(mwFrame);

      const mwGlass = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(apW - 0.06, mwH - 0.065, 0.012)),
        blackGlassMat
      );
      mwGlass.position.set(cx, mwCenterY, frontZ + 0.01);
      group.add(mwGlass);

      const mwStrip = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.048, mwH - 0.085, 0.008)),
        ledMat
      );
      mwStrip.position.set(cx + apW * 0.39, mwCenterY, frontZ + 0.014);
      group.add(mwStrip);
    }
  }

  return group;
}

/**
 * Procedural 3D model builder for slot-positioned built-in appliances & pull-out kitchen organizers.
 * Positions each item strictly inside `acc.box` (mm) in unit-local space [0..unitW, 0..unitH, 0..unitD].
 */
export function buildAccessoryBoxGroup(
  acc: {
    kind: 'oven' | 'microwave' | 'spice-rack' | 'pullout-bin' | 'dish-rack' | 'bottle-rack';
    box: { x: number; y: number; z: number; w: number; h: number; d: number };
    variant?: number;
  },
  unitD: number,
  openAmt: number,
  isSoftwareGl: boolean,
  ownedDisposables: Array<{ dispose: () => void }>
): THREE.Group {
  const group = new THREE.Group();
  group.name = `slot-acc-${acc.kind}`;

  const regMat = <T extends THREE.Material>(m: T): T => {
    ownedDisposables.push(m);
    return m;
  };
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedDisposables.push(g);
    return g;
  };

  const w = Math.max(0.08, acc.box.w * MM);
  const h = Math.max(0.12, acc.box.h * MM);
  const d = Math.max(0.15, acc.box.d * MM);
  const x0 = acc.box.x * MM;
  const y0 = acc.box.y * MM;
  const z0 = acc.box.z * MM;
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;
  const cz = z0 + d / 2;

  const chromeMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: '#dce2e6',
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.2,
    })
  );
  const steelMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: '#cfd4d8',
      metalness: 0.9,
      roughness: 0.26,
    })
  );
  const darkMetalMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#34383d',
      metalness: 0.72,
      roughness: 0.38,
    })
  );
  const blackGlassMat = regMat(
    new THREE.MeshPhysicalMaterial({
      color: '#111316',
      metalness: 0.22,
      roughness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
    })
  );
  const ledMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#fff6df',
      emissive: new THREE.Color('#ffd993'),
      emissiveIntensity: 1.7,
      roughness: 0.28,
    })
  );

  // Pull-out slide offset when doors/drawers are opened
  const isPullout =
    acc.kind === 'spice-rack' || acc.kind === 'bottle-rack' || acc.kind === 'pullout-bin';
  const slideZ = isPullout ? openAmt * Math.min(0.28, unitD * 0.52) : 0;

  if (acc.kind === 'oven') {
    const frontZ = unitD + 0.004;
    const bodyD = Math.max(0.25, d - 0.02);

    // Recessed carcass box behind front bezel
    const housing = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(w - 0.012, h - 0.012, bodyD)),
      darkMetalMat
    );
    housing.position.set(cx, cy, unitD - bodyD / 2 - 0.002);
    group.add(housing);

    // Outer stainless front frame
    const frame = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, h, 0.02)), steelMat);
    frame.position.set(cx, cy, frontZ);
    frame.castShadow = !isSoftwareGl;
    group.add(frame);

    // Tempered black glass door
    const glassH = Math.max(0.18, h - 0.145);
    const glass = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(Math.max(0.15, w - 0.05), glassH, 0.014)),
      blackGlassMat
    );
    glass.position.set(cx, cy - 0.04, frontZ + 0.01);
    group.add(glass);

    // Top control bezel + LED display + 2 rotary knobs
    const bezelY = cy + h / 2 - 0.05;
    const bezel = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(Math.max(0.16, w - 0.02), 0.082, 0.012)),
      blackGlassMat
    );
    bezel.position.set(cx, bezelY, frontZ + 0.01);
    group.add(bezel);

    const display = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.1, 0.028, 0.006)), ledMat);
    display.position.set(cx, bezelY, frontZ + 0.016);
    group.add(display);

    for (const side of [-1, 1]) {
      const knob = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.015, 0.017, 0.02, 14)),
        chromeMat
      );
      knob.rotation.x = Math.PI / 2;
      knob.position.set(cx + side * Math.min(w * 0.3, 0.18), bezelY, frontZ + 0.02);
      group.add(knob);
    }

    // Horizontal bar handle
    const handleY = cy + h / 2 - 0.125;
    const barW = Math.max(0.16, w - 0.09);
    const bar = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.008, 0.008, barW, 10)), chromeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(cx, handleY, frontZ + 0.046);
    group.add(bar);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.012, 0.012, 0.032)), chromeMat);
      post.position.set(cx + side * (barW * 0.42), handleY, frontZ + 0.028);
      group.add(post);
    }
  } else if (acc.kind === 'microwave') {
    const frontZ = unitD + 0.004;
    const bodyD = Math.max(0.22, d - 0.02);

    const housing = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(w - 0.012, h - 0.012, bodyD)),
      darkMetalMat
    );
    housing.position.set(cx, cy, unitD - bodyD / 2 - 0.002);
    group.add(housing);

    const frame = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, h, 0.018)), steelMat);
    frame.position.set(cx, cy, frontZ);
    frame.castShadow = !isSoftwareGl;
    group.add(frame);

    const panelW = Math.min(0.095, w * 0.22);
    const doorW = Math.max(0.14, w - panelW - 0.055);
    const glass = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(doorW, Math.max(0.12, h - 0.06), 0.012)),
      blackGlassMat
    );
    glass.position.set(cx - panelW / 2 - 0.004, cy, frontZ + 0.01);
    group.add(glass);

    // Side touch control strip + glowing digital clock
    const touchPanel = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(panelW, Math.max(0.12, h - 0.06), 0.01)),
      blackGlassMat
    );
    touchPanel.position.set(cx + w / 2 - panelW / 2 - 0.022, cy, frontZ + 0.01);
    group.add(touchPanel);

    const clock = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(panelW * 0.65, 0.026, 0.006)),
      ledMat
    );
    clock.position.set(cx + w / 2 - panelW / 2 - 0.022, cy + h * 0.22, frontZ + 0.016);
    group.add(clock);

    // Horizontal thin silver handle on door
    const mwBar = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.01, Math.max(0.08, h * 0.56), 0.022)),
      chromeMat
    );
    mwBar.position.set(cx + doorW / 2 - panelW / 2 - 0.024, cy, frontZ + 0.024);
    group.add(mwBar);
  } else if (acc.kind === 'spice-rack') {
    const tiers = Math.max(2, Math.min(4, acc.variant ?? 3));
    const innerW = Math.max(0.07, w - 0.032);
    const innerD = Math.max(0.18, d - 0.02);
    const rackZ = cz + slideZ;

    // Full-extension side telescopic rails (fixed low & upper)
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.01, 0.028, innerD)), steelMat);
      rail.position.set(cx + side * (w / 2 - 0.008), y0 + 0.055, cz + slideZ * 0.5);
      group.add(rail);
    }

    const spiceColors = ['#b3472a', '#c9931f', '#4e733d', '#7c4327', '#d8b26e', '#6f2e2b'];
    const capMat = regMat(new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.45 }));

    for (let t = 0; t < tiers; t++) {
      const ty = y0 + 0.045 + (t * (h - 0.14)) / Math.max(1, tiers - 1);
      // Basket base plate
      const tray = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(innerW, 0.008, innerD)),
        chromeMat
      );
      tray.position.set(cx, ty, rackZ);
      tray.receiveShadow = true;
      group.add(tray);

      // Guard rails around basket
      for (const side of [-1, 1]) {
        const gRail = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.006, 0.006, innerD)),
          chromeMat
        );
        gRail.position.set(cx + side * (innerW / 2 - 0.004), ty + 0.048, rackZ);
        group.add(gRail);
      }
      const fRail = new THREE.Mesh(regGeo(new THREE.BoxGeometry(innerW, 0.006, 0.006)), chromeMat);
      fRail.position.set(cx, ty + 0.048, rackZ + innerD / 2 - 0.004);
      group.add(fRail);

      // Spice jars row
      const jarCount = Math.max(2, Math.min(5, Math.floor(innerD / 0.075)));
      const jarR = Math.min(0.028, innerW * 0.34);
      for (let j = 0; j < jarCount; j++) {
        const jz = rackZ - innerD * 0.36 + (j * innerD * 0.72) / Math.max(1, jarCount - 1);
        const jarMat = regMat(
          new THREE.MeshPhysicalMaterial({
            color: spiceColors[(t * 3 + j) % spiceColors.length],
            roughness: 0.25,
            clearcoat: 0.7,
          })
        );
        const jar = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(jarR, jarR, 0.072, 12)),
          jarMat
        );
        jar.position.set(cx, ty + 0.04, jz);
        group.add(jar);

        const cap = new THREE.Mesh(
          regGeo(new THREE.CylinderGeometry(jarR * 0.88, jarR * 0.88, 0.014, 12)),
          capMat
        );
        cap.position.set(cx, ty + 0.082, jz);
        group.add(cap);
      }
    }
  } else if (acc.kind === 'bottle-rack') {
    const innerW = Math.max(0.07, w - 0.03);
    const innerD = Math.max(0.2, d - 0.02);
    const rackZ = cz + slideZ;

    const bottleColors = ['#3d5c2b', '#8d6423', '#61251d', '#d3b26c'];
    for (const tierY of [y0 + 0.055, y0 + Math.min(0.32, h * 0.54)]) {
      const tray = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(innerW, 0.009, innerD)),
        chromeMat
      );
      tray.position.set(cx, tierY, rackZ);
      group.add(tray);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.006, 0.006, innerD)),
          chromeMat
        );
        rail.position.set(cx + side * (innerW / 2 - 0.004), tierY + 0.075, rackZ);
        group.add(rail);
      }
    }

    // Tall olive oil & vinegar bottles on bottom tier
    const bCount = Math.max(2, Math.min(4, Math.floor(innerD / 0.1)));
    const bR = Math.min(0.034, innerW * 0.36);
    for (let i = 0; i < bCount; i++) {
      const bz = rackZ - innerD * 0.32 + (i * innerD * 0.64) / Math.max(1, bCount - 1);
      const bMat = regMat(
        new THREE.MeshPhysicalMaterial({
          color: bottleColors[i % bottleColors.length],
          roughness: 0.12,
          clearcoat: 0.9,
          metalness: 0.05,
        })
      );
      const body = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(bR, bR, 0.18, 14)), bMat);
      body.position.set(cx, y0 + 0.15, bz);
      group.add(body);
      const neck = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(bR * 0.35, bR * 0.72, 0.07, 12)),
        bMat
      );
      neck.position.set(cx, y0 + 0.275, bz);
      group.add(neck);
    }
  } else if (acc.kind === 'pullout-bin') {
    const bins = acc.variant === 1 ? 1 : 2;
    const rackZ = cz + slideZ;
    const frameW = Math.max(0.22, w - 0.034);
    const frameD = Math.max(0.22, d - 0.03);
    const binH = Math.max(0.22, Math.min(0.38, h - 0.12));

    // Base metal carriage
    const basePlate = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(frameW, 0.014, frameD)),
      darkMetalMat
    );
    basePlate.position.set(cx, y0 + 0.035, rackZ);
    group.add(basePlate);

    const binMat = regMat(
      new THREE.MeshStandardMaterial({ color: '#45484c', roughness: 0.65, metalness: 0.08 })
    );
    const lidColors = ['#2e6f57', '#6c6f73'];

    const gap = 0.018;
    const singleW = (frameW - gap * (bins + 1)) / bins;
    for (let i = 0; i < bins; i++) {
      const bx = cx - frameW / 2 + gap + singleW / 2 + i * (singleW + gap);
      const body = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(singleW, binH, frameD - 0.03)),
        binMat
      );
      body.position.set(bx, y0 + 0.042 + binH / 2, rackZ);
      group.add(body);

      const lidMat = regMat(
        new THREE.MeshStandardMaterial({
          color: lidColors[i % lidColors.length],
          roughness: 0.55,
        })
      );
      const lid = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(singleW + 0.008, 0.016, frameD - 0.022)),
        lidMat
      );
      lid.position.set(bx, y0 + 0.042 + binH + 0.008, rackZ);
      group.add(lid);
    }
  } else if (acc.kind === 'dish-rack') {
    const rackW = Math.max(0.24, w - 0.02);
    const rackD = Math.max(0.18, d - 0.02);

    // Removable stainless drip tray at bottom
    const tray = new THREE.Mesh(regGeo(new THREE.BoxGeometry(rackW, 0.01, rackD)), steelMat);
    tray.position.set(cx, y0 + 0.045, cz);
    group.add(tray);

    // Side rails & two wire rack tiers
    const tierYs = [y0 + 0.1, y0 + Math.min(h - 0.14, 0.31)];
    for (const ty of tierYs) {
      for (const rz of [cz - rackD * 0.32, cz, cz + rackD * 0.32]) {
        const wire = new THREE.Mesh(regGeo(new THREE.BoxGeometry(rackW, 0.006, 0.006)), chromeMat);
        wire.position.set(cx, ty, rz);
        group.add(wire);
      }
    }

    // Upright ceramic plates silhouette on lower rack
    const plateMat = regMat(
      new THREE.MeshPhysicalMaterial({ color: '#f3f1eb', roughness: 0.22, clearcoat: 0.65 })
    );
    const plateCount = Math.max(3, Math.min(9, Math.floor(rackW / 0.075)));
    for (let i = 0; i < plateCount; i++) {
      const px = cx - rackW * 0.38 + (i * rackW * 0.76) / Math.max(1, plateCount - 1);
      const plate = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(Math.min(0.085, rackD * 0.36), Math.min(0.085, rackD * 0.36), 0.012, 16)),
        plateMat
      );
      plate.rotation.z = Math.PI / 2;
      plate.position.set(px, tierYs[0] + 0.082, cz);
      group.add(plate);
    }
  }

  return group;
}
