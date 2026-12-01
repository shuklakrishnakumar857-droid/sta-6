import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphalt: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  hillGrass: THREE.CanvasTexture;
  dirtGravel: THREE.CanvasTexture;
  dirtBump: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  leatherJacket: THREE.CanvasTexture;
  denimJeans: THREE.CanvasTexture;
  barrierStripe: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  facadeSkyscraper: THREE.CanvasTexture;
  facadeMidrise: THREE.CanvasTexture;
  facadeWarehouse: THREE.CanvasTexture;
  facadeStorefront: THREE.CanvasTexture;
  cockpitDash: THREE.CanvasTexture;
  billboardComet: THREE.CanvasTexture;
  billboardSprunk: THREE.CanvasTexture;
  vinewoodSign: THREE.CanvasTexture;
  shopRonGas: THREE.CanvasTexture;
  shopLtdGas: THREE.CanvasTexture;
  shopGlobeOil: THREE.CanvasTexture;
  shopCharger: THREE.CanvasTexture;
  shopHotel: THREE.CanvasTexture;
  shopBurger: THREE.CanvasTexture;
  shopMart: THREE.CanvasTexture;
  shopAmmu: THREE.CanvasTexture;
  shopBakery: THREE.CanvasTexture;
  shopPharmacy: THREE.CanvasTexture;
  shopClothing: THREE.CanvasTexture;
  shopElectronics: THREE.CanvasTexture;
  shopAuto: THREE.CanvasTexture;
  shopJewelry: THREE.CanvasTexture;
  shopHardware: THREE.CanvasTexture;
  shopLifestyle: THREE.CanvasTexture;
  shopBean: THREE.CanvasTexture;
  shopOrganic: THREE.CanvasTexture;
  shopMall: THREE.CanvasTexture;
  shopGalleria: THREE.CanvasTexture;
  shopParisMall: THREE.CanvasTexture;
  shopDubaiMall: THREE.CanvasTexture;
  shopShibuyaMall: THREE.CanvasTexture;
  shopWestfieldMall: THREE.CanvasTexture;
  shopTheater: THREE.CanvasTexture;
  shopTivoli: THREE.CanvasTexture;
  shopAwningStripe: THREE.CanvasTexture;
  moviePosterA: THREE.CanvasTexture;
  moviePosterB: THREE.CanvasTexture;
  cinemaScreen: THREE.CanvasTexture;
  stationSign: THREE.CanvasTexture;
  runwaySurface: THREE.CanvasTexture;
  airlinerLivery: THREE.CanvasTexture;
  trainLivery: THREE.CanvasTexture;
  interiorMarble: THREE.CanvasTexture;
  interiorWood: THREE.CanvasTexture;
  interiorTiles: THREE.CanvasTexture;
  cloudCover: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  // 1. Realistic Weathered Asphalt & Matching Micro-Relief Bump Map
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 512;
  asphaltCanvas.height = 512;
  const aCtx = asphaltCanvas.getContext('2d')!;
  aCtx.fillStyle = '#2b2f36';
  aCtx.fillRect(0, 0, 512, 512);

  const wearGrad = aCtx.createLinearGradient(0, 0, 512, 0);
  wearGrad.addColorStop(0, 'rgba(18,20,24,0.22)');
  wearGrad.addColorStop(0.25, 'rgba(55,60,68,0.14)');
  wearGrad.addColorStop(0.5, 'rgba(18,20,24,0.2)');
  wearGrad.addColorStop(0.75, 'rgba(55,60,68,0.14)');
  wearGrad.addColorStop(1, 'rgba(18,20,24,0.22)');
  aCtx.fillStyle = wearGrad;
  aCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 34);
    aCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    aCtx.fillRect(x, y, 2, 2);
  }
  aCtx.strokeStyle = 'rgba(15,17,20,0.45)';
  aCtx.lineWidth = 1.4;
  for (let c = 0; c < 6; c++) {
    aCtx.beginPath();
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    aCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += (Math.random() - 0.5) * 44;
      aCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
  }
  const asphalt = configureTexture(asphaltCanvas, 20, 20, maxAnisotropy, true);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 90 + Math.floor(Math.random() * 80);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphaltBump = configureTexture(bumpCanvas, 24, 24, maxAnisotropy, false);

  // 2. Realistic Concrete Sidewalk Slabs with Expansion Joints
  const swCanvas = document.createElement('canvas');
  swCanvas.width = 512;
  swCanvas.height = 512;
  const sCtx = swCanvas.getContext('2d')!;
  sCtx.fillStyle = '#a3a8ae';
  sCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const v = 148 + Math.floor(Math.random() * 32);
    sCtx.fillStyle = `rgb(${v},${v},${v - 2})`;
    sCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  sCtx.strokeStyle = 'rgba(71, 78, 88, 0.55)';
  sCtx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    sCtx.beginPath();
    sCtx.moveTo(p, 0);
    sCtx.lineTo(p, 512);
    sCtx.stroke();
    sCtx.beginPath();
    sCtx.moveTo(0, p);
    sCtx.lineTo(512, p);
    sCtx.stroke();
  }
  const sidewalk = configureTexture(swCanvas, 24, 24, maxAnisotropy);

  // 2b. Sidewalk Aggregate Micro-Relief Bump & Ocean Wave Bump Map
  const swBumpCanvas = document.createElement('canvas');
  swBumpCanvas.width = 256;
  swBumpCanvas.height = 256;
  const swbCtx = swBumpCanvas.getContext('2d')!;
  swbCtx.fillStyle = '#888888';
  swbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const v = 100 + Math.floor(Math.random() * 60);
    swbCtx.fillStyle = `rgb(${v},${v},${v})`;
    swbCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sidewalkBump = configureTexture(swBumpCanvas, 24, 24, maxAnisotropy, false);

  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 256;
  waterCanvas.height = 256;
  const wtCtx = waterCanvas.getContext('2d')!;
  wtCtx.fillStyle = '#808080';
  wtCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const wave =
        Math.sin(x * 0.098 + y * 0.049) * 32 +
        Math.cos(x * 0.049 - y * 0.147) * 24 +
        Math.sin((x + y) * 0.196) * 14;
      const v = Math.max(0, Math.min(255, Math.round(128 + wave)));
      wtCtx.fillStyle = `rgb(${v},${v},${v})`;
      wtCtx.fillRect(x, y, 4, 4);
    }
  }
  const waterBump = configureTexture(waterCanvas, 90, 45, maxAnisotropy, false);

  // 3. Natural Coastal Sand
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 256;
  sandCanvas.height = 256;
  const sdCtx = sandCanvas.getContext('2d')!;
  sdCtx.fillStyle = '#dcc08d';
  sdCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    sdCtx.fillStyle = Math.random() > 0.5 ? 'rgba(245,230,196,0.35)' : 'rgba(176,144,92,0.3)';
    sdCtx.fillRect(x, y, 2, 2);
  }
  const sand = configureTexture(sandCanvas, 14, 7, maxAnisotropy);

  // 4. Natural Earth California Coastal Chaparral, Sage & Sunlit Grass
  const hillCanvas = document.createElement('canvas');
  hillCanvas.width = 512;
  hillCanvas.height = 512;
  const hCtx = hillCanvas.getContext('2d')!;
  hCtx.fillStyle = '#5f6944';
  hCtx.fillRect(0, 0, 512, 512);
  // Soft organic soil & wild meadow mottling (tile-wrapped for seamless world scale)
  for (let p = 0; p < 48; p++) {
    const px = ((p * 173 + 29) % 512);
    const py = ((p * 251 + 71) % 512);
    const pr = 36 + (p % 5) * 14;
    const tone =
      p % 3 === 0
        ? 'rgba(136,128,76,0.28)'
        : p % 3 === 1
          ? 'rgba(72,88,50,0.32)'
          : 'rgba(108,94,66,0.24)';
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const g = hCtx.createRadialGradient(px + ox, py + oy, 4, px + ox, py + oy, pr);
        g.addColorStop(0, tone);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        hCtx.fillStyle = g;
        hCtx.beginPath();
        hCtx.arc(px + ox, py + oy, pr, 0, Math.PI * 2);
        hCtx.fill();
      }
    }
  }
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = Math.random();
    hCtx.fillStyle =
      r > 0.68
        ? 'rgba(154,145,88,0.42)'
        : r > 0.34
          ? 'rgba(68,84,46,0.44)'
          : 'rgba(116,100,72,0.36)';
    hCtx.fillRect(x, y, 2, 3);
  }
  const hillGrass = configureTexture(hillCanvas, 40, 40, maxAnisotropy);

  // 4b. Natural Compacted Earth, Sandstone Grit & Mixed Crushed Pebbles (Seamless, zero artificial bands)
  const dirtCanvas = document.createElement('canvas');
  dirtCanvas.width = 512;
  dirtCanvas.height = 512;
  const dtCtx = dirtCanvas.getContext('2d')!;
  dtCtx.fillStyle = '#9e8d71';
  dtCtx.fillRect(0, 0, 512, 512);
  // Subtle multi-scale mineral variation & compacted earth mottling (seamlessly wrapped)
  for (let m = 0; m < 44; m++) {
    const mx = ((m * 139 + 41) % 512);
    const my = ((m * 227 + 83) % 512);
    const mr = 28 + (m % 4) * 16;
    const shade =
      m % 3 === 0
        ? 'rgba(176,160,132,0.24)'
        : m % 3 === 1
          ? 'rgba(122,108,85,0.22)'
          : 'rgba(148,132,102,0.2)';
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const g = dtCtx.createRadialGradient(mx + ox, my + oy, 3, mx + ox, my + oy, mr);
        g.addColorStop(0, shade);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        dtCtx.fillStyle = g;
        dtCtx.beginPath();
        dtCtx.arc(mx + ox, my + oy, mr, 0, Math.PI * 2);
        dtCtx.fill();
      }
    }
  }
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = Math.random();
    dtCtx.fillStyle =
      r > 0.74
        ? 'rgba(202,188,158,0.44)'
        : r > 0.36
          ? 'rgba(116,102,80,0.4)'
          : 'rgba(84,74,56,0.34)';
    dtCtx.fillRect(x, y, r > 0.88 ? 3 : 2, 2);
  }
  const dirtGravel = configureTexture(dirtCanvas, 6, 6, maxAnisotropy, true);

  const dirtBumpCanvas = document.createElement('canvas');
  dirtBumpCanvas.width = 256;
  dirtBumpCanvas.height = 256;
  const dbCtx = dirtBumpCanvas.getContext('2d')!;
  dbCtx.fillStyle = '#808080';
  dbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8000; i++) {
    const v = 55 + Math.floor(Math.random() * 145);
    dbCtx.fillStyle = `rgb(${v},${v},${v})`;
    dbCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const dirtBump = configureTexture(dirtBumpCanvas, 8, 8, maxAnisotropy, false);

  // 4c. Furrowed Pine & Oak Bark
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = 256;
  barkCanvas.height = 256;
  const bkCtx = barkCanvas.getContext('2d')!;
  bkCtx.fillStyle = '#4a3728';
  bkCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 6) {
    bkCtx.fillStyle = x % 12 === 0 ? 'rgba(26,18,12,0.55)' : 'rgba(110,84,62,0.35)';
    bkCtx.fillRect(x, 0, 3, 256);
  }
  for (let i = 0; i < 1800; i++) {
    bkCtx.fillStyle = Math.random() > 0.5 ? 'rgba(28,20,14,0.4)' : 'rgba(130,104,78,0.28)';
    bkCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 8);
  }
  const bark = configureTexture(barkCanvas, 2, 3, maxAnisotropy, true);

  // 4d. Dappled Real-Earth Pine Needles & Oak Canopy Leaves
  const folCanvas = document.createElement('canvas');
  folCanvas.width = 256;
  folCanvas.height = 256;
  const flCtx = folCanvas.getContext('2d')!;
  flCtx.fillStyle = '#36542b';
  flCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6800; i++) {
    const r = Math.random();
    flCtx.fillStyle =
      r > 0.72
        ? 'rgba(118,154,74,0.52)'
        : r > 0.32
          ? 'rgba(38,68,28,0.54)'
          : 'rgba(150,156,92,0.34)';
    const lx = Math.random() * 256;
    const ly = Math.random() * 256;
    flCtx.fillRect(lx, ly, 3 + (r > 0.8 ? 2 : 0), 3);
  }
  const foliage = configureTexture(folCanvas, 3, 3, maxAnisotropy, true);

  // 4e. Neutral Leather Grain Texture (allows crisp Jason dark brown & Lucia coral jacket tinting)
  const lthCanvas = document.createElement('canvas');
  lthCanvas.width = 256;
  lthCanvas.height = 256;
  const lCtx = lthCanvas.getContext('2d')!;
  lCtx.fillStyle = '#c4beb8';
  lCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 165 + Math.floor(Math.random() * 55);
    lCtx.fillStyle = `rgb(${v},${v - 2},${v - 5})`;
    lCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Subtle center zip & shoulder seam
  lCtx.fillStyle = 'rgba(40,36,34,0.65)';
  lCtx.fillRect(126, 0, 4, 256);
  const leatherJacket = configureTexture(lthCanvas, 1, 1, maxAnisotropy, true);

  const dnmCanvas = document.createElement('canvas');
  dnmCanvas.width = 256;
  dnmCanvas.height = 256;
  const dnCtx = dnmCanvas.getContext('2d')!;
  dnCtx.fillStyle = '#223b5c';
  dnCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    dnCtx.fillStyle = Math.random() > 0.5 ? 'rgba(64,102,148,0.28)' : 'rgba(18,32,54,0.35)';
    dnCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const denimJeans = configureTexture(dnmCanvas, 1, 1, maxAnisotropy, true);

  // 4f. Red & White Diagonal Roadblock Barricade Planks
  const barCanvas = document.createElement('canvas');
  barCanvas.width = 256;
  barCanvas.height = 64;
  const brCtx = barCanvas.getContext('2d')!;
  brCtx.fillStyle = '#e5e7eb';
  brCtx.fillRect(0, 0, 256, 64);
  brCtx.fillStyle = '#b93829';
  for (let sx = -64; sx < 320; sx += 44) {
    brCtx.beginPath();
    brCtx.moveTo(sx, 0);
    brCtx.lineTo(sx + 22, 0);
    brCtx.lineTo(sx - 10, 64);
    brCtx.lineTo(sx - 32, 64);
    brCtx.closePath();
    brCtx.fill();
  }
  // Subtle dirt/weathering along bottom edge
  brCtx.fillStyle = 'rgba(56, 48, 38, 0.25)';
  brCtx.fillRect(0, 44, 256, 20);
  const barrierStripe = configureTexture(barCanvas, 2, 1, maxAnisotropy, true);

  // 5. Soft Radial Contact Shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 6. Real-Earth Architectural Skyscraper Glass Curtain Wall (Clean sky-tinted bays & warm office depth)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 512;
  skyCanvas.height = 512;
  const skCtx = skyCanvas.getContext('2d')!;
  skCtx.fillStyle = '#1f2b38';
  skCtx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    // Brushed aluminum floor spandrel & recessed shadow reveal
    skCtx.fillStyle = '#344150';
    skCtx.fillRect(0, y, 512, 6);
    skCtx.fillStyle = '#738598';
    skCtx.fillRect(0, y + 6, 512, 2);

    for (let col = 0; col < 16; col++) {
      const x = col * 32;
      const hash = ((row * 37 + 13) ^ (col * 53 + 7)) & 15;
      // Subtle vertical sky-reflection gradient inside rectangular office panes (no checkerboard triangles)
      const paneGrad = skCtx.createLinearGradient(0, y + 8, 0, y + 31);
      if (hash % 4 === 0) {
        paneGrad.addColorStop(0, '#97b7d2');
        paneGrad.addColorStop(0.65, '#597a97');
        paneGrad.addColorStop(1, '#31475c');
      } else if (hash % 3 === 0) {
        paneGrad.addColorStop(0, '#7ea0bd');
        paneGrad.addColorStop(0.7, '#456480');
        paneGrad.addColorStop(1, '#273a4c');
      } else {
        paneGrad.addColorStop(0, '#62839f');
        paneGrad.addColorStop(0.7, '#344d63');
        paneGrad.addColorStop(1, '#1e2f3f');
      }
      skCtx.fillStyle = paneGrad;
      skCtx.fillRect(x + 2, y + 8, 28, 23);

      // Vertical glazing mullion & realistic interior Venetian blinds / warm office glow
      skCtx.fillStyle = '#18222d';
      skCtx.fillRect(x, y + 8, 2, 23);
      skCtx.fillStyle = 'rgba(20, 28, 38, 0.42)';
      skCtx.fillRect(x + 15, y + 8, 1, 23);
      if (hash === 3 || hash === 10 || hash === 14) {
        skCtx.fillStyle = 'rgba(253, 224, 155, 0.30)';
        skCtx.fillRect(x + 4, y + 13, 24, 15);
      } else if (hash === 1 || hash === 9) {
        // Horizontal upper sun-shade blind
        skCtx.fillStyle = 'rgba(226, 238, 250, 0.22)';
        skCtx.fillRect(x + 3, y + 8, 26, 8);
      }
    }
  }
  const facadeSkyscraper = configureTexture(skyCanvas, 2, 3, maxAnisotropy);

  // 7. Realistic Limestone / Brick Midrise Building with Stone Courses & Recessed Windows
  const midCanvas = document.createElement('canvas');
  midCanvas.width = 512;
  midCanvas.height = 512;
  const mCtx = midCanvas.getContext('2d')!;
  mCtx.fillStyle = '#c8c2b7';
  mCtx.fillRect(0, 0, 512, 512);
  // Subtle brick/ashlar stone courses
  for (let by = 0; by < 512; by += 8) {
    mCtx.fillStyle = by % 16 === 0 ? 'rgba(90, 82, 72, 0.16)' : 'rgba(255, 252, 245, 0.14)';
    mCtx.fillRect(0, by, 512, 1);
  }
  for (let i = 0; i < 2400; i++) {
    const v = 175 + Math.floor(Math.random() * 28);
    mCtx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.24)`;
    mCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    mCtx.fillStyle = '#9b948a';
    mCtx.fillRect(0, y, 512, 6);
    mCtx.fillStyle = '#dfd9ce';
    mCtx.fillRect(0, y + 6, 512, 2);
    for (let col = 0; col < 8; col++) {
      const x = col * 64;
      // Stone lintel & recessed shadow frame
      mCtx.fillStyle = '#afa89d';
      mCtx.fillRect(x + 10, y + 10, 44, 5);
      mCtx.fillStyle = '#252e38';
      mCtx.fillRect(x + 12, y + 15, 40, 38);
      const wGrad = mCtx.createLinearGradient(0, y + 17, 0, y + 51);
      wGrad.addColorStop(0, '#607d99');
      wGrad.addColorStop(1, '#1d2733');
      mCtx.fillStyle = wGrad;
      mCtx.fillRect(x + 15, y + 18, 34, 32);
      // Warm interior room curtain/glow in some apartments
      if ((row * 7 + col * 3) % 5 === 0) {
        mCtx.fillStyle = 'rgba(251, 211, 141, 0.34)';
        mCtx.fillRect(x + 17, y + 26, 30, 22);
      }
      mCtx.fillStyle = '#252e38';
      mCtx.fillRect(x + 31, y + 18, 2, 32);
      mCtx.fillRect(x + 15, y + 33, 34, 2);
      mCtx.fillStyle = '#e5dfd5';
      mCtx.fillRect(x + 9, y + 52, 46, 5);
    }
  }
  const facadeMidrise = configureTexture(midCanvas, 2, 2, maxAnisotropy);

  // 8. Industrial Corrugated Steel Warehouse with High Clerestory Windows & Concrete Dado
  const whCanvas = document.createElement('canvas');
  whCanvas.width = 256;
  whCanvas.height = 256;
  const wCtx = whCanvas.getContext('2d')!;
  wCtx.fillStyle = '#7e8690';
  wCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 10) {
    wCtx.fillStyle = x % 20 === 0 ? 'rgba(0,0,0,0.24)' : 'rgba(255,255,255,0.1)';
    wCtx.fillRect(x, 0, 5, 256);
  }
  // Upper clerestory industrial ribbon windows
  for (let wx = 12; wx < 244; wx += 48) {
    wCtx.fillStyle = '#1e293b';
    wCtx.fillRect(wx, 22, 36, 26);
    wCtx.fillStyle = '#64748b';
    wCtx.fillRect(wx + 3, 25, 30, 20);
  }
  // Concrete lower wall dado
  wCtx.fillStyle = '#646b73';
  wCtx.fillRect(0, 200, 256, 56);
  wCtx.fillStyle = '#475569';
  wCtx.fillRect(0, 198, 256, 4);
  const facadeWarehouse = configureTexture(whCanvas, 3, 2, maxAnisotropy);

  // 9. Ground-Floor Illuminated Real-Life Retail Storefronts
  const sfCanvas = document.createElement('canvas');
  sfCanvas.width = 512;
  sfCanvas.height = 256;
  const sfCtx = sfCanvas.getContext('2d')!;
  sfCtx.fillStyle = '#252a34';
  sfCtx.fillRect(0, 0, 512, 256);
  // Top stone/metal cornice + backlit tenant fascia band
  sfCtx.fillStyle = '#14181f';
  sfCtx.fillRect(0, 0, 512, 48);
  sfCtx.fillStyle = '#475569';
  sfCtx.fillRect(0, 44, 512, 4);
  sfCtx.fillStyle = '#f59e0b';
  sfCtx.fillRect(22, 15, 110, 14);
  sfCtx.fillStyle = '#38bdf8';
  sfCtx.fillRect(156, 15, 100, 14);
  sfCtx.fillStyle = '#10b981';
  sfCtx.fillRect(284, 15, 108, 14);
  sfCtx.fillStyle = '#f43f5e';
  sfCtx.fillRect(410, 15, 84, 14);
  for (let bay = 0; bay < 4; bay++) {
    const bx = bay * 128;
    // Masonry piers + granite bulkhead base
    sfCtx.fillStyle = '#3a4250';
    sfCtx.fillRect(bx, 48, 18, 208);
    sfCtx.fillStyle = '#1e242d';
    sfCtx.fillRect(bx + 18, 224, 104, 32);
    const winGrad = sfCtx.createLinearGradient(0, 56, 0, 224);
    winGrad.addColorStop(0, '#3e536b');
    winGrad.addColorStop(0.45, bay % 2 === 0 ? '#d4a359' : '#6588a6');
    winGrad.addColorStop(1, '#1d242e');
    sfCtx.fillStyle = winGrad;
    sfCtx.fillRect(bx + 18, 56, 102, 168);
    // Interior display shelves / silhouette hint
    sfCtx.fillStyle = 'rgba(255, 244, 214, 0.25)';
    sfCtx.fillRect(bx + 26, 156, 86, 6);
    sfCtx.fillRect(bx + 26, 184, 86, 6);
    // Crisp window diagonal glass reflection
    sfCtx.fillStyle = 'rgba(255,255,255,0.16)';
    sfCtx.beginPath();
    sfCtx.moveTo(bx + 24, 56);
    sfCtx.lineTo(bx + 54, 56);
    sfCtx.lineTo(bx + 24, 195);
    sfCtx.closePath();
    sfCtx.fill();
  }
  const facadeStorefront = configureTexture(sfCanvas, 2, 1, maxAnisotropy);

  // 10. Realistic Driver Cockpit Instrument Cluster
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 192;
  const dCtx = dashCanvas.getContext('2d')!;
  dCtx.fillStyle = '#090c12';
  dCtx.fillRect(0, 0, 512, 192);
  const drawDial = (cx: number, cy: number, r: number, label: string, accent: string) => {
    dCtx.strokeStyle = '#334155';
    dCtx.lineWidth = 5;
    dCtx.beginPath();
    dCtx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    dCtx.stroke();
    dCtx.strokeStyle = accent;
    dCtx.lineWidth = 4;
    dCtx.beginPath();
    dCtx.arc(cx, cy, r - 8, Math.PI * 0.85, Math.PI * 1.75);
    dCtx.stroke();
    for (let t = 0; t <= 8; t++) {
      const a = Math.PI * 0.75 + (t / 8) * Math.PI * 1.5;
      dCtx.strokeStyle = t >= 7 ? '#ef4444' : '#cbd5e1';
      dCtx.lineWidth = 2;
      dCtx.beginPath();
      dCtx.moveTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
      dCtx.lineTo(cx + Math.cos(a) * (r - 5), cy + Math.sin(a) * (r - 5));
      dCtx.stroke();
    }
    dCtx.strokeStyle = '#f97316';
    dCtx.lineWidth = 3;
    dCtx.beginPath();
    dCtx.moveTo(cx, cy);
    dCtx.lineTo(cx - 28, cy - 26);
    dCtx.stroke();
    dCtx.fillStyle = '#e2e8f0';
    dCtx.font = '700 16px sans-serif';
    dCtx.textAlign = 'center';
    dCtx.fillText(label, cx, cy + 36);
  };
  drawDial(104, 96, 62, 'RPM x1000', '#38bdf8');
  drawDial(256, 96, 68, 'MPH', '#f59e0b');
  dCtx.fillStyle = '#0f172a';
  dCtx.fillRect(352, 26, 140, 140);
  dCtx.strokeStyle = '#38bdf8';
  dCtx.lineWidth = 3;
  dCtx.strokeRect(352, 26, 140, 140);
  dCtx.strokeStyle = '#475569';
  dCtx.lineWidth = 6;
  dCtx.beginPath();
  dCtx.moveTo(364, 100);
  dCtx.lineTo(480, 100);
  dCtx.moveTo(422, 36);
  dCtx.lineTo(422, 154);
  dCtx.stroke();
  dCtx.strokeStyle = '#facc15';
  dCtx.lineWidth = 4;
  dCtx.beginPath();
  dCtx.moveTo(422, 138);
  dCtx.lineTo(422, 100);
  dCtx.lineTo(468, 100);
  dCtx.stroke();
  const cockpitDash = new THREE.CanvasTexture(dashCanvas);
  cockpitDash.colorSpace = THREE.SRGBColorSpace;
  cockpitDash.anisotropy = maxAnisotropy;
  cockpitDash.needsUpdate = true;

  // 11. Urban Billboards
  const makeBillboard = (bg: string, accent: string, headline: string, sub: string) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 512, 256);
    g.addColorStop(0, bg);
    g.addColorStop(1, '#09090b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 236);
    ctx.fillStyle = accent;
    ctx.font = '900 58px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(headline, 256, 118);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 26px sans-serif';
    ctx.fillText(sub, 256, 178);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };
  const billboardComet = makeBillboard('#7f1d1d', '#f59e0b', 'COMET GT', 'TWIN-TURBO · LOS SOLIS');
  const billboardSprunk = makeBillboard('#064e3b', '#4ade80', 'SPRUNK', 'THE ESSENCE OF LIFE');

  // 12. Vinewood-style "LOS SOLIS" Hillside Monument Sign
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 256;
  const sgCtx = signCanvas.getContext('2d')!;
  sgCtx.clearRect(0, 0, 1024, 256);
  sgCtx.fillStyle = '#f3f4f6';
  sgCtx.strokeStyle = '#334155';
  sgCtx.lineWidth = 7;
  sgCtx.font = '900 154px Impact, "Arial Black", sans-serif';
  sgCtx.textAlign = 'center';
  sgCtx.textBaseline = 'middle';
  sgCtx.strokeText('LOS SOLIS', 512, 134);
  sgCtx.fillText('LOS SOLIS', 512, 134);
  const vinewoodSign = new THREE.CanvasTexture(signCanvas);
  vinewoodSign.colorSpace = THREE.SRGBColorSpace;
  vinewoodSign.anisotropy = maxAnisotropy;
  vinewoodSign.needsUpdate = true;

  // 13. Realistic Backlit Shop Fascia Signs
  const makeShopSign = (bg: string, stripe: string, title: string, sub: string, textColor = '#ffffff') => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 0, 512, 14);
    ctx.fillRect(0, 114, 512, 14);
    ctx.fillStyle = textColor;
    ctx.font = '900 48px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 68);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(sub, 256, 100);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };
  const shopRonGas = makeShopSign('#b91c1c', '#f59e0b', 'RON OIL', '24HR PETROL · $3.89/GAL', '#fef3c7');
  const shopLtdGas = makeShopSign('#1e3a8a', '#dc2626', 'LTD GASOLINE', 'RON 98 · CAR WASH & SNACKS', '#ffffff');
  const shopGlobeOil = makeShopSign('#0f172a', '#eab308', 'GLOBE OIL', 'LSIA 24HR PETROL & PIT STOP', '#fef08a');
  const shopCharger = makeShopSign('#082f49', '#22d3ee', 'EV SUPERCHARGER', '350kW ULTRA-FAST DC CHARGING', '#e0f2fe');
  const shopHotel = makeShopSign('#2e1065', '#eab308', 'GENTRY HOTEL', 'SUITES · VALET · ROOM SERVICE', '#fef08a');
  const shopBurger = makeShopSign('#991b1b', '#facc15', 'BURGER SHOT', 'THE BLEEDER · DRIVE-THRU', '#ffffff');
  const shopMart = makeShopSign('#065f46', '#ef4444', '24 / 7', 'SUPERMARKET · SNACKS & DRINKS', '#ffffff');
  const shopAmmu = makeShopSign('#18181b', '#dc2626', 'AMMU-NATION', 'TACTICAL GEAR & ARMOR', '#facc15');
  const shopBakery = makeShopSign('#7c2d12', '#f59e0b', 'LA BOULANGERIE', 'CROISSANTS · ESPRESSO · SOURDOUGH', '#fef3c7');
  const shopPharmacy = makeShopSign('#065f46', '#22c55e', 'PILLBOX PHARMA', 'MEDKITS · VITAMINS · 24H RX', '#ecfdf5');
  const shopClothing = makeShopSign('#111827', '#f43f5e', 'PONSONBYS', 'LUXURY APPAREL & STREETWEAR', '#fdf2f8');
  const shopElectronics = makeShopSign('#0f172a', '#38bdf8', 'GALAXY TECH', 'S26 ULTRA · DRONES · GADGETS', '#e0f2fe');
  const shopAuto = makeShopSign('#1e293b', '#f97316', 'LS CUSTOMS', 'REPAIR · EV BATTERY · DETAILING', '#ffedd5');
  const shopJewelry = makeShopSign('#1e1b4b', '#eab308', 'VANGELICO', 'FINE JEWELRY & SWISS WATCHES', '#fef08a');
  const shopHardware = makeShopSign('#9a3412', '#facc15', 'YOU TOOL', 'POWER TOOLS · LUMBER · GEAR', '#fef9c3');
  const shopLifestyle = makeShopSign('#3b0764', '#a855f7', 'VINEWOOD VINYL', 'BOOKS · RECORDS · STUDIO CUTS', '#f3e8ff');
  const shopBean = makeShopSign('#3f2e21', '#d97706', 'BEAN MACHINE', 'ARTISAN ESPRESSO & COLD BREW', '#fef3c7');
  const shopOrganic = makeShopSign('#14532d', '#84cc16', 'FRESH ORGANIC', 'FARM PRODUCE · SMOOTHIES · DELI', '#ecfccb');
  const shopMall = makeShopSign('#1e1b4b', '#f472b6', 'ROCKFORD PLAZA', 'LUXURY MALL · BOUTIQUES · DINING', '#fdf2f8');
  const shopGalleria = makeShopSign('#082f49', '#38bdf8', 'MIDTOWN GALLERIA', 'SHOPPING MALL · FOOD COURT · TECH', '#e0f2fe');
  const shopParisMall = makeShopSign('#3b0764', '#ec4899', 'GALERIES PARIS', 'HAUTE COUTURE · EIFFEL PLAZA', '#fdf2f8');
  const shopDubaiMall = makeShopSign('#1c1917', '#f59e0b', 'THE DUBAI MALL', 'GOLD SOUK · BURJ KHALIFA CONCOURSE', '#fef08a');
  const shopShibuyaMall = makeShopSign('#042f2e', '#22d3ee', 'SHIBUYA SKY', 'TOKYO MALL · ARCADE · RAMEN ALLEY', '#ecfeff');
  const shopWestfieldMall = makeShopSign('#064e3b', '#10b981', 'WESTFIELD COAST', 'OCEAN OUTLETS · PACIFIC PAVILION', '#ecfdf5');
  const shopTheater = makeShopSign('#450a0a', '#facc15', 'ORIENTAL CINEMA', 'NOW SHOWING · IMAX 3D · 70MM', '#fef08a');
  const shopTivoli = makeShopSign('#18181b', '#f59e0b', 'TIVOLI MULTIPLEX', '12 SCREENS · DOLBY ATMOS · VIP', '#fef9c3');
  const stationSign = makeShopSign('#0f172a', '#38bdf8', 'LOS SOLIS RAIL', 'PACIFIC EXPRESS · MAINLINE', '#f8fafc');

  // Striped Boutique / Cafe Storefront Awning Texture
  const awCanvas = document.createElement('canvas');
  awCanvas.width = 256;
  awCanvas.height = 64;
  const awCtx = awCanvas.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    awCtx.fillStyle = i % 2 === 0 ? '#ffffff' : '#d1d5db';
    awCtx.fillRect(i * 32, 0, 32, 64);
  }
  awCtx.fillStyle = 'rgba(0,0,0,0.22)';
  awCtx.fillRect(0, 52, 256, 12);
  const shopAwningStripe = configureTexture(awCanvas, 3, 1, maxAnisotropy, true);

  // Illuminated Movie Posters & Widescreen IMAX Cinema Film Screen Texture
  const makePoster = (bgTop: string, bgBot: string, title: string, tag: string, accent: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, bgTop);
    g.addColorStop(1, bgBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 384);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(128, 155, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 200, 256, 184);
    ctx.fillStyle = '#1e293b';
    for (let bx = 12; bx < 240; bx += 32) {
      ctx.fillRect(bx, 168 + ((bx * 7) % 34), 24, 52);
    }
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 240, 368);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 128, 275);
    ctx.fillStyle = '#facc15';
    ctx.font = '700 16px sans-serif';
    ctx.fillText(tag, 128, 315);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  };
  const moviePosterA = makePoster('#7c2d12', '#1e1b4b', 'LEONIDA SUNSET', 'IN IMAX 70MM', '#fb923c');
  const moviePosterB = makePoster('#0c4a6e', '#09090b', 'PACIFIC HEIST', 'DOLBY ATMOS', '#38bdf8');

  const scrCanvas = document.createElement('canvas');
  scrCanvas.width = 512;
  scrCanvas.height = 256;
  const scCtx = scrCanvas.getContext('2d')!;
  const sg = scCtx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0, '#0f172a');
  sg.addColorStop(0.45, '#be185d');
  sg.addColorStop(0.75, '#f97316');
  sg.addColorStop(1, '#1e1b4b');
  scCtx.fillStyle = sg;
  scCtx.fillRect(0, 0, 512, 256);
  scCtx.fillStyle = '#fde047';
  scCtx.beginPath();
  scCtx.arc(256, 132, 48, 0, Math.PI * 2);
  scCtx.fill();
  // Skyline & palms silhouette
  scCtx.fillStyle = '#09090b';
  for (let sx = 24; sx < 480; sx += 26) {
    const sh = 36 + ((sx * 19) % 58);
    scCtx.fillRect(sx, 185 - sh, 20, sh + 30);
  }
  scCtx.fillStyle = '#09090b';
  scCtx.fillRect(0, 0, 512, 22);
  scCtx.fillRect(0, 234, 512, 22);
  scCtx.fillStyle = '#f8fafc';
  scCtx.font = '900 32px Impact, sans-serif';
  scCtx.textAlign = 'center';
  scCtx.fillText('LOS SOLIS NIGHTS · IMAX', 256, 222);
  const cinemaScreen = configureTexture(scrCanvas, 1, 1, maxAnisotropy, true);

  // 13b. Real-Life LSIA Runway Asphalt with Threshold Piano Keys, Touchdown Bars & 24L Markings
  const rwCanvas = document.createElement('canvas');
  rwCanvas.width = 2048;
  rwCanvas.height = 512;
  const rwCtx = rwCanvas.getContext('2d')!;
  rwCtx.fillStyle = '#242933';
  rwCtx.fillRect(0, 0, 2048, 512);
  for (let i = 0; i < 16000; i++) {
    const v = 30 + Math.floor(Math.random() * 28);
    rwCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    rwCtx.fillRect(Math.random() * 2048, Math.random() * 512, 2, 2);
  }
  // Tire rubber skid streaks in touchdown zone
  const rubber = rwCtx.createLinearGradient(180, 0, 560, 0);
  rubber.addColorStop(0, 'rgba(10,12,16,0.0)');
  rubber.addColorStop(0.35, 'rgba(10,12,16,0.48)');
  rubber.addColorStop(1, 'rgba(10,12,16,0.0)');
  rwCtx.fillStyle = rubber;
  rwCtx.fillRect(180, 175, 400, 162);
  // White side edge stripes
  rwCtx.fillStyle = '#e2e8f0';
  rwCtx.fillRect(18, 22, 2012, 12);
  rwCtx.fillRect(18, 478, 2012, 12);
  // Threshold piano keys at both ends
  for (const endX of [36, 1938]) {
    for (let k = 0; k < 8; k++) {
      rwCtx.fillRect(endX, 46 + k * 54, 74, 24);
    }
  }
  // Runway numbers 24L / 06R
  rwCtx.save();
  rwCtx.fillStyle = '#f8fafc';
  rwCtx.font = '900 72px Impact, "Arial Black", sans-serif';
  rwCtx.textAlign = 'center';
  rwCtx.textBaseline = 'middle';
  rwCtx.translate(185, 256);
  rwCtx.rotate(Math.PI * 0.5);
  rwCtx.fillText('24L', 0, 0);
  rwCtx.restore();
  rwCtx.save();
  rwCtx.fillStyle = '#f8fafc';
  rwCtx.font = '900 72px Impact, "Arial Black", sans-serif';
  rwCtx.textAlign = 'center';
  rwCtx.textBaseline = 'middle';
  rwCtx.translate(1863, 256);
  rwCtx.rotate(-Math.PI * 0.5);
  rwCtx.fillText('06R', 0, 0);
  rwCtx.restore();
  // Aiming point blocks & center dashed line
  rwCtx.fillStyle = '#f1f5f9';
  for (const ax of [340, 1620]) {
    rwCtx.fillRect(ax, 128, 88, 28);
    rwCtx.fillRect(ax, 356, 88, 28);
  }
  for (let cx = 250; cx < 1790; cx += 92) {
    rwCtx.fillRect(cx, 250, 52, 12);
  }
  const runwaySurface = new THREE.CanvasTexture(rwCanvas);
  runwaySurface.colorSpace = THREE.SRGBColorSpace;
  runwaySurface.anisotropy = maxAnisotropy;
  runwaySurface.needsUpdate = true;

  // 13c. Commercial Airliner Fuselage Livery (White hull, cobalt cheatline & passenger window belt)
  const airCanvas = document.createElement('canvas');
  airCanvas.width = 512;
  airCanvas.height = 256;
  const alCtx = airCanvas.getContext('2d')!;
  alCtx.fillStyle = '#f8fafc';
  alCtx.fillRect(0, 0, 512, 256);
  // Belly metallic grey
  alCtx.fillStyle = '#cbd5e1';
  alCtx.fillRect(0, 180, 512, 76);
  // Airline cheatline stripe
  alCtx.fillStyle = '#0284c7';
  alCtx.fillRect(0, 140, 512, 14);
  alCtx.fillStyle = '#f59e0b';
  alCtx.fillRect(0, 154, 512, 5);
  // Passenger cabin window band (along both sides of cylinder UV)
  alCtx.fillStyle = '#0f172a';
  for (let wx = 44; wx < 468; wx += 18) {
    alCtx.fillRect(wx, 104, 10, 16);
    alCtx.fillStyle = 'rgba(186,230,253,0.45)';
    alCtx.fillRect(wx + 2, 106, 6, 6);
    alCtx.fillStyle = '#0f172a';
  }
  const airlinerLivery = configureTexture(airCanvas, 1, 1, maxAnisotropy, true);

  // 13d. Pacific Express Ribbed Stainless Steel & Azure Train Coach Texture
  const trCanvas = document.createElement('canvas');
  trCanvas.width = 512;
  trCanvas.height = 256;
  const trCtx = trCanvas.getContext('2d')!;
  trCtx.fillStyle = '#d4d8df';
  trCtx.fillRect(0, 0, 512, 256);
  // Horizontal stainless steel fluting lines
  for (let y = 0; y < 256; y += 8) {
    trCtx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(71,85,105,0.16)';
    trCtx.fillRect(0, y, 512, 2);
  }
  // Pacific Express livery band
  trCtx.fillStyle = '#0369a1';
  trCtx.fillRect(0, 146, 512, 28);
  trCtx.fillStyle = '#22d3ee';
  trCtx.fillRect(0, 174, 512, 8);
  // Illuminated panoramic train windows
  for (let wx = 26; wx < 476; wx += 42) {
    trCtx.fillStyle = '#0f172a';
    trCtx.fillRect(wx, 68, 32, 54);
    trCtx.fillStyle = '#bae6fd';
    trCtx.fillRect(wx + 3, 72, 26, 36);
  }
  const trainLivery = configureTexture(trCanvas, 1, 1, maxAnisotropy, true);

  // 14. Interior Architectural Floor & Wall Textures (Marble, Hardwood, Checkered Tiles)
  const marbleCanvas = document.createElement('canvas');
  marbleCanvas.width = 512;
  marbleCanvas.height = 512;
  const mbCtx = marbleCanvas.getContext('2d')!;
  mbCtx.fillStyle = '#e5e2dc';
  mbCtx.fillRect(0, 0, 512, 512);
  mbCtx.strokeStyle = 'rgba(130, 124, 114, 0.28)';
  mbCtx.lineWidth = 2;
  for (let v = 0; v < 18; v++) {
    mbCtx.beginPath();
    let vx = Math.random() * 512;
    let vy = Math.random() * 512;
    mbCtx.moveTo(vx, vy);
    for (let s = 0; s < 5; s++) {
      vx += (Math.random() - 0.5) * 90;
      vy += (Math.random() - 0.5) * 90;
      mbCtx.lineTo(vx, vy);
    }
    mbCtx.stroke();
  }
  mbCtx.strokeStyle = 'rgba(100, 96, 88, 0.4)';
  mbCtx.lineWidth = 2;
  for (let g = 0; g <= 512; g += 128) {
    mbCtx.beginPath();
    mbCtx.moveTo(g, 0);
    mbCtx.lineTo(g, 512);
    mbCtx.moveTo(0, g);
    mbCtx.lineTo(512, g);
    mbCtx.stroke();
  }
  const interiorMarble = configureTexture(marbleCanvas, 4, 4, maxAnisotropy);

  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 512;
  const wdCtx = woodCanvas.getContext('2d')!;
  wdCtx.fillStyle = '#6e472b';
  wdCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const tone = row % 3 === 0 ? '#7c5233' : row % 2 === 0 ? '#633f26' : '#6f492d';
    wdCtx.fillStyle = tone;
    wdCtx.fillRect(0, y + 1, 512, 30);
    wdCtx.fillStyle = 'rgba(34, 20, 10, 0.35)';
    wdCtx.fillRect(0, y, 512, 2);
    wdCtx.fillRect(((row * 137) % 400) + 40, y, 2, 32);
  }
  const interiorWood = configureTexture(woodCanvas, 4, 4, maxAnisotropy);

  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 256;
  tileCanvas.height = 256;
  const tlCtx = tileCanvas.getContext('2d')!;
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      tlCtx.fillStyle = (tx + ty) % 2 === 0 ? '#e2e8f0' : '#334155';
      tlCtx.fillRect(tx * 64, ty * 64, 64, 64);
    }
  }
  const interiorTiles = configureTexture(tileCanvas, 6, 5, maxAnisotropy);

  // 15. Soft Volumetric Sky Cloud Layer Texture
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 512;
  cloudCanvas.height = 512;
  const clCtx = cloudCanvas.getContext('2d')!;
  clCtx.clearRect(0, 0, 512, 512);
  let clSeed = 409;
  const nextClRand = () => {
    clSeed = (clSeed * 1664525 + 1013904223) >>> 0;
    return clSeed / 4294967296;
  };
  for (let i = 0; i < 72; i++) {
    const cx = nextClRand() * 512;
    const cy = nextClRand() * 512;
    const rad = 46 + nextClRand() * 98;
    const alpha = 0.2 + nextClRand() * 0.24;
    // Tile-wrap across edges for seamless sky drift
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const g = clCtx.createRadialGradient(cx + ox, cy + oy, 6, cx + ox, cy + oy, rad);
        g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
        g.addColorStop(0.55, `rgba(226,232,240,${(alpha * 0.58).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        clCtx.fillStyle = g;
        clCtx.beginPath();
        clCtx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
        clCtx.fill();
      }
    }
  }
  const cloudCover = configureTexture(cloudCanvas, 4, 4, maxAnisotropy, true);

  const all = [
    asphalt,
    asphaltBump,
    sidewalk,
    sidewalkBump,
    waterBump,
    sand,
    hillGrass,
    dirtGravel,
    dirtBump,
    bark,
    foliage,
    leatherJacket,
    denimJeans,
    barrierStripe,
    contactShadow,
    facadeSkyscraper,
    facadeMidrise,
    facadeWarehouse,
    facadeStorefront,
    cockpitDash,
    billboardComet,
    billboardSprunk,
    vinewoodSign,
    shopRonGas,
    shopLtdGas,
    shopGlobeOil,
    shopCharger,
    shopHotel,
    shopBurger,
    shopMart,
    shopAmmu,
    shopBakery,
    shopPharmacy,
    shopClothing,
    shopElectronics,
    shopAuto,
    shopJewelry,
    shopHardware,
    shopLifestyle,
    shopBean,
    shopOrganic,
    shopMall,
    shopGalleria,
    shopParisMall,
    shopDubaiMall,
    shopShibuyaMall,
    shopWestfieldMall,
    shopTheater,
    shopTivoli,
    shopAwningStripe,
    moviePosterA,
    moviePosterB,
    cinemaScreen,
    stationSign,
    runwaySurface,
    airlinerLivery,
    trainLivery,
    interiorMarble,
    interiorWood,
    interiorTiles,
    cloudCover,
  ];

  return {
    asphalt,
    asphaltBump,
    sidewalk,
    sidewalkBump,
    waterBump,
    sand,
    hillGrass,
    dirtGravel,
    dirtBump,
    bark,
    foliage,
    leatherJacket,
    denimJeans,
    barrierStripe,
    contactShadow,
    facadeSkyscraper,
    facadeMidrise,
    facadeWarehouse,
    facadeStorefront,
    cockpitDash,
    billboardComet,
    billboardSprunk,
    vinewoodSign,
    shopRonGas,
    shopLtdGas,
    shopGlobeOil,
    shopCharger,
    shopHotel,
    shopBurger,
    shopMart,
    shopAmmu,
    shopBakery,
    shopPharmacy,
    shopClothing,
    shopElectronics,
    shopAuto,
    shopJewelry,
    shopHardware,
    shopLifestyle,
    shopBean,
    shopOrganic,
    shopMall,
    shopGalleria,
    shopParisMall,
    shopDubaiMall,
    shopShibuyaMall,
    shopWestfieldMall,
    shopTheater,
    shopTivoli,
    shopAwningStripe,
    moviePosterA,
    moviePosterB,
    cinemaScreen,
    stationSign,
    runwaySurface,
    airlinerLivery,
    trainLivery,
    interiorMarble,
    interiorWood,
    interiorTiles,
    cloudCover,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
