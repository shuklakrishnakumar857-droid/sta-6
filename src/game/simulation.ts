import {
  INTERIOR_BASE_Y,
  INTERIOR_FLOOR_HEIGHT,
  clamp,
  computeBuildingFloorCount,
  forwardFromYaw,
  generateCityBuildings,
  groundHeightAt,
  interiorFloorYAt,
  isInOcean,
  lerpAngle,
  nearestLocationName,
  normalizeAngle,
  raycastBuildings,
  resolveCircleBuildingsCollision,
  starsFromHeat,
} from './cityMath';
import {
  EARTH_PLACES,
  MAP_LOCATIONS,
  MISSIONS,
  RADIO_STATIONS,
  ROAD_COORDS,
  ROAD_COORDS_X,
  ROAD_COORDS_Z,
  SHOPS,
  VEHICLE_SPECS,
  WEAPON_ORDER,
  WEAPONS,
  WORLD_HALF_EXTENT,
} from './constants';
import {
  EXPRESS_RAIL_LOOP,
  FREIGHT_RAIL_LOOP,
  railLoopPerimeter,
  sampleRailTrack,
} from './railNetwork';
import type {
  ActiveInteriorState,
  ActiveMissionState,
  BuildingBox,
  BuildingInteriorKind,
  CameraViewMode,
  DailyChallenge,
  DailyChallengeKind,
  DeskNpcAction,
  DeskNpcInfo,
  DoorTransitionState,
  GameModeState,
  GameOutcome,
  HudDensityMode,
  HudSnapshot,
  InputSnapshot,
  MapLocationDef,
  PedState,
  PickupState,
  PlayerState,
  ProjectileState,
  ProtagonistId,
  RunStats,
  ShopDef,
  SimEvent,
  SmsMessage,
  TrafficSignalPhase,
  VehicleKind,
  VehicleState,
  WantedState,
  WeaponId,
  WeatherCondition,
  WeatherState,
} from './types';

export interface WorldSimulation {
  mode: GameModeState;
  outcome: GameOutcome;
  hudDensityMode: HudDensityMode;
  activeProtagonist: ProtagonistId;
  wastedDelayTimer: number;
  buildings: BuildingBox[];
  activeInterior: ActiveInteriorState | null;
  doorTransition: DoorTransitionState | null;
  player: PlayerState;
  wanted: WantedState;
  vehicles: VehicleState[];
  ownedVehicles: VehicleKind[];
  smsMessages: SmsMessage[];
  peds: PedState[];
  projectiles: ProjectileState[];
  pickups: PickupState[];
  mission: ActiveMissionState;
  allMissionsCleared: boolean;
  waypoint: { x: number; z: number; name: string } | null;
  radioIndex: number;
  cameraMode: CameraViewMode;
  timeOfDayMinutes: number;
  weather: WeatherState;
  trafficPhase: TrafficSignalPhase;
  trafficTimer: number;
  muted: boolean;
  stats: RunStats;
  hitstopTimer: number;
  trauma: number;
  bannerText: string | null;
  bannerTone: 'gold' | 'crimson' | 'cyan';
  bannerTimer: number;
  nextProjectileId: number;
  policeSpawnTimer: number;
  lastThreatTimer: number;
  lastThreatX: number;
  lastThreatZ: number;
  streetPopTimer: number;
  trainExpressDists: number[];
  trainFreightDists: number[];
  dailyChallenges: DailyChallenge[];
  challengedVehicleIds: string[];
  chasePeakStars: number;
  events: SimEvent[];
}

interface ChallengeTemplate {
  kind: DailyChallengeKind;
  title: string;
  description: string;
  target: number;
  rewardCash: number;
}

const DAILY_CHALLENGE_POOL: readonly ChallengeTemplate[] = [
  {
    kind: 'steal_luxury',
    title: 'Steal 2 luxury vehicles',
    description: 'Steal or hijack 2 supercars, sports coupes, EV supercars, or executive choppers.',
    target: 2,
    rewardCash: 2500,
  },
  {
    kind: 'escape_wanted_3',
    title: 'Escape 3-star wanted level',
    description: 'Reach 3+ LSPD wanted stars and lose police pursuit until heat reaches zero.',
    target: 1,
    rewardCash: 3500,
  },
  {
    kind: 'shop_buy',
    title: 'Buy 2 items from Los Solis shops',
    description: 'Purchase gear, food, fuel, or cinema tickets from local shopkeepers.',
    target: 2,
    rewardCash: 1500,
  },
  {
    kind: 'takedowns',
    title: 'Neutralize 3 hostile targets',
    description: 'Take down 3 active combat threats or rival enforcers across the city.',
    target: 3,
    rewardCash: 2200,
  },
  {
    kind: 'air_altitude',
    title: 'Climb to 150 ft altitude',
    description: 'Pilot any electric helicopter or aeroplane above 150 ft above ground.',
    target: 1,
    rewardCash: 2800,
  },
  {
    kind: 'complete_contract',
    title: 'Complete 1 heist contract',
    description: 'Finish an active Los Solis story contract for full payout.',
    target: 1,
    rewardCash: 3200,
  },
  {
    kind: 'escape_wanted_2',
    title: 'Evade a 2-star LSPD chase',
    description: 'Trigger 2+ wanted stars and slip off LSPD radar until clear.',
    target: 1,
    rewardCash: 1800,
  },
];

let challengeSeq = 1;

export function generateDailyChallenges(): DailyChallenge[] {
  const pool = [...DAILY_CHALLENGE_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, 3).map((tpl, idx) => ({
    id: `dc_${challengeSeq++}_${idx}_${tpl.kind}`,
    kind: tpl.kind,
    title: tpl.title,
    description: tpl.description,
    progress: 0,
    target: tpl.target,
    rewardCash: tpl.rewardCash,
    completed: false,
  }));
}

export function refreshDailyChallenges(sim: WorldSimulation): DailyChallenge[] {
  sim.dailyChallenges = generateDailyChallenges();
  sim.challengedVehicleIds = [];
  sim.chasePeakStars = sim.wanted.stars;
  sim.bannerText = 'DAILY CHALLENGES REFRESHED · 3 NEW TASKS';
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.6;
  return sim.dailyChallenges.map((c) => ({ ...c }));
}

function progressDailyChallenge(
  sim: WorldSimulation,
  kind: DailyChallengeKind,
  delta = 1
): void {
  for (const c of sim.dailyChallenges) {
    if (c.completed || c.kind !== kind) continue;
    c.progress = Math.min(c.target, c.progress + delta);
    if (c.progress >= c.target) {
      c.completed = true;
      sim.player.cash += c.rewardCash;
      sim.stats.cashEarned += c.rewardCash;
      sim.bannerText = `CHALLENGE COMPLETE · +$${c.rewardCash.toLocaleString()}`;
      sim.bannerTone = 'gold';
      sim.bannerTimer = 3.2;
      sim.events.push({ type: 'pickup', x: sim.player.x, y: sim.player.y + 0.8, z: sim.player.z });
      pushSms(
        sim,
        'Los Solis Daily',
        `Completed: ${c.title}`,
        `Challenge cleared! +$${c.rewardCash.toLocaleString()} deposited to your Maze Bank wallet.`
      );
    }
  }
}

function nearestRoadFromList(val: number, list: readonly number[]): number {
  let best = list[0];
  let bestDist = Infinity;
  for (const r of list) {
    const d = Math.abs(val - r);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

function nearestRoadX(val: number): number {
  return nearestRoadFromList(val, ROAD_COORDS_X);
}

function nearestRoadZ(val: number): number {
  return nearestRoadFromList(val, ROAD_COORDS_Z);
}

function createInitialVehicles(): VehicleState[] {
  const list: VehicleState[] = [];
  const addVeh = (
    id: string,
    kind: VehicleKind,
    x: number,
    z: number,
    yaw: number,
    occupant: VehicleState['occupant'],
    colorIdx = 0,
    trafficLaneIndex = 0,
    trafficDir: 1 | -1 = 1,
    aiTargetSpeed = 12.0,
    initialY?: number
  ) => {
    const spec = VEHICLE_SPECS[kind];
    list.push({
      id,
      kind,
      name: spec.name,
      color: spec.primaryColors[colorIdx % spec.primaryColors.length],
      x,
      y: initialY ?? groundHeightAt(x, z),
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      steerAngle: 0,
      speed: occupant === 'traffic' ? aiTargetSpeed * 0.65 : 0,
      wheelSpin: 0,
      rotorSpeed: 0,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      occupant,
      trafficLaneIndex,
      trafficDir,
      sirenOn: false,
      sirenPhase: 0,
      destroyed: false,
      explodeTimer: 0,
      hitFlash: 0,
      aiFireCooldown: 1.5,
      aiBehavior: 'cruise',
      aiTargetSpeed,
      aiTargetYaw: yaw,
      aiTurnCooldown: 0.8 + (list.length % 4) * 0.4,
      aiHonkCooldown: 0,
      aiPanicTimer: 0,
      isBraking: false,
      fuel: occupant === 'traffic' ? 75 : 88,
      maxFuel: 100,
    });
  };

  // Hero parked glossy black Obey Tailgater S on right side of protagonist at Vinewood Hills Overlook (-2.0, -145.5)
  addVeh('parked_hero_tailgater', 'tailgater', -5.8, -142.2, -0.45, 'none', 0);
  // Real GTA V multi-class vehicles parked across Downtown & all 9 regional locations
  addVeh('parked_hero_comet', 'sports', 27.0, 34.5, Math.PI, 'none', 0);
  addVeh('parked_downtown_turismo', 'super', -20.5, 16.0, 0, 'none', 0);
  addVeh('parked_muscle_plaza', 'muscle', -28.0, 22, 0, 'none', 1);
  addVeh('parked_suv_beach', 'suv', -20.5, 76, Math.PI * 0.5, 'none', 2);
  addVeh('parked_sports_hills', 'sports', 5.0, -76, Math.PI, 'none', 1);
  addVeh('parked_sedan_port', 'sedan', 76.0, 12, 0, 'none', 2);
  addVeh('parked_police_precinct', 'police', -68.0, -28, Math.PI * 0.5, 'none', 0);

  // Regional hub vehicles across the 100 km² map
  addVeh('parked_airport_comet', 'super', -2788, 2515, 0, 'none', 1);
  addVeh('parked_port_muscle', 'muscle', 2814, 2515, Math.PI, 'none', 2);
  addVeh('parked_vespucci_bike', 'bike', -2594, 3668, 0.25, 'none', 0);
  addVeh('parked_vespucci_suv', 'suv', -2586, 3685, Math.PI * 0.5, 'none', 1);
  addVeh('parked_observatory_sports', 'sports', 320, -1788, Math.PI, 'none', 3);
  addVeh('parked_sandy_offroad', 'offroad', 2814, -2586, -Math.PI * 0.5, 'none', 0);
  addVeh('parked_zancudo_armored', 'armored', -3640, -915, Math.PI * 0.5, 'none', 0);
  addVeh('parked_chiliad_offroad', 'offroad', -392, -3395, 0.3, 'none', 1);
  addVeh('parked_chiliad_bike', 'bike', -406, -3394, -0.2, 'none', 2);
  addVeh('parked_paleto_sedan', 'tailgater', -2790, -3945, Math.PI * 0.5, 'none', 1);

  // Electric Vehicles & Electric Helicopter parked at EV Supercharger hubs & Downtown
  addVeh('parked_downtown_ev', 'ev_sedan', 26.2, 89.2, Math.PI, 'none', 0);
  addVeh('parked_lsia_ev', 'ev_super', -2634, 2366, 0, 'none', 0);
  addVeh('parked_vespucci_ev', 'ev_suv', -2474, 3622, Math.PI * 0.5, 'none', 0);
  addVeh('parked_ev_heli', 'heli_ev', 13.5, 96, Math.PI, 'none', 0);

  // Flyable Helicopters parked at Overlook, Helipads, Skyscraper Roofs & Airfields (stealable or buyable)
  addVeh('parked_overlook_heli', 'heli', 5.8, -138.8, -0.35, 'none', 0);
  addVeh('parked_downtown_heli', 'heli', 48, 96, Math.PI, 'none', 1);
  addVeh('parked_mazebank_heli', 'heli_exec', -4, -4, 0, 'none', 0, 0, 1, 12.0, 58);
  addVeh('parked_usbank_evheli', 'heli_ev', -95, 247, 0, 'none', 1, 0, 1, 12.0, 78);
  addVeh('parked_lsia_heli', 'heli', -2750, 2390, Math.PI * 0.5, 'none', 0);
  addVeh('parked_zancudo_heli', 'heli_exec', -3610, -875, Math.PI * 0.4, 'none', 1);
  addVeh('parked_sandy_heli', 'heli', 2835, -2545, -Math.PI * 0.5, 'none', 1);

  // Stealable & Flyable Aeroplanes parked on Runways & Hangar Aprons
  addVeh('parked_lsia_jet', 'plane_jet', -2765, 2500, -Math.PI * 0.5, 'none', 0);
  addVeh('parked_lsia_jet2', 'plane_jet', -2920, 2475, 0, 'none', 1);
  addVeh('parked_sandy_bush', 'plane_bush', 2830, -2625, -Math.PI * 0.5, 'none', 0);
  addVeh('parked_paleto_bush', 'plane_bush', -2760, -3925, 0, 'none', 1);
  addVeh('parked_zancudo_lazer', 'plane_fighter', -3660, -885, -Math.PI * 0.5, 'none', 0);

  // Ambient cruising traffic in right-hand lanes across Downtown & Midtown avenues
  const trafficTemplates: Array<{
    kind: VehicleKind;
    roadCoord: number;
    pos: number;
    axis: 'x' | 'z';
    dir: 1 | -1;
    color: number;
    speed: number;
  }> = [
    { kind: 'sedan', roadCoord: -72, pos: -48, axis: 'z', dir: 1, color: 0, speed: 11.2 },
    { kind: 'ev_sedan', roadCoord: -24, pos: -56, axis: 'z', dir: -1, color: 1, speed: 14.5 },
    { kind: 'suv', roadCoord: 24, pos: -8, axis: 'z', dir: 1, color: 1, speed: 10.8 },
    { kind: 'muscle', roadCoord: 72, pos: 42, axis: 'z', dir: -1, color: 2, speed: 13.4 },
    { kind: 'tailgater', roadCoord: -24, pos: 140, axis: 'z', dir: 1, color: 1, speed: 12.6 },
    { kind: 'bike', roadCoord: 24, pos: 110, axis: 'z', dir: -1, color: 0, speed: 15.0 },
    { kind: 'ev_suv', roadCoord: -72, pos: 48, axis: 'x', dir: 1, color: 0, speed: 11.5 },
    { kind: 'ev_super', roadCoord: -24, pos: -42, axis: 'x', dir: -1, color: 0, speed: 14.8 },
    { kind: 'suv', roadCoord: 24, pos: 10, axis: 'x', dir: 1, color: 0, speed: 11.5 },
    { kind: 'muscle', roadCoord: 120, pos: -62, axis: 'x', dir: -1, color: 0, speed: 13.0 },
    { kind: 'offroad', roadCoord: 168, pos: 36, axis: 'x', dir: 1, color: 2, speed: 11.0 },
    { kind: 'sedan', roadCoord: -120, pos: 96, axis: 'z', dir: -1, color: 1, speed: 12.0 },
  ];

  trafficTemplates.forEach((t, idx) => {
    const roadCoord = t.roadCoord;
    if (t.axis === 'z') {
      const yaw = t.dir > 0 ? 0 : Math.PI;
      // Right-hand lane relative to travel yaw: (-cos(yaw), sin(yaw)) * 3.1
      const x = roadCoord - Math.cos(yaw) * 3.1;
      const z = t.pos;
      addVeh(`traffic_${idx}`, t.kind, x, z, yaw, 'traffic', t.color, idx % 4, t.dir, t.speed);
    } else {
      const yaw = t.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      const x = t.pos;
      const z = roadCoord + Math.sin(yaw) * 3.1;
      addVeh(`traffic_${idx}`, t.kind, x, z, yaw, 'traffic', t.color, idx % 4, t.dir, t.speed);
    }
  });

  return list;
}

function makeCivilianPed(
  id: string,
  roadCoord: number,
  alongPos: number,
  axis: 'x' | 'z',
  side: 1 | -1,
  dir: 1 | -1,
  role: PedState['pedRole'],
  shirtColor: number,
  pantsColor: number,
  seedIdx: number
): PedState {
  const sidewalkOffset = side * 8.7;
  const x = axis === 'z' ? roadCoord + sidewalkOffset : alongPos;
  const z = axis === 'z' ? alongPos : roadCoord + sidewalkOffset;
  const yaw =
    axis === 'z'
      ? dir > 0
        ? 0
        : Math.PI
      : dir > 0
        ? Math.PI * 0.5
        : -Math.PI * 0.5;
  const baseSpeed =
    role === 'commuter' ? 2.6 : role === 'jaywalker' ? 2.4 : role === 'shopper' ? 1.9 : 1.75;

  return {
    id,
    policy: 'traffic',
    x,
    y: groundHeightAt(x, z),
    z,
    vx: 0,
    vz: 0,
    yaw,
    hp: 60,
    maxHp: 60,
    speed: baseSpeed,
    walkPhase: seedIdx * 0.7,
    alive: true,
    koTimer: 0,
    hitFlash: 0,
    attackState: 'idle',
    attackTimer: 0,
    strafeSign: seedIdx % 2 === 0 ? 1 : -1,
    shirtColor,
    pantsColor,
    wanderAngle: yaw,
    wanderTimer: 2 + (seedIdx % 3),
    pedRole: role,
    behaviorState: 'sidewalk',
    stateTimer:
      role === 'jaywalker'
        ? 2.2 + (seedIdx % 4) * 0.9
        : role === 'shopper'
          ? 3.0 + (seedIdx % 3) * 1.1
          : 4.5 + (seedIdx % 4),
    homeRoadCoord: roadCoord,
    sidewalkAxis: axis,
    sidewalkDir: dir,
    sidewalkSide: side,
    crossTargetX: x,
    crossTargetZ: z,
    reactCooldown: 0,
  };
}

function createInitialPeds(): PedState[] {
  const peds: PedState[] = [];
  const shirts = [0xe11d48, 0x0284c7, 0xd97706, 0x10b981, 0xf4f4f5, 0x7c3aed, 0xf97316, 0x14b8a6];
  const pants = [0x1e293b, 0x334155, 0x3f3f46, 0x172554];

  // 24 pedestrians distributed along Downtown sidewalks (commuters, strollers, jaywalkers, shoppers)
  const spots: Array<{
    roadIdx: number;
    along: number;
    axis: 'x' | 'z';
    side: 1 | -1;
    dir: 1 | -1;
    role: PedState['pedRole'];
  }> = [
    { roadIdx: 1, along: -48, axis: 'z', side: 1, dir: 1, role: 'jaywalker' },
    { roadIdx: 1, along: 4, axis: 'z', side: -1, dir: 1, role: 'commuter' },
    { roadIdx: 1, along: 44, axis: 'z', side: 1, dir: -1, role: 'shopper' },
    { roadIdx: 2, along: -52, axis: 'z', side: -1, dir: 1, role: 'commuter' },
    { roadIdx: 2, along: -4, axis: 'z', side: 1, dir: -1, role: 'jaywalker' },
    { roadIdx: 2, along: 48, axis: 'z', side: -1, dir: 1, role: 'stroller' },
    { roadIdx: 0, along: -44, axis: 'z', side: 1, dir: 1, role: 'commuter' },
    { roadIdx: 0, along: 8, axis: 'z', side: 1, dir: -1, role: 'jaywalker' },
    { roadIdx: 0, along: 52, axis: 'z', side: -1, dir: -1, role: 'stroller' },
    { roadIdx: 3, along: -46, axis: 'z', side: -1, dir: 1, role: 'shopper' },
    { roadIdx: 3, along: 6, axis: 'z', side: -1, dir: -1, role: 'commuter' },
    { roadIdx: 3, along: 46, axis: 'z', side: 1, dir: -1, role: 'jaywalker' },
    { roadIdx: 1, along: -46, axis: 'x', side: 1, dir: 1, role: 'commuter' },
    { roadIdx: 1, along: 4, axis: 'x', side: -1, dir: -1, role: 'jaywalker' },
    { roadIdx: 1, along: 50, axis: 'x', side: 1, dir: -1, role: 'stroller' },
    { roadIdx: 2, along: -50, axis: 'x', side: -1, dir: 1, role: 'shopper' },
    { roadIdx: 2, along: -6, axis: 'x', side: 1, dir: 1, role: 'commuter' },
    { roadIdx: 2, along: 46, axis: 'x', side: -1, dir: -1, role: 'jaywalker' },
    { roadIdx: 0, along: -44, axis: 'x', side: 1, dir: 1, role: 'stroller' },
    { roadIdx: 0, along: 44, axis: 'x', side: 1, dir: -1, role: 'commuter' },
    { roadIdx: 3, along: -48, axis: 'x', side: -1, dir: 1, role: 'commuter' },
    { roadIdx: 3, along: 8, axis: 'x', side: -1, dir: -1, role: 'stroller' },
    { roadIdx: 2, along: -64, axis: 'z', side: 1, dir: 1, role: 'commuter' },
    { roadIdx: 1, along: 62, axis: 'x', side: -1, dir: -1, role: 'shopper' },
  ];

  spots.forEach((s, i) => {
    peds.push(
      makeCivilianPed(
        `civ_${i}`,
        ROAD_COORDS[s.roadIdx],
        s.along,
        s.axis,
        s.side,
        s.dir,
        s.role,
        shirts[i % shirts.length],
        pants[i % pants.length],
        i
      )
    );
  });

  return peds;
}

function createInitialPickups(): PickupState[] {
  const defs: Array<{ id: string; kind: PickupState['kind']; x: number; z: number; value: number }> = [
    { id: 'pk_cash_1', kind: 'cash', x: 8, z: 12, value: 500 },
    { id: 'pk_cash_2', kind: 'cash', x: -48, z: 24, value: 750 },
    { id: 'pk_cash_3', kind: 'cash', x: 72, z: -24, value: 1000 },
    { id: 'pk_hp_1', kind: 'health', x: 16, z: -24, value: 45 },
    { id: 'pk_hp_2', kind: 'health', x: -72, z: 72, value: 45 },
    { id: 'pk_armor_1', kind: 'armor', x: -24, z: -24, value: 60 },
    { id: 'pk_armor_2', kind: 'armor', x: 48, z: 72, value: 60 },
    { id: 'pk_ammo_1', kind: 'ammo', x: 24, z: -48, value: 60 },
    { id: 'pk_ammo_2', kind: 'ammo', x: -48, z: 72, value: 60 },
  ];

  return defs.map((d) => ({
    ...d,
    y: groundHeightAt(d.x, d.z),
    collected: false,
    respawnTimer: 0,
  }));
}

export function createWorldSimulation(mode: GameModeState = 'title', startWithHeist = false): WorldSimulation {
  // Spawn at Vinewood Hills Dirt Overlook facing South (+Z) toward misty Downtown Los Solis skyline
  const spawnX = -2.0;
  const spawnZ = -145.5;
  const sim: WorldSimulation = {
    mode,
    outcome: 'none',
    hudDensityMode: 'minimal_gta',
    activeProtagonist: 'jason',
    wastedDelayTimer: 0,
    buildings: generateCityBuildings(),
    activeInterior: null,
    doorTransition: null,
    player: {
      x: spawnX,
      y: groundHeightAt(spawnX, spawnZ),
      z: spawnZ,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0, // Facing South (+Z) over the striped barricades directly at the Downtown skyline
      hp: 100,
      maxHp: 100,
      armor: 55,
      maxArmor: 100,
      stamina: 100,
      maxStamina: 100,
      cash: 4500,
      grounded: true,
      walkPhase: 0,
      squashY: 1,
      inVehicleId: null,
      weaponId: 'fists',
      ammo: {
        fists: -1,
        pistol: 96,
        smg: 150,
        rpg: 5,
      },
      fireCooldown: 0,
      hitFlash: 0,
      invulnTimer: 0,
      hunger: 88,
      maxHunger: 100,
    },
    wanted: {
      stars: 0,
      heat: 0,
      decayTimer: 0,
      spottedByPolice: false,
    },
    vehicles: createInitialVehicles(),
    ownedVehicles: ['tailgater', 'sports'],
    smsMessages: [
      {
        id: 'sms_lucia_1',
        sender: 'Lucia Caminos',
        title: 'Vinewood & Leonida Run',
        body: 'Eyes on Downtown from the overlook. Press [C] anytime to swap between us, or check Eyefind on iFruit for new rides & Leonida Social.',
        time: '09:14',
        unread: true,
      },
      {
        id: 'sms_lester_1',
        sender: 'Lester Crest',
        title: 'Downtown Skyline Window',
        body: 'You are overlooking Vinewood Canyon. Grab the Tailgater S beside you, open Eyefind on your iFruit to order rides, or hit Legion Sq for the first boost.',
        time: '09:12',
        unread: true,
      },
      {
        id: 'sms_mechanic_1',
        sender: 'Johnny (Mechanic)',
        title: 'Garage On Standby',
        body: 'Tailgater S & Comet GT are insured and ready. Call me anytime from Contacts to deliver any car you own straight to your road.',
        time: '08:55',
        unread: true,
      },
    ],
    peds: createInitialPeds(),
    projectiles: [],
    pickups: createInitialPickups(),
    mission: {
      index: 0,
      phase: startWithHeist ? 'in_progress' : 'goto_start',
      progress: 0,
      targetCount: MISSIONS[0].targetCount,
      timer: 0,
    },
    allMissionsCleared: false,
    waypoint: null,
    radioIndex: 0,
    cameraMode: 'chase',
    timeOfDayMinutes: 9 * 60 + 15, // 9:15 AM golden-morning California haze
    weather: {
      current: 'sunny',
      target: 'sunny',
      timer: 0,
      autoCycle: true,
      cloudCover: 0,
      rainIntensity: 0,
      wetness: 0,
    },
    trafficPhase: 'ns_green',
    trafficTimer: 0,
    muted: false,
    stats: {
      cashEarned: 0,
      peakStars: 0,
      vehiclesHijacked: 0,
      targetsNeutralized: 0,
      missionsCompleted: 0,
      elapsedSeconds: 0,
    },
    hitstopTimer: 0,
    trauma: 0,
    bannerText: startWithHeist ? `CONTRACT STARTED: ${MISSIONS[0].title}` : null,
    bannerTone: 'gold',
    bannerTimer: startWithHeist ? 3.5 : 0,
    nextProjectileId: 1,
    policeSpawnTimer: 2.0,
    lastThreatTimer: 0,
    lastThreatX: 0,
    lastThreatZ: 0,
    streetPopTimer: 1.0,
    trainExpressDists: (() => {
      const p = railLoopPerimeter(EXPRESS_RAIL_LOOP);
      return [p - 65, p * 0.25, p * 0.45, p * 0.75];
    })(),
    trainFreightDists: (() => {
      const p = railLoopPerimeter(FREIGHT_RAIL_LOOP);
      return [p - 55, p * 0.5];
    })(),
    dailyChallenges: generateDailyChallenges(),
    challengedVehicleIds: [],
    chasePeakStars: 0,
    events: [],
  };

  if (startWithHeist) {
    sim.events.push({ type: 'mission_start', x: spawnX, y: groundHeightAt(spawnX, spawnZ), z: spawnZ });
  }

  return sim;
}

export function addWantedHeat(sim: WorldSimulation, amount: number): void {
  const prevStars = sim.wanted.stars;
  sim.wanted.heat = clamp(sim.wanted.heat + amount, 0, 420);
  sim.wanted.stars = starsFromHeat(sim.wanted.heat);
  sim.wanted.decayTimer = 0;
  sim.wanted.spottedByPolice = true;
  if (sim.wanted.stars > sim.stats.peakStars) {
    sim.stats.peakStars = sim.wanted.stars;
  }
  if (sim.wanted.stars > sim.chasePeakStars) {
    sim.chasePeakStars = sim.wanted.stars;
  }
  if (prevStars === 0 && sim.wanted.stars > 0) {
    sim.events.push({
      type: 'siren_start',
      x: sim.player.x,
      y: sim.player.y,
      z: sim.player.z,
    });
  }
}

export function switchWeapon(sim: WorldSimulation, weaponId: WeaponId): void {
  sim.player.weaponId = weaponId;
}

export function cycleRadio(sim: WorldSimulation): void {
  sim.radioIndex = (sim.radioIndex + 1) % RADIO_STATIONS.length;
  const st = RADIO_STATIONS[sim.radioIndex];
  sim.bannerText = `${st.name} · ${st.genre}`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.4;
}

export function toggleCameraMode(sim: WorldSimulation): CameraViewMode {
  sim.cameraMode = sim.cameraMode === 'chase' ? 'first_person' : 'chase';
  return sim.cameraMode;
}

export function setMapWaypoint(sim: WorldSimulation, x: number, z: number, name: string): void {
  sim.waypoint = { x, z, name };
  sim.bannerText = `GPS SET: ${name.toUpperCase()}`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.6;
}

export function clearMapWaypoint(sim: WorldSimulation): void {
  sim.waypoint = null;
}

export function fastTravelToLocation(sim: WorldSimulation, x: number, z: number, name: string): void {
  sim.activeInterior = null;
  let arrivalX = x;
  let arrivalZ = z;
  let stationYaw: number | null = null;
  if (name.includes('Station') || name.includes('Depot')) {
    if (Math.abs(x - 196) < 25 || Math.abs(x - 2660) < 25) {
      arrivalX = x - 5.2;
      arrivalZ = z + 27.0;
      stationYaw = Math.PI * 0.94;
    } else {
      arrivalX = x + 26.5;
      arrivalZ = z - 5.2;
      stationYaw = -Math.PI * 0.56;
    }
  } else {
    const earthPlace = EARTH_PLACES.find(
      (ep) => Math.abs(ep.x - x) < 12 && Math.abs(ep.z - z) < 12
    );
    if (earthPlace) {
      if (
        earthPlace.id === 'earth_nyc' ||
        earthPlace.id === 'earth_sydney' ||
        earthPlace.id === 'earth_goldengate'
      ) {
        arrivalZ = z - 56;
        stationYaw = 0;
      } else if (earthPlace.id === 'earth_dubai') {
        arrivalZ = z + 92;
        stationYaw = Math.PI;
      } else if (earthPlace.id === 'earth_paris') {
        arrivalZ = z + 72;
        stationYaw = Math.PI;
      } else if (earthPlace.id === 'earth_giza') {
        arrivalZ = z + 68;
        stationYaw = Math.PI;
      } else {
        arrivalZ = z + 52;
        stationYaw = Math.PI;
      }
    }
  }
  const safe = resolveCircleBuildingsCollision(arrivalX, arrivalZ, 2.0, sim.buildings);
  const y = groundHeightAt(safe.x, safe.z);
  const p = sim.player;
  p.x = safe.x;
  p.y = y;
  p.z = safe.z;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;

  // Face each regional hub's focal landmark on arrival
  if (stationYaw !== null) {
    p.yaw = stationYaw;
  } else if (Math.abs(x) < 30 && Math.abs(z + 145) < 30) {
    p.yaw = 0; // Vinewood Hills Overlook: face South toward Downtown skyline
  } else if (x > 2000 && z > 1500) {
    p.yaw = Math.PI * 0.5; // Port of Los Solis: face East toward gantry cranes, containers & harbor
  } else if (x < -3300 && z < -400) {
    p.yaw = Math.PI * 0.45; // Fort Zancudo Airbase: face runway & radar dome
  } else if (x < -2000 && z < -3200) {
    p.yaw = Math.PI * 0.35; // Paleto Bay: face sawmill & Pacific coastline
  } else if (Math.abs(x + 400) < 120 && Math.abs(z + 3400) < 120) {
    p.yaw = 0; // Mount Chiliad: face South across Alamo Sea & Los Solis valley
  } else if (x < -2000 && z < 3200) {
    p.yaw = Math.PI * 0.42; // LSIA: face parked airliners, terminal & tower
  } else if (z > 3200) {
    p.yaw = 0.28; // Del Perro Pier & Vespucci Beach: face pier, Ferris wheel & Pacific Ocean
  } else if (x > 1800 && z < -1500) {
    p.yaw = 2.4; // Sandy Shores: face bush plane, hangar & Alamo Sea
  } else if (z < -1200) {
    p.yaw = -2.4; // Vinewood Estates: face observatory dome & estates
  } else {
    p.yaw = Math.PI; // Downtown Los Solis: face North skyline & LOS SOLIS sign
  }

  if (p.inVehicleId) {
    const v = sim.vehicles.find((item) => item.id === p.inVehicleId);
    if (v) {
      v.x = safe.x;
      v.y = y;
      v.z = safe.z;
      v.vx = 0;
      v.vz = 0;
      v.speed = 0;
      v.yaw = p.yaw;
    }
  }
  sim.waypoint = null;
  sim.bannerText = `ARRIVED: ${name.toUpperCase()}`;
  sim.bannerTone = 'gold';
  sim.bannerTimer = 2.8;
}

export function setHudDensityMode(sim: WorldSimulation, mode: HudDensityMode): void {
  sim.hudDensityMode = mode;
}

export const WEATHER_CYCLE: readonly WeatherCondition[] = ['sunny', 'overcast', 'rainy'];
const WEATHER_DURATION_SECONDS = 75;

function moveToward(current: number, target: number, maxDelta: number): number {
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
}

export function setWeatherCondition(
  sim: WorldSimulation,
  next: WeatherCondition,
  autoCycle?: boolean
): void {
  const changed = sim.weather.target !== next;
  sim.weather.target = next;
  sim.weather.current = next;
  sim.weather.timer = 0;
  if (autoCycle !== undefined) {
    sim.weather.autoCycle = autoCycle;
  }
  if (changed) {
    sim.bannerText =
      next === 'rainy'
        ? 'WEATHER: RAINY STORM'
        : next === 'overcast'
          ? 'WEATHER: OVERCAST SKIES'
          : 'WEATHER: CLEAR SKIES';
    sim.bannerTone = 'cyan';
    sim.bannerTimer = 2.6;
  }
}

export function cycleWeatherCondition(sim: WorldSimulation): WeatherCondition {
  const idx = WEATHER_CYCLE.indexOf(sim.weather.target);
  const next = WEATHER_CYCLE[(idx + 1) % WEATHER_CYCLE.length];
  setWeatherCondition(sim, next);
  return next;
}

export function setWeatherAutoCycle(sim: WorldSimulation, auto: boolean): void {
  sim.weather.autoCycle = auto;
}

export function switchProtagonist(sim: WorldSimulation): ProtagonistId {
  sim.activeProtagonist = sim.activeProtagonist === 'jason' ? 'lucia' : 'jason';
  const label = sim.activeProtagonist === 'lucia' ? 'LUCIA CAMINOS' : 'JASON DUVAL';
  sim.bannerText = `CHARACTER SWITCH · ${label}`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.2;
  return sim.activeProtagonist;
}

export function markSmsRead(sim: WorldSimulation): void {
  for (const msg of sim.smsMessages) {
    msg.unread = false;
  }
}

function pushSms(sim: WorldSimulation, sender: string, title: string, body: string): void {
  const hh = Math.floor(sim.timeOfDayMinutes / 60).toString().padStart(2, '0');
  const mm = Math.floor(sim.timeOfDayMinutes % 60).toString().padStart(2, '0');
  sim.smsMessages.unshift({
    id: `sms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    sender,
    title,
    body,
    time: `${hh}:${mm}`,
    unread: true,
  });
  if (sim.smsMessages.length > 14) {
    sim.smsMessages.length = 14;
  }
}

function supportSurfaceYAt(
  x: number,
  z: number,
  currentY: number,
  buildings: BuildingBox[]
): number {
  let y = groundHeightAt(x, z);
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (
      currentY >= b.height - 1.25 &&
      x >= b.minX - 0.65 &&
      x <= b.maxX + 0.65 &&
      z >= b.minZ - 0.65 &&
      z <= b.maxZ + 0.65
    ) {
      if (b.height > y) y = b.height;
    }
  }
  return y;
}

function spawnNearbyVehicle(sim: WorldSimulation, kind: VehicleKind): VehicleState {
  const p = sim.player;
  const spec = VEHICLE_SPECS[kind];
  const fwd = forwardFromYaw(p.yaw);
  const spawnDist = spec.isHelicopter ? 7.4 : 5.2;
  const colRad = spec.isHelicopter ? 2.6 : 1.6;
  const spawnX = p.x + fwd.x * spawnDist - Math.cos(p.yaw) * 2.2;
  const spawnZ = p.z + fwd.z * spawnDist + Math.sin(p.yaw) * 2.2;
  const blocking = sim.buildings.filter((b) => b.height > p.y + 0.45);
  const safe = resolveCircleBuildingsCollision(spawnX, spawnZ, colRad, blocking);
  const spawnY = supportSurfaceYAt(safe.x, safe.z, p.y, sim.buildings);
  const veh: VehicleState = {
    id: `delivered_${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    kind,
    name: spec.name,
    color: spec.primaryColors[0],
    x: safe.x,
    y: spawnY,
    z: safe.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: p.yaw,
    steerAngle: 0,
    speed: 0,
    wheelSpin: 0,
    rotorSpeed: 0,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    occupant: 'none',
    trafficLaneIndex: 0,
    trafficDir: 1,
    sirenOn: false,
    sirenPhase: 0,
    destroyed: false,
    explodeTimer: 0,
    hitFlash: 0,
    aiFireCooldown: 1.5,
    aiBehavior: 'cruise',
    aiTargetSpeed: 12.0,
    aiTargetYaw: p.yaw,
    aiTurnCooldown: 1.5,
    aiHonkCooldown: 0,
    aiPanicTimer: 0,
    isBraking: false,
    fuel: 100,
    maxFuel: 100,
  };
  sim.vehicles.push(veh);
  return veh;
}

export function callMechanicDelivery(
  sim: WorldSimulation,
  kind?: VehicleKind
): { ok: boolean; message: string } {
  const chosenKind: VehicleKind =
    kind && sim.ownedVehicles.includes(kind)
      ? kind
      : sim.ownedVehicles[0] ?? 'tailgater';
  const spec = VEHICLE_SPECS[chosenKind];
  spawnNearbyVehicle(sim, chosenKind);
  pushSms(
    sim,
    'Johnny (Mechanic)',
    `${spec.name} Delivered`,
    `Dropped your ${spec.name} just down the road. Treat her right!`
  );
  sim.bannerText = `MECHANIC: ${spec.name.toUpperCase()} DELIVERED`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.6;
  return { ok: true, message: `${spec.name} delivered nearby.` };
}

export function buyAndDeliverVehicle(
  sim: WorldSimulation,
  kind: VehicleKind
): { ok: boolean; message: string } {
  const spec = VEHICLE_SPECS[kind];
  const price = spec.price ?? 1200;
  if (sim.player.cash < price) {
    return { ok: false, message: `Need $${price.toLocaleString()} for ${spec.name}.` };
  }
  sim.player.cash -= price;
  if (!sim.ownedVehicles.includes(kind)) {
    sim.ownedVehicles.push(kind);
  }
  spawnNearbyVehicle(sim, kind);
  pushSms(
    sim,
    'Legendary Motorsport',
    `Order Confirmed: ${spec.name}`,
    `Thank you for your purchase (-$${price.toLocaleString()}). Your ${spec.name} has been delivered nearby and registered to your Garage.`
  );
  sim.bannerText = `DELIVERED: ${spec.name.toUpperCase()}`;
  sim.bannerTone = 'gold';
  sim.bannerTimer = 2.8;
  return { ok: true, message: `Purchased & delivered ${spec.name} (-$${price.toLocaleString()}).` };
}

export function bribeAuthorities(sim: WorldSimulation): { ok: boolean; message: string } {
  if (sim.wanted.stars <= 0) {
    return { ok: false, message: 'No active wanted level.' };
  }
  const cost = 500;
  if (sim.player.cash < cost) {
    return { ok: false, message: 'Need $500 for Lester to clear heat.' };
  }
  sim.player.cash -= cost;
  sim.wanted.heat = 0;
  sim.wanted.stars = 0;
  sim.wanted.spottedByPolice = false;
  sim.chasePeakStars = 0;
  pushSms(sim, 'Lester Crest', 'Heat Scrubbed', 'LSPD dispatch wiped your plates (-$500). Stay frosty.');
  sim.bannerText = 'LESTER: WANTED LEVEL REMOVED';
  sim.bannerTone = 'gold';
  sim.bannerTimer = 2.6;
  return { ok: true, message: 'Wanted stars cleared (-$500).' };
}

export function callParamedicService(sim: WorldSimulation): { ok: boolean; message: string } {
  const cost = 250;
  if (sim.player.cash < cost) {
    return { ok: false, message: 'Need $250 for med dispatch.' };
  }
  if (sim.player.hp >= sim.player.maxHp && sim.player.armor >= sim.player.maxArmor) {
    return { ok: false, message: 'Health and armor already full.' };
  }
  sim.player.cash -= cost;
  sim.player.hp = sim.player.maxHp;
  sim.player.armor = sim.player.maxArmor;
  sim.bannerText = 'EMS: VITALS & ARMOR RESTORED';
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.4;
  return { ok: true, message: 'Health & armor restored (-$250).' };
}

export function callMorsMutual(sim: WorldSimulation): { ok: boolean; message: string } {
  const destroyedCount = sim.vehicles.filter((v) => v.destroyed).length;
  const damagedOwned = sim.vehicles.find((v) => !v.destroyed && v.hp < v.maxHp);
  if (destroyedCount === 0 && !damagedOwned) {
    const kind = sim.ownedVehicles[0] ?? 'tailgater';
    spawnNearbyVehicle(sim, kind);
    return { ok: true, message: `Mors Mutual dispatched a fresh ${VEHICLE_SPECS[kind].name}.` };
  }
  for (const v of sim.vehicles) {
    if (v.destroyed) {
      v.destroyed = false;
      v.hp = v.maxHp;
    }
  }
  if (damagedOwned) damagedOwned.hp = damagedOwned.maxHp;
  const active = sim.ownedVehicles[0] ?? 'tailgater';
  spawnNearbyVehicle(sim, active);
  pushSms(sim, 'Mors Mutual Insurance', 'Claim Approved', 'Your insured vehicle claim was processed free of charge.');
  sim.bannerText = 'MORS MUTUAL: CLAIM REPLACED';
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.4;
  return { ok: true, message: 'Claim approved! Insured vehicle restored nearby.' };
}

export function callEmergency911(
  sim: WorldSimulation,
  service: 'police' | 'ems' | 'fire'
): { ok: boolean; message: string } {
  if (service === 'ems') {
    return callParamedicService(sim);
  }
  if (service === 'police') {
    addWantedHeat(sim, 40);
    return { ok: true, message: 'LSPD cruiser dispatched to your coordinates.' };
  }
  const p = sim.player;
  sim.events.push({ type: 'pickup', x: p.x, y: p.y + 0.5, z: p.z });
  return { ok: true, message: 'LSFD Rescue squad alerted and standing by.' };
}

export function callDowntownCab(
  sim: WorldSimulation,
  loc?: MapLocationDef
): { ok: boolean; message: string } {
  const dest = loc ?? MAP_LOCATIONS[1]; // Default Downtown Los Solis
  const fare = 75;
  if (sim.player.cash < fare) {
    return { ok: false, message: 'Need $75 cab fare for Downtown Cab Co.' };
  }
  sim.player.cash -= fare;
  fastTravelToLocation(sim, dest.x, dest.z, dest.name);
  pushSms(sim, 'Downtown Cab Co.', `Drop-Off: ${dest.name}`, `Thanks for riding with us (-$${fare}).`);
  return { ok: true, message: `Cab arrived at ${dest.name} (-$${fare}).` };
}

export function findNearbyVehicle(sim: WorldSimulation, maxDist = 5.0): VehicleState | null {
  let best: VehicleState | null = null;
  let bestDistSq = maxDist * maxDist;
  for (let i = 0; i < sim.vehicles.length; i++) {
    const v = sim.vehicles[i];
    if (v.destroyed || v.id === sim.player.inVehicleId) continue;
    if (Math.abs(v.y - sim.player.y) > 4.5) continue;
    const dx = v.x - sim.player.x;
    const dz = v.z - sim.player.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = v;
    }
  }
  return best;
}

export function findNearbyShop(sim: WorldSimulation): ShopDef | null {
  if (sim.activeInterior?.shopId) {
    return SHOPS.find((s) => s.id === sim.activeInterior!.shopId) ?? null;
  }
  if (sim.activeInterior) return null;
  let best: ShopDef | null = null;
  let bestDistSq = Infinity;
  for (let i = 0; i < SHOPS.length; i++) {
    const s = SHOPS[i];
    const dx = s.x - sim.player.x;
    const dz = s.z - sim.player.z;
    const d2 = dx * dx + dz * dz;
    if (d2 <= s.radius * s.radius && d2 < bestDistSq) {
      bestDistSq = d2;
      best = s;
    }
  }
  return best;
}

export function findNearbyBuildingDoor(sim: WorldSimulation, maxDist = 4.2): BuildingBox | null {
  if (sim.activeInterior || sim.player.inVehicleId) return null;
  let best: BuildingBox | null = null;
  let bestDistSq = maxDist * maxDist;
  for (let i = 0; i < sim.buildings.length; i++) {
    const b = sim.buildings[i];
    const dx = b.doorX - sim.player.x;
    const dz = b.doorZ - sim.player.z;
    const d2 = dx * dx + dz * dz;
    if (d2 <= bestDistSq) {
      bestDistSq = d2;
      best = b;
    }
  }
  return best;
}

export function getInteriorFeatureLabel(
  kind: BuildingInteriorKind,
  looted: boolean
): string | null {
  switch (kind) {
    case 'office':
      return looted ? 'Executive Safe (Opened)' : 'Crack Executive Safe (+$750)';
    case 'residential':
    case 'shop_hotel':
      return 'Rest on Suite Bed (Full Vitals & Hunger)';
    case 'warehouse':
      return looted ? 'Supply Locker (Looted)' : 'Raid Supply Locker (+Armor & Ammo)';
    case 'civic':
      return looted ? 'City Terminal (Accessed)' : 'Use Civic Terminal (+$350 & Scrub Heat)';
    case 'station':
      return looted ? 'Rail Timetable (Checked)' : 'Check Rail Timetable (+$125 Voucher)';
    case 'shop_gas':
    case 'shop_charging':
    case 'shop_diner':
    case 'shop_mart':
    case 'shop_ammu':
    case 'shop_bakery':
    case 'shop_pharmacy':
    case 'shop_clothing':
    case 'shop_electronics':
    case 'shop_auto':
    case 'shop_jewelry':
    case 'shop_hardware':
    case 'shop_lifestyle':
    case 'shop_mall':
    case 'shop_theater':
      return 'Open Shop Counter [B]';
  }
}

export function getCounterNpcForFloor(
  sim: WorldSimulation,
  interior: ActiveInteriorState | null = sim.activeInterior
): DeskNpcInfo | null {
  if (!interior) return null;
  const floorNum = interior.currentFloor;
  const totalFloors = interior.totalFloors;
  const shop = interior.shopId ? SHOPS.find((s) => s.id === interior.shopId) ?? null : null;

  if (shop && floorNum === 1) {
    return {
      name: shop.ownerName,
      role: `${shop.name} Attendant`,
      greeting: `Welcome to ${shop.name}! Step right up to the counter — what can I get you today?`,
      actionLabel: `Open ${shop.name} Counter`,
      actionKind: 'shop',
      floorNumber: floorNum,
      totalFloors,
    };
  }

  const alreadyClaimed = interior.claimedFloorPerks.includes(floorNum);

  if (floorNum >= 2) {
    const isTop = floorNum === totalFloors;
    if (interior.interiorKind === 'office' || interior.interiorKind === 'shop_mall') {
      return {
        name: isTop ? 'Devon Caldwell' : `Elena Navarro (Fl. ${floorNum})`,
        role: isTop ? 'Penthouse Managing Director' : `Floor ${floorNum} Executive Concierge`,
        greeting: isTop
          ? `Welcome to the top floor of ${interior.buildingName}. Check the East elevator anytime if you need the roof helipad.`
          : `Good day on Floor ${floorNum} of ${interior.buildingName}. Our elevators and West stairs connect every level.`,
        actionLabel: alreadyClaimed ? `Floor ${floorNum} Stipend Claimed` : `Collect Floor ${floorNum} Bonus (+$250)`,
        actionKind: 'perk',
        floorNumber: floorNum,
        totalFloors,
      };
    }
    if (interior.interiorKind === 'civic') {
      return {
        name: `Officer Maya Chen (Fl. ${floorNum})`,
        role: `Municipal Desk · Floor ${floorNum}`,
        greeting: `Dispatch records are open on Floor ${floorNum}. Let me know if you need clearance or a heat scrub.`,
        actionLabel: alreadyClaimed ? `Floor ${floorNum} Clearance Done` : `Run Floor ${floorNum} Clearance (+$150 & -Heat)`,
        actionKind: 'perk',
        floorNumber: floorNum,
        totalFloors,
      };
    }
    if (interior.interiorKind === 'residential' || interior.interiorKind === 'shop_hotel') {
      return {
        name: `Mateo Silva (Fl. ${floorNum})`,
        role: isTop ? 'Penthouse Butler' : `Suite Steward · Floor ${floorNum}`,
        greeting: `Your Floor ${floorNum} suite is spotless. Feel free to freshen up or enjoy complimentary refreshments.`,
        actionLabel: alreadyClaimed ? `Floor ${floorNum} Refreshments Used` : `Take Floor ${floorNum} Suite Service (+HP & Stamina)`,
        actionKind: 'perk',
        floorNumber: floorNum,
        totalFloors,
      };
    }
    if (interior.interiorKind === 'warehouse') {
      return {
        name: `Derrick Vance (Fl. ${floorNum})`,
        role: `Upper Bay Quartermaster`,
        greeting: `Manifests up on Floor ${floorNum} are sorted. Grab spare plating from this bay if you are gearing up.`,
        actionLabel: alreadyClaimed ? `Bay ${floorNum} Crate Claimed` : `Claim Upper Bay Kit (+Armor & Ammo)`,
        actionKind: 'perk',
        floorNumber: floorNum,
        totalFloors,
      };
    }
    return {
      name: `Floor ${floorNum} Host`,
      role: `${interior.buildingName} · Level ${floorNum}`,
      greeting: `Welcome to Level ${floorNum} of ${interior.buildingName}. Take the West stairs or East elevator to explore other floors.`,
      actionLabel: alreadyClaimed ? `Level ${floorNum} Gift Claimed` : `Claim Level ${floorNum} Voucher (+$175)`,
      actionKind: 'perk',
      floorNumber: floorNum,
      totalFloors,
    };
  }

  // Floor 1 non-shop buildings
  switch (interior.interiorKind) {
    case 'office':
      return {
        name: 'Victoria Hale',
        role: 'Corporate Front Desk',
        greeting: `Welcome to ${interior.buildingName}. The East elevator serves all ${totalFloors} floors, or use the safe behind my desk.`,
        actionLabel: interior.lootedFeature ? 'Executive Safe (Opened)' : 'Crack Executive Safe (+$750)',
        actionKind: 'perk',
        floorNumber: 1,
        totalFloors,
      };
    case 'civic':
      return {
        name: 'Sgt. Marcus Vance',
        role: 'Civic Desk Officer',
        greeting: `State your business at ${interior.buildingName}. We can process records here or connect you upstairs.`,
        actionLabel: interior.lootedFeature ? 'City Terminal (Accessed)' : 'Use Civic Terminal (+$350 & Scrub Heat)',
        actionKind: 'perk',
        floorNumber: 1,
        totalFloors,
      };
    case 'residential':
    case 'shop_hotel':
      return {
        name: 'claire Morales',
        role: 'Concierge & Front Desk',
        greeting: `Welcome home to ${interior.buildingName}. Check in here to restore full health, stamina, and rest up.`,
        actionLabel: 'Check In / Suite Rest (Full Vitals)',
        actionKind: 'perk',
        floorNumber: 1,
        totalFloors,
      };
    case 'warehouse':
      return {
        name: 'Ray Castellano',
        role: 'Depot Foreman',
        greeting: `Watch the forklifts at ${interior.buildingName}. Supply locker is unlocked right beside the manifest counter.`,
        actionLabel: interior.lootedFeature ? 'Supply Locker (Looted)' : 'Raid Supply Locker (+Armor & Ammo)',
        actionKind: 'perk',
        floorNumber: 1,
        totalFloors,
      };
    case 'station':
      return {
        name: 'Arthur Pendelton',
        role: 'Station Ticket Master',
        greeting: `Pacific Express & Freight lines depart right outside! Need a commuter transit voucher?`,
        actionLabel: interior.lootedFeature ? 'Rail Timetable (Checked)' : 'Claim Transit Voucher (+$125)',
        actionKind: 'perk',
        floorNumber: 1,
        totalFloors,
      };
    default:
      return {
        name: 'Floor Host',
        role: `${interior.buildingName} Desk`,
        greeting: `Welcome inside ${interior.buildingName}.`,
        actionLabel: 'Inspect Counter',
        actionKind: 'perk',
        floorNumber: 1,
        totalFloors,
      };
  }
}

export function enterBuilding(sim: WorldSimulation, buildingId?: string): boolean {
  if (sim.activeInterior || sim.player.inVehicleId) return false;
  const target = buildingId
    ? sim.buildings.find((b) => b.id === buildingId) ?? null
    : findNearbyBuildingDoor(sim, 4.4);
  if (!target) return false;

  const totalFloors = computeBuildingFloorCount(target.height, target.interiorKind);
  const p = sim.player;
  sim.doorTransition = null;
  sim.activeInterior = {
    buildingId: target.id,
    buildingName: target.name,
    interiorKind: target.interiorKind,
    shopId: target.shopId ?? null,
    returnX: target.doorX,
    returnY: groundHeightAt(target.doorX, target.doorZ),
    returnZ: target.doorZ,
    returnYaw: target.doorYaw,
    lootedFeature: false,
    totalFloors,
    currentFloor: 1,
    elevatorFloor: 1,
    elevatorTargetFloor: null,
    elevatorY: INTERIOR_BASE_Y,
    elevatorDoorsOpen: totalFloors > 1,
    nearElevator: false,
    nearCounterNpc: false,
    hasHelipad: Boolean(target.hasHelipad),
    rooftopY: target.height,
    greetedFloors: [],
    claimedFloorPerks: [],
  };

  // Spawn inside furnished Floor 1 room facing North toward interior & counter NPC
  p.x = 0;
  p.y = INTERIOR_BASE_Y;
  p.z = 3.8;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.yaw = Math.PI;
  p.grounded = true;
  sim.bannerText =
    totalFloors > 1
      ? `ENTERED: ${target.name.toUpperCase()} (${totalFloors} FLOORS)`
      : `ENTERED: ${target.name.toUpperCase()}`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.6;
  return true;
}

export function exitBuilding(sim: WorldSimulation, toRoof = false): boolean {
  const interior = sim.activeInterior;
  if (!interior) return false;
  const p = sim.player;
  sim.doorTransition = null;
  if (toRoof && interior.hasHelipad) {
    const b = sim.buildings.find((item) => item.id === interior.buildingId);
    const roofX = b ? (b.minX + b.maxX) * 0.5 : interior.returnX;
    const roofZ = b ? (b.minZ + b.maxZ) * 0.5 : interior.returnZ;
    p.x = roofX;
    p.z = roofZ;
    p.y = b ? b.height : interior.rooftopY;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.yaw = interior.returnYaw;
    p.grounded = true;
    sim.activeInterior = null;
    sim.bannerText = `ROOFTOP HELIPAD: ${interior.buildingName.toUpperCase()}`;
    sim.bannerTone = 'gold';
    sim.bannerTimer = 2.8;
    return true;
  }

  const safe = resolveCircleBuildingsCollision(interior.returnX, interior.returnZ, 0.55, sim.buildings);
  p.x = safe.x;
  p.z = safe.z;
  p.y = groundHeightAt(safe.x, safe.z);
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.yaw = interior.returnYaw;
  p.grounded = true;
  sim.activeInterior = null;
  sim.bannerText = `EXITED: ${interior.buildingName.toUpperCase()}`;
  sim.bannerTone = 'gold';
  sim.bannerTimer = 2.0;
  return true;
}

export function startDoorInteractTransition(sim: WorldSimulation): boolean {
  if (sim.player.inVehicleId || sim.doorTransition) return false;
  const p = sim.player;

  if (sim.activeInterior) {
    const interior = sim.activeInterior;
    if (interior.currentFloor === 1 && p.z >= 3.0) {
      sim.doorTransition = {
        mode: 'exit',
        buildingId: interior.buildingId,
        buildingName: interior.buildingName,
        timer: 0.55,
        duration: 0.55,
        openProgress: 0,
      };
      p.yaw = 0;
      sim.events.push({ type: 'door_open', x: p.x, y: p.y + 1, z: p.z });
      sim.bannerText = 'OPENING EXIT DOOR...';
      sim.bannerTone = 'gold';
      sim.bannerTimer = 1.2;
      return true;
    }
    return false;
  }

  const target = findNearbyBuildingDoor(sim, 4.4);
  if (!target) return false;
  const dx = target.doorX - p.x;
  const dz = target.doorZ - p.z;
  if (Math.hypot(dx, dz) > 0.25) {
    p.yaw = Math.atan2(dx, dz);
  }
  sim.doorTransition = {
    mode: 'enter',
    buildingId: target.id,
    buildingName: target.name,
    timer: 0.55,
    duration: 0.55,
    openProgress: 0,
  };
  sim.events.push({ type: 'door_open', x: target.doorX, y: p.y + 1, z: target.doorZ });
  sim.bannerText = `OPENING DOOR: ${target.name.toUpperCase()}`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 1.2;
  return true;
}

export function selectInteriorElevatorFloor(sim: WorldSimulation, target: number | 'roof'): boolean {
  const interior = sim.activeInterior;
  if (!interior || interior.totalFloors <= 1) return false;
  const p = sim.player;

  if (target === 'roof') {
    if (!interior.hasHelipad) return false;
    interior.elevatorTargetFloor = interior.totalFloors + 1;
    interior.elevatorDoorsOpen = false;
    p.x = 7.95;
    p.z = 0;
    p.vx = 0;
    p.vz = 0;
    sim.bannerText = `ELEVATOR: EXPRESS TO ROOF HELIPAD`;
    sim.bannerTone = 'gold';
    sim.bannerTimer = 2.4;
    return true;
  }

  const floorTarget = clamp(Math.round(target), 1, interior.totalFloors);
  interior.elevatorTargetFloor = floorTarget;
  interior.elevatorDoorsOpen = false;
  p.x = 7.95;
  p.z = 0;
  p.vx = 0;
  p.vz = 0;
  if (floorTarget === interior.elevatorFloor) {
    interior.elevatorDoorsOpen = true;
    interior.elevatorTargetFloor = null;
    sim.events.push({ type: 'elevator_chime', x: p.x, y: p.y + 1.4, z: p.z });
    sim.bannerText = `ELEVATOR ALREADY ON FLOOR ${floorTarget}`;
    sim.bannerTone = 'cyan';
    sim.bannerTimer = 1.8;
    return true;
  }
  sim.bannerText = `ELEVATOR · HEADING TO FLOOR ${floorTarget} OF ${interior.totalFloors}`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.2;
  return true;
}

export function interactWithCounterNpc(
  sim: WorldSimulation,
  actionKind: DeskNpcAction
): { ok: boolean; message: string; openShop?: ShopDef | null } {
  const interior = sim.activeInterior;
  if (!interior) {
    return { ok: false, message: 'Step inside a building first.' };
  }
  const npc = getCounterNpcForFloor(sim, interior);
  if (!npc) {
    return { ok: false, message: 'No counter attendant nearby.' };
  }
  const p = sim.player;
  const floorNum = interior.currentFloor;

  if (actionKind === 'greet') {
    if (!interior.greetedFloors.includes(floorNum)) {
      interior.greetedFloors.push(floorNum);
    }
    sim.bannerText = `${npc.name.toUpperCase()}: "${npc.greeting.slice(0, 48).toUpperCase()}..."`;
    sim.bannerTone = 'cyan';
    sim.bannerTimer = 2.6;
    return { ok: true, message: `${npc.name}: "${npc.greeting}"` };
  }

  if (actionKind === 'shop') {
    const shop = interior.shopId ? SHOPS.find((s) => s.id === interior.shopId) ?? null : null;
    if (!shop) {
      return { ok: false, message: 'No retail counter on this floor.' };
    }
    return { ok: true, message: `Browsing ${shop.name} with ${shop.ownerName}.`, openShop: shop };
  }

  // 'perk'
  if (floorNum >= 2) {
    if (interior.claimedFloorPerks.includes(floorNum)) {
      return { ok: true, message: `${npc.name}: Floor ${floorNum} perk was already issued today.` };
    }
    interior.claimedFloorPerks.push(floorNum);
    if (interior.interiorKind === 'office' || interior.interiorKind === 'shop_mall') {
      p.cash += 250;
      sim.stats.cashEarned += 250;
    } else if (interior.interiorKind === 'civic') {
      p.cash += 150;
      sim.stats.cashEarned += 150;
      sim.wanted.heat = Math.max(0, sim.wanted.heat - 35);
      sim.wanted.stars = starsFromHeat(sim.wanted.heat);
    } else if (interior.interiorKind === 'residential' || interior.interiorKind === 'shop_hotel') {
      p.hp = clamp(p.hp + 45, 0, p.maxHp);
      p.stamina = p.maxStamina;
      p.hunger = clamp(p.hunger + 30, 0, p.maxHunger);
    } else if (interior.interiorKind === 'warehouse') {
      p.armor = clamp(p.armor + 30, 0, p.maxArmor);
      p.ammo.pistol = Math.min(WEAPONS.pistol.maxAmmo, p.ammo.pistol + 24);
    } else {
      p.cash += 175;
      sim.stats.cashEarned += 175;
    }
    sim.events.push({ type: 'pickup', x: p.x, y: p.y + 1, z: p.z });
    sim.bannerText = `${npc.name.toUpperCase()} · ${npc.actionLabel.toUpperCase()}`;
    sim.bannerTone = 'gold';
    sim.bannerTimer = 2.4;
    return { ok: true, message: `${npc.name} fulfilled: ${npc.actionLabel}.` };
  }

  interactBuildingOrInterior(sim, false);
  return { ok: true, message: sim.bannerText ?? `${npc.name} assisted you at the desk.` };
}

export function interactBuildingOrInterior(sim: WorldSimulation, forceExit = false): boolean {
  if (sim.player.inVehicleId) return false;

  if (sim.activeInterior) {
    const interior = sim.activeInterior;
    const p = sim.player;
    if (forceExit || (interior.currentFloor === 1 && p.z >= 3.0)) {
      return exitBuilding(sim);
    }
    if (interior.interiorKind === 'office') {
      if (interior.lootedFeature) {
        sim.bannerText = 'SAFE ALREADY OPENED';
        sim.bannerTone = 'cyan';
        sim.bannerTimer = 1.8;
        return true;
      }
      interior.lootedFeature = true;
      p.cash += 750;
      sim.stats.cashEarned += 750;
      sim.events.push({ type: 'pickup', x: p.x, y: p.y + 0.8, z: p.z });
      sim.bannerText = 'EXECUTIVE SAFE CRACKED · +$750';
      sim.bannerTone = 'gold';
      sim.bannerTimer = 2.6;
      return true;
    }
    if (interior.interiorKind === 'residential' || interior.interiorKind === 'shop_hotel') {
      p.hp = p.maxHp;
      p.hunger = p.maxHunger;
      p.stamina = p.maxStamina;
      sim.timeOfDayMinutes = (sim.timeOfDayMinutes + 180) % (24 * 60);
      sim.events.push({ type: 'pickup', x: p.x, y: p.y + 0.8, z: p.z });
      sim.bannerText = 'SUITE REST COMPLETE · VITALS & HUNGER FULL';
      sim.bannerTone = 'cyan';
      sim.bannerTimer = 2.6;
      return true;
    }
    if (interior.interiorKind === 'warehouse') {
      if (interior.lootedFeature) {
        sim.bannerText = 'LOCKER ALREADY RAIDED';
        sim.bannerTone = 'cyan';
        sim.bannerTimer = 1.8;
        return true;
      }
      interior.lootedFeature = true;
      p.armor = Math.min(p.maxArmor, p.armor + 45);
      p.ammo.pistol = Math.min(WEAPONS.pistol.maxAmmo, p.ammo.pistol + 36);
      p.ammo.smg = Math.min(WEAPONS.smg.maxAmmo, p.ammo.smg + 60);
      sim.events.push({ type: 'pickup', x: p.x, y: p.y + 0.8, z: p.z });
      sim.bannerText = 'SUPPLY LOCKER RAIDED · +ARMOR & AMMO';
      sim.bannerTone = 'gold';
      sim.bannerTimer = 2.6;
      return true;
    }
    if (interior.interiorKind === 'civic') {
      if (interior.lootedFeature) {
        sim.bannerText = 'TERMINAL ALREADY ACCESSED';
        sim.bannerTone = 'cyan';
        sim.bannerTimer = 1.8;
        return true;
      }
      interior.lootedFeature = true;
      p.cash += 350;
      sim.stats.cashEarned += 350;
      sim.wanted.heat = Math.max(0, sim.wanted.heat - 45);
      sim.wanted.stars = starsFromHeat(sim.wanted.heat);
      sim.events.push({ type: 'pickup', x: p.x, y: p.y + 0.8, z: p.z });
      sim.bannerText = 'CIVIC TERMINAL · +$350 & HEAT SCRUBBED';
      sim.bannerTone = 'cyan';
      sim.bannerTimer = 2.6;
      return true;
    }
    if (interior.interiorKind === 'station') {
      if (interior.lootedFeature) {
        sim.bannerText = 'EXPRESS & FREIGHT TRAINS RUNNING ON SCHEDULE';
        sim.bannerTone = 'cyan';
        sim.bannerTimer = 2.0;
        return true;
      }
      interior.lootedFeature = true;
      p.cash += 125;
      sim.stats.cashEarned += 125;
      sim.events.push({ type: 'pickup', x: p.x, y: p.y + 0.8, z: p.z });
      sim.bannerText = 'RAIL TRANSIT KIOSK · +$125 COMMUTER VOUCHER';
      sim.bannerTone = 'cyan';
      sim.bannerTimer = 2.6;
      return true;
    }
    sim.bannerText = 'PRESS [B] TO OPEN SHOP COUNTER';
    sim.bannerTone = 'gold';
    sim.bannerTimer = 2.0;
    return true;
  }

  return enterBuilding(sim);
}

export function purchaseShopItem(
  sim: WorldSimulation,
  shopId: string,
  itemId: string
): { ok: boolean; message: string } {
  const shop = SHOPS.find((s) => s.id === shopId);
  if (!shop) return { ok: false, message: 'Shop not found.' };
  const item = shop.items.find((it) => it.id === itemId);
  if (!item) return { ok: false, message: 'Item unavailable.' };
  const p = sim.player;
  if (p.cash < item.price) {
    return { ok: false, message: `Need $${item.price} for ${item.label}.` };
  }

  if (item.effect === 'fuel' || item.effect === 'charge' || item.effect === 'repair') {
    const targetVeh =
      (p.inVehicleId ? sim.vehicles.find((v) => v.id === p.inVehicleId) : null) ??
      findNearbyVehicle(sim, 13.5);
    if (!targetVeh) {
      return {
        ok: false,
        message:
          item.effect === 'charge'
            ? 'Pull an electric vehicle near the supercharger first.'
            : 'Pull a vehicle near the petrol pump first.',
      };
    }
    const vehIsEv = Boolean(VEHICLE_SPECS[targetVeh.kind].isElectric);
    if (item.effect === 'charge' && !vehIsEv) {
      return {
        ok: false,
        message: `${targetVeh.name} uses petrol — visit a RON, LTD, or Globe Oil pump!`,
      };
    }
    if (item.effect === 'fuel' && vehIsEv) {
      return {
        ok: false,
        message: `${targetVeh.name} is an EV — visit a Coil or VoltStation Supercharger!`,
      };
    }
    p.cash -= item.price;
    targetVeh.fuel = targetVeh.maxFuel;
    if (item.effect === 'repair') {
      targetVeh.hp = targetVeh.maxHp;
      targetVeh.destroyed = false;
    }
    sim.events.push({ type: 'pickup', x: p.x, y: p.y + 0.8, z: p.z });
    sim.bannerText = `${shop.name.toUpperCase()} · ${item.label.toUpperCase()}`;
    sim.bannerTone = item.effect === 'charge' ? 'cyan' : 'gold';
    sim.bannerTimer = 2.4;
    progressDailyChallenge(sim, 'shop_buy', 1);
    return {
      ok: true,
      message:
        item.effect === 'charge'
          ? `${targetVeh.name} charged to 100% (-$${item.price}).`
          : `${targetVeh.name} serviced (-$${item.price}).`,
    };
  }

  p.cash -= item.price;
  if (item.effect === 'food' || item.effect === 'snack') {
    p.hunger = clamp(p.hunger + item.amount, 0, p.maxHunger);
    const healAmt =
      item.id === 'medkit' || item.id === 'rx_trauma'
        ? 60
        : item.effect === 'food'
          ? Math.round(item.amount * 0.45)
          : 12;
    p.hp = clamp(p.hp + healAmt, 0, p.maxHp);
    if (item.effect === 'snack') {
      p.stamina = clamp(p.stamina + 40, 0, p.maxStamina);
    }
  } else if (item.effect === 'hotel_rest') {
    p.hp = p.maxHp;
    p.hunger = p.maxHunger;
    p.stamina = p.maxStamina;
    sim.timeOfDayMinutes = (sim.timeOfDayMinutes + 360) % (24 * 60);
  } else if (item.effect === 'armor') {
    p.armor = p.maxArmor;
  } else if (item.effect === 'ammo') {
    p.ammo.pistol = Math.min(WEAPONS.pistol.maxAmmo, p.ammo.pistol + 60);
    p.ammo.smg = Math.min(WEAPONS.smg.maxAmmo, p.ammo.smg + 120);
  } else if (item.effect === 'style') {
    if (item.outfitColor !== undefined) {
      p.outfitColor = item.outfitColor;
    }
    p.armor = clamp(p.armor + item.amount, 0, p.maxArmor);
    p.stamina = clamp(p.stamina + 25, 0, p.maxStamina);
  } else if (item.effect === 'gadget') {
    if (
      item.id === 'drone_radar' ||
      item.id === 'fresh_cut' ||
      item.id === 'vip_recliner' ||
      item.id === 'director_box'
    ) {
      const heatDrop = item.amount * 55;
      sim.wanted.heat = Math.max(0, sim.wanted.heat - heatDrop);
      sim.wanted.stars = starsFromHeat(sim.wanted.heat);
      if (item.id === 'vip_recliner' || item.id === 'director_box') {
        p.hp = clamp(p.hp + 60, 0, p.maxHp);
        p.stamina = p.maxStamina;
        if (item.id === 'director_box') {
          p.armor = clamp(p.armor + 35, 0, p.maxArmor);
        }
      } else {
        p.stamina = clamp(p.stamina + 20, 0, p.maxStamina);
      }
    } else {
      p.armor = clamp(p.armor + item.amount, 0, p.maxArmor);
      p.stamina = p.maxStamina;
    }
  } else if (item.effect === 'collectible') {
    const isCinemaTicket = item.id === 'imax_ticket' || item.id === 'matinee_ticket';
    p.hp = clamp(p.hp + (isCinemaTicket ? 50 : 20), 0, p.maxHp);
    p.stamina = p.maxStamina;
    if (!isCinemaTicket) {
      p.armor = clamp(p.armor + 15, 0, p.maxArmor);
    }
    if (
      item.id === 'gold_watch' ||
      item.id === 'swiss_watch' ||
      item.id === 'mall_tech_watch' ||
      isCinemaTicket
    ) {
      sim.wanted.heat = Math.max(0, sim.wanted.heat - 55);
      sim.wanted.stars = starsFromHeat(sim.wanted.heat);
    }
  }

  sim.events.push({ type: 'pickup', x: p.x, y: p.y + 0.8, z: p.z });
  sim.bannerText = `${shop.ownerName.toUpperCase()} · ${item.label.toUpperCase()}`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 2.4;
  progressDailyChallenge(sim, 'shop_buy', 1);
  return { ok: true, message: `Bought ${item.label} from ${shop.ownerName} (-$${item.price}).` };
}

export function toggleEnterExitVehicle(sim: WorldSimulation): boolean {
  const p = sim.player;
  if (p.inVehicleId) {
    const v = sim.vehicles.find((item) => item.id === p.inVehicleId);
    if (v) {
      v.occupant = 'none';
      v.sirenOn = false;
      // Place player on left side of vehicle/chopper, checked against buildings taller than v.y
      const sideX = -Math.cos(v.yaw) * 2.2;
      const sideZ = Math.sin(v.yaw) * 2.2;
      const blocking = sim.buildings.filter((b) => b.height > v.y + 0.4);
      const exitPos = resolveCircleBuildingsCollision(v.x + sideX, v.z + sideZ, 0.55, blocking);
      p.x = exitPos.x;
      p.z = exitPos.z;
      const surfaceY = supportSurfaceYAt(p.x, p.z, v.y, sim.buildings);
      p.y = Math.max(v.y, surfaceY);
      p.vx = v.vx * 0.25;
      p.vz = v.vz * 0.25;
      const midAir = p.y > surfaceY + 1.5;
      p.vy = midAir ? -1.2 : 0;
      p.yaw = v.yaw;
      p.grounded = !midAir;
      if (midAir) {
        sim.bannerText = 'PARACHUTE DEPLOYED · SAFE DESCENT';
        sim.bannerTone = 'cyan';
        sim.bannerTimer = 2.2;
      }
    }
    p.inVehicleId = null;
    sim.events.push({ type: 'exit_vehicle', x: p.x, y: p.y, z: p.z });
    return true;
  }

  const nearby = findNearbyVehicle(sim, 6.0);
  if (!nearby) return false;

  if (nearby.occupant === 'traffic' || nearby.occupant === 'police') {
    const heatGain = nearby.occupant === 'police' ? 45 : 18;
    addWantedHeat(sim, heatGain);
    sim.lastThreatTimer = 4.5;
    sim.lastThreatX = nearby.x;
    sim.lastThreatZ = nearby.z;
  }
  nearby.occupant = 'player';
  nearby.aiBehavior = 'cruise';
  nearby.aiPanicTimer = 0;
  nearby.isBraking = false;
  nearby.sirenOn = nearby.kind === 'police';
  p.inVehicleId = nearby.id;
  p.x = nearby.x;
  p.z = nearby.z;
  p.y = nearby.y;
  sim.stats.vehiclesHijacked += 1;
  const isLuxuryKind =
    nearby.kind === 'super' ||
    nearby.kind === 'sports' ||
    nearby.kind === 'ev_super' ||
    nearby.kind === 'heli_exec';
  if (
    isLuxuryKind &&
    !nearby.id.startsWith('delivered_') &&
    !nearby.id.startsWith('parked_hero_') &&
    !sim.challengedVehicleIds.includes(nearby.id)
  ) {
    sim.challengedVehicleIds.push(nearby.id);
    progressDailyChallenge(sim, 'steal_luxury', 1);
  }
  sim.events.push({ type: 'enter_vehicle', x: nearby.x, y: nearby.y, z: nearby.z });
  return true;
}

function applyDamageToPlayer(sim: WorldSimulation, rawDamage: number): void {
  const p = sim.player;
  if (p.invulnTimer > 0 || sim.outcome !== 'none') return;

  let rem = rawDamage;
  if (p.armor > 0) {
    const absorbed = Math.min(p.armor, rem * 0.72);
    p.armor = Math.max(0, p.armor - absorbed);
    rem -= absorbed;
  }
  p.hp = Math.max(0, p.hp - rem);
  p.hitFlash = 0.14;
  sim.trauma = clamp(sim.trauma + 0.32, 0, 1);

  if (p.hp <= 0) {
    sim.outcome = 'wasted';
    sim.wastedDelayTimer = 0.55;
    sim.bannerText = 'WASTED';
    sim.bannerTone = 'crimson';
    sim.bannerTimer = 2.0;
    sim.events.push({ type: 'wasted', x: p.x, y: p.y, z: p.z });
  }
}

function triggerExplosion(sim: WorldSimulation, x: number, y: number, z: number, radius: number, maxDmg: number): void {
  sim.events.push({ type: 'explosion', x, y, z, intensity: 1 });
  sim.hitstopTimer = Math.max(sim.hitstopTimer, 0.055);
  sim.trauma = clamp(sim.trauma + 0.65, 0, 1);
  sim.lastThreatTimer = 6.0;
  sim.lastThreatX = x;
  sim.lastThreatZ = z;
  addWantedHeat(sim, 35);

  const r2 = radius * radius;
  // Damage peds
  for (let i = 0; i < sim.peds.length; i++) {
    const ped = sim.peds[i];
    if (!ped.alive) continue;
    const dx = ped.x - x;
    const dz = ped.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < r2) {
      const falloff = 1 - Math.sqrt(d2) / radius;
      damagePed(sim, ped, maxDmg * falloff, dx, dz);
    }
  }
  // Damage vehicles
  for (let i = 0; i < sim.vehicles.length; i++) {
    const v = sim.vehicles[i];
    if (v.destroyed) continue;
    const dx = v.x - x;
    const dz = v.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < r2) {
      const falloff = 1 - Math.sqrt(d2) / radius;
      v.hp -= maxDmg * falloff;
      v.hitFlash = 0.12;
      if (v.hp <= 0 && !v.destroyed) {
        v.destroyed = true;
        v.explodeTimer = 0.05;
      }
    }
  }
  // Damage player if inside blast
  const pdx = sim.player.x - x;
  const pdz = sim.player.z - z;
  const pd2 = pdx * pdx + pdz * pdz;
  if (pd2 < r2) {
    const falloff = 1 - Math.sqrt(pd2) / radius;
    applyDamageToPlayer(sim, maxDmg * 0.45 * falloff);
  }
}

function damagePed(sim: WorldSimulation, ped: PedState, dmg: number, dirX: number, dirZ: number): void {
  if (!ped.alive) return;
  ped.hp -= dmg;
  ped.hitFlash = 0.1;
  const len = Math.hypot(dirX, dirZ) || 1;
  ped.vx += (dirX / len) * 5.5;
  ped.vz += (dirZ / len) * 5.5;
  sim.events.push({ type: 'hit', x: ped.x, y: ped.y + 1.0, z: ped.z });

  if (ped.hp <= 0) {
    ped.alive = false;
    ped.koTimer = 0.45;
    sim.hitstopTimer = Math.max(sim.hitstopTimer, 0.035);
    sim.stats.targetsNeutralized += 1;
    progressDailyChallenge(sim, 'takedowns', 1);

    if (ped.policy === 'traffic') {
      addWantedHeat(sim, 22);
    } else {
      addWantedHeat(sim, 16);
    }

    // Drop cash pickup
    sim.pickups.push({
      id: `drop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'cash',
      x: ped.x,
      y: groundHeightAt(ped.x, ped.z),
      z: ped.z,
      value: ped.policy === 'traffic' ? 150 : 350,
      collected: false,
      respawnTimer: -1, // one-time drop
    });

    // Advance takedown mission progress if active
    const mDef = MISSIONS[sim.mission.index];
    if (
      !sim.allMissionsCleared &&
      sim.mission.phase === 'in_progress' &&
      mDef?.kind === 'takedown' &&
      ped.policy === 'enforcer'
    ) {
      sim.mission.progress += 1;
      if (sim.mission.progress >= sim.mission.targetCount) {
        completeCurrentMission(sim);
      }
    }
  }
}

function firePlayerWeapon(sim: WorldSimulation, aimYawOffset: number): void {
  const p = sim.player;
  const spec = WEAPONS[p.weaponId];
  if (p.fireCooldown > 0) return;

  // When driving, allow drive-by only with pistol or smg
  const activeSpec =
    p.inVehicleId && (p.weaponId === 'fists' || p.weaponId === 'rpg')
      ? WEAPONS.smg
      : spec;

  if (activeSpec.maxAmmo > 0 && p.ammo[activeSpec.id] <= 0) {
    // Auto fallback to fists if out of ammo
    p.weaponId = 'fists';
    return;
  }

  p.fireCooldown = activeSpec.cooldown;
  if (activeSpec.maxAmmo > 0) {
    p.ammo[activeSpec.id] = Math.max(0, p.ammo[activeSpec.id] - 1);
  }

  const fireYaw = p.yaw + aimYawOffset;
  const fwd = forwardFromYaw(fireYaw);
  sim.events.push({
    type: 'shoot',
    x: p.x + fwd.x * 0.9,
    y: p.y + 1.35,
    z: p.z + fwd.z * 0.9,
    weaponId: activeSpec.id,
  });

  if (activeSpec.id === 'fists') {
    // Melee cone check
    for (let i = 0; i < sim.peds.length; i++) {
      const ped = sim.peds[i];
      if (!ped.alive) continue;
      const dx = ped.x - p.x;
      const dz = ped.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= activeSpec.range) {
        const dot = (dx * fwd.x + dz * fwd.z) / (dist || 1);
        if (dot > 0.35) {
          damagePed(sim, ped, activeSpec.damage, dx, dz);
          sim.lastThreatTimer = 3.5;
          sim.lastThreatX = p.x;
          sim.lastThreatZ = p.z;
          sim.trauma = clamp(sim.trauma + 0.14, 0, 1);
        }
      }
    }
    return;
  }

  // Ranged projectile — startles nearby pedestrians & AI drivers immediately
  sim.lastThreatTimer = 5.5;
  sim.lastThreatX = p.x;
  sim.lastThreatZ = p.z;
  addWantedHeat(sim, activeSpec.wantedOnFire * 0.4);
  const spread = (Math.random() - 0.5) * activeSpec.spread;
  const shotYaw = fireYaw + spread;
  const shotDir = forwardFromYaw(shotYaw);

  sim.projectiles.push({
    id: sim.nextProjectileId++,
    fromPlayer: true,
    x: p.x + shotDir.x * 1.1,
    y: p.y + 1.35,
    z: p.z + shotDir.z * 1.1,
    vx: shotDir.x * activeSpec.projectileSpeed,
    vy: 0,
    vz: shotDir.z * activeSpec.projectileSpeed,
    damage: activeSpec.damage,
    explosiveRadius: activeSpec.explosiveRadius,
    life: activeSpec.range / activeSpec.projectileSpeed,
    color: activeSpec.id === 'rpg' ? 0xf97316 : 0xfef08a,
  });
}

function startMission(sim: WorldSimulation, index: number): void {
  const mDef = MISSIONS[index];
  if (!mDef) return;
  sim.mission = {
    index,
    phase: 'in_progress',
    progress: 0,
    targetCount: mDef.targetCount,
    timer: 0,
  };
  sim.bannerText = `${mDef.title} — Active`;
  sim.bannerTone = 'cyan';
  sim.bannerTimer = 3.0;
  sim.events.push({ type: 'mission_start', x: sim.player.x, y: sim.player.y, z: sim.player.z });

  if (mDef.kind === 'takedown') {
    // Spawn rival enforcers around target pier plaza
    for (let i = 0; i < mDef.targetCount; i++) {
      const ang = (i / mDef.targetCount) * Math.PI * 2;
      const ex = mDef.targetX + Math.cos(ang) * 7.5;
      const ez = mDef.targetZ + Math.sin(ang) * 7.5;
      sim.peds.push({
        id: `mission_enf_${index}_${i}`,
        policy: 'enforcer',
        x: ex,
        y: groundHeightAt(ex, ez),
        z: ez,
        vx: 0,
        vz: 0,
        yaw: ang + Math.PI,
        hp: 85,
        maxHp: 85,
        speed: 4.5,
        walkPhase: 0,
        alive: true,
        koTimer: 0,
        hitFlash: 0,
        attackState: 'idle',
        attackTimer: 1.0 + i * 0.35,
        strafeSign: i % 2 === 0 ? 1 : -1,
        shirtColor: 0x991b1b,
        pantsColor: 0x18181b,
        wanderAngle: 0,
        wanderTimer: 0,
        pedRole: 'police',
        behaviorState: 'sidewalk',
        stateTimer: 0,
        homeRoadCoord: 0,
        sidewalkAxis: 'z',
        sidewalkDir: 1,
        sidewalkSide: 1,
        crossTargetX: ex,
        crossTargetZ: ez,
        reactCooldown: 0,
      });
    }
  } else if (mDef.id === 'm4_dubai_extraction') {
    addWantedHeat(sim, 65);
  }
}

function completeCurrentMission(sim: WorldSimulation): void {
  const mDef = MISSIONS[sim.mission.index];
  if (!mDef) return;

  sim.player.cash += mDef.rewardCash;
  sim.stats.cashEarned += mDef.rewardCash;
  sim.stats.missionsCompleted += 1;
  progressDailyChallenge(sim, 'complete_contract', 1);
  sim.bannerText = `MISSION PASSED · +$${mDef.rewardCash.toLocaleString()}`;
  sim.bannerTone = 'gold';
  sim.bannerTimer = 3.8;
  sim.events.push({ type: 'mission_complete', x: sim.player.x, y: sim.player.y, z: sim.player.z });

  if (sim.mission.index + 1 < MISSIONS.length) {
    const nextIdx = sim.mission.index + 1;
    sim.mission = {
      index: nextIdx,
      phase: 'goto_start',
      progress: 0,
      targetCount: MISSIONS[nextIdx].targetCount,
      timer: 0,
    };
  } else {
    sim.allMissionsCleared = true;
    sim.outcome = 'kingpin';
    sim.mode = 'gameover';
  }
}

function updateWantedAndPoliceSpawns(sim: WorldSimulation, dt: number): void {
  const w = sim.wanted;
  if (w.stars <= 0) {
    w.spottedByPolice = false;
    return;
  }

  // Count active police units & check line-of-sight to player
  let policeCount = 0;
  let policeCarCount = 0;
  let anyLineOfSight = false;

  if (!sim.activeInterior) {
    for (let i = 0; i < sim.peds.length; i++) {
      const ped = sim.peds[i];
      if (!ped.alive || (ped.policy !== 'enforcer' && ped.policy !== 'swat')) continue;
      policeCount++;
      const d = Math.hypot(ped.x - sim.player.x, ped.z - sim.player.z);
      if (d < 46) {
        const blocked = raycastBuildings(
          ped.x,
          ped.z,
          (sim.player.x - ped.x) / (d || 1),
          (sim.player.z - ped.z) / (d || 1),
          d,
          sim.buildings
        );
        if (blocked === null) anyLineOfSight = true;
      }
    }

    for (let i = 0; i < sim.vehicles.length; i++) {
      const v = sim.vehicles[i];
      if (v.destroyed || v.occupant !== 'police') continue;
      policeCarCount++;
      const d = Math.hypot(v.x - sim.player.x, v.z - sim.player.z);
      if (d < 52) anyLineOfSight = true;
    }
  }

  w.spottedByPolice = anyLineOfSight;
  if (anyLineOfSight) {
    w.decayTimer = 0;
  } else {
    w.decayTimer += dt;
    if (w.decayTimer > 3.0) {
      w.heat = Math.max(0, w.heat - dt * 14);
      w.stars = starsFromHeat(w.heat);
      if (w.stars <= 0 && sim.chasePeakStars > 0) {
        if (sim.chasePeakStars >= 3) {
          progressDailyChallenge(sim, 'escape_wanted_3', 1);
        }
        if (sim.chasePeakStars >= 2) {
          progressDailyChallenge(sim, 'escape_wanted_2', 1);
        }
        sim.chasePeakStars = 0;
      }
    }
  }

  // Spawn police units scaled to wanted stars
  const targetCars = Math.min(3, w.stars);
  const targetFoot = Math.min(5, w.stars * 1 + (w.stars >= 3 ? 2 : 0));

  sim.policeSpawnTimer -= dt;
  if (sim.policeSpawnTimer <= 0) {
    sim.policeSpawnTimer = 2.6;
    if (policeCarCount < targetCars && sim.vehicles.length < 22) {
      const kind: VehicleKind = w.stars >= 4 ? 'armored' : 'police';
      const spec = VEHICLE_SPECS[kind];
      // Spawn on nearest avenue 45m away
      const roadX = nearestRoadX(sim.player.x);
      const signZ = sim.player.z > 0 ? -1 : 1;
      const spawnZ = clamp(sim.player.z + signZ * 44, -76, 220);
      const pos = resolveCircleBuildingsCollision(roadX, spawnZ, 1.5, sim.buildings);
      sim.vehicles.push({
        id: `lspd_car_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind,
        name: spec.name,
        color: spec.primaryColors[0],
        x: pos.x,
        y: groundHeightAt(pos.x, pos.z),
        z: pos.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: sim.player.z > pos.z ? 0 : Math.PI,
        steerAngle: 0,
        speed: 14,
        wheelSpin: 0,
        rotorSpeed: 0,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        occupant: 'police',
        trafficLaneIndex: 0,
        trafficDir: 1,
        sirenOn: true,
        sirenPhase: 0,
        destroyed: false,
        explodeTimer: 0,
        hitFlash: 0,
        aiFireCooldown: 1.5,
        aiBehavior: 'pursuit',
        aiTargetSpeed: 20,
        aiTargetYaw: sim.player.z > pos.z ? 0 : Math.PI,
        aiTurnCooldown: 0,
        aiHonkCooldown: 0,
        aiPanicTimer: 0,
        isBraking: false,
        fuel: 100,
        maxFuel: 100,
      });
    } else if (policeCount < targetFoot && sim.peds.length < 34) {
      const ang = Math.random() * Math.PI * 2;
      const sx = clamp(sim.player.x + Math.cos(ang) * 28, -195, 145);
      const sz = clamp(sim.player.z + Math.sin(ang) * 28, -95, 225);
      const pos = resolveCircleBuildingsCollision(sx, sz, 0.6, sim.buildings);
      const isSwat = w.stars >= 3;
      sim.peds.push({
        id: `lspd_unit_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        policy: isSwat ? 'swat' : 'enforcer',
        x: pos.x,
        y: groundHeightAt(pos.x, pos.z),
        z: pos.z,
        vx: 0,
        vz: 0,
        yaw: 0,
        hp: isSwat ? 130 : 75,
        maxHp: isSwat ? 130 : 75,
        speed: isSwat ? 4.4 : 4.8,
        walkPhase: 0,
        alive: true,
        koTimer: 0,
        hitFlash: 0,
        attackState: 'idle',
        attackTimer: 0.9,
        strafeSign: Math.random() > 0.5 ? 1 : -1,
        shirtColor: isSwat ? 0x18181b : 0x1d4ed8,
        pantsColor: 0x0f172a,
        wanderAngle: 0,
        wanderTimer: 0,
        pedRole: 'police',
        behaviorState: 'sidewalk',
        stateTimer: 0,
        homeRoadCoord: 0,
        sidewalkAxis: 'z',
        sidewalkDir: 1,
        sidewalkSide: 1,
        crossTargetX: pos.x,
        crossTargetZ: pos.z,
        reactCooldown: 0,
      });
    }
  }
}

function updateVehicles(sim: WorldSimulation, input: InputSnapshot, dt: number): void {
  const p = sim.player;

  for (let i = 0; i < sim.vehicles.length; i++) {
    const v = sim.vehicles[i];
    if (v.hitFlash > 0) v.hitFlash = Math.max(0, v.hitFlash - dt);

    if (v.destroyed) {
      if (v.explodeTimer > 0) {
        v.explodeTimer -= dt;
        if (v.explodeTimer <= 0) {
          triggerExplosion(sim, v.x, v.y + 0.8, v.z, 9.0, 140);
        }
      }
      continue;
    }

    const spec = VEHICLE_SPECS[v.kind];
    if (v.sirenOn) {
      v.sirenPhase = (v.sirenPhase + dt * 6.5) % (Math.PI * 2);
    }

    if (spec.isHelicopter) {
      const surfaceFloorY = supportSurfaceYAt(v.x, v.z, v.y, sim.buildings);
      const isPlayerPiloting = v.occupant === 'player';
      let liftInput = 0;
      let fwdInput = 0;
      let yawInput = 0;

      if (isPlayerPiloting) {
        liftInput = (input.handbrake ? 1 : 0) - (input.sprint ? 1 : 0);
        fwdInput = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
        yawInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
        v.rotorSpeed = Math.min(26, v.rotorSpeed + dt * 16);
      } else {
        v.rotorSpeed = Math.max(0, v.rotorSpeed - dt * 14);
      }

      const targetSteer = yawInput * 0.52;
      v.steerAngle += (targetSteer - v.steerAngle) * Math.min(1, dt * 8);

      const airborne = v.y > surfaceFloorY + 0.15;
      const canFly = isPlayerPiloting && v.rotorSpeed > 11 && v.fuel > 0;

      if (canFly) {
        if (liftInput > 0) {
          v.vy += (20.5 - v.vy * 1.9) * dt;
        } else if (liftInput < 0) {
          v.vy += (-16.5 - v.vy * 1.9) * dt;
        } else if (airborne) {
          v.vy += (0.25 - v.vy * 2.8) * dt;
        } else {
          v.vy = Math.max(0, v.vy);
        }
        v.vy = clamp(v.vy, -15, 19);

        v.yaw = normalizeAngle(v.yaw + yawInput * spec.turnRate * dt);

        const fwd = forwardFromYaw(v.yaw);
        const rightX = Math.cos(v.yaw);
        const rightZ = -Math.sin(v.yaw);
        let fwdSpd = v.vx * fwd.x + v.vz * fwd.z;
        let latSpd = v.vx * rightX + v.vz * rightZ;

        if (airborne || fwdInput !== 0) {
          if (fwdInput > 0) fwdSpd += spec.accel * fwdInput * dt;
          else if (fwdInput < 0) fwdSpd -= spec.reverseAccel * -fwdInput * dt;
          else fwdSpd *= Math.exp(-1.15 * dt);
        } else {
          fwdSpd *= Math.exp(-3.8 * dt);
        }

        fwdSpd = clamp(fwdSpd, -spec.maxSpeed * 0.45, spec.maxSpeed);
        latSpd *= Math.exp(-spec.grip * dt);

        v.vx = fwd.x * fwdSpd + rightX * latSpd;
        v.vz = fwd.z * fwdSpd + rightZ * latSpd;
        v.speed = fwdSpd;
        v.isBraking = liftInput < 0;

        const powerUse =
          Math.abs(fwdInput) * 0.085 + (liftInput > 0 ? 0.07 : airborne ? 0.035 : 0.01);
        v.fuel = Math.max(0, v.fuel - dt * powerUse);
      } else {
        v.vy -= 18 * dt;
        v.vx *= Math.exp((airborne ? -0.45 : -4.2) * dt);
        v.vz *= Math.exp((airborne ? -0.45 : -4.2) * dt);
        v.speed = Math.hypot(v.vx, v.vz);
        v.isBraking = false;
      }

      const nextX = clamp(v.x + v.vx * dt, -WORLD_HALF_EXTENT + 25, WORLD_HALF_EXTENT - 25);
      const nextZ = clamp(v.z + v.vz * dt, -WORLD_HALF_EXTENT + 25, WORLD_HALF_EXTENT - 25);
      const blocking = sim.buildings.filter((b) => b.height > v.y + 0.45);
      const col = resolveCircleBuildingsCollision(nextX, nextZ, spec.halfWidth * 1.15, blocking);
      v.x = col.x;
      v.z = col.z;
      if (col.collided) {
        const vn = v.vx * col.normalX + v.vz * col.normalZ;
        if (vn < 0) {
          v.vx -= 1.15 * vn * col.normalX;
          v.vz -= 1.15 * vn * col.normalZ;
        }
      }

      v.y = clamp(v.y + v.vy * dt, -2, 340);
      const landedY = supportSurfaceYAt(v.x, v.z, v.y, sim.buildings);
      const minY = isInOcean(v.z) && isPlayerPiloting && v.rotorSpeed > 11 ? Math.max(landedY, 1.4) : landedY;
      if (v.y <= minY) {
        if (v.vy < -12 && isPlayerPiloting) {
          sim.trauma = clamp(sim.trauma + 0.2, 0, 1);
          v.hp = Math.max(20, v.hp - Math.abs(v.vy) * 1.5);
        }
        v.y = minY;
        if (v.vy < 0) v.vy = 0;
        if (!airborne && liftInput <= 0) {
          v.vx *= Math.exp(-4.0 * dt);
          v.vz *= Math.exp(-4.0 * dt);
        }
      }
      if (isPlayerPiloting && (v.y - groundHeightAt(v.x, v.z)) * 3.28084 >= 150) {
        progressDailyChallenge(sim, 'air_altitude', 1);
      }
      continue;
    }

    if (spec.isAirplane) {
      const surfaceFloorY = supportSurfaceYAt(v.x, v.z, v.y, sim.buildings);
      const isPlayerPiloting = v.occupant === 'player';
      const pitchUpInput = isPlayerPiloting && input.handbrake ? 1 : 0; // Space = climb / rotate nose up
      const diveInput = isPlayerPiloting && input.sprint ? 1 : 0; // Shift = dive / descend
      const throttleInput = isPlayerPiloting
        ? (input.forward ? 1 : 0) - (input.backward ? 1 : 0)
        : 0;
      const yawInput = isPlayerPiloting ? (input.left ? 1 : 0) - (input.right ? 1 : 0) : 0;

      const targetSteer = yawInput * 0.56;
      v.steerAngle += (targetSteer - v.steerAngle) * Math.min(1, dt * 7.5);
      v.rotorSpeed = isPlayerPiloting
        ? clamp(v.rotorSpeed + dt * (throttleInput > 0 ? 22 : 12), 10, 32)
        : Math.max(0, v.rotorSpeed - dt * 12);

      const airborne = v.y > surfaceFloorY + 0.25;
      const fwd = forwardFromYaw(v.yaw);
      const rightX = Math.cos(v.yaw);
      const rightZ = -Math.sin(v.yaw);
      let fwdSpd = v.vx * fwd.x + v.vz * fwd.z;
      let latSpd = v.vx * rightX + v.vz * rightZ;

      if (isPlayerPiloting && v.fuel > 0) {
        if (throttleInput > 0) {
          fwdSpd += spec.accel * dt;
        } else if (throttleInput < 0) {
          if (fwdSpd > 2.5) fwdSpd -= spec.brakeForce * dt;
          else if (!airborne) fwdSpd -= spec.reverseAccel * dt;
        } else if (airborne) {
          // Cruise momentum glide
          fwdSpd *= Math.exp(-0.18 * dt);
        } else {
          fwdSpd *= Math.exp(-1.2 * dt);
        }
        v.fuel = Math.max(
          0,
          v.fuel - dt * (Math.abs(throttleInput) * 0.068 + (airborne ? 0.036 : 0.008))
        );
      } else {
        fwdSpd *= Math.exp((airborne ? -0.35 : -2.6) * dt);
      }

      fwdSpd = clamp(fwdSpd, airborne ? 12 : -8, spec.maxSpeed);
      const minTakeoffSpeed = 14;
      const liftRatio = clamp((fwdSpd - minTakeoffSpeed) / 14, 0, 1);

      if (isPlayerPiloting && (airborne || (pitchUpInput > 0 && fwdSpd >= minTakeoffSpeed))) {
        if (pitchUpInput > 0 && fwdSpd >= minTakeoffSpeed) {
          v.vy += ((16 + liftRatio * 10) - v.vy * 1.6) * dt;
        } else if (diveInput > 0) {
          v.vy += (-18 - v.vy * 1.6) * dt;
        } else if (airborne) {
          // Aerodynamic wing lift keeps cruising aircraft level unless stalling
          const stallSink = fwdSpd < 15 ? -6.5 : 0.35;
          v.vy += (stallSink - v.vy * 2.2) * dt;
        }
      } else if (airborne) {
        v.vy -= 14 * dt;
      } else {
        v.vy = 0;
      }
      v.vy = clamp(v.vy, -24, 26);

      const turnScale = airborne ? 1.0 : clamp(Math.abs(fwdSpd) / 8, 0.25, 1.0);
      v.yaw = normalizeAngle(v.yaw + yawInput * spec.turnRate * turnScale * dt);

      const nfwd = forwardFromYaw(v.yaw);
      const nRightX = Math.cos(v.yaw);
      const nRightZ = -Math.sin(v.yaw);
      latSpd *= Math.exp(-spec.grip * dt);

      v.vx = nfwd.x * fwdSpd + nRightX * latSpd;
      v.vz = nfwd.z * fwdSpd + nRightZ * latSpd;
      v.speed = fwdSpd;
      v.wheelSpin += fwdSpd * dt * 2.0;
      v.isBraking = !airborne && throttleInput < 0 && fwdSpd > 2;

      const nextX = clamp(v.x + v.vx * dt, -WORLD_HALF_EXTENT + 35, WORLD_HALF_EXTENT - 35);
      const nextZ = clamp(v.z + v.vz * dt, -WORLD_HALF_EXTENT + 35, WORLD_HALF_EXTENT - 35);
      const blocking = sim.buildings.filter((b) => b.height > v.y + 0.5);
      const col = resolveCircleBuildingsCollision(nextX, nextZ, spec.halfWidth * 1.15, blocking);
      v.x = col.x;
      v.z = col.z;
      if (col.collided) {
        const vn = v.vx * col.normalX + v.vz * col.normalZ;
        if (vn < 0) {
          v.vx -= 1.1 * vn * col.normalX;
          v.vz -= 1.1 * vn * col.normalZ;
        }
        if (Math.hypot(v.vx, v.vz) > 16 && isPlayerPiloting) {
          sim.trauma = clamp(sim.trauma + 0.24, 0, 1);
          v.hp = Math.max(15, v.hp - 12);
        }
      }

      v.y = clamp(v.y + v.vy * dt, -2, 420);
      const landedY = supportSurfaceYAt(v.x, v.z, v.y, sim.buildings);
      const minY = isInOcean(v.z) && airborne ? Math.max(landedY, 1.2) : landedY;
      if (v.y <= minY) {
        if (v.vy < -15 && isPlayerPiloting) {
          sim.trauma = clamp(sim.trauma + 0.2, 0, 1);
          v.hp = Math.max(15, v.hp - Math.abs(v.vy));
        }
        v.y = minY;
        if (v.vy < 0) v.vy = 0;
      }
      if (isPlayerPiloting && (v.y - groundHeightAt(v.x, v.z)) * 3.28084 >= 150) {
        progressDailyChallenge(sim, 'air_altitude', 1);
      }
      continue;
    }

    let throttle = 0;
    let steerInput = 0;
    let handbrake = false;

    if (v.occupant === 'player') {
      throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
      steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      handbrake = input.handbrake;
      if (input.sprint && throttle > 0) {
        throttle = 1.25; // Nitro/rush push
      }
      v.isBraking = handbrake || (throttle < 0 && v.speed > 1.0);
    } else if (v.occupant === 'traffic') {
      const driverCtrl = updateTrafficDriver(sim, v, dt);
      throttle = driverCtrl.throttle;
      steerInput = driverCtrl.steerInput;
      handbrake = driverCtrl.handbrake;
    } else if (v.occupant === 'police') {
      if (sim.wanted.stars <= 0) {
        v.occupant = 'traffic';
        v.aiBehavior = 'cruise';
        v.aiTargetYaw = Math.round(v.yaw / (Math.PI * 0.5)) * (Math.PI * 0.5);
        v.isBraking = false;
      } else {
        // Interceptor policy: steer toward player, accelerate aggressively, ram/block
        v.aiBehavior = 'pursuit';
        const dx = p.x - v.x;
        const dz = p.z - v.z;
        const dist = Math.hypot(dx, dz);
        const targetYaw = Math.atan2(dx, dz);
        const err = normalizeAngle(targetYaw - v.yaw);
        steerInput = clamp(err * 2.2, -1, 1);
        throttle = dist > 7 ? 0.92 : 0.25;
        v.isBraking = dist <= 7 && v.speed > 4;

        // Disembark an enforcer officer if close and stopped
        v.aiFireCooldown -= dt;
        if (dist < 16 && v.aiFireCooldown <= 0 && sim.peds.length < 34) {
          v.aiFireCooldown = 4.5;
          const sx = v.x - Math.cos(v.yaw) * 2.1;
          const sz = v.z + Math.sin(v.yaw) * 2.1;
          const safe = resolveCircleBuildingsCollision(sx, sz, 0.6, sim.buildings);
          sim.peds.push({
            id: `car_cop_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            policy: sim.wanted.stars >= 3 ? 'swat' : 'enforcer',
            x: safe.x,
            y: groundHeightAt(safe.x, safe.z),
            z: safe.z,
            vx: 0,
            vz: 0,
            yaw: targetYaw,
            hp: 80,
            maxHp: 80,
            speed: 4.8,
            walkPhase: 0,
            alive: true,
            koTimer: 0,
            hitFlash: 0,
            attackState: 'idle',
            attackTimer: 0.7,
            strafeSign: 1,
            shirtColor: 0x1d4ed8,
            pantsColor: 0x0f172a,
            wanderAngle: 0,
            wanderTimer: 0,
            pedRole: 'police',
            behaviorState: 'sidewalk',
            stateTimer: 0,
            homeRoadCoord: 0,
            sidewalkAxis: 'z',
            sidewalkDir: 1,
            sidewalkSide: 1,
            crossTargetX: safe.x,
            crossTargetZ: safe.z,
            reactCooldown: 0,
          });
        }
      }
    } else {
      v.isBraking = false;
    }

    // Visual wheel steering
    const targetSteer = steerInput * 0.52;
    v.steerAngle += (targetSteer - v.steerAngle) * Math.min(1, dt * 11);

    const fwd = forwardFromYaw(v.yaw);
    const rightX = Math.cos(v.yaw);
    const rightZ = -Math.sin(v.yaw);

    // Decompose current velocity into forward & lateral components
    let fwdSpeed = v.vx * fwd.x + v.vz * fwd.z;
    let latSpeed = v.vx * rightX + v.vz * rightZ;

    if (throttle > 0) {
      fwdSpeed += spec.accel * throttle * dt;
    } else if (throttle < 0) {
      if (fwdSpeed > 1.5) {
        fwdSpeed -= spec.brakeForce * dt;
      } else {
        fwdSpeed -= spec.reverseAccel * dt;
      }
    } else {
      // Natural rolling drag
      fwdSpeed *= Math.exp(-1.5 * dt);
    }

    if (handbrake) {
      fwdSpeed *= Math.exp(-3.4 * dt);
    }

    const isEv = Boolean(spec.isElectric);
    if (v.occupant === 'player') {
      if (isEv && (throttle < -0.05 || handbrake) && fwdSpeed > 2.0) {
        v.fuel = Math.min(v.maxFuel, v.fuel + dt * 0.36);
      } else if (Math.abs(throttle) > 0.05) {
        v.fuel = Math.max(0, v.fuel - dt * (isEv ? 0.078 : 0.105) * Math.abs(throttle));
      }
    }

    const baseMaxSpd = throttle > 1 ? spec.maxSpeed * 1.15 : spec.maxSpeed;
    const maxSpd = v.occupant === 'player' && v.fuel <= 0 ? Math.min(baseMaxSpd, 11.5) : baseMaxSpd;
    fwdSpeed = clamp(fwdSpeed, -spec.maxSpeed * 0.42, maxSpd);

    // Steering turns proportional to speed (reverse flips steering direction)
    const speedFactor = clamp(Math.abs(fwdSpeed) / 7.5, 0, 1);
    const dirSign = fwdSpeed >= -0.2 ? 1 : -1;
    if (Math.abs(steerInput) > 0.01 && speedFactor > 0.04) {
      v.yaw = normalizeAngle(
        v.yaw + steerInput * spec.turnRate * speedFactor * dirSign * (handbrake ? 1.32 : 1.0) * dt
      );
    }

    // Recompute basis after yaw update & damp lateral velocity (grip vs drift)
    const newFwd = forwardFromYaw(v.yaw);
    const newRightX = Math.cos(v.yaw);
    const newRightZ = -Math.sin(v.yaw);
    const wetGripScale = 1 - sim.weather.wetness * 0.24;
    const activeGrip = (handbrake ? spec.driftGrip : spec.grip) * wetGripScale;
    latSpeed *= Math.exp(-activeGrip * dt);

    v.vx = newFwd.x * fwdSpeed + newRightX * latSpeed;
    v.vz = newFwd.z * fwdSpeed + newRightZ * latSpeed;
    v.speed = fwdSpeed;
    v.wheelSpin += fwdSpeed * dt * 2.2;

    const nextX = v.x + v.vx * dt;
    const nextZ = v.z + v.vz * dt;
    const colRadius = spec.halfWidth * 1.15;
    const col = resolveCircleBuildingsCollision(nextX, nextZ, colRadius, sim.buildings);
    v.x = col.x;
    v.z = col.z;

    if (col.collided) {
      const impactSpeed = Math.hypot(v.vx, v.vz);
      if (impactSpeed > 12 && v.occupant === 'player') {
        sim.trauma = clamp(sim.trauma + 0.22, 0, 1);
        v.hp -= impactSpeed * 0.8;
      }
      // Slide along wall normal
      const vn = v.vx * col.normalX + v.vz * col.normalZ;
      if (vn < 0) {
        v.vx -= (1.2 * vn) * col.normalX;
        v.vz -= (1.2 * vn) * col.normalZ;
        v.vx *= 0.72;
        v.vz *= 0.72;
      }
    }

    // Ocean water hazard slows & damages vehicle
    if (isInOcean(v.z)) {
      v.vx *= Math.exp(-4.5 * dt);
      v.vz *= Math.exp(-4.5 * dt);
      v.hp -= dt * 35;
      if (v.hp <= 0 && !v.destroyed) {
        v.destroyed = true;
        v.explodeTimer = 0.05;
      }
    }

    v.y = groundHeightAt(v.x, v.z);

    // Run over peds if moving fast
    if (Math.abs(v.speed) > 7.5 && (v.occupant === 'player' || (v.occupant === 'traffic' && v.aiBehavior === 'panic'))) {
      for (let j = 0; j < sim.peds.length; j++) {
        const ped = sim.peds[j];
        if (!ped.alive) continue;
        const dx = ped.x - v.x;
        const dz = ped.z - v.z;
        if (dx * dx + dz * dz < 2.2 * 2.2) {
          damagePed(sim, ped, 100, v.vx, v.vz);
        }
      }
    }
  }

  // Vehicle vs Vehicle collisions
  for (let i = 0; i < sim.vehicles.length; i++) {
    const a = sim.vehicles[i];
    for (let j = i + 1; j < sim.vehicles.length; j++) {
      const b = sim.vehicles[j];
      if (Math.abs(a.y - b.y) > 3.5) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const minSep = 2.6;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < minSep * minSep) {
        const dist = Math.sqrt(d2);
        const nx = dx / dist;
        const nz = dz / dist;
        const push = (minSep - dist) * 0.5;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
        const relVx = a.vx - b.vx;
        const relVz = a.vz - b.vz;
        const impact = relVx * nx + relVz * nz;
        if (impact > 0) {
          a.vx -= nx * impact * 0.55;
          a.vz -= nz * impact * 0.55;
          b.vx += nx * impact * 0.55;
          b.vz += nz * impact * 0.55;
          if (impact > 5 && (a.occupant === 'player' || b.occupant === 'player')) {
            const trafficVeh = a.occupant === 'traffic' ? a : b.occupant === 'traffic' ? b : null;
            if (trafficVeh) {
              trafficVeh.aiBehavior = 'panic';
              trafficVeh.aiPanicTimer = 5.0;
              if (trafficVeh.aiHonkCooldown <= 0) {
                trafficVeh.aiHonkCooldown = 2.5;
                sim.events.push({ type: 'horn', x: trafficVeh.x, y: trafficVeh.y + 1, z: trafficVeh.z });
              }
            }
            if (impact > 10) {
              sim.trauma = clamp(sim.trauma + 0.18, 0, 1);
              sim.lastThreatTimer = 4.0;
              sim.lastThreatX = sim.player.x;
              sim.lastThreatZ = sim.player.z;
              if (a.occupant === 'police' || b.occupant === 'police') {
                addWantedHeat(sim, 12);
              }
            }
          }
        }
      }
    }
  }
}

function updateTrafficDriver(
  sim: WorldSimulation,
  v: VehicleState,
  dt: number
): { throttle: number; steerInput: number; handbrake: boolean } {
  const p = sim.player;
  const spec = VEHICLE_SPECS[v.kind];

  if (v.aiTurnCooldown > 0) v.aiTurnCooldown = Math.max(0, v.aiTurnCooldown - dt);
  if (v.aiHonkCooldown > 0) v.aiHonkCooldown = Math.max(0, v.aiHonkCooldown - dt);
  if (v.aiPanicTimer > 0) v.aiPanicTimer = Math.max(0, v.aiPanicTimer - dt);

  // Check if player created a nearby threat (gunshots, explosion, hijacking, heavy ram)
  if (sim.lastThreatTimer > 0) {
    const td = Math.hypot(v.x - sim.lastThreatX, v.z - sim.lastThreatZ);
    if (td < 38) {
      v.aiBehavior = 'panic';
      v.aiPanicTimer = Math.max(v.aiPanicTimer, 5.0);
    }
  }
  if (v.aiBehavior === 'panic' && v.aiPanicTimer <= 0) {
    v.aiBehavior = 'cruise';
  }

  const targetFwd = forwardFromYaw(v.aiTargetYaw);
  const movingNS = Math.abs(targetFwd.z) > Math.abs(targetFwd.x);

  // Perimeter turnback so Downtown & Midtown traffic stays circulating cleanly on city grid
  if (movingNS) {
    if ((targetFwd.z > 0 && v.z > 218) || (targetFwd.z < 0 && v.z < -74)) {
      const turnDir = v.x > -24 ? -1 : 1;
      v.aiTargetYaw = turnDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      v.aiTurnCooldown = 2.4;
    }
  } else {
    const maxEw = Math.abs(v.z) <= 80 && Math.abs(v.z + 72) > 12 ? 74 : 124;
    const minEw = Math.abs(v.z) <= 80 && Math.abs(v.z + 72) > 12 ? -74 : -170;
    if ((targetFwd.x > 0 && v.x > maxEw) || (targetFwd.x < 0 && v.x < minEw)) {
      const turnDir = v.z > 72 ? -1 : 1;
      v.aiTargetYaw = turnDir > 0 ? 0 : Math.PI;
      v.aiTurnCooldown = 2.4;
    }
  }

  // Intersection decision (straight, right turn, left turn) when green or panicking
  if (v.aiTurnCooldown <= 0) {
    const roadCrossed = movingNS
      ? ROAD_COORDS_Z.find((r) => (r - v.z) * Math.sign(targetFwd.z) > -1.0 && (r - v.z) * Math.sign(targetFwd.z) < 4.5)
      : ROAD_COORDS_X.find((r) => (r - v.x) * Math.sign(targetFwd.x) > -1.0 && (r - v.x) * Math.sign(targetFwd.x) < 4.5);

    if (roadCrossed !== undefined) {
      const hasGreen =
        v.aiBehavior === 'panic' ||
        (movingNS ? sim.trafficPhase === 'ns_green' : sim.trafficPhase === 'ew_green');
      if (hasGreen) {
        // Deterministic pseudo-random choice per intersection + vehicle id hash
        const hash = Math.abs(Math.round(v.x * 3 + v.z * 7 + v.id.charCodeAt(v.id.length - 1)));
        const choice = hash % 10;
        if (choice < 2) {
          // Turn right (-90 deg)
          v.aiTargetYaw = normalizeAngle(v.aiTargetYaw - Math.PI * 0.5);
          v.aiTurnCooldown = 2.8;
        } else if (choice === 2 || choice === 3) {
          // Turn left (+90 deg)
          v.aiTargetYaw = normalizeAngle(v.aiTargetYaw + Math.PI * 0.5);
          v.aiTurnCooldown = 2.8;
        } else {
          v.aiTurnCooldown = 2.0;
        }
      }
    }
  }

  // Lane-centering steering toward right-hand lane along nearest avenue
  const alignedFwd = forwardFromYaw(v.aiTargetYaw);
  const alignedNS = Math.abs(alignedFwd.z) > Math.abs(alignedFwd.x);
  const laneRoad = alignedNS ? nearestRoadX(v.x) : nearestRoadZ(v.z);
  const desiredLaneX = alignedNS ? laneRoad - Math.cos(v.aiTargetYaw) * 3.1 : v.x;
  const desiredLaneZ = alignedNS ? v.z : laneRoad + Math.sin(v.aiTargetYaw) * 3.1;
  const lateralOffset = alignedNS ? desiredLaneX - v.x : desiredLaneZ - v.z;
  const laneCorrection = clamp(
    (alignedNS ? lateralOffset * Math.sign(alignedFwd.z) : -lateralOffset * Math.sign(alignedFwd.x)) * 0.085,
    -0.42,
    0.42
  );

  const desiredYaw = normalizeAngle(v.aiTargetYaw + laneCorrection);
  const yawErr = normalizeAngle(desiredYaw - v.yaw);
  const steerInput = clamp(yawErr * 2.4, -1, 1);

  // Determine desired cruising speed & hazards ahead
  const isPanicking = v.aiBehavior === 'panic';
  let desiredSpeed = isPanicking ? spec.maxSpeed * 0.88 : v.aiTargetSpeed;
  let shouldStop = false;
  let hornTrigger = false;

  const curFwd = forwardFromYaw(v.yaw);
  const curRightX = Math.cos(v.yaw);
  const curRightZ = -Math.sin(v.yaw);

  // 1. Traffic Signal Stop Line Check (unless panicking)
  if (!isPanicking) {
    const curNS = Math.abs(curFwd.z) > Math.abs(curFwd.x);
    const hasGreen = curNS ? sim.trafficPhase === 'ns_green' : sim.trafficPhase === 'ew_green';
    if (!hasGreen) {
      const stopList = curNS ? ROAD_COORDS_Z : ROAD_COORDS_X;
      for (const r of stopList) {
        const distToLine = curNS ? (r - v.z) * Math.sign(curFwd.z) : (r - v.x) * Math.sign(curFwd.x);
        if (distToLine > 8.2 && distToLine < 16.0) {
          shouldStop = true;
          desiredSpeed = 0;
          break;
        }
      }
    }
  }

  // 2. Forward Corridor Sensor: other vehicles, player, and jaywalkers/pedestrians
  let minAheadGap = 999;
  for (let j = 0; j < sim.vehicles.length; j++) {
    const other = sim.vehicles[j];
    if (other.id === v.id || other.destroyed) continue;
    const dx = other.x - v.x;
    const dz = other.z - v.z;
    const fwdDist = dx * curFwd.x + dz * curFwd.z;
    if (fwdDist > 1.5 && fwdDist < 16.0) {
      const latDist = Math.abs(dx * curRightX + dz * curRightZ);
      if (latDist < 2.25 && fwdDist < minAheadGap) {
        minAheadGap = fwdDist;
        if (other.occupant === 'player' && fwdDist < 10.0) {
          hornTrigger = true;
        }
      }
    }
  }

  // Check player on foot blocking the lane
  if (!p.inVehicleId) {
    const dx = p.x - v.x;
    const dz = p.z - v.z;
    const fwdDist = dx * curFwd.x + dz * curFwd.z;
    if (fwdDist > 0.8 && fwdDist < 13.0) {
      const latDist = Math.abs(dx * curRightX + dz * curRightZ);
      if (latDist < 2.15 && fwdDist < minAheadGap) {
        minAheadGap = fwdDist;
        if (fwdDist < 9.5) hornTrigger = true;
      }
    }
  }

  // Check pedestrians / jaywalkers crossing ahead
  if (!isPanicking) {
    for (let j = 0; j < sim.peds.length; j++) {
      const ped = sim.peds[j];
      if (!ped.alive) continue;
      const dx = ped.x - v.x;
      const dz = ped.z - v.z;
      const fwdDist = dx * curFwd.x + dz * curFwd.z;
      if (fwdDist > 0.8 && fwdDist < 11.5) {
        const latDist = Math.abs(dx * curRightX + dz * curRightZ);
        if (latDist < 2.2 && fwdDist < minAheadGap) {
          minAheadGap = fwdDist;
          if (fwdDist < 8.5 && latDist < 1.85) hornTrigger = true;
        }
      }
    }
  }

  if (minAheadGap < 15.0) {
    if (!isPanicking) v.aiBehavior = 'yield';
    if (minAheadGap < 7.5) {
      shouldStop = true;
      desiredSpeed = 0;
    } else {
      desiredSpeed = Math.min(desiredSpeed, (minAheadGap - 7.5) * 1.45);
    }
  } else if (!isPanicking && !shouldStop) {
    v.aiBehavior = 'cruise';
  }

  if (hornTrigger && v.aiHonkCooldown <= 0) {
    v.aiHonkCooldown = isPanicking ? 1.8 : 3.4;
    sim.events.push({ type: 'horn', x: v.x, y: v.y + 1.0, z: v.z });
  }

  let throttle = 0;
  if (shouldStop) {
    throttle = v.speed > 2.0 ? -0.6 : 0;
    v.vx *= Math.exp(-5.5 * dt);
    v.vz *= Math.exp(-5.5 * dt);
    v.isBraking = true;
  } else if (v.speed < desiredSpeed - 0.5) {
    throttle = isPanicking ? 0.96 : 0.55;
    v.isBraking = false;
  } else if (v.speed > desiredSpeed + 1.2) {
    throttle = -0.35;
    v.isBraking = true;
  } else {
    throttle = 0.22;
    v.isBraking = false;
  }

  return { throttle, steerInput, handbrake: false };
}

function updatePlayer(sim: WorldSimulation, input: InputSnapshot, dt: number): void {
  const p = sim.player;
  if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);
  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

  if (input.interactJustPressed) {
    toggleEnterExitVehicle(sim);
  }

  if (p.inVehicleId) {
    const v = sim.vehicles.find((item) => item.id === p.inVehicleId);
    if (v && !v.destroyed) {
      p.x = v.x;
      p.y = v.y;
      p.z = v.z;
      p.yaw = v.yaw;
      p.vx = v.vx;
      p.vz = v.vz;
    } else {
      p.inVehicleId = null;
    }
    if (input.fireHeld || input.fireJustPressed) {
      firePlayerWeapon(sim, input.aimYawOffset);
    }
    p.hunger = Math.max(0, p.hunger - dt * 0.22);
    if (p.hunger <= 0) {
      p.hp = Math.max(10, p.hp - dt * 0.6);
    }
    return;
  }

  // On-foot movement relative to player/camera heading
  const moveFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
  const moveTurn = (input.left ? 1 : 0) - (input.right ? 1 : 0);

  // Smooth steering/facing when turning or strafing
  if (moveTurn !== 0) {
    p.yaw = normalizeAngle(p.yaw + moveTurn * 2.85 * dt);
  }

  const sprinting = input.sprint && moveFwd > 0 && p.stamina > 5;
  const hungerDrainRate = sprinting ? 0.95 : moveFwd !== 0 ? 0.5 : 0.24;
  const prevHunger = p.hunger;
  p.hunger = Math.max(0, p.hunger - hungerDrainRate * dt);
  if (prevHunger > 20 && p.hunger <= 20 && !sim.bannerText) {
    sim.bannerText = 'LOW HUNGER · VISIT BURGER SHOT, 24/7 OR HOTEL';
    sim.bannerTone = 'crimson';
    sim.bannerTimer = 3.0;
  }
  if (p.hunger <= 0) {
    p.hp = Math.max(10, p.hp - dt * 0.65);
  }

  const staminaRegen = p.hunger <= 20 ? 8 : 16;
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - 22 * dt);
  } else {
    p.stamina = Math.min(p.maxStamina, p.stamina + staminaRegen * dt);
  }

  const targetSpeed = moveFwd !== 0 ? (sprinting ? 10.6 : 6.4) * moveFwd : 0;
  const fwd = forwardFromYaw(p.yaw);
  const targetVx = fwd.x * targetSpeed;
  const targetVz = fwd.z * targetSpeed;

  const accel = p.grounded ? 14 : 5;
  p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);
  p.vz += (targetVz - p.vz) * Math.min(1, accel * dt);

  // Jump with squash & stretch
  if (input.jumpJustPressed && p.grounded) {
    p.vy = 7.4;
    p.grounded = false;
    p.squashY = 1.22;
    sim.events.push({ type: 'jump', x: p.x, y: p.y, z: p.z });
  }

  if (sim.doorTransition) {
    p.vx *= Math.exp(-12 * dt);
    p.vz *= Math.exp(-12 * dt);
    p.vy = 0;
    p.grounded = true;
    p.walkPhase = 0;
    return;
  }

  p.vy -= 21 * dt;
  const nextX = p.x + p.vx * dt;
  const nextZ = p.z + p.vz * dt;
  let floorY = 0;

  if (sim.activeInterior) {
    const interior = sim.activeInterior;
    let clampedX = clamp(nextX, -8.8, 8.8);
    const clampedZ = clamp(nextZ, -6.8, 6.8);

    // Prevent stepping sideways off upper-floor stairwell railing into open shaft unless entering from landing openings
    if (interior.totalFloors > 1 && p.y > INTERIOR_BASE_Y + 2.2 && Math.abs(clampedZ) < 3.75) {
      if (p.x >= -5.2 && clampedX < -5.2) {
        clampedX = -5.18;
      } else if (p.x < -5.2 && clampedX >= -5.2) {
        clampedX = -5.26;
      }
    }

    p.x = clampedX;
    p.z = clampedZ;
    floorY = interiorFloorYAt(p.x, p.z, p.y, interior.totalFloors, interior.elevatorY);
    interior.currentFloor = clamp(
      Math.floor((p.y - INTERIOR_BASE_Y + 1.1) / INTERIOR_FLOOR_HEIGHT) + 1,
      1,
      interior.totalFloors
    );
    interior.nearElevator = interior.totalFloors > 1 && p.x >= 5.3 && Math.abs(p.z) <= 2.3;
    interior.nearCounterNpc = p.z <= -2.1 && p.x >= -4.2 && p.x <= 5.4;
  } else {
    const blocking = sim.buildings.filter((b) => b.height > p.y + 0.45);
    const col = resolveCircleBuildingsCollision(nextX, nextZ, 0.55, blocking);
    p.x = col.x;
    p.z = col.z;
    floorY = supportSurfaceYAt(p.x, p.z, p.y, sim.buildings);
  }

  // Parachute glide terminal descent if player jumped out of an airborne helicopter
  if (!sim.activeInterior && p.y > floorY + 2.5 && p.vy < -5.8) {
    p.vy = -5.8;
  }

  p.y += p.vy * dt;
  if (p.y <= floorY) {
    if (!p.grounded && p.vy < -4) {
      p.squashY = 0.78;
    }
    p.y = floorY;
    p.vy = 0;
    p.grounded = true;
  } else if (sim.activeInterior && Math.abs(p.y - floorY) <= 0.45 && p.vy <= 0) {
    // Keep stair descent smooth without micro-bouncing on stair treads
    p.y = floorY;
    p.vy = 0;
    p.grounded = true;
  }

  // Distance-synced walk phase (zero skating!)
  const flatSpd = Math.hypot(p.vx, p.vz);
  if (p.grounded && flatSpd > 0.25) {
    p.walkPhase += flatSpd * dt * 1.45;
  }
  p.squashY += (1 - p.squashY) * Math.min(1, dt * 12);

  // Swim recovery if walking deep into Pacific ocean
  if (!sim.activeInterior && isInOcean(p.z)) {
    p.hp = Math.max(10, p.hp - dt * 2);
  }

  if (input.fireHeld || input.fireJustPressed) {
    firePlayerWeapon(sim, input.aimYawOffset);
  }
}

function updateCivilianPed(sim: WorldSimulation, ped: PedState, dxToPlayer: number, dzToPlayer: number, distToPlayer: number, dt: number): void {
  const p = sim.player;
  if (ped.reactCooldown > 0) ped.reactCooldown = Math.max(0, ped.reactCooldown - dt);
  if (ped.stateTimer > 0) ped.stateTimer = Math.max(0, ped.stateTimer - dt);

  // 1. Highest priority: Gunfire / explosion / wanted-stars panic flee
  const threatDist = sim.lastThreatTimer > 0 ? Math.hypot(sim.lastThreatX - ped.x, sim.lastThreatZ - ped.z) : 999;
  const shouldPanic =
    (sim.wanted.stars > 0 && distToPlayer < 32) ||
    (sim.lastThreatTimer > 0 && threatDist < 32);

  if (shouldPanic) {
    const tx = sim.lastThreatTimer > 0 && threatDist < distToPlayer ? sim.lastThreatX : p.x;
    const tz = sim.lastThreatTimer > 0 && threatDist < distToPlayer ? sim.lastThreatZ : p.z;
    ped.behaviorState = 'panic_flee';
    ped.stateTimer = Math.max(ped.stateTimer, 3.2);
    const fleeYaw = Math.atan2(ped.x - tx, ped.z - tz);
    ped.yaw = lerpAngle(ped.yaw, fleeYaw, dt * 9);
    const f = forwardFromYaw(ped.yaw);
    ped.vx = f.x * 5.4;
    ped.vz = f.z * 5.4;
    return;
  }
  if (ped.behaviorState === 'panic_flee' && ped.stateTimer <= 0) {
    ped.behaviorState = 'sidewalk';
    ped.stateTimer = 3.5;
  }

  // 2. Dodge approaching fast vehicles (player or traffic)
  let threatVeh: VehicleState | null = null;
  let dodgeDirX = 0;
  let dodgeDirZ = 0;
  let bestVehDist = 9.0;

  for (let j = 0; j < sim.vehicles.length; j++) {
    const v = sim.vehicles[j];
    if (v.destroyed || Math.abs(v.speed) < 3.2) continue;
    const vx = ped.x - v.x;
    const vz = ped.z - v.z;
    const vd = Math.hypot(vx, vz);
    if (vd > bestVehDist) continue;
    const vFwd = forwardFromYaw(v.yaw);
    const dirSign = v.speed >= 0 ? 1 : -1;
    const moveFwdX = vFwd.x * dirSign;
    const moveFwdZ = vFwd.z * dirSign;
    const ahead = vx * moveFwdX + vz * moveFwdZ;
    if (ahead > 0.3 && ahead < 9.0) {
      const rightX = Math.cos(v.yaw);
      const rightZ = -Math.sin(v.yaw);
      const lat = vx * rightX + vz * rightZ;
      if (Math.abs(lat) < 2.65) {
        bestVehDist = vd;
        threatVeh = v;
        const sideSign = lat >= 0 ? 1 : -1;
        dodgeDirX = rightX * sideSign;
        dodgeDirZ = rightZ * sideSign;
      }
    }
  }

  if (threatVeh) {
    ped.behaviorState = 'dodge';
    ped.stateTimer = 0.85;
    const dodgeYaw = Math.atan2(dodgeDirX, dodgeDirZ);
    ped.yaw = lerpAngle(ped.yaw, dodgeYaw, dt * 12);
    ped.vx = dodgeDirX * 4.7;
    ped.vz = dodgeDirZ * 4.7;
    return;
  }

  // Also dodge / react if sprinting player barrels right into them
  const playerSpeed = Math.hypot(p.vx, p.vz);
  if (!p.inVehicleId && distToPlayer < 2.6 && playerSpeed > 7.2 && ped.reactCooldown <= 0) {
    ped.behaviorState = 'dodge';
    ped.stateTimer = 0.7;
    ped.reactCooldown = 3.5;
    const awayYaw = Math.atan2(-dxToPlayer, -dzToPlayer);
    ped.yaw = awayYaw;
    const f = forwardFromYaw(awayYaw);
    ped.vx = f.x * 4.1;
    ped.vz = f.z * 4.1;
    return;
  }

  if (ped.behaviorState === 'dodge') {
    if (ped.stateTimer > 0) {
      const f = forwardFromYaw(ped.yaw);
      ped.vx = f.x * 4.0;
      ped.vz = f.z * 4.0;
      return;
    }
    ped.behaviorState = 'sidewalk';
    ped.stateTimer = 2.8;
  }

  // 3. Player close curiosity / acknowledgement stare
  if (
    ped.behaviorState === 'sidewalk' &&
    !p.inVehicleId &&
    distToPlayer < 3.1 &&
    ped.reactCooldown <= 0
  ) {
    ped.behaviorState = 'react_stare';
    ped.stateTimer = 1.3;
    ped.reactCooldown = 7.0;
  }

  if (ped.behaviorState === 'react_stare') {
    const stareYaw = Math.atan2(dxToPlayer, dzToPlayer);
    ped.yaw = lerpAngle(ped.yaw, stareYaw, dt * 7);
    ped.vx = 0;
    ped.vz = 0;
    if (ped.stateTimer <= 0 || distToPlayer > 5.5) {
      ped.behaviorState = 'sidewalk';
      ped.stateTimer = 3.0;
    }
    return;
  }

  // 4. Shopper pause at storefronts
  if (ped.behaviorState === 'pause') {
    ped.vx = 0;
    ped.vz = 0;
    if (ped.stateTimer <= 0) {
      ped.behaviorState = 'sidewalk';
      ped.stateTimer = 4.0 + Math.random() * 2.5;
    }
    return;
  }

  // 5. Jaywalking look-before-crossing state
  if (ped.behaviorState === 'jaywalk_check') {
    ped.vx = 0;
    ped.vz = 0;
    const crossYaw = Math.atan2(ped.crossTargetX - ped.x, ped.crossTargetZ - ped.z);
    ped.yaw = lerpAngle(ped.yaw, crossYaw, dt * 8);

    // Scan approaching traffic along homeRoadCoord before stepping out
    let carApproaching = false;
    for (let j = 0; j < sim.vehicles.length; j++) {
      const v = sim.vehicles[j];
      if (v.destroyed || Math.abs(v.speed) < 3.5) continue;
      const d = Math.hypot(v.x - ped.x, v.z - ped.z);
      if (d < 17) {
        const vFwd = forwardFromYaw(v.yaw);
        const toPedDot = (ped.x - v.x) * vFwd.x + (ped.z - v.z) * vFwd.z;
        if (toPedDot > 0) {
          carApproaching = true;
          break;
        }
      }
    }

    if (ped.stateTimer <= 0 && !carApproaching) {
      ped.behaviorState = 'jaywalk_cross';
      ped.stateTimer = 6.5;
    } else if (carApproaching && ped.stateTimer <= 0) {
      ped.stateTimer = 0.45; // Wait briefly for gap
    }
    return;
  }

  // 6. Jaywalking brisk road crossing
  if (ped.behaviorState === 'jaywalk_cross') {
    const cx = ped.crossTargetX - ped.x;
    const cz = ped.crossTargetZ - ped.z;
    const cDist = Math.hypot(cx, cz);
    if (cDist < 1.1 || ped.stateTimer <= 0) {
      ped.sidewalkSide = (ped.sidewalkSide * -1) as 1 | -1;
      ped.behaviorState = 'sidewalk';
      ped.stateTimer = 5.0 + Math.random() * 3.5;
      return;
    }
    const crossYaw = Math.atan2(cx, cz);
    ped.yaw = lerpAngle(ped.yaw, crossYaw, dt * 9);
    const f = forwardFromYaw(ped.yaw);
    ped.vx = f.x * 3.45;
    ped.vz = f.z * 3.45;
    return;
  }

  // 7. Standard sidewalk cruising (aligned with Downtown & Midtown avenues)
  const isNearDowntownGrid = ped.x >= -190 && ped.x <= 140 && ped.z >= -85 && ped.z <= 228;
  if (isNearDowntownGrid) {
    const alongCoord = ped.sidewalkAxis === 'z' ? ped.z : ped.x;
    const targetSidePos = ped.homeRoadCoord + ped.sidewalkSide * 8.7;
    const sideErr =
      ped.sidewalkAxis === 'z' ? targetSidePos - ped.x : targetSidePos - ped.z;

    // Reverse cleanly at city perimeter
    if (ped.sidewalkAxis === 'z') {
      if ((ped.sidewalkDir > 0 && alongCoord > 218) || (ped.sidewalkDir < 0 && alongCoord < -76)) {
        ped.sidewalkDir = (ped.sidewalkDir * -1) as 1 | -1;
      }
    } else {
      if ((ped.sidewalkDir > 0 && alongCoord > 122) || (ped.sidewalkDir < 0 && alongCoord < -168)) {
        ped.sidewalkDir = (ped.sidewalkDir * -1) as 1 | -1;
      }
    }

    // Trigger jaywalking or storefront pause mid-block (away from intersections)
    const crossList = ped.sidewalkAxis === 'z' ? ROAD_COORDS_Z : ROAD_COORDS_X;
    const minCrossDist = Math.min(...crossList.map((r) => Math.abs(alongCoord - r)));
    if (ped.stateTimer <= 0 && minCrossDist > 11.5) {
      if (ped.pedRole === 'jaywalker' || (ped.pedRole === 'commuter' && Math.random() < 0.25)) {
        ped.behaviorState = 'jaywalk_check';
        ped.stateTimer = 0.95;
        const oppSide = (ped.sidewalkSide * -1) as 1 | -1;
        ped.crossTargetX =
          ped.sidewalkAxis === 'z' ? ped.homeRoadCoord + oppSide * 8.7 : ped.x;
        ped.crossTargetZ =
          ped.sidewalkAxis === 'z' ? ped.z : ped.homeRoadCoord + oppSide * 8.7;
        return;
      } else if (ped.pedRole === 'shopper') {
        ped.behaviorState = 'pause';
        ped.stateTimer = 2.4;
        return;
      } else {
        ped.stateTimer = 4.5;
      }
    }

    const baseYaw =
      ped.sidewalkAxis === 'z'
        ? ped.sidewalkDir > 0
          ? 0
          : Math.PI
        : ped.sidewalkDir > 0
          ? Math.PI * 0.5
          : -Math.PI * 0.5;
    const laneSteer = clamp(
      (ped.sidewalkAxis === 'z' ? sideErr * ped.sidewalkDir : -sideErr * ped.sidewalkDir) * 0.12,
      -0.38,
      0.38
    );
    const weatherPace = sim.weather.rainIntensity > 0.35 ? 1.15 : 1.0;
    ped.yaw = lerpAngle(ped.yaw, normalizeAngle(baseYaw + laneSteer), dt * 6);
    const f = forwardFromYaw(ped.yaw);
    ped.vx = f.x * ped.speed * weatherPace;
    ped.vz = f.z * ped.speed * weatherPace;
  } else {
    // Regional hub sidewalk/plaza patrol
    ped.wanderTimer -= dt;
    if (ped.wanderTimer <= 0) {
      ped.wanderTimer = 2.5 + Math.random() * 2.5;
      ped.wanderAngle = normalizeAngle(ped.wanderAngle + (Math.random() - 0.5) * 1.4);
    }
    const weatherPace = sim.weather.rainIntensity > 0.35 ? 1.15 : 1.0;
    ped.yaw = lerpAngle(ped.yaw, ped.wanderAngle, dt * 5);
    const f = forwardFromYaw(ped.yaw);
    ped.vx = f.x * ped.speed * weatherPace;
    ped.vz = f.z * ped.speed * weatherPace;
  }
}

function updatePeds(sim: WorldSimulation, dt: number): void {
  const p = sim.player;
  // Attack token pool: cap simultaneous enemy shooters at 3 for fair combat
  let activeShooters = 0;
  for (let i = 0; i < sim.peds.length; i++) {
    if (sim.peds[i].alive && sim.peds[i].attackState === 'windup') {
      activeShooters++;
    }
  }

  for (let i = sim.peds.length - 1; i >= 0; i--) {
    const ped = sim.peds[i];
    if (ped.hitFlash > 0) ped.hitFlash = Math.max(0, ped.hitFlash - dt);

    if (!ped.alive) {
      ped.koTimer -= dt;
      ped.x += ped.vx * dt;
      ped.z += ped.vz * dt;
      ped.vx *= Math.exp(-6 * dt);
      ped.vz *= Math.exp(-6 * dt);
      if (ped.koTimer <= 0) {
        sim.peds.splice(i, 1);
      }
      continue;
    }

    const dx = p.x - ped.x;
    const dz = p.z - ped.z;
    const dist = Math.hypot(dx, dz) || 1;

    if (ped.policy === 'traffic') {
      updateCivilianPed(sim, ped, dx, dz, dist, dt);
    } else {
      // Tactical Enforcer / SWAT policies
      const targetYaw = Math.atan2(dx, dz);
      ped.yaw = lerpAngle(ped.yaw, targetYaw, dt * 9);
      const preferredDist = ped.policy === 'swat' ? 14 : 17;

      let moveX = 0;
      let moveZ = 0;
      if (dist > preferredDist + 3) {
        moveX = (dx / dist) * ped.speed;
        moveZ = (dz / dist) * ped.speed;
      } else if (dist < preferredDist - 4) {
        moveX = -(dx / dist) * ped.speed * 0.7;
        moveZ = -(dz / dist) * ped.speed * 0.7;
      }
      // Strafe laterally during combat
      const rightX = -dz / dist;
      const rightZ = dx / dist;
      moveX += rightX * ped.strafeSign * ped.speed * 0.55;
      moveZ += rightZ * ped.strafeSign * ped.speed * 0.55;

      ped.vx += (moveX - ped.vx) * Math.min(1, dt * 8);
      ped.vz += (moveZ - ped.vz) * Math.min(1, dt * 8);

      // Combat telegraph state machine: idle -> windup (0.4s visible telegraph) -> fire -> recover
      const isMissionHostile = ped.id.startsWith('mission_enf_');
      const shouldEngage = (sim.wanted.stars > 0 || isMissionHostile) && dist < 44;

      if (shouldEngage) {
        ped.attackTimer -= dt;
        if (ped.attackState === 'idle' && ped.attackTimer <= 0 && activeShooters < 3) {
          const blocked = raycastBuildings(ped.x, ped.z, dx / dist, dz / dist, dist, sim.buildings);
          if (blocked === null) {
            ped.attackState = 'windup';
            ped.attackTimer = ped.policy === 'swat' ? 0.38 : 0.48;
            activeShooters++;
          } else {
            ped.attackTimer = 0.5;
          }
        } else if (ped.attackState === 'windup' && ped.attackTimer <= 0) {
          // Fire projectile toward player with slight spread
          const aimYaw = targetYaw + (Math.random() - 0.5) * 0.09;
          const aimDir = forwardFromYaw(aimYaw);
          sim.projectiles.push({
            id: sim.nextProjectileId++,
            fromPlayer: false,
            x: ped.x + aimDir.x * 0.9,
            y: ped.y + 1.35,
            z: ped.z + aimDir.z * 0.9,
            vx: aimDir.x * 64,
            vy: 0,
            vz: aimDir.z * 64,
            damage: ped.policy === 'swat' ? 14 : 9,
            explosiveRadius: 0,
            life: 0.9,
            color: 0xf87171,
          });
          sim.events.push({ type: 'shoot', x: ped.x, y: ped.y + 1.35, z: ped.z, weaponId: 'pistol' });
          ped.attackState = 'recover';
          ped.attackTimer = ped.policy === 'swat' ? 0.65 : 1.05;
          ped.strafeSign = Math.random() > 0.5 ? 1 : -1;
        } else if (ped.attackState === 'recover' && ped.attackTimer <= 0) {
          ped.attackState = 'idle';
          ped.attackTimer = 0.4 + Math.random() * 0.5;
        }
      } else {
        ped.attackState = 'idle';
      }
    }

    const col = resolveCircleBuildingsCollision(ped.x + ped.vx * dt, ped.z + ped.vz * dt, 0.5, sim.buildings);
    if (col.collided && ped.policy === 'traffic') {
      if (ped.behaviorState === 'sidewalk') {
        ped.sidewalkDir = (ped.sidewalkDir * -1) as 1 | -1;
      }
      ped.wanderAngle = normalizeAngle(ped.wanderAngle + Math.PI * 0.75);
    }
    ped.x = col.x;
    ped.z = col.z;
    ped.y = groundHeightAt(ped.x, ped.z);
    const flatSpd = Math.hypot(ped.vx, ped.vz);
    if (flatSpd > 0.2) ped.walkPhase += flatSpd * dt * 1.5;
  }
}

function maintainStreetPopulation(sim: WorldSimulation, dt: number): void {
  sim.streetPopTimer -= dt;
  if (sim.streetPopTimer > 0) return;
  sim.streetPopTimer = 1.4;

  const p = sim.player;
  const shirts = [0xe11d48, 0x0284c7, 0xd97706, 0x10b981, 0xf4f4f5, 0x7c3aed];
  const pants = [0x1e293b, 0x334155, 0x3f3f46, 0x172554];
  const roles: PedState['pedRole'][] = ['commuter', 'jaywalker', 'stroller', 'shopper'];

  // Replenish civilian pedestrians up to 24 when knocked out or player travels to distant hubs
  let civCount = 0;
  for (let i = sim.peds.length - 1; i >= 0; i--) {
    const ped = sim.peds[i];
    if (ped.policy === 'traffic' && ped.alive) {
      const distFromPlayer = Math.hypot(ped.x - p.x, ped.z - p.z);
      const inDowntown = ped.x >= -190 && ped.x <= 140 && ped.z >= -85 && ped.z <= 230;
      if (!inDowntown && distFromPlayer > 140) {
        sim.peds.splice(i, 1);
      } else {
        civCount++;
      }
    }
  }

  if (civCount < 22 && sim.peds.length < 32) {
    const idx = Math.floor(Math.random() * 10000);
    const playerInDowntown = p.x >= -205 && p.x <= 155 && p.z >= -95 && p.z <= 240;
    if (playerInDowntown || Math.hypot(p.x, p.z + 145) < 40) {
      const axis: 'x' | 'z' = Math.random() > 0.5 ? 'z' : 'x';
      const roadCoord =
        axis === 'z'
          ? ROAD_COORDS_X[idx % ROAD_COORDS_X.length]
          : ([-72, 120, 168, 216] as const)[idx % 4];
      const side: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
      const dir: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
      const along = axis === 'z' ? -62 + Math.random() * 270 : -155 + Math.random() * 270;
      sim.peds.push(
        makeCivilianPed(
          `civ_dyn_${Date.now()}_${idx}`,
          roadCoord,
          along,
          axis,
          side,
          dir,
          roles[idx % roles.length],
          shirts[idx % shirts.length],
          pants[idx % pants.length],
          idx
        )
      );
    } else {
      // Populate local pedestrians around the player's current regional district
      const ang = Math.random() * Math.PI * 2;
      const r = 18 + Math.random() * 24;
      const sx = p.x + Math.cos(ang) * r;
      const sz = p.z + Math.sin(ang) * r;
      if (!isInOcean(sz)) {
        const safe = resolveCircleBuildingsCollision(sx, sz, 0.6, sim.buildings);
        sim.peds.push({
          ...makeCivilianPed(
            `civ_hub_${Date.now()}_${idx}`,
            0,
            0,
            'z',
            1,
            1,
            roles[idx % roles.length],
            shirts[idx % shirts.length],
            pants[idx % pants.length],
            idx
          ),
          x: safe.x,
          y: groundHeightAt(safe.x, safe.z),
          z: safe.z,
          wanderAngle: ang + Math.PI,
        });
      }
    }
  }

  // Replenish ambient AI traffic vehicles if destroyed (keep <= 22 total vehicles)
  const activeTraffic = sim.vehicles.filter((v) => !v.destroyed && v.occupant === 'traffic').length;
  if (activeTraffic < 11 && sim.vehicles.length < 22) {
    const kinds: VehicleKind[] = ['sedan', 'sports', 'suv', 'muscle', 'tailgater', 'ev_sedan'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const spec = VEHICLE_SPECS[kind];
    const axisZ = Math.random() > 0.5;
    const roadList = axisZ ? ROAD_COORDS_X : ([-72, 120, 168, 216] as const);
    const laneIdx = Math.floor(Math.random() * roadList.length);
    const roadCoord = roadList[laneIdx];
    const dir: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
    const yaw = axisZ ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const x = axisZ ? roadCoord - Math.cos(yaw) * 3.1 : dir > 0 ? -155 : 115;
    const z = axisZ ? (dir > 0 ? -68 : 208) : roadCoord + Math.sin(yaw) * 3.1;
    const clear = sim.vehicles.every((o) => Math.hypot(o.x - x, o.z - z) > 8);
    if (clear) {
      sim.vehicles.push({
        id: `traffic_dyn_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        kind,
        name: spec.name,
        color: spec.primaryColors[Math.floor(Math.random() * spec.primaryColors.length)],
        x,
        y: groundHeightAt(x, z),
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw,
        steerAngle: 0,
        speed: 9.5,
        wheelSpin: 0,
        rotorSpeed: 0,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        occupant: 'traffic',
        trafficLaneIndex: laneIdx,
        trafficDir: dir,
        sirenOn: false,
        sirenPhase: 0,
        destroyed: false,
        explodeTimer: 0,
        hitFlash: 0,
        aiFireCooldown: 1.5,
        aiBehavior: 'cruise',
        aiTargetSpeed: 10.5 + Math.random() * 4.0,
        aiTargetYaw: yaw,
        aiTurnCooldown: 1.5,
        aiHonkCooldown: 0,
        aiPanicTimer: 0,
        isBraking: false,
        fuel: 80,
        maxFuel: 100,
      });
    }
  }
}

function updateProjectiles(sim: WorldSimulation, dt: number): void {
  const p = sim.player;

  for (let i = sim.projectiles.length - 1; i >= 0; i--) {
    const proj = sim.projectiles[i];
    proj.life -= dt;
    const stepX = proj.vx * dt;
    const stepZ = proj.vz * dt;
    const stepDist = Math.hypot(stepX, stepZ);

    if (proj.y < -60) {
      // Interior projectile collides strictly with interior walls
      if (Math.abs(proj.x) > 8.8 || Math.abs(proj.z) > 7.0 || proj.life <= 0) {
        sim.projectiles.splice(i, 1);
      }
      continue;
    }

    // Check building hit
    const bHit =
      stepDist > 0
        ? raycastBuildings(proj.x, proj.z, stepX / stepDist, stepZ / stepDist, stepDist, sim.buildings)
        : null;

    if (bHit !== null) {
      if (proj.explosiveRadius > 0) {
        triggerExplosion(sim, proj.x, proj.y, proj.z, proj.explosiveRadius, proj.damage);
      }
      sim.projectiles.splice(i, 1);
      continue;
    }

    proj.x += stepX;
    proj.y += proj.vy * dt;
    proj.z += stepZ;

    let hitSomething = false;

    if (proj.fromPlayer) {
      // Hit peds
      for (let j = 0; j < sim.peds.length; j++) {
        const ped = sim.peds[j];
        if (!ped.alive) continue;
        const dx = ped.x - proj.x;
        const dz = ped.z - proj.z;
        if (dx * dx + dz * dz < 1.15 * 1.15) {
          if (proj.explosiveRadius > 0) {
            triggerExplosion(sim, proj.x, proj.y, proj.z, proj.explosiveRadius, proj.damage);
          } else {
            damagePed(sim, ped, proj.damage, proj.vx, proj.vz);
          }
          hitSomething = true;
          break;
        }
      }
      // Hit vehicles (not player's current vehicle)
      if (!hitSomething) {
        for (let j = 0; j < sim.vehicles.length; j++) {
          const v = sim.vehicles[j];
          if (v.destroyed || v.id === p.inVehicleId) continue;
          const dx = v.x - proj.x;
          const dz = v.z - proj.z;
          if (dx * dx + dz * dz < 2.2 * 2.2) {
            if (proj.explosiveRadius > 0) {
              triggerExplosion(sim, proj.x, proj.y, proj.z, proj.explosiveRadius, proj.damage);
            } else {
              v.hp -= proj.damage;
              v.hitFlash = 0.09;
              addWantedHeat(sim, 8);
              if (v.hp <= 0 && !v.destroyed) {
                v.destroyed = true;
                v.explodeTimer = 0.05;
              }
            }
            hitSomething = true;
            break;
          }
        }
      }
    } else if (!sim.activeInterior) {
      // Enemy projectile hitting player outdoors
      const dx = p.x - proj.x;
      const dz = p.z - proj.z;
      const hitRad = p.inVehicleId ? 1.8 : 0.9;
      if (dx * dx + dz * dz < hitRad * hitRad) {
        applyDamageToPlayer(sim, proj.damage);
        hitSomething = true;
      }
    }

    if (
      hitSomething ||
      proj.life <= 0 ||
      Math.abs(proj.x) > WORLD_HALF_EXTENT ||
      Math.abs(proj.z) > WORLD_HALF_EXTENT
    ) {
      if (!hitSomething && proj.explosiveRadius > 0 && proj.life <= 0) {
        triggerExplosion(sim, proj.x, proj.y, proj.z, proj.explosiveRadius, proj.damage);
      }
      sim.projectiles.splice(i, 1);
    }
  }
}

function updatePickupsAndMissions(sim: WorldSimulation, dt: number): void {
  if (sim.activeInterior) return;
  const p = sim.player;

  for (let i = sim.pickups.length - 1; i >= 0; i--) {
    const pk = sim.pickups[i];
    if (pk.collected) {
      if (pk.respawnTimer < 0) {
        sim.pickups.splice(i, 1);
      } else {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) pk.collected = false;
      }
      continue;
    }

    const dx = pk.x - p.x;
    const dz = pk.z - p.z;
    if (dx * dx + dz * dz < 2.3 * 2.3) {
      pk.collected = true;
      if (pk.respawnTimer >= 0) pk.respawnTimer = 25;
      if (pk.kind === 'cash') {
        p.cash += pk.value;
        sim.stats.cashEarned += pk.value;
      } else if (pk.kind === 'health') {
        p.hp = Math.min(p.maxHp, p.hp + pk.value);
      } else if (pk.kind === 'armor') {
        p.armor = Math.min(p.maxArmor, p.armor + pk.value);
      } else if (pk.kind === 'ammo') {
        p.ammo.pistol = Math.min(WEAPONS.pistol.maxAmmo, p.ammo.pistol + 36);
        p.ammo.smg = Math.min(WEAPONS.smg.maxAmmo, p.ammo.smg + 60);
        p.ammo.rpg = Math.min(WEAPONS.rpg.maxAmmo, p.ammo.rpg + 2);
      }
      sim.events.push({ type: 'pickup', x: pk.x, y: pk.y + 0.5, z: pk.z });
    }
  }

  // Mission triggers
  if (sim.allMissionsCleared) return;
  const mDef = MISSIONS[sim.mission.index];
  if (!mDef) return;

  if (sim.mission.phase === 'goto_start') {
    const dx = mDef.startX - p.x;
    const dz = mDef.startZ - p.z;
    if (dx * dx + dz * dz < 6.0 * 6.0) {
      startMission(sim, sim.mission.index);
    }
  } else if (sim.mission.phase === 'in_progress') {
    sim.mission.timer += dt;
    if (mDef.kind === 'getaway') {
      const dx = mDef.targetX - p.x;
      const dz = mDef.targetZ - p.z;
      if (dx * dx + dz * dz < 6.5 * 6.5) {
        completeCurrentMission(sim);
      }
    }
  }
}

function updateWorldClockAndSignals(sim: WorldSimulation, dt: number): void {
  sim.timeOfDayMinutes = (sim.timeOfDayMinutes + dt * 0.45) % (24 * 60);
  sim.trafficTimer += dt;
  // 8s NS Green -> 2s NS Yellow -> 8s EW Green -> 2s EW Yellow
  const cycle = sim.trafficTimer % 20;
  if (cycle < 8) sim.trafficPhase = 'ns_green';
  else if (cycle < 10) sim.trafficPhase = 'ns_yellow';
  else if (cycle < 18) sim.trafficPhase = 'ew_green';
  else sim.trafficPhase = 'ew_yellow';
}

function updateWeather(sim: WorldSimulation, dt: number): void {
  const w = sim.weather;
  if (sim.mode === 'playing' && w.autoCycle) {
    w.timer += dt;
    if (w.timer >= WEATHER_DURATION_SECONDS) {
      w.timer -= WEATHER_DURATION_SECONDS;
      const idx = WEATHER_CYCLE.indexOf(w.target);
      const next = WEATHER_CYCLE[(idx + 1) % WEATHER_CYCLE.length];
      setWeatherCondition(sim, next);
    }
  }

  const cloudTarget = w.target === 'sunny' ? 0 : w.target === 'overcast' ? 0.65 : 1.0;
  w.cloudCover = moveToward(w.cloudCover, cloudTarget, 0.95 * dt);

  const rainTarget = w.target === 'rainy' && w.cloudCover >= 0.15 ? 1.0 : 0.0;
  const rainRate = rainTarget > w.rainIntensity ? 1.15 : 1.1;
  w.rainIntensity = moveToward(w.rainIntensity, rainTarget, rainRate * dt);

  if (w.rainIntensity > 0.12) {
    w.wetness = Math.min(1, w.wetness + w.rainIntensity * 0.85 * dt);
  } else {
    w.wetness = Math.max(0, w.wetness - 0.35 * dt);
  }

  w.current = w.target;
}

export function stepSimulation(sim: WorldSimulation, input: InputSnapshot, rawDt: number): void {
  sim.events.length = 0;
  const dt = Math.min(rawDt, 0.05);

  if (sim.lastThreatTimer > 0) {
    sim.lastThreatTimer = Math.max(0, sim.lastThreatTimer - dt);
  }
  if (sim.bannerTimer > 0) {
    sim.bannerTimer = Math.max(0, sim.bannerTimer - dt);
    if (sim.bannerTimer <= 0) sim.bannerText = null;
  }
  sim.trauma = Math.max(0, sim.trauma - dt * 1.45);
  updateWorldClockAndSignals(sim, dt);
  updateWeather(sim, dt);

  if (sim.mode === 'title') {
    // Ambient background world traffic & ped stroll while camera flies over Los Solis
    const idleInput: InputSnapshot = {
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
    updateVehicles(sim, idleInput, dt);
    updatePeds(sim, dt);
    return;
  }

  if (sim.mode !== 'playing') return;

  // Dramatic WASTED slow-mo beat before Game Over modal
  if (sim.outcome === 'wasted') {
    sim.wastedDelayTimer -= dt;
    if (sim.wastedDelayTimer <= 0) {
      sim.mode = 'gameover';
    }
    return;
  }

  sim.stats.elapsedSeconds += dt;

  // Hitstop freezes simulation physics while trauma/flash still decay
  if (sim.hitstopTimer > 0) {
    sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
    return;
  }

  if (sim.doorTransition) {
    const tr = sim.doorTransition;
    tr.timer = Math.max(0, tr.timer - dt);
    tr.openProgress = clamp(1 - tr.timer / Math.max(0.05, tr.duration), 0, 1);
    if (tr.timer <= 0) {
      sim.doorTransition = null;
      if (tr.mode === 'enter') {
        enterBuilding(sim, tr.buildingId);
      } else {
        exitBuilding(sim);
      }
    }
  }

  if (sim.activeInterior && sim.activeInterior.elevatorTargetFloor !== null) {
    const interior = sim.activeInterior;
    const tgt = interior.elevatorTargetFloor!;
    const effectiveFloor = Math.min(tgt, interior.totalFloors);
    const targetY = INTERIOR_BASE_Y + (effectiveFloor - 1) * INTERIOR_FLOOR_HEIGHT;
    const prevY = interior.elevatorY;
    interior.elevatorY = moveToward(prevY, targetY, 6.8 * dt);
    const p = sim.player;
    if (p.x >= 6.8 && Math.abs(p.z) <= 1.85) {
      p.y = interior.elevatorY;
      p.vy = 0;
      p.grounded = true;
      interior.currentFloor = clamp(
        Math.floor((p.y - INTERIOR_BASE_Y + 1.1) / INTERIOR_FLOOR_HEIGHT) + 1,
        1,
        interior.totalFloors
      );
    }
    if (Math.abs(interior.elevatorY - targetY) < 0.04) {
      interior.elevatorY = targetY;
      interior.elevatorFloor = effectiveFloor;
      interior.elevatorDoorsOpen = true;
      interior.elevatorTargetFloor = null;
      sim.events.push({ type: 'elevator_chime', x: p.x, y: p.y + 1.4, z: p.z });
      if (tgt > interior.totalFloors) {
        exitBuilding(sim, true);
      } else {
        sim.bannerText = `ARRIVED: FLOOR ${effectiveFloor} OF ${interior.totalFloors}`;
        sim.bannerTone = 'cyan';
        sim.bannerTimer = 2.0;
      }
    }
  }

  updatePlayer(sim, input, dt);
  updateVehicles(sim, input, dt);
  updatePeds(sim, dt);
  maintainStreetPopulation(sim, dt);
  updateProjectiles(sim, dt);
  updateWantedAndPoliceSpawns(sim, dt);
  updatePickupsAndMissions(sim, dt);

  if (sim.waypoint) {
    const isEarthWonder = EARTH_PLACES.some(
      (ep) => Math.abs(ep.x - sim.waypoint!.x) < 12 && Math.abs(ep.z - sim.waypoint!.z) < 12
    );
    const arrivalRadius = isEarthWonder ? 65 : 22;
    if (Math.hypot(sim.player.x - sim.waypoint.x, sim.player.z - sim.waypoint.z) <= arrivalRadius) {
      const arrivedName = sim.waypoint.name;
      sim.waypoint = null;
      sim.bannerText = `ARRIVED: ${arrivedName.toUpperCase()}`;
      sim.bannerTone = 'gold';
      sim.bannerTimer = 2.6;
      sim.events.push({
        type: 'pickup',
        x: sim.player.x,
        y: sim.player.y,
        z: sim.player.z,
      });
    }
  }

  const expPerim = railLoopPerimeter(EXPRESS_RAIL_LOOP);
  for (let i = 0; i < sim.trainExpressDists.length; i++) {
    sim.trainExpressDists[i] = (sim.trainExpressDists[i] + dt * 24) % expPerim;
  }
  const frtPerim = railLoopPerimeter(FREIGHT_RAIL_LOOP);
  for (let i = 0; i < sim.trainFreightDists.length; i++) {
    sim.trainFreightDists[i] = (sim.trainFreightDists[i] + dt * 20) % frtPerim;
  }
}

export function buildHudSnapshot(sim: WorldSimulation): HudSnapshot {
  const p = sim.player;
  const activeVeh = p.inVehicleId ? sim.vehicles.find((v) => v.id === p.inVehicleId) ?? null : null;
  const nearbyVeh = activeVeh ? null : findNearbyVehicle(sim, 6.0);
  const wSpec = WEAPONS[p.weaponId];
  const mDef = MISSIONS[sim.mission.index];
  const st = RADIO_STATIONS[sim.radioIndex];

  const targetX = sim.waypoint
    ? sim.waypoint.x
    : sim.allMissionsCleared
      ? 0
      : sim.mission.phase === 'goto_start'
        ? mDef.startX
        : mDef.targetX;
  const targetZ = sim.waypoint
    ? sim.waypoint.z
    : sim.allMissionsCleared
      ? 0
      : sim.mission.phase === 'goto_start'
        ? mDef.startZ
        : mDef.targetZ;

  const policeBlips = sim.peds
    .filter((ped) => ped.alive && (ped.policy === 'enforcer' || ped.policy === 'swat'))
    .map((ped) => ({ x: ped.x, z: ped.z }));

  const vehicleBlips = sim.vehicles
    .filter((v) => !v.destroyed && v.id !== p.inVehicleId)
    .slice(0, 12)
    .map((v) => ({ x: v.x, z: v.z }));

  const pickupBlips = sim.pickups
    .filter((pk) => !pk.collected)
    .map((pk) => ({ x: pk.x, z: pk.z, kind: pk.kind }));

  const shopBlips = SHOPS.map((s) => ({
    x: s.x,
    z: s.z,
    kind: s.kind,
    radarCode: s.radarCode,
    accentColor: s.accentColor,
  }));

  const nearbyShop = findNearbyShop(sim);
  const nearbyDoor = findNearbyBuildingDoor(sim, 4.2);
  const worldPosX = sim.activeInterior ? sim.activeInterior.returnX : p.x;
  const worldPosZ = sim.activeInterior ? sim.activeInterior.returnZ : p.z;

  return {
    mode: sim.mode,
    outcome: sim.outcome,
    hudDensityMode: sim.hudDensityMode,
    activeProtagonist: sim.activeProtagonist,
    protagonistName: sim.activeProtagonist === 'lucia' ? 'Lucia Caminos' : 'Jason Duval',
    hp: Math.round(p.hp),
    maxHp: p.maxHp,
    armor: Math.round(p.armor),
    maxArmor: p.maxArmor,
    stamina: Math.round(p.stamina),
    maxStamina: p.maxStamina,
    hunger: Math.round(p.hunger),
    maxHunger: p.maxHunger,
    cash: Math.round(p.cash),
    stars: sim.wanted.stars,
    spottedByPolice: sim.wanted.spottedByPolice,
    weaponId: p.weaponId,
    weaponName: wSpec.name,
    weaponRole: wSpec.role,
    ammo: p.ammo[p.weaponId],
    maxAmmo: wSpec.maxAmmo,
    inVehicle: Boolean(activeVeh),
    vehicleName: activeVeh ? activeVeh.name : '',
    vehicleCategory: activeVeh ? VEHICLE_SPECS[activeVeh.kind].category : '',
    vehicleIsElectric: activeVeh ? Boolean(VEHICLE_SPECS[activeVeh.kind].isElectric) : false,
    vehicleIsHelicopter: activeVeh ? Boolean(VEHICLE_SPECS[activeVeh.kind].isHelicopter) : false,
    vehicleIsAirplane: activeVeh ? Boolean(VEHICLE_SPECS[activeVeh.kind].isAirplane) : false,
    altitudeFt: Math.max(
      0,
      Math.round(
        ((activeVeh ? activeVeh.y : p.y) -
          groundHeightAt(activeVeh ? activeVeh.x : p.x, activeVeh ? activeVeh.z : p.z)) *
          3.28084
      )
    ),
    vehicleFuel: activeVeh ? Math.round(activeVeh.fuel) : 100,
    vehicleMaxFuel: activeVeh ? activeVeh.maxFuel : 100,
    speedMph: activeVeh ? Math.round(Math.abs(activeVeh.speed) * 2.65) : 0,
    nearbyVehicleName: nearbyVeh ? nearbyVeh.name : null,
    nearbyShop,
    nearbyBuildingDoor: nearbyDoor
      ? { id: nearbyDoor.id, name: nearbyDoor.name, interiorKind: nearbyDoor.interiorKind }
      : null,
    doorTransition: sim.doorTransition ? { ...sim.doorTransition } : null,
    insideBuilding: sim.activeInterior
      ? {
          id: sim.activeInterior.buildingId,
          name: sim.activeInterior.buildingName,
          interiorKind: sim.activeInterior.interiorKind,
          nearExit: sim.activeInterior.currentFloor === 1 && p.z >= 3.0,
          featureLabel: getInteriorFeatureLabel(
            sim.activeInterior.interiorKind,
            sim.activeInterior.lootedFeature
          ),
          totalFloors: sim.activeInterior.totalFloors,
          currentFloor: sim.activeInterior.currentFloor,
          elevatorFloor: sim.activeInterior.elevatorFloor,
          elevatorMoving: sim.activeInterior.elevatorTargetFloor !== null,
          nearElevator: sim.activeInterior.nearElevator,
          nearCounterNpc: sim.activeInterior.nearCounterNpc,
          hasHelipad: sim.activeInterior.hasHelipad,
          counterNpc: getCounterNpcForFloor(sim, sim.activeInterior),
        }
      : null,
    missionTitle: sim.allMissionsCleared ? 'Free Roam Kingpin' : mDef.title,
    missionObjective: sim.allMissionsCleared
      ? 'All heist contracts complete — roam Los Solis freely'
      : sim.mission.phase === 'goto_start'
        ? `Go to the gold marker to start ${mDef.title}`
        : mDef.kind === 'takedown'
          ? `${mDef.objective} (${sim.mission.progress}/${sim.mission.targetCount})`
          : mDef.objective,
    missionTargetX: targetX,
    missionTargetZ: targetZ,
    waypointName: sim.waypoint ? sim.waypoint.name : null,
    waypointX: sim.waypoint ? sim.waypoint.x : null,
    waypointZ: sim.waypoint ? sim.waypoint.z : null,
    currentLocationName: nearestLocationName(worldPosX, worldPosZ),
    missionTimer: sim.mission.phase === 'in_progress' ? Math.round(sim.mission.timer) : null,
    missionsCompleted: sim.stats.missionsCompleted,
    totalMissions: MISSIONS.length,
    radioName: st.name,
    radioGenre: st.genre,
    radioAccent: st.accentColor,
    cameraMode: sim.cameraMode,
    timeFormatted: `${Math.floor(sim.timeOfDayMinutes / 60)
      .toString()
      .padStart(2, '0')}:${Math.floor(sim.timeOfDayMinutes % 60)
      .toString()
      .padStart(2, '0')}`,
    weather: sim.weather.current,
    weatherCloudCover: sim.weather.cloudCover,
    weatherRainIntensity: sim.weather.rainIntensity,
    weatherWetness: sim.weather.wetness,
    weatherAutoCycle: sim.weather.autoCycle,
    trafficPhase: sim.trafficPhase,
    muted: sim.muted,
    ownedVehicles: [...sim.ownedVehicles],
    smsMessages: sim.smsMessages.map((m) => ({ ...m })),
    dailyChallenges: sim.dailyChallenges.map((c) => ({ ...c })),
    stats: { ...sim.stats },
    bannerText: sim.bannerText,
    bannerTone: sim.bannerTone,
    playerX: worldPosX,
    playerZ: worldPosZ,
    playerYaw: p.yaw,
    policeBlips,
    vehicleBlips,
    pickupBlips,
    shopBlips,
    trainBlips: [
      ...sim.trainExpressDists.map((d) => {
        const s = sampleRailTrack(EXPRESS_RAIL_LOOP, d);
        return { x: s.x, z: s.z, kind: 'express' as const };
      }),
      ...sim.trainFreightDists.map((d) => {
        const s = sampleRailTrack(FREIGHT_RAIL_LOOP, d);
        return { x: s.x, z: s.z, kind: 'freight' as const };
      }),
    ],
  };
}

export { WEAPON_ORDER };
