import { groundHeightAt } from './cityMath';

export interface RailLoopConfig {
  id: 'express' | 'freight';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  radius: number;
  direction: 1 | -1; // 1 = clockwise in (x, z), -1 = counter-clockwise
}

export interface RailSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export const EXPRESS_RAIL_LOOP: RailLoopConfig = {
  id: 'express',
  minX: -3040,
  maxX: 196,
  minZ: -96,
  maxZ: 2290,
  radius: 56,
  direction: 1,
};

export const FREIGHT_RAIL_LOOP: RailLoopConfig = {
  id: 'freight',
  minX: 216,
  maxX: 2660,
  minZ: -2450,
  maxZ: 2290,
  radius: 130,
  direction: -1,
};

export const RAIL_CROSSING_POINTS: Array<{
  id: string;
  x: number;
  z: number;
  yaw: number;
  loopId: 'express' | 'freight';
}> = [
  // Express crosses East Highway (z=0), North Canyon Road (x=-24, z=-96), and Central Hwy (x=0, z=2290)
  { id: 'xing_union_express', x: 196, z: 0, yaw: 0, loopId: 'express' },
  { id: 'xing_canyon', x: -24, z: -96, yaw: Math.PI * 0.5, loopId: 'express' },
  { id: 'xing_south_hwy', x: 0, z: 2290, yaw: Math.PI * 0.5, loopId: 'express' },
  { id: 'xing_west_hwy', x: -2800, z: 2290, yaw: Math.PI * 0.5, loopId: 'express' },
  // Freight crosses East Highway (z=0), Port Highway (x=2800? near 2660, z=0), and North Hwy (x=0, z=-2450)
  { id: 'xing_union_freight', x: 216, z: 0, yaw: 0, loopId: 'freight' },
  { id: 'xing_east_hwy', x: 2660, z: 0, yaw: 0, loopId: 'freight' },
];

export function railLoopPerimeter(loop: RailLoopConfig): number {
  const straightX = Math.max(0, loop.maxX - loop.minX - 2 * loop.radius);
  const straightZ = Math.max(0, loop.maxZ - loop.minZ - 2 * loop.radius);
  return 2 * (straightX + straightZ) + 2 * Math.PI * loop.radius;
}

function sampleLoopPlanar(loop: RailLoopConfig, dist: number): { x: number; z: number; yaw: number } {
  const r = loop.radius;
  const sx = Math.max(0, loop.maxX - loop.minX - 2 * r);
  const sz = Math.max(0, loop.maxZ - loop.minZ - 2 * r);
  const arc = 0.5 * Math.PI * r;
  const total = 2 * (sx + sz) + 4 * arc;
  let d = ((dist % total) + total) % total;
  if (loop.direction < 0) {
    d = (total - d) % total;
  }

  const xL = loop.minX + r;
  const xR = loop.maxX - r;
  const zT = loop.minZ + r;
  const zB = loop.maxZ - r;

  let x = 0;
  let z = 0;
  let yaw = 0;

  // Segment 1: East straight (maxX, zT -> zB) heading +Z (yaw = 0)
  if (d < sz) {
    x = loop.maxX;
    z = zT + d;
    yaw = 0;
  } else if ((d -= sz) < arc) {
    // SE Corner: center (xR, zB), angle 0 -> pi/2
    const theta = (d / arc) * (Math.PI * 0.5);
    x = xR + Math.cos(theta) * r;
    z = zB + Math.sin(theta) * r;
    yaw = -theta;
  } else if ((d -= arc) < sx) {
    // Segment 2: South straight (xR -> xL, maxZ) heading -X (yaw = -pi/2)
    x = xR - d;
    z = loop.maxZ;
    yaw = -Math.PI * 0.5;
  } else if ((d -= sx) < arc) {
    // SW Corner: center (xL, zB), angle pi/2 -> pi
    const theta = Math.PI * 0.5 + (d / arc) * (Math.PI * 0.5);
    x = xL + Math.cos(theta) * r;
    z = zB + Math.sin(theta) * r;
    yaw = -theta;
  } else if ((d -= arc) < sz) {
    // Segment 3: West straight (minX, zB -> zT) heading -Z (yaw = pi)
    x = loop.minX;
    z = zB - d;
    yaw = Math.PI;
  } else if ((d -= sz) < arc) {
    // NW Corner: center (xL, zT), angle pi -> 3pi/2
    const theta = Math.PI + (d / arc) * (Math.PI * 0.5);
    x = xL + Math.cos(theta) * r;
    z = zT + Math.sin(theta) * r;
    yaw = -theta;
  } else if ((d -= arc) < sx) {
    // Segment 4: North straight (xL -> xR, minZ) heading +X (yaw = pi/2)
    x = xL + d;
    z = loop.minZ;
    yaw = Math.PI * 0.5;
  } else {
    // NE Corner: center (xR, zT), angle 3pi/2 -> 2pi
    d -= sx;
    const theta = Math.PI * 1.5 + (d / arc) * (Math.PI * 0.5);
    x = xR + Math.cos(theta) * r;
    z = zT + Math.sin(theta) * r;
    yaw = -theta;
  }

  if (loop.direction < 0) {
    yaw += Math.PI;
  }
  return { x, z, yaw };
}

/**
 * Returns smoothly graded rail bed elevation + 3D orientation along a closed loop.
 */
export function sampleRailTrack(loop: RailLoopConfig, dist: number): RailSample {
  const center = sampleLoopPlanar(loop, dist);
  const ahead = sampleLoopPlanar(loop, dist + 18);
  const behind = sampleLoopPlanar(loop, dist - 18);

  const gC = groundHeightAt(center.x, center.z);
  const gA = groundHeightAt(ahead.x, ahead.z);
  const gB = groundHeightAt(behind.x, behind.z);
  const y = Math.max(gC, (gB + gC * 2 + gA) * 0.25) + 0.16;

  const gAhead = groundHeightAt(ahead.x, ahead.z) + 0.16;
  const gBehind = groundHeightAt(behind.x, behind.z) + 0.16;
  const pitch = Math.atan2(gAhead - gBehind, 36);

  return {
    x: center.x,
    y,
    z: center.z,
    yaw: center.yaw,
    pitch,
  };
}
