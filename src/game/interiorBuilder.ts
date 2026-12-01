import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import type { BuildingInteriorKind } from './types';

export interface InteriorVisualRefs {
  group: THREE.Group;
  elevatorCab: THREE.Group | null;
  elevatorDoorL: THREE.Mesh | null;
  elevatorDoorR: THREE.Mesh | null;
  exitDoorL: THREE.Group;
  exitDoorR: THREE.Group;
  totalFloors: number;
}

function makeWallSignTexture(title: string, sub: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = fg;
  ctx.font = '900 32px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title.toUpperCase().slice(0, 26), 256, 60);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 17px sans-serif';
  ctx.fillText(sub.toUpperCase(), 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildClerkFigure(shirtHex: number): THREE.Group {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd69e6e, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.78, 0.22), pantsMat);
  legs.position.y = 0.39;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), shirtMat);
  torso.position.y = 1.09;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skinMat);
  head.position.y = 1.56;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.8 })
  );
  hair.position.y = 1.59;
  g.add(legs, torso, head, hair);
  return g;
}

function clerkShirtForKind(kind: BuildingInteriorKind, floorNum: number): number {
  if (kind === 'shop_ammu') return 0x3f6212;
  if (kind === 'shop_diner' || kind === 'shop_bakery') return 0xfacc15;
  if (kind === 'shop_charging' || kind === 'shop_electronics') return 0x22d3ee;
  if (kind === 'shop_pharmacy') return 0xffffff;
  if (kind === 'shop_clothing') return 0xf43f5e;
  if (kind === 'shop_auto' || kind === 'shop_hardware' || kind === 'warehouse') return 0xf97316;
  if (kind === 'shop_jewelry' || kind === 'shop_mall') return 0xeab308;
  if (kind === 'shop_lifestyle' || kind === 'shop_hotel') return 0xa855f7;
  if (kind === 'shop_theater') return 0xb91c1c;
  if (kind === 'civic') return 0x1d4ed8;
  if (kind === 'office') return floorNum % 2 === 0 ? 0x0f172a : 0x334155;
  return 0x0284c7;
}

function buildElevatorCab(trimMat: THREE.Material, steelMat: THREE.Material, glassRailMat: THREE.Material): {
  cab: THREE.Group;
  doorL: THREE.Mesh;
  doorR: THREE.Mesh;
} {
  const cab = new THREE.Group();
  cab.position.set(8.02, 0, 0);

  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.1, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 })
  );
  floorMesh.position.y = 0.04;
  const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 3.2), steelMat);
  roofMesh.position.y = 3.55;
  const roofLight = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.06, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef08a, emissiveIntensity: 1.7 })
  );
  roofLight.position.y = 3.47;

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.5, 3.2), trimMat);
  backWall.position.set(1.0, 1.78, 0);
  const sideN = new THREE.Mesh(new THREE.BoxGeometry(2.05, 3.5, 0.1), glassRailMat);
  sideN.position.set(0, 1.78, -1.56);
  const sideS = new THREE.Mesh(new THREE.BoxGeometry(2.05, 3.5, 0.1), glassRailMat);
  sideS.position.set(0, 1.78, 1.56);

  const panelBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.85, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x09090b, emissive: 0x38bdf8, emissiveIntensity: 0.9 })
  );
  panelBoard.position.set(0.86, 1.45, -1.25);

  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.7, 1.15), glassRailMat);
  doorL.position.set(-0.98, 1.38, -0.58);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.7, 1.15), glassRailMat);
  doorR.position.set(-0.98, 1.38, 0.58);

  cab.add(floorMesh, roofMesh, roofLight, backWall, sideN, sideS, panelBoard, doorL, doorR);
  return { cab, doorL, doorR };
}

/**
 * Builds a multi-floor, well-lit 3D interior room stack anchored at world (0, -120, 0).
 * Dimensions: X in [-9.3, +9.3], Z in [-7.5, +7.5], each floor H = 4.4m.
 * Multi-story buildings include a West switchback stairwell (X in [-9.2, -5.2]) and an East
 * glass elevator shaft (X in [6.85, 9.3], Z in [-1.75, +1.75]), plus a Counter/Desk NPC on every floor.
 */
export function buildInteriorSceneGroup(
  kind: BuildingInteriorKind,
  buildingName: string,
  textures: ProceduralTexturePack,
  totalFloors = 1
): InteriorVisualRefs {
  const floors = Math.max(1, Math.min(10, Math.round(totalFloors)));
  const root = new THREE.Group();
  root.position.set(0, -120, 0);

  const W = 18.6;
  const D = 15.0;
  const H = 4.4;
  const totalHeight = floors * H;

  // Global interior hemisphere fill + bounded bright floor lights
  const hemi = new THREE.HemisphereLight(0xf8fafc, 0x475569, 1.45);
  hemi.position.set(0, totalHeight - 0.3, 0);
  const keyPt = new THREE.PointLight(0xfff1d6, 28, 30, 1.3);
  keyPt.position.set(0, H - 0.6, -1.2);
  const doorPt = new THREE.PointLight(0xdbeafe, 16, 22, 1.4);
  doorPt.position.set(0, H - 0.7, 4.8);
  root.add(hemi, keyPt, doorPt);

  if (floors > 1) {
    const upperMidFloor = Math.max(1, Math.floor(floors * 0.5));
    const midPt = new THREE.PointLight(0xfff1d6, 22, 34, 1.2);
    midPt.position.set(0, upperMidFloor * H + H - 0.8, 0);
    root.add(midPt);
    if (floors >= 4) {
      const topPt = new THREE.PointLight(0xe0f2fe, 24, 34, 1.2);
      topPt.position.set(0, (floors - 1) * H + H - 0.7, -1.0);
      root.add(topPt);
    }
  }

  // Floor Material by Archetype
  const floorMap =
    kind === 'residential' || kind === 'shop_hotel' || kind === 'shop_clothing' || kind === 'shop_lifestyle'
      ? textures.interiorWood
      : kind === 'shop_diner' || kind === 'shop_mart' || kind === 'shop_gas' || kind === 'shop_bakery'
        ? textures.interiorTiles
        : kind === 'warehouse' || kind === 'shop_auto' || kind === 'shop_hardware'
          ? textures.sidewalk
          : textures.interiorMarble;

  const floorMat = new THREE.MeshStandardMaterial({
    color:
      kind === 'shop_ammu'
        ? 0x3f3f46
        : kind === 'shop_charging' || kind === 'shop_electronics'
          ? 0xe0f2fe
          : kind === 'shop_jewelry'
            ? 0xfef3c7
            : kind === 'shop_mall'
              ? 0xfef9f0
              : kind === 'shop_theater'
                ? 0x450a0a
                : 0xffffff,
    map: kind === 'shop_theater' ? undefined : floorMap,
    roughness:
      kind === 'warehouse' || kind === 'shop_auto'
        ? 0.82
        : kind === 'shop_theater'
          ? 0.92
          : kind === 'shop_mall'
            ? 0.22
            : 0.3,
    metalness:
      kind === 'office' || kind === 'civic' || kind === 'station' || kind === 'shop_jewelry' || kind === 'shop_mall'
        ? 0.14
        : 0.04,
  });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  root.add(floor);

  // Walls & Ceiling spanning full stacked height
  const wallColor =
    kind === 'shop_ammu' || kind === 'shop_theater'
      ? 0x18181b
      : kind === 'warehouse' || kind === 'shop_auto'
        ? 0x475569
        : kind === 'shop_charging' || kind === 'shop_electronics'
          ? 0x0f172a
          : kind === 'station' || kind === 'shop_mall'
            ? 0xe2e8f0
            : kind === 'shop_diner' || kind === 'shop_bakery'
              ? 0xfef3c7
              : kind === 'shop_pharmacy'
                ? 0xecfdf5
                : kind === 'shop_jewelry'
                  ? 0x1e1b4b
                  : kind === 'shop_clothing'
                    ? 0xfdf2f8
                    : kind === 'shop_hardware'
                      ? 0xfef3c7
                      : kind === 'shop_lifestyle'
                        ? 0xf3e8ff
                        : kind === 'residential' || kind === 'shop_hotel'
                          ? 0xe7e0d4
                          : 0xdbe2ea;

  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    roughness: 0.76,
    metalness: kind === 'warehouse' || kind === 'shop_charging' || kind === 'shop_electronics' ? 0.25 : 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 });
  const ceilMat = new THREE.MeshStandardMaterial({
    color:
      kind === 'shop_theater'
        ? 0x09090b
        : kind === 'shop_charging' || kind === 'shop_electronics' || kind === 'shop_jewelry'
          ? 0x1e293b
          : 0xf1f5f9,
    roughness: 0.85,
  });

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilMat);
  ceiling.rotation.x = Math.PI * 0.5;
  ceiling.position.y = totalHeight;
  root.add(ceiling);

  const northWall = new THREE.Mesh(new THREE.BoxGeometry(W, totalHeight, 0.28), wallMat);
  northWall.position.set(0, totalHeight * 0.5, -D * 0.5);
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(W, totalHeight, 0.28), wallMat);
  southWall.position.set(0, totalHeight * 0.5, D * 0.5);
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, totalHeight, D), wallMat);
  westWall.position.set(-W * 0.5, totalHeight * 0.5, 0);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, totalHeight, D), wallMat);
  eastWall.position.set(W * 0.5, totalHeight * 0.5, 0);
  root.add(northWall, southWall, westWall, eastWall);

  // Recessed LED ceiling panels for every floor ceiling
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive:
      kind === 'shop_charging' || kind === 'shop_electronics'
        ? 0x38bdf8
        : kind === 'shop_theater'
          ? 0xf59e0b
          : 0xfffbeb,
    emissiveIntensity: kind === 'shop_theater' ? 0.42 : 1.35,
  });
  for (let f = 0; f < floors; f++) {
    const ceilY = (f + 1) * H - 0.14;
    for (const lz of [-3.5, 2.2]) {
      for (const lx of [-2.8, 3.2]) {
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(kind === 'shop_theater' ? 1.4 : 2.5, 0.08, kind === 'shop_theater' ? 0.45 : 1.05),
          panelMat
        );
        panel.position.set(lx, ceilY, lz);
        root.add(panel);
      }
    }
  }

  // Sign styling palette
  const signBg =
    kind === 'shop_ammu'
      ? '#18181b'
      : kind === 'shop_theater'
        ? '#450a0a'
        : kind === 'shop_mall'
          ? '#0f172a'
          : kind === 'shop_charging' || kind === 'shop_electronics'
            ? '#082f49'
            : kind === 'station'
              ? '#0f172a'
              : kind === 'shop_diner' || kind === 'shop_gas'
                ? '#991b1b'
                : kind === 'shop_mart' || kind === 'shop_pharmacy'
                  ? '#065f46'
                  : kind === 'shop_bakery' || kind === 'shop_hardware'
                    ? '#7c2d12'
                    : kind === 'shop_jewelry'
                      ? '#1e1b4b'
                      : kind === 'shop_clothing'
                        ? '#831843'
                        : kind === 'shop_lifestyle'
                          ? '#3b0764'
                          : '#0f172a';
  const signFg =
    kind === 'shop_hotel' ||
    kind === 'office' ||
    kind === 'shop_jewelry' ||
    kind === 'shop_bakery' ||
    kind === 'shop_mall' ||
    kind === 'shop_theater'
      ? '#facc15'
      : kind === 'shop_charging' || kind === 'station' || kind === 'shop_electronics'
        ? '#22d3ee'
        : kind === 'shop_pharmacy'
          ? '#4ade80'
          : kind === 'shop_clothing'
            ? '#f472b6'
            : kind === 'warehouse' || kind === 'shop_auto' || kind === 'shop_hardware'
              ? '#fb923c'
              : '#38bdf8';

  const signSub = kind.startsWith('shop_')
    ? 'OPEN 24 HOURS · PRESS [E] TO TALK AT COUNTER'
    : floors > 1
      ? `FLOOR 1 OF ${floors} · STAIRS WEST · ELEVATOR EAST`
      : 'INTERIOR ACCESS · TALK TO CLERK AT DESK [E]';
  const wallTex = makeWallSignTexture(buildingName, signSub, signBg, signFg);
  const wallSign = new THREE.Mesh(
    new THREE.PlaneGeometry(kind === 'shop_theater' ? 5.2 : 5.6, kind === 'shop_theater' ? 0.68 : 1.35),
    new THREE.MeshStandardMaterial({
      map: wallTex,
      emissive: 0xffffff,
      emissiveMap: wallTex,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    })
  );
  wallSign.position.set(0, kind === 'shop_theater' ? 3.96 : 3.05, -D * 0.5 + 0.16);
  root.add(wallSign);

  // Hinged EXIT Double Glass Doors on Floor 1 South Wall (z = +7.35)
  const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.75, 0.24), trimMat);
  exitFrame.position.set(0, 1.375, D * 0.5 - 0.14);
  const exitGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
    roughness: 0.1,
    transparent: true,
    opacity: 0.72,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.22 });

  const exitDoorL = new THREE.Group();
  exitDoorL.position.set(-1.3, 1.25, D * 0.5 - 0.12);
  const exitGlassL = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.45, 0.12), exitGlassMat);
  exitGlassL.position.set(0.63, 0, 0);
  const exitHandleL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.08), brassMat);
  exitHandleL.position.set(1.08, -0.05, -0.09);
  exitDoorL.add(exitGlassL, exitHandleL);

  const exitDoorR = new THREE.Group();
  exitDoorR.position.set(1.3, 1.25, D * 0.5 - 0.12);
  const exitGlassR = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.45, 0.12), exitGlassMat);
  exitGlassR.position.set(-0.63, 0, 0);
  const exitHandleR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.08), brassMat);
  exitHandleR.position.set(-1.08, -0.05, -0.09);
  exitDoorR.add(exitGlassR, exitHandleR);

  const exitBanner = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.32, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
    })
  );
  exitBanner.position.set(0, 3.05, D * 0.5 - 0.18);
  const exitPadRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.18, 24),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
  );
  exitPadRing.rotation.x = -Math.PI * 0.5;
  exitPadRing.position.set(0, 0.03, 5.9);
  root.add(exitFrame, exitDoorL, exitDoorR, exitBanner, exitPadRing);

  // Interactive Counter/Desk Ring on Floor 1 North side (z = -3.5)
  const stationRingGeo = new THREE.RingGeometry(1.0, 1.25, 24);
  const stationRingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
  });
  const stationRing = new THREE.Mesh(stationRingGeo, stationRingMat);
  stationRing.rotation.x = -Math.PI * 0.5;
  stationRing.position.set(0, 0.03, -3.5);
  root.add(stationRing);

  const darkWood = new THREE.MeshStandardMaterial({ color: 0x452b19, roughness: 0.62 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.78 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.58 });
  const glassRailMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.44,
    roughness: 0.08,
  });

  // Floor 1 Furniture + Clerk / Receptionist NPC
  if (kind === 'office' || kind === 'civic') {
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 1.2), darkWood);
    desk.position.set(0, 0.425, -4.7);
    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 0.08, 1.35),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    );
    deskTop.position.set(0, 0.88, -4.7);
    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.55, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.45 })
    );
    monitor.position.set(-0.7, 1.22, -4.7);
    const clerk = buildClerkFigure(clerkShirtForKind(kind, 1));
    clerk.position.set(0, 0, -5.9);

    const safeBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.85), steelMat);
    safeBox.position.set(2.9, 0.625, -6.2);
    const safeDial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16),
      brassMat
    );
    safeDial.rotation.x = Math.PI * 0.5;
    safeDial.position.set(2.9, 0.75, -5.75);

    if (floors > 1) {
      const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.45, 1.1), leatherMat);
      sofaBase.position.set(-2.6, 0.225, 5.4);
      const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.9, 0.26), leatherMat);
      sofaBack.position.set(-2.6, 0.55, 5.85);
      const confTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 3.8), darkWood);
      confTable.position.set(3.2, 0.4, 0.2);
      root.add(sofaBase, sofaBack, confTable);
    } else {
      const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 3.6), leatherMat);
      sofaBase.position.set(-7.6, 0.225, -1.0);
      const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.9, 3.6), leatherMat);
      sofaBack.position.set(-8.05, 0.55, -1.0);
      const confTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 4.4), darkWood);
      confTable.position.set(5.4, 0.4, -0.5);
      root.add(sofaBase, sofaBack, confTable);
    }

    root.add(desk, deskTop, monitor, clerk, safeBox, safeDial);
  } else if (kind === 'residential' || kind === 'shop_hotel') {
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 4.4),
      new THREE.MeshStandardMaterial({ color: kind === 'shop_hotel' ? 0x581c87 : 0x334155, roughness: 0.92 })
    );
    rug.rotation.x = -Math.PI * 0.5;
    rug.position.set(-1.1, 0.02, -4.7);

    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.42, 2.8), darkWood);
    bedFrame.position.set(-1.2, 0.21, -5.5);
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 0.34, 2.6),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })
    );
    mattress.position.set(-1.2, 0.56, -5.5);
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(2.74, 0.36, 1.55),
      new THREE.MeshStandardMaterial({ color: kind === 'shop_hotel' ? 0x7e22ce : 0x0f766e, roughness: 0.82 })
    );
    blanket.position.set(-1.2, 0.57, -4.95);
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.45, 0.18), darkWood);
    headboard.position.set(-1.2, 0.725, -6.95);

    for (const sx of [-3.3, 0.9]) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.65, 0.68), darkWood);
      stand.position.set(sx, 0.325, -6.4);
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.26, 0.36, 12),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.75 })
      );
      lamp.position.set(sx, 0.86, -6.4);
      root.add(stand, lamp);
    }

    // Dedicated Concierge / Suite Check-in Counter + NPC behind it
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 1.1), darkWood);
    desk.position.set(3.8, 0.475, -4.9);
    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.95, 0.08, 1.25),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    );
    deskTop.position.set(3.8, 0.98, -4.9);
    const clerk = buildClerkFigure(clerkShirtForKind(kind, 1));
    clerk.position.set(3.8, 0, -6.05);

    const sofa = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 3.2), leatherMat);
    sofa.position.set(floors > 1 ? 3.1 : -7.4, 0.325, floors > 1 ? 1.4 : 0.2);
    const tvScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 1.4, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x09090b, emissive: 0x0ea5e9, emissiveIntensity: 0.22 })
    );
    tvScreen.position.set(9.1, 1.85, floors > 1 ? -4.9 : 0.2);
    root.add(rug, bedFrame, mattress, blanket, headboard, desk, deskTop, clerk, sofa, tvScreen);
  } else if (kind === 'warehouse') {
    const crateColors = [0x991b1b, 0x1e3a8a, 0x3f6212, 0xb45309];
    const rackXOffset = floors > 1 ? 3.9 : 6.8;
    for (const side of [-1, 1]) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.4, 7.6), steelMat);
      rack.position.set(side * rackXOffset, 1.7, -0.6);
      root.add(rack);
      for (let c = 0; c < 4; c++) {
        const crate = new THREE.Mesh(
          new THREE.BoxGeometry(1.45, 1.05, 1.45),
          new THREE.MeshStandardMaterial({ color: crateColors[(c + (side > 0 ? 1 : 0)) % crateColors.length], roughness: 0.75 })
        );
        crate.position.set(side * rackXOffset, 0.56 + (c % 2) * 1.4, -3.4 + c * 1.9);
        root.add(crate);
      }
    }
    const locker = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 1.0), steelMat);
    locker.position.set(2.4, 1.05, -5.8);
    const lockerBand = new THREE.Mesh(
      new THREE.BoxGeometry(2.22, 0.22, 1.04),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 })
    );
    lockerBand.position.set(2.4, 1.6, -5.8);

    // Quartermaster Counter + Foreman NPC
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.98, 1.15), steelMat);
    desk.position.set(-1.8, 0.49, -4.9);
    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.15, 0.08, 1.28),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 })
    );
    deskTop.position.set(-1.8, 1.0, -4.9);
    const clerk = buildClerkFigure(clerkShirtForKind(kind, 1));
    clerk.position.set(-1.8, 0, -6.05);

    root.add(locker, lockerBand, desk, deskTop, clerk);
  } else if (kind === 'station') {
    const booth = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.1, 1.3), steelMat);
    booth.position.set(0, 0.55, -5.1);
    const boothTop = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.1, 1.45),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25 })
    );
    boothTop.position.set(0, 1.12, -5.1);
    const clerk = buildClerkFigure(0x0369a1);
    clerk.position.set(0, 0, -6.2);
    const boardTex = makeWallSignTexture(
      'PACIFIC EXPRESS · TRACK 1',
      'LSIA  ·  UNION STATION  ·  PORT  ·  SANDY SHORES',
      '#09090b',
      '#facc15'
    );
    const departBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 1.15),
      new THREE.MeshStandardMaterial({
        map: boardTex,
        emissive: 0xffffff,
        emissiveMap: boardTex,
        emissiveIntensity: 0.55,
      })
    );
    departBoard.position.set(0, 1.85, -7.28);
    root.add(booth, boothTop, clerk, departBoard);

    const benchPositions = floors > 1 ? [-3.5, 3.5] : [-6.8, 6.8];
    for (const bx of benchPositions) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 4.2), steelMat);
      bench.position.set(bx, 0.25, -0.8);
      root.add(bench);
    }
    for (const tx of [-2.4, -0.8, 0.8, 2.4]) {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, 1.25), steelMat);
      gate.position.set(tx, 0.475, 1.8);
      const gateLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, 0.08, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 })
      );
      gateLed.position.set(tx, 0.96, 1.8);
      root.add(gate, gateLed);
    }
  } else {
    // Retail / Shops / Mall / Theater
    const counterColor =
      kind === 'shop_diner'
        ? 0xb91c1c
        : kind === 'shop_charging' || kind === 'shop_electronics'
          ? 0x0284c7
          : kind === 'shop_ammu' || kind === 'shop_clothing'
            ? 0x18181b
            : kind === 'shop_mart' || kind === 'shop_pharmacy'
              ? 0x065f46
              : kind === 'shop_bakery'
                ? 0x92400e
                : kind === 'shop_auto' || kind === 'shop_hardware'
                  ? 0xc2410c
                  : kind === 'shop_jewelry'
                    ? 0x312e81
                    : kind === 'shop_lifestyle'
                      ? 0x581c87
                      : 0x991b1b;
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.05, 1.25),
      new THREE.MeshStandardMaterial({ color: counterColor, roughness: 0.45 })
    );
    counter.position.set(0, 0.525, -4.9);
    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.09, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.3 })
    );
    counterTop.position.set(0, 1.08, -4.9);
    const clerk = buildClerkFigure(clerkShirtForKind(kind, 1));
    clerk.position.set(0, 0, -6.1);
    root.add(counter, counterTop, clerk);

    if (kind === 'shop_charging' || kind === 'shop_electronics') {
      const evMonitor = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 1.5, 0.14),
        new THREE.MeshStandardMaterial({
          color: 0x082f49,
          emissive: 0x06b6d4,
          emissiveIntensity: 0.72,
          roughness: 0.2,
        })
      );
      evMonitor.position.set(0, 1.75, -7.2);
      const demoTable = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.85, 1.4), steelMat);
      demoTable.position.set(floors > 1 ? -1.8 : -5.6, 0.425, -0.4);
      for (const offset of [-1.0, 0, 1.0]) {
        const phoneMock = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.04, 0.56),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2 })
        );
        phoneMock.position.set((floors > 1 ? -1.8 : -5.6) + offset, 0.88, -0.4);
        root.add(phoneMock);
      }
      const chargerTower = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 2.2, 0.65),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
      );
      chargerTower.position.set(floors > 1 ? 3.8 : 6.8, 1.1, -3.5);
      const glowStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 1.6, 0.68),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.8 })
      );
      glowStrip.position.set(floors > 1 ? 3.8 : 6.8, 1.15, -3.5);
      root.add(evMonitor, demoTable, chargerTower, glowStrip);
    } else if (kind === 'shop_diner' || kind === 'shop_bakery') {
      const pastryCase = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.15, 0.9),
        new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45, roughness: 0.1 })
      );
      pastryCase.position.set(1.3, 1.65, -4.85);
      root.add(pastryCase);
      for (const sx of [-1.8, 0, 1.8]) {
        const stoolPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 8), steelMat);
        stoolPole.position.set(sx, 0.325, -3.7);
        const cushion = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.12, 12),
          new THREE.MeshStandardMaterial({ color: kind === 'shop_bakery' ? 0xd97706 : 0xdc2626, roughness: 0.5 })
        );
        cushion.position.set(sx, 0.68, -3.7);
        root.add(stoolPole, cushion);
      }
      for (const bz of [-2.2, 1.2]) {
        const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.78, 1.1), counterTop.material as THREE.Material);
        table.position.set(floors > 1 ? -3.0 : -7.1, 0.39, bz);
        const seat = new THREE.Mesh(
          new THREE.BoxGeometry(1.7, 0.9, 0.65),
          new THREE.MeshStandardMaterial({ color: kind === 'shop_bakery' ? 0x92400e : 0xb91c1c, roughness: 0.55 })
        );
        seat.position.set(floors > 1 ? -3.0 : -7.1, 0.45, bz - 1.0);
        root.add(table, seat);
      }
    } else if (kind === 'shop_pharmacy') {
      const rxMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.5 });
      const rxH = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 0.14), rxMat);
      rxH.position.set(5.4, 2.2, -7.2);
      const rxV = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.5, 0.14), rxMat);
      rxV.position.set(5.4, 2.2, -7.2);
      const medShelf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.2, 6.2), counterTop.material as THREE.Material);
      medShelf.position.set(-7.2, 1.1, -0.6);
      root.add(rxH, rxV, medShelf);
    } else if (kind === 'shop_clothing' || kind === 'shop_lifestyle') {
      for (const rx of [-4.2, 4.2]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.8, 8), steelMat);
        rail.rotation.x = Math.PI * 0.5;
        rail.position.set(rx, 1.65, -0.5);
        for (let h = -1.6; h <= 1.6; h += 0.8) {
          const coat = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 0.95, 0.25),
            new THREE.MeshStandardMaterial({
              color: kind === 'shop_clothing' ? (h < 0 ? 0xf43f5e : 0x0f172a) : 0x7c3aed,
              roughness: 0.75,
            })
          );
          coat.position.set(rx, 1.15, -0.5 + h);
          root.add(coat);
        }
        root.add(rail);
      }
      const mirror = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 2.3, 1.5),
        new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.08 })
      );
      mirror.position.set(-9.1, 1.25, 0.2);
      root.add(mirror);
    } else if (kind === 'shop_jewelry') {
      for (const vx of [-3.6, 3.6]) {
        const vitrineBase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 3.6), leatherMat);
        vitrineBase.position.set(vx, 0.45, -0.4);
        const vitrineTop = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.65, 3.5),
          new THREE.MeshPhysicalMaterial({ color: 0xfef9c3, transparent: true, opacity: 0.35, roughness: 0.08 })
        );
        vitrineTop.position.set(vx, 1.22, -0.4);
        const goldBars = new THREE.Mesh(
          new THREE.BoxGeometry(0.6, 0.22, 1.8),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.15 })
        );
        goldBars.position.set(vx, 1.0, -0.4);
        root.add(vitrineBase, vitrineTop, goldBars);
      }
    } else if (kind === 'shop_auto' || kind === 'shop_hardware') {
      const liftMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4, metalness: 0.45 });
      for (const lx of [-4.4, -2.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 0.35), liftMat);
        post.position.set(lx, 1.6, -0.8);
        root.add(post);
      }
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.88 });
      for (let t = 0; t < 3; t++) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.26, 14), tireMat);
        tire.position.set(4.5, 0.14 + t * 0.28, -1.8);
        root.add(tire);
      }
      const pegWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.4, 4.2), steelMat);
      pegWall.position.set(8.8, 1.35, 4.6);
      root.add(pegWall);
    } else if (kind === 'shop_ammu') {
      const rackBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 0.3), steelMat);
      rackBack.position.set(0, 1.5, -7.1);
      for (let g = -2; g <= 2; g++) {
        const rifle = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.14, 0.08),
          new THREE.MeshStandardMaterial({ color: 0x09090b, metalness: 0.85, roughness: 0.3 })
        );
        rifle.position.set(g * 1.05, 1.65, -6.9);
        root.add(rifle);
      }
      const vest = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.95, 0.35),
        new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.7 })
      );
      vest.position.set(6.5, 1.25, -4.5);
      root.add(rackBack, vest);
    } else if (kind === 'shop_mall') {
      const trussMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.65 });
      const boutiqueSpecs: Array<[number, number, THREE.CanvasTexture]> = [
        [-8.95, -5.6, textures.shopClothing],
        [-8.95, 5.6, textures.shopJewelry],
        [8.95, -5.6, textures.shopElectronics],
        [8.95, 5.6, textures.shopMall],
      ];
      for (const [bx, bz, bTex] of boutiqueSpecs) {
        const front = new THREE.Mesh(
          new THREE.PlaneGeometry(3.1, 2.1),
          new THREE.MeshStandardMaterial({
            map: bTex,
            emissive: 0xffffff,
            emissiveMap: bTex,
            emissiveIntensity: 0.42,
            roughness: 0.25,
          })
        );
        front.rotation.y = bx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        front.position.set(bx, 1.35, bz);
        root.add(front);
      }
      for (const bz of [-0.6, 2.2]) {
        const table = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 14), counterTop.material as THREE.Material);
        table.position.set(-3.2, 0.76, bz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.76, 10), trussMat);
        leg.position.set(-3.2, 0.38, bz);
        root.add(table, leg);
      }
    } else if (kind === 'shop_theater') {
      const popCase = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.85, 0.7),
        new THREE.MeshPhysicalMaterial({
          color: 0xfef3c7,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.75,
        })
      );
      popCase.position.set(1.35, 1.52, -4.9);
      root.add(popCase);

      const runner = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.025, 10.6),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.9 })
      );
      runner.position.set(0, 0.015, 1.2);
      root.add(runner);

      const imaxScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(8.4, 2.65),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.cinemaScreen,
          emissive: 0xffffff,
          emissiveMap: textures.cinemaScreen,
          emissiveIntensity: 0.85,
          roughness: 0.18,
        })
      );
      imaxScreen.position.set(0, 2.28, -7.24);
      const screenFrame = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 2.95, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.4 })
      );
      screenFrame.position.set(0, 2.28, -7.32);
      const curtainMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.85 });
      for (const cx of [-4.65, 4.65]) {
        const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.3, 0.3), curtainMat);
        curtain.position.set(cx, 2.25, -7.18);
        root.add(curtain);
      }
      root.add(screenFrame, imaxScreen);

      // Stadium Velvet Seating positioned cleanly between West stairs (-5.2) & East elevator (6.8)
      const velvetMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.78 });
      const riserMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
      for (const side of [-1, 1]) {
        for (let row = 0; row < 3; row++) {
          const rz = -1.6 + row * 1.85;
          const ry = row * 0.28;
          const riser = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28 + ry, 1.55), riserMat);
          riser.position.set(side * 3.4, (0.28 + ry) * 0.5, rz);
          root.add(riser);
          for (let col = -1; col <= 1; col++) {
            const sx = side * 3.4 + col * 0.82;
            const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.65), velvetMat);
            seatBase.position.set(sx, 0.42 + ry, rz);
            const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.2), velvetMat);
            seatBack.position.set(sx, 0.82 + ry, rz + 0.26);
            root.add(seatBase, seatBack);
          }
        }
      }
    } else {
      const cooler = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 2.5, 4.4),
        new THREE.MeshPhysicalMaterial({
          color: 0xbae6fd,
          emissive: 0x0284c7,
          emissiveIntensity: 0.35,
          roughness: 0.15,
        })
      );
      cooler.position.set(8.4, 1.25, -4.4);
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 4.8), steelMat);
      shelf.position.set(-4.0, 0.95, 0.2);
      root.add(cooler, shelf);
    }
  }

  let elevatorCab: THREE.Group | null = null;
  let elevatorDoorL: THREE.Mesh | null = null;
  let elevatorDoorR: THREE.Mesh | null = null;

  // Multi-floor Stairwell, East Elevator Shaft & Upper Floors (Floors 2..N)
  if (floors > 1) {
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.62, metalness: 0.25 });
    const nosingMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const railPostMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 });

    // West Switchback Stairwell Flights (f = 0..floors-2)
    const stepCount = 14;
    const stepH = H / stepCount;
    const stepD = 7.4 / stepCount;
    for (let f = 0; f < floors - 1; f++) {
      const baseY = f * H;
      const evenFlight = f % 2 === 0;
      const laneX = evenFlight ? -8.15 : -6.15;
      for (let s = 0; s < stepCount; s++) {
        const yStep = baseY + (s + 0.5) * stepH;
        const zStep = evenFlight ? 3.55 - s * stepD : -3.55 + s * stepD;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(1.86, stepH * 0.96, stepD + 0.06), stepMat);
        tread.position.set(laneX, yStep, zStep);
        const nosing = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.04, 0.08), nosingMat);
        nosing.position.set(laneX, yStep + stepH * 0.48, zStep + (evenFlight ? 0.24 : -0.24));
        root.add(tread, nosing);
      }
      // Mid divider railing between West lane & Inner lane along x = -7.15
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 7.6), railPostMat);
      midRail.position.set(-7.15, baseY + H * 0.5 + 0.6, 0);
      root.add(midRail);
    }

    // East Elevator Shaft Enclosure Posts & Call Plaques + Cab
    for (const sx of [6.88, 9.12]) {
      for (const sz of [-1.78, 1.78]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, totalHeight, 0.18), trimMat);
        post.position.set(sx, totalHeight * 0.5, sz);
        root.add(post);
      }
    }
    const elevRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    for (let f = 0; f < floors; f++) {
      const fy = f * H;
      const header = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.45, 3.6), trimMat);
      header.position.set(6.88, fy + 3.1, 0);
      const callLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.18, 0.45),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5 })
      );
      callLed.position.set(6.84, fy + 2.8, 0);
      const callRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.88, 20), elevRingMat);
      callRing.rotation.x = -Math.PI * 0.5;
      callRing.position.set(5.95, fy + 0.03, 0);
      root.add(header, callLed, callRing);
    }

    const builtCab = buildElevatorCab(trimMat, steelMat, glassRailMat);
    elevatorCab = builtCab.cab;
    elevatorDoorL = builtCab.doorL;
    elevatorDoorR = builtCab.doorR;
    root.add(elevatorCab);

    // Upper Floor Slabs (cutouts cleanly around West Stairs [-9.2..-5.2, -3.95..3.95] & East Elevator [6.85..9.3, -1.75..1.75])
    const slabThickness = 0.16;
    for (let f = 1; f < floors; f++) {
      const fy = f * H;
      // North solid span
      const northSlab = new THREE.Mesh(new THREE.BoxGeometry(W, slabThickness, 3.55), floorMat);
      northSlab.position.set(0, fy - slabThickness * 0.5, -5.725);
      // South solid span
      const southSlab = new THREE.Mesh(new THREE.BoxGeometry(W, slabThickness, 3.55), floorMat);
      southSlab.position.set(0, fy - slabThickness * 0.5, 5.725);
      // Center main deck
      const centerSlab = new THREE.Mesh(new THREE.BoxGeometry(12.05, slabThickness, 7.9), floorMat);
      centerSlab.position.set(0.825, fy - slabThickness * 0.5, 0);
      // East corner aprons flanking elevator shaft
      const eastN = new THREE.Mesh(new THREE.BoxGeometry(2.45, slabThickness, 2.2), floorMat);
      eastN.position.set(8.075, fy - slabThickness * 0.5, -2.85);
      const eastS = new THREE.Mesh(new THREE.BoxGeometry(2.45, slabThickness, 2.2), floorMat);
      eastS.position.set(8.075, fy - slabThickness * 0.5, 2.85);
      root.add(northSlab, southSlab, centerSlab, eastN, eastS);

      // Protective Glass Guardrail along stairwell edge x = -5.18
      const stairGuard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 7.8), glassRailMat);
      stairGuard.position.set(-5.18, fy + 0.52, 0);
      root.add(stairGuard);

      // Upper-Floor Signage, Reception / Floor Desk, Clerk NPC & Lounge
      const floorSub =
        f === floors - 1
          ? `TOP FLOOR ${f + 1} OF ${floors} · TALK TO MANAGER [E]`
          : `FLOOR ${f + 1} OF ${floors} · PRESS [E] FOR DESK / ELEVATOR`;
      const floorTex = makeWallSignTexture(buildingName, floorSub, signBg, signFg);
      const floorSign = new THREE.Mesh(
        new THREE.PlaneGeometry(5.4, 1.25),
        new THREE.MeshStandardMaterial({
          map: floorTex,
          emissive: 0xffffff,
          emissiveMap: floorTex,
          emissiveIntensity: 0.35,
          roughness: 0.35,
        })
      );
      floorSign.position.set(0, fy + 3.0, -D * 0.5 + 0.16);

      const uDesk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.02, 1.15), darkWood);
      uDesk.position.set(0, fy + 0.51, -4.9);
      const uDeskTop = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.08, 1.3),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
      );
      uDeskTop.position.set(0, fy + 1.05, -4.9);
      const uClerk = buildClerkFigure(clerkShirtForKind(kind, f + 1));
      uClerk.position.set(0, fy, -6.1);

      const uRing = new THREE.Mesh(stationRingGeo, stationRingMat);
      uRing.rotation.x = -Math.PI * 0.5;
      uRing.position.set(0, fy + 0.03, -3.5);

      const uSofa = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 1.0), leatherMat);
      uSofa.position.set(2.4, fy + 0.275, 5.2);

      root.add(floorSign, uDesk, uDeskTop, uClerk, uRing, uSofa);
    }
  }

  return {
    group: root,
    elevatorCab,
    elevatorDoorL,
    elevatorDoorR,
    exitDoorL,
    exitDoorR,
    totalFloors: floors,
  };
}
