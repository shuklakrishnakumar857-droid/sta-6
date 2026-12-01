export interface MapLocation {
  id: string;
  name: string;
  shortName: string;
  district: string;
  x: number;
  z: number;
  coordLabel: string;
  image: string;
  description: string;
  accentColor: string;
}

export const WORLD_AREA_KM2 = 100;
export const WORLD_SPAN_KM = 10;

export const MAP_LOCATIONS: MapLocation[] = [
  {
    id: 'downtown',
    name: 'Downtown Los Solis',
    shortName: 'DOWNTOWN',
    district: 'Downtown Los Solis',
    x: 0,
    z: 0,
    coordLabel: '0.0 km E · 0.0 km N',
    image: '/src/assets/images/loc_downtown_solis_1795441988311.jpg',
    description: 'Financial skyline, Maze Bank Spire, palm-lined retail avenues & metro hub.',
    accentColor: '#f59e0b',
  },
  {
    id: 'vespucci',
    name: 'Vespucci Beach & Pier',
    shortName: 'VESPUCCI BEACH',
    district: 'Vespucci Beach',
    x: -24,
    z: 92,
    coordLabel: '0.0 km W · 0.1 km S',
    image: '/src/assets/images/loc_vespucci_beach_1795441988656.jpg',
    description: 'Golden sunset boardwalk, wooden ocean pier & Pacific shoreline.',
    accentColor: '#06b6d4',
  },
  {
    id: 'port',
    name: 'Port of Los Solis',
    shortName: 'PORT TERMINAL',
    district: 'Port of Los Solis',
    x: 1650,
    z: 48,
    coordLabel: '1.7 km E · 0.0 km S',
    image: '/src/assets/images/loc_port_solis_1795441988992.jpg',
    description: 'Heavy shipping cranes, container yards & east industrial freight harbor.',
    accentColor: '#f97316',
  },
  {
    id: 'vinewood',
    name: 'Vinewood Hills',
    shortName: 'VINEWOOD HILLS',
    district: 'Vinewood Hills',
    x: 24,
    z: -1020,
    coordLabel: '0.0 km E · 1.0 km N',
    image: '/src/assets/images/loc_vinewood_hills_1795441989453.jpg',
    description: 'Winding canyon ridge, luxury cliffside villas & panoramic city overlook.',
    accentColor: '#ec4899',
  },
  {
    id: 'senora',
    name: 'Grand Senora Airfield',
    shortName: 'SENORA AIRFIELD',
    district: 'Grand Senora Desert',
    x: 2800,
    z: -2400,
    coordLabel: '2.8 km E · 2.4 km N',
    image: '/src/assets/images/loc_senora_airfield_1795441989107.jpg',
    description: 'Sun-baked desert airstrip, corrugated hangars & high-speed runway.',
    accentColor: '#eab308',
  },
  {
    id: 'chiliad',
    name: 'Mount Chiliad & Paleto',
    shortName: 'MT. CHILIAD',
    district: 'Mount Chiliad & Paleto',
    x: -2900,
    z: -3400,
    coordLabel: '2.9 km W · 3.4 km N',
    image: '/src/assets/images/loc_mount_chiliad_1795441988119.jpg',
    description: 'Towering alpine peak, pine trails, ranger lookout cabin & northern cove.',
    accentColor: '#22c55e',
  },
];
