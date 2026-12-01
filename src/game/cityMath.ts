import {
  BEACH_Z_START,
  HIGHWAY_COORDS,
  HIGHWAY_HALF_WIDTH,
  HILLS_Z_START,
  MAP_LOCATIONS,
  OCEAN_Z_START,
  RAILWAY_STATIONS,
  ROAD_COORDS,
  ROAD_COORDS_X,
  ROAD_COORDS_Z,
  ROAD_HALF_WIDTH,
  SHOPS,
  SIDEWALK_WIDTH,
  WORLD_HALF_EXTENT,
} from './constants';
import type { BuildingBox, BuildingInteriorKind } from './types';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return a + diff * clamp(t, 0, 1);
}

export function forwardFromYaw(yaw: number): { x: number; z: number } {
  return {
    x: Math.sin(yaw),
    z: Math.cos(yaw),
  };
}

/**
 * Computes straight-line distance in kilometers between two world points.
 */
export function distanceKm(x1: number, z1: number, x2: number, z2: number): number {
  return Math.hypot(x2 - x1, z2 - z1) / 1000;
}

/**
 * Returns the nearest named location in Los Solis for a world coordinate.
 */
export function nearestLocationName(x: number, z: number): string {
  let best = MAP_LOCATIONS[0];
  let bestDistSq = Infinity;
  for (const loc of MAP_LOCATIONS) {
    const dx = loc.x - x;
    const dz = loc.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = loc;
    }
  }
  return best.name;
}

/**
 * Deterministic heightfield for the 10 km x 10 km (100 km²) Los Solis region:
 * - Downtown & Central Basin (-84 <= z <= 3650): flat paved urban core & gentle basin
 * - Vinewood Hills Overlook plateau at (0, -148) -> y = 14.5m overlooking Downtown
 * - Mount Chiliad peak at (-400, -3400) -> y = 58m summit pad
 * - Fort Zancudo airbase (-3650, -900), LSIA (-2810, 2520), Port (2850, 2500) -> flat graded pads
 * - Paleto Bay coastal town (-2800, -3950) -> flat y = 2.0m coastal pad
 * - South Vespucci Beach & Pacific Ocean (z > 3650): golden sandy beach sloping down to -1.8m ocean bed
 */
export function groundHeightAt(x: number, z: number): number {
  // Keep regional airbases, ports, Earth landmarks, outer malls, and Paleto coastal shelf flat and graded
  if (Math.hypot(x + 2810, z - 2520) < 460) return 0; // LSIA
  if (Math.hypot(x - 2850, z - 2500) < 360) return 0; // Port of Los Solis
  if (Math.hypot(x + 3650, z + 900) < 420) return 0; // Fort Zancudo Airbase
  if (Math.hypot(x + 2800, z + 3950) < 260) return 2.0; // Paleto Bay

  // Flat graded plazas for Full-Earth Global Landmarks & Malls
  if (Math.hypot(x + 1450, z - 1150) < 150) return 0; // Paris Eiffel Tower & Galeries Lafayette Mall
  if (Math.hypot(x - 1450, z - 1150) < 150) return 0; // Dubai Burj Khalifa & Gold Mall
  if (Math.hypot(x - 1450, z + 1150) < 130) return 0; // Agra Taj Mahal
  if (Math.hypot(x - 3850, z + 1350) < 170) return 0; // Giza Pyramids & Sphinx
  if (Math.hypot(x + 1450, z + 1150) < 160) return 0; // Tokyo Mt Fuji, Torii & Shibuya Mall
  if (Math.hypot(x - 1450, z - 2950) < 110) return 0; // Rome Colosseum
  if (Math.hypot(x + 2415, z - 3555) < 75) return 0; // Westfield Pacific Coast Mall
  if (Math.hypot(x + 1450, z + 2950) < 95) return 8.0; // London Big Ben Terrace
  if (Math.hypot(x - 3650, z - 1150) < 95) return 8.0; // Rio Christ the Redeemer Ridge
  if (Math.hypot(x - 3850, z + 3750) < 120) return 14.0; // Beijing Great Wall Highland
  if (Math.hypot(x + 1200, z - 3910) < 78) return 1.8; // New York Liberty Island
  if (Math.hypot(x - 1650, z - 3885) < 88) return 1.4; // Sydney Opera House Peninsula
  if (Math.hypot(x + 3950, z - 3780) < 95) return 1.8; // San Francisco Golden Gate Headland

  // Keep regional highway corridors smoothly graded for vehicles
  const distToHighwayX = Math.min(
    Math.abs(x - HIGHWAY_COORDS[0]),
    Math.abs(x - HIGHWAY_COORDS[1]),
    Math.abs(x - HIGHWAY_COORDS[2])
  );
  const distToHighwayZ = Math.min(
    Math.abs(z - HIGHWAY_COORDS[0]),
    Math.abs(z - HIGHWAY_COORDS[1]),
    Math.abs(z - HIGHWAY_COORDS[2])
  );
  const roadCorridorBlend = clamp((Math.min(distToHighwayX, distToHighwayZ) - 16) / 40, 0, 1);

  if (z < HILLS_Z_START) {
    const dist = HILLS_Z_START - z;
    const nearSlope = clamp(dist / 54, 0, 1);
    const smoothNear = nearSlope * nearSlope * (3 - 2 * nearSlope);
    const mountainT = clamp((dist - 1200) / 2200, 0, 1);
    const ridgeWave = Math.cos(x * 0.007) * 14 + Math.sin(z * 0.006) * 9;
    const nearHills = smoothNear * 14.5;
    const farPeaks = Math.max(0, mountainT * 34 + ridgeWave * mountainT);
    const highwayGrade = 0.25 + 0.75 * roadCorridorBlend;
    let baseHill = Math.max(0, (nearHills + farPeaks) * (Math.abs(x) < 12 ? 0.92 : highwayGrade));

    // Mount Chiliad alpine massif centered at (-400, -3400) with flat summit overlook at 58m
    const chiliadDist = Math.hypot(x + 400, z + 3400);
    if (chiliadDist < 760) {
      const peakT = clamp(1 - chiliadDist / 760, 0, 1);
      const peakHeight = 58 * (peakT * peakT * (3 - 2 * peakT));
      if (chiliadDist < 34) {
        baseHill = 58.0;
      } else {
        baseHill = Math.max(baseHill, peakHeight);
      }
    }

    // Smooth Vinewood Overlook plateau around (0, -148) so hero, Obey Tailgater S, & barricades sit flush at y = 14.5
    const overlookDist = Math.hypot(x, z + 148);
    if (overlookDist < 28) {
      const blend = clamp((overlookDist - 16) / 12, 0, 1);
      return 14.5 * (1 - blend) + baseHill * blend;
    }

    // Paleto Bay coastal transition skirt outside flat pad
    const paletoDist = Math.hypot(x + 2800, z + 3950);
    if (paletoDist < 420) {
      const pb = clamp((paletoDist - 260) / 160, 0, 1);
      return 2.0 * (1 - pb) + baseHill * pb;
    }

    // Fort Zancudo north transition skirt
    const fzDist = Math.hypot(x + 3650, z + 900);
    if (fzDist < 580) {
      const fzb = clamp((fzDist - 420) / 160, 0, 1);
      return baseHill * fzb;
    }

    return baseHill;
  }

  if (z > BEACH_Z_START) {
    const dist = z - BEACH_Z_START;
    const t = clamp(dist / 360, 0, 1);
    return -1.8 * t;
  }

  // Gentle rolling countryside outside Downtown core and off highways
  const outsideCity = clamp((Math.hypot(x, z) - 210) / 420, 0, 1);
  if (outsideCity > 0 && roadCorridorBlend > 0) {
    const swell = (Math.sin(x * 0.0022) + Math.cos(z * 0.0025)) * 4.5;
    return Math.max(0, swell * outsideCity * roadCorridorBlend);
  }
  return 0;
}

export function isInOcean(z: number): boolean {
  return z >= OCEAN_Z_START + 25;
}

export function isOnRoad(x: number, z: number): boolean {
  const nearDowntownX = ROAD_COORDS_X.some((rx) => Math.abs(x - rx) <= ROAD_HALF_WIDTH);
  if (nearDowntownX && z >= -82 && z <= 226) {
    return true;
  }
  const nearExpandedZ = ([-72, 120, 168, 216] as const).some(
    (rz) => Math.abs(z - rz) <= ROAD_HALF_WIDTH
  );
  if (nearExpandedZ && x >= -178 && x <= 134) {
    return true;
  }
  const nearCoreZ = ROAD_COORDS.some((rz) => Math.abs(z - rz) <= ROAD_HALF_WIDTH);
  if (nearCoreZ && Math.abs(x) <= 82) {
    return true;
  }
  // Vinewood Canyon connector descending from Overlook down to Downtown (-24 avenue)
  if (Math.abs(x + 24) <= ROAD_HALF_WIDTH && z >= -162 && z <= -72) {
    return true;
  }
  const nearHwyX = HIGHWAY_COORDS.some((hx) => Math.abs(x - hx) <= HIGHWAY_HALF_WIDTH);
  const nearHwyZ = HIGHWAY_COORDS.some((hz) => Math.abs(z - hz) <= HIGHWAY_HALF_WIDTH);
  return (nearHwyX || nearHwyZ) && Math.abs(x) <= 4600 && z >= -4600 && z <= 3680;
}

const DOWNTOWN_OFFICE_NAMES = [
  'FIB Regional Tower',
  'IAA Glass Plaza',
  'Arcadius Business Center',
  'Union Depository Annex',
  'Schlongberg Sachs Center',
  'Lombank West Spire',
  'Weazel News Plaza',
  'Mile High Exchange',
];

const DOWNTOWN_RES_NAMES = [
  'Tinsel Towers Suites',
  'Eclipse Blvd Apartments',
  'Del Perro Heights Lofts',
  'Alta Street Condos',
  'Richards Majestic Residences',
  'Spanish Ave Flats',
  'Integrity Way Lofts',
  'Pillbox Hill Suites',
];

function createBuildingDef(
  raw: Omit<BuildingBox, 'doorX' | 'doorZ' | 'doorYaw'>
): BuildingBox {
  return {
    ...raw,
    doorX: (raw.minX + raw.maxX) * 0.5,
    doorZ: raw.maxZ + 0.6,
    doorYaw: 0,
  };
}

function assignBestStreetDoor(b: BuildingBox, all: readonly BuildingBox[]): void {
  if (b.shopId) return; // Shop doors are already anchored to shop entrance apron
  const cx = (b.minX + b.maxX) * 0.5;
  const cz = (b.minZ + b.maxZ) * 0.5;
  const candidates: Array<{ x: number; z: number; yaw: number }> = [
    { x: cx, z: b.maxZ + 0.65, yaw: 0 },
    { x: cx, z: b.minZ - 0.65, yaw: Math.PI },
    { x: b.maxX + 0.65, z: cz, yaw: Math.PI * 0.5 },
    { x: b.minX - 0.65, z: cz, yaw: -Math.PI * 0.5 },
  ];

  let best = candidates[0];
  let bestScore = -Infinity;

  for (const c of candidates) {
    const blocked = all.some(
      (other) =>
        other.id !== b.id &&
        c.x >= other.minX - 0.8 &&
        c.x <= other.maxX + 0.8 &&
        c.z >= other.minZ - 0.8 &&
        c.z <= other.maxZ + 0.8
    );
    if (blocked) continue;
    const minRoadDist = Math.min(
      ...ROAD_COORDS_X.map((r) => Math.abs(c.x - r)),
      ...ROAD_COORDS_Z.map((r) => Math.abs(c.z - r))
    );
    const score = -minRoadDist + (c.yaw === 0 ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  b.doorX = best.x;
  b.doorZ = best.z;
  b.doorYaw = best.yaw;
}

/**
 * Generates deterministic non-overlapping building AABBs across expanded Downtown & Midtown Los Solis
 * and all regional district hubs spanning the 100 km² map.
 */
export function generateCityBuildings(): BuildingBox[] {
  const buildings: BuildingBox[] = [];

  // 1. Pre-compute Interactive Shop Building Colliders so blocks never overlap shops or aprons
  const shopBuildings: BuildingBox[] = SHOPS.map((shop) => {
    const faceWest = shop.x > 40 && shop.x < 100 && Math.abs(shop.z) < 85;
    const faceEast = shop.x < -40 && shop.x > -100 && Math.abs(shop.z) < 85;
    const faceNorth = shop.id === 'shop_ev_downtown';
    const isGas = shop.kind === 'gas';
    const isCharging = shop.kind === 'charging';
    const isHotel = shop.kind === 'hotel';
    const isMall = shop.kind === 'mall';
    const isTheater = shop.kind === 'theater';
    const halfSpan = isMall
      ? 9.5
      : isTheater
        ? 7.5
        : isHotel
          ? 6.0
          : isGas || isCharging
            ? 3.8
            : shop.kind === 'ammu'
              ? 3.8
              : 4.9;
    const depth = isMall
      ? 12.0
      : isTheater
        ? 11.0
        : isHotel
          ? 9.5
          : isGas || isCharging
            ? 3.6
            : 7.4;
    const setback = isGas || isCharging ? 5.2 : 2.0;

    let minX = shop.x - halfSpan;
    let maxX = shop.x + halfSpan;
    let minZ = shop.z - setback - depth;
    let maxZ = shop.z - setback;
    let doorYaw = 0;

    if (faceWest) {
      minX = shop.x + setback;
      maxX = shop.x + setback + depth;
      minZ = shop.z - halfSpan;
      maxZ = shop.z + halfSpan;
      doorYaw = -Math.PI * 0.5;
    } else if (faceEast) {
      minX = shop.x - setback - depth;
      maxX = shop.x - setback;
      minZ = shop.z - halfSpan;
      maxZ = shop.z + halfSpan;
      doorYaw = Math.PI * 0.5;
    } else if (faceNorth) {
      minX = shop.x - halfSpan;
      maxX = shop.x + halfSpan;
      minZ = shop.z + setback;
      maxZ = shop.z + setback + depth;
      doorYaw = Math.PI;
    }

    const interiorKind: BuildingInteriorKind = `shop_${shop.kind}` as BuildingInteriorKind;

    return {
      id: `${shop.id}_bldg`,
      name: shop.name,
      minX,
      maxX,
      minZ,
      maxZ,
      height: isMall ? 14.5 : isHotel ? 12.0 : isTheater ? 11.5 : isGas || isCharging ? 3.5 : 5.0,
      district: 'downtown',
      style: isHotel || isMall || isTheater ? 'midrise' : 'villa',
      color: 0x334155,
      accentColor: isCharging ? 0x06b6d4 : isMall ? 0xf472b6 : isTheater ? 0xef4444 : 0xf59e0b,
      hasHelipad: isHotel || isMall,
      interiorKind,
      doorX: shop.x,
      doorZ: shop.z,
      doorYaw,
      shopId: shop.id,
    };
  });

  const overlapsProtectedZone = (minX: number, maxX: number, minZ: number, maxZ: number): boolean => {
    const pad = 2.6;
    // Protect South Downtown ground helipad at (48, 96)
    if (maxX + pad >= 37 && minX - pad <= 59 && maxZ + pad >= 85 && minZ - pad <= 107) {
      return true;
    }
    for (const sb of shopBuildings) {
      if (maxX + pad >= sb.minX && minX - pad <= sb.maxX && maxZ + pad >= sb.minZ && minZ - pad <= sb.maxZ) {
        return true;
      }
      if (
        maxX + pad >= sb.doorX - 3.6 &&
        minX - pad <= sb.doorX + 3.6 &&
        maxZ + pad >= sb.doorZ - 3.6 &&
        minZ - pad <= sb.doorZ + 3.6
      ) {
        return true;
      }
    }
    return false;
  };

  // 2. Expanded 6x6 Downtown & Midtown Urban Grid (36 full city blocks)
  const blockCentersX = [-144, -96, -48, 0, 48, 96] as const;
  const blockCentersZ = [-48, 0, 48, 96, 144, 192] as const;

  const paletteDowntown = [0x334155, 0x475569, 0x1e293b, 0x64748b, 0x273549];
  const accentDowntown = [0x38bdf8, 0xf59e0b, 0x22d3ee, 0xfbbf24, 0xe2e8f0];

  let idx = 0;
  for (const bx of blockCentersX) {
    for (const bz of blockCentersZ) {
      if (bx === 0 && bz === 0) {
        buildings.push(
          createBuildingDef({
            id: 'maze_spire',
            name: 'Maze Bank Tower',
            minX: -11,
            maxX: 3,
            minZ: -11,
            maxZ: 3,
            height: 58,
            district: 'downtown',
            style: 'skyscraper',
            color: 0x1e293b,
            accentColor: 0xef4444,
            hasHelipad: true,
            interiorKind: 'office',
          })
        );
        continue;
      }

      const seed = Math.abs(bx * 7 + bz * 13);
      const isSkyscraper = Math.abs(bx) <= 96 && bz <= 144;
      const splitX = seed % 2 === 0;

      if (splitX) {
        const h1 = isSkyscraper ? 26 + (seed % 5) * 6 : 16 + (seed % 4) * 4;
        const h2 = isSkyscraper ? 20 + ((seed + 2) % 4) * 6 : 14 + ((seed + 1) % 3) * 4;
        const id1 = idx++;
        const b1Bounds = { minX: bx - 11.5, maxX: bx - 1.2, minZ: bz - 11.5, maxZ: bz + 11.5 };
        if (!overlapsProtectedZone(b1Bounds.minX, b1Bounds.maxX, b1Bounds.minZ, b1Bounds.maxZ)) {
          buildings.push(
            createBuildingDef({
              id: `b_${id1}`,
              name: isSkyscraper
                ? DOWNTOWN_OFFICE_NAMES[id1 % DOWNTOWN_OFFICE_NAMES.length]
                : DOWNTOWN_RES_NAMES[id1 % DOWNTOWN_RES_NAMES.length],
              ...b1Bounds,
              height: h1,
              district: bz > 160 ? 'beach' : 'downtown',
              style: isSkyscraper ? 'skyscraper' : 'midrise',
              color: paletteDowntown[id1 % paletteDowntown.length],
              accentColor: accentDowntown[id1 % accentDowntown.length],
              hasHelipad: h1 >= 16,
              interiorKind: isSkyscraper ? 'office' : 'residential',
            })
          );
        }
        const id2 = idx++;
        const b2Bounds = { minX: bx + 1.2, maxX: bx + 11.5, minZ: bz - 11.5, maxZ: bz + 11.5 };
        if (!overlapsProtectedZone(b2Bounds.minX, b2Bounds.maxX, b2Bounds.minZ, b2Bounds.maxZ)) {
          buildings.push(
            createBuildingDef({
              id: `b_${id2}`,
              name: isSkyscraper
                ? DOWNTOWN_OFFICE_NAMES[id2 % DOWNTOWN_OFFICE_NAMES.length]
                : DOWNTOWN_RES_NAMES[id2 % DOWNTOWN_RES_NAMES.length],
              ...b2Bounds,
              height: h2,
              district: bz > 160 ? 'beach' : 'downtown',
              style: isSkyscraper ? 'skyscraper' : 'midrise',
              color: paletteDowntown[(id2 + 1) % paletteDowntown.length],
              accentColor: accentDowntown[(id2 + 2) % accentDowntown.length],
              hasHelipad: h2 >= 16,
              interiorKind: isSkyscraper ? 'office' : 'residential',
            })
          );
        }
      } else {
        const h1 = isSkyscraper ? 30 + (seed % 4) * 7 : 18 + (seed % 4) * 4;
        const h2 = isSkyscraper ? 22 + ((seed + 3) % 4) * 5 : 16 + ((seed + 2) % 3) * 4;
        const id1 = idx++;
        const b1Bounds = { minX: bx - 11.5, maxX: bx + 11.5, minZ: bz - 11.5, maxZ: bz - 1.2 };
        if (!overlapsProtectedZone(b1Bounds.minX, b1Bounds.maxX, b1Bounds.minZ, b1Bounds.maxZ)) {
          buildings.push(
            createBuildingDef({
              id: `b_${id1}`,
              name: isSkyscraper
                ? DOWNTOWN_OFFICE_NAMES[id1 % DOWNTOWN_OFFICE_NAMES.length]
                : DOWNTOWN_RES_NAMES[id1 % DOWNTOWN_RES_NAMES.length],
              ...b1Bounds,
              height: h1,
              district: bz > 160 ? 'beach' : 'downtown',
              style: isSkyscraper ? 'skyscraper' : 'midrise',
              color: paletteDowntown[id1 % paletteDowntown.length],
              accentColor: accentDowntown[id1 % accentDowntown.length],
              hasHelipad: h1 >= 16,
              interiorKind: isSkyscraper ? 'office' : 'residential',
            })
          );
        }
        const id2 = idx++;
        const b2Bounds = { minX: bx - 11.5, maxX: bx + 11.5, minZ: bz + 1.2, maxZ: bz + 11.5 };
        if (!overlapsProtectedZone(b2Bounds.minX, b2Bounds.maxX, b2Bounds.minZ, b2Bounds.maxZ)) {
          buildings.push(
            createBuildingDef({
              id: `b_${id2}`,
              name: isSkyscraper
                ? DOWNTOWN_OFFICE_NAMES[id2 % DOWNTOWN_OFFICE_NAMES.length]
                : DOWNTOWN_RES_NAMES[id2 % DOWNTOWN_RES_NAMES.length],
              ...b2Bounds,
              height: h2,
              district: bz > 160 ? 'beach' : 'downtown',
              style: isSkyscraper ? 'skyscraper' : 'midrise',
              color: paletteDowntown[(id2 + 2) % paletteDowntown.length],
              accentColor: accentDowntown[(id2 + 1) % accentDowntown.length],
              hasHelipad: h2 >= 16,
              interiorKind: isSkyscraper ? 'office' : 'residential',
            })
          );
        }
      }
    }
  }

  // East Perimeter Industrial / Depot Towers & Warehouses (x = 136..164, inside x=173 Union Station)
  for (const bz of [-48, 0, 48, 96, 144, 192]) {
    const h = bz >= 96 ? 22 : 13;
    buildings.push(
      createBuildingDef({
        id: `east_mid_${bz}`,
        name: bz >= 96 ? `Cypress Exchange Tower ${bz}` : `La Mesa Logistics ${bz}`,
        minX: 136,
        maxX: 162,
        minZ: bz - 11,
        maxZ: bz + 11,
        height: h,
        district: 'port',
        style: h >= 18 ? 'skyscraper' : 'warehouse',
        color: bz === 0 ? 0x3f6212 : 0x1e3a8a,
        accentColor: 0xfbbf24,
        hasHelipad: h >= 16,
        interiorKind: h >= 18 ? 'office' : 'warehouse',
      })
    );
  }

  // West Perimeter Morningwood & Del Perro Towers (x = -208..-184)
  for (const bz of [-48, 0, 48, 96, 144, 192]) {
    const h = 18 + (Math.abs(bz) % 12);
    buildings.push(
      createBuildingDef({
        id: `west_mid_${bz}`,
        name:
          bz === 0
            ? 'Rockford Hills Gallery'
            : bz < 0
              ? 'Morningwood Residences'
              : `Del Perro Plaza ${bz}`,
        minX: -206,
        maxX: -182,
        minZ: bz - 11,
        maxZ: bz + 11,
        height: h,
        district: 'beach',
        style: h >= 22 ? 'skyscraper' : 'midrise',
        color: bz === 0 ? 0x475569 : 0x334155,
        accentColor: 0x06b6d4,
        hasHelipad: h >= 16,
        interiorKind: 'residential',
      })
    );
  }

  // --- Regional District Landmarks across the 100 km² Map ---
  buildings.push(
    createBuildingDef({
      id: 'lsia_terminal_main',
      name: 'LSIA Main Passenger Terminal',
      minX: -2750,
      maxX: -2650,
      minZ: 2380,
      maxZ: 2465,
      height: 18,
      district: 'downtown',
      style: 'skyscraper',
      color: 0x475569,
      accentColor: 0x38bdf8,
      interiorKind: 'civic',
    }),
    createBuildingDef({
      id: 'lsia_atc_tower',
      name: 'LSIA Air Traffic Control Tower',
      minX: -2690,
      maxX: -2674,
      minZ: 2340,
      maxZ: 2356,
      height: 52,
      district: 'downtown',
      style: 'skyscraper',
      color: 0x334155,
      accentColor: 0xf59e0b,
      hasHelipad: true,
      interiorKind: 'civic',
    }),
    createBuildingDef({
      id: 'lsia_hangar_1',
      name: 'LSIA Devin Weston Jet Hangar',
      minX: -2960,
      maxX: -2880,
      minZ: 2360,
      maxZ: 2430,
      height: 15,
      district: 'port',
      style: 'warehouse',
      color: 0x1e3a8a,
      accentColor: 0xe2e8f0,
      interiorKind: 'warehouse',
    }),
    createBuildingDef({
      id: 'regional_port_wh_1',
      name: 'Port Terminal Cargo Shed A',
      minX: 2845,
      maxX: 2925,
      minZ: 2420,
      maxZ: 2480,
      height: 14,
      district: 'port',
      style: 'warehouse',
      color: 0x7c2d12,
      accentColor: 0xf59e0b,
      interiorKind: 'warehouse',
    }),
    createBuildingDef({
      id: 'regional_port_wh_2',
      name: 'Elysian Island Customs Depot',
      minX: 2845,
      maxX: 2925,
      minZ: 2540,
      maxZ: 2600,
      height: 12,
      district: 'port',
      style: 'warehouse',
      color: 0x1e3a8a,
      accentColor: 0xfbbf24,
      interiorKind: 'warehouse',
    }),
    createBuildingDef({
      id: 'vespucci_hotel_1',
      name: 'Del Perro Oceanfront Hotel',
      minX: -2710,
      maxX: -2660,
      minZ: 3600,
      maxZ: 3635,
      height: 16,
      district: 'beach',
      style: 'midrise',
      color: 0xfef3c7,
      accentColor: 0x06b6d4,
      interiorKind: 'residential',
    }),
    createBuildingDef({
      id: 'vespucci_villa_2',
      name: 'Vespucci Beach House',
      minX: -2560,
      maxX: -2515,
      minZ: 3600,
      maxZ: 3635,
      height: 11,
      district: 'beach',
      style: 'villa',
      color: 0xfda4af,
      accentColor: 0x0ea5e9,
      interiorKind: 'residential',
    }),
    createBuildingDef({
      id: 'del_perro_arcade',
      name: 'Del Perro Pier Arcade & Lounge',
      minX: -2608,
      maxX: -2592,
      minZ: 3695,
      maxZ: 3725,
      height: 9,
      district: 'beach',
      style: 'villa',
      color: 0xfde68a,
      accentColor: 0xec4899,
      interiorKind: 'civic',
    }),
    createBuildingDef({
      id: 'vinewood_observatory',
      name: 'Galileo Observatory Hall',
      minX: 260,
      maxX: 300,
      minZ: -1865,
      maxZ: -1825,
      height: 14,
      district: 'vinewood',
      style: 'midrise',
      color: 0xe2e8f0,
      accentColor: 0x22c55e,
      interiorKind: 'civic',
    }),
    createBuildingDef({
      id: 'vinewood_mansion',
      name: 'Vinewood Hills Villa Estate',
      minX: 350,
      maxX: 385,
      minZ: -1850,
      maxZ: -1820,
      height: 9,
      district: 'vinewood',
      style: 'villa',
      color: 0xfef3c7,
      accentColor: 0xf59e0b,
      interiorKind: 'residential',
    }),
    createBuildingDef({
      id: 'sandy_hangar',
      name: 'Sandy Shores Airfield Hangar',
      minX: 2845,
      maxX: 2905,
      minZ: -2670,
      maxZ: -2630,
      height: 11,
      district: 'port',
      style: 'warehouse',
      color: 0x78350f,
      accentColor: 0xfbbf24,
      interiorKind: 'warehouse',
    }),
    createBuildingDef({
      id: 'sandy_motel',
      name: 'Sandy Shores Alamo Inn',
      minX: 2715,
      maxX: 2765,
      minZ: -2565,
      maxZ: -2535,
      height: 7,
      district: 'beach',
      style: 'villa',
      color: 0xd6d3d1,
      accentColor: 0xeab308,
      interiorKind: 'residential',
    }),
    createBuildingDef({
      id: 'zancudo_hangar_north',
      name: 'Fort Zancudo Jet Hangar A-1',
      minX: -3735,
      maxX: -3675,
      minZ: -985,
      maxZ: -935,
      height: 16,
      district: 'port',
      style: 'warehouse',
      color: 0x4b5563,
      accentColor: 0xef4444,
      interiorKind: 'warehouse',
    }),
    createBuildingDef({
      id: 'zancudo_atc_tower',
      name: 'Fort Zancudo Command Tower',
      minX: -3612,
      maxX: -3592,
      minZ: -975,
      maxZ: -955,
      height: 44,
      district: 'downtown',
      style: 'skyscraper',
      color: 0x374151,
      accentColor: 0xef4444,
      hasHelipad: true,
      interiorKind: 'civic',
    }),
    createBuildingDef({
      id: 'paleto_sawmill',
      name: 'Paleto Forest Lumber Mill',
      minX: -2885,
      maxX: -2835,
      minZ: -3935,
      maxZ: -3890,
      height: 12,
      district: 'port',
      style: 'warehouse',
      color: 0x713f12,
      accentColor: 0x14b8a6,
      interiorKind: 'warehouse',
    }),
    createBuildingDef({
      id: 'paleto_sheriff',
      name: 'Paleto Bay Sheriff Station',
      minX: -2770,
      maxX: -2740,
      minZ: -3985,
      maxZ: -3960,
      height: 8,
      district: 'beach',
      style: 'midrise',
      color: 0xd6d3d1,
      accentColor: 0x38bdf8,
      interiorKind: 'civic',
    }),
    createBuildingDef({
      id: 'chiliad_tram_station',
      name: 'Mount Chiliad Summit Cable Station',
      minX: -435,
      maxX: -414,
      minZ: -3435,
      maxZ: -3415,
      height: 8,
      district: 'vinewood',
      style: 'warehouse',
      color: 0x57534e,
      accentColor: 0x84cc16,
      interiorKind: 'civic',
    })
  );

  // South Midtown & Olympic Skyline Towers beyond z = 230 (every tall building gets a helipad)
  const skylineSpecs: Array<[string, string, number, number, number, number, number, number]> = [
    ['sky_far_maze', 'US Bank Sky Tower', -108, -82, 234, 260, 78, 0x1e293b],
    ['sky_far_usbank', 'Wilshire Grand Plaza', -164, -138, 234, 260, 64, 0x334155],
    ['sky_far_east1', 'Arts District Spire', 34, 60, 234, 260, 60, 0x273549],
    ['sky_far_east2', 'Olympic Exchange', 84, 112, 234, 260, 50, 0x475569],
    ['sky_far_west1', 'Westwood Corporate Center', -242, -214, 148, 174, 44, 0x334155],
    ['sky_far_south1', 'South Park Commerce Tower', -62, -36, 236, 262, 72, 0x1e293b],
    ['sky_far_south2', 'Mission Road Exchange', 136, 164, 234, 260, 54, 0x334155],
    ['sky_far_south3', 'Strawberry Trade Center', -208, -180, 236, 262, 48, 0x475569],
    ['sky_far_mid1', 'Civic Center Plaza', -16, 12, 234, 260, 42, 0x64748b],
    ['sky_far_mid2', 'Eastside Commerce Hub', 136, 164, 274, 300, 38, 0x475569],
  ];
  for (const [id, name, minX, maxX, minZ, maxZ, height, color] of skylineSpecs) {
    buildings.push(
      createBuildingDef({
        id,
        name,
        minX,
        maxX,
        minZ,
        maxZ,
        height,
        district: 'downtown',
        style: 'skyscraper',
        color,
        accentColor: 0x38bdf8,
        hasHelipad: height >= 16,
        interiorKind: 'office',
      })
    );
  }

  // Assign street-facing doors for all standard buildings first
  for (const b of buildings) {
    assignBestStreetDoor(b, buildings);
  }

  // Append pre-computed solid colliders & enterable interior doors for all Interactive Shops
  buildings.push(...shopBuildings);

  // Enterable Railway Station Concourses (positioned cleanly beside tracks & platforms)
  for (const st of RAILWAY_STATIONS) {
    const alongZ = Math.abs(Math.sin(st.yaw)) > 0.5; // N-S track at x=196 or x=2660
    if (alongZ) {
      // Concourse west of platform (platform occupies st.x - 10 .. st.x - 3)
      const maxX = st.x - 12;
      const minX = maxX - 11;
      const minZ = st.z - 14;
      const maxZ = st.z + 14;
      buildings.push({
        id: `${st.id}_concourse`,
        name: st.name,
        minX,
        maxX,
        minZ,
        maxZ,
        height: 9.5,
        district: st.id === 'station_union' ? 'downtown' : 'port',
        style: 'civic' as unknown as BuildingBox['style'],
        color: 0xd6d3d1,
        accentColor: 0x38bdf8,
        interiorKind: 'station',
        doorX: maxX + 1.5,
        doorZ: st.z,
        doorYaw: Math.PI * 0.5,
      });
    } else {
      // E-W track at z=2290: concourse north of platform (platform occupies z-10 .. z-3)
      const maxZ = st.z - 12;
      const minZ = maxZ - 11;
      const minX = st.x - 16;
      const maxX = st.x + 16;
      buildings.push({
        id: `${st.id}_concourse`,
        name: st.name,
        minX,
        maxX,
        minZ,
        maxZ,
        height: 8.5,
        district: 'downtown',
        style: 'midrise',
        color: 0xdbeafe,
        accentColor: 0x06b6d4,
        interiorKind: 'station',
        doorX: st.x,
        doorZ: maxZ + 1.5,
        doorYaw: 0,
      });
    }
  }

  return buildings;
}

export interface CircleCollisionResult {
  x: number;
  z: number;
  collided: boolean;
  normalX: number;
  normalZ: number;
}

/**
 * Resolves a circle (radius r) against all static building AABBs and outer world bounds.
 */
export function resolveCircleBuildingsCollision(
  x: number,
  z: number,
  radius: number,
  buildings: readonly Pick<BuildingBox, 'minX' | 'maxX' | 'minZ' | 'maxZ'>[]
): CircleCollisionResult {
  let rx = x;
  let rz = z;
  let collided = false;
  let normalX = 0;
  let normalZ = 0;

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (
      rx + radius < b.minX ||
      rx - radius > b.maxX ||
      rz + radius < b.minZ ||
      rz - radius > b.maxZ
    ) {
      continue;
    }

    const closestX = clamp(rx, b.minX, b.maxX);
    const closestZ = clamp(rz, b.minZ, b.maxZ);
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      collided = true;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const push = radius - dist;
        rx += nx * push;
        rz += nz * push;
        normalX = nx;
        normalZ = nz;
      } else {
        const leftPen = rx - b.minX;
        const rightPen = b.maxX - rx;
        const topPen = rz - b.minZ;
        const bottomPen = b.maxZ - rz;
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === leftPen) {
          rx = b.minX - radius;
          normalX = -1;
          normalZ = 0;
        } else if (minPen === rightPen) {
          rx = b.maxX + radius;
          normalX = 1;
          normalZ = 0;
        } else if (minPen === topPen) {
          rz = b.minZ - radius;
          normalX = 0;
          normalZ = -1;
        } else {
          rz = b.maxZ + radius;
          normalX = 0;
          normalZ = 1;
        }
      }
    }
  }

  const maxX = WORLD_HALF_EXTENT - radius;
  const minZ = -WORLD_HALF_EXTENT + radius;
  const maxZ = OCEAN_Z_START + 8 - radius;
  if (rx < -maxX) {
    rx = -maxX;
    collided = true;
    normalX = 1;
  } else if (rx > maxX) {
    rx = maxX;
    collided = true;
    normalX = -1;
  }
  if (rz < minZ) {
    rz = minZ;
    collided = true;
    normalZ = 1;
  } else if (rz > maxZ) {
    rz = maxZ;
    collided = true;
    normalZ = -1;
  }

  return { x: rx, z: rz, collided, normalX, normalZ };
}

/**
 * Ray-vs-building segment check for line-of-sight & weapon bullet hit detection.
 * Returns normalized t in [0, 1] of earliest hit, or null if clear.
 */
export function raycastBuildings(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  buildings: readonly Pick<BuildingBox, 'minX' | 'maxX' | 'minZ' | 'maxZ'>[]
): number | null {
  let bestT: number | null = null;
  const invDx = Math.abs(dx) > 1e-8 ? 1 / dx : 1e8;
  const invDz = Math.abs(dz) > 1e-8 ? 1 / dz : 1e8;

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const t1 = (b.minX - ox) * invDx;
    const t2 = (b.maxX - ox) * invDx;
    const t3 = (b.minZ - oz) * invDz;
    const t4 = (b.maxZ - oz) * invDz;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

    if (tmax < 0 || tmin > tmax) continue;
    const hitDist = tmin >= 0 ? tmin : tmax;
    if (hitDist >= 0 && hitDist <= maxDist) {
      if (bestT === null || hitDist < bestT) {
        bestT = hitDist;
      }
    }
  }
  return bestT;
}

export function starsFromHeat(heat: number): number {
  if (heat <= 0) return 0;
  if (heat < 35) return 1;
  if (heat < 95) return 2;
  if (heat < 190) return 3;
  if (heat < 320) return 4;
  return 5;
}

export function isSidewalkClear(x: number, z: number, buildings: readonly BuildingBox[]): boolean {
  const res = resolveCircleBuildingsCollision(x, z, 0.8, buildings);
  return !res.collided && Math.abs(x) < WORLD_HALF_EXTENT - SIDEWALK_WIDTH;
}

export const INTERIOR_BASE_Y = -120;
export const INTERIOR_FLOOR_HEIGHT = 4.4;

export function computeBuildingFloorCount(height: number, interiorKind?: BuildingInteriorKind): number {
  if (interiorKind === 'shop_gas' || interiorKind === 'shop_charging' || height <= 5.5) {
    return 1;
  }
  return clamp(Math.round(height / INTERIOR_FLOOR_HEIGHT), 2, 10);
}

/**
 * Computes walkable Y inside multi-floor building interiors (-120 base, 4.4m/floor).
 * - West switchback stairwell: x in [-9.2, -5.2], z in [-3.95, 3.95]
 *   - Odd flights (1->2, 3->4, ...): west lane x in [-9.2, -7.15] climbs South->North (+3.95 -> -3.95)
 *   - Even flights (2->3, 4->5, ...): inner lane x in (-7.15, -5.2] climbs North->South (-3.95 -> +3.95)
 * - East elevator shaft cutout: x >= 6.8, z in [-1.85, 1.85]
 */
export function interiorFloorYAt(
  x: number,
  z: number,
  curY: number,
  totalFloors: number,
  elevatorY?: number
): number {
  if (totalFloors <= 1) return INTERIOR_BASE_Y;

  let bestY = INTERIOR_BASE_Y;
  const inStairOpening = x >= -9.2 && x <= -5.2 && z > -3.95 && z < 3.95;
  const inElevatorShaft = x >= 6.8 && z >= -1.85 && z <= 1.85;

  // Solid upper floor slabs (outside stairwell and elevator shaft cutouts)
  if (!inStairOpening && !inElevatorShaft) {
    for (let f = 1; f < totalFloors; f++) {
      const slabY = INTERIOR_BASE_Y + f * INTERIOR_FLOOR_HEIGHT;
      if (slabY <= curY + 1.05 && slabY > bestY) {
        bestY = slabY;
      }
    }
  }

  // Elevator cab deck when standing inside the East shaft
  if (inElevatorShaft && elevatorY !== undefined && elevatorY <= curY + 1.45 && elevatorY > bestY) {
    bestY = elevatorY;
  }

  // Continuous switchback stair ramps
  if (x >= -9.2 && x <= -5.2 && z >= -4.2 && z <= 4.2) {
    const isWestLane = x <= -7.15;
    for (let f = 0; f < totalFloors - 1; f++) {
      const y0 = INTERIOR_BASE_Y + f * INTERIOR_FLOOR_HEIGHT;
      const oddFlight = f % 2 === 0;
      if (oddFlight && isWestLane) {
        const t = clamp((3.95 - z) / 7.9, 0, 1);
        const rampY = y0 + t * INTERIOR_FLOOR_HEIGHT;
        if (rampY <= curY + 1.15 && rampY > bestY) {
          bestY = rampY;
        }
      } else if (!oddFlight && !isWestLane) {
        const t = clamp((z + 3.95) / 7.9, 0, 1);
        const rampY = y0 + t * INTERIOR_FLOOR_HEIGHT;
        if (rampY <= curY + 1.15 && rampY > bestY) {
          bestY = rampY;
        }
      }
    }
  }

  return bestY;
}

