import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  EARTH_PLACES,
  HIGHWAY_COORDS,
  RAILWAY_STATIONS,
  ROAD_COORDS,
  ROAD_COORDS_X,
  ROAD_COORDS_Z,
  SHOPS,
} from './constants';
import { groundHeightAt } from './cityMath';
import { createBuildingGroup } from './models';
import {
  EXPRESS_RAIL_LOOP,
  FREIGHT_RAIL_LOOP,
  RAIL_CROSSING_POINTS,
  railLoopPerimeter,
  sampleRailTrack,
} from './railNetwork';
import type { ProceduralTexturePack } from './textures';
import type { BuildingBox, ShopDef, TrafficSignalPhase } from './types';

export interface TrafficSignalLenses {
  nsRed: THREE.MeshStandardMaterial;
  nsYellow: THREE.MeshStandardMaterial;
  nsGreen: THREE.MeshStandardMaterial;
  ewRed: THREE.MeshStandardMaterial;
  ewYellow: THREE.MeshStandardMaterial;
  ewGreen: THREE.MeshStandardMaterial;
}

export interface RailCrossingVisual {
  x: number;
  z: number;
  loopId: 'express' | 'freight';
  armLeft: THREE.Group;
  armRight: THREE.Group;
  flashLeft: THREE.MeshStandardMaterial;
  flashRight: THREE.MeshStandardMaterial;
}

export interface DoorHingePair {
  left: THREE.Group;
  right: THREE.Group;
}

export interface WorldEnvironment {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  sky: Sky;
  starField: THREE.Points;
  starMat: THREE.PointsMaterial;
  moonGroup: THREE.Group;
  moonMat: THREE.MeshStandardMaterial;
  cumulusClouds: THREE.Group;
  missionBeacon: THREE.Group;
  oceanMesh: THREE.Mesh;
  oceanUniforms: { uTime: { value: number }; uWaveAmp: { value: number } };
  surfFoamMesh: THREE.Mesh;
  surfFoamMat: THREE.MeshBasicMaterial;
  buildingMeshes: THREE.Object3D[];
  buildingDoors: Map<string, DoorHingePair>;
  signals: TrafficSignalLenses;
  lampBulbMat: THREE.MeshStandardMaterial;
  asphaltMat: THREE.MeshStandardMaterial;
  hwyMat: THREE.MeshStandardMaterial;
  sidewalkMat: THREE.MeshStandardMaterial;
  cloudMesh: THREE.Mesh;
  cloudMat: THREE.MeshBasicMaterial;
  overcastSkyMesh: THREE.Mesh;
  overcastSkyMat: THREE.MeshBasicMaterial;
  atcRadarDish: THREE.Group;
  ferrisWheel: THREE.Group;
  ferrisGondolas: THREE.Group[];
  palmCrowns: THREE.InstancedMesh;
  palmMeta: Array<{ x: number; y: number; z: number; scale: number; rotY: number }>;
  marqueeBulbMats: THREE.MeshStandardMaterial[];
  crossings: RailCrossingVisual[];
  birds: THREE.Group[];
  earthLandmarksGroup: THREE.Group;
}

export function updateTrafficSignalMaterials(signals: TrafficSignalLenses, phase: TrafficSignalPhase): void {
  const nsG = phase === 'ns_green' ? 2.4 : 0.08;
  const nsY = phase === 'ns_yellow' ? 2.4 : 0.08;
  const nsR = phase === 'ew_green' || phase === 'ew_yellow' ? 2.4 : 0.08;

  const ewG = phase === 'ew_green' ? 2.4 : 0.08;
  const ewY = phase === 'ew_yellow' ? 2.4 : 0.08;
  const ewR = phase === 'ns_green' || phase === 'ns_yellow' ? 2.4 : 0.08;

  signals.nsGreen.emissiveIntensity = nsG;
  signals.nsYellow.emissiveIntensity = nsY;
  signals.nsRed.emissiveIntensity = nsR;

  signals.ewGreen.emissiveIntensity = ewG;
  signals.ewYellow.emissiveIntensity = ewY;
  signals.ewRed.emissiveIntensity = ewR;
}

export function buildLosSolisWorld(
  scene: THREE.Scene,
  buildings: readonly BuildingBox[],
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): WorldEnvironment {
  const buildingDoors = new Map<string, DoorHingePair>();

  // 1. Crisp Earth Daytime Sky, Golden Hour Scattering & Celestial Dome
  const sky = new Sky();
  sky.scale.setScalar(30000);
  scene.add(sky);

  const skyUniforms = sky.material.uniforms;
  skyUniforms['turbidity'].value = 0.16;
  skyUniforms['rayleigh'].value = 1.55;
  skyUniforms['mieCoefficient'].value = 0.00004;
  skyUniforms['mieDirectionalG'].value = 0.48;
  skyUniforms['cloudCoverage'].value = 0.0;

  const sunDir = new THREE.Vector3(-0.76, 0.56, -0.32).normalize();
  skyUniforms['sunPosition'].value.copy(sunDir);

  scene.background = new THREE.Color(0x3a82c9);
  scene.fog = null;

  // Night Sky Starfield Dome (950 stars with realistic Kelvin star colors)
  const starCount = 950;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starColorTmp = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const u = ((i * 7919) % 1000) / 1000;
    const v = ((i * 3571) % 1000) / 1000;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.08 + v * 0.92); // upper hemisphere above horizon
    const rad = 14500;
    starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = rad * Math.cos(phi);
    starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);

    const tintPick = i % 5;
    if (tintPick === 0) starColorTmp.setHex(0xcfe8ff);
    else if (tintPick === 1) starColorTmp.setHex(0xfff1d6);
    else starColorTmp.setHex(0xffffff);
    const bright = 0.55 + ((i * 13) % 45) / 100;
    starCol[i * 3] = starColorTmp.r * bright;
    starCol[i * 3 + 1] = starColorTmp.g * bright;
    starCol[i * 3 + 2] = starColorTmp.b * bright;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    size: 2.4,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const starField = new THREE.Points(starGeo, starMat);
  scene.add(starField);

  // Orbiting 3D Earth Moon
  const moonGroup = new THREE.Group();
  const moonMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xcbd5e1,
    emissiveIntensity: 0.55,
    roughness: 0.92,
    fog: false,
  });
  const moonSphere = new THREE.Mesh(new THREE.SphereGeometry(165, 18, 14), moonMat);
  moonGroup.add(moonSphere);
  moonGroup.position.set(1600, 2200, -3200);
  moonGroup.visible = false;
  scene.add(moonGroup);

  // 2. Warm Morning Sun Key Light + Cool Sky/Ground Hemisphere Fill
  const hemiLight = new THREE.HemisphereLight(0xd9eaf7, 0x57534e, 0.85);
  hemiLight.position.set(0, 120, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4df, 2.05);
  sunLight.position.copy(sunDir).multiplyScalar(180);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 320;
    const d = 110;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.02;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // 3. 10 km x 10 km (100 km²) Textured Regional Terrain Mesh (-5000..+5000 X, -5000..+3980 Z)
  const terrainGeo = new THREE.PlaneGeometry(10000, 9000, 120, 108);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const colTmp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const wx = tPos.getX(i);
    const wz = tPos.getZ(i) - 500;
    const wy = groundHeightAt(wx, wz);
    tPos.setY(i, wy - 0.14);

    if (wz > 3560) {
      colTmp.setHex(0xf2deb2);
    } else if (wx > 600 && wz < -400) {
      colTmp.setHex(0xd4be92);
    } else if (wz < -110) {
      colTmp.setHex(0xa8b08a);
    } else if (Math.abs(wx) < 220 && Math.abs(wz) < 220) {
      colTmp.setHex(0x8c9199);
    } else {
      colTmp.setHex(0x9ca38c);
    }
    tColors[i * 3] = colTmp.r;
    tColors[i * 3 + 1] = colTmp.g;
    tColors[i * 3 + 2] = colTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: textures.hillGrass,
      bumpMap: textures.dirtBump,
      bumpScale: 0.14,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  terrainMesh.position.set(0, 0, -500);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 3b. Regional 4-Lane Interstate Highway Network across the 100 km² map
  const hwyMat = new THREE.MeshStandardMaterial({
    color: 0x2b2d33,
    roughness: 0.88,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const nsHwyGeo = new THREE.PlaneGeometry(21, 7880);
  nsHwyGeo.rotateX(-Math.PI * 0.5);
  const nsHalfLegGeo = new THREE.PlaneGeometry(21, 3960);
  nsHalfLegGeo.rotateX(-Math.PI * 0.5);
  for (const hx of HIGHWAY_COORDS) {
    if (hx === 0) {
      // Split central interstate so it passes beneath Downtown/Vinewood Overlook without cutting across the dirt turnout
      const northLeg = new THREE.Mesh(nsHalfLegGeo, hwyMat);
      northLeg.position.set(0, 0.08, -2200);
      northLeg.receiveShadow = true;
      const southLeg = new THREE.Mesh(nsHalfLegGeo, hwyMat);
      southLeg.position.set(0, 0.08, 2080);
      southLeg.receiveShadow = true;
      scene.add(northLeg, southLeg);
    } else {
      const hwy = new THREE.Mesh(nsHwyGeo, hwyMat);
      hwy.position.set(hx, 0.08, -260);
      hwy.receiveShadow = true;
      scene.add(hwy);
    }
  }
  const ewHwyGeo = new THREE.PlaneGeometry(8800, 21);
  ewHwyGeo.rotateX(-Math.PI * 0.5);
  for (const hz of [-2600, 0, 2500, 3620]) {
    const hwy = new THREE.Mesh(ewHwyGeo, hwyMat);
    hwy.position.set(0, 0.09, hz);
    hwy.receiveShadow = true;
    scene.add(hwy);
  }

  // Regional Highway Yellow Dashed Centerlines (InstancedMesh)
  const hwyDashGeo = new THREE.PlaneGeometry(0.32, 9);
  hwyDashGeo.rotateX(-Math.PI * 0.5);
  const hwyDashMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const hwyDashMatrices: THREE.Matrix4[] = [];
  const dashDummy = new THREE.Object3D();
  for (const hx of HIGHWAY_COORDS) {
    for (let z = -4000; z <= 3600; z += 42) {
      if (Math.abs(hx) < 100 && z > -220 && z < 95) continue;
      dashDummy.position.set(hx, Math.max(0.14, groundHeightAt(hx, z) + 0.14), z);
      dashDummy.rotation.set(0, 0, 0);
      dashDummy.updateMatrix();
      hwyDashMatrices.push(dashDummy.matrix.clone());
    }
  }
  for (const hz of [-2600, 0, 2500, 3620]) {
    for (let x = -4200; x <= 4200; x += 42) {
      if (Math.abs(hz) < 100 && Math.abs(x) < 95) continue;
      dashDummy.position.set(x, Math.max(0.14, groundHeightAt(x, hz) + 0.14), hz);
      dashDummy.rotation.set(0, Math.PI * 0.5, 0);
      dashDummy.updateMatrix();
      hwyDashMatrices.push(dashDummy.matrix.clone());
    }
  }
  const hwyDashInst = new THREE.InstancedMesh(hwyDashGeo, hwyDashMat, hwyDashMatrices.length);
  hwyDashMatrices.forEach((m, i) => hwyDashInst.setMatrixAt(i, m));
  hwyDashInst.computeBoundingSphere();
  scene.add(hwyDashInst);

  // 3c. Expanded Downtown & Midtown Weathered Asphalt Road Deck (x: -204..156, z: -84..236)
  const asphaltGeo = new THREE.PlaneGeometry(360, 320);
  asphaltGeo.rotateX(-Math.PI * 0.5);
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphalt,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.06,
    roughness: 0.86,
    metalness: 0.04,
  });
  const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphaltMesh.position.set(-24, 0.015, 76);
  asphaltMesh.receiveShadow = true;
  scene.add(asphaltMesh);

  // 4. Raised Granite-Curb Concrete Sidewalk Blocks (36 urban blocks across expanded city)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sidewalk,
    bumpMap: textures.sidewalkBump,
    bumpScale: 0.035,
    roughness: 0.84,
    metalness: 0.04,
  });
  const blockCentersX = [-144, -96, -48, 0, 48, 96];
  const blockCentersZ = [-48, 0, 48, 96, 144, 192];
  const blockGeo = new THREE.BoxGeometry(29.2, 0.09, 29.2);
  for (const bx of blockCentersX) {
    for (const bz of blockCentersZ) {
      const pad = new THREE.Mesh(blockGeo, sidewalkMat);
      pad.position.set(bx, 0.05, bz);
      pad.receiveShadow = true;
      scene.add(pad);
    }
  }

  const lawn = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.04, 24),
    new THREE.MeshStandardMaterial({ color: 0x3b6e38, roughness: 0.94 })
  );
  lawn.position.set(0, 0.11, 0);
  lawn.receiveShadow = true;
  scene.add(lawn);

  // 5. Downtown & Midtown Road Lane Centerlines & Painted Zebra Crosswalks
  const stripeGeo = new THREE.PlaneGeometry(0.24, 3.4);
  stripeGeo.rotateX(-Math.PI * 0.5);
  const stripeMat = new THREE.MeshBasicMaterial({
    color: 0xeab308,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const stripeMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (const rx of ROAD_COORDS_X) {
    for (let z = -80; z <= 224; z += 7.5) {
      if (ROAD_COORDS_Z.some((rz) => Math.abs(z - rz) < 9.5)) continue;
      dummy.position.set(rx, 0.035, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      stripeMatrices.push(dummy.matrix.clone());
    }
  }
  for (const rz of ROAD_COORDS_Z) {
    const isCoreSplitEw = Math.abs(rz) <= 72 && rz !== -72;
    const minX = isCoreSplitEw ? -76 : -174;
    const maxX = isCoreSplitEw ? 76 : 128;
    for (let x = minX; x <= maxX; x += 7.5) {
      if (ROAD_COORDS_X.some((rx) => Math.abs(x - rx) < 9.5)) continue;
      dummy.position.set(x, 0.035, rz);
      dummy.rotation.set(0, Math.PI * 0.5, 0);
      dummy.updateMatrix();
      stripeMatrices.push(dummy.matrix.clone());
    }
  }
  const stripeInst = new THREE.InstancedMesh(stripeGeo, stripeMat, stripeMatrices.length);
  stripeMatrices.forEach((m, idx) => stripeInst.setMatrixAt(idx, m));
  stripeInst.computeBoundingSphere();
  scene.add(stripeInst);

  // Zebra Crosswalks at Downtown & Midtown intersections
  const crossGeo = new THREE.PlaneGeometry(0.55, 2.2);
  crossGeo.rotateX(-Math.PI * 0.5);
  const crossMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const crossMatrices: THREE.Matrix4[] = [];
  for (const ix of [-72, -24, 24, 72]) {
    for (const iz of [-24, 24, 72, 120, 168]) {
      for (let off = -4.5; off <= 4.5; off += 1.5) {
        dummy.position.set(ix + off, 0.036, iz + 8.5);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        crossMatrices.push(dummy.matrix.clone());
        dummy.position.set(ix + off, 0.036, iz - 8.5);
        dummy.updateMatrix();
        crossMatrices.push(dummy.matrix.clone());
      }
    }
  }
  const crossInst = new THREE.InstancedMesh(crossGeo, crossMat, crossMatrices.length);
  crossMatrices.forEach((m, idx) => crossInst.setMatrixAt(idx, m));
  crossInst.computeBoundingSphere();
  scene.add(crossInst);

  // 6. Traffic Lights at Major Intersections
  const signals: TrafficSignalLenses = {
    nsRed: new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.1 }),
    nsYellow: new THREE.MeshStandardMaterial({ color: 0x422006, emissive: 0xf59e0b, emissiveIntensity: 0.1 }),
    nsGreen: new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.4 }),
    ewRed: new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 2.4 }),
    ewYellow: new THREE.MeshStandardMaterial({ color: 0x422006, emissive: 0xf59e0b, emissiveIntensity: 0.1 }),
    ewGreen: new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0.1 }),
  };

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.4, metalness: 0.7 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
  const lensGeo = new THREE.SphereGeometry(0.11, 8, 8);

  const signalIntersections: Array<[number, number]> = [
    [24, 24],
    [-24, 24],
    [24, -24],
    [-24, -24],
    [24, 72],
    [-24, 72],
    [-72, 120],
    [-24, 120],
    [24, 120],
    [72, 120],
    [-72, 168],
    [24, 168],
  ];
  for (const [ix, iz] of signalIntersections) {
    const nsPole = new THREE.Group();
    nsPole.position.set(ix + 8.5, 0, iz - 8.5);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 8), poleMat);
    post.position.y = 2.7;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 4.2, 8), poleMat);
    arm.rotation.z = Math.PI * 0.5;
    arm.position.set(-2.0, 5.1, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.92, 0.3), housingMat);
    box.position.set(-3.4, 4.9, 0);
    const lR = new THREE.Mesh(lensGeo, signals.nsRed);
    lR.position.set(-3.4, 5.18, 0.16);
    const lY = new THREE.Mesh(lensGeo, signals.nsYellow);
    lY.position.set(-3.4, 4.9, 0.16);
    const lG = new THREE.Mesh(lensGeo, signals.nsGreen);
    lG.position.set(-3.4, 4.62, 0.16);
    nsPole.add(post, arm, box, lR, lY, lG);
    scene.add(nsPole);

    const ewPole = new THREE.Group();
    ewPole.position.set(ix - 8.5, 0, iz + 8.5);
    ewPole.rotation.y = Math.PI * 0.5;
    const post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.4, 8), poleMat);
    post2.position.y = 2.7;
    const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 4.2, 8), poleMat);
    arm2.rotation.z = Math.PI * 0.5;
    arm2.position.set(-2.0, 5.1, 0);
    const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.92, 0.3), housingMat);
    box2.position.set(-3.4, 4.9, 0);
    const lR2 = new THREE.Mesh(lensGeo, signals.ewRed);
    lR2.position.set(-3.4, 5.18, 0.16);
    const lY2 = new THREE.Mesh(lensGeo, signals.ewYellow);
    lY2.position.set(-3.4, 4.9, 0.16);
    const lG2 = new THREE.Mesh(lensGeo, signals.ewGreen);
    lG2.position.set(-3.4, 4.62, 0.16);
    ewPole.add(post2, arm2, box2, lR2, lY2, lG2);
    scene.add(ewPole);
  }

  // 7. Sidewalk Streetlamps (InstancedMesh)
  const lampPostGeo = new THREE.CylinderGeometry(0.09, 0.13, 5.2, 8);
  lampPostGeo.translate(0, 2.6, 0);
  const lampBulbGeo = new THREE.BoxGeometry(0.55, 0.12, 0.25);
  lampBulbGeo.translate(0.25, 5.2, 0);
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde68a,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const lampCoords: Array<[number, number, number]> = [];
  for (let z = -60; z <= 204; z += 48) {
    lampCoords.push([-111.6, z, Math.PI]);
    lampCoords.push([-63.6, z, Math.PI]);
    lampCoords.push([-15.6, z, 0]);
    lampCoords.push([15.6, z, Math.PI]);
    lampCoords.push([32.4, z, 0]);
    lampCoords.push([80.4, z, 0]);
  }
  const lampPostInst = new THREE.InstancedMesh(lampPostGeo, poleMat, lampCoords.length);
  const lampBulbInst = new THREE.InstancedMesh(lampBulbGeo, lampBulbMat, lampCoords.length);
  lampCoords.forEach(([lx, lz, ry], idx) => {
    dummy.position.set(lx, 0, lz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPostInst.setMatrixAt(idx, dummy.matrix);
    lampBulbInst.setMatrixAt(idx, dummy.matrix);
  });
  lampPostInst.computeBoundingSphere();
  lampBulbInst.computeBoundingSphere();
  scene.add(lampPostInst, lampBulbInst);

  // 8. Iconic "LOS SOLIS" Hillside Sign (Western Slope) & Vinewood Scenic Overlook Bluff
  const signGroup = new THREE.Group();
  const signY = groundHeightAt(-88, -135);
  signGroup.position.set(-88, signY, -135);
  signGroup.rotation.y = 0.22;
  const signBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 10),
    new THREE.MeshBasicMaterial({
      map: textures.vinewoodSign,
      transparent: true,
      side: THREE.DoubleSide,
    })
  );
  signBoard.position.y = 9.2;
  signGroup.add(signBoard);
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.5 });
  for (let sx = -15; sx <= 15; sx += 7.5) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 9.5, 6), strutMat);
    strut.position.set(sx, 3.8, -0.5);
    signGroup.add(strut);
  }
  scene.add(signGroup);

  // Vinewood Overlook Compacted Dirt/Gravel Pad & Canyon Connector (centered at (0, -148), y = 14.5)
  const dirtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.dirtGravel,
    bumpMap: textures.dirtBump,
    bumpScale: 0.18,
    roughness: 0.95,
    metalness: 0.02,
  });
  const overlookPad = new THREE.Mesh(new THREE.CylinderGeometry(25.5, 28.0, 0.28, 28), dirtMat);
  overlookPad.position.set(0, 14.44, -148);
  overlookPad.receiveShadow = true;
  scene.add(overlookPad);

  // Winding dirt ramp connecting Overlook west to Canyon Descent Road (-24)
  for (let s = 0; s < 6; s++) {
    const t = s / 5;
    const rx = -14 - t * 14;
    const rz = -146 + t * 14;
    const ry = groundHeightAt(rx, rz);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.18, 7.5), dirtMat);
    seg.position.set(rx, ry + 0.04, rz);
    seg.rotation.y = 0.62;
    seg.receiveShadow = true;
    scene.add(seg);
  }

  // Hillside Canyon Asphalt Descent Road with Concrete Guardrail Posts (x = -24, z = -158..-84)
  for (let z = -158; z <= -86; z += 6) {
    const y0 = groundHeightAt(-24, z);
    const y1 = groundHeightAt(-24, z + 6);
    const dy = y1 - y0;
    const slopeAng = Math.atan2(dy, 6);
    const roadSeg = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 0.18, 6.4),
      new THREE.MeshStandardMaterial({ color: 0x2c3038, map: textures.asphalt, roughness: 0.88 })
    );
    roadSeg.position.set(-24, (y0 + y1) * 0.5 + 0.05, z + 3);
    roadSeg.rotation.x = -slopeAng;
    roadSeg.receiveShadow = true;
    scene.add(roadSeg);
    if (z % 12 === 0) {
      const guardPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.72, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x71717a, roughness: 0.6 })
      );
      guardPost.position.set(-18.2, y0 + 0.36, z);
      scene.add(guardPost);
    }
  }

  // 4 Weathered Red-and-White Striped Roadblock Barricades along the Bluff Rim (z = -133.2)
  const woodLegMat = new THREE.MeshStandardMaterial({ color: 0x8c8273, roughness: 0.9 });
  const stripeMatBar = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.barrierStripe,
    roughness: 0.72,
  });
  const barricadeSpots: Array<[number, number, number]> = [
    [-6.0, -133.2, 0.18],
    [-2.0, -133.5, -0.05],
    [2.1, -133.4, 0.08],
    [6.1, -133.1, -0.15],
  ];
  for (const [bx, bz, bry] of barricadeSpots) {
    const by = groundHeightAt(bx, bz);
    const bar = new THREE.Group();
    bar.position.set(bx, by, bz);
    bar.rotation.y = bry;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.38, 0.09), stripeMatBar);
    plank.position.set(0, 0.95, 0);
    plank.castShadow = !isSoftwareGl;
    const lowerPlank = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.24, 0.07), woodLegMat);
    lowerPlank.position.set(0, 0.45, 0);
    for (const sx of [-1.25, 1.25]) {
      const legF = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), woodLegMat);
      legF.position.set(sx, 0.56, 0.22);
      legF.rotation.x = 0.22;
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), woodLegMat);
      legB.position.set(sx, 0.56, -0.22);
      legB.rotation.x = -0.22;
      bar.add(legF, legB);
    }
    bar.add(plank, lowerPlank);
    scene.add(bar);
  }

  // Overlook Concrete Drainage Culvert, Roadside Rocks & Orange Diamond Hazard Sign
  const pipeY = groundHeightAt(-0.8, -129.0);
  const culvert = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 2.8, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92, side: THREE.DoubleSide })
  );
  culvert.rotation.z = Math.PI * 0.48;
  culvert.rotation.y = 0.42;
  culvert.position.set(-0.8, pipeY + 0.48, -129.0);
  scene.add(culvert);

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b675e, roughness: 0.96 });
  for (const [rx, rz, rs] of [
    [-3.6, -130.2, 1.15],
    [2.3, -129.2, 1.35],
    [5.8, -130.6, 0.95],
    [-8.4, -131.5, 1.1],
  ] as Array<[number, number, number]>) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
    rock.scale.set(1.4, 0.72, 1.1);
    rock.position.set(rx, groundHeightAt(rx, rz) + 0.25, rz);
    rock.rotation.set(0.3, rx, 0.2);
    scene.add(rock);
  }

  const signPostY = groundHeightAt(4.8, -130.0);
  const hazardSign = new THREE.Group();
  hazardSign.position.set(4.8, signPostY, -130.0);
  const hzPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), poleMat);
  hzPost.position.y = 0.7;
  const hzDiamond = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.62, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 })
  );
  hzDiamond.position.set(0, 1.25, 0);
  hzDiamond.rotation.z = Math.PI * 0.25;
  hazardSign.add(hzPost, hzDiamond);
  scene.add(hazardSign);

  // Multi-Tier California Pine & Foothill Evergreens (Organic staggered whorls + grounded contact shadows)
  const barkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.bark, roughness: 0.94 });
  const folMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.foliage, roughness: 0.86 });
  const treeShadowGeo = new THREE.PlaneGeometry(1, 1);
  treeShadowGeo.rotateX(-Math.PI * 0.5);
  const treeShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const pineSpots: Array<[number, number, number]> = [
    [-13.5, -145.5, 1.3],
    [-15.8, -134.5, 1.35],
    [-11.2, -127.0, 1.15],
    [-22.0, -121.0, 1.25],
    [13.8, -137.0, 1.25],
    [16.5, -125.0, 1.2],
    [-38.0, -116.0, 1.4],
    [42.0, -114.0, 1.25],
    [-56.0, -108.0, 1.3],
    [58.0, -104.0, 1.35],
    [-376.0, -3372.0, 1.35],
    [-422.0, -3378.0, 1.28],
    [-382.0, -3426.0, 1.22],
    [-2765.0, -3915.0, 1.3],
    [-2840.0, -3980.0, 1.25],
  ];
  for (const [tx, tz, sc] of pineSpots) {
    const ty = groundHeightAt(tx, tz);
    const pine = new THREE.Group();
    pine.position.set(tx, ty, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * sc, 0.48 * sc, 11.2 * sc, 10), barkMat);
    trunk.position.y = 5.6 * sc;
    trunk.castShadow = !isSoftwareGl;
    pine.add(trunk);
    // Organic staggered bough whorls instead of rigid geometric cones
    for (let tier = 0; tier < 7; tier++) {
      const r = (3.1 - tier * 0.36) * sc;
      const h = (2.7 - tier * 0.22) * sc;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), folMat);
      cone.position.y = (3.5 + tier * 1.32) * sc;
      cone.scale.set(1.0 + (tier % 2) * 0.08, 1.0, 0.94 + (tier % 3) * 0.06);
      cone.rotation.set(0.03 * Math.sin(tier + tx), tier * 0.85, 0.03 * Math.cos(tier + tz));
      cone.castShadow = !isSoftwareGl;
      pine.add(cone);
    }
    const pShadow = new THREE.Mesh(treeShadowGeo, treeShadowMat);
    pShadow.scale.set(5.4 * sc, 5.4 * sc, 1);
    pShadow.position.y = 0.03;
    pine.add(pShadow);
    scene.add(pine);
  }

  // Broad-Canopy California Live Oak Trees framing foreground right & left
  const oakSpots: Array<[number, number, number]> = [
    [12.2, -143.0, 1.24],
    [-16.8, -148.5, 1.18],
    [22.5, -132.0, 1.28],
    [-29.5, -134.0, 1.2],
  ];
  for (const [ox, oz, osc] of oakSpots) {
    const oy = groundHeightAt(ox, oz);
    const oak = new THREE.Group();
    oak.position.set(ox, oy, oz);
    const oTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * osc, 0.58 * osc, 5.4 * osc, 10), barkMat);
    oTrunk.position.y = 2.7 * osc;
    oTrunk.castShadow = !isSoftwareGl;
    oak.add(oTrunk);
    // Angled primary oak limbs
    for (const [bx, bz, rot] of [
      [-0.85, 0.4, 0.48],
      [0.85, -0.35, -0.45],
    ]) {
      const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * osc, 0.22 * osc, 2.8 * osc, 7), barkMat);
      bough.position.set(bx * osc, 4.3 * osc, bz * osc);
      bough.rotation.z = rot;
      oak.add(bough);
    }
    const puffs: Array<[number, number, number, number]> = [
      [0, 6.0, 0, 2.75],
      [-1.9, 5.2, 0.9, 2.15],
      [1.8, 5.3, -0.8, 2.25],
      [-0.7, 6.5, -1.45, 2.05],
      [0.95, 6.6, 1.25, 1.95],
      [0.2, 7.1, -0.2, 1.75],
    ];
    for (const [px, py, pz, pr] of puffs) {
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(pr * osc, 1), folMat);
      canopy.position.set(px * osc, py * osc, pz * osc);
      canopy.scale.set(1.25, 0.78, 1.15);
      canopy.castShadow = !isSoftwareGl;
      oak.add(canopy);
    }
    const oShadow = new THREE.Mesh(treeShadowGeo, treeShadowMat);
    oShadow.scale.set(6.8 * osc, 6.8 * osc, 1);
    oShadow.position.y = 0.03;
    oak.add(oShadow);
    scene.add(oak);
  }

  // Regional Instanced Forest Groves, Coastal Boulders & Hillside Chaparral Bushes
  const regionalForestSpots: Array<[number, number]> = [];
  for (let i = 0; i < 84; i++) {
    // Vinewood Hills & North Valley slopes (avoid road at x=-24 and Overlook pad)
    const ang = i * 2.39996;
    const rad = 32 + (i % 14) * 28;
    const fx = Math.cos(ang) * rad * 1.45;
    const fz = -155 - Math.abs(Math.sin(ang)) * 340;
    if (Math.hypot(fx, fz + 148) < 28 || Math.abs(fx + 24) < 12) continue;
    regionalForestSpots.push([fx, fz]);
  }
  for (let i = 0; i < 36; i++) {
    // Mount Chiliad & Paleto Bay timberlands
    const a = i * 1.85;
    regionalForestSpots.push([-400 + Math.cos(a) * (42 + (i % 6) * 28), -3400 + Math.sin(a) * (42 + (i % 6) * 28)]);
    regionalForestSpots.push([-2800 + Math.sin(a) * (65 + (i % 5) * 32), -3950 + Math.cos(a) * (65 + (i % 5) * 32)]);
  }
  const fTrunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 6.8, 7);
  fTrunkGeo.translate(0, 3.4, 0);
  const fConeA = new THREE.ConeGeometry(2.6, 4.6, 10);
  fConeA.translate(0, 5.2, 0);
  const fConeB = new THREE.ConeGeometry(2.0, 4.0, 10);
  fConeB.translate(0, 7.6, 0);
  const fConeC = new THREE.ConeGeometry(1.3, 3.2, 10);
  fConeC.translate(0, 9.7, 0);
  const fCrownGeo = mergeGeometries([fConeA, fConeB, fConeC]);
  fConeA.dispose();
  fConeB.dispose();
  fConeC.dispose();

  const forestTrunks = new THREE.InstancedMesh(fTrunkGeo, barkMat, regionalForestSpots.length);
  const forestCrowns = new THREE.InstancedMesh(fCrownGeo, folMat, regionalForestSpots.length);
  const fTint = new THREE.Color();
  regionalForestSpots.forEach(([fx, fz], idx) => {
    const fy = groundHeightAt(fx, fz);
    const sc = 0.85 + ((idx * 19) % 45) / 100;
    dummy.position.set(fx, fy - 0.12, fz);
    dummy.rotation.set(0, idx * 0.95, 0);
    dummy.scale.set(sc, sc * (0.95 + (idx % 3) * 0.1), sc);
    dummy.updateMatrix();
    forestTrunks.setMatrixAt(idx, dummy.matrix);
    forestCrowns.setMatrixAt(idx, dummy.matrix);
    fTint.setHSL(0.27 + ((idx % 5) - 2) * 0.015, 0.36 + (idx % 3) * 0.06, 0.32 + (idx % 4) * 0.04);
    forestCrowns.setColorAt(idx, fTint);
  });
  forestTrunks.computeBoundingSphere();
  forestCrowns.computeBoundingSphere();
  scene.add(forestTrunks, forestCrowns);

  // Chaparral Scrub Bushes & Natural Boulders around Overlook Rim, Hills & Vespucci Coast
  const scrubCoords: Array<[number, number]> = [];
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const ringR = 25.5 + (i % 5) * 4.5;
    const sx = Math.cos(a) * ringR;
    const sz = -148 + Math.sin(a) * ringR;
    if (Math.abs(sx + 24) < 8 || (sx > -9 && sx < 9 && sz > -135 && sz < -126)) continue;
    scrubCoords.push([sx, sz]);
  }
  const bushClusterGeo = new THREE.IcosahedronGeometry(0.72, 1);
  bushClusterGeo.scale(1.35, 0.72, 1.15);
  bushClusterGeo.translate(0, 0.38, 0);
  const scrubMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.foliage, roughness: 0.9 });
  const scrubInst = new THREE.InstancedMesh(bushClusterGeo, scrubMat, scrubCoords.length);
  scrubCoords.forEach(([sx, sz], idx) => {
    const sy = groundHeightAt(sx, sz);
    const sc = 0.75 + ((idx * 23) % 55) / 100;
    dummy.position.set(sx, sy - 0.06, sz);
    dummy.rotation.set(0, idx * 1.4, 0);
    dummy.scale.set(sc, sc * 0.9, sc);
    dummy.updateMatrix();
    scrubInst.setMatrixAt(idx, dummy.matrix);
    fTint.setHSL(0.24 + ((idx % 4) - 1) * 0.025, 0.32, 0.36 + (idx % 3) * 0.05);
    scrubInst.setColorAt(idx, fTint);
  });
  scrubInst.computeBoundingSphere();
  scene.add(scrubInst);

  // Coastal & Canyon Granite Boulders (InstancedMesh)
  const boulderCoords: Array<[number, number]> = [];
  for (let x = -2800; x <= -2380; x += 48) {
    if (Math.abs(x + 2600) > 22) boulderCoords.push([x, 3662 + ((x * 7) % 12)]);
  }
  for (let i = 0; i < 28; i++) {
    const a = i * 0.72;
    const bx = Math.cos(a) * (27 + (i % 4) * 6);
    const bz = -148 + Math.sin(a) * (27 + (i % 4) * 6);
    if (Math.abs(bx + 24) > 8) boulderCoords.push([bx, bz]);
  }
  const boulderGeo = new THREE.DodecahedronGeometry(0.95, 1);
  const boulderInst = new THREE.InstancedMesh(boulderGeo, rockMat, boulderCoords.length);
  boulderCoords.forEach(([bx, bz], idx) => {
    const by = groundHeightAt(bx, bz);
    const sc = 0.65 + ((idx * 31) % 60) / 100;
    dummy.position.set(bx, by + 0.15 * sc, bz);
    dummy.rotation.set(idx * 0.5, idx * 1.2, idx * 0.3);
    dummy.scale.set(sc * 1.35, sc * 0.72, sc * 1.05);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(idx, dummy.matrix);
  });
  boulderInst.computeBoundingSphere();
  scene.add(boulderInst);

  // 9. Regional Landmarks across all 9 GTA V Locations
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x333842, roughness: 0.9, metalness: 0.04 });
  const runwayMat = new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.86 });

  // LSIA International Airport Complex (Textured Runways 24L/24R, Jetways, Theme Building, ATC Radar, Ground Fleet & Widebody Jets)
  const { atcRadarDish } = buildAirportComplex(scene, textures, isSoftwareGl);

  // Express & Freight Rail Loops, Viaduct Bridges, 4 Railway Stations & Animated Level Crossings
  const crossings = buildRailwayInfrastructure(scene, textures, isSoftwareGl, buildingDoors);

  // Fort Zancudo Airbase Concrete Apron, Runways & Spherical Radar Dome (-3650, -900)
  const fzApron = new THREE.Mesh(new THREE.BoxGeometry(460, 0.14, 340), apronMat);
  fzApron.position.set(-3650, 0.04, -900);
  const fzRunway = new THREE.Mesh(new THREE.BoxGeometry(760, 0.2, 34), runwayMat);
  fzRunway.position.set(-3650, 0.1, -860);
  const fzRadarDome = new THREE.Mesh(
    new THREE.SphereGeometry(8.5, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 })
  );
  fzRadarDome.position.set(-3560, 12, -965);
  const fzRadarPedestal = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 12, 12), apronMat);
  fzRadarPedestal.position.set(-3560, 6, -965);
  scene.add(fzApron, fzRunway, fzRadarDome, fzRadarPedestal);

  // Sandy Shores Airfield Paved Pad, Airstrip, Bush Plane & Alamo Sea Lake (2820, -2600)
  const sandyY = Math.max(0.1, groundHeightAt(2820, -2600));
  const sandyApron = new THREE.Mesh(new THREE.BoxGeometry(240, 0.16, 170), apronMat);
  sandyApron.position.set(2820, sandyY + 0.04, -2600);
  const desertRunway = new THREE.Mesh(new THREE.BoxGeometry(580, 0.22, 24), runwayMat);
  desertRunway.position.set(2860, sandyY + 0.09, -2600);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 });
  const bushPlane = new THREE.Group();
  const bpBody = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.8, 1.9), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 }));
  bpBody.position.y = 1.6;
  const bpWing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 12.5), bushMat);
  bpWing.position.set(1.0, 2.5, 0);
  bushPlane.add(bpBody, bpWing);
  bushPlane.position.set(2830, sandyY + 0.12, -2625);
  bushPlane.rotation.y = 0.4;
  const alamoSea = new THREE.Mesh(
    new THREE.PlaneGeometry(1650, 950),
    new THREE.MeshPhysicalMaterial({ color: 0x0c4a6e, roughness: 0.18, metalness: 0.12 })
  );
  alamoSea.rotation.x = -Math.PI * 0.5;
  alamoSea.position.set(1750, Math.max(0.5, groundHeightAt(1750, -2250)) + 0.2, -2250);
  scene.add(sandyApron, desertRunway, bushPlane, alamoSea);

  // Mount Chiliad Summit Observation Deck (-400, -3400, y=58)
  const chiliadDeck = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.45, 24),
    new THREE.MeshStandardMaterial({ color: 0x78512d, roughness: 0.9 })
  );
  chiliadDeck.position.set(-400, 58.15, -3400);
  const chiliadRail = new THREE.Mesh(
    new THREE.BoxGeometry(24, 1.1, 0.25),
    new THREE.MeshStandardMaterial({ color: 0x573b22, roughness: 0.9 })
  );
  chiliadRail.position.set(-400, 58.9, -3388.2);
  scene.add(chiliadDeck, chiliadRail);

  // Paleto Bay Timber Stacks & Coastal Viaduct (-2800, -3950, y=2.0)
  const paletoPad = new THREE.Mesh(new THREE.BoxGeometry(180, 0.18, 160), apronMat);
  paletoPad.position.set(-2800, 2.05, -3950);
  scene.add(paletoPad);
  const logMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.92 });
  for (let l = 0; l < 4; l++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 11, 8), logMat);
    log.rotation.z = Math.PI * 0.5;
    log.position.set(-2828, 2.75 + (l % 2) * 1.15, -3936 + Math.floor(l / 2) * 1.6);
    scene.add(log);
  }

  // Galileo Observatory Plaza & White Dome (320, -1800)
  const vwY = groundHeightAt(320, -1800);
  const vwPlaza = new THREE.Mesh(new THREE.CylinderGeometry(36, 38, 0.25, 24), apronMat);
  vwPlaza.position.set(320, vwY + 0.08, -1800);
  const obsDome = new THREE.Mesh(
    new THREE.SphereGeometry(12, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.15 })
  );
  obsDome.position.set(280, groundHeightAt(280, -1845) + 14, -1845);
  scene.add(vwPlaza, obsDome);

  // Del Perro Pier, Ferris Wheel Silhouette & Vespucci Umbrellas (-2600, 3680)
  const boardwalk = new THREE.Mesh(
    new THREE.BoxGeometry(420, 0.12, 18),
    new THREE.MeshStandardMaterial({ color: 0x855836, roughness: 0.88 })
  );
  boardwalk.position.set(-2600, -0.02, 3652);
  const pierDeck = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.22, 240),
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 })
  );
  pierDeck.position.set(-2600, 0.05, 3782);
  pierDeck.receiveShadow = true;
  const ferrisWheel = new THREE.Group();
  const ferrisGondolas: THREE.Group[] = [];
  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(13, 0.45, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.55, roughness: 0.35 })
  );
  const wheelInner = new THREE.Mesh(
    new THREE.TorusGeometry(7.2, 0.22, 6, 20),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.35 })
  );
  ferrisWheel.add(wheelRim, wheelInner);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.6 });
  const gondolaColors = [0xfef08a, 0x38bdf8, 0xf43f5e, 0x34d399];
  for (let g = 0; g < 8; g++) {
    const ang = (g / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 26, 6), spokeMat);
    spoke.rotation.z = ang;
    ferrisWheel.add(spoke);
    const gondolaPivot = new THREE.Group();
    gondolaPivot.position.set(Math.cos(ang) * 13.0, Math.sin(ang) * 13.0, 0);
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.14), spokeMat);
    hanger.position.y = -0.32;
    const car = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.35, 1.3),
      new THREE.MeshStandardMaterial({
        color: gondolaColors[g % gondolaColors.length],
        emissive: gondolaColors[g % gondolaColors.length],
        emissiveIntensity: 0.2,
        roughness: 0.35,
      })
    );
    car.position.y = -1.1;
    gondolaPivot.add(hanger, car);
    ferrisWheel.add(gondolaPivot);
    ferrisGondolas.push(gondolaPivot);
  }
  ferrisWheel.position.set(-2600, 15.5, 3790);
  ferrisWheel.rotation.y = Math.PI * 0.5;
  const ferrisStand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 16, 8), poleMat);
  ferrisStand.position.set(-2600, 8, 3790);
  scene.add(boardwalk, pierDeck, ferrisWheel, ferrisStand);

  const umbrellaColors = [0xef4444, 0x0ea5e9, 0xfacc15, 0x10b981];
  const umbTopGeo = new THREE.ConeGeometry(2.1, 0.9, 8);
  const umbPoleGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6);
  for (let i = 0; i < 10; i++) {
    const ux = -2720 + i * 28 + (i >= 4 ? 32 : 0);
    const uz = 3695 + (i % 2) * 18;
    const uy = groundHeightAt(ux, uz);
    const pole = new THREE.Mesh(umbPoleGeo, poleMat);
    pole.position.set(ux, uy + 1.2, uz);
    const top = new THREE.Mesh(
      umbTopGeo,
      new THREE.MeshStandardMaterial({ color: umbrellaColors[i % umbrellaColors.length], roughness: 0.7 })
    );
    top.position.set(ux, uy + 2.35, uz);
    scene.add(pole, top);
  }

  // Port of Los Solis Concrete Harbor Apron, Shipping Channel & Red Gantry Cranes (2800, 2500)
  const portApron = new THREE.Mesh(
    new THREE.BoxGeometry(270, 0.22, 340),
    new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.88, metalness: 0.05 })
  );
  portApron.position.set(2845, 0.06, 2500);
  portApron.receiveShadow = true;
  const portChannel = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 560),
    new THREE.MeshPhysicalMaterial({ color: 0x0369a1, roughness: 0.14, metalness: 0.18 })
  );
  portChannel.rotation.x = -Math.PI * 0.5;
  portChannel.position.set(3150, -0.35, 2500);
  scene.add(portApron, portChannel);

  const craneMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.45 });
  for (const cz of [2430, 2505, 2580]) {
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 26, 2.4), craneMat);
    leg1.position.set(2835, 13, cz - 4);
    const leg2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 26, 2.4), craneMat);
    leg2.position.set(2835, 13, cz + 4);
    const leg3 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 26, 2.4), craneMat);
    leg3.position.set(2955, 13, cz - 4);
    const leg4 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 26, 2.4), craneMat);
    leg4.position.set(2955, 13, cz + 4);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(148, 2.4, 3.6), craneMat);
    boom.position.set(2905, 25.5, cz);
    scene.add(leg1, leg2, leg3, leg4, boom);
  }

  // Pacific Ocean stretching across entire southern 10 km coast out to horizon with GPU wave swells & surf break
  const oceanUniforms = {
    uTime: { value: 0 },
    uWaveAmp: { value: 0.28 },
  };
  const oceanGeo = new THREE.PlaneGeometry(32000, 14000, 72, 36);
  oceanGeo.rotateX(-Math.PI * 0.5);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x034f7c,
    bumpMap: textures.waterBump,
    bumpScale: 0.24,
    roughness: 0.14,
    metalness: 0.16,
    clearcoat: isSoftwareGl ? 0.25 : 0.85,
    clearcoatRoughness: 0.08,
  });
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.uniforms.uWaveAmp = oceanUniforms.uWaveAmp;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform float uWaveAmp;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float swellA = sin(transformed.x * 0.018 + uTime * 1.15) * cos(transformed.z * 0.022 + uTime * 0.85);
         float swellB = sin((transformed.x * 0.032 - transformed.z * 0.028) + uTime * 1.65) * 0.5;
         transformed.y += (swellA + swellB) * uWaveAmp;`
      );
  };
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, -0.42, 10680);
  scene.add(oceanMesh);

  // Textured Golden Coastal Sand Strip meeting the Pacific Shoreline
  const beachSandGeo = new THREE.PlaneGeometry(5200, 110);
  beachSandGeo.rotateX(-Math.PI * 0.5);
  const beachSandMesh = new THREE.Mesh(
    beachSandGeo,
    new THREE.MeshStandardMaterial({
      color: 0xf4e3bd,
      map: textures.sand,
      roughness: 0.94,
      metalness: 0.0,
    })
  );
  beachSandMesh.position.set(-1400, -0.09, 3668);
  beachSandMesh.receiveShadow = true;
  scene.add(beachSandMesh);

  // Pacific Shoreline Surf Foam Strip along Vespucci Beach & Coastline
  const surfFoamGeo = new THREE.PlaneGeometry(9600, 22);
  surfFoamGeo.rotateX(-Math.PI * 0.5);
  const surfFoamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const surfFoamMesh = new THREE.Mesh(surfFoamGeo, surfFoamMat);
  surfFoamMesh.position.set(0, -0.02, 3720);
  scene.add(surfFoamMesh);

  // 10. Static Buildings (Downtown + Regional District Hubs)
  const buildingMeshes: THREE.Object3D[] = [];
  for (const b of buildings) {
    if (b.shopId || b.interiorKind === 'station') continue; // Shops & Rail Stations have custom architectural models
    const mesh = createBuildingGroup(b, textures, isSoftwareGl);
    scene.add(mesh);
    buildingMeshes.push(mesh);
    const hinges = mesh.userData?.doorHinges as DoorHingePair | undefined;
    if (hinges) {
      buildingDoors.set(b.id, hinges);
    }
  }

  // 10b. Interactive 3D Shops (RON Petrol Pumps, Gentry Manor Hotel, Burger Shot, 24/7 Mart, Ammu-Nation, 6 Malls, Theaters)
  const marqueeBulbMats: THREE.MeshStandardMaterial[] = [];
  for (const shop of SHOPS) {
    const shopGrp = buildInteractiveShopGroup(shop, textures, isSoftwareGl, marqueeBulbMats);
    scene.add(shopGrp);
    buildingMeshes.push(shopGrp);
    const shopHinges = shopGrp.userData?.doorHinges as DoorHingePair | undefined;
    if (shopHinges) {
      buildingDoors.set(`${shop.id}_bldg`, shopHinges);
      buildingDoors.set(shop.id, shopHinges);
    }
  }

  // 10c. Full Earth Iconic World Monuments & Global Landmarks (12 Continents & Wonders)
  const earthLandmarksGroup = buildGlobalEarthLandmarks(scene, textures, isSoftwareGl);
  buildingMeshes.push(earthLandmarksGroup);

  // East Downtown + Regional Port Stacked Shipping Containers
  const containerColors = [0x991b1b, 0x075985, 0x166534, 0xb45309, 0x1d4ed8];
  const containerGeo = new THREE.BoxGeometry(2.6, 2.6, 6.4);
  const containerSpots: Array<[number, number, number, number]> = [
    [84, 34, 0, 1.3],
    [88, 34, 0, 1.3],
    [106, 66, Math.PI * 0.5, 1.3],
    [106, 70, Math.PI * 0.5, 1.3],
    [2826, 2450, 0, 1.3],
    [2830, 2450, 0, 1.3],
    [2826, 2450, 0, 3.9],
    [2826, 2472, 0, 1.3],
    [2830, 2472, 0, 1.3],
    [2830, 2472, 0, 3.9],
    [2828, 2522, Math.PI * 0.5, 1.3],
    [2836, 2522, Math.PI * 0.5, 1.3],
    [2828, 2536, Math.PI * 0.5, 1.3],
    [2828, 2536, Math.PI * 0.5, 3.9],
    [2865, 2500, 0, 1.3],
    [2870, 2500, 0, 1.3],
    [2865, 2500, 0, 3.9],
  ];
  containerSpots.forEach(([cx, cz, ry, cy], idx) => {
    const cMesh = new THREE.Mesh(
      containerGeo,
      new THREE.MeshStandardMaterial({ color: containerColors[idx % containerColors.length], roughness: 0.65, metalness: 0.25 })
    );
    cMesh.position.set(cx, cy, cz);
    cMesh.rotation.y = ry;
    cMesh.castShadow = !isSoftwareGl;
    scene.add(cMesh);
  });

  // 11. Organic Curved California Palm Trees (Downtown + Vespucci Beach + Vinewood + LSIA)
  const palmPositions: Array<[number, number]> = [];
  for (let x = -80; x <= 80; x += 20) {
    palmPositions.push([x, 82]);
    if (Math.abs(x) > 12) palmPositions.push([x, -82]);
  }
  for (let z = -60; z <= 60; z += 24) {
    palmPositions.push([14.5, z]);
    palmPositions.push([-14.5, z]);
  }
  // Vespucci Beach Palm Row
  for (let x = -2740; x <= -2460; x += 28) {
    if (Math.abs(x + 2600) > 14) palmPositions.push([x, 3642]);
  }
  // Vinewood Overlook & LSIA Entrance Palms
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    palmPositions.push([320 + Math.cos(ang) * 42, -1800 + Math.sin(ang) * 42]);
  }
  palmPositions.push([-2782, 2450], [-2782, 2480], [-2782, 2520], [-2782, 2550]);

  // Curved multi-segment trunk geometry
  const trunkSegs: THREE.BufferGeometry[] = [];
  for (let s = 0; s < 4; s++) {
    const seg = new THREE.CylinderGeometry(0.27 - s * 0.035, 0.31 - s * 0.035, 1.9, 8);
    seg.translate(s * 0.08, 0.95 + s * 1.82, 0);
    seg.rotateZ(-s * 0.025);
    trunkSegs.push(seg);
  }
  const trunkGeo = mergeGeometries(trunkSegs);
  trunkSegs.forEach((g) => g.dispose());
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f39, roughness: 0.92 });
  const palmTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPositions.length);

  // 8 arched tapered palm fronds
  const frondParts: THREE.BufferGeometry[] = [];
  for (let f = 0; f < 8; f++) {
    const inner = new THREE.ConeGeometry(0.32, 1.8, 4);
    inner.scale(1.0, 1.0, 0.18);
    inner.rotateX(Math.PI * 0.42);
    inner.translate(0, 0, 0.9);

    const outer = new THREE.ConeGeometry(0.24, 1.5, 4);
    outer.scale(1.0, 1.0, 0.16);
    outer.rotateX(Math.PI * 0.62);
    outer.translate(0, -0.35, 2.25);

    const frond = mergeGeometries([inner, outer]);
    inner.dispose();
    outer.dispose();
    frond.rotateY((f / 8) * Math.PI * 2);
    frond.translate(0.18, 7.2, 0);
    frondParts.push(frond);
  }
  const crownGeo = mergeGeometries(frondParts);
  frondParts.forEach((g) => g.dispose());
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.78 });
  const palmCrowns = new THREE.InstancedMesh(crownGeo, crownMat, palmPositions.length);

  const colorTint = new THREE.Color();
  const palmMeta: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
  palmPositions.forEach(([px, pz], idx) => {
    const py = groundHeightAt(px, pz);
    const scale = 0.88 + ((idx * 37) % 28) / 100;
    const rotY = idx * 1.1;
    palmMeta.push({ x: px, y: py, z: pz, scale, rotY });
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    palmTrunks.setMatrixAt(idx, dummy.matrix);
    palmCrowns.setMatrixAt(idx, dummy.matrix);
    colorTint.setHSL(0.29 + ((idx % 5) - 2) * 0.015, 0.45, 0.34 + (idx % 3) * 0.03);
    palmCrowns.setColorAt(idx, colorTint);
  });
  palmTrunks.computeBoundingSphere();
  palmCrowns.computeBoundingSphere();
  scene.add(palmTrunks, palmCrowns);

  // 11b. Real-Earth Urban Streetscape Props (Fire Hydrants, Sidewalk Benches, Bus Shelters)
  const hydrantGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.78, 8);
  hydrantGeo.translate(0, 0.39, 0);
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.3 });
  const benchGeo = new THREE.BoxGeometry(1.9, 0.52, 0.58);
  benchGeo.translate(0, 0.42, 0);
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x78512d, roughness: 0.85 });

  const hydrantSpots: Array<[number, number]> = [];
  const benchSpots: Array<[number, number, number]> = [];
  for (let z = -36; z <= 180; z += 48) {
    hydrantSpots.push([-14.2, z + 6], [14.2, z - 6], [33.8, z + 6], [-62.2, z - 6]);
    benchSpots.push([-14.5, z + 14, Math.PI * 0.5], [14.5, z - 14, -Math.PI * 0.5]);
  }
  const hydrantInst = new THREE.InstancedMesh(hydrantGeo, hydrantMat, hydrantSpots.length);
  hydrantSpots.forEach(([hx, hz], idx) => {
    dummy.position.set(hx, 0.09, hz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    hydrantInst.setMatrixAt(idx, dummy.matrix);
  });
  hydrantInst.computeBoundingSphere();
  const benchInst = new THREE.InstancedMesh(benchGeo, benchMat, benchSpots.length);
  benchSpots.forEach(([bx, bz, ry], idx) => {
    dummy.position.set(bx, 0.09, bz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    benchInst.setMatrixAt(idx, dummy.matrix);
  });
  benchInst.computeBoundingSphere();
  scene.add(hydrantInst, benchInst);

  // Downtown Covered Transit Bus Stops
  const busStopMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.65 });
  const busGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.52,
    roughness: 0.12,
  });
  for (const [bx, bz, ry] of [
    [-14.6, 12, Math.PI * 0.5],
    [14.6, 62, -Math.PI * 0.5],
    [-62.6, 108, Math.PI * 0.5],
    [33.6, 146, -Math.PI * 0.5],
  ] as Array<[number, number, number]>) {
    const shelter = new THREE.Group();
    shelter.position.set(bx, 0.09, bz);
    shelter.rotation.y = ry;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 1.45), busStopMat);
    roof.position.set(0, 2.55, 0);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.35, 0.08), busGlassMat);
    backGlass.position.set(0, 1.32, -0.62);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.45), benchMat);
    seat.position.set(0, 0.52, -0.25);
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.55, 6), busStopMat);
    postL.position.set(-1.65, 1.28, -0.6);
    const postR = postL.clone();
    postR.position.x = 1.65;
    shelter.add(roof, backGlass, seat, postL, postR);
    scene.add(shelter);
  }

  // 12. Subtle Grounded Street-Level GPS Waypoint Ring (no giant sky-high arcade beam!)
  const missionBeacon = new THREE.Group();
  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(1.8, 2.25, 28),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
  );
  beaconRing.rotation.x = -Math.PI * 0.5;
  beaconRing.position.y = 0.06;

  // Low subtle roadside flare cone (~1.2m tall, grounded on curb/road)
  const flarePin = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    })
  );
  flarePin.position.y = 1.15;
  missionBeacon.add(beaconRing, flarePin);
  scene.add(missionBeacon);

  // 13. Overhead Volumetric Cloud Deck + 3D Fluffy Cumulus Cloud Clusters + Overcast/Storm Sky Veil Dome
  const cloudGeo = new THREE.PlaneGeometry(18000, 18000);
  cloudGeo.rotateX(Math.PI * 0.5);
  const cloudMat = new THREE.MeshBasicMaterial({
    map: textures.cloudCover,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.position.set(0, 220, -500);
  scene.add(cloudMesh);

  const cumulusClouds = new THREE.Group();
  const cumPuffGeo = new THREE.IcosahedronGeometry(18, 1);
  const cumCloudMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.86,
  });
  for (let c = 0; c < 18; c++) {
    const cluster = new THREE.Group();
    const angle = (c / 18) * Math.PI * 2;
    const dist = 420 + (c % 4) * 320;
    cluster.position.set(Math.cos(angle) * dist, 185 + (c % 3) * 42, Math.sin(angle) * dist - 180);
    for (let p = 0; p < 5; p++) {
      const puff = new THREE.Mesh(cumPuffGeo, cumCloudMat);
      puff.position.set((p - 2) * 14, (p % 2) * 6, ((p * 7) % 3 - 1) * 9);
      const s = p === 2 ? 1.45 : 0.9 + (p % 2) * 0.25;
      puff.scale.set(s * 1.45, s * 0.72, s);
      cluster.add(puff);
    }
    cumulusClouds.add(cluster);
  }
  scene.add(cumulusClouds);

  // 14. Soaring Coastal Seabirds & City Hawks (animated wing-flapping flocks)
  const birds: THREE.Group[] = [];
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 });
  const wingGeo = new THREE.BoxGeometry(0.95, 0.04, 0.28);
  const bodyGeo = new THREE.BoxGeometry(0.22, 0.14, 0.65);
  for (let b = 0; b < 14; b++) {
    const bird = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, birdMat);
    const wingL = new THREE.Group();
    const wMeshL = new THREE.Mesh(wingGeo, birdMat);
    wMeshL.position.x = -0.45;
    wingL.add(wMeshL);
    const wingR = new THREE.Group();
    const wMeshR = new THREE.Mesh(wingGeo, birdMat);
    wMeshR.position.x = 0.45;
    wingR.add(wMeshR);
    bird.add(body, wingL, wingR);
    bird.userData = { wingL, wingR };
    scene.add(bird);
    birds.push(bird);
  }

  const overcastSkyGeo = new THREE.SphereGeometry(18000, 16, 12);
  const overcastSkyMat = new THREE.MeshBasicMaterial({
    color: 0x8f9ba8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    side: THREE.BackSide,
  });
  const overcastSkyMesh = new THREE.Mesh(overcastSkyGeo, overcastSkyMat);
  scene.add(overcastSkyMesh);

  return {
    sunLight,
    hemiLight,
    sky,
    starField,
    starMat,
    moonGroup,
    moonMat,
    cumulusClouds,
    missionBeacon,
    oceanMesh,
    oceanUniforms,
    surfFoamMesh,
    surfFoamMat,
    buildingMeshes,
    buildingDoors,
    signals,
    lampBulbMat,
    asphaltMat,
    hwyMat,
    sidewalkMat,
    cloudMesh,
    cloudMat,
    overcastSkyMesh,
    overcastSkyMat,
    atcRadarDish,
    ferrisWheel,
    ferrisGondolas,
    palmCrowns,
    palmMeta,
    marqueeBulbMats,
    crossings,
    birds,
    earthLandmarksGroup,
  };
}

function buildInteractiveShopGroup(
  shop: ShopDef,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
  marqueeBulbMats: THREE.MeshStandardMaterial[]
): THREE.Group {
  const grp = new THREE.Group();
  const baseY = groundHeightAt(shop.x, shop.z);
  grp.position.set(shop.x, baseY, shop.z);
  // Orient shop toward nearest Downtown avenue or road (matching cityMath collider orientation 1:1)
  const faceWest = shop.x > 40 && shop.x < 100 && Math.abs(shop.z) < 85;
  const faceEast = shop.x < -40 && shop.x > -100 && Math.abs(shop.z) < 85;
  const faceNorth = shop.id === 'shop_ev_downtown';
  if (faceWest) grp.rotation.y = -Math.PI * 0.5;
  else if (faceEast) grp.rotation.y = Math.PI * 0.5;
  else if (faceNorth) grp.rotation.y = Math.PI;

  const signTex =
    shop.kind === 'gas'
      ? shop.id === 'shop_ltd_south'
        ? textures.shopLtdGas
        : shop.id === 'shop_globe_lsia'
          ? textures.shopGlobeOil
          : textures.shopRonGas
      : shop.kind === 'charging'
        ? textures.shopCharger
        : shop.kind === 'hotel'
          ? textures.shopHotel
          : shop.kind === 'diner'
            ? shop.id === 'shop_bean_cafe'
              ? textures.shopBean
              : textures.shopBurger
            : shop.kind === 'mart'
              ? shop.id === 'shop_organic_market'
                ? textures.shopOrganic
                : textures.shopMart
              : shop.kind === 'bakery'
                ? textures.shopBakery
                : shop.kind === 'pharmacy'
                  ? textures.shopPharmacy
                  : shop.kind === 'clothing'
                    ? textures.shopClothing
                    : shop.kind === 'electronics'
                      ? textures.shopElectronics
                      : shop.kind === 'auto'
                        ? textures.shopAuto
                        : shop.kind === 'jewelry'
                          ? textures.shopJewelry
                          : shop.kind === 'hardware'
                            ? textures.shopHardware
                            : shop.kind === 'lifestyle'
                              ? textures.shopLifestyle
                              : shop.kind === 'mall'
                                ? shop.id === 'shop_midtown_galleria'
                                  ? textures.shopGalleria
                                  : shop.id === 'shop_paris_galeries'
                                    ? textures.shopParisMall
                                    : shop.id === 'shop_dubai_mall'
                                      ? textures.shopDubaiMall
                                      : shop.id === 'shop_shibuya_mall'
                                        ? textures.shopShibuyaMall
                                        : shop.id === 'shop_westfield_mall'
                                          ? textures.shopWestfieldMall
                                          : textures.shopMall
                                : shop.kind === 'theater'
                                  ? shop.id === 'shop_tivoli_theater'
                                    ? textures.shopTivoli
                                    : textures.shopTheater
                                  : textures.shopAmmu;

  const trimColor = new THREE.Color(shop.accentColor);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.56,
    roughness: 0.35,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
  const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.65 });
  const doorBrassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.22, metalness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.16,
    roughness: 0.12,
    metalness: 0.25,
    clearcoat: isSoftwareGl ? 0.2 : 0.85,
  });

  // Subtle grounded service bay ring marker centered on clear entrance apron (0, 0)
  const bayRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.45, 28),
    new THREE.MeshBasicMaterial({
      color: trimColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    })
  );
  bayRing.rotation.x = -Math.PI * 0.5;
  bayRing.position.set(0, 0.06, 0);
  grp.add(bayRing);

  if (shop.kind === 'gas') {
    // Concrete forecourt pad & clear central drive-through lane
    const pad = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 16.5), concreteMat);
    pad.position.set(0, 0.05, -1.6);
    pad.receiveShadow = true;
    grp.add(pad);

    // Steel Canopy Roof + Illuminated Brand Fascia
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(13.0, 0.8, 8.6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 })
    );
    canopy.position.set(0, 4.7, 0);
    canopy.castShadow = !isSoftwareGl;
    const fasciaFront = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 0.9), signMat);
    fasciaFront.position.set(0, 4.7, 4.32);
    const fasciaBack = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 0.9), signMat);
    fasciaBack.position.set(0, 4.7, -4.32);
    fasciaBack.rotation.y = Math.PI;
    const fasciaSide = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 0.9), signMat);
    fasciaSide.position.set(6.52, 4.7, 0);
    fasciaSide.rotation.y = Math.PI * 0.5;
    const fasciaSide2 = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 0.9), signMat);
    fasciaSide2.position.set(-6.52, 4.7, 0);
    fasciaSide2.rotation.y = -Math.PI * 0.5;
    grp.add(canopy, fasciaFront, fasciaBack, fasciaSide, fasciaSide2);

    const pumpHex =
      shop.id === 'shop_ltd_south' ? 0x1d4ed8 : shop.id === 'shop_globe_lsia' ? 0xeab308 : 0xdc2626;
    const colMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.4 });
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
    for (const cx of [-4.8, 4.8]) {
      for (const cz of [-3.2, 3.2]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 4.4, 10), colMat);
        col.position.set(cx, 2.2, cz);
        col.castShadow = !isSoftwareGl;
        grp.add(col);
      }
      const islandX = cx < 0 ? -3.6 : 3.6;
      const island = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 3.4), concreteMat);
      island.position.set(islandX, 0.18, 0);
      const pump = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 1.85, 0.68),
        new THREE.MeshStandardMaterial({ color: pumpHex, roughness: 0.3, metalness: 0.4 })
      );
      pump.position.set(islandX, 1.15, 0);
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 0.35),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      screen.position.set(islandX, 1.55, 0.35);
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 6, 12, Math.PI * 1.25), hoseMat);
      hose.position.set(islandX + (cx < 0 ? 0.45 : -0.45), 1.15, 0);
      hose.rotation.y = Math.PI * 0.5;
      for (const bz of [-1.45, 1.45]) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 8), bollardMat);
        bollard.position.set(islandX, 0.6, bz);
        grp.add(bollard);
      }
      grp.add(island, pump, screen, hose);
    }

    // Highway Fuel Price Pylon Totem
    const pylonPost = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.6, 0.36), doorFrameMat);
    pylonPost.position.set(-6.1, 2.3, 4.1);
    const pylonBoard = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.8, 0.24), signMat);
    pylonBoard.position.set(-6.1, 3.6, 4.1);
    grp.add(pylonPost, pylonBoard);

    // Back Kiosk Booth aligned 1:1 with cityMath collider (z = -5.2..-8.8)
    const kiosk = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 3.4, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
    );
    kiosk.position.set(0, 1.7, -7.0);
    kiosk.castShadow = !isSoftwareGl;
    const kioskGlass = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.0, 0.14), glassMat);
    kioskGlass.position.set(0, 1.35, -5.18);
    const kioskDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.45, 0.2), doorFrameMat);
    kioskDoorFrame.position.set(0, 1.225, -5.14);
    const kioskDoorL = new THREE.Group();
    kioskDoorL.position.set(-0.91, 1.15, -5.06);
    const kGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.89, 2.18, 0.14), glassMat);
    kGlassL.position.set(0.445, 0, 0);
    const kioskHandleL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.08), doorBrassMat);
    kioskHandleL.position.set(0.75, -0.07, 0.1);
    kioskDoorL.add(kGlassL, kioskHandleL);

    const kioskDoorR = new THREE.Group();
    kioskDoorR.position.set(0.91, 1.15, -5.06);
    const kGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.89, 2.18, 0.14), glassMat);
    kGlassR.position.set(-0.445, 0, 0);
    const kioskHandleR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.08), doorBrassMat);
    kioskHandleR.position.set(-0.75, -0.07, 0.1);
    kioskDoorR.add(kGlassR, kioskHandleR);

    grp.add(kiosk, kioskGlass, kioskDoorFrame, kioskDoorL, kioskDoorR);
    grp.userData.doorHinges = { left: kioskDoorL, right: kioskDoorR };
  } else if (shop.kind === 'charging') {
    // 350kW Solar EV Supercharger Forecourt, 4 Cyan Pedestal Chargers + Glass Customer Lounge
    const pad = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.14, 16.5), concreteMat);
    pad.position.set(0, 0.05, -1.6);
    pad.receiveShadow = true;
    grp.add(pad);

    const bayStripeMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    for (const bx of [-2.4, 2.4]) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 5.2), bayStripeMat);
      stripe.rotation.x = -Math.PI * 0.5;
      stripe.position.set(bx, 0.13, 0);
      grp.add(stripe);
    }

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(13.2, 0.58, 8.4),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.68 })
    );
    canopy.position.set(0, 4.5, 0);
    canopy.castShadow = !isSoftwareGl;
    const solarArray = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.1, 7.6),
      new THREE.MeshPhysicalMaterial({ color: 0x082f49, roughness: 0.15, metalness: 0.72 })
    );
    solarArray.position.set(0, 4.84, 0);
    const fasciaFront = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 0.76), signMat);
    fasciaFront.position.set(0, 4.5, 4.22);
    const fasciaBack = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 0.76), signMat);
    fasciaBack.position.set(0, 4.5, -4.22);
    fasciaBack.rotation.y = Math.PI;
    grp.add(canopy, solarArray, fasciaFront, fasciaBack);

    const colMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.15 });
    const cyanLedMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.9,
    });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.55, 0),
      new THREE.Vector3(0.28, 1.15, 0.18),
      new THREE.Vector3(0.24, 0.65, 0.28),
      new THREE.Vector3(0.08, 0.95, 0.26),
    ]);
    const cableGeo = new THREE.TubeGeometry(cableCurve, 12, 0.035, 6, false);

    for (const cx of [-4.8, 4.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.4, 0.55), colMat);
      col.position.set(cx, 2.2, 0);
      col.castShadow = !isSoftwareGl;
      grp.add(col);
      for (const cz of [-1.45, 1.45]) {
        const pedestalX = cx < 0 ? -3.6 : 3.6;
        const unit = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.05, 0.52), whiteMat);
        unit.position.set(pedestalX, 1.12, cz);
        const coreVoid = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.54), colMat);
        coreVoid.position.set(pedestalX, 1.18, cz);
        const glowRing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.14, 0.56), cyanLedMat);
        glowRing.position.set(pedestalX, 1.18, cz);
        glowRing.scale.set(1, 0.08, 1);
        const topGlow = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.54), cyanLedMat);
        topGlow.position.set(pedestalX, 2.1, cz);
        const cable = new THREE.Mesh(cableGeo, cableMat);
        cable.position.set(pedestalX + (cx < 0 ? 0.28 : -0.28), 0.1, cz);
        if (cx > 0) cable.rotation.y = Math.PI;
        grp.add(unit, coreVoid, glowRing, topGlow, cable);
      }
    }

    const lounge = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 3.5, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.45 })
    );
    lounge.position.set(0, 1.75, -7.0);
    lounge.castShadow = !isSoftwareGl;
    const loungeGlass = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.2, 0.14), glassMat);
    loungeGlass.position.set(0, 1.38, -5.18);
    const loungeDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.45, 0.2), doorFrameMat);
    loungeDoorFrame.position.set(0, 1.225, -5.12);
    const evDoorL = new THREE.Group();
    evDoorL.position.set(-0.91, 1.15, -5.05);
    const evGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.89, 2.18, 0.14), glassMat);
    evGlassL.position.set(0.445, 0, 0);
    const evHandleL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.08), doorBrassMat);
    evHandleL.position.set(0.75, -0.07, 0.1);
    evDoorL.add(evGlassL, evHandleL);

    const evDoorR = new THREE.Group();
    evDoorR.position.set(0.91, 1.15, -5.05);
    const evGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.89, 2.18, 0.14), glassMat);
    evGlassR.position.set(-0.445, 0, 0);
    const evHandleR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.08), doorBrassMat);
    evHandleR.position.set(-0.75, -0.07, 0.1);
    evDoorR.add(evGlassR, evHandleR);

    const neonTrim = new THREE.Mesh(new THREE.BoxGeometry(7.65, 0.14, 3.66), cyanLedMat);
    neonTrim.position.set(0, 3.48, -7.0);
    grp.add(lounge, loungeGlass, loungeDoorFrame, evDoorL, evDoorR, neonTrim);
    grp.userData.doorHinges = { left: evDoorL, right: evDoorR };
  } else if (shop.kind === 'mall') {
    // Monumental Real-Life Shopping Mall: Limestone & Glass Curtain Wall + Vaulted Atrium Skylight + Pillared Entrance + Helipad
    const w = 19.0;
    const h = 14.5;
    const d = 12.0;
    const setback = 2.0;
    const bodyZ = -(setback + d * 0.5);

    const plazaBase = new THREE.Mesh(
      new THREE.BoxGeometry(w + 2.2, 0.24, d + 3.6),
      new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.72 })
    );
    plazaBase.position.set(0, 0.12, bodyZ + 1.0);
    plazaBase.receiveShadow = true;

    const mainBlock = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        map: textures.facadeMidrise,
        roughness: 0.45,
        metalness: 0.22,
      })
    );
    mainBlock.position.set(0, h * 0.5, bodyZ);
    mainBlock.castShadow = !isSoftwareGl;
    mainBlock.receiveShadow = true;

    // Ground-floor double-height retail showcase arcade
    const arcade = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.22, 4.6, d + 0.22),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.facadeStorefront,
        roughness: 0.24,
        metalness: 0.35,
      })
    );
    arcade.position.set(0, 2.3, bodyZ);

    // Barrel-Vaulted Glass Skylight Atrium Dome down central roof spine
    const skylightVault = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.4, d * 0.88, 16, 1, false, 0, Math.PI),
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        emissive: 0x0284c7,
        emissiveIntensity: 0.22,
        roughness: 0.12,
        metalness: 0.35,
      })
    );
    skylightVault.rotation.z = Math.PI * 0.5;
    skylightVault.rotation.y = Math.PI * 0.5;
    skylightVault.position.set(-2.8, h + 0.1, bodyZ);

    // Grand Pillared Entrance Portico + Illuminated Mall Fascia Sign
    const porticoRoof = new THREE.Mesh(
      new THREE.BoxGeometry(10.8, 0.9, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.55 })
    );
    porticoRoof.position.set(0, 5.2, -1.0);
    porticoRoof.castShadow = !isSoftwareGl;

    const columnMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.38, metalness: 0.18 });
    for (const cx of [-4.6, -2.3, 2.3, 4.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.9, 12), columnMat);
      col.position.set(cx, 2.45, -0.3);
      grp.add(col);
    }

    const mallSign = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.9, 0.32), signMat);
    mallSign.position.set(0, 6.85, -1.84);

    // Triple Grand Glass Entrance Doors + Warm Golden Atrium Lobby Glow
    const lobbyBackdrop = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 3.4, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.45 })
    );
    lobbyBackdrop.position.set(0, 1.75, -1.84);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 0.28), doorFrameMat);
    doorFrame.position.set(0, 1.6, -1.76);
    const mallDoorL = new THREE.Group();
    mallDoorL.position.set(-1.9, 1.5, -1.68);
    const mGlassL = new THREE.Mesh(new THREE.BoxGeometry(1.86, 2.9, 0.14), glassMat);
    mGlassL.position.set(0.93, 0, 0);
    const mHandleL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.08), doorBrassMat);
    mHandleL.position.set(1.7, -0.1, 0.1);
    mallDoorL.add(mGlassL, mHandleL);

    const mallDoorR = new THREE.Group();
    mallDoorR.position.set(1.9, 1.5, -1.68);
    const mGlassR = new THREE.Mesh(new THREE.BoxGeometry(1.86, 2.9, 0.14), glassMat);
    mGlassR.position.set(-0.93, 0, 0);
    const mHandleR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.08), doorBrassMat);
    mHandleR.position.set(-1.7, -0.1, 0.1);
    mallDoorR.add(mGlassR, mHandleR);

    // Digital Directory Pylon + Sidewalk Palm Planters
    const dirTotem = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 2.4, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: trimColor, emissiveIntensity: 0.45 })
    );
    dirTotem.position.set(-6.4, 1.2, -0.4);
    const planterMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.86 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2f7a38, roughness: 0.78 });
    for (const px of [-7.8, 7.8]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 1.4), planterMat);
      box.position.set(px, 0.325, -0.8);
      const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), bushMat);
      foliage.position.set(px, 1.05, -0.8);
      grp.add(box, foliage);
    }

    // Rooftop Helipad on right flat deck matching cityMath hasHelipad: true
    const padBase = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.14, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    padBase.position.set(4.2, h + 0.07, bodyZ);
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.5, 24), yellowMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.set(4.2, h + 0.16, bodyZ);

    grp.add(
      plazaBase,
      mainBlock,
      arcade,
      skylightVault,
      porticoRoof,
      mallSign,
      lobbyBackdrop,
      doorFrame,
      mallDoorL,
      mallDoorR,
      dirTotem,
      padBase,
      ring
    );
    grp.userData.doorHinges = { left: mallDoorL, right: mallDoorR };
  } else if (shop.kind === 'theater') {
    // Iconic Real-Life Movie Theater: Fluted Art-Deco Cinema Facade, Illuminated Marquee Canopy, Blade Sign, Box Office & Red Carpet
    const w = 15.0;
    const h = 11.5;
    const d = 11.0;
    const setback = 2.0;
    const bodyZ = -(setback + d * 0.5);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: 0x2b1215, roughness: 0.65, metalness: 0.15 })
    );
    body.position.set(0, h * 0.5, bodyZ);
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;

    // Fluted Gold & Charcoal Art-Deco Facade Piers
    const decoPierMat = new THREE.MeshStandardMaterial({ color: 0x451a1a, roughness: 0.45, metalness: 0.25 });
    for (const px of [-6.8, -3.5, 3.5, 6.8]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.68, h, 0.42), decoPierMat);
      pier.position.set(px, h * 0.5, -1.9);
      grp.add(pier);
    }

    // Iconic Projecting Trapezoidal Cinema Marquee Canopy + Chasing Gold Trim + Vertical Blade Tower
    const marqueeBox = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 1.55, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3, metalness: 0.5 })
    );
    marqueeBox.position.set(0, 4.35, -0.78);
    marqueeBox.castShadow = !isSoftwareGl;

    const marqueeSign = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 1.25), signMat);
    marqueeSign.position.set(0, 4.35, 0.48);
    const bulbA = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 2.2,
    });
    const bulbB = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.4,
    });
    marqueeBulbMats.push(bulbA, bulbB);
    let bIdx = 0;
    for (let bx = -4.8; bx <= 4.8; bx += 0.96) {
      const m = bIdx % 2 === 0 ? bulbA : bulbB;
      bIdx++;
      const bTop = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), m);
      bTop.position.set(bx, 5.06, 0.49);
      const bBot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), m);
      bBot.position.set(bx, 3.64, 0.49);
      grp.add(bTop, bBot);
    }

    // Vertical Illuminated Blade Tower Sign rising above the marquee
    const bladeTower = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 7.6, 0.65),
      new THREE.MeshStandardMaterial({
        color: 0x7f1d1d,
        emissive: trimColor,
        emissiveIntensity: 0.42,
        roughness: 0.35,
      })
    );
    bladeTower.position.set(0, 8.9, -1.45);

    // Backlit "NOW SHOWING" Movie Poster Vitrine Lightboxes flanking entrance
    const posterTexA = textures.moviePosterA;
    const posterTexB = textures.moviePosterB;
    for (const [px, pTex] of [
      [-5.1, posterTexA],
      [5.1, posterTexB],
    ] as Array<[number, THREE.CanvasTexture]>) {
      const pFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.25, 0.18), doorBrassMat);
      pFrame.position.set(px, 1.85, -1.9);
      const poster = new THREE.Mesh(
        new THREE.PlaneGeometry(1.32, 2.0),
        new THREE.MeshStandardMaterial({
          map: pTex,
          emissive: 0xffffff,
          emissiveMap: pTex,
          emissiveIntensity: 0.55,
        })
      );
      poster.position.set(px, 1.85, -1.8);
      grp.add(pFrame, poster);
    }

    // Sidewalk Glass Ticket Box Office Booth (offset right-of-center so path x=0 stays clear!)
    const ticketBase = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.05, 1.15), decoPierMat);
    ticketBase.position.set(2.4, 0.525, -1.25);
    const ticketGlass = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.15, 1.05), glassMat);
    ticketGlass.position.set(2.4, 1.62, -1.25);
    const ticketCap = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.22, 1.3), doorBrassMat);
    ticketCap.position.set(2.4, 2.3, -1.25);

    // Red Carpet Entrance Runner + Brass Stanchions + Double Brass Cinema Lobby Doors
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.03, 2.3),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.88 })
    );
    carpet.position.set(0, 0.03, -0.85);
    for (const sx of [-1.45, 1.45]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.92, 8), doorBrassMat);
      st.position.set(sx, 0.46, -0.45);
      grp.add(st);
    }

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.75, 0.26), doorFrameMat);
    doorFrame.position.set(0, 1.375, -1.88);
    const thDoorL = new THREE.Group();
    thDoorL.position.set(-1.22, 1.25, -1.8);
    const thGlassL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.45, 0.14), glassMat);
    thGlassL.position.set(0.6, 0, 0);
    const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.08), doorBrassMat);
    handleL.position.set(1.04, -0.12, 0.1);
    thDoorL.add(thGlassL, handleL);

    const thDoorR = new THREE.Group();
    thDoorR.position.set(1.22, 1.25, -1.8);
    const thGlassR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.45, 0.14), glassMat);
    thGlassR.position.set(-0.6, 0, 0);
    const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.08), doorBrassMat);
    handleR.position.set(-1.04, -0.12, 0.1);
    thDoorR.add(thGlassR, handleR);

    grp.add(
      body,
      marqueeBox,
      marqueeSign,
      bladeTower,
      ticketBase,
      ticketGlass,
      ticketCap,
      carpet,
      doorFrame,
      thDoorL,
      thDoorR
    );
    grp.userData.doorHinges = { left: thDoorL, right: thDoorR };
  } else {
    // Real-Life Storefronts & Hotels aligned 1:1 with cityMath collider (setback = 2.0)
    const isHotel = shop.kind === 'hotel';
    const w = isHotel ? 12.0 : shop.kind === 'ammu' ? 7.6 : 9.8;
    const h = isHotel ? 11.5 : shop.kind === 'diner' || shop.kind === 'bakery' ? 4.5 : 5.0;
    const d = isHotel ? 9.5 : 7.4;
    const setback = 2.0;
    const wallColor = isHotel
      ? 0xd6cfc4
      : shop.kind === 'diner'
        ? 0xf8fafc
        : shop.kind === 'bakery'
          ? 0xfef3c7
          : shop.kind === 'pharmacy'
            ? 0xecfdf5
            : shop.kind === 'clothing'
              ? 0x111827
              : shop.kind === 'electronics'
                ? 0x0f172a
                : shop.kind === 'auto'
                  ? 0x334155
                  : shop.kind === 'jewelry'
                    ? 0x1e1b4b
                    : shop.kind === 'hardware'
                      ? 0x9a3412
                      : shop.kind === 'lifestyle'
                        ? 0x3b0764
                        : shop.kind === 'mart'
                          ? 0xe2e8f0
                          : 0x27272a;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: wallColor,
        map: isHotel ? textures.facadeMidrise : undefined,
        roughness: shop.kind === 'electronics' || shop.kind === 'jewelry' ? 0.35 : 0.68,
        metalness: shop.kind === 'electronics' ? 0.35 : 0.08,
      })
    );
    body.position.set(0, h * 0.5, -(setback + d * 0.5));
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    grp.add(body);

    // Granite Wainscot Kickplate + Roof Parapet Cornice + Rooftop HVAC
    const wainscot = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, 0.56, d + 0.16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 })
    );
    wainscot.position.set(0, 0.28, -(setback + d * 0.5));
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.42, 0.32, d + 0.42),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.25 })
    );
    parapet.position.set(0, h + 0.14, -(setback + d * 0.5));
    grp.add(wainscot, parapet);

    // Corner Architectural Masonry / Steel Pilasters
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.52, metalness: 0.35 });
    for (const px of [-w * 0.49, w * 0.49]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42, h, 0.42), pierMat);
      pier.position.set(px, h * 0.5, -setback + 0.04);
      grp.add(pier);
    }

    // Sloped Striped Storefront Awning Canopy
    const useStripedAwning =
      shop.kind === 'bakery' ||
      shop.kind === 'diner' ||
      shop.kind === 'clothing' ||
      shop.kind === 'lifestyle' ||
      shop.kind === 'mart';
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.24, 2.0),
      new THREE.MeshStandardMaterial({
        color: trimColor,
        map: useStripedAwning ? textures.shopAwningStripe : undefined,
        roughness: 0.55,
        metalness: 0.18,
      })
    );
    awning.position.set(0, 3.05, -0.95);
    awning.rotation.x = 0.18;
    awning.castShadow = !isSoftwareGl;

    // Warm Illuminated Interior Window Display Showcase behind Plate Glass
    const windowGlowBackdrop = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.72, 2.1, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: shop.kind === 'electronics' ? 0x0284c7 : 0xfde68a,
        emissiveIntensity: 0.28,
        roughness: 0.4,
      })
    );
    windowGlowBackdrop.position.set(0, 1.45, -2.02);

    const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 2.45, 0.16), glassMat);
    lobbyGlass.position.set(0, 1.42, -1.94);

    // Real-life Double Entrance Glass Doors + Lit Transom + Door Mat + Sidewalk Planters
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.6, 0.24), doorFrameMat);
    doorFrame.position.set(0, 1.3, -1.9);
    const stdDoorL = new THREE.Group();
    stdDoorL.position.set(-1.02, 1.18, -1.81);
    const sGlassL = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.28, 0.14), glassMat);
    sGlassL.position.set(0.5, 0, 0);
    const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.08), doorBrassMat);
    handleL.position.set(0.84, -0.06, 0.1);
    stdDoorL.add(sGlassL, handleL);

    const stdDoorR = new THREE.Group();
    stdDoorR.position.set(1.02, 1.18, -1.81);
    const sGlassR = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.28, 0.14), glassMat);
    sGlassR.position.set(-0.5, 0, 0);
    const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.08), doorBrassMat);
    handleR.position.set(-0.84, -0.06, 0.1);
    stdDoorR.add(sGlassR, handleR);

    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 1.32, 0.26), signMat);
    signBoard.position.set(0, isHotel ? 4.4 : h - 0.55, -1.82);

    // Sidewalk Potted Planters flanking shop entrance
    const potMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85 });
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2f6b2f, roughness: 0.82 });
    for (const px of [-2.05, 2.05]) {
      const pot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.55), potMat);
      pot.position.set(px, 0.24, -1.35);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), shrubMat);
      bush.position.set(px, 0.68, -1.35);
      grp.add(pot, bush);
    }

    grp.add(
      awning,
      windowGlowBackdrop,
      lobbyGlass,
      doorFrame,
      stdDoorL,
      stdDoorR,
      signBoard
    );
    grp.userData.doorHinges = { left: stdDoorL, right: stdDoorR };

    if (isHotel) {
      const padBase = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.14, 7.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
      );
      padBase.position.set(0, h + 0.07, -(setback + d * 0.5));
      const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.5, 24), yellowMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(0, h + 0.16, -(setback + d * 0.5));
      grp.add(padBase, ring);
    } else {
      const hvac = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.85, 1.3),
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.45 })
      );
      hvac.position.set(w * 0.22, h + 0.55, -(setback + d * 0.55));
      grp.add(hvac);
    }

    if (shop.kind === 'diner' || shop.kind === 'bakery') {
      // Outdoor Café Patio Tables with Sidewalk Umbrellas
      for (const tx of [-3.9, 3.9]) {
        const table = new THREE.Mesh(
          new THREE.CylinderGeometry(0.62, 0.62, 0.08, 12),
          new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 })
        );
        table.position.set(tx, 0.82, 0.45);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.25, 8), concreteMat);
        leg.position.set(tx, 1.12, 0.45);
        const umb = new THREE.Mesh(
          new THREE.ConeGeometry(1.25, 0.55, 8),
          new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.65 })
        );
        umb.position.set(tx, 2.38, 0.45);
        grp.add(table, leg, umb);
      }
    } else if (shop.kind === 'pharmacy') {
      const rxMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 1.6,
      });
      const rxH = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.3, 0.18), rxMat);
      rxH.position.set(3.8, 3.8, -1.75);
      const rxV = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 0.18), rxMat);
      rxV.position.set(3.8, 3.8, -1.75);
      grp.add(rxH, rxV);
    } else if (shop.kind === 'auto') {
      const shutter = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 2.6, 0.16),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, metalness: 0.45 })
      );
      shutter.position.set(3.2, 1.35, -1.88);
      grp.add(shutter);
    } else if (shop.kind === 'jewelry') {
      for (const gx of [-2.4, 2.4]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.0, 10), doorBrassMat);
        col.position.set(gx, 1.5, -1.72);
        grp.add(col);
      }
    } else if (shop.kind === 'clothing') {
      // Window Display Mannequin Silhouettes behind left & right shopfront glass
      for (const mx of [-3.1, 3.1]) {
        const dummyTorso = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.18, 1.15, 8),
          new THREE.MeshStandardMaterial({ color: mx < 0 ? 0xf43f5e : 0xe2e8f0, roughness: 0.55 })
        );
        dummyTorso.position.set(mx, 1.25, -1.88);
        grp.add(dummyTorso);
      }
    }
  }

  return grp;
}

export function createAirlinerGroup(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
  airlineColor = 0x0284c7
): THREE.Group {
  const jet = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.airlinerLivery,
    roughness: 0.24,
    metalness: 0.28,
    clearcoat: isSoftwareGl ? 0.3 : 0.85,
  });
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.28,
    metalness: 0.25,
  });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: airlineColor, roughness: 0.32, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.65 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.9 });

  // Fuselage aligned along +X nose
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.25, 34, 18), hullMat);
  fuselage.rotation.z = -Math.PI * 0.5;
  fuselage.position.y = 3.85;
  fuselage.castShadow = !isSoftwareGl;

  // Tapered nose cone & wrap-around cockpit windshield
  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.35, 6.8, 18), whiteMat);
  nose.rotation.z = -Math.PI * 0.5;
  nose.position.set(20.4, 3.65, 0);
  const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 2.6), darkMat);
  cockpitGlass.position.set(17.8, 4.65, 0);
  cockpitGlass.rotation.z = -0.35;

  // Tail cone taper
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(2.25, 7.2, 16), whiteMat);
  tailCone.rotation.z = Math.PI * 0.5;
  tailCone.position.set(-20.6, 4.0, 0);

  // Swept Beveled Main Wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(4.2, 0);
  wingShape.lineTo(-4.8, 0);
  wingShape.lineTo(-10.5, 19.5);
  wingShape.lineTo(-7.2, 19.5);
  wingShape.closePath();
  const halfWingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  halfWingGeo.rotateX(Math.PI * 0.5);
  const wingRight = new THREE.Mesh(halfWingGeo, wingMat);
  wingRight.position.set(2.5, 2.85, 1.4);
  wingRight.castShadow = !isSoftwareGl;
  const wingLeft = new THREE.Mesh(halfWingGeo, wingMat);
  wingLeft.scale.set(1, 1, -1);
  wingLeft.position.set(2.5, 2.85, -1.4);
  wingLeft.castShadow = !isSoftwareGl;

  // Wingtips / Winglets
  for (const side of [-1, 1]) {
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 0.2), tailMat);
    winglet.position.set(-6.4, 3.85, side * 20.8);
    winglet.rotation.x = side * 0.22;
    jet.add(winglet);
  }

  // 4 Under-wing Turbofan Engine Nacelles + Intakes
  const engGeo = new THREE.CylinderGeometry(0.95, 0.88, 4.4, 14);
  engGeo.rotateZ(Math.PI * 0.5);
  const intakeGeo = new THREE.TorusGeometry(0.92, 0.12, 8, 16);
  intakeGeo.rotateY(Math.PI * 0.5);
  for (const [ex, ez] of [
    [2.8, 7.8],
    [2.8, -7.8],
    [-1.4, 13.8],
    [-1.4, -13.8],
  ]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.45), wingMat);
    pylon.position.set(ex, 2.4, ez);
    const nacelle = new THREE.Mesh(engGeo, whiteMat);
    nacelle.position.set(ex + 0.6, 1.85, ez);
    const lip = new THREE.Mesh(intakeGeo, chromeMat);
    lip.position.set(ex + 2.8, 1.85, ez);
    const fanCore = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.2, 12), darkMat);
    fanCore.rotation.z = Math.PI * 0.5;
    fanCore.position.set(ex + 2.65, 1.85, ez);
    jet.add(pylon, nacelle, lip, fanCore);
  }

  // Vertical Tail Stabilizer + Horizontal Tailplanes
  const vTailShape = new THREE.Shape();
  vTailShape.moveTo(0, 0);
  vTailShape.lineTo(5.8, 0);
  vTailShape.lineTo(2.4, 7.6);
  vTailShape.lineTo(-1.2, 7.6);
  vTailShape.closePath();
  const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, { depth: 0.45, bevelEnabled: false });
  vTailGeo.translate(0, 0, -0.225);
  const vTail = new THREE.Mesh(vTailGeo, tailMat);
  vTail.position.set(-21.2, 5.1, 0);
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.32, 13.5), wingMat);
  hTail.position.set(-19.8, 4.4, 0);

  // Tricycle Landing Gear Bogies
  const tireGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.38, 12);
  tireGeo.rotateX(Math.PI * 0.5);
  for (const [gx, gz] of [
    [16.5, 0],
    [-0.5, 4.2],
    [-0.5, -4.2],
  ]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.9, 8), chromeMat);
    strut.position.set(gx, 1.35, gz);
    const wheel = new THREE.Mesh(tireGeo, darkMat);
    wheel.position.set(gx, 0.55, gz);
    jet.add(strut, wheel);
  }

  jet.add(fuselage, nose, cockpitGlass, tailCone, wingRight, wingLeft, vTail, hTail);
  return jet;
}

export function createSkyPlaneGroup(
  kind: 'jet' | 'bush',
  isSoftwareGl: boolean,
  accentColor = 0xe11d48
): THREE.Group {
  const plane = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: kind === 'jet' ? 0x64748b : 0xf8fafc,
    roughness: 0.32,
    metalness: kind === 'jet' ? 0.68 : 0.2,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 0.9,
  });
  const navRed = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const navGreen = new THREE.MeshBasicMaterial({ color: 0x22c55e });

  // Fuselage aligned along +X nose
  const len = kind === 'jet' ? 14.5 : 10.5;
  const r = kind === 'jet' ? 0.92 : 0.85;
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.78, len, 12), hullMat);
  fuselage.rotation.z = -Math.PI * 0.5;
  fuselage.castShadow = !isSoftwareGl;

  const nose = new THREE.Mesh(new THREE.ConeGeometry(r, kind === 'jet' ? 4.4 : 2.6, 12), trimMat);
  nose.rotation.z = -Math.PI * 0.5;
  nose.position.set(len * 0.5 + (kind === 'jet' ? 2.2 : 1.3), 0, 0);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 1.05), glassMat);
  cockpit.position.set(len * 0.22, r * 0.88, 0);

  const wingSpan = kind === 'jet' ? 11.5 : 14.5;
  const wingChord = kind === 'jet' ? 3.8 : 2.2;
  const wings = new THREE.Mesh(new THREE.BoxGeometry(wingChord, 0.22, wingSpan), hullMat);
  wings.position.set(kind === 'jet' ? -0.8 : 1.0, kind === 'jet' ? -0.1 : 0.65, 0);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 0.18), trimMat);
  tailFin.position.set(-len * 0.44, 1.35, 0);
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 4.6), hullMat);
  hTail.position.set(-len * 0.44, 0.15, 0);

  const strobeL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), navRed);
  strobeL.position.set(0.2, 0.15, -wingSpan * 0.5);
  const strobeR = new THREE.Mesh(new THREE.SphereGeometry(0.28, 6, 6), navGreen);
  strobeR.position.set(0.2, 0.15, wingSpan * 0.5);

  plane.add(fuselage, nose, cockpit, wings, tailFin, hTail, strobeL, strobeR);
  return plane;
}

function buildAirportComplex(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): { atcRadarDish: THREE.Group } {
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x333842, roughness: 0.88, metalness: 0.05 });
  const lsiaApron = new THREE.Mesh(new THREE.BoxGeometry(520, 0.14, 340), apronMat);
  lsiaApron.position.set(-2830, 0.05, 2490);
  lsiaApron.receiveShadow = true;
  scene.add(lsiaApron);

  // Ground Helipads at South Downtown (48, 96) & LSIA (-2750, 2390)
  const padMat = new THREE.MeshStandardMaterial({ color: 0x272b33, roughness: 0.85 });
  const padRingMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  for (const [hx, hz] of [
    [48, 96],
    [-2750, 2390],
  ]) {
    const padBase = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.0, 0.22, 24), padMat);
    padBase.position.set(hx, 0.11, hz);
    const ring = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.5, 28), padRingMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.set(hx, 0.24, hz);
    const barL = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 5.2), padRingMat);
    barL.rotation.x = -Math.PI * 0.5;
    barL.position.set(hx - 1.5, 0.24, hz);
    const barR = barL.clone();
    barR.position.set(hx + 1.5, 0.24, hz);
    const barC = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.85), padRingMat);
    barC.rotation.x = -Math.PI * 0.5;
    barC.position.set(hx, 0.24, hz);
    scene.add(padBase, ring, barL, barR, barC);
  }

  // Realistically Painted Runways 24L & 24R
  const runwayMat = new THREE.MeshStandardMaterial({
    map: textures.runwaySurface,
    roughness: 0.78,
    metalness: 0.06,
  });
  const runway1 = new THREE.Mesh(new THREE.BoxGeometry(920, 0.22, 38), runwayMat);
  runway1.position.set(-2880, 0.13, 2560);
  runway1.receiveShadow = true;
  const runway2 = new THREE.Mesh(new THREE.BoxGeometry(920, 0.22, 38), runwayMat);
  runway2.position.set(-2880, 0.13, 2630);
  runway2.receiveShadow = true;
  scene.add(runway1, runway2);

  // Yellow Apron Taxiway Centerlines
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  for (const tz of [2505, 2528]) {
    const taxLine = new THREE.Mesh(new THREE.PlaneGeometry(460, 0.45), yellowLineMat);
    taxLine.rotation.x = -Math.PI * 0.5;
    taxLine.position.set(-2810, 0.14, tz);
    scene.add(taxLine);
  }

  // Runway Edge & Taxiway Lighting (1 InstancedMesh draw call)
  const edgePositions: Array<[number, number, number]> = [];
  for (let rx = -3320; rx <= -2440; rx += 36) {
    edgePositions.push([rx, 2541, 0xfef9c3]);
    edgePositions.push([rx, 2579, 0xfef9c3]);
    edgePositions.push([rx, 2611, 0xfef9c3]);
    edgePositions.push([rx, 2649, 0xfef9c3]);
  }
  for (let tx = -3020; tx <= -2600; tx += 36) {
    edgePositions.push([tx, 2492, 0x38bdf8]);
    edgePositions.push([tx, 2522, 0x38bdf8]);
  }
  const edgeGeo = new THREE.SphereGeometry(0.28, 6, 6);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const edgeInst = new THREE.InstancedMesh(edgeGeo, edgeMat, edgePositions.length);
  const edDummy = new THREE.Object3D();
  const edCol = new THREE.Color();
  edgePositions.forEach(([ex, ez, hex], idx) => {
    edDummy.position.set(ex, 0.28, ez);
    edDummy.updateMatrix();
    edgeInst.setMatrixAt(idx, edDummy.matrix);
    edCol.setHex(hex);
    edgeInst.setColorAt(idx, edCol);
  });
  edgeInst.computeBoundingSphere();
  scene.add(edgeInst);

  // Sweeping Departures Canopy, Curtain Glass & 4 Telescoping Passenger Jetways at Terminal 4
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.65 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.25,
    roughness: 0.12,
    metalness: 0.25,
  });
  const termRoof = new THREE.Mesh(
    new THREE.BoxGeometry(108, 1.4, 92),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.45 })
  );
  termRoof.position.set(-2700, 19.2, 2422);
  const termFascia = new THREE.Mesh(
    new THREE.BoxGeometry(82, 2.2, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0ea5e9, emissiveIntensity: 0.7 })
  );
  termFascia.position.set(-2700, 17.5, 2379.5);
  scene.add(termRoof, termFascia);

  // 4 Telescoping Jetways connecting Terminal South facade (z=2465) to Gate Aircraft
  for (const jx of [-2742, -2714, -2686, -2658]) {
    const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 6.2, 12), steelMat);
    rotunda.position.set(jx, 3.1, 2468);
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.6, 26),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.3 })
    );
    bridge.position.set(jx, 4.4, 2481);
    const bridgeStripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.68, 0.45, 25.8),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
    );
    bridgeStripe.position.set(jx, 4.35, 2481);
    scene.add(rotunda, bridge, bridgeStripe);
  }

  // Iconic LAX-Style Theme Building (Intersecting Parabolic Concrete Arches + Illuminated Saucer) at (-2612, 2445)
  const archMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const themeGrp = new THREE.Group();
  themeGrp.position.set(-2612, 0, 2445);
  const archGeo = new THREE.TorusGeometry(19, 1.35, 8, 28, Math.PI);
  const archA = new THREE.Mesh(archGeo, archMat);
  const archB = new THREE.Mesh(archGeo, archMat);
  archB.rotation.y = Math.PI * 0.5;
  const saucer = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 9.5, 4.2, 24),
    new THREE.MeshPhysicalMaterial({ color: 0x0f172a, emissive: 0x06b6d4, emissiveIntensity: 0.42, roughness: 0.15 })
  );
  saucer.position.y = 14.2;
  const themeCore = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.2, 14, 14), archMat);
  themeCore.position.y = 7.0;
  themeGrp.add(archA, archB, saucer, themeCore);
  scene.add(themeGrp);

  // ATC Control Tower Cab & Rotating Airport Radar Dish above (-2682, 52, 2348)
  const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 6.2, 5.2, 12), glassMat);
  atcCab.position.set(-2682, 54.5, 2348);
  const atcRoof = new THREE.Mesh(new THREE.CylinderGeometry(9.8, 9.2, 1.2, 12), steelMat);
  atcRoof.position.set(-2682, 57.6, 2348);
  const atcRadarDish = new THREE.Group();
  atcRadarDish.position.set(-2682, 60.2, 2348);
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 3.6, 8), steelMat);
  radarMast.position.y = -1.1;
  const radarBar = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.1, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.5 })
  );
  radarBar.position.y = 0.8;
  atcRadarDish.add(radarMast, radarBar);
  scene.add(atcCab, atcRoof, atcRadarDish);

  // 3 Parked Widebody Commercial Airliners at Terminal Gates (middle jet cleared west of (-2800, 2500) arrival apron)
  const gateSpecs: Array<[number, number, number, number]> = [
    [-2728, 2504, 0.25, 0x0284c7],
    [-2868, 2496, -0.22, 0xdc2626],
    [-2655, 2504, 0.45, 0x059669],
  ];
  for (const [gx, gz, gyaw, gCol] of gateSpecs) {
    const jet = createAirlinerGroup(textures, isSoftwareGl, gCol);
    jet.position.set(gx, 0.14, gz);
    jet.rotation.y = gyaw;
    scene.add(jet);
  }

  // Ground Support Fleet: Airport Fire Rescue Truck + Jet-A1 Fuel Tanker + Baggage Tug Train
  const fireTruck = new THREE.Group();
  fireTruck.position.set(-2772, 0.14, 2480);
  const ftBody = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.5, 9.2),
    new THREE.MeshStandardMaterial({ color: 0xa3e635, roughness: 0.3 })
  );
  ftBody.position.y = 1.6;
  const ftCab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.2, 2.4), glassMat);
  ftCab.position.set(0, 1.9, 3.6);
  fireTruck.add(ftBody, ftCab);
  scene.add(fireTruck);

  const fuelBowzer = new THREE.Group();
  fuelBowzer.position.set(-2685, 0.14, 2488);
  fuelBowzer.rotation.y = Math.PI * 0.45;
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, 6.2, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.5 })
  );
  tank.rotation.x = Math.PI * 0.5;
  tank.position.y = 1.5;
  fuelBowzer.add(tank);
  scene.add(fuelBowzer);

  return { atcRadarDish };
}

function buildRailwayInfrastructure(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
  buildingDoors: Map<string, DoorHingePair>
): RailCrossingVisual[] {
  const crossings: RailCrossingVisual[] = [];
  const loops = [EXPRESS_RAIL_LOOP, FREIGHT_RAIL_LOOP];

  // Collect sleepers, twin steel rails, viaduct deck girders, viaduct piers, and catenary gantry positions
  const sleeperMatrices: THREE.Matrix4[] = [];
  const railMatrices: THREE.Matrix4[] = [];
  const viaductDeckMatrices: THREE.Matrix4[] = [];
  const pierPositions: Array<{ x: number; yTop: number; yGround: number; z: number }> = [];
  const catenaryList: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  const mObj = new THREE.Object3D();
  const trackStep = 8.0;

  for (const loop of loops) {
    const perim = railLoopPerimeter(loop);
    const count = Math.floor(perim / trackStep);
    for (let i = 0; i < count; i++) {
      const s = i * trackStep;
      const sample = sampleRailTrack(loop, s);
      const gY = groundHeightAt(sample.x, sample.z);

      // Sleeper / tie aligned perpendicular to track yaw & slope
      mObj.position.set(sample.x, sample.y + 0.04, sample.z);
      mObj.rotation.set(-sample.pitch, sample.yaw, 0, 'YXZ');
      mObj.scale.set(1, 1, 1);
      mObj.updateMatrix();
      sleeperMatrices.push(mObj.matrix.clone());

      // Left & right steel rail segments (gauge 2.1m)
      const rightX = Math.cos(sample.yaw) * 1.05;
      const rightZ = -Math.sin(sample.yaw) * 1.05;
      for (const side of [-1, 1]) {
        mObj.position.set(sample.x + rightX * side, sample.y + 0.16, sample.z + rightZ * side);
        mObj.rotation.set(-sample.pitch, sample.yaw, 0, 'YXZ');
        mObj.scale.set(1, 1, 1);
        mObj.updateMatrix();
        railMatrices.push(mObj.matrix.clone());
      }

      if (sample.y - gY > 0.25) {
        mObj.position.set(sample.x, sample.y - 0.24, sample.z);
        mObj.rotation.set(-sample.pitch, sample.yaw, 0, 'YXZ');
        mObj.scale.set(1, 1, 1);
        mObj.updateMatrix();
        viaductDeckMatrices.push(mObj.matrix.clone());
      }

      if (sample.y - gY > 0.65 && i % 2 === 0) {
        pierPositions.push({ x: sample.x, yTop: sample.y, yGround: gY, z: sample.z });
      }
      if (loop.id === 'express' && i % 7 === 0) {
        catenaryList.push({ x: sample.x, y: sample.y, z: sample.z, yaw: sample.yaw });
      }
    }
  }

  // 1. Crushed Ballast Sleepers InstancedMesh
  const sleeperGeo = new THREE.BoxGeometry(3.4, 0.16, 1.15);
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92 });
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperMatrices.length);
  sleeperMatrices.forEach((m, idx) => sleeperInst.setMatrixAt(idx, m));
  sleeperInst.computeBoundingSphere();
  scene.add(sleeperInst);

  // 2. Twin Steel Rails InstancedMesh
  const railGeo = new THREE.BoxGeometry(0.16, 0.18, trackStep + 0.35);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.85 });
  const railInst = new THREE.InstancedMesh(railGeo, railMat, railMatrices.length);
  railMatrices.forEach((m, idx) => railInst.setMatrixAt(idx, m));
  railInst.computeBoundingSphere();
  scene.add(railInst);

  // 3. Continuous Concrete Viaduct Deck Girders & Support Piers across hills/dips
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  if (viaductDeckMatrices.length > 0) {
    const deckGeo = new THREE.BoxGeometry(3.6, 0.48, trackStep + 0.55);
    const deckInst = new THREE.InstancedMesh(deckGeo, pierMat, viaductDeckMatrices.length);
    viaductDeckMatrices.forEach((m, idx) => deckInst.setMatrixAt(idx, m));
    deckInst.computeBoundingSphere();
    scene.add(deckInst);
  }
  if (pierPositions.length > 0) {
    const pierGeo = new THREE.BoxGeometry(2.6, 1, 2.2);
    const pierInst = new THREE.InstancedMesh(pierGeo, pierMat, pierPositions.length);
    pierPositions.forEach((p, idx) => {
      const h = Math.max(0.5, p.yTop - p.yGround);
      mObj.position.set(p.x, p.yGround + h * 0.5, p.z);
      mObj.rotation.set(0, 0, 0);
      mObj.scale.set(1, h, 1);
      mObj.updateMatrix();
      pierInst.setMatrixAt(idx, mObj.matrix);
    });
    pierInst.computeBoundingSphere();
    scene.add(pierInst);
  }

  // 4. Express Loop Overhead Electrified Catenary Gantries
  if (catenaryList.length > 0) {
    const gantryVert = new THREE.BoxGeometry(0.24, 6.8, 0.24);
    const gantryCross = new THREE.BoxGeometry(4.4, 0.22, 0.22);
    const leftPost = gantryVert.clone();
    leftPost.translate(-2.0, 3.4, 0);
    const rightPost = gantryVert.clone();
    rightPost.translate(2.0, 3.4, 0);
    gantryCross.translate(0, 6.7, 0);
    const gantryGeo = mergeGeometries([leftPost, rightPost, gantryCross]);
    gantryVert.dispose();
    gantryCross.dispose();
    leftPost.dispose();
    rightPost.dispose();
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 });
    const gantryInst = new THREE.InstancedMesh(gantryGeo, gantryMat, catenaryList.length);
    catenaryList.forEach((c, idx) => {
      mObj.position.set(c.x, c.y, c.z);
      mObj.rotation.set(0, c.yaw, 0);
      mObj.scale.set(1, 1, 1);
      mObj.updateMatrix();
      gantryInst.setMatrixAt(idx, mObj.matrix);
    });
    gantryInst.computeBoundingSphere();
    scene.add(gantryInst);
  }

  // 5. Four AAA Railway Stations with Vaulted Canopies, Yellow Tactile Platforms & Enterable Concourses
  const platMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82 });
  const tactileMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.72 });
  const roofGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.18,
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.82,
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: textures.stationSign,
    emissive: 0xffffff,
    emissiveMap: textures.stationSign,
    emissiveIntensity: 0.55,
  });

  for (const st of RAILWAY_STATIONS) {
    const baseY = groundHeightAt(st.x, st.z);
    const stGrp = new THREE.Group();
    stGrp.position.set(st.x, baseY, st.z);
    // Platform & concourse sit on negative-X side in local space when alongZ (rotated by -PI/2 -> -X in world)
    const alongZ = Math.abs(Math.sin(st.yaw)) > 0.5;
    stGrp.rotation.y = alongZ ? 0 : -Math.PI * 0.5;

    // Raised concrete platform (x = -9.5 .. -3.2, z = -22..+22)
    const platform = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.05, 46), platMat);
    platform.position.set(-6.4, 0.525, 0);
    platform.receiveShadow = true;
    const yellowEdge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.08, 46), tactileMat);
    yellowEdge.position.set(-3.35, 0.54, 0);

    // Steel Canopy Roof + Skylight Glass
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.36, 42), steelMat);
    canopy.position.set(-6.4, 5.2, 0);
    canopy.castShadow = !isSoftwareGl;
    const skylight = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.4, 38), roofGlassMat);
    skylight.position.set(-6.4, 5.25, 0);

    for (const pz of [-16, -5.5, 5.5, 16]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.4, 8), steelMat);
      col.position.set(-6.6, 3.0, pz);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 3.6), steelMat);
      bench.position.set(-7.6, 1.32, pz);
      stGrp.add(col, bench);
    }

    // Backlit Station Signboard hanging under canopy
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.25, 8.5), signMat);
    board.position.set(-4.2, 4.25, 0);

    // Enterable Station Concourse Building aligned 1:1 with cityMath collider (x = -23..-12, z = -14..+14)
    const concourse = new THREE.Mesh(
      new THREE.BoxGeometry(11, st.id === 'station_union' ? 9.5 : 8.5, 28),
      new THREE.MeshStandardMaterial({
        color: st.id === 'station_sandy' ? 0xd6b88d : st.id === 'station_port' ? 0x475569 : 0xe2e8f0,
        roughness: 0.65,
      })
    );
    concourse.position.set(-17.5, st.id === 'station_union' ? 4.75 : 4.25, 0);
    concourse.castShadow = !isSoftwareGl;
    const concourseGlass = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 18), roofGlassMat);
    concourseGlass.position.set(-11.95, 2.5, 0);
    const concourseSign = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 10), signMat);
    concourseSign.position.set(-11.88, 6.2, 0);

    if (st.id === 'station_union') {
      // Iconic Union Station Clock Tower
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 19, 5.5),
        new THREE.MeshStandardMaterial({ color: 0xe7e0d4, roughness: 0.72 })
      );
      tower.position.set(-17.5, 9.5, -10.5);
      const clockFace = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.5, 0.25, 16),
        new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.7 })
      );
      clockFace.rotation.z = Math.PI * 0.5;
      clockFace.position.set(-14.7, 15.8, -10.5);
      stGrp.add(tower, clockFace);
    } else if (st.id === 'station_sandy') {
      // Elevated Wooden Water Tower beside Sandy Shores Depot
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.2, 3.6, 12),
        new THREE.MeshStandardMaterial({ color: 0x78512d, roughness: 0.9 })
      );
      tank.position.set(-17.5, 11.2, 11.5);
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.5, 9.5, 6), steelMat);
      legs.position.set(-17.5, 4.75, 11.5);
      stGrp.add(tank, legs);
    }

    const stDoorGroup = new THREE.Group();
    stDoorGroup.position.set(-11.82, 0, 0);
    stDoorGroup.rotation.y = Math.PI * 0.5;
    const stFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.24), steelMat);
    stFrame.position.set(0, 1.35, 0);
    const stBrass = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });
    const stDoorL = new THREE.Group();
    stDoorL.position.set(-1.12, 1.25, 0.08);
    const stGlassL = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.4, 0.12), roofGlassMat);
    stGlassL.position.set(0.54, 0, 0);
    const stHandleL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.08), stBrass);
    stHandleL.position.set(0.92, -0.05, 0.08);
    stDoorL.add(stGlassL, stHandleL);

    const stDoorR = new THREE.Group();
    stDoorR.position.set(1.12, 1.25, 0.08);
    const stGlassR = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.4, 0.12), roofGlassMat);
    stGlassR.position.set(-0.54, 0, 0);
    const stHandleR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.08), stBrass);
    stHandleR.position.set(-0.92, -0.05, 0.08);
    stDoorR.add(stGlassR, stHandleR);

    stDoorGroup.add(stFrame, stDoorL, stDoorR);
    buildingDoors.set(`${st.id}_concourse`, { left: stDoorL, right: stDoorR });

    stGrp.add(platform, yellowEdge, canopy, skylight, board, concourse, concourseGlass, concourseSign, stDoorGroup);
    scene.add(stGrp);
  }

  // 6. Automated Railroad Level Crossings (Animated Red-White Barrier Arms & Flashing Beacons)
  const armMat = new THREE.MeshStandardMaterial({ map: textures.barrierStripe, roughness: 0.45 });
  const xingPoleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 });
  for (const pt of RAIL_CROSSING_POINTS) {
    const gy = groundHeightAt(pt.x, pt.z);
    const xGrp = new THREE.Group();
    xGrp.position.set(pt.x, gy, pt.z);
    xGrp.rotation.y = pt.yaw;

    const flashLeft = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.1 });
    const flashRight = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.1 });

    const makeGateSide = (sideX: number, flashMat: THREE.MeshStandardMaterial) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.4, 8), xingPoleMat);
      post.position.set(sideX, 1.7, -4.6);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), flashMat);
      bulb.position.set(sideX, 3.3, -4.4);
      const armPivot = new THREE.Group();
      armPivot.position.set(sideX, 1.25, -4.5);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.1), armMat);
      arm.position.set(sideX < 0 ? 2.8 : -2.8, 0, 0);
      armPivot.add(arm);
      xGrp.add(post, bulb, armPivot);
      return armPivot;
    };

    const armLeft = makeGateSide(-4.2, flashLeft);
    const armRight = makeGateSide(4.2, flashRight);
    scene.add(xGrp);

    crossings.push({
      x: pt.x,
      z: pt.z,
      loopId: pt.loopId,
      armLeft,
      armRight,
      flashLeft,
      flashRight,
    });
  }

  return crossings;
}

function buildGlobalEarthLandmarks(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): THREE.Group {
  const root = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.86, metalness: 0.04 });
  const limestoneMat = new THREE.MeshStandardMaterial({ color: 0xe3c88e, roughness: 0.88, metalness: 0.03 });
  const whiteMarbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34, metalness: 0.06 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.24, metalness: 0.86 });
  const ironLatticeMat = new THREE.MeshStandardMaterial({ color: 0x5c4d41, roughness: 0.5, metalness: 0.68 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x2f4f4f, roughness: 0.42, metalness: 0.55 });
  const copperGreenMat = new THREE.MeshStandardMaterial({ color: 0x4db6ac, roughness: 0.52, metalness: 0.32 });
  const bridgeOrangeMat = new THREE.MeshStandardMaterial({ color: 0xd94826, roughness: 0.42, metalness: 0.52 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 });
  const travertineMat = new THREE.MeshStandardMaterial({ color: 0xdccbb0, roughness: 0.82, metalness: 0.04 });
  const vermilionMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.46, metalness: 0.08 });
  const glassCurtainMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    map: textures.facadeSkyscraper,
    roughness: 0.12,
    metalness: 0.72,
    clearcoat: isSoftwareGl ? 0.2 : 0.9,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });

  for (const place of EARTH_PLACES) {
    const gy = groundHeightAt(place.x, place.z);
    const g = new THREE.Group();
    g.position.set(place.x, gy, place.z);

    if (place.id === 'earth_paris') {
      // Eiffel Tower (Champ de Mars Plaza + 4 tapered lattice piers + 2 decks + radio spire ~126m)
      const plaza = new THREE.Mesh(new THREE.BoxGeometry(56, 0.35, 56), stoneMat);
      plaza.position.y = 0.16;
      plaza.receiveShadow = true;
      g.add(plaza);

      const corners: Array<[number, number]> = [
        [-14, -14],
        [14, -14],
        [-14, 14],
        [14, 14],
      ];
      for (const [cx, cz] of corners) {
        const footing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 5.6), stoneMat);
        footing.position.set(cx, 1.1, cz);
        g.add(footing);

        // Lower angled pier leg -> Deck 1
        const dx = cx * 0.46;
        const dz = cz * 0.46;
        const leg1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 27, 3.2), ironLatticeMat);
        leg1.position.set(cx - dx * 0.5, 13.8, cz - dz * 0.5);
        leg1.rotation.z = cx > 0 ? 0.24 : -0.24;
        leg1.rotation.x = cz > 0 ? -0.24 : 0.24;
        leg1.castShadow = !isSoftwareGl;
        g.add(leg1);

        // Mid pier leg -> Deck 2
        const leg2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 28, 2.1), ironLatticeMat);
        leg2.position.set(cx * 0.42, 38, cz * 0.42);
        leg2.rotation.z = cx > 0 ? 0.15 : -0.15;
        leg2.rotation.x = cz > 0 ? -0.15 : 0.15;
        g.add(leg2);
      }

      const deck1 = new THREE.Mesh(new THREE.BoxGeometry(22, 2.4, 22), ironLatticeMat);
      deck1.position.y = 26;
      const deck1Glow = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.55, 22.4), warmGlowMat);
      deck1Glow.position.y = 26.2;

      const deck2 = new THREE.Mesh(new THREE.BoxGeometry(13.5, 2.1, 13.5), ironLatticeMat);
      deck2.position.y = 52;
      const deck2Glow = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.45, 13.8), warmGlowMat);
      deck2Glow.position.y = 52.1;

      const upperShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 4.6, 52, 4), ironLatticeMat);
      upperShaft.rotation.y = Math.PI * 0.25;
      upperShaft.position.y = 78.5;
      upperShaft.castShadow = !isSoftwareGl;

      const summitDeck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 5.6), ironLatticeMat);
      summitDeck.position.y = 105;
      const beaconCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 3.4, 10), warmGlowMat);
      beaconCrown.position.y = 108.5;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.55, 18, 8), goldTrimMat);
      spire.position.y = 118.5;
      g.add(deck1, deck1Glow, deck2, deck2Glow, upperShaft, summitDeck, beaconCrown, spire);
    } else if (place.id === 'earth_dubai') {
      // Burj Khalifa (Clustered Y-plan stepped setback glass tower + 188m telescoping pinnacle spire)
      const podium = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 1.6, 12), travertineMat);
      podium.position.y = 0.8;
      g.add(podium);

      const wingAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
      for (let tier = 0; tier < 7; tier++) {
        const h = 21 - tier * 1.4;
        const yCenter = 1.6 + tier * 18.5 + h * 0.5;
        const coreR = Math.max(2.2, 7.6 - tier * 0.82);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(coreR * 0.92, coreR, h, 8), glassCurtainMat);
        core.position.y = yCenter;
        core.castShadow = !isSoftwareGl;
        g.add(core);

        if (tier < 6) {
          for (let w = 0; w < 3; w++) {
            const ang = wingAngles[w] + tier * 0.14;
            const wingR = coreR * 0.68;
            const offset = coreR * (1.28 - tier * 0.06);
            const lobe = new THREE.Mesh(
              new THREE.CylinderGeometry(wingR * 0.88, wingR, h * 0.92, 6),
              glassCurtainMat
            );
            lobe.position.set(Math.cos(ang) * offset, yCenter - h * 0.04, Math.sin(ang) * offset);
            g.add(lobe);
          }
        }
      }
      const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 2.2, 22, 8), whiteMarbleMat);
      spireBase.position.y = 148;
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.72, 28, 8), goldTrimMat);
      needle.position.y = 173;
      const tipLight = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), warmGlowMat);
      tipLight.position.y = 187.5;
      g.add(spireBase, needle, tipLight);
    } else if (place.id === 'earth_taj') {
      // Taj Mahal (White Makrana marble plinth + grand onion dome + 4 corner minarets + reflecting pool)
      const garden = new THREE.Mesh(new THREE.BoxGeometry(58, 0.25, 78), stoneMat);
      garden.position.set(0, 0.12, 2);
      g.add(garden);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(36, 3.2, 36), whiteMarbleMat);
      plinth.position.set(0, 1.6, -15);
      plinth.receiveShadow = true;
      g.add(plinth);

      const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(22, 14, 22), whiteMarbleMat);
      mainBlock.position.set(0, 10.2, -15);
      mainBlock.castShadow = !isSoftwareGl;
      const iwanArch = new THREE.Mesh(new THREE.BoxGeometry(8.5, 10.5, 22.4), darkSlateMat);
      iwanArch.position.set(0, 9.2, -15);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.4, 4.5, 18), whiteMarbleMat);
      drum.position.set(0, 19.2, -15);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(6.6, 18, 14), whiteMarbleMat);
      dome.scale.set(1.0, 1.18, 1.0);
      dome.position.set(0, 24.5, -15);
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.65, 5.5, 8), goldTrimMat);
      finial.position.set(0, 34.5, -15);
      g.add(mainBlock, iwanArch, drum, dome, finial);

      for (const [mx, mz] of [
        [-15.5, -30.5],
        [15.5, -30.5],
        [-15.5, 0.5],
        [15.5, 0.5],
      ]) {
        const minaret = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.65, 22, 12), whiteMarbleMat);
        minaret.position.set(mx, 14, mz);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(1.2, 10, 8), whiteMarbleMat);
        cap.position.set(mx, 25.4, mz);
        g.add(minaret, cap);
      }

      // Reflecting Turquoise Pool extending South
      const pool = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 0.22, 32),
        new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.1, metalness: 0.15 })
      );
      pool.position.set(0, 0.24, 20);
      g.add(pool);
    } else if (place.id === 'earth_giza') {
      // Giza Necropolis: Khufu Great Pyramid, Khafre, Menkaure & Great Sphinx leaving plaza center clear
      const desertPad = new THREE.Mesh(new THREE.BoxGeometry(108, 0.28, 108), limestoneMat);
      desertPad.position.y = 0.14;
      g.add(desertPad);

      const addPyramid = (px: number, pz: number, radius: number, height: number) => {
        const pyr = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 4), limestoneMat);
        pyr.rotation.y = Math.PI * 0.25;
        pyr.position.set(px, height * 0.5, pz);
        pyr.castShadow = !isSoftwareGl;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.14, height * 0.14, 4), goldTrimMat);
        cap.rotation.y = Math.PI * 0.25;
        cap.position.set(px, height * 0.93, pz);
        g.add(pyr, cap);
      };
      addPyramid(24, -26, 32, 52); // Khufu
      addPyramid(-26, -24, 24, 38); // Khafre
      addPyramid(-26, 26, 15, 24); // Menkaure

      // Great Sphinx guarding SE terrace
      const sphinxGrp = new THREE.Group();
      sphinxGrp.position.set(22, 0.25, 26);
      sphinxGrp.rotation.y = -Math.PI * 0.25;
      const body = new THREE.Mesh(new THREE.BoxGeometry(6.5, 5.2, 16), limestoneMat);
      body.position.set(0, 2.6, 0);
      const pawL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 6.5), limestoneMat);
      pawL.position.set(-2.1, 0.75, 9.2);
      const pawR = pawL.clone();
      pawR.position.x = 2.1;
      const head = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.4, 4.4), limestoneMat);
      head.position.set(0, 6.8, 6.2);
      const headdress = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.8, 3.2), goldTrimMat);
      headdress.position.set(0, 6.8, 5.0);
      sphinxGrp.add(body, pawL, pawR, head, headdress);
      g.add(sphinxGrp);
    } else if (place.id === 'earth_tokyo') {
      // Mount Fuji Snow-Capped Volcanic Cone + Crimson Torii Shrine Gate
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(46, 48, 24),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.94 })
      );
      cone.position.set(-10, 24, -26);
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(18, 18.5, 24), whiteMarbleMat);
      snowCap.position.set(-10, 39.2, -26);
      g.add(cone, snowCap);

      // Vermilion Crimson Torii Gate in foreground on flat park meadow
      const torii = new THREE.Group();
      torii.position.set(8, 0, 34);
      const colGeo = new THREE.CylinderGeometry(0.65, 0.85, 11.5, 10);
      const pL = new THREE.Mesh(colGeo, vermilionMat);
      pL.position.set(-4.8, 5.75, 0);
      const pR = new THREE.Mesh(colGeo, vermilionMat);
      pR.position.set(4.8, 5.75, 0);
      const baseL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 2.2), darkSlateMat);
      baseL.position.set(-4.8, 0.7, 0);
      const baseR = baseL.clone();
      baseR.position.x = 4.8;
      const nuki = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.9, 0.9), vermilionMat);
      nuki.position.set(0, 9.2, 0);
      const kasagi = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.2, 1.4), vermilionMat);
      kasagi.position.set(0, 11.4, 0);
      const capBeam = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.45, 1.6), darkSlateMat);
      capBeam.position.set(0, 12.15, 0);
      torii.add(pL, pR, baseL, baseR, nuki, kasagi, capBeam);
      g.add(torii);
    } else if (place.id === 'earth_london') {
      // Big Ben / Elizabeth Tower (Neo-Gothic Limestone Shaft + 4 Glowing Clock Faces + Bronze Belfry + Spire)
      const terrace = new THREE.Mesh(new THREE.BoxGeometry(36, 0.4, 36), stoneMat);
      terrace.position.y = 0.2;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(11, 50, 11), travertineMat);
      shaft.position.y = 25;
      shaft.castShadow = !isSoftwareGl;
      const belfry = new THREE.Mesh(new THREE.BoxGeometry(12.2, 9.5, 12.2), travertineMat);
      belfry.position.y = 51;
      for (const [dx, dz, ry] of [
        [0, 6.2, 0],
        [0, -6.2, Math.PI],
        [6.2, 0, Math.PI * 0.5],
        [-6.2, 0, -Math.PI * 0.5],
      ] as Array<[number, number, number]>) {
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.35, 18), warmGlowMat);
        dial.rotation.x = Math.PI * 0.5;
        dial.rotation.z = ry;
        dial.position.set(dx, 51, dz);
        g.add(dial);
      }
      const roof = new THREE.Mesh(new THREE.ConeGeometry(9.2, 14, 4), darkSlateMat);
      roof.rotation.y = Math.PI * 0.25;
      roof.position.y = 62.5;
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(3.6, 4.5, 3.6), darkSlateMat);
      lantern.position.y = 69.5;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.4, 11, 4), goldTrimMat);
      spire.rotation.y = Math.PI * 0.25;
      spire.position.y = 77;
      g.add(terrace, shaft, belfry, roof, lantern, spire);
    } else if (place.id === 'earth_nyc') {
      // Statue of Liberty (8-Point Granite Star Fort + Pedestal + Verdigris Robe + Crown + Golden Torch)
      const fortBase = new THREE.Mesh(new THREE.CylinderGeometry(18, 21, 3.2, 8), stoneMat);
      fortBase.position.y = 1.6;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(12, 18, 12), travertineMat);
      ped.position.y = 12;
      ped.castShadow = !isSoftwareGl;
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 4.2, 18, 12), copperGreenMat);
      robe.position.y = 30;
      const shoulders = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 4.0), copperGreenMat);
      shoulders.position.y = 37.5;
      const head = new THREE.Mesh(new THREE.SphereGeometry(1.75, 12, 10), copperGreenMat);
      head.position.y = 40.6;
      const crownRim = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.4, 7), copperGreenMat);
      crownRim.position.y = 42.2;
      const torchArm = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 10, 8), copperGreenMat);
      torchArm.position.set(3.2, 43.2, 0.8);
      torchArm.rotation.z = -0.22;
      const torchCup = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.8, 8), goldTrimMat);
      torchCup.position.set(4.4, 48.2, 0.8);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), warmGlowMat);
      flame.scale.set(0.9, 1.6, 0.9);
      flame.position.set(4.4, 49.8, 0.8);
      g.add(fortBase, ped, robe, shoulders, head, crownRim, torchArm, torchCup, flame);
    } else if (place.id === 'earth_rome') {
      // The Colosseum (Elliptical Multi-Tier Travertine Arched Amphitheater + Broken North Attic + Arena)
      const arena = new THREE.Mesh(new THREE.CylinderGeometry(28, 29, 0.5, 24), limestoneMat);
      arena.scale.set(1.22, 1, 0.92);
      arena.position.y = 0.25;
      g.add(arena);

      const bays = 22;
      for (let b = 0; b < bays; b++) {
        const ang = (b / bays) * Math.PI * 2;
        const rx = Math.cos(ang) * 28.5;
        const rz = Math.sin(ang) * 21.8;
        const tiers = ang > Math.PI * 0.15 && ang < Math.PI * 0.95 ? 2 : 3;
        const h = tiers === 3 ? 19.5 : 13.5;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(4.4, h, 3.6), travertineMat);
        pier.position.set(rx, h * 0.5, rz);
        pier.rotation.y = -ang + Math.PI * 0.5;
        pier.castShadow = !isSoftwareGl;
        const archVoid = new THREE.Mesh(new THREE.BoxGeometry(2.2, h * 0.72, 3.85), darkSlateMat);
        archVoid.position.set(rx, h * 0.44, rz);
        archVoid.rotation.y = -ang + Math.PI * 0.5;
        g.add(pier, archVoid);
      }
    } else if (place.id === 'earth_sydney') {
      // Sydney Opera House (Granite Harbor Podium + 6 Interlocking White Glazed Sail Vaults)
      const podium = new THREE.Mesh(new THREE.BoxGeometry(58, 2.8, 42), travertineMat);
      podium.position.y = 1.4;
      podium.receiveShadow = true;
      g.add(podium);

      const sailConfigs: Array<[number, number, number, number, number]> = [
        [-14, -4, 9.5, 19, 0.32],
        [-2, -4, 11.5, 23, 0.28],
        [10, -4, 8.5, 16, 0.35],
        [-12, 10, 8.2, 15, -0.32],
        [2, 10, 10.5, 20, -0.28],
        [14, 10, 7.6, 14, -0.35],
      ];
      for (const [sx, sz, rad, h, tilt] of sailConfigs) {
        const shell = new THREE.Mesh(
          new THREE.ConeGeometry(rad, h, 12, 1, false, 0, Math.PI * 1.1),
          whiteMarbleMat
        );
        shell.position.set(sx, 2.6 + h * 0.42, sz);
        shell.rotation.x = tilt;
        shell.rotation.y = Math.PI * 0.15;
        shell.castShadow = !isSoftwareGl;
        const glassMouth = new THREE.Mesh(new THREE.BoxGeometry(rad * 1.15, h * 0.55, 0.5), glassCurtainMat);
        glassMouth.position.set(sx, 2.8 + h * 0.28, sz + (tilt > 0 ? 1.8 : -1.8));
        g.add(shell, glassMouth);
      }
    } else if (place.id === 'earth_rio') {
      // Christ the Redeemer (Corcovado Summit Stone Pedestal + Outstretched Art Deco White Statue)
      const base = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 14), stoneMat);
      base.position.y = 4.5;
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.6, 20, 10), whiteMarbleMat);
      robe.position.y = 19;
      robe.castShadow = !isSoftwareGl;
      const arms = new THREE.Mesh(new THREE.BoxGeometry(24, 2.2, 2.4), whiteMarbleMat);
      arms.position.y = 26.8;
      arms.castShadow = !isSoftwareGl;
      const head = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), whiteMarbleMat);
      head.position.y = 30.8;
      g.add(base, robe, arms, head);
    } else if (place.id === 'earth_china') {
      // Great Wall of China & Twin Ming Beacon Watchtowers
      const spans: Array<[number, number, number, number]> = [
        [-36, 12, 38, 0.35],
        [0, 0, 40, -0.18],
        [36, -8, 38, 0.32],
      ];
      for (const [wx, wz, len, rot] of spans) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 7.5, 6.2), stoneMat);
        wall.position.set(wx, 3.75, wz);
        wall.rotation.y = rot;
        wall.castShadow = !isSoftwareGl;
        const parapetA = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, 0.7), travertineMat);
        parapetA.position.set(wx, 8.2, wz + 2.6);
        parapetA.rotation.y = rot;
        const parapetB = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, 0.7), travertineMat);
        parapetB.position.set(wx, 8.2, wz - 2.6);
        parapetB.rotation.y = rot;
        g.add(wall, parapetA, parapetB);
      }
      for (const [tx, tz] of [
        [-18, 6],
        [19, -4],
      ]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(11, 14.5, 11), stoneMat);
        tower.position.set(tx, 7.25, tz);
        tower.castShadow = !isSoftwareGl;
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, 4.2), warmGlowMat);
        beacon.position.set(tx, 15.2, tz);
        g.add(tower, beacon);
      }
    } else if (place.id === 'earth_goldengate') {
      // Golden Gate Bridge (Twin International-Orange Art Deco Towers + Road Deck + Catenary Suspension Cables)
      const deck = new THREE.Mesh(new THREE.BoxGeometry(184, 1.8, 16), darkSlateMat);
      deck.position.y = 14.5;
      deck.castShadow = !isSoftwareGl;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(184, 0.15, 0.6), goldTrimMat);
      stripe.position.y = 15.48;
      g.add(deck, stripe);

      for (const tx of [-54, 54]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 22), stoneMat);
        pier.position.set(tx, 3, 0);
        const legL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 54, 3.2), bridgeOrangeMat);
        legL.position.set(tx, 27, -8.5);
        legL.castShadow = !isSoftwareGl;
        const legR = legL.clone();
        legR.position.z = 8.5;
        g.add(pier, legL, legR);

        for (const cy of [26, 39, 51]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 17), bridgeOrangeMat);
          strut.position.set(tx, cy, 0);
          g.add(strut);
        }
      }

      // Main catenary cables & vertical suspender hangers
      for (const sideZ of [-8.5, 8.5]) {
        for (let seg = -72; seg < 72; seg += 12) {
          const x0 = seg;
          const x1 = seg + 12;
          const catY = (x: number) => {
            if (Math.abs(x) <= 54) {
              const u = x / 54;
              return 21 + u * u * 31;
            }
            const u = (84 - Math.abs(x)) / 30;
            return 16 + Math.max(0, u) * 36;
          };
          const y0 = catY(x0);
          const y1 = catY(x1);
          const len = Math.hypot(x1 - x0, y1 - y0);
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, len, 6), bridgeOrangeMat);
          cable.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, sideZ);
          cable.rotation.z = Math.atan2(y1 - y0, x1 - x0) - Math.PI * 0.5;
          g.add(cable);

          const hH = Math.max(1, y0 - 15.2);
          const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, hH, 5), bronzeMat);
          hanger.position.set(x0, 15.2 + hH * 0.5, sideZ);
          g.add(hanger);
        }
      }
    }

    root.add(g);
  }

  scene.add(root);
  return root;
}

