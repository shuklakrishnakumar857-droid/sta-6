import * as THREE from 'three';
import { type HelicopterAudioState, ProceduralAudio } from './audio';
import { INTERIOR_BASE_Y, INTERIOR_FLOOR_HEIGHT, clamp, forwardFromYaw, groundHeightAt } from './cityMath';
import { MISSIONS, RADIO_STATIONS, VEHICLE_SPECS, WEAPON_ORDER } from './constants';
import {
  EXPRESS_RAIL_LOOP,
  FREIGHT_RAIL_LOOP,
  railLoopPerimeter,
  sampleRailTrack,
} from './railNetwork';
import {
  type CharacterVisual,
  createCharacterVisual,
  createPickupMesh,
  createVehicleVisual,
  type VehicleVisual,
} from './models';
import { buildInteriorSceneGroup, type InteriorVisualRefs } from './interiorBuilder';
import {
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
  fastTravelToLocation,
  interactBuildingOrInterior,
  interactWithCounterNpc,
  markSmsRead,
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
  type WorldSimulation,
} from './simulation';
import { createProceduralTextures, type ProceduralTexturePack } from './textures';
import type {
  DeskNpcAction,
  GameModeState,
  HudDensityMode,
  HudSnapshot,
  InputSnapshot,
  MapLocationDef,
  ShopDef,
  VehicleKind,
  WeatherCondition,
} from './types';
import {
  buildLosSolisWorld,
  createAirlinerGroup,
  createSkyPlaneGroup,
  type DoorHingePair,
  updateTrafficSignalMaterials,
  type WorldEnvironment,
} from './worldBuilder';

// Pre-allocated scratch math helpers (zero GC inside tick)
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _sunVec = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _skyColor = new THREE.Color();
const _sunnyBg = new THREE.Color(0x3a82c9);
const _goldenBg = new THREE.Color(0xe08f5a);
const _overcastBg = new THREE.Color(0x92a0ae);
const _rainBg = new THREE.Color(0x4a596b);
const _nightBg = new THREE.Color(0x0b1326);
const _sunnySunCol = new THREE.Color(0xfff4df);
const _goldenSunCol = new THREE.Color(0xffa952);
const _moonLightCol = new THREE.Color(0x8fa8d6);
const _stormSunCol = new THREE.Color(0xcbd5e1);
const _hemiSunnySky = new THREE.Color(0xd9eaf7);
const _hemiNightSky = new THREE.Color(0x1f2d4a);
const _hemiStormSky = new THREE.Color(0x7c8ea3);
const _cloudSunnyCol = new THREE.Color(0xffffff);
const _cloudGoldenCol = new THREE.Color(0xffd2b3);
const _cloudNightCol = new THREE.Color(0x334155);
const _cloudStormCol = new THREE.Color(0x475569);
const _dryAsphaltCol = new THREE.Color(0xffffff);
const _wetAsphaltCol = new THREE.Color(0x8a95a5);
const _dryHwyCol = new THREE.Color(0x2b2d33);
const _wetHwyCol = new THREE.Color(0x181e27);
const _drySidewalkCol = new THREE.Color(0xffffff);
const _wetSidewalkCol = new THREE.Color(0xc2cbd6);

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

const MAX_PARTICLES = 120;
const MAX_PROJECTILES = 48;
const MAX_TRACKS = 240;
const RAIN_COUNT = 520;

function createOutdoorEnvTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#4a88c7');
  grad.addColorStop(0.42, '#7eb2df');
  grad.addColorStop(0.50, '#a7cde8');
  grad.addColorStop(0.56, '#7a7568');
  grad.addColorStop(1.0, '#3a3730');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Bright morning sun reflection hotspot
  const sunGlow = ctx.createRadialGradient(140, 82, 4, 140, 82, 65);
  sunGlow.addColorStop(0, 'rgba(255, 252, 240, 0.95)');
  sunGlow.addColorStop(0.4, 'rgba(255, 240, 200, 0.35)');
  sunGlow.addColorStop(1, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 512, 256);

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromEquirectangular(equirect).texture;
  equirect.dispose();
  pmrem.dispose();
  return envTex;
}

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onContextLostChange: (lost: boolean) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTexturePack;
  private envTex: THREE.Texture;
  private worldEnv: WorldEnvironment;
  private audio = new ProceduralAudio();

  private sim: WorldSimulation;
  private keys = new Set<string>();
  private inputBlocked = false;
  private jumpQueued = false;
  private interactQueued = false;
  private fireQueued = false;
  private mouseDown = false;
  private cameraYawOffset = 0;
  private cameraPitch = 0.22;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchAutoSprint = false;
  private touchButtons = new Set<
    'forward' | 'backward' | 'left' | 'right' | 'sprint' | 'handbrake' | 'fire'
  >();
  private lookPointerId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;

  private vehicleVisuals = new Map<string, VehicleVisual>();
  private pedVisuals = new Map<string, CharacterVisual>();
  private pickupVisuals = new Map<string, THREE.Group>();
  private playerVisual: CharacterVisual;
  private interiorRefs: InteriorVisualRefs | null = null;
  private currentInteriorId: string | null = null;
  private lastDoorPair: DoorHingePair | null = null;

  private particlePool: PooledParticle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private projectileMesh: THREE.InstancedMesh;
  private trackMesh: THREE.InstancedMesh;
  private trackCursor = 0;
  private lastTrackX = 0;
  private lastTrackZ = 0;
  private raycaster = new THREE.Raycaster();
  private rainMesh: THREE.InstancedMesh;
  private rainMat: THREE.MeshBasicMaterial;
  private rainSeeds: Float32Array;

  private expressTrains: Array<{ cars: THREE.Group[]; dist: number }> = [];
  private freightTrains: Array<{ cars: THREE.Group[]; dist: number }> = [];
  private flyingAirliner: THREE.Group;
  private skyPlanes: Array<{
    group: THREE.Group;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    alt: number;
    phase: number;
    speed: number;
  }> = [];
  private airlinerPhase = 0.05;
  private trainHornCooldown = 0;

  private frameId = 0;
  private isTimeoutId = false;
  private disposed = false;
  private lastTimeMs = 0;
  private hudEmitAccum = 0;
  private lastModeEmitted: GameModeState = 'title';
  private titleOrbitAngle = 0;

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    autostart: boolean,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onContextLostChange: (lost: boolean) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextLostChange = onContextLostChange;

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.82;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.25, 36000);

    // Outdoor California sky-horizon-ground PMREM so car clearcoat & towers reflect real morning sky
    this.envTex = createOutdoorEnvTexture(this.renderer);
    this.scene.environment = this.envTex;

    this.textures = createProceduralTextures(
      this.isSoftwareGl ? 1 : this.renderer.capabilities.getMaxAnisotropy()
    );
    this.sim = createWorldSimulation(autostart ? 'playing' : 'title', false);
    this.worldEnv = buildLosSolisWorld(this.scene, this.sim.buildings, this.textures, this.isSoftwareGl);

    // Animated Live Widebody Airliner + 4 Sky Aeroplanes patrolling Downtown, Coast, Zancudo & Alamo Sea
    this.flyingAirliner = createAirlinerGroup(this.textures, this.isSoftwareGl, 0x0ea5e9);
    this.scene.add(this.flyingAirliner);

    const planeConfigs: Array<{
      kind: 'jet' | 'bush';
      color: number;
      cx: number;
      cz: number;
      rx: number;
      rz: number;
      alt: number;
      phase: number;
      speed: number;
    }> = [
      { kind: 'jet', color: 0x0ea5e9, cx: 0, cz: 30, rx: 520, rz: 420, alt: 118, phase: 0.15, speed: 0.085 },
      { kind: 'jet', color: 0xe11d48, cx: -1400, cz: 2200, rx: 920, rz: 680, alt: 136, phase: 1.9, speed: 0.075 },
      { kind: 'jet', color: 0x64748b, cx: -2600, cz: -1200, rx: 940, rz: 820, alt: 146, phase: 3.5, speed: 0.105 },
      { kind: 'bush', color: 0xf59e0b, cx: 2100, cz: -1950, rx: 780, rz: 640, alt: 96, phase: 5.0, speed: 0.092 },
    ];
    this.skyPlanes = planeConfigs.map((cfg) => {
      const group = createSkyPlaneGroup(cfg.kind, this.isSoftwareGl, cfg.color);
      this.scene.add(group);
      return {
        group,
        cx: cfg.cx,
        cz: cfg.cz,
        rx: cfg.rx,
        rz: cfg.rz,
        alt: cfg.alt,
        phase: cfg.phase,
        speed: cfg.speed,
      };
    });

    // Four Pacific Express Streamliners & Two San Andreas Heavy Freight Trains synchronized with simulation
    this.expressTrains = this.sim.trainExpressDists.map((dist) => ({
      cars: this.buildExpressTrainGroup(),
      dist,
    }));
    this.freightTrains = this.sim.trainFreightDists.map((dist) => ({
      cars: this.buildFreightTrainGroup(),
      dist,
    }));

    // Player character composite mesh (Jason dark brown leather jacket default)
    this.playerVisual = createCharacterVisual(
      0x3b312b,
      0x1e293b,
      true,
      false,
      this.textures,
      this.isSoftwareGl
    );
    this.scene.add(this.playerVisual.group);

    // Pooled Particles InstancedMesh
    const pGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        color: 0xffffff,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }

    // Pooled Projectiles InstancedMesh
    const bGeo = new THREE.BoxGeometry(0.14, 0.14, 0.85);
    const bMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.projectileMesh = new THREE.InstancedMesh(bGeo, bMat, MAX_PROJECTILES);
    this.projectileMesh.frustumCulled = false;
    this.scene.add(this.projectileMesh);

    // Pooled Tire Track InstancedMesh (stamps dark tread impressions behind driving vehicles + seeded dirt tracks at Overlook)
    const tGeo = new THREE.PlaneGeometry(0.3, 0.95);
    tGeo.rotateX(-Math.PI * 0.5);
    const tMat = new THREE.MeshBasicMaterial({
      color: 0x3b352c,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.trackMesh = new THREE.InstancedMesh(tGeo, tMat, MAX_TRACKS);
    this.trackMesh.frustumCulled = false;
    for (let i = 0; i < MAX_TRACKS; i++) {
      _dummy.position.set(0, -999, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.trackMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.trackMesh);
    this.seedInitialTireTracks();

    // 3D Wind-slanted Rain Streaks (single InstancedMesh draw call around active camera)
    this.rainSeeds = new Float32Array(RAIN_COUNT * 4);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainSeeds[i * 4 + 0] = (Math.random() - 0.5) * 38;
      this.rainSeeds[i * 4 + 1] = Math.random() * 22;
      this.rainSeeds[i * 4 + 2] = (Math.random() - 0.5) * 38;
      this.rainSeeds[i * 4 + 3] = 0.85 + Math.random() * 0.4;
    }
    const rainGeo = new THREE.BoxGeometry(0.065, 1.85, 0.065);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, this.rainMat, RAIN_COUNT);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.scene.add(this.rainMesh);

    this.syncDynamicVisuals(0);
    this.updateTrainsAndAviation(0);
    this.updateCamera(1);
    this.updateWeatherAtmosphere(0, performance.now());

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.bindEvents();

    document.body.dataset.state = this.sim.mode;
    this.onHudUpdate(buildHudSnapshot(this.sim));

    // Render frame 0 synchronously so initial view & ?autostart=1 never capture a black frame
    this.renderer.render(this.scene, this.camera);
    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.disposed) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    const code = e.code;

    if (code === 'Tab') {
      e.preventDefault();
      if (this.sim.mode === 'playing') {
        this.audio.unlock();
        cycleRadio(this.sim);
        this.emitHudNow();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.sim.mode === 'playing') {
        this.setPaused(true);
      } else if (this.sim.mode === 'paused') {
        this.setPaused(false);
      }
      return;
    }

    if (this.sim.mode === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.startGame(false);
      return;
    }

    if (this.sim.mode !== 'playing' || this.inputBlocked) return;

    if (!this.keys.has(code)) {
      if (code === 'Space' && !this.sim.player.inVehicleId) {
        this.jumpQueued = true;
      }
      if (code === 'KeyF') {
        this.interactQueued = true;
      }
      if (code === 'KeyE') {
        this.triggerBuildingInteract(false);
      }
      if (code === 'KeyJ') {
        this.audio.unlock();
        this.fireQueued = true;
      }
      if (code === 'Digit1') switchWeapon(this.sim, WEAPON_ORDER[0]);
      if (code === 'Digit2') switchWeapon(this.sim, WEAPON_ORDER[1]);
      if (code === 'Digit3') switchWeapon(this.sim, WEAPON_ORDER[2]);
      if (code === 'Digit4') switchWeapon(this.sim, WEAPON_ORDER[3]);
      if (code === 'KeyM') this.toggleMute();
      if (code === 'KeyV') this.toggleCamera();
      if (code === 'KeyC') this.switchCharacter();
      if (code === 'KeyU') this.cycleWeather();
      if (code === 'KeyQ') {
        const idx = WEAPON_ORDER.indexOf(this.sim.player.weaponId);
        switchWeapon(this.sim, WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length]);
      }
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.sim.mode !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.unlock();
    if (e.pointerType === 'touch') {
      if (this.lookPointerId === null) {
        this.lookPointerId = e.pointerId;
        this.lastLookX = e.clientX;
        this.lastLookY = e.clientY;
      }
      return;
    }
    if (e.button === 0) {
      this.mouseDown = true;
      this.fireQueued = true;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.lookPointerId) {
      this.lookPointerId = null;
    }
    if (e.pointerType !== 'touch') {
      this.mouseDown = false;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.sim.mode !== 'playing' || this.inputBlocked) return;
    if (e.pointerType === 'touch') {
      if (e.pointerId === this.lookPointerId) {
        const dx = e.clientX - this.lastLookX;
        const dy = e.clientY - this.lastLookY;
        this.lastLookX = e.clientX;
        this.lastLookY = e.clientY;
        this.cameraYawOffset -= dx * 0.0062;
        this.cameraPitch = clamp(this.cameraPitch + dy * 0.0042, 0.06, 0.58);
      }
      return;
    }
    if (e.buttons === 2 || document.pointerLockElement === this.renderer.domElement) {
      this.cameraYawOffset -= e.movementX * 0.0045;
      this.cameraPitch = clamp(this.cameraPitch + e.movementY * 0.003, 0.06, 0.58);
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.sim.mode === 'playing') e.preventDefault();
  };

  private onWindowBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
    this.clearTouchControls();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.keys.clear();
      this.mouseDown = false;
      this.clearTouchControls();
    }
  };

  private onWebGLContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLostChange(true);
  };

  private onWebGLContextRestored = () => {
    this.onContextLostChange(false);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onWebGLContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onWebGLContextRestored);
  }

  public startGame(withHeist = false): void {
    this.audio.unlock();
    this.clearDynamicVisuals();
    this.sim = createWorldSimulation('playing', withHeist);
    this.syncInteriorScene();
    this.playerVisual.torsoMat.color.setHex(0x3b312b);
    this.keys.clear();
    this.mouseDown = false;
    this.cameraYawOffset = 0;
    document.body.dataset.state = 'playing';
    this.lastModeEmitted = 'playing';
    this.emitHudNow();
  }

  public setPaused(paused: boolean): void {
    if (this.sim.outcome !== 'none') return;
    this.sim.mode = paused ? 'paused' : 'playing';
    this.keys.clear();
    this.mouseDown = false;
    if (paused) {
      this.audio.silenceLoops();
      if (document.pointerLockElement) document.exitPointerLock?.();
    } else {
      this.audio.unlock();
    }
    document.body.dataset.state = this.sim.mode;
    this.lastModeEmitted = this.sim.mode;
    this.emitHudNow();
  }

  public returnToTitle(): void {
    this.audio.silenceLoops();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.clearDynamicVisuals();
    this.sim = createWorldSimulation('title', false);
    this.syncInteriorScene();
    this.playerVisual.torsoMat.color.setHex(0x3b312b);
    this.keys.clear();
    this.mouseDown = false;
    document.body.dataset.state = 'title';
    this.lastModeEmitted = 'title';
    this.emitHudNow();
  }

  public toggleMute(): void {
    this.sim.muted = !this.sim.muted;
    this.audio.setMuted(this.sim.muted);
    this.emitHudNow();
  }

  public toggleCamera(): void {
    toggleCameraMode(this.sim);
    this.emitHudNow();
  }

  public switchCharacter(): void {
    this.audio.unlock();
    const next = switchProtagonist(this.sim);
    this.sim.player.outfitColor = undefined;
    this.audio.playPhoneTone('confirm');
    this.playerVisual.torsoMat.color.setHex(next === 'lucia' ? 0xe11d48 : 0x3b312b);
    this.emitHudNow();
  }

  public selectWeapon(slotIndex: number): void {
    const id = WEAPON_ORDER[slotIndex];
    if (id) {
      switchWeapon(this.sim, id);
      this.emitHudNow();
    }
  }

  public nextRadio(): void {
    this.audio.unlock();
    cycleRadio(this.sim);
    this.emitHudNow();
  }

  public triggerInteract(): void {
    this.audio.unlock();
    this.interactQueued = true;
  }

  public triggerBuildingInteract(forceExit = false): void {
    if (this.sim.mode !== 'playing' || this.inputBlocked) return;
    this.audio.unlock();
    const prevInteriorId = this.sim.activeInterior?.buildingId ?? null;

    let ok = false;
    if (!this.sim.activeInterior) {
      ok = startDoorInteractTransition(this.sim);
    } else if (
      this.sim.activeInterior.currentFloor === 1 &&
      this.sim.player.z >= 3.0
    ) {
      ok = startDoorInteractTransition(this.sim);
    } else {
      ok = interactBuildingOrInterior(this.sim, forceExit);
    }

    if (ok) {
      const nextInteriorId = this.sim.activeInterior?.buildingId ?? null;
      if (prevInteriorId !== nextInteriorId) {
        this.cameraYawOffset = 0;
        this.syncDynamicVisuals(0);
        this.updateCamera(1);
        this.renderer.render(this.scene, this.camera);
        this.audio.playPhoneTone('confirm');
      }
      this.emitHudNow();
    }
  }

  public selectElevatorFloor(target: number | 'roof'): boolean {
    if (this.sim.mode !== 'playing') return false;
    this.audio.unlock();
    const prevInteriorId = this.sim.activeInterior?.buildingId ?? null;
    const ok = selectInteriorElevatorFloor(this.sim, target);
    if (ok) {
      this.audio.playPhoneTone('tap');
      const nextInteriorId = this.sim.activeInterior?.buildingId ?? null;
      if (prevInteriorId !== nextInteriorId) {
        this.cameraYawOffset = 0;
        this.syncDynamicVisuals(0);
        this.updateCamera(1);
      }
      this.emitHudNow();
    }
    return ok;
  }

  public interactCounterNpc(
    action: DeskNpcAction
  ): { ok: boolean; message: string; openShop?: ShopDef | null } {
    this.audio.unlock();
    const res = interactWithCounterNpc(this.sim, action);
    this.audio.playPhoneTone(res.ok ? 'confirm' : 'alert');
    this.emitHudNow();
    return res;
  }

  public setTouchMove(x: number, y: number, sprint = false): void {
    this.audio.unlock();
    this.touchMoveX = clamp(x, -1, 1);
    this.touchMoveY = clamp(y, -1, 1);
    this.touchAutoSprint = sprint;
  }

  public setTouchControl(
    control: 'forward' | 'backward' | 'left' | 'right' | 'sprint' | 'handbrake' | 'fire',
    active: boolean
  ): void {
    this.audio.unlock();
    if (active) {
      if (control === 'fire' && !this.touchButtons.has('fire')) {
        this.fireQueued = true;
      }
      this.touchButtons.add(control);
    } else {
      this.touchButtons.delete(control);
    }
  }

  public triggerJump(): void {
    this.audio.unlock();
    this.jumpQueued = true;
  }

  public clearTouchControls(): void {
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAutoSprint = false;
    this.touchButtons.clear();
    this.lookPointerId = null;
  }

  public setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    if (blocked) {
      this.keys.clear();
      this.mouseDown = false;
      this.clearTouchControls();
    }
  }

  public setWaypoint(x: number, z: number, name: string): void {
    setMapWaypoint(this.sim, x, z, name);
    this.emitHudNow();
  }

  public clearWaypoint(): void {
    clearMapWaypoint(this.sim);
    this.emitHudNow();
  }

  public fastTravel(x: number, z: number, name: string): void {
    fastTravelToLocation(this.sim, x, z, name);
    this.cameraYawOffset = 0;
    this.syncDynamicVisuals(0);
    this.updateCamera(1);
    this.renderer.render(this.scene, this.camera);
    this.emitHudNow();
  }

  public callMechanic(kind?: VehicleKind): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = callMechanicDelivery(this.sim, kind);
    this.syncDynamicVisuals(0);
    this.emitHudNow();
    return res;
  }

  public buyVehicle(kind: VehicleKind): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = buyAndDeliverVehicle(this.sim, kind);
    this.audio.playPhoneTone(res.ok ? 'confirm' : 'alert');
    this.syncDynamicVisuals(0);
    this.emitHudNow();
    return res;
  }

  public bribePolice(): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = bribeAuthorities(this.sim);
    this.emitHudNow();
    return res;
  }

  public callParamedic(): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = callParamedicService(this.sim);
    this.emitHudNow();
    return res;
  }

  public call911(service: 'police' | 'ems' | 'fire'): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = callEmergency911(this.sim, service);
    this.emitHudNow();
    return res;
  }

  public callMorsMutual(): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = callMorsMutual(this.sim);
    this.syncDynamicVisuals(0);
    this.emitHudNow();
    return res;
  }

  public callCab(loc?: MapLocationDef): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = callDowntownCab(this.sim, loc);
    this.cameraYawOffset = 0;
    this.syncDynamicVisuals(0);
    this.updateCamera(1);
    this.renderer.render(this.scene, this.camera);
    this.emitHudNow();
    return res;
  }

  public setHudDensity(mode: HudDensityMode): void {
    setHudDensityMode(this.sim, mode);
    this.emitHudNow();
  }

  public cycleWeather(): void {
    cycleWeatherCondition(this.sim);
    this.emitHudNow();
  }

  public setWeather(weather: WeatherCondition, autoCycle?: boolean): void {
    setWeatherCondition(this.sim, weather, autoCycle);
    this.emitHudNow();
  }

  public setWeatherAuto(auto: boolean): void {
    setWeatherAutoCycle(this.sim, auto);
    this.emitHudNow();
  }

  public readAllSms(): void {
    markSmsRead(this.sim);
    this.emitHudNow();
  }

  public playPhoneTone(kind: 'tap' | 'ring' | 'confirm' | 'alert'): void {
    this.audio.unlock();
    this.audio.playPhoneTone(kind);
  }

  public selectRadio(index: number): void {
    this.audio.unlock();
    if (index >= 0 && index < RADIO_STATIONS.length) {
      this.sim.radioIndex = index;
      const st = RADIO_STATIONS[index];
      this.sim.bannerText = `${st.name} · ${st.genre}`;
      this.sim.bannerTone = 'cyan';
      this.sim.bannerTimer = 2.4;
      this.emitHudNow();
    }
  }

  public buyShopItem(shopId: string, itemId: string): { ok: boolean; message: string } {
    this.audio.unlock();
    const res = purchaseShopItem(this.sim, shopId, itemId);
    this.audio.playPhoneTone(res.ok ? 'confirm' : 'alert');
    this.emitHudNow();
    return res;
  }

  public refreshDailyChallenges(): void {
    this.audio.unlock();
    refreshDailyChallenges(this.sim);
    this.audio.playPhoneTone('confirm');
    this.emitHudNow();
  }

  public captureSnapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/jpeg', 0.86);
  }

  private seedInitialTireTracks(): void {
    // Seed dirt tire impressions trailing behind the parked Obey Tailgater S at Vinewood Overlook
    const yaw = -0.45;
    const fwd = forwardFromYaw(yaw);
    const rx = Math.cos(yaw) * 0.92;
    const rz = -Math.sin(yaw) * 0.92;
    for (let s = 1; s <= 12; s++) {
      const cx = -5.8 - fwd.x * (s * 0.78);
      const cz = -142.2 - fwd.z * (s * 0.78);
      this.stampTirePair(cx, cz, yaw, rx, rz);
    }
  }

  private stampTirePair(cx: number, cz: number, yaw: number, rx: number, rz: number): void {
    const sides = [-1, 1];
    for (const side of sides) {
      const tx = cx + rx * side;
      const tz = cz + rz * side;
      const ty = groundHeightAt(tx, tz) + 0.032;
      _dummy.position.set(tx, ty, tz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.trackMesh.setMatrixAt(this.trackCursor, _dummy.matrix);
      this.trackCursor = (this.trackCursor + 1) % MAX_TRACKS;
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
  }

  private emitHudNow(): void {
    this.onHudUpdate(buildHudSnapshot(this.sim));
  }

  private clearDynamicVisuals(): void {
    this.vehicleVisuals.forEach((v) => this.scene.remove(v.group));
    this.vehicleVisuals.clear();
    this.pedVisuals.forEach((p) => this.scene.remove(p.group));
    this.pedVisuals.clear();
    this.pickupVisuals.forEach((pk) => this.scene.remove(pk));
    this.pickupVisuals.clear();
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
    speed: number,
    size: number,
    life: number
  ): void {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        const theta = Math.random() * Math.PI * 2;
        const up = Math.random() * 0.8 + 0.2;
        p.vx = Math.cos(theta) * speed * (0.4 + Math.random() * 0.8);
        p.vy = up * speed;
        p.vz = Math.sin(theta) * speed * (0.4 + Math.random() * 0.8);
        p.life = life * (0.7 + Math.random() * 0.5);
        p.maxLife = p.life;
        p.size = size * (0.7 + Math.random() * 0.6);
        p.color = color;
        spawned++;
      }
    }
  }

  private disposeInteriorGroup(): void {
    if (!this.interiorRefs) return;
    const grp = this.interiorRefs.group;
    grp.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m) continue;
          const std = m as THREE.MeshStandardMaterial;
          // Dispose per-room wall plaque textures without touching shared ProceduralTexturePack textures
          if (
            std.map &&
            std.map !== this.textures.interiorMarble &&
            std.map !== this.textures.interiorWood &&
            std.map !== this.textures.interiorTiles &&
            std.map !== this.textures.sidewalk &&
            std.map !== this.textures.cinemaScreen &&
            std.map !== this.textures.shopMall &&
            std.map !== this.textures.shopTheater &&
            std.map !== this.textures.shopClothing &&
            std.map !== this.textures.shopElectronics &&
            std.map !== this.textures.shopJewelry &&
            std.map !== this.textures.moviePosterA &&
            std.map !== this.textures.moviePosterB
          ) {
            std.map.dispose();
          }
          m.dispose();
        }
      }
    });
    this.scene.remove(grp);
    this.interiorRefs = null;
  }

  private syncInteriorScene(): void {
    const activeId = this.sim.activeInterior?.buildingId ?? null;
    if (activeId === this.currentInteriorId) return;

    this.disposeInteriorGroup();
    this.currentInteriorId = activeId;
    this.cameraYawOffset = 0;

    if (this.sim.activeInterior) {
      this.interiorRefs = buildInteriorSceneGroup(
        this.sim.activeInterior.interiorKind,
        this.sim.activeInterior.buildingName,
        this.textures,
        this.sim.activeInterior.totalFloors
      );
      this.scene.add(this.interiorRefs.group);
    }
  }

  private syncDynamicVisuals(dt: number): void {
    this.syncInteriorScene();
    // 1. Player Visual (AAA breathing, sprint lean, stride bob, punch/fire recoil & jump tuck)
    const nowSec = performance.now() * 0.001;
    const pl = this.sim.player;
    const hourNow = this.sim.timeOfDayMinutes / 60;
    const isLowLight = hourNow < 7.2 || hourNow > 18.2 || this.sim.weather.rainIntensity > 0.25;
    this.playerVisual.group.visible = pl.inVehicleId === null;
    this.playerVisual.headGroup.visible = this.sim.cameraMode !== 'first_person';
    this.playerVisual.torsoMat.color.setHex(
      pl.outfitColor ?? (this.sim.activeProtagonist === 'lucia' ? 0xe11d48 : 0x3b312b)
    );
    if (this.playerVisual.group.visible) {
      const horizSpeed = Math.hypot(pl.vx, pl.vz);
      const isMoving = horizSpeed > 0.35;
      const isSprinting = horizSpeed > 6.8;
      const strideBob = isMoving && pl.grounded ? Math.abs(Math.sin(pl.walkPhase)) * (isSprinting ? 0.06 : 0.038) : 0;
      const breathScale = !isMoving && pl.grounded ? 1 + Math.sin(nowSec * 2.4) * 0.014 : 1;

      this.playerVisual.group.position.set(pl.x, pl.y + strideBob, pl.z);
      this.playerVisual.group.rotation.y = pl.yaw;
      const sx = pl.squashY > 1 ? 0.88 : pl.squashY < 1 ? 1.15 : breathScale;
      this.playerVisual.bodyGroup.scale.set(sx, pl.squashY, sx);
      this.playerVisual.bodyGroup.rotation.x = !pl.grounded
        ? -0.09
        : isSprinting
          ? 0.16
          : isMoving
            ? 0.06
            : 0;

      const swing = Math.sin(pl.walkPhase) * (isMoving ? (isSprinting ? 0.82 : 0.62) : 0);
      const jumpKnee = !pl.grounded ? 0.35 : 0;
      const recoil = clamp(pl.fireCooldown * 3.8, 0, 1);
      this.playerVisual.leftLeg.rotation.x = swing + jumpKnee;
      this.playerVisual.rightLeg.rotation.x = -swing - jumpKnee * 0.5;
      this.playerVisual.leftShin.rotation.x = !pl.grounded
        ? 0.52
        : isMoving
          ? Math.max(0, swing) * 0.72 + 0.06
          : 0.03;
      this.playerVisual.rightShin.rotation.x = !pl.grounded
        ? 0.36
        : isMoving
          ? Math.max(0, -swing) * 0.72 + 0.06
          : 0.03;

      const tr = this.sim.doorTransition;
      const twoHanded = pl.weaponId === 'smg' || pl.weaponId === 'rpg';
      if (tr) {
        const reach = Math.sin(tr.openProgress * Math.PI);
        this.playerVisual.torsoPivot.rotation.x = 0.1 * reach;
        this.playerVisual.torsoPivot.rotation.y = -0.14 * reach;
        this.playerVisual.leftArm.rotation.x = -0.22;
        this.playerVisual.leftArm.rotation.y = 0;
        this.playerVisual.leftArm.rotation.z = 0.1;
        this.playerVisual.leftForearm.rotation.x = -0.25;
        this.playerVisual.rightArm.rotation.x = -1.48 * reach;
        this.playerVisual.rightForearm.rotation.x = -0.38 * reach;
      } else {
        this.playerVisual.torsoPivot.rotation.x = 0;
        this.playerVisual.torsoPivot.rotation.y = isMoving
          ? Math.sin(pl.walkPhase) * 0.08
          : pl.weaponId !== 'fists'
            ? -0.08
            : 0;
        this.playerVisual.leftArm.rotation.x = twoHanded
          ? -1.32 - recoil * 0.15
          : -swing * 0.82 - recoil * 0.18;
        this.playerVisual.leftArm.rotation.y = twoHanded ? -0.52 : 0;
        this.playerVisual.leftArm.rotation.z = twoHanded ? 0.04 : 0.11;
        this.playerVisual.leftForearm.rotation.x = twoHanded
          ? -0.78
          : isMoving
            ? -0.28 - Math.max(0, swing) * 0.38
            : -0.14;
        this.playerVisual.rightArm.rotation.x =
          pl.weaponId === 'fists'
            ? recoil > 0.1
              ? -1.45 * recoil
              : swing * 0.82
            : pl.weaponId === 'rpg'
              ? -1.62 - recoil * 0.22
              : -1.46 - recoil * 0.28;
        this.playerVisual.rightForearm.rotation.x =
          pl.weaponId === 'fists'
            ? recoil > 0.1
              ? -0.65 * recoil
              : isMoving
                ? -0.28 - Math.max(0, -swing) * 0.38
                : -0.14
            : -0.22 - recoil * 0.14;
      }
      this.playerVisual.headGroup.rotation.x = Math.sin(nowSec * 1.6) * 0.025;
      this.playerVisual.weaponGroup.visible = pl.weaponId !== 'fists' && !tr;
      this.playerVisual.pistolMesh.visible = pl.weaponId === 'pistol';
      this.playerVisual.smgMesh.visible = pl.weaponId === 'smg';
      this.playerVisual.rpgMesh.visible = pl.weaponId === 'rpg';
      const wCooldown = pl.weaponId === 'fists' ? 1 : 0.11;
      const showFlash = pl.weaponId !== 'fists' && pl.fireCooldown > 0 && pl.fireCooldown >= wCooldown * 0.45;
      this.playerVisual.muzzleFlash.visible = showFlash;
      if (showFlash) {
        const ms = 0.85 + Math.random() * 0.45;
        this.playerVisual.muzzleFlash.scale.set(ms, ms, ms * 1.2);
        this.playerVisual.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      }
      this.playerVisual.torsoMat.emissive.setHex(pl.hitFlash > 0 ? 0xffffff : 0x000000);
    }

    // 1b. Hinged Exterior / Interior Exit Doors & Multi-Floor Interior Elevator Sync
    const doorTr = this.sim.doorTransition;
    if (doorTr && doorTr.mode === 'enter') {
      const pair = this.worldEnv.buildingDoors.get(doorTr.buildingId);
      if (pair) {
        if (this.lastDoorPair && this.lastDoorPair !== pair) {
          this.lastDoorPair.left.rotation.y = 0;
          this.lastDoorPair.right.rotation.y = 0;
        }
        const openAngle = doorTr.openProgress * 1.38;
        pair.left.rotation.y = -openAngle;
        pair.right.rotation.y = openAngle;
        this.lastDoorPair = pair;
      }
    } else if (this.lastDoorPair) {
      const closeK = 1 - Math.exp(-10 * Math.max(dt, 0.016));
      this.lastDoorPair.left.rotation.y *= 1 - closeK;
      this.lastDoorPair.right.rotation.y *= 1 - closeK;
      if (Math.abs(this.lastDoorPair.left.rotation.y) < 0.01) {
        this.lastDoorPair.left.rotation.y = 0;
        this.lastDoorPair.right.rotation.y = 0;
        this.lastDoorPair = null;
      }
    }

    if (this.interiorRefs) {
      if (doorTr && doorTr.mode === 'exit') {
        const openAngle = doorTr.openProgress * 1.38;
        this.interiorRefs.exitDoorL.rotation.y = -openAngle;
        this.interiorRefs.exitDoorR.rotation.y = openAngle;
      } else {
        this.interiorRefs.exitDoorL.rotation.y = 0;
        this.interiorRefs.exitDoorR.rotation.y = 0;
      }

      if (this.sim.activeInterior && this.interiorRefs.elevatorCab) {
        this.interiorRefs.elevatorCab.position.y =
          this.sim.activeInterior.elevatorY - INTERIOR_BASE_Y;
        const targetDoorOffset = this.sim.activeInterior.elevatorDoorsOpen ? 1.24 : 0.58;
        if (this.interiorRefs.elevatorDoorL && this.interiorRefs.elevatorDoorR) {
          const dk = 1 - Math.exp(-9 * Math.max(dt, 0.016));
          this.interiorRefs.elevatorDoorL.position.z +=
            (-targetDoorOffset - this.interiorRefs.elevatorDoorL.position.z) * dk;
          this.interiorRefs.elevatorDoorR.position.z +=
            (targetDoorOffset - this.interiorRefs.elevatorDoorR.position.z) * dk;
        }
      }
    }

    // 2. Vehicles
    const activeVehIds = new Set<string>();
    for (let i = 0; i < this.sim.vehicles.length; i++) {
      const v = this.sim.vehicles[i];
      activeVehIds.add(v.id);
      let vis = this.vehicleVisuals.get(v.id);
      if (!vis) {
        vis = createVehicleVisual(v.kind, v.color, this.textures, this.isSoftwareGl);
        this.scene.add(vis.group);
        this.vehicleVisuals.set(v.id, vis);
      }
      const isHeli = Boolean(VEHICLE_SPECS[v.kind].isHelicopter);
      const isPlane = Boolean(VEHICLE_SPECS[v.kind].isAirplane);
      vis.group.position.set(v.x, v.y, v.z);
      vis.group.rotation.order = 'YXZ';
      vis.group.rotation.y = v.yaw;
      if (isHeli) {
        vis.group.rotation.x = clamp(v.speed * 0.0085, -0.22, 0.28);
        vis.group.rotation.z = -v.steerAngle * 0.55;
        if (vis.mainRotor) vis.mainRotor.rotation.y += v.rotorSpeed * dt;
        if (vis.tailRotor) vis.tailRotor.rotation.x += v.rotorSpeed * 2.2 * dt;
        if (vis.rotorBlurMat) {
          vis.rotorBlurMat.opacity = clamp((v.rotorSpeed - 5) / 14, 0, 0.36);
        }
        if (vis.tailStrobeMat) {
          const strobeCycle = (nowSec * 1.35 + i * 0.31) % 1;
          const blink = (strobeCycle < 0.08) || (strobeCycle > 0.16 && strobeCycle < 0.24);
          vis.tailStrobeMat.emissiveIntensity = !v.destroyed && (v.rotorSpeed > 1 || v.occupant === 'player') && blink ? 3.2 : 0.2;
        }
        if (vis.contactShadow) {
          const groundY = groundHeightAt(v.x, v.z);
          const agl = Math.max(0, v.y - groundY);
          vis.contactShadow.position.y = groundY - v.y + 0.06;
          const sc = Math.max(0.35, 1 - agl * 0.015);
          vis.contactShadow.scale.set(sc, 1, sc);
        }
      } else if (isPlane) {
        vis.group.rotation.x = clamp(-v.vy * 0.028, -0.42, 0.38);
        vis.group.rotation.z = -v.steerAngle * 0.72;
        if (vis.mainRotor) vis.mainRotor.rotation.z += v.rotorSpeed * dt;
        if (vis.afterburnerMeshes && vis.afterburnerMeshes.length > 0) {
          const throttle = !v.destroyed && v.occupant === 'player' ? clamp(Math.abs(v.speed) / 48, 0.15, 1.35) : 0;
          for (let ab = 0; ab < vis.afterburnerMeshes.length; ab++) {
            const flame = vis.afterburnerMeshes[ab];
            flame.visible = throttle > 0.2;
            if (flame.visible) {
              const flick = 0.82 + Math.random() * 0.36;
              flame.scale.set(0.85 + throttle * 0.25, 0.85 + throttle * 0.25, throttle * flick * 1.4);
            }
          }
        }
        if (vis.contactShadow) {
          const groundY = groundHeightAt(v.x, v.z);
          const agl = Math.max(0, v.y - groundY);
          vis.contactShadow.position.y = groundY - v.y + 0.06;
          const sc = Math.max(0.3, 1 - agl * 0.012);
          vis.contactShadow.scale.set(sc, 1, sc);
        }
      } else {
        vis.group.rotation.x = 0;
        vis.group.rotation.z = v.kind === 'bike' ? -v.steerAngle * 0.45 : 0;
        if (vis.chassisGroup) {
          const speedRatio = clamp(Math.abs(v.speed) / 28, 0, 1);
          const targetRoll = -v.steerAngle * speedRatio * 0.085;
          const targetPitch = v.isBraking && v.speed > 1 ? 0.042 : clamp(-v.speed * 0.0014, -0.028, 0.028);
          const suspK = 1 - Math.exp(-8.5 * dt);
          vis.chassisGroup.rotation.z += (targetRoll - vis.chassisGroup.rotation.z) * suspK;
          vis.chassisGroup.rotation.x += (targetPitch - vis.chassisGroup.rotation.x) * suspK;
        }
        if (vis.headlightBeamMat) {
          const beamActive = !v.destroyed && v.occupant !== 'none' && isLowLight;
          vis.headlightBeamMat.opacity = beamActive ? 0.16 : 0.0;
        }
      }
      vis.steeringWheel.rotation.z = -v.steerAngle * 2.2;
      if (vis.wheelPivots[0]) vis.wheelPivots[0].rotation.y = v.steerAngle;
      if (vis.wheelPivots.length >= 4 && vis.wheelPivots[1]) {
        vis.wheelPivots[1].rotation.y = v.steerAngle;
      }
      for (let w = 0; w < vis.wheelMeshes.length; w++) {
        vis.wheelMeshes[w].rotation.x = v.wheelSpin;
      }
      if (v.hitFlash > 0) {
        vis.bodyMat.emissive.setHex(0xffffff);
        vis.bodyMat.emissiveIntensity = 0.6;
      } else if (v.destroyed) {
        vis.bodyMat.color.setHex(0x18181b);
        vis.bodyMat.emissive.setHex(0x000000);
      } else {
        vis.bodyMat.emissive.setHex(0x000000);
        vis.bodyMat.emissiveIntensity = 0;
      }
      if (vis.sirenRed && vis.sirenBlue) {
        const redOn = v.sirenOn && Math.sin(v.sirenPhase) > 0;
        const blueOn = v.sirenOn && Math.sin(v.sirenPhase) <= 0;
        (vis.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = redOn ? 2.4 : 0.15;
        (vis.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = blueOn ? 2.4 : 0.15;
      }
      vis.taillightMat.emissiveIntensity = v.destroyed ? 0 : v.isBraking ? 2.6 : 0.75;
      // Stamp real-time tire tracks on dirt/road & emit drift smoke (ground vehicles only)
      if (!isHeli && !isPlane && v.occupant === 'player' && Math.abs(v.speed) > 4) {
        const distMoved = Math.hypot(v.x - this.lastTrackX, v.z - this.lastTrackZ);
        if (distMoved > 0.72) {
          this.lastTrackX = v.x;
          this.lastTrackZ = v.z;
          const halfAxle = v.kind === 'bike' ? 0 : 0.85;
          this.stampTirePair(v.x, v.z, v.yaw, Math.cos(v.yaw) * halfAxle, -Math.sin(v.yaw) * halfAxle);
        }
        if (this.keys.has('Space') && Math.abs(v.speed) > 9 && Math.random() < 0.45) {
          this.spawnParticles(v.x, v.y + 0.2, v.z, 1, 0xd4d4d8, 2.2, 1.3, 0.45);
        }
      }
    }
    this.vehicleVisuals.forEach((vis, id) => {
      if (!activeVehIds.has(id)) {
        this.scene.remove(vis.group);
        this.vehicleVisuals.delete(id);
      }
    });

    // 3. Pedestrians & Police
    const activePedIds = new Set<string>();
    for (let i = 0; i < this.sim.peds.length; i++) {
      const ped = this.sim.peds[i];
      activePedIds.add(ped.id);
      let vis = this.pedVisuals.get(ped.id);
      if (!vis) {
        const isCop = ped.policy === 'enforcer' || ped.policy === 'swat';
        vis = createCharacterVisual(
          ped.shirtColor,
          ped.pantsColor,
          false,
          isCop,
          this.textures,
          this.isSoftwareGl
        );
        this.scene.add(vis.group);
        this.pedVisuals.set(ped.id, vis);
      }
      vis.group.position.set(ped.x, ped.y, ped.z);
      vis.group.rotation.y = ped.yaw;

      if (!ped.alive) {
        // KO topple transition
        const toppleT = 1 - clamp(ped.koTimer / 0.45, 0, 1);
        vis.bodyGroup.rotation.x = -toppleT * (Math.PI * 0.48);
        vis.headGroup.rotation.y = 0;
        vis.telegraphRing.visible = false;
        vis.muzzleFlash.visible = false;
      } else {
        const isMoving = Math.hypot(ped.vx, ped.vz) > 0.25;
        const pedBob = isMoving ? Math.abs(Math.sin(ped.walkPhase)) * 0.035 : 0;
        vis.group.position.y = ped.y + pedBob;
        vis.bodyGroup.rotation.x = ped.behaviorState === 'panic_flee' ? 0.14 : isMoving ? 0.04 : 0;
        const swing = isMoving ? Math.sin(ped.walkPhase) * 0.6 : 0;
        vis.leftLeg.rotation.x = swing;
        vis.rightLeg.rotation.x = -swing;
        vis.leftShin.rotation.x = isMoving ? Math.max(0, swing) * 0.65 + 0.05 : 0.03;
        vis.rightShin.rotation.x = isMoving ? Math.max(0, -swing) * 0.65 + 0.05 : 0.03;
        vis.torsoPivot.rotation.y = isMoving ? Math.sin(ped.walkPhase) * 0.06 : 0;
        if (ped.behaviorState === 'panic_flee' || ped.behaviorState === 'dodge') {
          vis.leftArm.rotation.x = -2.1 + swing * 0.45;
          vis.rightArm.rotation.x = -2.1 - swing * 0.45;
          vis.leftForearm.rotation.x = -0.35;
          vis.rightForearm.rotation.x = -0.35;
          vis.headGroup.rotation.y = Math.sin(ped.walkPhase * 1.4) * 0.25;
        } else if (ped.behaviorState === 'jaywalk_check') {
          vis.leftArm.rotation.x = 0;
          vis.rightArm.rotation.x = 0;
          vis.leftForearm.rotation.x = -0.15;
          vis.rightForearm.rotation.x = -0.15;
          vis.headGroup.rotation.y = Math.sin(ped.stateTimer * 4.2) * 0.58;
        } else if (ped.behaviorState === 'react_stare') {
          vis.leftArm.rotation.x = -0.35;
          vis.rightArm.rotation.x = -0.35;
          vis.leftForearm.rotation.x = -0.55;
          vis.rightForearm.rotation.x = -0.55;
          vis.headGroup.rotation.y = 0;
        } else {
          const isArmed = ped.policy !== 'traffic';
          const usesSmg = ped.policy === 'swat' || ped.id.startsWith('mission_enf_');
          vis.leftArm.rotation.x = usesSmg ? -1.28 : -swing * 0.7;
          vis.leftArm.rotation.y = usesSmg ? -0.48 : 0;
          vis.leftArm.rotation.z = usesSmg ? 0.04 : 0.11;
          vis.leftForearm.rotation.x = usesSmg ? -0.72 : isMoving ? -0.26 - Math.max(0, swing) * 0.35 : -0.12;
          vis.rightArm.rotation.x = isArmed ? -1.42 : swing * 0.7;
          vis.rightForearm.rotation.x = isArmed ? -0.22 : isMoving ? -0.26 - Math.max(0, -swing) * 0.35 : -0.12;
          vis.headGroup.rotation.y = Math.sin(nowSec * 1.1 + ped.x) * 0.04;
        }
        const pedArmed = ped.policy !== 'traffic';
        const pedSmg = ped.policy === 'swat' || ped.id.startsWith('mission_enf_');
        vis.weaponGroup.visible = pedArmed;
        vis.pistolMesh.visible = pedArmed && !pedSmg;
        vis.smgMesh.visible = pedArmed && pedSmg;
        vis.rpgMesh.visible = false;
        vis.telegraphRing.visible = ped.attackState === 'windup';
        vis.muzzleFlash.visible = pedArmed && ped.attackState === 'recover' && ped.attackTimer > 0.55;
      }

      if (ped.hitFlash > 0) {
        vis.torsoMat.emissive.setHex(0xffffff);
        vis.torsoMat.emissiveIntensity = 0.8;
      } else {
        vis.torsoMat.emissive.setHex(0x000000);
      }
    }
    this.pedVisuals.forEach((vis, id) => {
      if (!activePedIds.has(id)) {
        this.scene.remove(vis.group);
        this.pedVisuals.delete(id);
      }
    });

    // 4. Pickups (grounded props — no spinning arcade animation)
    const activePickIds = new Set<string>();
    for (let i = 0; i < this.sim.pickups.length; i++) {
      const pk = this.sim.pickups[i];
      activePickIds.add(pk.id);
      let mesh = this.pickupVisuals.get(pk.id);
      if (!mesh) {
        mesh = createPickupMesh(pk.kind);
        this.scene.add(mesh);
        this.pickupVisuals.set(pk.id, mesh);
      }
      mesh.visible = !pk.collected;
      if (mesh.visible) {
        mesh.position.set(pk.x, pk.y, pk.z);
      }
    }
    this.pickupVisuals.forEach((m, id) => {
      if (!activePickIds.has(id)) {
        this.scene.remove(m);
        this.pickupVisuals.delete(id);
      }
    });

    // 5. Mission / Custom GPS Flare & Live Traffic Signals
    if (this.sim.mode === 'title' || (this.sim.allMissionsCleared && !this.sim.waypoint)) {
      this.worldEnv.missionBeacon.visible = false;
    } else if (this.sim.waypoint) {
      const bx = this.sim.waypoint.x;
      const bz = this.sim.waypoint.z;
      this.worldEnv.missionBeacon.visible = true;
      this.worldEnv.missionBeacon.position.set(bx, groundHeightAt(bx, bz), bz);
      this.worldEnv.missionBeacon.rotation.y += dt * 1.4;
    } else {
      const mDef = MISSIONS[this.sim.mission.index];
      const bx = this.sim.mission.phase === 'goto_start' ? mDef.startX : mDef.targetX;
      const bz = this.sim.mission.phase === 'goto_start' ? mDef.startZ : mDef.targetZ;
      this.worldEnv.missionBeacon.visible = true;
      this.worldEnv.missionBeacon.position.set(bx, groundHeightAt(bx, bz), bz);
      this.worldEnv.missionBeacon.rotation.y += dt * 1.4;
    }
    updateTrafficSignalMaterials(this.worldEnv.signals, this.sim.trafficPhase);

    // 6. Projectiles InstancedMesh
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      if (i < this.sim.projectiles.length) {
        const pr = this.sim.projectiles[i];
        _dummy.position.set(pr.x, pr.y, pr.z);
        _dummy.rotation.set(0, Math.atan2(pr.vx, pr.vz), 0);
        const s = pr.explosiveRadius > 0 ? 2.1 : 1.0;
        _dummy.scale.set(s, s, s);
        _dummy.updateMatrix();
        this.projectileMesh.setMatrixAt(i, _dummy.matrix);
        _tmpColor.setHex(pr.color);
        this.projectileMesh.setColorAt(i, _tmpColor);
      } else {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.projectileMesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    this.projectileMesh.instanceMatrix.needsUpdate = true;
    if (this.projectileMesh.instanceColor) this.projectileMesh.instanceColor.needsUpdate = true;

    // 7. Particles Pool Update
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const frac = clamp(p.life / p.maxLife, 0, 1);
      const sc = p.size * frac;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      _tmpColor.setHex(p.color);
      this.particleMesh.setColorAt(i, _tmpColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private processSimEventsForVfx(): void {
    for (let i = 0; i < this.sim.events.length; i++) {
      const ev = this.sim.events[i];
      if (ev.type === 'shoot') {
        this.spawnParticles(ev.x, ev.y, ev.z, 4, 0xfef08a, 4.5, 0.7, 0.16);
      } else if (ev.type === 'hit') {
        this.spawnParticles(ev.x, ev.y, ev.z, 6, 0xef4444, 5.0, 0.8, 0.35);
      } else if (ev.type === 'explosion') {
        this.spawnParticles(ev.x, ev.y, ev.z, 24, 0xf97316, 13.0, 2.2, 0.75);
        this.spawnParticles(ev.x, ev.y + 0.5, ev.z, 12, 0xfef08a, 9.0, 1.5, 0.45);
      } else if (ev.type === 'pickup') {
        this.spawnParticles(ev.x, ev.y, ev.z, 6, 0x22c55e, 3.8, 0.8, 0.4);
      }
    }
  }

  private updateCamera(dt: number): void {
    if (this.sim.mode === 'title') {
      // Smooth scenic flyover circling Vinewood Hills Overlook & Downtown Los Solis skyline
      this.titleOrbitAngle += dt * 0.14;
      const radius = 84;
      const camX = Math.sin(this.titleOrbitAngle) * radius;
      const camZ = Math.cos(this.titleOrbitAngle) * radius - 32;
      _camDesired.set(camX, 34, camZ);
      _camTarget.set(0, 14, -22);
      this.camera.position.lerp(_camDesired, Math.min(1, dt * 3));
      this.camera.lookAt(_camTarget);
      return;
    }

    const p = this.sim.player;
    const inCar = p.inVehicleId !== null;
    const activeVeh = inCar ? this.sim.vehicles.find((v) => v.id === p.inVehicleId) : null;

    // Gentle auto-recenter behind direction of travel when driving without dragging mouse
    if (inCar && Math.abs(this.cameraYawOffset) > 0.001) {
      this.cameraYawOffset *= Math.exp(-2.2 * dt);
    }

    const followYaw = p.yaw + this.cameraYawOffset;
    const fwd = forwardFromYaw(followYaw);

    if (this.sim.cameraMode === 'first_person') {
      if (inCar && activeVeh) {
        const vehSpec = VEHICLE_SPECS[activeVeh.kind];
        if (vehSpec.isHelicopter || vehSpec.isAirplane) {
          const noseDist = vehSpec.isAirplane ? 3.2 : 1.15;
          const eyeH = vehSpec.isAirplane ? 2.2 : 1.55;
          this.camera.position.set(p.x + fwd.x * noseDist, p.y + eyeH, p.z + fwd.z * noseDist);
          _camTarget.set(
            this.camera.position.x + fwd.x * 26,
            this.camera.position.y - 0.36 - (this.cameraPitch - 0.22) * 5.0,
            this.camera.position.z + fwd.z * 26
          );
        } else {
          // Driver's seat cockpit view looking over sleek hood & lower-frame steering wheel
          const rightX = Math.cos(p.yaw);
          const rightZ = -Math.sin(p.yaw);
          const isTall = activeVeh.kind === 'suv' || activeVeh.kind === 'armored';
          const seatY = isTall ? 1.38 : 1.12;
          this.camera.position.set(
            p.x - rightX * 0.34 - fwd.x * 0.12,
            p.y + seatY,
            p.z - rightZ * 0.34 - fwd.z * 0.12
          );
          _camTarget.set(
            this.camera.position.x + fwd.x * 18,
            this.camera.position.y - 0.32 - (this.cameraPitch - 0.22) * 5.0,
            this.camera.position.z + fwd.z * 18
          );
        }
      } else {
        // Real-life eye-level view on foot
        this.camera.position.set(p.x + fwd.x * 0.12, p.y + 1.66, p.z + fwd.z * 0.12);
        _camTarget.set(
          this.camera.position.x + fwd.x * 14,
          this.camera.position.y - (this.cameraPitch - 0.22) * 6.0,
          this.camera.position.z + fwd.z * 14
        );
      }
      this.camera.lookAt(_camTarget);
    } else {
      const inInterior = this.sim.activeInterior !== null;
      const isHeli = Boolean(activeVeh && VEHICLE_SPECS[activeVeh.kind].isHelicopter);
      const isPlane = Boolean(activeVeh && VEHICLE_SPECS[activeVeh.kind].isAirplane);
      const dist = isPlane ? 15.8 : isHeli ? 12.4 : inCar ? 8.8 : inInterior ? 3.5 : 5.2;
      const height = isPlane
        ? 4.6 + this.cameraPitch * 4.2
        : isHeli
          ? 4.4 + this.cameraPitch * 3.8
          : inCar
            ? 3.2 + this.cameraPitch * 3.5
            : inInterior
              ? 1.9 + this.cameraPitch * 1.1
              : 2.25 + this.cameraPitch * 2.8;

      const shoulderX = inCar ? 0 : Math.cos(followYaw) * (inInterior ? 0.42 : 0.65);
      const shoulderZ = inCar ? 0 : -Math.sin(followYaw) * (inInterior ? 0.42 : 0.65);

      _camTarget.set(p.x + shoulderX, p.y + (isHeli || isPlane ? 1.85 : inCar ? 1.3 : 1.65), p.z + shoulderZ);
      _camDesired.set(
        p.x + shoulderX - fwd.x * dist,
        p.y + height,
        p.z + shoulderZ - fwd.z * dist
      );

      if (inInterior) {
        // Keep camera cleanly inside the active floor bounds (X: 18.6m, Z: 15.0m, floor H: 4.4m)
        const floorIdx = Math.max(
          0,
          Math.floor((p.y - INTERIOR_BASE_Y + 0.5) / INTERIOR_FLOOR_HEIGHT)
        );
        const floorBaseY = INTERIOR_BASE_Y + floorIdx * INTERIOR_FLOOR_HEIGHT;
        _camDesired.x = clamp(_camDesired.x, -8.5, 8.5);
        _camDesired.z = clamp(_camDesired.z, -6.7, 6.7);
        _camDesired.y = clamp(_camDesired.y, floorBaseY + 0.85, floorBaseY + 3.65);
      } else {
        // Wall pull-in raycast against static building meshes so camera never clips inside towers
        _rayOrigin.copy(_camTarget);
        _rayDir.copy(_camDesired).sub(_camTarget);
        const desiredLen = _rayDir.length();
        if (desiredLen > 0.1) {
          _rayDir.divideScalar(desiredLen);
          this.raycaster.set(_rayOrigin, _rayDir);
          this.raycaster.far = desiredLen;
          const hits = this.raycaster.intersectObjects(this.worldEnv.buildingMeshes, true);
          if (hits.length > 0 && hits[0].distance < desiredLen) {
            const pullDist = Math.max(0.45, hits[0].distance - 0.55);
            _camDesired.copy(_rayOrigin).addScaledVector(_rayDir, pullDist);
          }
        }
      }

      const smoothK = inCar ? 8.5 : inInterior ? 18.0 : 11.0;
      const alpha = 1 - Math.exp(-smoothK * dt);
      this.camera.position.lerp(_camDesired, alpha);

      const spd = activeVeh ? Math.abs(activeVeh.speed) : 0;
      const targetFov = isPlane
        ? 64 + clamp(spd / 75, 0, 1) * 16
        : isHeli
          ? 62 + clamp(spd / 48, 0, 1) * 12
          : inCar
            ? 60 + clamp(spd / 38, 0, 1) * 14
            : 60;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }

      this.camera.lookAt(_camTarget);
    }

    // Trauma^2 rotational shake
    if (this.sim.trauma > 0.005) {
      const shake = this.sim.trauma * this.sim.trauma;
      this.camera.rotation.z += (Math.random() - 0.5) * shake * 0.09;
      this.camera.rotation.x += (Math.random() - 0.5) * shake * 0.06;
    }

    // Sun-synced dynamic shadow frustum centered near player
    if (!this.isSoftwareGl) {
      this.worldEnv.sunLight.target.position.set(p.x, 0, p.z);
    }
  }

  private collectInput(): InputSnapshot {
    if (this.inputBlocked) {
      return {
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
        aimYawOffset: this.cameraYawOffset,
      };
    }
    const input: InputSnapshot = {
      forward:
        this.keys.has('KeyW') ||
        this.keys.has('ArrowUp') ||
        this.touchButtons.has('forward') ||
        this.touchMoveY < -0.24,
      backward:
        this.keys.has('KeyS') ||
        this.keys.has('ArrowDown') ||
        this.touchButtons.has('backward') ||
        this.touchMoveY > 0.24,
      left:
        this.keys.has('KeyA') ||
        this.keys.has('ArrowLeft') ||
        this.touchButtons.has('left') ||
        this.touchMoveX < -0.24,
      right:
        this.keys.has('KeyD') ||
        this.keys.has('ArrowRight') ||
        this.touchButtons.has('right') ||
        this.touchMoveX > 0.24,
      sprint:
        this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        this.touchButtons.has('sprint') ||
        this.touchAutoSprint,
      jumpJustPressed: this.jumpQueued,
      interactJustPressed: this.interactQueued,
      fireHeld: this.mouseDown || this.keys.has('KeyJ') || this.touchButtons.has('fire'),
      fireJustPressed: this.fireQueued,
      handbrake: this.keys.has('Space') || this.touchButtons.has('handbrake'),
      aimYawOffset: this.cameraYawOffset,
    };
    this.jumpQueued = false;
    this.interactQueued = false;
    this.fireQueued = false;
    return input;
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimeMs) / 1000);
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.05);

    const input = this.collectInput();
    stepSimulation(this.sim, input, dt);
    this.processSimEventsForVfx();
    this.audio.processEvents(this.sim.events);

    const p = this.sim.player;
    const activeVeh = p.inVehicleId ? this.sim.vehicles.find((v) => v.id === p.inVehicleId) : null;
    const activeSpec = activeVeh ? VEHICLE_SPECS[activeVeh.kind] : null;
    const isActiveHeli = Boolean(activeSpec?.isHelicopter);
    const isActiveAircraft = Boolean(isActiveHeli || activeSpec?.isAirplane);
    const speedMph = activeVeh ? Math.round(Math.abs(activeVeh.speed) * 2.65) : 0;
    const anySiren = this.sim.vehicles.some((v) => !v.destroyed && v.sirenOn);

    const drifting = Boolean(
      activeVeh && !isActiveAircraft && input.handbrake && Math.abs(activeVeh.speed) > 9
    );
    const boosting = Boolean(
      activeVeh && !isActiveAircraft && input.sprint && activeVeh.speed > 5
    );

    let heliState: HelicopterAudioState | undefined;
    if (activeVeh && isActiveHeli) {
      const variant =
        activeVeh.kind === 'heli_exec' || activeVeh.kind === 'heli_ev' ? activeVeh.kind : 'heli';
      heliState = {
        active: true,
        rotorSpeed: activeVeh.rotorSpeed,
        variant,
        collective: (input.handbrake ? 1 : 0) - (input.sprint ? 1 : 0),
        airSpeedMph: speedMph,
        distanceGain: 1,
        inCockpit: this.sim.cameraMode === 'first_person',
      };
    } else {
      // Hear nearby helicopters spooling up or spooling down after exit
      let bestDist = 115;
      let bestHeli: WorldSimulation['vehicles'][number] | null = null;
      for (let i = 0; i < this.sim.vehicles.length; i++) {
        const v = this.sim.vehicles[i];
        if (v.destroyed || v.rotorSpeed <= 0.2 || !VEHICLE_SPECS[v.kind].isHelicopter) continue;
        const d = Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z);
        if (d < bestDist) {
          bestDist = d;
          bestHeli = v;
        }
      }
      if (bestHeli) {
        const falloff = Math.max(0, 1 - bestDist / 115);
        const variant =
          bestHeli.kind === 'heli_exec' || bestHeli.kind === 'heli_ev' ? bestHeli.kind : 'heli';
        heliState = {
          active: true,
          rotorSpeed: bestHeli.rotorSpeed,
          variant,
          collective: 0,
          airSpeedMph: Math.round(Math.abs(bestHeli.speed) * 2.65),
          distanceGain: falloff * falloff * 0.88,
          inCockpit: false,
        };
      }
    }

    this.audio.updateContinuous(
      dt,
      Boolean(activeVeh),
      speedMph,
      anySiren,
      this.sim.radioIndex,
      this.sim.mode === 'playing',
      drifting,
      boosting,
      this.sim.weather.rainIntensity,
      this.sim.activeInterior !== null,
      activeSpec ? Boolean(activeSpec.isElectric) : false,
      heliState
    );

    this.updateTrainsAndAviation(dt);
    this.syncDynamicVisuals(dt);
    this.updateCamera(dt);
    this.updateWeatherAtmosphere(dt, now);

    if (document.body.dataset.state !== this.sim.mode) {
      document.body.dataset.state = this.sim.mode;
    }

    // Throttle HUD React updates to <= 10Hz or immediate mode transitions
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1 || this.lastModeEmitted !== this.sim.mode) {
      this.hudEmitAccum = 0;
      this.lastModeEmitted = this.sim.mode;
      this.emitHudNow();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private updateWeatherAtmosphere(dt: number, now: number): void {
    const w = this.sim.weather;
    const inInterior = this.sim.activeInterior !== null;
    const hour = this.sim.timeOfDayMinutes / 60;
    const pl = this.sim.player;

    // Astronomical 24h Earth Sun Trajectory (sunrise ~6:00, solar noon ~12:30, sunset ~19:00)
    const solarAngle = ((hour - 6.0) / 24.0) * Math.PI * 2;
    const rawSunY = Math.sin(solarAngle);
    const dayFactor = clamp((rawSunY + 0.14) / 0.34, 0, 1); // 0 = full night, 1 = full day
    const goldenFactor = clamp(1 - Math.abs(rawSunY - 0.06) / 0.24, 0, 1) * (1 - w.cloudCover * 0.7);
    const nightFactor = 1 - dayFactor;

    // Sky & horizon background (clear sky with zero atmospheric fog)
    _skyColor
      .copy(_sunnyBg)
      .lerp(_goldenBg, goldenFactor * 0.62)
      .lerp(_nightBg, nightFactor * 0.94)
      .lerp(_overcastBg, clamp(w.cloudCover / 0.65, 0, 1) * (1 - nightFactor * 0.6))
      .lerp(_rainBg, clamp((w.cloudCover - 0.65) / 0.35, 0, 1) * (1 - nightFactor * 0.5));

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_skyColor);
    }
    this.scene.fog = null;

    // Physical Sky Shader Scattering (crystal-clear blue sky with zero white fog)
    const skySunY = Math.max(-0.08, rawSunY);
    _sunVec.set(-Math.cos(solarAngle) * 0.86, skySunY, -0.34).normalize();
    const skyU = this.worldEnv.sky.material.uniforms;
    skyU['sunPosition'].value.copy(_sunVec);
    skyU['turbidity'].value = 0.16 + goldenFactor * 1.15 + w.cloudCover * 2.4 + w.rainIntensity * 1.8;
    skyU['rayleigh'].value = Math.max(
      0.25,
      1.55 + goldenFactor * 0.75 - nightFactor * 0.85 - w.cloudCover * 0.65 - w.rainIntensity * 0.25
    );
    skyU['mieCoefficient'].value = 0.00004 + goldenFactor * 0.0008 + w.cloudCover * 0.0025 + w.rainIntensity * 0.003;
    skyU['mieDirectionalG'].value = 0.48;
    skyU['cloudCoverage'].value = w.cloudCover * 0.35;

    // Night Sky Starfield Dome & Orbiting Earth Moon
    const clearNight = nightFactor * (1 - w.cloudCover * 0.85);
    this.worldEnv.starField.visible = !inInterior && clearNight > 0.02;
    this.worldEnv.starField.position.set(pl.x, 0, pl.z);
    this.worldEnv.starMat.opacity = clearNight * 0.92;

    const moonAlt = Math.max(0.18, -rawSunY);
    this.worldEnv.moonGroup.visible = !inInterior && (nightFactor > 0.08 || hour < 7.5 || hour > 17.5);
    this.worldEnv.moonGroup.position.set(
      pl.x + Math.cos(solarAngle) * 3200,
      moonAlt * 3400,
      pl.z - 2800
    );
    this.worldEnv.moonMat.emissiveIntensity = 0.28 + clearNight * 0.65;

    this.worldEnv.overcastSkyMat.color.copy(_skyColor);
    this.worldEnv.overcastSkyMat.opacity = inInterior
      ? 0
      : clamp(w.cloudCover * 0.68 + w.rainIntensity * 0.22 + nightFactor * 0.72, 0, 0.92);
    this.worldEnv.overcastSkyMesh.visible = this.worldEnv.overcastSkyMat.opacity > 0.01;

    // Overhead volumetric cloud deck + drifting 3D cumulus clusters (only visible when clouds form)
    this.textures.cloudCover.offset.x =
      (this.textures.cloudCover.offset.x + dt * (0.008 + w.rainIntensity * 0.016)) % 1;
    this.textures.cloudCover.offset.y = (this.textures.cloudCover.offset.y + dt * 0.0035) % 1;
    this.worldEnv.cloudMat.opacity = inInterior
      ? 0
      : (w.cloudCover * 0.45 + w.rainIntensity * 0.26) * (1 - nightFactor * 0.55);
    this.worldEnv.cloudMat.color
      .copy(_cloudSunnyCol)
      .lerp(_cloudGoldenCol, goldenFactor * 0.65)
      .lerp(_cloudNightCol, nightFactor * 0.82)
      .lerp(_cloudStormCol, w.cloudCover * 0.78 + w.rainIntensity * 0.22);

    this.worldEnv.cumulusClouds.visible = !inInterior && nightFactor < 0.75;
    this.worldEnv.cumulusClouds.rotation.y += dt * 0.0045;
    this.worldEnv.cumulusClouds.position.set(pl.x * 0.5, 0, pl.z * 0.5);

    // Sun / Moonlight key + Hemisphere fill + Dynamic Sun-Synced Shadows + Streetlamps
    const sunElev = Math.max(0.08, rawSunY);
    const dayKeyInt = (1.85 + sunElev * 0.45) * dayFactor;
    const nightKeyInt = 0.58 * nightFactor;
    this.worldEnv.sunLight.intensity =
      (dayKeyInt + nightKeyInt) * (1 - w.cloudCover * 0.48 - w.rainIntensity * 0.26);

    _tmpColor
      .copy(_sunnySunCol)
      .lerp(_goldenSunCol, goldenFactor * 0.78)
      .lerp(_moonLightCol, nightFactor)
      .lerp(_stormSunCol, w.cloudCover * 0.78);
    this.worldEnv.sunLight.color.copy(_tmpColor);

    if (!this.isSoftwareGl) {
      if (nightFactor < 0.65) {
        this.worldEnv.sunLight.position.set(
          pl.x + _sunVec.x * 165,
          Math.max(38, _sunVec.y * 195),
          pl.z + _sunVec.z * 165
        );
      } else {
        this.worldEnv.sunLight.position.set(
          pl.x + Math.cos(solarAngle) * 140,
          145,
          pl.z - 95
        );
      }
    }

    const baseHemiInt = 0.85 - nightFactor * 0.45;
    this.worldEnv.hemiLight.intensity =
      baseHemiInt * (1 - w.cloudCover * 0.2 - w.rainIntensity * 0.14);
    this.worldEnv.hemiLight.color
      .copy(_hemiSunnySky)
      .lerp(_hemiNightSky, nightFactor * 0.92)
      .lerp(_hemiStormSky, w.cloudCover * 0.78);

    const lightsOn = nightFactor > 0.25 || goldenFactor > 0.5 || w.cloudCover > 0.45;
    this.worldEnv.lampBulbMat.emissiveIntensity = lightsOn ? 2.6 : 0.45;

    // Wet road & sidewalk specular sheen
    this.worldEnv.asphaltMat.color.copy(_dryAsphaltCol).lerp(_wetAsphaltCol, w.wetness);
    this.worldEnv.asphaltMat.roughness = 0.86 - w.wetness * 0.7;
    this.worldEnv.asphaltMat.metalness = 0.04 + w.wetness * 0.34;
    this.worldEnv.asphaltMat.envMapIntensity = 1.0 + w.wetness * 0.8;

    this.worldEnv.hwyMat.color.copy(_dryHwyCol).lerp(_wetHwyCol, w.wetness);
    this.worldEnv.hwyMat.roughness = 0.88 - w.wetness * 0.7;
    this.worldEnv.hwyMat.metalness = 0.05 + w.wetness * 0.32;
    this.worldEnv.hwyMat.envMapIntensity = 1.0 + w.wetness * 0.8;

    this.worldEnv.sidewalkMat.color.copy(_drySidewalkCol).lerp(_wetSidewalkCol, w.wetness);
    this.worldEnv.sidewalkMat.roughness = 0.84 - w.wetness * 0.52;

    // Pacific Ocean GPU wave swells, shoreline surf rhythm & surface shimmer
    const nowSec = now * 0.001;
    this.worldEnv.oceanUniforms.uTime.value = nowSec;
    this.worldEnv.oceanUniforms.uWaveAmp.value = 0.28 + w.rainIntensity * 0.35;
    this.worldEnv.surfFoamMesh.visible = !inInterior;
    if (!inInterior) {
      const surfWave = Math.sin(nowSec * 1.15);
      this.worldEnv.surfFoamMesh.position.z = 3720 - surfWave * 6.5;
      this.worldEnv.surfFoamMat.opacity = 0.28 + (surfWave * 0.5 + 0.5) * 0.24;
    }
    const waterDrift = 1 + w.rainIntensity * 1.4;
    this.textures.waterBump.offset.x = (now * 0.000042 * waterDrift) % 1;
    this.textures.waterBump.offset.y = (now * 0.000028 * waterDrift) % 1;

    // 3D Rain streaks (hidden completely indoors)
    if (!inInterior && w.rainIntensity > 0.04) {
      this.rainMesh.visible = true;
      this.rainMat.opacity = clamp(w.rainIntensity * 0.75, 0.16, 0.75);
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      const baseFloor = Math.max(0, this.sim.player.y - 2);
      const seeds = this.rainSeeds;
      const activeStreaks = Math.max(90, Math.floor(RAIN_COUNT * clamp(w.rainIntensity, 0.18, 1)));

      for (let i = 0; i < RAIN_COUNT; i++) {
        if (i >= activeStreaks) {
          _dummy.position.set(0, -999, 0);
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          this.rainMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const sIdx = i * 4;
        const speedMul = seeds[sIdx + 3];
        let lx = seeds[sIdx] + dt * 3.4;
        let ly = seeds[sIdx + 1] - dt * (22 + speedMul * 8);
        let lz = seeds[sIdx + 2] + dt * 1.3;
        if (ly < 0) ly += 22;
        if (lx > 19) lx -= 38;
        else if (lx < -19) lx += 38;
        if (lz > 19) lz -= 38;
        else if (lz < -19) lz += 38;
        seeds[sIdx] = lx;
        seeds[sIdx + 1] = ly;
        seeds[sIdx + 2] = lz;

        _dummy.position.set(cx + lx, baseFloor + ly, cz + lz);
        _dummy.rotation.set(0.06, 0, -0.14);
        _dummy.scale.set(1, speedMul, 1);
        _dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;

      // Occasional ground raindrop splash particles
      if (this.sim.mode === 'playing' && w.rainIntensity > 0.4 && Math.random() < 0.4) {
        const sx = this.sim.player.x + (Math.random() - 0.5) * 26;
        const sz = this.sim.player.z + (Math.random() - 0.5) * 26;
        const sy = groundHeightAt(sx, sz) + 0.06;
        this.spawnParticles(sx, sy, sz, 1, 0xe0f2fe, 1.6, 0.24, 0.22);
      }
    } else {
      this.rainMesh.visible = false;
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.isTimeoutId = false;
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.isTimeoutId = true;
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.isTimeoutId = true;
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.isTimeoutId = true;
    this.frameId = window.setTimeout(poll, 5);
  }

  private buildExpressTrainGroup(): THREE.Group[] {
    const cars: THREE.Group[] = [];
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.72 });
    const bodyMat = new THREE.MeshStandardMaterial({
      map: this.textures.trainLivery,
      roughness: 0.25,
      metalness: 0.35,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.45 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x090d16,
      emissive: 0x0284c7,
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.25,
    });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 2.2,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.6,
    });
    const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.22, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);

    const addBogies = (car: THREE.Group) => {
      for (const bz of [-5.8, 5.8]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.42, 2.8), steelMat);
        frame.position.set(0, 0.55, bz);
        car.add(frame);
        for (const wz of [-0.85, 0.85]) {
          for (const wx of [-1.05, 1.05]) {
            const w = new THREE.Mesh(wheelGeo, steelMat);
            w.position.set(wx, 0.46, bz + wz);
            car.add(w);
          }
        }
      }
    };

    for (let i = 0; i < 4; i++) {
      const car = new THREE.Group();
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.5, 16.8), steelMat);
      chassis.position.y = 0.85;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(3.08, 2.95, i === 0 ? 12.6 : 16.4),
        bodyMat
      );
      body.position.set(0, 2.55, i === 0 ? -1.8 : 0);
      body.castShadow = !this.isSoftwareGl;
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(2.75, 0.35, i === 0 ? 12.2 : 15.8),
        roofMat
      );
      roof.position.set(0, 4.15, i === 0 ? -1.8 : 0);
      car.add(chassis, body, roof);
      addBogies(car);

      if (i === 0) {
        // Aerodynamic wedge nose on bullet locomotive (+Z forward)
        const noseShape = new THREE.Shape();
        noseShape.moveTo(0, 0);
        noseShape.lineTo(4.6, 0);
        noseShape.lineTo(1.2, 2.8);
        noseShape.lineTo(0, 3.0);
        noseShape.closePath();
        const noseGeo = new THREE.ExtrudeGeometry(noseShape, { depth: 3.04, bevelEnabled: false });
        noseGeo.rotateY(-Math.PI * 0.5);
        noseGeo.translate(1.52, 1.1, 4.5);
        const nose = new THREE.Mesh(noseGeo, roofMat);

        const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.95, 0.25), glassMat);
        cabGlass.rotation.x = -0.72;
        cabGlass.position.set(0, 3.1, 6.45);

        for (const lx of [-0.95, 0, 0.95]) {
          const hl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), headLightMat);
          hl.position.set(lx, lx === 0 ? 3.85 : 1.6, lx === 0 ? 5.25 : 8.85);
          car.add(hl);
        }

        // Roof diamond pantograph
        const panto = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 1.8), steelMat);
        panto.position.set(0, 4.65, -2.5);
        car.add(nose, cabGlass, panto);
      } else {
        // Roof HVAC pods + red end markers on tail coach
        for (const hz of [-4.5, 4.5]) {
          const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.36, 2.2), steelMat);
          hvac.position.set(0, 4.45, hz);
          car.add(hvac);
        }
        if (i === 3) {
          for (const tx of [-0.95, 0.95]) {
            const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.16), tailLightMat);
            tl.position.set(tx, 1.75, -8.35);
            car.add(tl);
          }
        }
      }

      this.scene.add(car);
      cars.push(car);
    }
    return cars;
  }

  private buildFreightTrainGroup(): THREE.Group[] {
    const cars: THREE.Group[] = [];
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.72 });
    const locoAmberMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.25 });
    const locoDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.25 });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 2.2,
    });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.28, metalness: 0.75 });
    const containerColors = [0xb91c1c, 0x0284c7, 0x15803d, 0xca8a04];
    const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.24, 10);
    wheelGeo.rotateZ(Math.PI * 0.5);

    const addBogies = (car: THREE.Group) => {
      for (const bz of [-5.5, 5.5]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.46, 2.9), steelMat);
        frame.position.set(0, 0.56, bz);
        car.add(frame);
        for (const wz of [-0.9, 0.9]) {
          for (const wx of [-1.05, 1.05]) {
            const w = new THREE.Mesh(wheelGeo, steelMat);
            w.position.set(wx, 0.48, bz + wz);
            car.add(w);
          }
        }
      }
    };

    // Car 0: Heavy SD70 Diesel-Electric Freight Locomotive (+Z forward)
    const loco = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.55, 16.5), steelMat);
    deck.position.y = 0.9;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(3.05, 2.75, 4.4), locoAmberMat);
    cab.position.set(0, 2.55, 4.6);
    cab.castShadow = !this.isSoftwareGl;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.45, 9.6), locoDarkMat);
    hood.position.set(0, 2.4, -2.5);
    hood.castShadow = !this.isSoftwareGl;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.4, 1.8), locoAmberMat);
    nose.position.set(0, 1.85, 7.2);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 0.2), glassMat);
    windshield.position.set(0, 3.25, 6.85);
    const ditchL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), headLightMat);
    ditchL.position.set(-0.9, 1.55, 8.15);
    const ditchR = ditchL.clone();
    ditchR.position.x = 0.9;
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.9, 8), steelMat);
    stack.position.set(0, 3.85, -1.2);
    loco.add(deck, cab, hood, nose, windshield, ditchL, ditchR, stack);
    addBogies(loco);
    this.scene.add(loco);
    cars.push(loco);

    // Cars 1..4: 2 Double-Stack Intermodal Container Flatcars, 1 Cylindrical Tanker, 1 Boxcar
    for (let i = 1; i <= 4; i++) {
      const car = new THREE.Group();
      const bed = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.45, 15.8), steelMat);
      bed.position.y = 0.9;
      car.add(bed);
      addBogies(car);

      if (i === 1 || i === 2) {
        const lowerMat = new THREE.MeshStandardMaterial({
          color: containerColors[(i * 2) % containerColors.length],
          roughness: 0.65,
        });
        const upperMat = new THREE.MeshStandardMaterial({
          color: containerColors[(i * 2 + 1) % containerColors.length],
          roughness: 0.65,
        });
        const c1 = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.3, 13.8), lowerMat);
        c1.position.y = 2.28;
        c1.castShadow = !this.isSoftwareGl;
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.3, 13.8), upperMat);
        c2.position.y = 4.6;
        c2.castShadow = !this.isSoftwareGl;
        car.add(c1, c2);
      } else if (i === 3) {
        const tankGeo = new THREE.CylinderGeometry(1.42, 1.42, 13.8, 16);
        tankGeo.rotateX(Math.PI * 0.5);
        const tank = new THREE.Mesh(tankGeo, tankMat);
        tank.position.y = 2.55;
        tank.castShadow = !this.isSoftwareGl;
        car.add(tank);
      } else {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(2.92, 3.1, 14.4),
          new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.72 })
        );
        box.position.y = 2.65;
        box.castShadow = !this.isSoftwareGl;
        car.add(box);
      }
      this.scene.add(car);
      cars.push(car);
    }
    return cars;
  }

  private updateTrainsAndAviation(dt: number): void {
    const inInterior = this.sim.activeInterior !== null;
    const isPlaying = this.sim.mode === 'playing';
    const pl = this.sim.player;
    const activeVeh = pl.inVehicleId ? this.sim.vehicles.find((v) => v.id === pl.inVehicleId) : null;

    // 1. Rotate LSIA ATC Tower Radar Dish, Del Perro Pier Ferris Wheel, Theater Marquee & Soaring Coastal Birds
    this.worldEnv.atcRadarDish.rotation.y += dt * 1.4;
    if (!inInterior) {
      this.worldEnv.ferrisWheel.rotation.z += dt * 0.22;
      for (let g = 0; g < this.worldEnv.ferrisGondolas.length; g++) {
        this.worldEnv.ferrisGondolas[g].rotation.z = -this.worldEnv.ferrisWheel.rotation.z;
      }
      const chasePhase = Math.floor(performance.now() * 0.004) % 2;
      for (let m = 0; m < this.worldEnv.marqueeBulbMats.length; m++) {
        this.worldEnv.marqueeBulbMats[m].emissiveIntensity = m % 2 === chasePhase ? 2.4 : 0.35;
      }

      const bTime = performance.now() * 0.001;
      const windAmp = 1 + this.sim.weather.rainIntensity * 1.15;
      const pMeta = this.worldEnv.palmMeta;
      if (pMeta.length > 0 && dt > 0) {
        for (let i = 0; i < pMeta.length; i++) {
          const pm = pMeta[i];
          const swZ = Math.sin(bTime * 1.45 + i * 0.67) * 0.032 * windAmp;
          const swX = Math.cos(bTime * 1.12 + i * 0.49) * 0.02 * windAmp;
          _dummy.position.set(pm.x, pm.y, pm.z);
          _dummy.rotation.set(swX, pm.rotY, swZ);
          _dummy.scale.set(pm.scale, pm.scale, pm.scale);
          _dummy.updateMatrix();
          this.worldEnv.palmCrowns.setMatrixAt(i, _dummy.matrix);
        }
        this.worldEnv.palmCrowns.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < this.worldEnv.birds.length; i++) {
        const bird = this.worldEnv.birds[i];
        bird.visible = true;
        const isCoast = i >= 7;
        const cx = isCoast ? -2600 : -10;
        const cz = isCoast ? 3720 : -90;
        const radius = isCoast ? 95 + (i % 4) * 28 : 55 + (i % 4) * 22;
        const speed = 0.24 + (i % 3) * 0.06;
        const ang = bTime * speed + i * 0.9;
        const bx = cx + Math.cos(ang) * radius;
        const bz = cz + Math.sin(ang) * radius;
        const by = (isCoast ? 28 : 34) + Math.sin(bTime * 1.4 + i) * 3.5;
        bird.position.set(bx, by, bz);
        bird.rotation.set(0, -ang, 0.16);
        const flap = Math.sin(bTime * 7.5 + i * 1.3) * 0.52;
        const { wingL, wingR } = bird.userData as { wingL?: THREE.Group; wingR?: THREE.Group };
        if (wingL) wingL.rotation.z = flap;
        if (wingR) wingR.rotation.z = -flap;
      }
    } else {
      for (let i = 0; i < this.worldEnv.birds.length; i++) {
        this.worldEnv.birds[i].visible = false;
      }
    }

    // 2. Animate Live Widebody Airliner on LSIA Runway 24L Takeoff -> City Bank -> Approach Loop (44s cycle)
    this.flyingAirliner.visible = !inInterior;
    if (!inInterior) {
      if (isPlaying || dt > 0) {
        this.airlinerPhase = (this.airlinerPhase + dt / 44) % 1;
      }
      const t = this.airlinerPhase;
      let ax = -2880;
      let ay = 0.25;
      let az = 2560;
      let headingYaw = Math.PI; // -X along Runway 24L
      let pitch = 0;
      let roll = 0;

      if (t < 0.22) {
        // Runway 24L takeoff rollout (-2460 -> -3220) & nose rotation
        const u = t / 0.22;
        const accelU = u * u;
        ax = -2460 - accelU * 760;
        az = 2560;
        const liftU = clamp((u - 0.52) / 0.48, 0, 1);
        ay = 0.25 + liftU * liftU * 48;
        pitch = liftU * 0.24;
        headingYaw = Math.PI;
      } else if (t < 0.76) {
        // Sweeping coastal climb & wide oval circuit north of airport back toward Runway 24L final
        const u = (t - 0.22) / 0.54;
        const ang = u * Math.PI * 2;
        // Smooth parametric loop peaking over west coast / downtown view
        ax = -2550 - Math.sin(ang) * 950 - Math.cos(ang * 0.5) * 320;
        az = 2560 - (1 - Math.cos(ang)) * 540;
        ay = 48 + Math.sin(u * Math.PI) * 105;
        const eps = 0.01;
        const u2 = clamp(u + eps, 0, 1);
        const ang2 = u2 * Math.PI * 2;
        const ax2 = -2550 - Math.sin(ang2) * 950 - Math.cos(ang2 * 0.5) * 320;
        const az2 = 2560 - (1 - Math.cos(ang2)) * 540;
        const ay2 = 48 + Math.sin(u2 * Math.PI) * 105;
        headingYaw = Math.atan2(-(az2 - az), ax2 - ax);
        pitch = clamp(Math.atan2(ay2 - ay, Math.hypot(ax2 - ax, az2 - az)), -0.22, 0.24);
        roll = 0.26 * Math.sin(u * Math.PI);
      } else {
        // Final approach gliding West onto Runway 24L (-1880 -> -2460) + flare touchdown
        const u = (t - 0.76) / 0.24;
        ax = -1880 - u * 580;
        az = 2560;
        ay = Math.max(0.25, (1 - u) * (1 - u) * 48);
        pitch = u > 0.85 ? 0.04 : -0.08;
        headingYaw = Math.PI;
      }

      this.flyingAirliner.position.set(ax, ay, az);
      this.flyingAirliner.rotation.set(roll, headingYaw, pitch, 'YZX');
    }

    // 2b. Animate 4 Sky Aeroplanes patrolling Downtown, Coast, Zancudo & Alamo Sea
    for (let i = 0; i < this.skyPlanes.length; i++) {
      const sp = this.skyPlanes[i];
      sp.group.visible = !inInterior;
      if (!inInterior) {
        sp.phase = (sp.phase + dt * sp.speed) % (Math.PI * 2);
        const px = sp.cx + Math.cos(sp.phase) * sp.rx;
        const pz = sp.cz + Math.sin(sp.phase) * sp.rz;
        const py = sp.alt + Math.sin(sp.phase * 2) * 8;
        const dx = -Math.sin(sp.phase) * sp.rx;
        const dz = Math.cos(sp.phase) * sp.rz;
        const yaw = Math.atan2(-dz, dx);
        sp.group.position.set(px, py, pz);
        sp.group.rotation.set(0.18, yaw, 0.03 * Math.cos(sp.phase * 2), 'YZX');
      }
    }

    // 3. Synchronize Express & Freight Multi-Car Trains with Simulation Distances
    const expPerim = railLoopPerimeter(EXPRESS_RAIL_LOOP);
    const frtPerim = railLoopPerimeter(FREIGHT_RAIL_LOOP);
    for (let i = 0; i < this.expressTrains.length; i++) {
      if (!isPlaying) {
        this.sim.trainExpressDists[i] = (this.sim.trainExpressDists[i] + dt * 16) % expPerim;
      }
      this.expressTrains[i].dist = this.sim.trainExpressDists[i];
    }
    for (let i = 0; i < this.freightTrains.length; i++) {
      if (!isPlaying) {
        this.sim.trainFreightDists[i] = (this.sim.trainFreightDists[i] + dt * 14) % frtPerim;
      }
      this.freightTrains[i].dist = this.sim.trainFreightDists[i];
    }

    const activeExpressSamples: Array<{ x: number; z: number }> = [];
    for (const tr of this.expressTrains) {
      for (let idx = 0; idx < tr.cars.length; idx++) {
        const car = tr.cars[idx];
        car.visible = !inInterior;
        if (!inInterior) {
          const sample = sampleRailTrack(EXPRESS_RAIL_LOOP, tr.dist - idx * 18.5);
          car.position.set(sample.x, sample.y, sample.z);
          car.rotation.set(-sample.pitch, sample.yaw, 0, 'YXZ');
          activeExpressSamples.push({ x: sample.x, z: sample.z });
          if (isPlaying) this.pushAwayFromTrainCar(sample.x, sample.z, sample.yaw, pl, activeVeh);
        }
      }
    }

    const activeFreightSamples: Array<{ x: number; z: number }> = [];
    for (const fr of this.freightTrains) {
      for (let idx = 0; idx < fr.cars.length; idx++) {
        const car = fr.cars[idx];
        car.visible = !inInterior;
        if (!inInterior) {
          const sample = sampleRailTrack(FREIGHT_RAIL_LOOP, fr.dist - idx * 17.5);
          car.position.set(sample.x, sample.y, sample.z);
          car.rotation.set(-sample.pitch, sample.yaw, 0, 'YXZ');
          activeFreightSamples.push({ x: sample.x, z: sample.z });
          if (isPlaying) this.pushAwayFromTrainCar(sample.x, sample.z, sample.yaw, pl, activeVeh);
        }
      }
    }

    // 4. Crossing Gate Arms & Alternating Flashing Beacons + Proximity Train Horn
    const nowSec = performance.now() * 0.001;
    this.trainHornCooldown = Math.max(0, this.trainHornCooldown - dt);
    let nearestTrainDist = 9999;
    for (const s of [...activeExpressSamples, ...activeFreightSamples]) {
      const d = Math.hypot(s.x - pl.x, s.z - pl.z);
      if (d < nearestTrainDist) nearestTrainDist = d;
    }
    if (isPlaying && !inInterior && nearestTrainDist < 120 && this.trainHornCooldown <= 0) {
      this.audio.playTrainHorn();
      this.trainHornCooldown = 9.5;
    }

    for (const xing of this.worldEnv.crossings) {
      const list = xing.loopId === 'express' ? activeExpressSamples : activeFreightSamples;
      let minDist = 9999;
      for (const s of list) {
        const d = Math.hypot(s.x - xing.x, s.z - xing.z);
        if (d < minDist) minDist = d;
      }
      const gateActive = minDist < 135;
      const targetAngle = gateActive ? -Math.PI * 0.48 : 0.02;
      const k = 1 - Math.exp(-5.5 * dt);
      xing.armLeft.rotation.z += (targetAngle - xing.armLeft.rotation.z) * k;
      xing.armRight.rotation.z += (-targetAngle - xing.armRight.rotation.z) * k;

      if (gateActive) {
        const blink = Math.sin(nowSec * 9.0) > 0;
        xing.flashLeft.emissiveIntensity = blink ? 2.8 : 0.15;
        xing.flashRight.emissiveIntensity = blink ? 0.15 : 2.8;
      } else {
        xing.flashLeft.emissiveIntensity = 0.08;
        xing.flashRight.emissiveIntensity = 0.08;
      }
    }
  }

  private pushAwayFromTrainCar(
    cx: number,
    cz: number,
    yaw: number,
    pl: WorldSimulation['player'],
    activeVeh: WorldSimulation['vehicles'][number] | null | undefined
  ): void {
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const resolveEntity = (ex: number, ez: number, pad: number): { nx: number; nz: number } | null => {
      const dx = ex - cx;
      const dz = ez - cz;
      const along = dx * fwdX + dz * fwdZ;
      const side = dx * rightX + dz * rightZ;
      if (Math.abs(along) < 9.0 + pad && Math.abs(side) < 1.9 + pad) {
        const sign = side >= 0 ? 1 : -1;
        const pushOut = 1.9 + pad + 0.35;
        return {
          nx: cx + fwdX * along + rightX * (sign * pushOut),
          nz: cz + fwdZ * along + rightZ * (sign * pushOut),
        };
      }
      return null;
    };

    if (activeVeh) {
      const hit = resolveEntity(activeVeh.x, activeVeh.z, 1.3);
      if (hit) {
        activeVeh.x = hit.nx;
        activeVeh.z = hit.nz;
        activeVeh.speed *= -0.35;
        pl.x = hit.nx;
        pl.z = hit.nz;
      }
    } else {
      const hit = resolveEntity(pl.x, pl.z, 0.5);
      if (hit) {
        pl.x = hit.nx;
        pl.z = hit.nz;
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimeoutId) {
      clearTimeout(this.frameId);
    } else {
      cancelAnimationFrame(this.frameId);
    }
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onWebGLContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onWebGLContextRestored);

    const disposeGroupDeep = (grp: THREE.Object3D) => {
      grp.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat) => mat?.dispose());
        }
      });
      this.scene.remove(grp);
    };
    disposeGroupDeep(this.flyingAirliner);
    disposeGroupDeep(this.worldEnv.moonGroup);
    disposeGroupDeep(this.worldEnv.cumulusClouds);
    disposeGroupDeep(this.worldEnv.earthLandmarksGroup);
    this.worldEnv.birds.forEach(disposeGroupDeep);
    this.skyPlanes.forEach((sp) => disposeGroupDeep(sp.group));
    this.expressTrains.forEach((tr) => tr.cars.forEach(disposeGroupDeep));
    this.freightTrains.forEach((fr) => fr.cars.forEach(disposeGroupDeep));

    this.disposeInteriorGroup();
    this.rainMesh.geometry.dispose();
    this.rainMat.dispose();
    this.worldEnv.starField.geometry.dispose();
    this.worldEnv.starMat.dispose();
    this.worldEnv.oceanMesh.geometry.dispose();
    (this.worldEnv.oceanMesh.material as THREE.Material).dispose();
    this.worldEnv.surfFoamMesh.geometry.dispose();
    this.worldEnv.surfFoamMat.dispose();
    this.worldEnv.cloudMesh.geometry.dispose();
    this.worldEnv.cloudMat.dispose();
    this.worldEnv.overcastSkyMesh.geometry.dispose();
    this.worldEnv.overcastSkyMat.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.projectileMesh.geometry.dispose();
    (this.projectileMesh.material as THREE.Material).dispose();
    this.trackMesh.geometry.dispose();
    (this.trackMesh.material as THREE.Material).dispose();
    this.audio.dispose();
    this.textures.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
