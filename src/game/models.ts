import * as THREE from 'three';
import { VEHICLE_SPECS } from './constants';
import type { BuildingBox, PickupState, VehicleKind } from './types';
import type { ProceduralTexturePack } from './textures';

export interface VehicleVisual {
  group: THREE.Group;
  chassisGroup?: THREE.Group;
  bodyMesh: THREE.Mesh;
  steeringWheel: THREE.Mesh;
  wheelPivots: THREE.Group[];
  wheelMeshes: THREE.Mesh[];
  sirenRed: THREE.Mesh | null;
  sirenBlue: THREE.Mesh | null;
  taillightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  headlightBeamMat?: THREE.MeshBasicMaterial;
  bodyMat: THREE.MeshPhysicalMaterial;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Group;
  rotorBlurMat?: THREE.MeshBasicMaterial;
  tailStrobeMat?: THREE.MeshStandardMaterial;
  afterburnerMeshes?: THREE.Mesh[];
  contactShadow?: THREE.Mesh;
}

export interface CharacterVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  weaponGroup: THREE.Group;
  muzzleFlash: THREE.Group;
  pistolMesh: THREE.Group;
  smgMesh: THREE.Group;
  rpgMesh: THREE.Group;
  telegraphRing: THREE.Mesh;
  torsoMat: THREE.MeshStandardMaterial;
}

const sharedGeo = {
  wheelTire: new THREE.CylinderGeometry(0.36, 0.36, 0.25, 20),
  wheelRim: new THREE.CylinderGeometry(0.23, 0.23, 0.26, 14),
  wheelHub: new THREE.CylinderGeometry(0.08, 0.08, 0.27, 10),
  shadowPlane: new THREE.PlaneGeometry(1, 1),
  upperArmCapsule: new THREE.CapsuleGeometry(0.066, 0.16, 6, 10),
  forearmCapsule: new THREE.CapsuleGeometry(0.056, 0.17, 6, 10),
  handSphere: new THREE.SphereGeometry(0.064, 10, 8),
  thighCapsule: new THREE.CapsuleGeometry(0.088, 0.22, 6, 10),
  shinCapsule: new THREE.CapsuleGeometry(0.075, 0.24, 6, 10),
  shoeBox: new THREE.CapsuleGeometry(0.076, 0.12, 6, 8),
};
sharedGeo.wheelTire.rotateZ(Math.PI * 0.5);
sharedGeo.wheelRim.rotateZ(Math.PI * 0.5);
sharedGeo.wheelHub.rotateZ(Math.PI * 0.5);
sharedGeo.shadowPlane.rotateX(-Math.PI * 0.5);
sharedGeo.shoeBox.rotateX(Math.PI * 0.5);

function buildCarExtrudedBody(kind: VehicleKind, halfW: number, halfL: number): THREE.BufferGeometry {
  // Profile in (z, y) plane, later rotated so Z is forward (+Z) and X is width
  const shape = new THREE.Shape();
  const isSuv = kind === 'suv' || kind === 'ev_suv' || kind === 'armored';
  const isSports = kind === 'sports' || kind === 'super' || kind === 'ev_super';
  const isSuper = kind === 'super' || kind === 'ev_super';
  const isOffroad = kind === 'offroad';

  const zRear = -halfL;
  const zFront = halfL;
  const yBase = isOffroad ? 0.46 : 0.28;
  const yBelt = isOffroad ? 1.14 : isSuv ? 1.02 : isSuper ? 0.78 : isSports ? 0.84 : 0.92;
  const yHood = isOffroad ? 1.12 : isSuv ? 0.96 : isSuper ? 0.66 : isSports ? 0.74 : 0.84;
  const yRoof = isOffroad ? 1.78 : isSuv ? 1.62 : isSuper ? 1.15 : isSports ? 1.24 : 1.38;

  shape.moveTo(zRear, yBase + 0.08);
  shape.lineTo(zRear + 0.08, yBelt); // rear bumper -> trunk edge
  if (isOffroad) {
    shape.lineTo(zRear + 0.14, yBelt + 0.02); // open pickup bed rim
    shape.lineTo(-halfL * 0.12, yBelt + 0.02);
    shape.lineTo(-halfL * 0.12, yRoof); // crew cab rear wall
    shape.lineTo(halfL * 0.26, yRoof); // crew cab roof
  } else if (isSuv) {
    shape.lineTo(zRear + 0.38, yRoof - 0.04); // angled tailgate
    shape.lineTo(halfL * 0.16, yRoof); // long SUV roof
  } else if (isSports) {
    shape.lineTo(zRear + 0.52, yBelt + 0.04); // rear deck
    shape.lineTo(-halfL * 0.22, yRoof); // fastback slope
    shape.lineTo(halfL * 0.06, yRoof); // short coupe roof
  } else {
    shape.lineTo(zRear + 0.58, yBelt + 0.02); // sedan trunk
    shape.lineTo(-halfL * 0.32, yRoof); // C-pillar
    shape.lineTo(halfL * 0.12, yRoof); // roof
  }
  shape.lineTo(halfL * 0.44, yHood + 0.04); // windshield A-pillar
  shape.lineTo(zFront - 0.12, yHood - 0.08); // sloped hood
  shape.lineTo(zFront, yBase + 0.14); // front bumper nose
  shape.lineTo(zFront - 0.08, yBase);
  shape.lineTo(zRear + 0.08, yBase);
  shape.closePath();

  const extrudeWidth = halfW * 1.88;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeWidth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -extrudeWidth * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function buildCabinGlassGeo(
  kind: VehicleKind,
  halfW: number,
  halfL: number,
  widthScale: number,
  zInset: number,
  yPad = 0
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const isSuv = kind === 'suv' || kind === 'ev_suv' || kind === 'armored';
  const isSports = kind === 'sports' || kind === 'super' || kind === 'ev_super';
  const isSuper = kind === 'super' || kind === 'ev_super';
  const isOffroad = kind === 'offroad';

  const yBelt = (isOffroad ? 1.14 : isSuv ? 1.02 : isSuper ? 0.78 : isSports ? 0.84 : 0.92) + 0.04;
  const yHood = (isOffroad ? 1.12 : isSuv ? 0.96 : isSuper ? 0.66 : isSports ? 0.74 : 0.84) + 0.07;
  const yRoof = (isOffroad ? 1.78 : isSuv ? 1.62 : isSuper ? 1.15 : isSports ? 1.24 : 1.38) - 0.04 + yPad;

  const zRearWin = isOffroad ? -halfL * 0.14 : isSuv ? -halfL + 0.36 : isSports ? -halfL + 0.48 : -halfL + 0.54;
  const zRoofRear = isOffroad ? -halfL * 0.11 : isSuv ? -halfL + 0.44 : isSports ? -halfL * 0.22 : -halfL * 0.32;
  const zRoofFront = isOffroad ? halfL * 0.26 : isSuv ? halfL * 0.16 : isSports ? halfL * 0.06 : halfL * 0.12;
  const zFrontWin = halfL * 0.44;

  shape.moveTo(zRearWin + zInset, yBelt);
  shape.lineTo(zRoofRear + zInset, yRoof);
  shape.lineTo(zRoofFront - zInset, yRoof);
  shape.lineTo(zFrontWin - zInset, yHood);
  shape.closePath();

  const extrudeW = halfW * 2 * widthScale;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeW,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -extrudeW * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createSuperbikeVisual(
  primaryColor: number,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): VehicleVisual {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    roughness: 0.16,
    metalness: 0.55,
    clearcoat: isSoftwareGl ? 0.4 : 1.0,
    clearcoatRoughness: 0.07,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.7 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.16, metalness: 0.92 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88 });

  // Sculpted Fairing, Tank, Seat & Tail
  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 1.35), bodyMat);
  bodyMesh.position.set(0, 0.68, 0.12);
  bodyMesh.castShadow = !isSoftwareGl;
  const frontFairing = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 8), bodyMat);
  frontFairing.rotation.x = Math.PI * 0.42;
  frontFairing.position.set(0, 0.84, 0.72);
  const windscreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.24, 0.04),
    new THREE.MeshPhysicalMaterial({ color: 0x0f172a, transparent: true, opacity: 0.6, roughness: 0.1 })
  );
  windscreen.position.set(0, 1.06, 0.62);
  windscreen.rotation.x = -0.55;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.68), frameMat);
  seat.position.set(0, 0.82, -0.35);
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.46), frameMat);
  engineBlock.position.set(0, 0.48, 0.05);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.65, 10), chromeMat);
  exhaust.rotation.x = Math.PI * 0.46;
  exhaust.position.set(0.24, 0.44, -0.45);
  group.add(bodyMesh, frontFairing, windscreen, seat, engineBlock, exhaust);

  // Handlebars (acts as steeringWheel pivot)
  const steeringWheel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.05), frameMat);
  steeringWheel.position.set(0, 0.98, 0.48);
  group.add(steeringWheel);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef3c7,
    emissiveIntensity: 1.5,
  });
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.06), headlightMat);
  hl.position.set(0, 0.78, 0.95);
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.35,
  });
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.06), taillightMat);
  tl.position.set(0, 0.82, -0.78);
  group.add(hl, tl);

  const bikeTireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.18, 18);
  bikeTireGeo.rotateZ(Math.PI * 0.5);
  const bikeRimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.19, 12);
  bikeRimGeo.rotateZ(Math.PI * 0.5);

  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Mesh[] = [];
  [0.78, -0.74].forEach((wz) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.34, wz);
    const tire = new THREE.Mesh(bikeTireGeo, tireMat);
    const rim = new THREE.Mesh(bikeRimGeo, chromeMat);
    tire.add(rim);
    pivot.add(tire);
    group.add(pivot);
    wheelPivots.push(pivot);
    wheelMeshes.push(tire);
  });

  const shadow = new THREE.Mesh(
    sharedGeo.shadowPlane,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadow.scale.set(0.9, 2.2, 1);
  shadow.position.y = 0.022;
  group.add(shadow);

  return {
    group,
    bodyMesh,
    steeringWheel,
    wheelPivots,
    wheelMeshes,
    sirenRed: null,
    sirenBlue: null,
    taillightMat,
    headlightMat,
    bodyMat,
  };
}

export function createVehicleVisual(
  kind: VehicleKind,
  primaryColor: number,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): VehicleVisual {
  if (kind === 'bike') {
    return createSuperbikeVisual(primaryColor, textures, isSoftwareGl);
  }

  const spec = VEHICLE_SPECS[kind];

  // 1. Sculpted Extruded Beveled Body Silhouette
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: kind === 'police' ? 0x111827 : primaryColor,
    roughness: 0.18,
    metalness: 0.58,
    clearcoat: isSoftwareGl ? 0.35 : 1.0,
    clearcoatRoughness: 0.08,
  });

  if (spec.isHelicopter) {
    return createHelicopterVisual(kind, bodyMat, textures, isSoftwareGl);
  }
  if (spec.isAirplane) {
    return createAirplaneVisual(kind, bodyMat, textures, isSoftwareGl);
  }

  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);
  const w = spec.halfWidth * 2;
  const l = spec.halfLength * 2;

  const bodyGeo = buildCarExtrudedBody(kind, spec.halfWidth, spec.halfLength);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = true;
  chassisGroup.add(bodyMesh);

  // Police white doors & roof panel
  if (kind === 'police') {
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.2,
      metalness: 0.15,
      clearcoat: 0.85,
    });
    const doorBand = new THREE.Mesh(new THREE.BoxGeometry(w * 1.005, 0.48, l * 0.38), whiteMat);
    doorBand.position.set(0, 0.58, 0.02);
    chassisGroup.add(doorBand);

    const roofPatch = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.05, l * 0.34), whiteMat);
    roofPatch.position.set(0, 1.42, -0.18);
    chassisGroup.add(roofPatch);

    const pushBar = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.62, 0.32, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.7, roughness: 0.35 })
    );
    pushBar.position.set(0, 0.52, spec.halfLength + 0.08);
    chassisGroup.add(pushBar);
  }

  // 2. See-Through Tinted Cabin Windows, Interior Seats & B-Pillars
  const isSuv = kind === 'suv' || kind === 'ev_suv' || kind === 'armored';
  const isOffroad = kind === 'offroad';
  const isSports = kind === 'sports' || kind === 'super' || kind === 'ev_super';
  const isElectric = Boolean(spec.isElectric);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e1824,
    roughness: 0.05,
    metalness: 0.3,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    clearcoat: isSoftwareGl ? 0.45 : 1.0,
  });
  const sideGlass = new THREE.Mesh(
    buildCabinGlassGeo(kind, spec.halfWidth, spec.halfLength, 1.005, 0.18, 0),
    glassMat
  );
  sideGlass.renderOrder = 2;
  chassisGroup.add(sideGlass);
  const windGlass = new THREE.Mesh(
    buildCabinGlassGeo(kind, spec.halfWidth, spec.halfLength, 0.82, -0.055, 0.03),
    glassMat
  );
  windGlass.renderOrder = 2;
  chassisGroup.add(windGlass);

  const seatMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.82 });
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.08, l * 0.48), seatMat);
  cabinFloor.position.set(0, isOffroad ? 0.54 : 0.36, -0.08);
  chassisGroup.add(cabinFloor);
  [-0.36, 0.36].forEach((sx) => {
    const fSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.14), seatMat);
    fSeat.position.set(sx, isOffroad ? 1.08 : isSuv ? 0.92 : 0.74, 0.02);
    fSeat.rotation.x = -0.18;
    const fHead = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.1), seatMat);
    fHead.position.set(sx, isOffroad ? 1.4 : isSuv ? 1.24 : 1.04, -0.04);
    chassisGroup.add(fSeat, fHead);
  });
  if (!isOffroad) {
    const rearBench = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 0.48, 0.24), seatMat);
    rearBench.position.set(0, isSuv ? 0.88 : 0.72, -spec.halfLength * 0.36);
    chassisGroup.add(rearBench);
  } else {
    // Open pickup bed liner & steel rollbar
    const bedLiner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.08, l * 0.36), seatMat);
    bedLiner.position.set(0, 1.18, -spec.halfLength * 0.52);
    const rollBar = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.78, 0.56, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.6 })
    );
    rollBar.position.set(0, 1.48, -spec.halfLength * 0.18);
    chassisGroup.add(bedLiner, rollBar);
  }

  const bPillarMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.3, metalness: 0.45 });
  [-1, 1].forEach((side) => {
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.04, isSuv ? 0.56 : 0.44, 0.085), bPillarMat);
    bPillar.position.set(side * (spec.halfWidth - 0.07), isOffroad ? 1.44 : isSuv ? 1.3 : 1.08, -0.05);
    chassisGroup.add(bPillar);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.032, 0.15), bPillarMat);
    handle.position.set(side * (spec.halfWidth - 0.03), isOffroad ? 1.08 : isSuv ? 0.94 : 0.78, -0.05);
    chassisGroup.add(handle);
  });

  // Dark Interior Dashboard + Realistic Analog/GPS Cluster + Leather Steering Wheel
  const dashY = isOffroad ? 1.1 : isSuv ? 0.94 : 0.76;
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.78, 0.16, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.78 })
  );
  dash.position.set(0, dashY, spec.halfLength * 0.28);
  chassisGroup.add(dash);

  const gaugePod = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.12, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.55 })
  );
  gaugePod.position.set(-0.18, dashY + 0.09, spec.halfLength * 0.24);
  chassisGroup.add(gaugePod);

  const gaugeFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.1),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.cockpitDash,
      emissive: 0xffffff,
      emissiveMap: textures.cockpitDash,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  gaugeFace.position.set(-0.18, dashY + 0.09, spec.halfLength * 0.24 - 0.062);
  gaugeFace.rotation.y = Math.PI;
  chassisGroup.add(gaugeFace);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72 });
  const roofY = isOffroad ? 1.72 : isSuv ? 1.56 : kind === 'super' || kind === 'ev_super' ? 1.11 : isSports ? 1.18 : 1.32;
  [-1, 1].forEach((side) => {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.52, 0.055), pillarMat);
    aPillar.position.set(side * (spec.halfWidth - 0.14), (dashY + roofY) * 0.5 + 0.06, spec.halfLength * 0.21);
    aPillar.rotation.x = 0.68;
    chassisGroup.add(aPillar);
  });

  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.06, 0.12), pillarMat);
  roofHeader.position.set(0, roofY - 0.01, spec.halfLength * 0.1);
  chassisGroup.add(roofHeader);

  const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.02), pillarMat);
  mirrorStalk.position.set(0, roofY - 0.05, spec.halfLength * 0.1);
  chassisGroup.add(mirrorStalk);

  const rearViewMirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.048, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.65 })
  );
  rearViewMirror.position.set(0, roofY - 0.08, spec.halfLength * 0.1);
  chassisGroup.add(rearViewMirror);

  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.125, 0.017, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.55, metalness: 0.35 })
  );
  steeringWheel.position.set(-0.34, dashY + 0.09, spec.halfLength * 0.17);
  steeringWheel.rotation.x = -0.38;
  chassisGroup.add(steeringWheel);

  const racingMarker = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.038, 0.038),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  racingMarker.position.set(0, 0.125, 0);
  steeringWheel.add(racingMarker);

  const wheelHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.025, 12),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 })
  );
  wheelHub.rotation.x = Math.PI * 0.5;
  steeringWheel.add(wheelHub);

  const wheelSpoke = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.022, 0.015),
    new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.35, metalness: 0.65 })
  );
  steeringWheel.add(wheelSpoke);

  // 3. Grille (or sealed EV aero nose), Side Mirrors, LED Headlights, Tail-bar & Exhausts
  if (isElectric) {
    const evLightBar = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.78, 0.06, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.7,
        roughness: 0.1,
      })
    );
    evLightBar.position.set(0, isSuv ? 0.76 : 0.56, spec.halfLength + 0.035);
    const evRearStrip = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.8, 0.055, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.4 })
    );
    evRearStrip.position.set(0, isSuv ? 0.84 : 0.72, -spec.halfLength - 0.025);
    chassisGroup.add(evLightBar, evRearStrip);
  } else {
    const grilleMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.6 });
    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 0.2, 0.08), grilleMat);
    frontGrille.position.set(0, isOffroad ? 0.72 : 0.5, spec.halfLength + 0.03);
    chassisGroup.add(frontGrille);
  }

  const mirrorGeo = new THREE.BoxGeometry(0.16, 0.09, 0.12);
  [-1, 1].forEach((side) => {
    const mirror = new THREE.Mesh(mirrorGeo, bodyMat);
    mirror.position.set(side * (spec.halfWidth + 0.04), isOffroad ? 1.24 : isSuv ? 1.08 : 0.92, spec.halfLength * 0.18);
    chassisGroup.add(mirror);
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: isElectric ? 0xe0f2fe : 0xfef3c7,
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });
  const headlightBeamMat = new THREE.MeshBasicMaterial({
    color: isElectric ? 0xe0f2fe : 0xfef9c3,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  [-1, 1].forEach((side) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.08), headlightMat);
    hl.position.set(side * (w * 0.33), isOffroad ? 0.82 : 0.62, spec.halfLength + 0.02);
    chassisGroup.add(hl);

    // Low-cost projected ground light cone
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 7.2, 10, 1, true), headlightBeamMat);
    cone.rotation.x = Math.PI * 0.5;
    cone.position.set(side * (w * 0.33), 0.36, spec.halfLength + 3.6);
    chassisGroup.add(cone);
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  [-1, 1].forEach((side) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), taillightMat);
    tl.position.set(side * (w * 0.31), isOffroad ? 0.92 : isSuv ? 0.8 : 0.72, -spec.halfLength - 0.02);
    chassisGroup.add(tl);

    if (!isElectric) {
      const ex = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 })
      );
      ex.rotation.x = Math.PI * 0.5;
      ex.position.set(side * (w * 0.26), isOffroad ? 0.42 : 0.27, -spec.halfLength - 0.04);
      chassisGroup.add(ex);
    }
  });

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.16, 0.04),
    new THREE.MeshStandardMaterial({ color: isElectric ? 0xdbeafe : 0xfef9c3, roughness: 0.4 })
  );
  plate.position.set(0, isOffroad ? 0.68 : 0.52, -spec.halfLength - 0.02);
  chassisGroup.add(plate);

  // Subtle front splitter lip & rear diffuser bar for crisp street silhouette
  const aeroMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.4, metalness: 0.45 });
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.06, 0.14), aeroMat);
  frontLip.position.set(0, isOffroad ? 0.45 : 0.27, spec.halfLength + 0.03);
  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.08, 0.12), aeroMat);
  rearDiffuser.position.set(0, isOffroad ? 0.45 : 0.28, -spec.halfLength - 0.02);
  chassisGroup.add(frontLip, rearDiffuser);

  if (kind === 'sports' || kind === 'super' || kind === 'ev_super') {
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.9, 0.055, kind === 'super' || kind === 'ev_super' ? 0.3 : 0.24),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.5 })
    );
    wing.position.set(0, kind === 'super' || kind === 'ev_super' ? 0.98 : 1.0, -spec.halfLength + 0.16);
    chassisGroup.add(wing);
  }

  let sirenRed: THREE.Mesh | null = null;
  let sirenBlue: THREE.Mesh | null = null;
  if (kind === 'police' || kind === 'armored') {
    const barBase = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.58, 0.07, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35 })
    );
    barBase.position.set(0, isSuv ? 1.7 : 1.47, -0.1);
    chassisGroup.add(barBase);

    sirenRed = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.24, 0.09, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.25 })
    );
    sirenRed.position.set(-w * 0.16, barBase.position.y + 0.04, barBase.position.z);
    chassisGroup.add(sirenRed);

    sirenBlue = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.24, 0.09, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0.25 })
    );
    sirenBlue.position.set(w * 0.16, barBase.position.y + 0.04, barBase.position.z);
    chassisGroup.add(sirenBlue);
  }

  // 4. Four Sculpted Wheel Assemblies (Tire + 10-Spoke Luxury Alloy Rim + Brake Rotor & Caliper)
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.16, metalness: 0.94 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.45, metalness: 0.75 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.4 });
  const spokeGeo = new THREE.BoxGeometry(0.265, 0.022, 0.43);
  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Mesh[] = [];
  const wheelScale = isOffroad ? 1.24 : 1.0;
  const wheelY = isOffroad ? 0.45 : 0.36;
  const wheelOffsets: Array<[number, number]> = [
    [-w * 0.46, l * 0.31],
    [w * 0.46, l * 0.31],
    [-w * 0.46, -l * 0.31],
    [w * 0.46, -l * 0.31],
  ];

  wheelOffsets.forEach(([wx, wz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelY, wz);
    pivot.scale.setScalar(wheelScale);
    const tireMesh = new THREE.Mesh(sharedGeo.wheelTire, tireMat);
    tireMesh.castShadow = !isSoftwareGl;
    const rotor = new THREE.Mesh(sharedGeo.wheelRim, rotorMat);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.022, 8, 22), rimMat);
    rimRing.rotation.y = Math.PI * 0.5;
    rimRing.position.x = wx < 0 ? -0.12 : 0.12;
    const hub = new THREE.Mesh(sharedGeo.wheelHub, rimMat);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (s / 5) * Math.PI;
      tireMesh.add(spoke);
    }
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.1), caliperMat);
    caliper.position.set(wx < 0 ? 0.05 : -0.05, 0.08, -0.08);
    tireMesh.add(rotor, rimRing, hub);
    pivot.add(tireMesh, caliper);
    group.add(pivot);
    wheelPivots.push(pivot);
    wheelMeshes.push(tireMesh);
  });

  // 5. Soft Grounded Contact Shadow
  const shadow = new THREE.Mesh(
    sharedGeo.shadowPlane,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );
  shadow.scale.set(w * 1.4, l * 1.24, 1);
  shadow.position.y = 0.022;
  group.add(shadow);

  return {
    group,
    chassisGroup,
    bodyMesh,
    steeringWheel,
    wheelPivots,
    wheelMeshes,
    sirenRed,
    sirenBlue,
    taillightMat,
    headlightMat,
    headlightBeamMat,
    bodyMat,
    contactShadow: shadow,
  };
}

function createHelicopterVisual(
  kind: VehicleKind,
  bodyMat: THREE.MeshPhysicalMaterial,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): VehicleVisual {
  const isExec = kind === 'heli_exec';
  const isEv = kind === 'heli_ev';
  const group = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isEv ? 0x06b6d4 : isExec ? 0xf59e0b : 0x38bdf8,
    emissive: isEv ? 0x0891b2 : 0x000000,
    emissiveIntensity: isEv ? 0.45 : 0,
    roughness: 0.28,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    roughness: 0.05,
    metalness: 0.12,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 1.8,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.6,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.8,
  });

  // Main Cabin Fuselage (teardrop cockpit & engine cowling)
  const hullGeo = new THREE.BoxGeometry(1.92, 1.55, 4.1);
  const bodyMesh = new THREE.Mesh(hullGeo, bodyMat);
  bodyMesh.position.set(0, 1.38, 0.35);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = !isSoftwareGl;
  group.add(bodyMesh);

  // Aerodynamic nose cone + wraparound panoramic glass canopy
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.96, 16, 12), bodyMat);
  nose.scale.set(0.98, 0.78, 1.35);
  nose.position.set(0, 1.25, 2.25);
  nose.castShadow = !isSoftwareGl;
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), glassMat);
  canopy.scale.set(0.96, 0.76, 1.32);
  canopy.position.set(0, 1.52, 2.05);
  const accentStripe = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 4.3), accentMat);
  accentStripe.position.set(0, 1.02, 0.35);
  group.add(nose, canopy, accentStripe);

  // Upper twin-turbine cowling & exhaust nacelles (or silent EV battery bank + teal eVTOL outriggers)
  const enginePod = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.68, 2.55), darkMetal);
  enginePod.position.set(0, 2.38, -0.1);
  enginePod.castShadow = !isSoftwareGl;
  group.add(enginePod);
  if (isEv) {
    const battGlow = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, 0.16, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.4 })
    );
    battGlow.position.set(0, 2.28, -0.1);
    group.add(battGlow);
    for (const side of [-1.45, 1.45]) {
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.24), darkMetal);
      boom.position.set(side * 0.72, 1.85, 0.3);
      const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 8, 16), accentMat);
      shroud.rotation.x = Math.PI * 0.5;
      shroud.position.set(side * 1.15, 1.85, 0.3);
      group.add(boom, shroud);
    }
  } else {
    for (const side of [-0.42, 0.42]) {
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.55, 10), darkMetal);
      exhaust.rotation.x = Math.PI * 0.5;
      exhaust.position.set(side, 2.35, -1.42);
      group.add(exhaust);
    }
  }

  // Cockpit cyclic stick (mapped to steeringWheel field so steering tilts stick)
  const steeringWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), darkMetal);
  steeringWheel.position.set(0, 1.15, 2.1);
  group.add(steeringWheel);

  // Tapered Tail Boom + Horizontal & Vertical Stabilizers
  const boomGeo = new THREE.CylinderGeometry(0.16, 0.36, 4.5, 12);
  boomGeo.rotateX(Math.PI * 0.5);
  const tailBoom = new THREE.Mesh(boomGeo, bodyMat);
  tailBoom.position.set(0, 1.72, -3.55);
  tailBoom.castShadow = !isSoftwareGl;
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.75), accentMat);
  tailFin.position.set(0, 2.15, -5.65);
  tailFin.rotation.x = 0.25;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.42), darkMetal);
  hStab.position.set(0, 1.72, -4.95);
  group.add(tailBoom, tailFin, hStab);

  // Twin Tubular Landing Skids + Angled Struts
  for (const side of [-1.08, 1.08]) {
    const skidGeo = new THREE.CylinderGeometry(0.06, 0.06, 4.4, 8);
    skidGeo.rotateX(Math.PI * 0.5);
    const skid = new THREE.Mesh(skidGeo, darkMetal);
    skid.position.set(side, 0.12, 0.45);
    const tipGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.45, 8);
    const tip = new THREE.Mesh(tipGeo, darkMetal);
    tip.rotation.x = 0.75;
    tip.position.set(side, 0.25, 2.72);
    group.add(skid, tip);

    for (const sz of [-0.75, 1.45]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8), darkMetal);
      strut.position.set(side * 0.85, 0.42, sz);
      strut.rotation.z = side * 0.35;
      group.add(strut);
    }
  }

  // Searchlight & Nav Strobes
  const noseLamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), headlightMat);
  noseLamp.position.set(0, 0.78, 3.25);
  const tailStrobeMat = new THREE.MeshStandardMaterial({
    color: 0xff3b3b,
    emissive: 0xef4444,
    emissiveIntensity: 1.6,
  });
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), tailStrobeMat);
  tailBeacon.position.set(0, 2.86, -5.78);
  group.add(noseLamp, tailBeacon);

  // Spinning Main Rotor Assembly (6 quiet carbon blades on EV heli, 4 on exec, 2 on standard)
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.86, 0.25);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.36, 10), darkMetal);
  const rotorHub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 12), darkMetal);
  rotorHub.position.y = 0.16;
  mainRotor.add(mast, rotorHub);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 });
  const bladeCount = isEv ? 6 : isExec ? 4 : 2;
  for (let b = 0; b < bladeCount; b++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.y = (b * Math.PI * 2) / bladeCount;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, isEv ? 3.85 : 4.35), bladeMat);
    blade.position.set(0, 0.18, isEv ? 1.98 : 2.22);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.038, 0.32), accentMat);
    tip.position.set(0, 0.18, isEv ? 3.76 : 4.24);
    bladePivot.add(blade, tip);
    mainRotor.add(bladePivot);
  }
  const rotorBlurMat = new THREE.MeshBasicMaterial({
    color: isEv ? 0x67e8f9 : 0xcbd5e1,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rotorDisc = new THREE.Mesh(new THREE.RingGeometry(0.45, isEv ? 3.85 : 4.35, 28), rotorBlurMat);
  rotorDisc.rotation.x = -Math.PI * 0.5;
  rotorDisc.position.y = 0.185;
  mainRotor.add(rotorDisc);
  group.add(mainRotor);

  // Spinning Side Tail Rotor Assembly
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.18, 2.15, -5.7);
  const tHub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 8), darkMetal);
  tHub.rotation.z = Math.PI * 0.5;
  tailRotor.add(tHub);
  for (let b = 0; b < 2; b++) {
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.32, 0.13), accentMat);
    tb.rotation.x = b * Math.PI * 0.5;
    tailRotor.add(tb);
  }
  group.add(tailRotor);

  // Soft Ground Contact Shadow
  const contactShadow = new THREE.Mesh(
    sharedGeo.shadowPlane,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  contactShadow.scale.set(4.6, 8.2, 1);
  contactShadow.position.y = 0.03;
  group.add(contactShadow);

  return {
    group,
    bodyMesh,
    steeringWheel,
    wheelPivots: [],
    wheelMeshes: [],
    sirenRed: null,
    sirenBlue: null,
    taillightMat,
    headlightMat,
    bodyMat,
    mainRotor,
    tailRotor,
    rotorBlurMat,
    tailStrobeMat,
    contactShadow,
  };
}

function createAirplaneVisual(
  kind: VehicleKind,
  bodyMat: THREE.MeshPhysicalMaterial,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): VehicleVisual {
  // IMPORTANT: Nose points along +Z so forwardFromYaw(yaw) = { sin(yaw), cos(yaw) } aligns 1:1
  const isJet = kind === 'plane_jet';
  const isFighter = kind === 'plane_fighter';
  const group = new THREE.Group();

  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isFighter ? 0xef4444 : isJet ? 0x0284c7 : 0xf59e0b,
    roughness: 0.25,
    metalness: 0.5,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1628,
    roughness: 0.05,
    metalness: 0.15,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.84,
    envMapIntensity: 1.8,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.8,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 2.0,
  });

  const fuseLen = isJet ? 12.2 : isFighter ? 9.8 : 6.6;
  const fuseRad = isJet ? 1.05 : isFighter ? 0.72 : 0.68;
  const wingSpan = isJet ? 13.8 : isFighter ? 9.6 : 9.4;

  // Cylindrical / aerodynamic fuselage along Z
  const hullGeo = new THREE.CylinderGeometry(fuseRad * 0.88, fuseRad, fuseLen, 16);
  hullGeo.rotateX(Math.PI * 0.5);
  const bodyMesh = new THREE.Mesh(hullGeo, bodyMat);
  bodyMesh.position.set(0, 1.55, 0);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = !isSoftwareGl;
  group.add(bodyMesh);

  // Nose cone (+Z) & Cockpit canopy
  const noseGeo = new THREE.ConeGeometry(fuseRad * 0.88, isFighter ? 3.2 : 2.1, 16);
  noseGeo.rotateX(Math.PI * 0.5);
  const noseMesh = new THREE.Mesh(noseGeo, bodyMat);
  noseMesh.position.set(0, 1.55, fuseLen * 0.5 + (isFighter ? 1.6 : 1.05));
  group.add(noseMesh);

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(fuseRad * 0.78, 14, 10),
    glassMat
  );
  canopy.scale.set(0.85, 0.75, isFighter ? 2.4 : 1.7);
  canopy.position.set(0, 1.55 + fuseRad * 0.62, isJet ? fuseLen * 0.34 : fuseLen * 0.2);
  group.add(canopy);

  // Swept Main Wings (±X)
  const wing = new THREE.Mesh(
    new THREE.BoxGeometry(wingSpan, 0.14, isJet ? 2.3 : isFighter ? 2.8 : 1.55),
    bodyMat
  );
  wing.position.set(0, isJet ? 1.25 : isFighter ? 1.48 : 2.15, isJet ? 0.2 : -0.2);
  wing.castShadow = !isSoftwareGl;
  group.add(wing);

  // Wingtip Strobe Nav Lights (Red left / Green right)
  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), taillightMat);
  portLight.position.set(-wingSpan * 0.5, wing.position.y, wing.position.z);
  const stbdLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.8 })
  );
  stbdLight.position.set(wingSpan * 0.5, wing.position.y, wing.position.z);
  group.add(portLight, stbdLight);

  // Tailcone, Horizontal & Vertical Stabilizers (-Z)
  const tailZ = -fuseLen * 0.5;
  const vFin = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, isJet ? 2.8 : isFighter ? 2.2 : 1.6, 1.7),
    accentMat
  );
  vFin.position.set(0, 1.55 + (isJet ? 1.4 : 1.0), tailZ + 0.6);
  vFin.rotation.x = -0.25;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(wingSpan * 0.42, 0.1, 1.15), bodyMat);
  hStab.position.set(0, isJet ? 3.1 : 1.65, tailZ + 0.45);
  group.add(vFin, hStab);

  // Engines: Jet turbofans or fighter twin afterburners
  const afterburnerMeshes: THREE.Mesh[] = [];
  if (isJet || isFighter) {
    const offsets = isJet ? [-2.1, 2.1] : [-0.45, 0.45];
    for (const ex of offsets) {
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(isJet ? 0.42 : 0.34, isJet ? 0.38 : 0.32, 2.2, 12),
        darkMetal
      );
      pod.rotation.x = Math.PI * 0.5;
      pod.position.set(ex, isJet ? 1.85 : 1.52, isJet ? -2.8 : tailZ - 0.1);
      const glow = new THREE.Mesh(
        new THREE.CircleGeometry(isJet ? 0.3 : 0.27, 10),
        new THREE.MeshStandardMaterial({
          color: isFighter ? 0x38bdf8 : 0xf97316,
          emissive: isFighter ? 0x0ea5e9 : 0xea580c,
          emissiveIntensity: 2.0,
        })
      );
      glow.rotation.y = Math.PI;
      glow.position.set(ex, pod.position.y, pod.position.z - 1.12);

      const plumeGeo = new THREE.ConeGeometry(isFighter ? 0.28 : 0.24, isFighter ? 2.4 : 1.6, 10);
      plumeGeo.rotateX(-Math.PI * 0.5);
      plumeGeo.translate(0, 0, isFighter ? -1.2 : -0.8);
      const plume = new THREE.Mesh(
        plumeGeo,
        new THREE.MeshBasicMaterial({
          color: isFighter ? 0x38bdf8 : 0xfb923c,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      plume.position.set(ex, pod.position.y, pod.position.z - 1.12);
      plume.scale.set(0.5, 0.5, 0.15);
      afterburnerMeshes.push(plume);
      group.add(pod, glow, plume);
    }
  }

  // Spinning Nose Propeller for Bush Plane (and nose spinner for jets)
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.55, fuseLen * 0.5 + (isFighter ? 3.25 : 2.15));
  if (!isJet && !isFighter) {
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 10), darkMetal);
    spinner.rotation.x = Math.PI * 0.5;
    mainRotor.add(spinner);
    for (let b = 0; b < 2; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.15, 0.04), darkMetal);
      blade.rotation.z = b * Math.PI * 0.5;
      mainRotor.add(blade);
    }
  }
  group.add(mainRotor);

  // Tricycle Landing Gear (Wheels)
  const wheelMeshes: THREE.Mesh[] = [];
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 });
  const gearPositions: Array<[number, number]> = [
    [0, fuseLen * 0.36],
    [-1.45, -0.35],
    [1.45, -0.35],
  ];
  for (const [gx, gz] of gearPositions) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8), darkMetal);
    strut.position.set(gx, 0.72, gz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12), tireMat);
    tire.rotation.z = Math.PI * 0.5;
    tire.position.set(gx, 0.28, gz);
    group.add(strut, tire);
    wheelMeshes.push(tire);
  }

  // Cockpit stick & taxi headlight
  const steeringWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), darkMetal);
  steeringWheel.position.set(0, 1.45, fuseLen * 0.22);
  const taxiLamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), headlightMat);
  taxiLamp.position.set(0, 0.75, fuseLen * 0.42);
  group.add(steeringWheel, taxiLamp);

  const contactShadow = new THREE.Mesh(
    sharedGeo.shadowPlane,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  contactShadow.scale.set(wingSpan * 0.85, fuseLen * 1.1, 1);
  contactShadow.position.y = 0.03;
  group.add(contactShadow);

  return {
    group,
    bodyMesh,
    steeringWheel,
    wheelPivots: [],
    wheelMeshes,
    sirenRed: null,
    sirenBlue: null,
    taillightMat,
    headlightMat,
    bodyMat,
    mainRotor,
    afterburnerMeshes,
    contactShadow,
  };
}

export function createCharacterVisual(
  shirtColor: number,
  pantsColor: number,
  isPlayer: boolean,
  isPolice: boolean,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): CharacterVisual {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd69e6e, roughness: 0.6, metalness: 0.02 });
  const torsoMat = isPlayer
    ? new THREE.MeshStandardMaterial({
        color: shirtColor,
        map: textures.leatherJacket,
        roughness: 0.58,
        metalness: 0.08,
      })
    : new THREE.MeshStandardMaterial({
        color: shirtColor,
        roughness: isPolice ? 0.55 : 0.78,
        metalness: isPolice ? 0.12 : 0.03,
      });
  const pantsMat = isPlayer
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.denimJeans,
        roughness: 0.88,
        metalness: 0.02,
      })
    : new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: isPlayer ? 0x241914 : 0x18181b, roughness: 0.65 });

  // Sculpted Torso Jacket, Collar & Pelvis (with independent torsoPivot for spinal twist & recoil)
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.195, 12, 10), pantsMat);
  pelvis.scale.set(1.08, 0.76, 0.72);
  pelvis.position.y = 0.82;
  bodyGroup.add(pelvis);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.84;
  torsoPivot.rotation.order = 'YXZ';
  bodyGroup.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.19, 0.54, 14), torsoMat);
  torso.scale.set(1.12, 1.0, 0.68);
  torso.position.y = 0.28;
  torso.castShadow = !isSoftwareGl;
  torsoPivot.add(torso);

  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10), torsoMat);
  shoulders.scale.set(1.18, 0.45, 0.7);
  shoulders.position.y = 0.52;
  torsoPivot.add(shoulders);

  if (isPlayer) {
    // Tailored jacket collar & waist hem
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 16), torsoMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.59, 0.01);
    const jacketHem = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.205, 0.09, 14), torsoMat);
    jacketHem.scale.set(1.1, 1, 0.7);
    jacketHem.position.y = 0.03;
    torsoPivot.add(collar, jacketHem);
  }

  // Head Group (Neck + Sculpted Head + Natural Hair)
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.60;
  headGroup.rotation.order = 'YXZ';
  torsoPivot.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.12, 10), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), skinMat);
  head.scale.set(0.88, 1.08, 0.96);
  head.position.y = 0.2;
  head.castShadow = !isSoftwareGl;
  headGroup.add(head);

  const hairMat = new THREE.MeshStandardMaterial({
    color: isPolice ? 0x1e3a8a : isPlayer ? 0x171412 : 0x3b2314,
    roughness: 0.76,
  });
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hair.scale.set(0.91, 1.05, 1.02);
  hair.position.set(0, 0.22, -0.01);
  headGroup.add(hair);

  if (isPolice) {
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.03, 12, 1, false, -0.7, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.25 })
    );
    visor.position.set(0, 0.24, 0.06);
    headGroup.add(visor);
  }

  // Articulated 2-Bone Arms (Shoulder Pivot + Elbow Forearm Pivot + Hand)
  const makeArm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.28, 0.51, 0);
    pivot.rotation.order = 'YXZ';
    pivot.rotation.z = side * 0.11;

    const upperArm = new THREE.Mesh(sharedGeo.upperArmCapsule, torsoMat);
    upperArm.position.y = -0.11;
    upperArm.castShadow = !isSoftwareGl;

    const forearmPivot = new THREE.Group();
    forearmPivot.position.y = -0.23;
    forearmPivot.rotation.order = 'YXZ';

    const forearm = new THREE.Mesh(sharedGeo.forearmCapsule, torsoMat);
    forearm.position.y = -0.11;
    forearm.castShadow = !isSoftwareGl;

    const hand = new THREE.Mesh(sharedGeo.handSphere, skinMat);
    hand.position.y = -0.24;

    forearmPivot.add(forearm, hand);
    pivot.add(upperArm, forearmPivot);
    torsoPivot.add(pivot);
    return { pivot, forearmPivot };
  };
  const leftArmRig = makeArm(1);
  const rightArmRig = makeArm(-1);
  const leftArm = leftArmRig.pivot;
  const rightArm = rightArmRig.pivot;
  const leftForearm = leftArmRig.forearmPivot;
  const rightForearm = rightArmRig.forearmPivot;

  // Composite Real-Life 3D Firearms Suite (+Z = barrel forward, +Y = top sights, -Y = grip)
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.24, 0.03);
  weaponGroup.rotation.x = Math.PI * 0.5;
  rightForearm.add(weaponGroup);

  // Additive Muzzle Flash Starburst at barrel tip
  const muzzleFlash = new THREE.Group();
  muzzleFlash.position.set(0, 0.07, 0.36);
  muzzleFlash.visible = false;
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const flashCore = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), flashMat);
  const flashBladeA = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.08), flashMat);
  const flashBladeB = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.28), flashMat);
  const flashCone = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 6), flashMat);
  flashCone.rotation.x = Math.PI * 0.5;
  flashCone.position.z = 0.1;
  muzzleFlash.add(flashCore, flashBladeA, flashBladeB, flashCone);
  weaponGroup.add(muzzleFlash);

  const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, metalness: 0.84, roughness: 0.28 });
  const brushedSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.18 });
  const polymerMat = new THREE.MeshStandardMaterial({ color: 0x111317, metalness: 0.08, roughness: 0.82 });
  const boreMat = new THREE.MeshStandardMaterial({ color: 0x050507, metalness: 0.5, roughness: 0.6 });
  const tritiumGreenMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 1.8,
  });
  const opticLensMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.6,
    roughness: 0.12,
  });
  const rpgOliveMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, metalness: 0.42, roughness: 0.56 });
  const rpgWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, metalness: 0.08, roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.86, roughness: 0.24 });

  // 1. 9mm Tactical Pistol (two-tone slide, angled grip, trigger guard, barrel, tactical light & tritium sights)
  const pistolMesh = new THREE.Group();
  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.25), polymerMat);
  pFrame.position.set(0, 0.02, 0.09);
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.044, 0.27), brushedSteelMat);
  pSlide.position.set(0, 0.056, 0.095);
  pSlide.castShadow = !isSoftwareGl;
  const pEjectPort = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.018, 0.06), gunmetalMat);
  pEjectPort.position.set(0, 0.068, 0.09);
  const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.05, 10), gunmetalMat);
  pBarrel.rotation.x = Math.PI * 0.5;
  pBarrel.position.set(0, 0.054, 0.24);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.15, 0.068), polymerMat);
  pGrip.position.set(0, -0.055, -0.01);
  pGrip.rotation.x = 0.24;
  const pMagBase = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.02, 0.072), brushedSteelMat);
  pMagBase.position.set(0, -0.132, -0.028);
  pMagBase.rotation.x = 0.24;
  const pGuard = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.035, 0.065), polymerMat);
  pGuard.position.set(0, -0.008, 0.065);
  const pTacLight = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.085, 8), gunmetalMat);
  pTacLight.rotation.x = Math.PI * 0.5;
  pTacLight.position.set(0, -0.004, 0.165);
  const pFrontSight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.014), tritiumGreenMat);
  pFrontSight.position.set(0, 0.084, 0.215);
  const pRearSight = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.012, 0.016), gunmetalMat);
  pRearSight.position.set(0, 0.082, -0.02);
  pistolMesh.add(pFrame, pSlide, pEjectPort, pBarrel, pGrip, pMagBase, pGuard, pTacLight, pFrontSight, pRearSight);
  pistolMesh.scale.setScalar(1.22);
  weaponGroup.add(pistolMesh);

  // 2. Vinewood Micro SMG (receiver, suppressor, ventilated shroud, 30-rd curved mag, red-dot optic & wire stock)
  const smgMesh = new THREE.Group();
  const sUpper = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.072, 0.38), gunmetalMat);
  sUpper.position.set(0, 0.055, 0.14);
  sUpper.castShadow = !isSoftwareGl;
  const sLower = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.048, 0.30), polymerMat);
  sLower.position.set(0, 0.006, 0.12);
  const sShroud = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.18, 12), gunmetalMat);
  sShroud.rotation.x = Math.PI * 0.5;
  sShroud.position.set(0, 0.055, 0.39);
  const sSuppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 12), polymerMat);
  sSuppressor.rotation.x = Math.PI * 0.5;
  sSuppressor.position.set(0, 0.055, 0.56);
  const sBore = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 8), boreMat);
  sBore.rotation.x = Math.PI * 0.5;
  sBore.position.set(0, 0.055, 0.675);
  const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.15, 0.065), polymerMat);
  sGrip.position.set(0, -0.068, 0.01);
  sGrip.rotation.x = 0.22;
  const sForegrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.11, 8), polymerMat);
  sForegrip.position.set(0, -0.055, 0.28);
  const sMagUpper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.052), brushedSteelMat);
  sMagUpper.position.set(0, -0.095, 0.155);
  sMagUpper.rotation.x = -0.14;
  const sMagLower = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.12, 0.05), gunmetalMat);
  sMagLower.position.set(0, -0.20, 0.185);
  sMagLower.rotation.x = -0.32;
  const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.24), brushedSteelMat);
  sRail.position.set(0, 0.098, 0.13);
  const sOpticBody = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.046, 0.085), gunmetalMat);
  sOpticBody.position.set(0, 0.128, 0.12);
  const sOpticDot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.09), opticLensMat);
  sOpticDot.position.set(0, 0.13, 0.12);
  const sStockArm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.018, 0.20), brushedSteelMat);
  sStockArm.position.set(0, 0.052, -0.14);
  const sStockPad = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.12, 0.032), polymerMat);
  sStockPad.position.set(0, 0.015, -0.24);
  smgMesh.add(
    sUpper,
    sLower,
    sShroud,
    sSuppressor,
    sBore,
    sGrip,
    sForegrip,
    sMagUpper,
    sMagLower,
    sRail,
    sOpticBody,
    sOpticDot,
    sStockArm,
    sStockPad
  );
  smgMesh.scale.setScalar(1.18);
  weaponGroup.add(smgMesh);

  // 3. Heavy RPG-7 Launcher (launch tube, fiberglass heat-shields, venturi bell, PGO scope & loaded warhead)
  const rpgMesh = new THREE.Group();
  const rTube = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.96, 14), rpgOliveMat);
  rTube.rotation.x = Math.PI * 0.5;
  rTube.position.set(0, 0.08, 0.06);
  rTube.castShadow = !isSoftwareGl;
  const rShieldFront = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.24, 14), rpgWoodMat);
  rShieldFront.rotation.x = Math.PI * 0.5;
  rShieldFront.position.set(0, 0.08, 0.22);
  const rShieldMid = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.22, 14), rpgWoodMat);
  rShieldMid.rotation.x = Math.PI * 0.5;
  rShieldMid.position.set(0, 0.08, -0.06);
  const rVenturi = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.078, 0.18, 14), gunmetalMat);
  rVenturi.rotation.x = Math.PI * 0.5;
  rVenturi.position.set(0, 0.08, -0.49);
  const rMuzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.052, 0.05, 14), brushedSteelMat);
  rMuzzleRing.rotation.x = Math.PI * 0.5;
  rMuzzleRing.position.set(0, 0.08, 0.54);
  const rWarheadStem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.14, 12), rpgOliveMat);
  rWarheadStem.rotation.x = Math.PI * 0.5;
  rWarheadStem.position.set(0, 0.08, 0.62);
  const rWarheadCone = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.24, 14), rpgOliveMat);
  rWarheadCone.rotation.x = Math.PI * 0.5;
  rWarheadCone.position.set(0, 0.08, 0.78);
  const rWarheadBand = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.073, 0.025, 14), brassMat);
  rWarheadBand.rotation.x = Math.PI * 0.5;
  rWarheadBand.position.set(0, 0.08, 0.69);
  const rGrip1 = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.13, 0.055), polymerMat);
  rGrip1.position.set(0, -0.015, 0.22);
  rGrip1.rotation.x = 0.2;
  const rGrip2 = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.052), polymerMat);
  rGrip2.position.set(0, -0.015, 0.02);
  const rScope = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.14), gunmetalMat);
  rScope.position.set(-0.065, 0.13, 0.16);
  const rScopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.15, 10), opticLensMat);
  rScopeLens.rotation.x = Math.PI * 0.5;
  rScopeLens.position.set(-0.065, 0.14, 0.16);
  rpgMesh.add(
    rTube,
    rShieldFront,
    rShieldMid,
    rVenturi,
    rMuzzleRing,
    rWarheadStem,
    rWarheadCone,
    rWarheadBand,
    rGrip1,
    rGrip2,
    rScope,
    rScopeLens
  );
  rpgMesh.scale.setScalar(1.12);
  weaponGroup.add(rpgMesh);

  smgMesh.visible = false;
  rpgMesh.visible = false;

  // Articulated 2-Bone Legs (Hip Pivot + Knee Shin Pivot + Shoe)
  const makeLeg = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.125, 0.78, 0);

    const thigh = new THREE.Mesh(sharedGeo.thighCapsule, pantsMat);
    thigh.position.y = -0.17;
    thigh.castShadow = !isSoftwareGl;

    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.35;

    const shin = new THREE.Mesh(sharedGeo.shinCapsule, pantsMat);
    shin.position.y = -0.18;
    shin.castShadow = !isSoftwareGl;

    const shoe = new THREE.Mesh(sharedGeo.shoeBox, shoeMat);
    shoe.position.set(0, -0.36, 0.045);

    shinPivot.add(shin, shoe);
    pivot.add(thigh, shinPivot);
    bodyGroup.add(pivot);
    return { pivot, shinPivot };
  };
  const leftLegRig = makeLeg(-1);
  const rightLegRig = makeLeg(1);
  const leftLeg = leftLegRig.pivot;
  const rightLeg = rightLegRig.pivot;
  const leftShin = leftLegRig.shinPivot;
  const rightShin = rightLegRig.shinPivot;

  const telegraphRing = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.68, 20),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    })
  );
  telegraphRing.rotation.x = -Math.PI * 0.5;
  telegraphRing.position.y = 0.04;
  telegraphRing.visible = false;
  group.add(telegraphRing);

  const shadow = new THREE.Mesh(
    sharedGeo.shadowPlane,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  shadow.scale.set(0.95, 0.95, 1);
  shadow.position.y = 0.02;
  group.add(shadow);

  return {
    group,
    bodyGroup,
    torsoPivot,
    headGroup,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    weaponGroup,
    muzzleFlash,
    pistolMesh,
    smgMesh,
    rpgMesh,
    telegraphRing,
    torsoMat,
  };
}

export function createBuildingGroup(
  b: BuildingBox,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const cx = (b.minX + b.maxX) * 0.5;
  const cz = (b.minZ + b.maxZ) * 0.5;
  group.position.set(cx, 0, cz);

  const tex =
    b.style === 'skyscraper'
      ? textures.facadeSkyscraper
      : b.style === 'warehouse'
        ? textures.facadeWarehouse
        : textures.facadeMidrise;

  const mainMat = new THREE.MeshStandardMaterial({
    color: b.style === 'skyscraper' ? 0xffffff : b.color,
    map: tex,
    roughness: b.style === 'skyscraper' ? 0.2 : 0.78,
    metalness: b.style === 'skyscraper' ? 0.62 : 0.08,
  });

  // Granite / Limestone Street Plinth Kickplate + Ground-Floor Illuminated Storefront Lobby
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.14 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.42, d + 0.34), graniteMat);
  plinth.position.y = 0.21;
  plinth.receiveShadow = true;
  group.add(plinth);

  const lobbyH = b.style === 'villa' ? Math.min(3.2, b.height * 0.42) : Math.min(4.0, b.height * 0.3);
  const lobbyMat =
    b.style === 'warehouse'
      ? new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.55, metalness: 0.35 })
      : new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.facadeStorefront,
          roughness: 0.26,
          metalness: 0.3,
        });
  const lobbyMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, lobbyH, d + 0.18), lobbyMat);
  lobbyMesh.position.y = lobbyH * 0.5;
  lobbyMesh.receiveShadow = true;
  group.add(lobbyMesh);

  // Architectural Belt-Course Cornice & Canopy Over Lobby
  const corniceMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.52 });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.85, 0.3, d + 0.85), corniceMat);
  awning.position.y = lobbyH + 0.14;
  group.add(awning);

  const upperHeight = Math.max(2, b.height - lobbyH);
  const hMain = b.style === 'skyscraper' ? upperHeight * 0.8 : upperHeight;
  const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(w, hMain, d), mainMat);
  baseMesh.position.y = lobbyH + hMain * 0.5;
  baseMesh.castShadow = !isSoftwareGl;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  const pilasterMat = new THREE.MeshStandardMaterial({
    color: b.style === 'skyscraper' ? 0x1e293b : 0x9ca3af,
    roughness: b.style === 'skyscraper' ? 0.32 : 0.72,
    metalness: b.style === 'skyscraper' ? 0.72 : 0.12,
  });

  if (b.style === 'skyscraper') {
    // Structural vertical corner mullions & center architectural fins
    const mullionGeo = new THREE.BoxGeometry(0.46, hMain, 0.46);
    [
      [-w * 0.5, -d * 0.5],
      [w * 0.5, -d * 0.5],
      [-w * 0.5, d * 0.5],
      [w * 0.5, d * 0.5],
    ].forEach(([mx, mz]) => {
      const m = new THREE.Mesh(mullionGeo, pilasterMat);
      m.position.set(mx, lobbyH + hMain * 0.5, mz);
      group.add(m);
    });

    // Mid-tower mechanical floor louver belt
    if (hMain > 14) {
      const mechBelt = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.22, 0.72, d + 0.22),
        graniteMat
      );
      mechBelt.position.y = lobbyH + hMain * 0.52;
      group.add(mechBelt);
    }

    const crownH = upperHeight * 0.2;
    const upperMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, crownH, d * 0.76), mainMat);
    upperMesh.position.y = lobbyH + hMain + crownH * 0.5;
    upperMesh.castShadow = !isSoftwareGl;
    group.add(upperMesh);

    const roofTrim = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.8, 0.55, d * 0.8),
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: b.accentColor,
        emissiveIntensity: 0.28,
        roughness: 0.4,
        metalness: 0.6,
      })
    );
    roofTrim.position.y = b.height + 0.25;
    group.add(roofTrim);

    if (b.hasHelipad) {
      const padRadius = Math.min(w, d) * 0.32;
      const padDeck = new THREE.Mesh(
        new THREE.BoxGeometry(padRadius * 2.1, 0.36, padRadius * 2.1),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
      );
      padDeck.position.y = b.height + 0.52;
      group.add(padDeck);
    } else if (b.height >= 28) {
      // Architectural Elevator Penthouse & Communication Mast on non-helipad towers
      const pent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 2.2, d * 0.32), graniteMat);
      pent.position.y = b.height + 1.3;
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.22, 5.5, 6),
        pilasterMat
      );
      spire.position.y = b.height + 4.8;
      group.add(pent, spire);
    }
  } else if (b.style === 'warehouse') {
    // Corrugated steel roof parapet, roll-up freight bay doors & exhaust vents
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.32, 0.42, d + 0.32),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.35 })
    );
    parapet.position.y = b.height + 0.21;
    group.add(parapet);

    const shutterMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.45 });
    const bayCount = w >= 14 ? 2 : 1;
    for (let i = 0; i < bayCount; i++) {
      const ox = bayCount === 2 ? (i === 0 ? -w * 0.24 : w * 0.24) : 0;
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.9, 0.16), shutterMat);
      shutter.position.set(ox, 1.45, d * 0.5 + 0.08);
      const dockBumper = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.22, 0.24),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
      );
      dockBumper.position.set(ox, 0.18, d * 0.5 + 0.12);
      group.add(shutter, dockBumper);
    }
    if (!b.hasHelipad) {
      for (const vx of [-w * 0.22, w * 0.22]) {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.85, 8), shutterMat);
        vent.position.set(vx, b.height + 0.65, 0);
        group.add(vent);
      }
    }
  } else if (b.style === 'villa') {
    // Real-life California villa hipped terracotta/slate roof & chimney
    const roofH = Math.min(2.4, Math.min(w, d) * 0.22);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.hypot(w, d) * 0.54, roofH, 4),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.78 })
    );
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = b.height + roofH * 0.5;
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, roofH + 1.1, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88 })
    );
    chimney.position.set(w * 0.26, b.height + roofH * 0.45, -d * 0.22);
    group.add(roof, chimney);
  } else {
    // Midrise: Stone Corner Pilasters, Parapet Coping, HVAC Chiller & Historic Rooftop Water Tower
    const pierGeo = new THREE.BoxGeometry(0.45, upperHeight, 0.45);
    [
      [-w * 0.5, -d * 0.5],
      [w * 0.5, -d * 0.5],
      [-w * 0.5, d * 0.5],
      [w * 0.5, d * 0.5],
    ].forEach(([px, pz]) => {
      const pier = new THREE.Mesh(pierGeo, pilasterMat);
      pier.position.set(px, lobbyH + upperHeight * 0.5, pz);
      group.add(pier);
    });

    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.45, 0.48, d + 0.45),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82 })
    );
    parapet.position.y = b.height + 0.24;
    group.add(parapet);

    if (!b.hasHelipad) {
      const hvac = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 1.15, 1.9),
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.62, metalness: 0.42 })
      );
      hvac.position.set(w * 0.2, b.height + 0.78, -d * 0.18);
      group.add(hvac);

      if (Math.abs(Math.round(cx + cz)) % 3 === 0) {
        const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.55 });
        const tankMat = new THREE.MeshStandardMaterial({ color: 0x78512d, roughness: 0.88 });
        const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 1.8, 6), legMat);
        legs.position.set(-w * 0.22, b.height + 1.1, d * 0.18);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.8, 12), tankMat);
        barrel.position.set(-w * 0.22, b.height + 2.8, d * 0.18);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.75, 12), legMat);
        cap.position.set(-w * 0.22, b.height + 4.05, d * 0.18);
        group.add(legs, barrel, cap);
      }
    }
  }

  // Dedicated Rooftop Landing Pad, Yellow H Ring & Corner Aviation Beacons on EVERY long/tall building with hasHelipad
  if (b.hasHelipad) {
    const padSize = Math.min(w, d) * (b.style === 'skyscraper' ? 0.66 : 0.76);
    const padTopY = b.style === 'skyscraper' ? b.height + 0.72 : b.height + 0.28;
    const padBase = new THREE.Mesh(
      new THREE.BoxGeometry(padSize, 0.14, padSize),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    padBase.position.y = padTopY - 0.05;
    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    const hRing = new THREE.Mesh(new THREE.RingGeometry(padSize * 0.3, padSize * 0.38, 24), yellowMat);
    hRing.rotation.x = -Math.PI * 0.5;
    hRing.position.y = padTopY + 0.04;
    const hBarL = new THREE.Mesh(new THREE.PlaneGeometry(padSize * 0.09, padSize * 0.36), yellowMat);
    hBarL.rotation.x = -Math.PI * 0.5;
    hBarL.position.set(-padSize * 0.13, padTopY + 0.045, 0);
    const hBarR = new THREE.Mesh(new THREE.PlaneGeometry(padSize * 0.09, padSize * 0.36), yellowMat);
    hBarR.rotation.x = -Math.PI * 0.5;
    hBarR.position.set(padSize * 0.13, padTopY + 0.045, 0);
    const hBarMid = new THREE.Mesh(new THREE.PlaneGeometry(padSize * 0.26, padSize * 0.08), yellowMat);
    hBarMid.rotation.x = -Math.PI * 0.5;
    hBarMid.position.set(0, padTopY + 0.045, 0);
    group.add(padBase, hRing, hBarL, hBarR, hBarMid);

    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.9,
    });
    const halfP = padSize * 0.45;
    for (const bx of [-halfP, halfP]) {
      for (const bz of [-halfP, halfP]) {
        const light = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), beaconMat);
        light.position.set(bx, padTopY + 0.16, bz);
        group.add(light);
      }
    }
  }

  // Street-facing Enterable Glass Double-Door Vestibule, Lit Transom & Lobby Planters (skip custom shops)
  if (!b.shopId) {
    const doorGrp = new THREE.Group();
    doorGrp.position.set(b.doorX - cx, 0, b.doorZ - cz);
    doorGrp.rotation.y = b.doorYaw;

    const frameW = Math.min(2.9, Math.max(1.9, Math.min(w, d) * 0.38));
    const doorFrameMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.35,
      metalness: 0.65,
    });
    const doorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.26,
      roughness: 0.1,
      metalness: 0.25,
      clearcoat: isSoftwareGl ? 0.25 : 0.9,
    });
    const transomMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.85,
      roughness: 0.22,
    });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(frameW, 2.85, 0.28), doorFrameMat);
    frame.position.set(0, 1.425, -0.5);
    const jambHalfX = frameW * 0.5 - 0.16;
    const leafW = Math.max(0.55, jambHalfX - 0.02);

    const leftDoorPivot = new THREE.Group();
    leftDoorPivot.position.set(-jambHalfX, 1.12, -0.42);
    const glassL = new THREE.Mesh(new THREE.BoxGeometry(leafW, 2.2, 0.12), doorGlassMat);
    glassL.position.set(leafW * 0.5, 0, 0);
    const stileL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.16), doorFrameMat);
    stileL.position.set(leafW - 0.03, 0, 0);
    const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.08), brassMat);
    handleL.position.set(leafW - 0.14, -0.04, 0.09);
    leftDoorPivot.add(glassL, stileL, handleL);

    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(jambHalfX, 1.12, -0.42);
    const glassR = new THREE.Mesh(new THREE.BoxGeometry(leafW, 2.2, 0.12), doorGlassMat);
    glassR.position.set(-leafW * 0.5, 0, 0);
    const stileR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.16), doorFrameMat);
    stileR.position.set(-leafW + 0.03, 0, 0);
    const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.08), brassMat);
    handleR.position.set(-leafW + 0.14, -0.04, 0.09);
    rightDoorPivot.add(glassR, stileR, handleR);

    const transom = new THREE.Mesh(new THREE.BoxGeometry(frameW - 0.32, 0.36, 0.16), transomMat);
    transom.position.set(0, 2.48, -0.42);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(frameW + 0.85, 0.18, 1.15),
      new THREE.MeshStandardMaterial({ color: b.accentColor, roughness: 0.4, metalness: 0.35 })
    );
    canopy.position.set(0, 2.94, -0.05);

    const matPad = new THREE.Mesh(
      new THREE.BoxGeometry(frameW * 0.9, 0.04, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 })
    );
    matPad.position.set(0, 0.04, 0.02);

    // Flanking stone planters with clipped ornamental shrubs
    const potMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.85 });
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x2f6b2f, roughness: 0.82 });
    for (const side of [-1, 1]) {
      const px = side * (frameW * 0.5 + 0.46);
      const pot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.56), potMat);
      pot.position.set(px, 0.24, -0.25);
      const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), bushMat);
      shrub.position.set(px, 0.66, -0.25);
      doorGrp.add(pot, shrub);
    }

    doorGrp.add(frame, leftDoorPivot, rightDoorPivot, transom, canopy, matPad);
    group.add(doorGrp);
    group.userData.doorHinges = { left: leftDoorPivot, right: rightDoorPivot };
  }

  return group;
}

export function createPickupMesh(kind: PickupState['kind']): THREE.Group {
  const group = new THREE.Group();

  // Grounded real-world props (duffel bag, paramedic case, Kevlar carrier, ammo crate)
  if (kind === 'cash') {
    const bag = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 0.55, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.82 })
    );
    bag.rotation.z = Math.PI * 0.5;
    bag.position.y = 0.28;
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.08, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 })
    );
    strap.position.y = 0.44;
    group.add(bag, strap);
  } else if (kind === 'health') {
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.24, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
    );
    caseMesh.position.y = 0.13;
    const crossA = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.04, 0.09),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
    );
    crossA.position.y = 0.26;
    const crossB = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.04, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
    );
    crossB.position.y = 0.26;
    group.add(caseMesh, crossA, crossB);
  } else if (kind === 'armor') {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.24, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.75 })
    );
    vest.position.y = 0.13;
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.27, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    plate.position.y = 0.14;
    group.add(vest, plate);
  } else {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.34, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.78 })
    );
    crate.position.y = 0.18;
    const latch = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.08, 0.44),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.35 })
    );
    latch.position.y = 0.24;
    group.add(crate, latch);
  }

  // Subtle ground ring so item remains readable at street level without arcade neon
  const ringColor =
    kind === 'cash' ? 0x22c55e : kind === 'health' ? 0xef4444 : kind === 'armor' ? 0x3b82f6 : 0xf59e0b;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.66, 18),
    new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
  );
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.03;
  group.add(ring);

  return group;
}
