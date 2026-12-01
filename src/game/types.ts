export type GameModeState = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOutcome = 'none' | 'wasted' | 'kingpin';

export type CameraViewMode = 'chase' | 'first_person';

export type HudDensityMode = 'minimal_gta' | 'tactical';

export type ProtagonistId = 'jason' | 'lucia';

export type TrafficSignalPhase = 'ns_green' | 'ns_yellow' | 'ew_green' | 'ew_yellow';

export type WeatherCondition = 'sunny' | 'overcast' | 'rainy';

export interface WeatherState {
  current: WeatherCondition;
  target: WeatherCondition;
  timer: number;
  autoCycle: boolean;
  cloudCover: number; // 0 (clear) .. 1 (storm clouds)
  rainIntensity: number; // 0 .. 1
  wetness: number; // 0 (dry) .. 1 (wet asphalt)
}

export type WeaponId = 'fists' | 'pistol' | 'smg' | 'rpg';

export interface WeaponSpec {
  id: WeaponId;
  slot: number;
  name: string;
  role: string;
  damage: number;
  range: number;
  cooldown: number;
  spread: number;
  pellets: number;
  projectileSpeed: number;
  explosiveRadius: number;
  maxAmmo: number; // -1 for infinite
  wantedOnFire: number;
}

export type VehicleKind =
  | 'tailgater'
  | 'sports'
  | 'super'
  | 'muscle'
  | 'suv'
  | 'sedan'
  | 'offroad'
  | 'bike'
  | 'ev_sedan'
  | 'ev_super'
  | 'ev_suv'
  | 'police'
  | 'armored'
  | 'heli'
  | 'heli_exec'
  | 'heli_ev'
  | 'plane_bush'
  | 'plane_jet'
  | 'plane_fighter';

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  category: string;
  maxSpeed: number;
  accel: number;
  reverseAccel: number;
  brakeForce: number;
  turnRate: number;
  grip: number;
  driftGrip: number;
  halfWidth: number;
  halfLength: number;
  maxHp: number;
  primaryColors: number[];
  isElectric?: boolean;
  isHelicopter?: boolean;
  isAirplane?: boolean;
  price?: number;
  showroomDesc?: string;
}

export type BuildingInteriorKind =
  | 'office'
  | 'residential'
  | 'warehouse'
  | 'civic'
  | 'station'
  | 'shop_gas'
  | 'shop_charging'
  | 'shop_hotel'
  | 'shop_diner'
  | 'shop_mart'
  | 'shop_ammu'
  | 'shop_bakery'
  | 'shop_pharmacy'
  | 'shop_clothing'
  | 'shop_electronics'
  | 'shop_auto'
  | 'shop_jewelry'
  | 'shop_hardware'
  | 'shop_lifestyle'
  | 'shop_mall'
  | 'shop_theater';

export interface BuildingBox {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  district: 'downtown' | 'beach' | 'port' | 'vinewood';
  style: 'skyscraper' | 'midrise' | 'warehouse' | 'villa';
  color: number;
  accentColor: number;
  hasHelipad?: boolean;
  interiorKind: BuildingInteriorKind;
  doorX: number;
  doorZ: number;
  doorYaw: number;
  shopId?: string;
}

export interface DoorTransitionState {
  mode: 'enter' | 'exit';
  buildingId: string;
  buildingName: string;
  timer: number;
  duration: number;
  openProgress: number;
}

export type DeskNpcAction = 'greet' | 'shop' | 'perk';

export interface DeskNpcInfo {
  name: string;
  role: string;
  greeting: string;
  actionLabel: string;
  actionKind: 'shop' | 'perk';
  floorNumber: number;
  totalFloors: number;
}

export interface ActiveInteriorState {
  buildingId: string;
  buildingName: string;
  interiorKind: BuildingInteriorKind;
  shopId: string | null;
  returnX: number;
  returnY: number;
  returnZ: number;
  returnYaw: number;
  lootedFeature: boolean;
  totalFloors: number;
  currentFloor: number;
  elevatorFloor: number;
  elevatorTargetFloor: number | null;
  elevatorY: number;
  elevatorDoorsOpen: boolean;
  nearElevator: boolean;
  nearCounterNpc: boolean;
  hasHelipad: boolean;
  rooftopY: number;
  greetedFloors: number[];
  claimedFloorPerks: number[];
}

export interface VehicleState {
  id: string;
  kind: VehicleKind;
  name: string;
  color: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  steerAngle: number;
  speed: number; // signed forward speed
  wheelSpin: number;
  rotorSpeed: number;
  hp: number;
  maxHp: number;
  occupant: 'none' | 'player' | 'traffic' | 'police';
  trafficLaneIndex: number;
  trafficDir: 1 | -1;
  sirenOn: boolean;
  sirenPhase: number;
  destroyed: boolean;
  explodeTimer: number;
  hitFlash: number;
  aiFireCooldown: number;
  aiBehavior: 'cruise' | 'yield' | 'panic' | 'pursuit';
  aiTargetSpeed: number;
  aiTargetYaw: number;
  aiTurnCooldown: number;
  aiHonkCooldown: number;
  aiPanicTimer: number;
  isBraking: boolean;
  fuel: number;
  maxFuel: number;
}

export type EnemyPolicy = 'traffic' | 'interceptor' | 'enforcer' | 'swat';

export interface PedState {
  id: string;
  policy: EnemyPolicy;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  walkPhase: number;
  alive: boolean;
  koTimer: number; // 0..0.45s topple before cleanup
  hitFlash: number;
  // Combat telegraph & attack state
  attackState: 'idle' | 'windup' | 'recover';
  attackTimer: number;
  strafeSign: 1 | -1;
  shirtColor: number;
  pantsColor: number;
  wanderAngle: number;
  wanderTimer: number;
  pedRole: 'commuter' | 'stroller' | 'jaywalker' | 'shopper' | 'police';
  behaviorState:
    | 'sidewalk'
    | 'jaywalk_check'
    | 'jaywalk_cross'
    | 'dodge'
    | 'panic_flee'
    | 'react_stare'
    | 'pause';
  stateTimer: number;
  homeRoadCoord: number;
  sidewalkAxis: 'x' | 'z';
  sidewalkDir: 1 | -1;
  sidewalkSide: 1 | -1;
  crossTargetX: number;
  crossTargetZ: number;
  reactCooldown: number;
}

export interface ProjectileState {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  explosiveRadius: number;
  life: number;
  color: number;
}

export interface PickupState {
  id: string;
  kind: 'cash' | 'health' | 'armor' | 'ammo';
  x: number;
  y: number;
  z: number;
  value: number;
  collected: boolean;
  respawnTimer: number;
}

export interface MissionDef {
  id: string;
  title: string;
  objective: string;
  kind: 'hijack' | 'takedown' | 'getaway';
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  rewardCash: number;
  targetCount: number;
}

export interface ActiveMissionState {
  index: number;
  phase: 'goto_start' | 'in_progress';
  progress: number;
  targetCount: number;
  timer: number;
}

export type DailyChallengeKind =
  | 'steal_luxury'
  | 'escape_wanted_3'
  | 'escape_wanted_2'
  | 'shop_buy'
  | 'takedowns'
  | 'air_altitude'
  | 'complete_contract';

export interface DailyChallenge {
  id: string;
  kind: DailyChallengeKind;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardCash: number;
  completed: boolean;
}

export interface MapLocationDef {
  id: string;
  name: string;
  district: string;
  subtitle: string;
  category: 'urban' | 'hills' | 'coast' | 'aviation' | 'industrial' | 'desert' | 'mountain' | 'military';
  x: number;
  z: number;
  imageUrl: string;
  accentColor: string;
  radarCode: string;
}

export interface EarthPlaceDef {
  id: string;
  name: string;
  country: string;
  continent: string;
  subtitle: string;
  x: number;
  z: number;
  accentColor: string;
  radarCode: string;
}

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  bpm: number;
  rootMidi: number;
  accentColor: string;
}

export interface SmsMessage {
  id: string;
  sender: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  maxStamina: number;
  cash: number;
  grounded: boolean;
  walkPhase: number;
  squashY: number;
  inVehicleId: string | null;
  weaponId: WeaponId;
  ammo: Record<WeaponId, number>;
  fireCooldown: number;
  hitFlash: number;
  invulnTimer: number;
  hunger: number;
  maxHunger: number;
  outfitColor?: number;
}

export type ShopCategory =
  | 'gas'
  | 'charging'
  | 'hotel'
  | 'diner'
  | 'mart'
  | 'ammu'
  | 'bakery'
  | 'pharmacy'
  | 'clothing'
  | 'electronics'
  | 'auto'
  | 'jewelry'
  | 'hardware'
  | 'lifestyle'
  | 'mall'
  | 'theater';

export interface ShopItemDef {
  id: string;
  label: string;
  desc: string;
  price: number;
  effect:
    | 'food'
    | 'snack'
    | 'fuel'
    | 'charge'
    | 'repair'
    | 'hotel_rest'
    | 'armor'
    | 'ammo'
    | 'style'
    | 'gadget'
    | 'collectible';
  amount: number;
  outfitColor?: number;
}

export interface ShopDef {
  id: string;
  kind: ShopCategory;
  name: string;
  tagline: string;
  ownerName: string;
  ownerRole: string;
  ownerGreeting: string;
  x: number;
  z: number;
  radius: number;
  accentColor: string;
  radarCode: string;
  items: ShopItemDef[];
}

export interface RailwayStationDef {
  id: string;
  name: string;
  lineName: string;
  subtitle: string;
  x: number;
  z: number;
  yaw: number;
  accentColor: string;
  radarCode: string;
}

export interface WantedState {
  stars: number; // 0..5
  heat: number; // continuous 0..500
  decayTimer: number; // seconds since last crime/sight
  spottedByPolice: boolean;
}

export interface RunStats {
  cashEarned: number;
  peakStars: number;
  vehiclesHijacked: number;
  targetsNeutralized: number;
  missionsCompleted: number;
  elapsedSeconds: number;
}

export interface InputSnapshot {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  jumpJustPressed: boolean;
  interactJustPressed: boolean;
  fireHeld: boolean;
  fireJustPressed: boolean;
  handbrake: boolean;
  aimYawOffset: number;
}

export interface HudSnapshot {
  mode: GameModeState;
  outcome: GameOutcome;
  hudDensityMode: HudDensityMode;
  activeProtagonist: ProtagonistId;
  protagonistName: string;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  maxHunger: number;
  cash: number;
  stars: number;
  spottedByPolice: boolean;
  weaponId: WeaponId;
  weaponName: string;
  weaponRole: string;
  ammo: number;
  maxAmmo: number;
  inVehicle: boolean;
  vehicleName: string;
  vehicleCategory: string;
  vehicleIsElectric: boolean;
  vehicleIsHelicopter: boolean;
  vehicleIsAirplane: boolean;
  altitudeFt: number;
  vehicleFuel: number;
  vehicleMaxFuel: number;
  speedMph: number;
  nearbyVehicleName: string | null;
  nearbyShop: ShopDef | null;
  nearbyBuildingDoor: { id: string; name: string; interiorKind: BuildingInteriorKind } | null;
  doorTransition: DoorTransitionState | null;
  insideBuilding: {
    id: string;
    name: string;
    interiorKind: BuildingInteriorKind;
    nearExit: boolean;
    featureLabel: string | null;
    currentFloor: number;
    totalFloors: number;
    elevatorFloor: number;
    elevatorMoving: boolean;
    nearElevator: boolean;
    hasHelipad: boolean;
    nearCounterNpc: boolean;
    counterNpc: DeskNpcInfo | null;
  } | null;
  missionTitle: string;
  missionObjective: string;
  missionTargetX: number;
  missionTargetZ: number;
  waypointName: string | null;
  waypointX: number | null;
  waypointZ: number | null;
  currentLocationName: string;
  missionTimer: number | null;
  missionsCompleted: number;
  totalMissions: number;
  radioName: string;
  radioGenre: string;
  radioAccent: string;
  cameraMode: CameraViewMode;
  timeFormatted: string;
  weather: WeatherCondition;
  weatherCloudCover: number;
  weatherRainIntensity: number;
  weatherWetness: number;
  weatherAutoCycle: boolean;
  trafficPhase: TrafficSignalPhase;
  muted: boolean;
  ownedVehicles: VehicleKind[];
  smsMessages: SmsMessage[];
  dailyChallenges: DailyChallenge[];
  stats: RunStats;
  bannerText: string | null;
  bannerTone: 'gold' | 'crimson' | 'cyan';
  // Minimap data
  playerX: number;
  playerZ: number;
  playerYaw: number;
  policeBlips: Array<{ x: number; z: number }>;
  vehicleBlips: Array<{ x: number; z: number }>;
  pickupBlips: Array<{ x: number; z: number; kind: PickupState['kind'] }>;
  shopBlips: Array<{ x: number; z: number; kind: ShopCategory; radarCode: string; accentColor: string }>;
  trainBlips: Array<{ x: number; z: number; kind: 'express' | 'freight' }>;
}

export interface SimEvent {
  type:
    | 'shoot'
    | 'explosion'
    | 'hit'
    | 'pickup'
    | 'enter_vehicle'
    | 'exit_vehicle'
    | 'mission_start'
    | 'mission_complete'
    | 'wasted'
    | 'jump'
    | 'siren_start'
    | 'horn'
    | 'door_open'
    | 'elevator_chime';
  x: number;
  y: number;
  z: number;
  intensity?: number;
  weaponId?: WeaponId;
}
