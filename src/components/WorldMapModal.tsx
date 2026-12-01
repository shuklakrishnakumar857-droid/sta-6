import React, { useState } from 'react';
import {
  EARTH_PLACES,
  MAP_LOCATIONS,
  RAILWAY_STATIONS,
  SHOPS,
  WORLD_AREA_KM2,
  WORLD_HALF_EXTENT,
} from '../game/constants';
import { EXPRESS_RAIL_LOOP, FREIGHT_RAIL_LOOP } from '../game/railNetwork';
import { distanceKm } from '../game/cityMath';
import type { EarthPlaceDef, HudSnapshot, MapLocationDef, RailwayStationDef, ShopDef } from '../game/types';

interface WorldMapTarget {
  name: string;
  x: number;
  z: number;
}

interface WorldMapModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSetWaypoint: (loc: WorldMapTarget) => void;
  onClearWaypoint: () => void;
  onFastTravel: (loc: WorldMapTarget) => void;
}

const WORLD_SPAN = WORLD_HALF_EXTENT * 2; // 10,000m = 10 km

function toPct(val: number): number {
  return ((val + WORLD_HALF_EXTENT) / WORLD_SPAN) * 100;
}

function formatKmCoord(meters: number, posLabel: string, negLabel: string): string {
  const km = Math.abs(meters / 1000).toFixed(1);
  if (Math.abs(meters) < 50) return '0.0 km';
  return `${km} km ${meters >= 0 ? posLabel : negLabel}`;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  hud,
  onClose,
  onSetWaypoint,
  onClearWaypoint,
  onFastTravel,
}) => {
  const [selectedId, setSelectedId] = useState<string>(MAP_LOCATIONS[0].id);
  const selectedLoc: MapLocationDef | undefined = MAP_LOCATIONS.find((l) => l.id === selectedId);
  const selectedShop: ShopDef | undefined = SHOPS.find((s) => s.id === selectedId);
  const selectedStation: RailwayStationDef | undefined = RAILWAY_STATIONS.find(
    (st) => st.id === selectedId
  );
  const selectedEarth: EarthPlaceDef | undefined = EARTH_PLACES.find((ep) => ep.id === selectedId);
  const selectedTarget =
    selectedEarth ?? selectedShop ?? selectedStation ?? selectedLoc ?? MAP_LOCATIONS[0];

  const playerPctX = toPct(hud.playerX);
  const playerPctY = toPct(hud.playerZ);
  const targetPctX = toPct(hud.missionTargetX);
  const targetPctY = toPct(hud.missionTargetZ);
  const distToSelected = distanceKm(hud.playerX, hud.playerZ, selectedTarget.x, selectedTarget.z);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 md:p-6"
      style={{ backgroundColor: 'rgba(6, 9, 14, 0.94)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Los Solis 100 km² Regional Map"
    >
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col border border-zinc-700 bg-zinc-950 shadow-2xl overflow-hidden animate-hud-modal">
        {/* Top Atlas Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-zinc-800 bg-zinc-900">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-2xl font-extrabold tracking-wider text-amber-400">
              LOS SOLIS ATLAS · FULL EARTH
            </h2>
            <span className="px-2 py-0.5 text-xs font-mono-hud font-bold bg-zinc-800 border border-zinc-700 text-zinc-200">
              {WORLD_AREA_KM2} km² · 12 World Wonders · 6 Malls
            </span>
            <span className="hidden sm:inline text-xs text-zinc-400">
              Sector: <strong className="text-zinc-200">{hud.currentLocationName}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {hud.waypointName && (
              <button
                type="button"
                onClick={onClearWaypoint}
                className="px-3 py-1.5 text-xs font-semibold border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
              >
                Clear GPS ({hud.waypointName})
              </button>
            )}
            <button
              type="button"
              data-map-close="true"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider bg-amber-400 hover:bg-amber-300 text-zinc-950 cursor-pointer"
            >
              Close Map [G / Esc]
            </button>
          </div>
        </div>

        {/* Main Split Layout: Interactive 100 km² Topographic Map + Location Inspector */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Left: 10 km x 10 km Topographic Map with 9 Photo Pins */}
          <div className="lg:col-span-8 p-3 sm:p-4 flex items-center justify-center bg-zinc-950 lg:overflow-auto">
            <div
              className="relative w-full max-w-[660px] aspect-square border border-zinc-700 overflow-hidden select-none"
              style={{ backgroundColor: '#1e242b' }}
              data-testid="world-map-surface"
            >
              {/* SVG Geographic Regions, 1 km Grid (10x10 = 100 km²), Highways & Landmarks */}
              <svg
                viewBox="0 0 1000 1000"
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="none"
              >
                {/* Northern Vinewood Hills & Mountain Ridge */}
                <rect x="0" y="0" width="1000" height="492" fill="#2e3b27" />
                {/* Northeast Sandy Shores / Mojave Desert */}
                <polygon points="560,0 1000,0 1000,460 560,460" fill="#5e5035" opacity="0.85" />
                {/* Alamo Sea Lake (x=1750, z=-2250 -> 675, 275) */}
                <polygon
                  points="595,252 660,230 740,242 782,276 748,308 648,304 598,282"
                  fill="#0b4f75"
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                  opacity="0.92"
                />
                {/* Paleto Bay Northern Cove */}
                <path d="M 0,0 L 340,0 L 295,62 L 220,86 L 145,76 L 0,120 Z" fill="#074973" />
                <rect x="175" y="88" width="90" height="14" fill="#9a8255" opacity="0.7" />
                {/* Mount Chiliad Elevation Contour Rings (-400, -3400 -> 460, 160) */}
                <g stroke="#84cc16" fill="none" opacity="0.45">
                  <ellipse cx="460" cy="160" rx="108" ry="72" strokeWidth="1.2" />
                  <ellipse cx="460" cy="160" rx="72" ry="48" strokeWidth="1.2" />
                  <ellipse cx="460" cy="160" rx="38" ry="26" strokeWidth="1.5" />
                </g>

                {/* Central & Southern Urban Basin (-84..3650) */}
                <rect x="0" y="492" width="1000" height="373" fill="#262b33" />
                {/* Downtown Core Block Highlight */}
                <rect x="488" y="490" width="24" height="20" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
                {/* Fort Zancudo Coastal Airbase (-3650, -900 -> 135, 410) */}
                <rect x="76" y="395" width="118" height="34" fill="#374151" stroke="#6b7280" strokeWidth="1" />
                <rect x="86" y="408" width="98" height="5" fill="#111827" />
                <rect x="86" y="417" width="98" height="4" fill="#111827" />

                {/* Southern Vespucci Beach Sand Strip */}
                <rect x="0" y="865" width="1000" height="30" fill="#a8905e" />
                {/* Pacific Ocean */}
                <rect x="0" y="895" width="1000" height="105" fill="#074973" />
                {/* Del Perro Pier & Port Docks */}
                <rect x="235" y="868" width="6" height="40" fill="#78512d" />
                <rect x="772" y="742" width="22" height="24" fill="#3b424d" />
                {/* LSIA Twin Runways */}
                <rect x="172" y="753" width="88" height="4" fill="#111827" />
                <rect x="172" y="761" width="88" height="4" fill="#111827" />
                {/* Sandy Shores Airstrip */}
                <rect x="756" y="238" width="58" height="4" fill="#27272a" />

                {/* 1 km x 1 km Grid Lines (10 x 10 = 100 km²) */}
                {Array.from({ length: 9 }, (_, i) => {
                  const pos = (i + 1) * 100;
                  return (
                    <g key={pos} opacity="0.22">
                      <line x1={pos} y1="0" x2={pos} y2="1000" stroke="#cbd5e1" strokeWidth="1" />
                      <line x1="0" y1={pos} x2="1000" y2={pos} stroke="#cbd5e1" strokeWidth="1" />
                    </g>
                  );
                })}

                {/* Regional Expressways */}
                <g stroke="#525866" strokeWidth="6" fill="none">
                  <line x1="220" y1="60" x2="220" y2="868" />
                  <line x1="500" y1="60" x2="500" y2="868" />
                  <line x1="780" y1="60" x2="780" y2="868" />
                  <line x1="60" y1="240" x2="940" y2="240" />
                  <line x1="60" y1="500" x2="940" y2="500" />
                  <line x1="60" y1="750" x2="940" y2="750" />
                  <line x1="60" y1="862" x2="940" y2="862" />
                </g>
                <g stroke="#eab308" strokeWidth="1.2" strokeDasharray="6 6" fill="none" opacity="0.7">
                  <line x1="220" y1="60" x2="220" y2="868" />
                  <line x1="500" y1="60" x2="500" y2="868" />
                  <line x1="780" y1="60" x2="780" y2="868" />
                  <line x1="60" y1="240" x2="940" y2="240" />
                  <line x1="60" y1="500" x2="940" y2="500" />
                  <line x1="60" y1="750" x2="940" y2="750" />
                  <line x1="60" y1="862" x2="940" y2="862" />
                </g>

                {/* Express & Freight Rail Loops */}
                <rect
                  x={toPct(EXPRESS_RAIL_LOOP.minX) * 10}
                  y={toPct(EXPRESS_RAIL_LOOP.minZ) * 10}
                  width={(toPct(EXPRESS_RAIL_LOOP.maxX) - toPct(EXPRESS_RAIL_LOOP.minX)) * 10}
                  height={(toPct(EXPRESS_RAIL_LOOP.maxZ) - toPct(EXPRESS_RAIL_LOOP.minZ)) * 10}
                  rx={6}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  opacity="0.78"
                />
                <rect
                  x={toPct(FREIGHT_RAIL_LOOP.minX) * 10}
                  y={toPct(FREIGHT_RAIL_LOOP.minZ) * 10}
                  width={(toPct(FREIGHT_RAIL_LOOP.maxX) - toPct(FREIGHT_RAIL_LOOP.minX)) * 10}
                  height={(toPct(FREIGHT_RAIL_LOOP.maxZ) - toPct(FREIGHT_RAIL_LOOP.minZ)) * 10}
                  rx={12}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2"
                  strokeDasharray="8 5"
                  opacity="0.72"
                />

                {/* Active GPS Yellow Route Line (shown whenever GPS is on until arrival) */}
                {hud.waypointX !== null && hud.waypointZ !== null && (
                  <g data-testid="world-map-gps-line">
                    <line
                      x1={playerPctX * 10}
                      y1={playerPctY * 10}
                      x2={toPct(hud.waypointX) * 10}
                      y2={toPct(hud.waypointZ) * 10}
                      stroke="#09090b"
                      strokeWidth="7"
                      strokeLinecap="round"
                      opacity="0.85"
                    />
                    <line
                      x1={playerPctX * 10}
                      y1={playerPctY * 10}
                      x2={toPct(hud.waypointX) * 10}
                      y2={toPct(hud.waypointZ) * 10}
                      stroke="#facc15"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* Live Moving Express & Freight Trains */}
                {hud.trainBlips.map((tr, idx) => (
                  <rect
                    key={`tr_${idx}`}
                    x={toPct(tr.x) * 10 - 6}
                    y={toPct(tr.z) * 10 - 6}
                    width="12"
                    height="12"
                    rx="2"
                    fill={tr.kind === 'express' ? '#38bdf8' : '#f59e0b'}
                    stroke="#09090b"
                    strokeWidth="2"
                  />
                ))}
              </svg>

              {/* Scale Bar & Sea Labels */}
              <div className="absolute top-2 left-2 px-2 py-1 bg-zinc-950/85 border border-zinc-700 text-[10px] font-mono-hud text-zinc-200 pointer-events-none">
                GRID: 1.0 km / sq · TOTAL: 100 km²
              </div>
              <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-zinc-950/80 text-[10px] font-mono-hud text-sky-300 pointer-events-none">
                PACIFIC OCEAN
              </div>

              {/* Active GPS Target Ring */}
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                style={{ left: `${targetPctX}%`, top: `${targetPctY}%` }}
                title="Active GPS Objective"
              >
                <div className="w-4 h-4 rounded-full border-2 border-amber-400 bg-amber-400/30" />
              </div>

              {/* Player Live Position Marker */}
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none"
                style={{ left: `${playerPctX}%`, top: `${playerPctY}%` }}
                title="Your Position"
              >
                <div className="w-3.5 h-3.5 rotate-45 bg-white border-2 border-zinc-950 shadow" />
              </div>

              {/* Named Location Photo Pins Directly On The Map */}
              {MAP_LOCATIONS.map((loc) => {
                const leftPct = toPct(loc.x);
                const topPct = toPct(loc.z);
                const isSelected = loc.id === selectedTarget.id;
                // Keep all 9 photo cards cleanly separated inside the 100 km² frame
                const cardAlign =
                  loc.id === 'vinewood'
                    ? '-translate-x-[108%]'
                    : loc.id === 'downtown'
                      ? 'translate-x-2'
                      : leftPct > 70
                        ? '-translate-x-[82%]'
                        : leftPct < 30
                          ? '-translate-x-[18%]'
                          : '-translate-x-1/2';
                const cardVert =
                  loc.id === 'vinewood' || topPct > 72 ? '-translate-y-[115%]' : 'translate-y-2.5';

                return (
                  <button
                    key={loc.id}
                    type="button"
                    data-map-loc={loc.id}
                    onClick={() => setSelectedId(loc.id)}
                    className={`absolute group cursor-pointer focus:outline-none ${
                      isSelected ? 'z-20' : 'z-10'
                    }`}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    aria-label={`Select ${loc.name}`}
                  >
                    <span
                      className="block -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-zinc-950 shadow"
                      style={{ backgroundColor: loc.accentColor }}
                    />

                    <span
                      className={`absolute left-0 top-0 ${cardAlign} ${cardVert} w-24 sm:w-28 block border text-left transition-transform ${
                        isSelected
                          ? 'border-amber-400 bg-zinc-900 scale-105 shadow-xl'
                          : 'border-zinc-700 bg-zinc-950/90 hover:border-zinc-400'
                      }`}
                    >
                      <img
                        src={loc.imageUrl}
                        alt={loc.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-10 object-cover block"
                      />
                      <span className="block px-1.5 py-0.5 text-[9.5px] font-bold leading-tight text-zinc-100 truncate">
                        {loc.name}
                      </span>
                    </span>
                  </button>
                );
              })}

              {/* Interactive Shops & Services Badges on Map */}
              {SHOPS.map((shop) => {
                const leftPct = toPct(shop.x);
                const topPct = toPct(shop.z);
                const isSelected = shop.id === selectedTarget.id;
                return (
                  <button
                    key={shop.id}
                    type="button"
                    data-map-shop={shop.id}
                    onClick={() => setSelectedId(shop.id)}
                    title={shop.name}
                    aria-label={`Select ${shop.name}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center text-[9px] font-mono-hud font-bold border cursor-pointer transition-transform ${
                      isSelected
                        ? 'z-40 scale-125 border-white shadow-lg'
                        : 'z-30 border-zinc-950 hover:scale-110'
                    }`}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      backgroundColor: shop.accentColor,
                      color: '#09090b',
                    }}
                  >
                    {shop.radarCode}
                  </button>
                );
              })}

              {/* Railway Stations Pins on Map */}
              {RAILWAY_STATIONS.map((st) => {
                const leftPct = toPct(st.x);
                const topPct = toPct(st.z);
                const isSelected = st.id === selectedTarget.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-map-station={st.id}
                    onClick={() => setSelectedId(st.id)}
                    title={st.name}
                    aria-label={`Select ${st.name}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-mono-hud font-bold border cursor-pointer transition-transform ${
                      isSelected
                        ? 'z-40 scale-125 border-white shadow-lg'
                        : 'z-30 border-zinc-950 hover:scale-110'
                    }`}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      backgroundColor: st.accentColor,
                      color: '#09090b',
                    }}
                  >
                    {st.radarCode}
                  </button>
                );
              })}

              {/* Full Earth Iconic Landmarks Pins on Map */}
              {EARTH_PLACES.map((ep) => {
                const leftPct = toPct(ep.x);
                const topPct = toPct(ep.z);
                const isSelected = ep.id === selectedTarget.id;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    data-map-earth={ep.id}
                    onClick={() => setSelectedId(ep.id)}
                    title={ep.name}
                    aria-label={`Select ${ep.name}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 px-1 h-4 min-w-[20px] flex items-center justify-center text-[9px] font-mono-hud font-extrabold border cursor-pointer transition-transform ${
                      isSelected
                        ? 'z-40 scale-125 border-white shadow-lg'
                        : 'z-30 border-zinc-950 hover:scale-110'
                    }`}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      backgroundColor: ep.accentColor,
                      color: '#09090b',
                    }}
                  >
                    {ep.radarCode}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Location or Shop Details + Directory */}
          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-zinc-800 bg-zinc-900 flex flex-col min-h-0 overflow-y-auto">
            <div className="p-4 border-b border-zinc-800">
              {selectedShop ? (
                <>
                  <div className="p-3 border border-zinc-700 bg-zinc-950 mb-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-950"
                        style={{ backgroundColor: selectedShop.accentColor }}
                      >
                        {selectedShop.kind} · [{selectedShop.radarCode}]
                      </span>
                      <span className="text-[11px] font-mono-hud text-zinc-400">
                        {selectedShop.items.length} services
                      </span>
                    </div>
                    <div className="mt-2 space-y-1">
                      {selectedShop.items.map((it) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between text-[11px] text-zinc-300"
                        >
                          <span className="truncate pr-2">{it.label}</span>
                          <span className="font-mono-hud text-emerald-400 font-bold shrink-0">
                            ${it.price}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <h3 className="font-display text-2xl font-extrabold text-zinc-50 tracking-wide">
                    {selectedShop.name}
                  </h3>
                  <p className="text-xs font-semibold text-amber-400 mt-0.5">
                    Interactive Storefront · Open 24/7
                  </p>
                  <p className="text-xs text-zinc-300 mt-2 leading-relaxed">
                    {selectedShop.tagline}
                  </p>
                </>
              ) : selectedStation ? (
                <>
                  <div className="p-3 border border-zinc-700 bg-zinc-950 mb-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-950"
                        style={{ backgroundColor: selectedStation.accentColor }}
                      >
                        RAIL STATION · [{selectedStation.radarCode}]
                      </span>
                      <span className="text-[11px] font-mono-hud text-sky-300">ENTERABLE</span>
                    </div>
                    <p className="text-[11px] text-zinc-300 mt-2">
                      Enter the vaulted station concourse to collect commuter travel vouchers and watch live Express &amp; Freight trains arrive.
                    </p>
                  </div>
                  <h3 className="font-display text-2xl font-extrabold text-zinc-50 tracking-wide">
                    {selectedStation.name}
                  </h3>
                  <p className="text-xs font-semibold text-sky-400 mt-0.5">
                    {selectedStation.lineName}
                  </p>
                  <p className="text-xs text-zinc-300 mt-2 leading-relaxed">
                    {selectedStation.subtitle}
                  </p>
                </>
              ) : selectedEarth ? (
                <>
                  <div className="p-3 border border-zinc-700 bg-zinc-950 mb-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-950"
                        style={{ backgroundColor: selectedEarth.accentColor }}
                      >
                        {selectedEarth.continent} · {selectedEarth.country} [{selectedEarth.radarCode}]
                      </span>
                      <span className="text-[11px] font-mono-hud text-emerald-400">EARTH WONDER</span>
                    </div>
                    <p className="text-[11px] text-zinc-300 mt-2">
                      Full-scale 3D world monument with graded sightseeing plaza & clear low-fog visibility.
                    </p>
                  </div>
                  <h3 className="font-display text-2xl font-extrabold text-zinc-50 tracking-wide">
                    {selectedEarth.name}
                  </h3>
                  <p className="text-xs font-semibold text-amber-400 mt-0.5">
                    {selectedEarth.country} · {selectedEarth.continent}
                  </p>
                  <p className="text-xs text-zinc-300 mt-2 leading-relaxed">
                    {selectedEarth.subtitle}
                  </p>
                </>
              ) : (
                <>
                  <div className="relative border border-zinc-700 overflow-hidden mb-3">
                    <img
                      src={(selectedLoc ?? MAP_LOCATIONS[0]).imageUrl}
                      alt={selectedTarget.name}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-video object-cover block"
                    />
                    <span
                      className="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-950"
                      style={{ backgroundColor: (selectedLoc ?? MAP_LOCATIONS[0]).accentColor }}
                    >
                      {(selectedLoc ?? MAP_LOCATIONS[0]).category}
                    </span>
                  </div>

                  <h3 className="font-display text-2xl font-extrabold text-zinc-50 tracking-wide">
                    {selectedTarget.name}
                  </h3>
                  <p className="text-xs font-semibold text-amber-400 mt-0.5">
                    {(selectedLoc ?? MAP_LOCATIONS[0]).district}
                  </p>
                  <p className="text-xs text-zinc-300 mt-2 leading-relaxed">
                    {(selectedLoc ?? MAP_LOCATIONS[0]).subtitle}
                  </p>
                </>
              )}

              <div className="grid grid-cols-2 gap-2 mt-3 text-[11px] font-mono-hud tabular-nums">
                <div className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400 block text-[10px]">COORDINATES</span>
                  <span className="text-zinc-100">
                    {formatKmCoord(selectedTarget.x, 'E', 'W')} ·{' '}
                    {formatKmCoord(selectedTarget.z, 'S', 'N')}
                  </span>
                </div>
                <div className="px-2.5 py-1.5 bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-400 block text-[10px]">DISTANCE</span>
                  <span className="text-emerald-400 font-bold">{distToSelected.toFixed(2)} km</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-3">
                <button
                  type="button"
                  data-map-waypoint="true"
                  onClick={() => onSetWaypoint(selectedTarget)}
                  className="px-3 py-2 text-xs font-bold border border-amber-400 text-amber-300 hover:bg-amber-400/10 cursor-pointer"
                >
                  Set GPS Waypoint
                </button>
                <button
                  type="button"
                  data-map-travel="true"
                  onClick={() => onFastTravel(selectedTarget)}
                  className="px-3 py-2 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-zinc-950 cursor-pointer"
                >
                  Fast Travel Here
                </button>
              </div>
            </div>

            <div className="p-4 flex-1 space-y-5">
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-widest text-amber-400 mb-2.5">
                  Full Earth Wonders ({EARTH_PLACES.length})
                </h4>
                <div className="space-y-1.5">
                  {EARTH_PLACES.map((ep) => {
                    const dKm = distanceKm(hud.playerX, hud.playerZ, ep.x, ep.z);
                    const active = ep.id === selectedTarget.id;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        data-map-earth-row={ep.id}
                        onClick={() => setSelectedId(ep.id)}
                        className={`w-full flex items-center gap-2.5 p-1.5 border text-left cursor-pointer transition-colors ${
                          active
                            ? 'border-amber-400 bg-zinc-800'
                            : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                        }`}
                      >
                        <span
                          className="w-7 h-7 flex items-center justify-center text-xs font-mono-hud font-extrabold text-zinc-950 shrink-0"
                          style={{ backgroundColor: ep.accentColor }}
                        >
                          {ep.radarCode}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-zinc-100 truncate">{ep.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            {ep.country} · {ep.continent}
                          </div>
                        </div>
                        <span className="text-[11px] font-mono-hud text-zinc-300 shrink-0 pr-1 tabular-nums">
                          {dKm.toFixed(2)} km
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-widest text-zinc-400 mb-2.5">
                  Shops & Services ({SHOPS.length})
                </h4>
                <div className="space-y-1.5">
                  {SHOPS.map((shop) => {
                    const dKm = distanceKm(hud.playerX, hud.playerZ, shop.x, shop.z);
                    const active = shop.id === selectedTarget.id;
                    return (
                      <button
                        key={shop.id}
                        type="button"
                        data-map-shop-row={shop.id}
                        onClick={() => setSelectedId(shop.id)}
                        className={`w-full flex items-center gap-2.5 p-1.5 border text-left cursor-pointer transition-colors ${
                          active
                            ? 'border-amber-400 bg-zinc-800'
                            : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                        }`}
                      >
                        <span
                          className="w-7 h-7 flex items-center justify-center text-xs font-mono-hud font-bold text-zinc-950 shrink-0"
                          style={{ backgroundColor: shop.accentColor }}
                        >
                          {shop.radarCode}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-zinc-100 truncate">{shop.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">{shop.tagline}</div>
                        </div>
                        <span className="text-[11px] font-mono-hud text-zinc-300 shrink-0 pr-1 tabular-nums">
                          {dKm.toFixed(2)} km
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-widest text-zinc-400 mb-2.5">
                  Railway Stations ({RAILWAY_STATIONS.length})
                </h4>
                <div className="space-y-1.5">
                  {RAILWAY_STATIONS.map((st) => {
                    const dKm = distanceKm(hud.playerX, hud.playerZ, st.x, st.z);
                    const active = st.id === selectedTarget.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        data-map-station-row={st.id}
                        onClick={() => setSelectedId(st.id)}
                        className={`w-full flex items-center gap-2.5 p-1.5 border text-left cursor-pointer transition-colors ${
                          active
                            ? 'border-amber-400 bg-zinc-800'
                            : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono-hud font-bold text-zinc-950 shrink-0"
                          style={{ backgroundColor: st.accentColor }}
                        >
                          {st.radarCode}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-zinc-100 truncate">{st.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">{st.lineName}</div>
                        </div>
                        <span className="text-[11px] font-mono-hud text-zinc-300 shrink-0 pr-1 tabular-nums">
                          {dKm.toFixed(2)} km
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-widest text-zinc-400 mb-2.5">
                  All Map Locations ({MAP_LOCATIONS.length})
                </h4>
                <div className="space-y-2">
                  {MAP_LOCATIONS.map((loc) => {
                    const dKm = distanceKm(hud.playerX, hud.playerZ, loc.x, loc.z);
                    const active = loc.id === selectedTarget.id;
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        data-map-loc-row={loc.id}
                        onClick={() => setSelectedId(loc.id)}
                        className={`w-full flex items-center gap-2.5 p-1.5 border text-left cursor-pointer transition-colors ${
                          active
                            ? 'border-amber-400 bg-zinc-800'
                            : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                        }`}
                      >
                        <img
                          src={loc.imageUrl}
                          alt={loc.name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-10 object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-zinc-100 truncate">{loc.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">{loc.district}</div>
                        </div>
                        <span className="text-[11px] font-mono-hud text-zinc-300 shrink-0 pr-1 tabular-nums">
                          {dKm.toFixed(1)} km
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
