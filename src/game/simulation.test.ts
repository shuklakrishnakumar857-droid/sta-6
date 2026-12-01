import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addWantedHeat,
  bribeAuthorities,
  buildHudSnapshot,
  buyAndDeliverVehicle,
  callDowntownCab,
  callEmergency911,
  callMechanicDelivery,
  callMorsMutual,
  callParamedicService,
  clearMapWaypoint,
  createWorldSimulation,
  cycleRadio,
  cycleWeatherCondition,
  enterBuilding,
  exitBuilding,
  fastTravelToLocation,
  findNearbyBuildingDoor,
  findNearbyShop,
  interactBuildingOrInterior,
  interactWithCounterNpc,
  purchaseShopItem,
  refreshDailyChallenges,
  selectInteriorElevatorFloor,
  setHudDensityMode,
  setMapWaypoint,
  setWeatherAutoCycle,
  setWeatherCondition,
  startDoorInteractTransition,
  stepSimulation,
  switchProtagonist,
  switchWeapon,
  toggleCameraMode,
  toggleEnterExitVehicle,
} from './simulation';
import {
  INTERIOR_BASE_Y,
  INTERIOR_FLOOR_HEIGHT,
  computeBuildingFloorCount,
  groundHeightAt,
  interiorFloorYAt,
  resolveCircleBuildingsCollision,
} from './cityMath';
import { EARTH_PLACES, MAP_LOCATIONS, MISSIONS, RAILWAY_STATIONS, SHOPS, VEHICLE_SPECS } from './constants';
import {
  EXPRESS_RAIL_LOOP,
  FREIGHT_RAIL_LOOP,
  railLoopPerimeter,
  sampleRailTrack,
} from './railNetwork';
import type { InputSnapshot } from './types';

const IDLE_INPUT: InputSnapshot = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  sprint: false,
  jumpJustPressed: false,
  interactJustPressed: false,
  fireHeld: false,
  fireJustPressed: false,
  handbrake: false,
  aimYawOffset: 0,
};

test('player spawns at Vinewood Hills Overlook facing South and survives idle frames', () => {
  const sim = createWorldSimulation('playing', false);
  for (let i = 0; i < 90; i++) {
    stepSimulation(sim, IDLE_INPUT, 1 / 30);
  }
  assert.equal(sim.mode, 'playing');
  assert.equal(sim.player.hp, 100);
  assert.equal(sim.wanted.stars, 0);
  assert.equal(buildHudSnapshot(sim).hudDensityMode, 'minimal_gta');
  assert.equal(buildHudSnapshot(sim).currentLocationName, 'Vinewood Hills Overlook');
});

test('player can enter parked Obey Tailgater S beside spawn, drive, and exit', () => {
  const sim = createWorldSimulation('playing', false);
  const entered = toggleEnterExitVehicle(sim);
  assert.equal(entered, true);
  assert.equal(sim.player.inVehicleId, 'parked_hero_tailgater');

  for (let i = 0; i < 30; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, forward: true }, 1 / 30);
  }
  const hud = buildHudSnapshot(sim);
  assert.equal(hud.inVehicle, true);
  assert.equal(hud.vehicleName, 'Obey Tailgater S');
  assert.ok(hud.speedMph > 15, `expected vehicle speed > 15 mph, got ${hud.speedMph}`);

  const exited = toggleEnterExitVehicle(sim);
  assert.equal(exited, true);
  assert.equal(sim.player.inVehicleId, null);
});

test('firing weapons consumes ammo, escalates wanted stars, and spawns police', () => {
  const sim = createWorldSimulation('playing', false);
  switchWeapon(sim, 'smg');
  const startAmmo = sim.player.ammo.smg;

  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, fireHeld: true, fireJustPressed: i === 0 }, 0.05);
  }

  assert.ok(sim.player.ammo.smg < startAmmo, 'firing should consume SMG ammo');
  assert.ok(sim.wanted.stars >= 1, 'firing weapons should raise wanted stars');
});

test('radio cycling and protagonist switching update HUD snapshot', () => {
  const sim = createWorldSimulation('playing', false);
  const before = buildHudSnapshot(sim).radioName;
  cycleRadio(sim);
  const after = buildHudSnapshot(sim).radioName;
  assert.notEqual(before, after);

  assert.equal(buildHudSnapshot(sim).activeProtagonist, 'jason');
  switchProtagonist(sim);
  assert.equal(buildHudSnapshot(sim).activeProtagonist, 'lucia');
  assert.equal(buildHudSnapshot(sim).protagonistName, 'Lucia Caminos');
});

test('starting with heist sets active contract and objective', () => {
  const sim = createWorldSimulation('playing', true);
  const hud = buildHudSnapshot(sim);
  assert.equal(hud.missionTitle, '01. Rockford & Paris Mall Run');
  assert.equal(hud.mode, 'playing');
});

test('toggleCameraMode switches between chase and first_person views', () => {
  const sim = createWorldSimulation('playing', false);
  assert.equal(buildHudSnapshot(sim).cameraMode, 'chase');
  toggleCameraMode(sim);
  assert.equal(buildHudSnapshot(sim).cameraMode, 'first_person');
  toggleCameraMode(sim);
  assert.equal(buildHudSnapshot(sim).cameraMode, 'chase');
});

test('traffic signals cycle through all phases and world clock advances', () => {
  const sim = createWorldSimulation('playing', false);
  const initialTime = buildHudSnapshot(sim).timeFormatted;
  assert.equal(sim.trafficPhase, 'ns_green');

  for (let i = 0; i < 170; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.trafficPhase, 'ns_yellow');

  for (let i = 0; i < 50; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.trafficPhase, 'ew_green');

  for (let i = 0; i < 150; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.trafficPhase, 'ew_yellow');

  for (let i = 0; i < 50; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.trafficPhase, 'ns_green');
  assert.notEqual(buildHudSnapshot(sim).timeFormatted, initialTime);
});

test('map waypoint and fast travel operate across all 9 100 km² locations', () => {
  const sim = createWorldSimulation('playing', false);
  setMapWaypoint(sim, -2800, 2500, 'Los Solis Int’l Airport (LSIA)');
  let hud = buildHudSnapshot(sim);
  assert.equal(hud.waypointName, 'Los Solis Int’l Airport (LSIA)');
  assert.equal(hud.missionTargetX, -2800);
  assert.equal(hud.missionTargetZ, 2500);

  clearMapWaypoint(sim);
  assert.equal(buildHudSnapshot(sim).waypointName, null);

  fastTravelToLocation(sim, 2800, 2500, 'Port of Los Solis');
  hud = buildHudSnapshot(sim);
  assert.equal(hud.playerX, 2800);
  assert.equal(hud.playerZ, 2500);
  assert.equal(hud.currentLocationName, 'Port of Los Solis');

  // Setting GPS keeps waypoint active until player reaches the destination
  setMapWaypoint(sim, 2850, 2500, 'Port Terminal');
  stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(buildHudSnapshot(sim).waypointName, 'Port Terminal');

  sim.player.x = 2840;
  sim.player.z = 2500;
  stepSimulation(sim, IDLE_INPUT, 0.05);
  hud = buildHudSnapshot(sim);
  assert.equal(hud.waypointName, null);
  assert.equal(hud.waypointX, null);
  assert.match(hud.bannerText ?? '', /ARRIVED: PORT TERMINAL/);
});

test('iFruit smartphone delivers cars, buys vehicles from Eyefind, calls 911/Mors/Cab, and toggles HUD mode', () => {
  const sim = createWorldSimulation('playing', false);
  setHudDensityMode(sim, 'tactical');
  assert.equal(buildHudSnapshot(sim).hudDensityMode, 'tactical');

  const startVehCount = sim.vehicles.length;
  const mech = callMechanicDelivery(sim, 'sports');
  assert.equal(mech.ok, true);
  assert.equal(sim.vehicles.length, startVehCount + 1);

  const cashBeforeBuy = sim.player.cash;
  const smsBefore = sim.smsMessages.length;
  const buy = buyAndDeliverVehicle(sim, 'super');
  assert.equal(buy.ok, true);
  assert.ok(sim.ownedVehicles.includes('super'));
  assert.ok(sim.player.cash < cashBeforeBuy);
  assert.equal(sim.smsMessages.length, smsBefore + 1);

  addWantedHeat(sim, 80);
  assert.ok(sim.wanted.stars >= 1);
  const cashBeforeBribe = sim.player.cash;
  const bribe = bribeAuthorities(sim);
  assert.equal(bribe.ok, true);
  assert.equal(sim.wanted.stars, 0);
  assert.equal(sim.player.cash, cashBeforeBribe - 500);

  sim.player.hp = 40;
  const med = callParamedicService(sim);
  assert.equal(med.ok, true);
  assert.equal(sim.player.hp, 100);
  assert.equal(sim.player.armor, 100);

  const mors = callMorsMutual(sim);
  assert.equal(mors.ok, true);

  const fire911 = callEmergency911(sim, 'fire');
  assert.equal(fire911.ok, true);

  const cab = callDowntownCab(sim, MAP_LOCATIONS[6]); // Fort Zancudo Airbase
  assert.equal(cab.ok, true);
  assert.equal(buildHudSnapshot(sim).currentLocationName, 'Fort Zancudo Airbase');
});

test('downtown street population includes varied NPC roles and cruising AI drivers', () => {
  const sim = createWorldSimulation('playing', false);
  const civRoles = new Set(sim.peds.filter((p) => p.policy === 'traffic').map((p) => p.pedRole));
  assert.ok(civRoles.has('jaywalker'), 'should spawn jaywalkers');
  assert.ok(civRoles.has('commuter'), 'should spawn commuters');
  assert.ok(civRoles.has('shopper'), 'should spawn shoppers');
  assert.ok(civRoles.has('stroller'), 'should spawn strollers');

  const trafficCars = sim.vehicles.filter((v) => v.occupant === 'traffic');
  assert.ok(trafficCars.length >= 10, `expected >= 10 AI traffic vehicles, got ${trafficCars.length}`);
});

test('AI drivers brake & honk for lane obstructions and panic on nearby gunfire', () => {
  const sim = createWorldSimulation('playing', false);
  const aiCar = sim.vehicles.find((v) => v.occupant === 'traffic')!;
  assert.ok(aiCar);

  // Place player directly in front of the AI vehicle lane
  aiCar.x = 20.9;
  aiCar.z = 0;
  aiCar.yaw = 0;
  aiCar.aiTargetYaw = 0;
  aiCar.speed = 11;
  aiCar.vx = 0;
  aiCar.vz = 11;
  aiCar.aiHonkCooldown = 0;

  sim.player.x = 20.9;
  sim.player.z = 5.2;
  sim.player.inVehicleId = null;

  let sawBrake = false;
  let sawHorn = false;
  for (let i = 0; i < 15; i++) {
    stepSimulation(sim, IDLE_INPUT, 0.05);
    if (aiCar.isBraking) sawBrake = true;
    if (sim.events.some((ev) => ev.type === 'horn')) sawHorn = true;
  }
  assert.equal(sawBrake, true, 'AI driver should brake when player blocks lane');
  assert.equal(sawHorn, true, 'AI driver should honk when player blocks lane');

  // Fire gun nearby -> AI driver panics
  switchWeapon(sim, 'pistol');
  stepSimulation(sim, { ...IDLE_INPUT, fireHeld: true, fireJustPressed: true }, 0.05);
  stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(aiCar.aiBehavior, 'panic', 'AI driver should panic after nearby player gunfire');
});

test('pedestrians jaywalk mid-block, dodge oncoming cars, and flee gunfire', () => {
  const sim = createWorldSimulation('playing', false);
  const jay = sim.peds.find((p) => p.policy === 'traffic' && p.pedRole === 'jaywalker')!;
  assert.ok(jay);

  // Force mid-block position away from intersections (-72, -24, 24, 72) and ready stateTimer
  jay.sidewalkAxis = 'z';
  jay.homeRoadCoord = 24;
  jay.sidewalkSide = 1;
  jay.x = 24 + 8.7;
  jay.z = 0; // mid-block between -24 and 24
  jay.behaviorState = 'sidewalk';
  jay.stateTimer = 0;
  // Move vehicles out of jaywalk scan range
  for (const v of sim.vehicles) {
    v.x = -500;
    v.z = -500;
  }

  stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(jay.behaviorState, 'jaywalk_check', 'jaywalker should pause and check traffic');

  for (let i = 0; i < 25; i++) {
    stepSimulation(sim, IDLE_INPUT, 0.05);
  }
  assert.equal(jay.behaviorState, 'jaywalk_cross', 'jaywalker should cross once road is clear');

  // Oncoming vehicle triggers dodge
  const car = sim.vehicles[0];
  car.destroyed = false;
  car.speed = 14;
  car.vx = 0;
  car.vz = 14;
  car.yaw = 0;
  car.x = jay.x;
  car.z = jay.z - 5.5;
  stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(jay.behaviorState, 'dodge', 'pedestrian should dodge oncoming fast vehicle');

  // Nearby gunfire triggers panic_flee
  sim.player.x = jay.x + 4;
  sim.player.z = jay.z;
  switchWeapon(sim, 'pistol');
  stepSimulation(sim, { ...IDLE_INPUT, fireHeld: true, fireJustPressed: true }, 0.05);
  stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(jay.behaviorState, 'panic_flee', 'pedestrian should panic flee on nearby gunfire');
});

test('hunger drains over time and Burger Shot, Hotel, and RON Petrol Pump services work', () => {
  const sim = createWorldSimulation('playing', false);
  const startHunger = sim.player.hunger;
  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, forward: true, sprint: true }, 0.05);
  }
  assert.ok(sim.player.hunger < startHunger, 'sprinting should drain player hunger');

  // Burger Shot Diner restores hunger & HP
  const burger = SHOPS.find((s) => s.id === 'shop_burger_shot')!;
  sim.player.x = burger.x;
  sim.player.z = burger.z;
  sim.player.hunger = 25;
  sim.player.hp = 60;
  assert.equal(findNearbyShop(sim)?.id, 'shop_burger_shot');
  const mealRes = purchaseShopItem(sim, 'shop_burger_shot', 'bleeder');
  assert.equal(mealRes.ok, true);
  assert.equal(sim.player.hunger, 80);
  assert.ok(sim.player.hp > 60);

  // Gentry Manor Hotel restores full vitals & advances clock by 6 hours
  const hotel = SHOPS.find((s) => s.id === 'shop_gentry_hotel')!;
  sim.player.x = hotel.x;
  sim.player.z = hotel.z;
  const timeBefore = sim.timeOfDayMinutes;
  const hotelRes = purchaseShopItem(sim, 'shop_gentry_hotel', 'suite_rest');
  assert.equal(hotelRes.ok, true);
  assert.equal(sim.player.hp, 100);
  assert.equal(sim.player.hunger, 100);
  assert.equal(sim.player.stamina, 100);
  assert.equal(sim.timeOfDayMinutes, (timeBefore + 360) % (24 * 60));

  // RON Petrol Station refuels and repairs nearby vehicle
  const gas = SHOPS.find((s) => s.id === 'shop_ron_downtown')!;
  const heroCar = sim.vehicles.find((v) => v.id === 'parked_hero_tailgater')!;
  heroCar.x = gas.x + 2;
  heroCar.z = gas.z;
  heroCar.fuel = 12;
  heroCar.hp = 90;
  sim.player.x = gas.x;
  sim.player.z = gas.z;
  const fuelRes = purchaseShopItem(sim, 'shop_ron_downtown', 'full_service');
  assert.equal(fuelRes.ok, true);
  assert.equal(heroCar.fuel, 100);
  assert.equal(heroCar.hp, heroCar.maxHp);
});

test('every building and shop has a clear street door and can be entered, interacted inside, and exited', () => {
  const sim = createWorldSimulation('playing', false);
  assert.ok(sim.buildings.length >= 40);

  // Verify every shop entrance apron (shop.x, shop.z) is collision-free and not inside any wall
  for (const shop of SHOPS) {
    const col = resolveCircleBuildingsCollision(shop.x, shop.z, 0.55, sim.buildings);
    assert.equal(col.collided, false, `Shop ${shop.id} entrance (${shop.x}, ${shop.z}) should not clip any wall`);
  }

  // Stand at Maze Bank Tower front door and enter
  const maze = sim.buildings.find((b) => b.id === 'maze_spire')!;
  assert.ok(maze);
  sim.player.x = maze.doorX;
  sim.player.z = maze.doorZ;
  assert.equal(findNearbyBuildingDoor(sim)?.id, 'maze_spire');

  const entered = enterBuilding(sim);
  assert.equal(entered, true);
  assert.equal(sim.activeInterior?.buildingId, 'maze_spire');
  assert.equal(sim.player.y, -120);
  assert.equal(buildHudSnapshot(sim).insideBuilding?.name, 'Maze Bank Tower');

  // Walk North to executive safe station & crack safe (+$750)
  const cashBefore = sim.player.cash;
  sim.player.z = -3.8;
  const looted = interactBuildingOrInterior(sim);
  assert.equal(looted, true);
  assert.equal(sim.player.cash, cashBefore + 750);

  // Exit back to Maze Bank Tower street entrance
  const exited = exitBuilding(sim);
  assert.equal(exited, true);
  assert.equal(sim.activeInterior, null);
  assert.ok(Math.hypot(sim.player.x - maze.doorX, sim.player.z - maze.doorZ) < 1.0);

  // Enter Gentry Manor Hotel interior, keep shop available inside, rest, and exit
  const hotel = SHOPS.find((s) => s.id === 'shop_gentry_hotel')!;
  sim.player.x = hotel.x;
  sim.player.z = hotel.z;
  assert.equal(enterBuilding(sim), true);
  assert.equal(findNearbyShop(sim)?.id, 'shop_gentry_hotel');
  sim.player.hp = 45;
  sim.player.hunger = 30;
  sim.player.z = -3.8;
  assert.equal(interactBuildingOrInterior(sim), true);
  assert.equal(sim.player.hp, 100);
  assert.equal(sim.player.hunger, 100);
  assert.equal(interactBuildingOrInterior(sim, true), true);
  assert.equal(sim.activeInterior, null);
});

test('dynamic weather cycles sunny -> overcast -> rainy -> sunny and builds clouds, rain, and wetness', () => {
  const sim = createWorldSimulation('playing', false);
  assert.equal(sim.weather.current, 'sunny');
  assert.equal(sim.weather.autoCycle, true);
  assert.equal(buildHudSnapshot(sim).weather, 'sunny');

  // Auto-cycle transitions from sunny -> overcast after 75s
  for (let i = 0; i < 1510; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.weather.target, 'overcast');
  for (let i = 0; i < 100; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.weather.current, 'overcast');
  assert.ok(sim.weather.cloudCover >= 0.55);
  assert.equal(sim.weather.rainIntensity, 0);

  // Auto-cycle transitions overcast -> rainy after another 75s
  for (let i = 0; i < 1510; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.weather.target, 'rainy');
  for (let i = 0; i < 140; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.weather.current, 'rainy');
  assert.ok(sim.weather.rainIntensity > 0.7);
  assert.ok(sim.weather.wetness > 0.5);

  // Auto-cycle returns rainy -> sunny
  for (let i = 0; i < 1510; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.weather.target, 'sunny');
  for (let i = 0; i < 240; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(sim.weather.current, 'sunny');
  assert.equal(sim.weather.rainIntensity, 0);

  // Manual cycling and auto-cycle toggle
  setWeatherAutoCycle(sim, false);
  assert.equal(sim.weather.autoCycle, false);
  assert.equal(cycleWeatherCondition(sim), 'overcast');
  setWeatherCondition(sim, 'rainy');
  assert.equal(sim.weather.target, 'rainy');
});

test('city includes >= 3 petrol pumps, >= 3 EV charging stations, >= 3 railway stations, and EV mechanics work', () => {
  assert.equal(MAP_LOCATIONS.length, 9);
  const gasStations = SHOPS.filter((s) => s.kind === 'gas');
  const evStations = SHOPS.filter((s) => s.kind === 'charging');
  assert.ok(gasStations.length >= 3, `expected >= 3 petrol pumps, got ${gasStations.length}`);
  assert.ok(evStations.length >= 3, `expected >= 3 EV chargers, got ${evStations.length}`);
  assert.ok(RAILWAY_STATIONS.length >= 3, `expected >= 3 railway stations, got ${RAILWAY_STATIONS.length}`);

  const sim = createWorldSimulation('playing', false);
  const ev = sim.vehicles.find((v) => v.id === 'parked_downtown_ev')!;
  assert.ok(ev, 'Coil Raiden GT EV should be parked at Downtown Supercharger');
  assert.equal(VEHICLE_SPECS[ev.kind].isElectric, true);

  // Enter EV and verify HUD electric flag + battery drain + regen braking
  sim.player.x = ev.x;
  sim.player.y = ev.y;
  sim.player.z = ev.z;
  assert.equal(toggleEnterExitVehicle(sim), true);
  assert.equal(buildHudSnapshot(sim).vehicleIsElectric, true);

  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, forward: true, sprint: true }, 0.05);
  }
  const fuelAfterAccel = ev.fuel;
  assert.ok(fuelAfterAccel < 100, 'EV battery should discharge under acceleration');

  // Heavy regen braking from forward speed should recover slight battery charge
  for (let i = 0; i < 8; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, backward: true, handbrake: true }, 0.05);
  }
  assert.ok(ev.fuel > fuelAfterAccel, 'EV regenerative braking should recover charge');

  // Petrol pump rejects EV; EV Supercharger charges EV & rejects petrol car
  const ltdGas = SHOPS.find((s) => s.id === 'shop_ltd_south')!;
  ev.x = ltdGas.x;
  ev.z = ltdGas.z;
  ev.fuel = 40;
  sim.player.x = ltdGas.x;
  sim.player.z = ltdGas.z;
  assert.equal(purchaseShopItem(sim, 'shop_ltd_south', 'ltd_fuel').ok, false);

  const evCharger = SHOPS.find((s) => s.id === 'shop_ev_downtown')!;
  ev.x = evCharger.x;
  ev.z = evCharger.z;
  sim.player.x = evCharger.x;
  sim.player.z = evCharger.z;
  const chargeRes = purchaseShopItem(sim, 'shop_ev_downtown', 'ev_fast_dt');
  assert.equal(chargeRes.ok, true);
  assert.equal(ev.fuel, 100);

  // Switch out to petrol car and confirm EV charger rejects it
  assert.equal(toggleEnterExitVehicle(sim), true);
  const heroGasCar = sim.vehicles.find((v) => v.id === 'parked_hero_tailgater')!;
  heroGasCar.x = evCharger.x + 1.5;
  heroGasCar.z = evCharger.z;
  ev.x = -500;
  assert.equal(purchaseShopItem(sim, 'shop_ev_downtown', 'ev_fast_dt').ok, false);
});

test('rail loops sample continuously and all 4 railway stations can be entered and interacted inside', () => {
  const sim = createWorldSimulation('playing', false);

  // Verify Express & Freight rail loops wrap cleanly with valid finite coordinates
  for (const loop of [EXPRESS_RAIL_LOOP, FREIGHT_RAIL_LOOP]) {
    const perim = railLoopPerimeter(loop);
    const s0 = sampleRailTrack(loop, 0);
    const sWrap = sampleRailTrack(loop, perim);
    assert.ok(Number.isFinite(s0.x) && Number.isFinite(s0.z) && Number.isFinite(s0.y));
    assert.ok(Math.hypot(s0.x - sWrap.x, s0.z - sWrap.z) < 0.05);
  }

  // Verify every station has a collision-free street entrance door
  for (const st of RAILWAY_STATIONS) {
    const bldg = sim.buildings.find((b) => b.id === `${st.id}_concourse`);
    assert.ok(bldg, `Expected building collider for railway station ${st.id}_concourse`);
    const col = resolveCircleBuildingsCollision(bldg.doorX, bldg.doorZ, 0.5, sim.buildings);
    assert.equal(col.collided, false, `Station ${st.id} door should be clear of walls`);
  }

  // Enter Union Station concourse, redeem commuter voucher (+$125), and exit
  const unionBldg = sim.buildings.find((b) => b.id === 'station_union_concourse')!;
  sim.player.x = unionBldg.doorX;
  sim.player.z = unionBldg.doorZ;
  assert.equal(enterBuilding(sim), true);
  assert.equal(sim.activeInterior?.interiorKind, 'station');
  const cashBefore = sim.player.cash;
  sim.player.z = -3.6;
  assert.equal(interactBuildingOrInterior(sim), true);
  assert.equal(sim.player.cash, cashBefore + 125);
  assert.equal(interactBuildingOrInterior(sim, true), true);
  assert.equal(sim.activeInterior, null);
});

test('electric helicopter (heli_ev) spawns, flies, and charges at EV Supercharger', () => {
  const sim = createWorldSimulation('playing', false);
  const spec = VEHICLE_SPECS.heli_ev;
  assert.equal(spec.isHelicopter, true);
  assert.equal(spec.isElectric, true);

  const evHeli = sim.vehicles.find((v) => v.id === 'parked_ev_heli')!;
  assert.ok(evHeli, 'Expected parked Volatus eVTOL electric helicopter in Downtown');
  sim.player.x = evHeli.x;
  sim.player.y = evHeli.y;
  sim.player.z = evHeli.z;
  assert.equal(toggleEnterExitVehicle(sim), true);
  assert.equal(buildHudSnapshot(sim).vehicleIsElectric, true);
  assert.equal(buildHudSnapshot(sim).vehicleIsHelicopter, true);

  // Climb into the sky (Spacebar = handbrake lift)
  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, handbrake: true, forward: true }, 0.05);
  }
  assert.ok(evHeli.y > 4, `Expected heli_ev altitude > 4m, got ${evHeli.y}`);
  assert.ok(evHeli.fuel < 100, 'Expected electric helicopter battery to discharge during climb');

  // EV Supercharger recharges electric helicopter
  const charger = SHOPS.find((s) => s.id === 'shop_ev_downtown')!;
  evHeli.x = charger.x;
  evHeli.z = charger.z;
  evHeli.y = 0;
  sim.player.x = charger.x;
  sim.player.y = 0;
  sim.player.z = charger.z;
  const chargeRes = purchaseShopItem(sim, 'shop_ev_downtown', 'ev_fast_dt');
  assert.equal(chargeRes.ok, true);
  assert.equal(evHeli.fuel, 100);
});

test('player can steal, take off, fly, glide, and exit parked aeroplanes', () => {
  const sim = createWorldSimulation('playing', false);
  const jet = sim.vehicles.find((v) => v.id === 'parked_lsia_jet')!;
  assert.ok(jet, 'Expected stealable Shamal Jet parked at LSIA');
  assert.equal(VEHICLE_SPECS[jet.kind].isAirplane, true);

  sim.player.x = jet.x;
  sim.player.y = jet.y;
  sim.player.z = jet.z;
  assert.equal(toggleEnterExitVehicle(sim), true);
  const hudOnGround = buildHudSnapshot(sim);
  assert.equal(hudOnGround.vehicleIsAirplane, true);

  // Accelerate down runway and rotate upward (Spacebar = handbrake pitch up)
  for (let i = 0; i < 55; i++) {
    stepSimulation(
      sim,
      { ...IDLE_INPUT, forward: true, handbrake: i > 20 },
      0.05
    );
  }
  const hudInFlight = buildHudSnapshot(sim);
  assert.ok(jet.y > 3, `Expected airplane to climb above runway, got y=${jet.y}`);
  assert.ok(hudInFlight.altitudeFt > 10, `Expected altitudeFt > 10, got ${hudInFlight.altitudeFt}`);
  assert.ok(hudInFlight.speedMph > 30, `Expected airspeed > 30 mph, got ${hudInFlight.speedMph}`);

  // Exit in flight safely sets airborne position
  assert.equal(toggleEnterExitVehicle(sim), true);
  assert.equal(sim.player.inVehicleId, null);
});

test('expanded 36-block city adds rooftop helipads on tall buildings and 20+ retail shops with named owners', () => {
  const sim = createWorldSimulation('playing', false);
  assert.ok(sim.buildings.length >= 70, `Expected >= 70 buildings, got ${sim.buildings.length}`);
  assert.ok(SHOPS.length >= 20, `Expected >= 20 shops across categories, got ${SHOPS.length}`);

  const tallBuildings = sim.buildings.filter((b) => b.height >= 26 && b.style === 'skyscraper');
  assert.ok(tallBuildings.length >= 15, `Expected >= 15 tall skyscrapers, got ${tallBuildings.length}`);
  for (const b of tallBuildings) {
    assert.equal(b.hasHelipad, true, `Expected tall building ${b.id} to have a rooftop helipad`);
  }

  for (const shop of SHOPS) {
    assert.ok(shop.ownerName && shop.ownerName.length > 2, `Shop ${shop.id} missing ownerName`);
    assert.ok(shop.items.length >= 2, `Shop ${shop.id} should stock multiple items`);
  }

  // Buy tailored outfit from Suburban Fashion -> updates protagonist outfitColor & deducts cash
  const fashion = SHOPS.find((s) => s.id === 'shop_suburban_fashion')!;
  const cash0 = sim.player.cash;
  sim.player.x = fashion.x;
  sim.player.z = fashion.z;
  const outfitRes = purchaseShopItem(sim, 'shop_suburban_fashion', fashion.items[0].id);
  assert.equal(outfitRes.ok, true);
  assert.equal(sim.player.cash, cash0 - fashion.items[0].price);
  assert.ok(sim.player.outfitColor !== null, 'Buying clothing should equip outfitColor');

  // Enter Pillbox Pharmacy -> walk inside -> buy trauma medkit
  const pharmacy = SHOPS.find((s) => s.id === 'shop_pillbox_pharmacy')!;
  sim.player.x = pharmacy.x;
  sim.player.z = pharmacy.z;
  assert.equal(enterBuilding(sim), true);
  assert.equal(findNearbyShop(sim)?.id, 'shop_pillbox_pharmacy');
  sim.player.hp = 40;
  sim.player.armor = 0;
  const rxRes = purchaseShopItem(sim, 'shop_pillbox_pharmacy', 'rx_trauma');
  assert.equal(rxRes.ok, true);
  assert.equal(sim.player.hp, 100);
  const braceRes = purchaseShopItem(sim, 'shop_pillbox_pharmacy', 'kevlar_brace');
  assert.equal(braceRes.ok, true);
  assert.ok(sim.player.armor >= 50);
  assert.equal(exitBuilding(sim), true);
});

test('malls and theaters exist with enterable interiors and stocked items', () => {
  const sim = createWorldSimulation('playing', false);
  const malls = SHOPS.filter((s) => s.kind === 'mall');
  const theaters = SHOPS.filter((s) => s.kind === 'theater');
  assert.ok(malls.length >= 2, `Expected >= 2 shopping malls, got ${malls.length}`);
  assert.ok(theaters.length >= 2, `Expected >= 2 movie theaters, got ${theaters.length}`);

  const mall = malls[0];
  sim.player.x = mall.x;
  sim.player.z = mall.z;
  assert.equal(enterBuilding(sim), true);
  assert.equal(sim.activeInterior?.interiorKind, 'shop_mall');
  assert.equal(findNearbyShop(sim)?.id, mall.id);
  const cash0 = sim.player.cash;
  const resMall = purchaseShopItem(sim, mall.id, mall.items[0].id);
  assert.equal(resMall.ok, true);
  assert.ok(sim.player.cash < cash0);
  assert.equal(exitBuilding(sim), true);

  const theater = theaters[0];
  sim.player.x = theater.x;
  sim.player.z = theater.z;
  assert.equal(enterBuilding(sim), true);
  assert.equal(sim.activeInterior?.interiorKind, 'shop_theater');
  addWantedHeat(sim, 85);
  assert.ok(sim.wanted.stars >= 1);
  const resTicket = purchaseShopItem(sim, theater.id, theater.items[0].id);
  assert.equal(resTicket.ok, true);
  assert.equal(exitBuilding(sim), true);
});

test('petrol and electric battery drain slowly under continuous driving', () => {
  const sim = createWorldSimulation('playing', false);
  // Enter parked Tailgater S (petrol) and drive full throttle for 10 seconds
  assert.equal(toggleEnterExitVehicle(sim), true);
  const petrolCar = sim.vehicles.find((v) => v.id === sim.player.inVehicleId)!;
  const startFuel = petrolCar.fuel;
  for (let i = 0; i < 200; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, forward: true }, 0.05);
  }
  const petrolDrop = startFuel - petrolCar.fuel;
  assert.ok(petrolDrop > 0.2 && petrolDrop < 2.0, `Expected slow petrol drop (0.2..2.0), got ${petrolDrop}`);
  assert.equal(toggleEnterExitVehicle(sim), true);

  // Spawn EV car & drive full throttle for 10 seconds
  const evBuy = buyAndDeliverVehicle(sim, 'ev_sedan');
  assert.equal(evBuy.ok, true);
  assert.equal(toggleEnterExitVehicle(sim), true);
  const evCar = sim.vehicles.find((v) => v.id === sim.player.inVehicleId)!;
  const startBatt = evCar.fuel;
  for (let i = 0; i < 200; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, forward: true }, 0.05);
  }
  const battDrop = startBatt - evCar.fuel;
  assert.ok(battDrop > 0.1 && battDrop < 2.0, `Expected slow EV battery drop (0.1..2.0), got ${battDrop}`);
});

test('daily challenges generate 3 unique tasks, track live actions, and award cash rewards', () => {
  const sim = createWorldSimulation('playing', false);
  const initial = buildHudSnapshot(sim).dailyChallenges;
  assert.equal(initial.length, 3, 'Should generate exactly 3 daily challenges');
  assert.equal(new Set(initial.map((c) => c.kind)).size, 3, 'All 3 generated challenges must be unique');

  // Pin deterministic challenges for verifying live tracking & cash reward payout
  sim.dailyChallenges = [
    {
      id: 'test_steal',
      kind: 'steal_luxury',
      title: 'Steal 2 luxury vehicles',
      description: 'Steal 2 luxury vehicles',
      progress: 0,
      target: 2,
      rewardCash: 2500,
      completed: false,
    },
    {
      id: 'test_escape',
      kind: 'escape_wanted_3',
      title: 'Escape 3-star wanted level',
      description: 'Escape 3-star wanted level',
      progress: 0,
      target: 1,
      rewardCash: 3500,
      completed: false,
    },
    {
      id: 'test_shop',
      kind: 'shop_buy',
      title: 'Buy 2 items from Los Solis shops',
      description: 'Buy 2 items',
      progress: 0,
      target: 2,
      rewardCash: 1500,
      completed: false,
    },
  ];

  // 1. Steal 2 distinct luxury vehicles (parked / traffic sports & supercars)
  const cashBefore = sim.player.cash;
  const lux1 = sim.vehicles.find(
    (v) =>
      (v.kind === 'super' || v.kind === 'sports' || v.kind === 'ev_super') &&
      !v.id.startsWith('parked_hero_')
  )!;
  const lux2 = sim.vehicles.find(
    (v) =>
      v.id !== lux1.id &&
      (v.kind === 'super' || v.kind === 'sports' || v.kind === 'ev_super') &&
      !v.id.startsWith('parked_hero_')
  )!;
  assert.ok(lux1 && lux2, 'Expected at least 2 stealable luxury vehicles');

  sim.player.x = lux1.x;
  sim.player.y = lux1.y;
  sim.player.z = lux1.z;
  assert.equal(toggleEnterExitVehicle(sim), true);
  assert.equal(sim.dailyChallenges[0].progress, 1);
  assert.equal(toggleEnterExitVehicle(sim), true);

  sim.player.x = lux2.x;
  sim.player.y = lux2.y;
  sim.player.z = lux2.z;
  assert.equal(toggleEnterExitVehicle(sim), true);
  assert.equal(sim.dailyChallenges[0].completed, true);
  assert.equal(sim.player.cash, cashBefore + 2500, 'Completing steal_luxury should award $2,500');
  assert.equal(toggleEnterExitVehicle(sim), true);

  // 2. Reach 3-star wanted level & hide inside building out of police sight until wanted clears
  addWantedHeat(sim, 260);
  assert.ok(sim.wanted.stars >= 3);
  const cashBeforeEscape = sim.player.cash;
  sim.player.x = SHOPS[0].x;
  sim.player.z = SHOPS[0].z;
  assert.equal(enterBuilding(sim), true);
  for (let i = 0; i < 650 && sim.wanted.stars > 0; i++) {
    stepSimulation(sim, IDLE_INPUT, 0.05);
  }
  assert.equal(sim.wanted.stars, 0, 'Wanted stars should clear when hidden out of sight');
  assert.equal(sim.dailyChallenges[1].completed, true);
  assert.equal(sim.player.cash, cashBeforeEscape + 3500);
  assert.equal(exitBuilding(sim), true);

  // 3. Refresh challenges creates a fresh set of 3 incomplete tasks
  const refreshed = refreshDailyChallenges(sim);
  assert.equal(refreshed.length, 3);
  assert.ok(refreshed.every((c) => !c.completed && c.progress === 0));
});

test('global Earth places, expanded malls, and 4 new missions are grounded cleanly', () => {
  assert.equal(MISSIONS.length, 4);
  assert.equal(EARTH_PLACES.length, 12);
  const malls = SHOPS.filter((s) => s.kind === 'mall');
  assert.ok(malls.length >= 6, `Expected at least 6 malls, got ${malls.length}`);

  for (const place of EARTH_PLACES) {
    assert.ok(Math.abs(place.x) <= 4600 && Math.abs(place.z) <= 4200, `${place.id} inside world bounds`);
    assert.ok(groundHeightAt(place.x, place.z) >= 0, `${place.id} stands above sea level`);
  }

  const sim = createWorldSimulation('playing', true);
  assert.equal(buildHudSnapshot(sim).missionTitle, MISSIONS[0].title);
  fastTravelToLocation(sim, EARTH_PLACES[0].x, EARTH_PLACES[0].z, EARTH_PLACES[0].name);
  assert.ok(sim.player.y >= 0, 'Fast-travel to Eiffel Tower lands on solid dry ground');
});

test('hand-opened doors trigger 0.55s swing transition before entering and exiting buildings', () => {
  const sim = createWorldSimulation('playing', false);
  const maze = sim.buildings.find((b) => b.id === 'maze_spire')!;
  sim.player.x = maze.doorX;
  sim.player.z = maze.doorZ;
  const getDoor = () => sim.doorTransition;
  const getInterior = () => sim.activeInterior;

  assert.equal(startDoorInteractTransition(sim), true);
  assert.ok(getDoor(), 'Door transition should start immediately');
  assert.equal(getDoor()?.mode, 'enter');
  assert.equal(getInterior(), null, 'Player should wait for hand-opened door swing before entering');

  // Step halfway through 0.55s transition -> door is opening
  for (let i = 0; i < 6; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.ok((getDoor()?.openProgress ?? 0) > 0.3);
  assert.equal(getInterior(), null);

  // Finish door transition -> enters multi-floor interior
  for (let i = 0; i < 10; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(getDoor(), null);
  assert.equal(getInterior()?.buildingId, 'maze_spire');
  assert.equal(getInterior()?.totalFloors, computeBuildingFloorCount(maze.height, maze.interiorKind));

  // Stand at Floor 1 South exit door and open door to street
  sim.player.z = 3.8;
  assert.equal(startDoorInteractTransition(sim), true);
  assert.equal(getDoor()?.mode, 'exit');
  for (let i = 0; i < 15; i++) stepSimulation(sim, IDLE_INPUT, 0.05);
  assert.equal(getInterior(), null);
});

test('multi-floor buildings support switchback stairs, East elevator rides, rooftop helipad exit, and counter NPCs', () => {
  const sim = createWorldSimulation('playing', false);
  const maze = sim.buildings.find((b) => b.id === 'maze_spire')!;
  assert.ok(computeBuildingFloorCount(maze.height, maze.interiorKind) >= 8);

  sim.player.x = maze.doorX;
  sim.player.z = maze.doorZ;
  assert.equal(enterBuilding(sim), true);
  assert.equal(sim.activeInterior?.currentFloor, 1);

  // 1. Climb West switchback stairs from Floor 1 (+3.95) to Floor 2 (-3.95)
  const expectedFloor2Y = interiorFloorYAt(-8.1, -3.95, INTERIOR_BASE_Y + 4.2, sim.activeInterior!.totalFloors);
  assert.ok(Math.abs(expectedFloor2Y - (INTERIOR_BASE_Y + INTERIOR_FLOOR_HEIGHT)) < 0.05);

  sim.player.x = -8.1;
  sim.player.z = 3.95;
  sim.player.yaw = Math.PI; // face North along stair flight 1 -> 2
  for (let i = 0; i < 60; i++) {
    stepSimulation(sim, { ...IDLE_INPUT, forward: true, sprint: true }, 0.05);
  }
  assert.equal(sim.activeInterior?.currentFloor, 2, 'Walking up West stairwell should reach Floor 2');
  assert.ok(sim.player.y >= INTERIOR_BASE_Y + INTERIOR_FLOOR_HEIGHT - 0.5);

  // 2. Meet Table/Counter NPC on Floor 2 & claim floor perk
  sim.player.x = 0;
  sim.player.z = -3.4;
  sim.player.y = INTERIOR_BASE_Y + INTERIOR_FLOOR_HEIGHT;
  stepSimulation(sim, IDLE_INPUT, 0.05);
  const hudFloor2 = buildHudSnapshot(sim);
  assert.equal(hudFloor2.insideBuilding?.nearCounterNpc, true);
  assert.ok(hudFloor2.insideBuilding?.counterNpc);

  const greetRes = interactWithCounterNpc(sim, 'greet');
  assert.equal(greetRes.ok, true);
  const cashBefore = sim.player.cash;
  const perkRes = interactWithCounterNpc(sim, 'perk');
  assert.equal(perkRes.ok, true);
  assert.ok(sim.player.cash > cashBefore, 'Floor 2 Counter NPC perk should grant cash bonus');

  // 3. Ride East Elevator to Floor 4
  assert.equal(selectInteriorElevatorFloor(sim, 4), true);
  let sawChime = false;
  for (let i = 0; i < 65; i++) {
    stepSimulation(sim, IDLE_INPUT, 0.05);
    if (sim.events.some((ev) => ev.type === 'elevator_chime')) sawChime = true;
  }
  assert.equal(sawChime, true, 'Arriving at elevator floor should emit elevator_chime');
  assert.equal(sim.activeInterior?.currentFloor, 4);
  assert.equal(sim.activeInterior?.elevatorFloor, 4);

  // 4. Take Elevator directly to Roof Helipad on tall skyscraper
  assert.equal(sim.activeInterior?.hasHelipad, true);
  assert.equal(selectInteriorElevatorFloor(sim, 'roof'), true);
  for (let i = 0; i < 120 && sim.activeInterior !== null; i++) {
    stepSimulation(sim, IDLE_INPUT, 0.05);
  }
  assert.equal(sim.activeInterior, null, 'Roof elevator should exit onto rooftop helipad');
  assert.equal(sim.player.y, maze.height, 'Player should stand atop skyscraper roof height');

  // 5. Enter retail shop -> greet counter clerk & open shop catalog via NPC dialog
  const burger = SHOPS.find((s) => s.id === 'shop_burger_shot')!;
  sim.player.x = burger.x;
  sim.player.z = burger.z;
  sim.player.y = groundHeightAt(burger.x, burger.z);
  assert.equal(enterBuilding(sim), true);
  const shopNpcRes = interactWithCounterNpc(sim, 'shop');
  assert.equal(shopNpcRes.ok, true);
  assert.equal(shopNpcRes.openShop?.id, 'shop_burger_shot');
  assert.equal(exitBuilding(sim), true);
});






