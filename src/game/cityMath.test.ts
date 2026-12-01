import test from 'node:test';
import assert from 'node:assert/strict';
import {
  distanceKm,
  generateCityBuildings,
  groundHeightAt,
  isInOcean,
  isOnRoad,
  nearestLocationName,
  raycastBuildings,
  resolveCircleBuildingsCollision,
  starsFromHeat,
} from './cityMath';
import { MAP_LOCATIONS, WORLD_AREA_KM2, WORLD_HALF_EXTENT } from './constants';

test('world covers 100 km² (10 km x 10 km) with 9 named GTA locations with images', () => {
  assert.equal(WORLD_AREA_KM2, 100);
  assert.equal((WORLD_HALF_EXTENT * 2) / 1000 * ((WORLD_HALF_EXTENT * 2) / 1000), 100);
  assert.equal(MAP_LOCATIONS.length, 9);
  for (const loc of MAP_LOCATIONS) {
    assert.ok(loc.name.length > 0);
    assert.ok(loc.radarCode.length > 0);
    assert.ok(loc.imageUrl.startsWith('/src/assets/images/'));
  }
  assert.equal(nearestLocationName(-2.0, -145.5), 'Vinewood Hills Overlook');
  assert.equal(nearestLocationName(24, 38), 'Downtown Los Solis');
  assert.equal(nearestLocationName(-3650, -900), 'Fort Zancudo Airbase');
  assert.equal(nearestLocationName(2800, -2600), 'Sandy Shores & Alamo Sea');
  assert.ok(distanceKm(0, 0, 3000, 4000) === 5);
});

test('city buildings leave avenues, highways, and Vinewood overlook spawn clear', () => {
  const buildings = generateCityBuildings();
  assert.ok(buildings.length >= 20, 'expected full city skyline and regional landmark buildings');

  // Player spawn (-2.0, -145.5) and nearby parked Obey Tailgater S (-5.8, -142.2) must be collision-free
  const spawnCol = resolveCircleBuildingsCollision(-2.0, -145.5, 0.6, buildings);
  assert.equal(spawnCol.collided, false);

  const carCol = resolveCircleBuildingsCollision(-5.8, -142.2, 1.3, buildings);
  assert.equal(carCol.collided, false);

  // Avenue and regional highway centerlines must be clear of buildings
  assert.equal(isOnRoad(24, 0), true);
  assert.equal(isOnRoad(-24, 48), true);
  assert.equal(isOnRoad(2800, 1200), true);
});

test('groundHeightAt features Vinewood Overlook plateau, Chiliad peak, and Vespucci Beach slope', () => {
  assert.equal(groundHeightAt(24, 38), 0);
  assert.ok(Math.abs(groundHeightAt(-2.0, -145.5) - 14.5) < 0.8, 'Vinewood overlook should sit near 14.5m elevation');
  assert.ok(groundHeightAt(-400, -3400) > 45, 'Mount Chiliad peak should rise sharply');
  assert.ok(groundHeightAt(0, 3850) < -0.5, 'Vespucci beach should slope into Pacific ocean');
  assert.equal(isInOcean(4000), true);
  assert.equal(isInOcean(30), false);
});

test('circle-vs-building collision pushes entity outside AABB', () => {
  const buildings = generateCityBuildings();
  const b = buildings[0];
  const insideX = (b.minX + b.maxX) * 0.5;
  const insideZ = (b.minZ + b.maxZ) * 0.5;
  const res = resolveCircleBuildingsCollision(insideX, insideZ, 0.5, buildings);
  assert.equal(res.collided, true);
  const recheck = resolveCircleBuildingsCollision(res.x, res.z, 0.49, buildings);
  assert.equal(recheck.collided, false);
});

test('raycastBuildings detects solid building obstruction', () => {
  const buildings = [
    {
      id: 'test_b',
      minX: 10,
      maxX: 20,
      minZ: -5,
      maxZ: 5,
      height: 20,
      district: 'downtown' as const,
      style: 'skyscraper' as const,
      color: 0xffffff,
      accentColor: 0xffffff,
    },
  ];
  const hit = raycastBuildings(0, 0, 1, 0, 50, buildings);
  assert.ok(hit !== null && Math.abs(hit - 10) < 0.01);
  const miss = raycastBuildings(0, 0, -1, 0, 50, buildings);
  assert.equal(miss, null);
});

test('wanted star thresholds scale 0 to 5', () => {
  assert.equal(starsFromHeat(0), 0);
  assert.equal(starsFromHeat(15), 1);
  assert.equal(starsFromHeat(60), 2);
  assert.equal(starsFromHeat(150), 3);
  assert.equal(starsFromHeat(250), 4);
  assert.equal(starsFromHeat(380), 5);
});
