import React, { useEffect, useState, useRef } from 'react';
import { Car, Gamepad2, Layers, Shield, Target, X } from 'lucide-react';
import {
  MAP_LOCATIONS,
  RAILWAY_STATIONS,
  ROAD_COORDS_X,
  ROAD_COORDS_Z,
  WEAPON_ORDER,
  WEAPONS,
} from '../game/constants';
import { distanceKm } from '../game/cityMath';
import type { DeskNpcAction, HudSnapshot, ShopDef } from '../game/types';
import type { AuthModalMode } from './AuthModal';

const POLICE_STATIONS = [
  { id: 'lspd_downtown', name: 'Mission Row LSPD Precinct', x: 64, z: 72 },
  { id: 'paleto_sheriff', name: 'Paleto Bay Sheriff Station', x: -2755, z: -3972 },
  { id: 'zancudo_command', name: 'Fort Zancudo Security HQ', x: -3602, z: -965 },
] as const;

interface GameHudProps {
  hud: HudSnapshot;
  phoneOpen: boolean;
  shopOpen: boolean;
  elevatorOpen: boolean;
  counterNpcOpen: boolean;
  touchControlsEnabled?: boolean;
  accountLabel?: string | null;
  onOpenAuth?: (mode: AuthModalMode) => void;
  onToggleTouchControls?: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToggleCamera: () => void;
  onSwitchProtagonist: () => void;
  onOpenMap: () => void;
  onTogglePhone: () => void;
  onToggleShop: () => void;
  onCloseShop: () => void;
  onOpenElevator: () => void;
  onCloseElevator: () => void;
  onSelectElevatorFloor: (target: number | 'roof') => void;
  onOpenCounterNpc: () => void;
  onCloseCounterNpc: () => void;
  onInteractCounterNpc: (
    action: DeskNpcAction
  ) => { ok: boolean; message: string; openShop?: ShopDef | null };
  onBuyShopItem: (shopId: string, itemId: string) => { ok: boolean; message: string };
  onNextRadio: () => void;
  onSelectWeapon: (slotIdx: number) => void;
  onTriggerInteract: () => void;
  onTriggerBuildingInteract: () => void;
  onExitBuilding: () => void;
}

const StarIcon: React.FC<{ active: boolean; flashing: boolean; index: number }> = ({
  active,
  flashing,
  index,
}) => {
  const fill = !active
    ? 'rgba(24,24,27,0.55)'
    : flashing
      ? index % 2 === 0
        ? '#ef4444'
        : '#3b82f6'
      : '#f8fafc';
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
      <path
        d="M12 2.4l2.92 6.02 6.64.96-4.8 4.68 1.13 6.6L12 17.54l-5.89 3.12 1.13-6.6-4.8-4.68 6.64-.96L12 2.4z"
        fill={fill}
        stroke="#09090b"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  phoneOpen,
  shopOpen,
  elevatorOpen,
  counterNpcOpen,
  touchControlsEnabled = false,
  accountLabel,
  onOpenAuth,
  onToggleTouchControls,
  onToggleMute,
  onTogglePause,
  onToggleCamera,
  onSwitchProtagonist,
  onOpenMap,
  onTogglePhone,
  onToggleShop,
  onCloseShop,
  onOpenElevator,
  onCloseElevator,
  onSelectElevatorFloor,
  onOpenCounterNpc,
  onCloseCounterNpc,
  onInteractCounterNpc,
  onBuyShopItem,
  onNextRadio,
  onSelectWeapon,
  onTriggerInteract,
  onTriggerBuildingInteract,
  onExitBuilding,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [shopNotice, setShopNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [npcReply, setNpcReply] = useState<{ ok: boolean; message: string } | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [legendLayers, setLegendLayers] = useState({
    vehicles: true,
    policeStations: true,
    missions: true,
  });

  useEffect(() => {
    if (!shopOpen || !hud.nearbyShop) {
      setShopNotice(null);
    }
  }, [shopOpen, hud.nearbyShop]);

  useEffect(() => {
    if (!counterNpcOpen) {
      setNpcReply(null);
    }
  }, [counterNpcOpen, hud.insideBuilding?.currentFloor]);

  // Draw live GTA VI / V-style rotating corner radar onto canvas
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const radarRadius = Math.min(W, H) * 0.5;
    const scale = 0.92; // world meters -> pixels

    ctx.clearRect(0, 0, W, H);

    // Subtle olive-slate GTA radar terrain tone
    ctx.fillStyle = '#333b35';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(hud.playerYaw - Math.PI); // Rotate map so player forward points UP

    const toMapX = (wx: number) => (wx - hud.playerX) * scale;
    const toMapY = (wz: number) => (wz - hud.playerZ) * scale;

    // Ocean zone south (z > 3950)
    ctx.fillStyle = '#1d4d6b';
    ctx.fillRect(toMapX(-5000), toMapY(3950), 10000 * scale, 2000 * scale);

    // Beach sand strip (3650..3950)
    ctx.fillStyle = '#a38d5d';
    ctx.fillRect(toMapX(-5000), toMapY(3650), 10000 * scale, 300 * scale);

    // Hills north (z < -84)
    ctx.fillStyle = '#3c4738';
    ctx.fillRect(toMapX(-5000), toMapY(-5000), 10000 * scale, 4916 * scale);

    // Downtown & Midtown urban basin (36 city blocks)
    ctx.fillStyle = '#2d333b';
    ctx.fillRect(toMapX(-204), toMapY(-84), 360 * scale, 320 * scale);

    // City blocks
    ctx.fillStyle = '#404852';
    const blocksX = [-144, -96, -48, 0, 48, 96];
    const blocksZ = [-48, 0, 48, 96, 144, 192];
    for (const bx of blocksX) {
      for (const bz of blocksZ) {
        ctx.fillRect(toMapX(bx - 13), toMapY(bz - 13), 26 * scale, 26 * scale);
      }
    }

    // Regional Highways
    ctx.strokeStyle = '#71717a';
    ctx.lineWidth = 8 * scale;
    ctx.lineCap = 'round';
    for (const h of [-2800, 0, 2800]) {
      ctx.beginPath();
      ctx.moveTo(toMapX(h), toMapY(-4200));
      ctx.lineTo(toMapX(h), toMapY(3680));
      ctx.stroke();
    }
    for (const hz of [-2600, 0, 2500, 3620]) {
      ctx.beginPath();
      ctx.moveTo(toMapX(-4400), toMapY(hz));
      ctx.lineTo(toMapX(4400), toMapY(hz));
      ctx.stroke();
    }

    // Curved Vinewood Hills Canyon Roads & Overlook Turnout
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 7.5 * scale;
    ctx.beginPath();
    ctx.moveTo(toMapX(-24), toMapY(-84));
    ctx.bezierCurveTo(
      toMapX(-24),
      toMapY(-112),
      toMapX(-12),
      toMapY(-136),
      toMapX(-8),
      toMapY(-158)
    );
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(toMapX(24), toMapY(-84));
    ctx.bezierCurveTo(
      toMapX(26),
      toMapY(-115),
      toMapX(14),
      toMapY(-142),
      toMapX(-4),
      toMapY(-156)
    );
    ctx.stroke();

    // City Streets Grid (Expanded Downtown & Midtown)
    ctx.strokeStyle = '#858e99';
    ctx.lineWidth = 8.5 * scale;
    for (const rx of ROAD_COORDS_X) {
      ctx.beginPath();
      ctx.moveTo(toMapX(rx), toMapY(-84));
      ctx.lineTo(toMapX(rx), toMapY(228));
      ctx.stroke();
    }
    for (const rz of ROAD_COORDS_Z) {
      const splitEw = Math.abs(rz) <= 72 && rz !== -72;
      ctx.beginPath();
      ctx.moveTo(toMapX(splitEw ? -78 : -178), toMapY(rz));
      ctx.lineTo(toMapX(splitEw ? 78 : 132), toMapY(rz));
      ctx.stroke();
    }

    // Pickups
    for (const pk of hud.pickupBlips) {
      ctx.fillStyle =
        pk.kind === 'cash' ? '#22c55e' : pk.kind === 'health' ? '#ef4444' : pk.kind === 'armor' ? '#38bdf8' : '#f59e0b';
      ctx.fillRect(toMapX(pk.x) - 2, toMapY(pk.z) - 2, 4, 4);
    }

    // Nearby Vehicles
    if (legendLayers.vehicles) {
      ctx.fillStyle = '#e2e8f0';
      for (const v of hud.vehicleBlips) {
        const vx = toMapX(v.x);
        const vz = toMapY(v.z);
        if (Math.hypot(vx, vz) < radarRadius) {
          ctx.fillRect(vx - 2, vz - 2, 4, 4);
        }
      }
    }

    // Police Patrols & Police Stations
    if (legendLayers.policeStations) {
      for (const cop of hud.policeBlips) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(toMapX(cop.x), toMapY(cop.z), 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    const clampCircular = (x: number, y: number, radius: number) => {
      const dist = Math.hypot(x, y);
      if (dist > radius && dist > 0.001) {
        const ratio = radius / dist;
        return { x: x * ratio, y: y * ratio };
      }
      return { x, y };
    };

    if (legendLayers.policeStations) {
      ctx.font = 'bold 8px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const maxPoliceR = radarRadius - 14;
      for (const ps of POLICE_STATIONS) {
        const clamped = clampCircular(toMapX(ps.x), toMapY(ps.z), maxPoliceR);
        ctx.save();
        ctx.translate(clamped.x, clamped.y);
        ctx.rotate(-(hud.playerYaw - Math.PI));
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-5.5, -5.5, 11, 11);
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-5.5, -5.5, 11, 11);
        ctx.fillStyle = '#60a5fa';
        ctx.fillText('P', 0, 0.5);
        ctx.restore();
      }
    }

    // Shop Blips (G Petrol, H Hotel, D Diner, S 24/7, A Ammu-Nation)
    ctx.font = 'bold 8px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxShopR = radarRadius - 14;
    for (let i = 0; i < hud.shopBlips.length; i++) {
      const sh = hud.shopBlips[i];
      const distMeters = Math.hypot(sh.x - hud.playerX, sh.z - hud.playerZ);
      if (distMeters > 450) continue;
      const clamped = clampCircular(toMapX(sh.x), toMapY(sh.z), maxShopR);
      const bx = clamped.x;
      const bz = clamped.y;
      ctx.save();
      ctx.translate(bx, bz);
      ctx.rotate(-(hud.playerYaw - Math.PI));
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-5.5, -5.5, 11, 11);
      ctx.strokeStyle = sh.accentColor;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-5.5, -5.5, 11, 11);
      ctx.fillStyle = sh.accentColor;
      ctx.fillText(sh.radarCode, 0, 0.5);
      ctx.restore();
    }

    // Moving Express & Freight Trains
    for (const tr of hud.trainBlips) {
      const tx = toMapX(tr.x);
      const tz = toMapY(tr.z);
      if (Math.hypot(tx, tz) < radarRadius) {
        ctx.fillStyle = tr.kind === 'express' ? '#38bdf8' : '#f59e0b';
        ctx.fillRect(tx - 3.5, tz - 3.5, 7, 7);
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1;
        ctx.strokeRect(tx - 3.5, tz - 3.5, 7, 7);
      }
    }

    // Railway Stations (R)
    for (let i = 0; i < RAILWAY_STATIONS.length; i++) {
      const st = RAILWAY_STATIONS[i];
      const distMeters = Math.hypot(st.x - hud.playerX, st.z - hud.playerZ);
      if (distMeters > 750) continue;
      const clamped = clampCircular(toMapX(st.x), toMapY(st.z), maxShopR);
      const bx = clamped.x;
      const bz = clamped.y;
      ctx.save();
      ctx.translate(bx, bz);
      ctx.rotate(-(hud.playerYaw - Math.PI));
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = st.accentColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.fillStyle = st.accentColor;
      ctx.fillText(st.radarCode, 0, 0.5);
      ctx.restore();
    }

    // GTA-style Lettered Map Blips (B F T M ? Z) projected cleanly inside circular radar
    ctx.font = 'bold 9.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxBlipR = radarRadius - 14;

    for (let i = 0; i < MAP_LOCATIONS.length; i++) {
      const loc = MAP_LOCATIONS[i];
      const clamped = clampCircular(toMapX(loc.x), toMapY(loc.z), maxBlipR);
      const bx = clamped.x;
      const bz = clamped.y;
      ctx.save();
      ctx.translate(bx, bz);
      ctx.rotate(-(hud.playerYaw - Math.PI));
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#09090b';
      ctx.strokeText(loc.radarCode, 0, 0);
      ctx.fillStyle = loc.accentColor;
      ctx.fillText(loc.radarCode, 0, 0);
      ctx.restore();
    }

    // Active Mission Beacon (only when mission layer enabled & not replaced by GPS, or shown subtly)
    if (legendLayers.missions) {
      const wp = clampCircular(
        toMapX(hud.missionTargetX),
        toMapY(hud.missionTargetZ),
        radarRadius - 13
      );
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Active GPS Yellow Route Line (player -> chosen place until arrival)
    if (hud.waypointX !== null && hud.waypointZ !== null) {
      const gpsEnd = clampCircular(
        toMapX(hud.waypointX),
        toMapY(hud.waypointZ),
        radarRadius - 12
      );
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(9, 9, 11, 0.85)';
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(gpsEnd.x, gpsEnd.y);
      ctx.stroke();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(gpsEnd.x, gpsEnd.y);
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(gpsEnd.x, gpsEnd.y, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Subtle radial bezel vignette inside circular radar
    const vig = ctx.createRadialGradient(cx, cy, radarRadius * 0.62, cx, cy, radarRadius);
    vig.addColorStop(0, 'rgba(9, 11, 15, 0)');
    vig.addColorStop(1, 'rgba(9, 11, 15, 0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Player center directional chevron
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(5, 5.5);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Rotating (N) North compass badge seated cleanly on the circular radar perimeter
    const northAngle = hud.playerYaw - Math.PI;
    const compassR = radarRadius - 10;
    const nx = cx + Math.sin(northAngle) * compassR;
    const ny = cy - Math.cos(northAngle) * compassR;
    ctx.save();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);
    ctx.restore();
  }, [hud, legendLayers]);

  const nearestPoliceStationKm = POLICE_STATIONS.reduce((best, ps) => {
    const d = distanceKm(hud.playerX, hud.playerZ, ps.x, ps.z);
    return d < best ? d : best;
  }, Infinity);
  const activeMissionKm = distanceKm(
    hud.playerX,
    hud.playerZ,
    hud.missionTargetX,
    hud.missionTargetZ
  );
  const nearbyVehicleCount = hud.vehicleBlips.filter(
    (v) => Math.hypot(v.x - hud.playerX, v.z - hud.playerZ) <= 150
  ).length;

  const lowHp = hud.hp <= 30;
  const healthPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100));
  const staminaPct = Math.max(0, Math.min(100, (hud.stamina / hud.maxStamina) * 100));
  const hungerPct = Math.max(0, Math.min(100, (hud.hunger / Math.max(1, hud.maxHunger)) * 100));
  const lowHunger = hud.hunger <= 20;
  const fuelPct = Math.max(0, Math.min(100, (hud.vehicleFuel / Math.max(1, hud.vehicleMaxFuel)) * 100));
  const lowFuel = hud.vehicleFuel <= 15;

  const isMinimalCalm =
    hud.hudDensityMode === 'minimal_gta' && !hud.inVehicle && hud.stars === 0;
  const showFullTactical = !isMinimalCalm;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Critical low-HP peripheral vignette */}
      {lowHp && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(220, 38, 38, 0.58)',
          }}
        />
      )}

      {/* Center Crosshair when on-foot */}
      {!hud.inVehicle && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          <div className="w-1.5 h-1.5 rounded-full bg-white/90 border border-black/80" />
        </div>
      )}

      {/* Active Mission Objective + GPS Waypoint (Seated below radar on <768px mobile, Top-Left on desktop) */}
      {showFullTactical && (
        <div className="fixed top-[124px] left-3 max-w-[175px] sm:max-w-[230px] md:top-5 md:left-5 md:max-w-sm">
          <div
            className="px-2.5 py-1.5 md:px-3.5 md:py-2.5 border border-zinc-700/80"
            style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
          >
            <div className="flex items-center justify-between gap-2 md:gap-4">
              <span className="text-[10px] md:text-xs font-bold uppercase tracking-wider text-amber-400 truncate">
                {hud.missionTitle}
              </span>
              {hud.missionTimer !== null && (
                <span className="text-[10px] md:text-xs font-mono-hud text-zinc-300 tabular-nums shrink-0">
                  {hud.missionTimer}s
                </span>
              )}
            </div>
            <p className="text-[11px] md:text-sm text-zinc-100 mt-0.5 leading-snug line-clamp-2 md:line-clamp-none">
              {hud.missionObjective}
            </p>
            {hud.waypointName && hud.waypointX !== null && hud.waypointZ !== null && (
              <p className="text-[10px] md:text-[11px] font-mono-hud text-sky-300 mt-0.5 md:mt-1 tabular-nums truncate">
                GPS: {hud.waypointName} (
                {distanceKm(hud.playerX, hud.playerZ, hud.waypointX, hud.waypointZ).toFixed(2)} km)
              </p>
            )}
          </div>
        </div>
      )}

      {/* Top-Center: Active Building Interior Header + Floor Directory + Dynamic Banner */}
      {hud.insideBuilding && (
        <div
          data-testid="interior-badge"
          className="fixed top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 border border-sky-500/60 text-center"
          style={{ backgroundColor: 'rgba(9, 11, 15, 0.9)' }}
        >
          <div className="text-xs font-mono-hud font-bold uppercase tracking-wider text-sky-300">
            INSIDE · {hud.insideBuilding.name}
            {hud.insideBuilding.totalFloors > 1
              ? ` · FLOOR ${hud.insideBuilding.currentFloor} / ${hud.insideBuilding.totalFloors}`
              : ''}
          </div>
          {hud.insideBuilding.totalFloors > 1 && (
            <div className="text-[10px] font-mono-hud text-zinc-400 mt-0.5">
              STAIRS WEST · ELEVATOR EAST ({hud.insideBuilding.elevatorMoving ? 'MOVING' : `CAB F${hud.insideBuilding.elevatorFloor}`})
            </div>
          )}
        </div>
      )}

      {hud.bannerText && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 max-w-[90vw]">
          <div
            className="px-4 py-1.5 md:px-6 md:py-2 border border-zinc-700 text-center"
            style={{ backgroundColor: 'rgba(9, 11, 15, 0.88)' }}
          >
            <span
              className={`font-display text-lg md:text-2xl font-extrabold tracking-wider ${
                hud.bannerTone === 'gold'
                  ? 'text-amber-400'
                  : hud.bannerTone === 'crimson'
                    ? 'text-red-500'
                    : 'text-sky-400'
              }`}
            >
              {hud.bannerText}
            </span>
          </div>
        </div>
      )}

      {/* Top-Right: Wanted Stars, Clock, Protagonist, Map/Phone/Camera/Audio Controls, Cash & Weapons */}
      {showFullTactical && (
        <div className="fixed top-3 right-3 md:top-5 md:right-5 flex flex-col items-end gap-1.5 md:gap-2 max-w-[calc(100vw-8.25rem)] md:max-w-none">
          <div className="flex flex-wrap items-center justify-end gap-1.5 md:gap-2 pointer-events-auto">
            {/* Wanted Stars */}
            <div
              className="flex items-center gap-0.5 scale-90 md:scale-100 origin-right"
              aria-label={`Wanted level ${hud.stars} of 5 stars`}
            >
              {[0, 1, 2, 3, 4].map((idx) => (
                <StarIcon
                  key={idx}
                  index={idx}
                  active={idx < hud.stars}
                  flashing={hud.stars > 0 && hud.spottedByPolice}
                />
              ))}
            </div>

            {/* Active Protagonist Switcher (Jason / Lucia) */}
            <button
              type="button"
              tabIndex={-1}
              data-switch-char="true"
              aria-label="Switch Protagonist Jason / Lucia [C]"
              title="Switch Protagonist Jason / Lucia (C)"
              onClick={(e) => {
                e.currentTarget.blur();
                onSwitchProtagonist();
              }}
              className={`h-9 px-2.5 flex items-center gap-1.5 border text-xs font-mono-hud font-bold cursor-pointer transition-colors whitespace-nowrap ${
                hud.activeProtagonist === 'lucia'
                  ? 'border-rose-400 text-rose-300'
                  : 'border-zinc-700 text-zinc-100 hover:bg-zinc-800'
              }`}
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
            >
              <span>{hud.activeProtagonist === 'lucia' ? 'LUCIA' : 'JASON'} [C]</span>
            </button>

            {/* Local Clock & Weather */}
            <div
              className="h-9 px-2.5 flex items-center gap-2 border border-zinc-700 text-xs font-mono-hud font-semibold text-zinc-200 tracking-wider tabular-nums"
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
              aria-label={`City time ${hud.timeFormatted}, weather ${hud.weather}`}
            >
              <span>{hud.timeFormatted}</span>
              <span
                className={
                  hud.weather === 'rainy'
                    ? 'text-sky-400'
                    : hud.weather === 'overcast'
                      ? 'text-zinc-400'
                      : 'text-amber-300'
                }
              >
                {hud.weather === 'rainy' ? 'RAIN' : hud.weather === 'overcast' ? 'OVERCAST' : 'SUNNY'}
              </span>
            </div>

            {/* 100 km² Interactive Map Button */}
            <button
              type="button"
              tabIndex={-1}
              data-map-open="true"
              aria-label="Open 100 km² World Map [G]"
              title="Open 100 km² Map with Locations (G)"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMap();
              }}
              className="h-9 px-2.5 flex items-center gap-1.5 border border-zinc-700 text-zinc-100 hover:bg-zinc-800 hover:border-amber-400 text-xs font-mono-hud font-bold cursor-pointer transition-colors whitespace-nowrap"
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
            >
              <span>MAP [G]</span>
            </button>

            {/* Smartphone Toggle Button */}
            <button
              type="button"
              tabIndex={-1}
              data-phone-open="true"
              aria-label={phoneOpen ? 'Close Galaxy S26 Ultra [T]' : 'Open Galaxy S26 Ultra [T]'}
              title="Samsung Galaxy S26 Ultra (T)"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePhone();
              }}
              className={`h-9 px-2.5 flex items-center gap-1.5 border text-xs font-mono-hud font-bold cursor-pointer transition-colors whitespace-nowrap ${
                phoneOpen
                  ? 'border-emerald-400 text-emerald-300'
                  : 'border-zinc-700 text-zinc-100 hover:bg-zinc-800'
              }`}
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
            >
              <span>PHONE [T]</span>
            </button>

            {/* Camera Perspective Toggle */}
            <button
              type="button"
              tabIndex={-1}
              data-camera-toggle="true"
              aria-label="Switch Camera View [V]"
              title="Switch Camera View (V)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleCamera();
              }}
              className={`h-9 px-2.5 flex items-center gap-1.5 border text-xs font-mono-hud font-bold cursor-pointer transition-colors whitespace-nowrap ${
                hud.cameraMode === 'first_person'
                  ? 'border-amber-400 text-amber-300'
                  : 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
              }`}
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
            >
              <span>{hud.cameraMode === 'first_person' ? '1P' : '3P'}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
              title="Mute / Unmute (M)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 flex items-center justify-center border border-zinc-700 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                {hud.muted ? (
                  <path d="M22 9l-6 6M16 9l6 6" />
                ) : (
                  <path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
                )}
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Cycle Radio Station [Tab]"
              title="Switch Radio (Tab)"
              onClick={(e) => {
                e.currentTarget.blur();
                onNextRadio();
              }}
              className="w-9 h-9 flex items-center justify-center border border-zinc-700 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="2" />
                <path d="M16.24 7.76a6 6 0 010 8.49M7.76 16.24a6 6 0 010-8.49M19.07 4.93a10 10 0 010 14.14M4.93 19.07a10 10 0 010-14.14" />
              </svg>
            </button>

            {onOpenAuth && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-account-btn"
                aria-label={accountLabel ? `Account (${accountLabel})` : 'Sign In or Sign Up'}
                title={accountLabel ? `Cloud Account: ${accountLabel}` : 'Sign In / Sign Up'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenAuth('signin');
                }}
                className={`h-9 px-2.5 flex items-center gap-1.5 border text-xs font-mono-hud font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  accountLabel
                    ? 'border-emerald-500/70 text-emerald-300 hover:bg-zinc-800'
                    : 'border-amber-400/70 text-amber-300 hover:bg-zinc-800'
                }`}
                style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
              >
                <span>{accountLabel ? accountLabel.toUpperCase() : 'SIGN IN'}</span>
              </button>
            )}

            {onToggleTouchControls && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-touchpad-toggle"
                aria-label={touchControlsEnabled ? 'Hide Touch Controls' : 'Show Touch Controls'}
                title={touchControlsEnabled ? 'Hide On-Screen Touch Pad' : 'Show On-Screen Touch Pad'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleTouchControls();
                }}
                className={`h-9 px-2 flex items-center gap-1 border text-xs font-mono-hud font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  touchControlsEnabled
                    ? 'border-sky-400 text-sky-300'
                    : 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                }`}
                style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
              >
                <Gamepad2 className="w-4 h-4" />
                <span className="hidden sm:inline">PAD</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game [P]"
              title="Pause (Esc / P)"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-9 h-9 flex items-center justify-center border border-zinc-700 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
            </button>
          </div>

          {/* Cash Readout */}
          <div
            className="font-display text-2xl md:text-4xl font-extrabold text-emerald-400 tracking-wide hud-text-stroke font-mono-hud tabular-nums"
            aria-label={`Cash $${hud.cash}`}
          >
            ${hud.cash.toLocaleString()}
          </div>

          {/* Active Weapon & Compact Slot Switcher (condensed on mobile touch since Touch Pad has WEAP button) */}
          <div
            className={`px-2.5 py-1.5 md:px-3 md:py-2 border border-zinc-700/80 text-right pointer-events-auto ${
              touchControlsEnabled ? 'hidden md:block' : ''
            }`}
            style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
          >
            <div className="flex items-center justify-end gap-2">
              <span className="text-xs md:text-sm font-bold text-zinc-100">{hud.weaponName}</span>
              <span className="text-xs md:text-sm font-mono-hud font-bold text-amber-400 tabular-nums">
                {hud.maxAmmo < 0 ? '∞' : hud.ammo}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">{hud.weaponRole}</p>
            <div className="flex items-center justify-end gap-1 mt-1.5">
              {WEAPON_ORDER.map((wId, idx) => {
                const active = hud.weaponId === wId;
                return (
                  <button
                    key={wId}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectWeapon(idx);
                    }}
                    className={`px-2 py-0.5 text-[11px] font-mono-hud border cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-amber-400 text-zinc-950 border-amber-300 font-bold'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                    }`}
                  >
                    {idx + 1} {WEAPONS[wId].name.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Circular GTA Radar with Gradient Bezel + Slim Vitals Bars (Top-Left on Mobile, Bottom-Left on Desktop) */}
      <div className="fixed top-3 left-3 md:top-auto md:bottom-4 md:left-4 pointer-events-auto flex flex-col items-center">
        <div className="hud-mini-map relative inline-block">
          <div className="rounded-full overflow-hidden bg-[#0c0e12] ring-1 ring-inset ring-black/75">
            <canvas
              ref={minimapRef}
              width={160}
              height={160}
              onClick={onOpenMap}
              className="block w-[96px] h-[96px] md:w-[160px] md:h-[160px] rounded-full cursor-pointer"
              aria-label={`Radar (${hud.currentLocationName}) — Click to open 100 km² World Map`}
              title={`${hud.currentLocationName} — Click to open 100 km² Atlas Map [G]`}
            />
          </div>

          <button
            type="button"
            tabIndex={-1}
            data-testid="minimap-legend-toggle"
            aria-expanded={legendOpen}
            aria-controls="minimap-legend-panel"
            aria-label={legendOpen ? 'Close Radar Legend' : 'Open Radar Legend'}
            title="Toggle Radar Legend (Vehicles, Police Stations, Missions)"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              setLegendOpen((prev) => !prev);
            }}
            className={`absolute -top-1 -right-1 z-10 w-7 h-7 rounded-full flex items-center justify-center border shadow-lg transition-colors cursor-pointer ${
              legendOpen
                ? 'bg-amber-400 text-zinc-950 border-amber-200'
                : 'bg-zinc-950/95 text-amber-300 border-amber-400/80 hover:bg-zinc-800'
            }`}
          >
            {legendOpen ? <X className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
          </button>

          {legendOpen && (
            <div
              id="minimap-legend-panel"
              data-testid="minimap-legend-panel"
              className="absolute top-[calc(100%+8px)] left-0 md:top-auto md:left-[calc(100%+12px)] md:bottom-0 z-20 w-56 border border-zinc-700/90 p-2.5 shadow-2xl text-left"
              style={{ backgroundColor: 'rgba(12, 14, 18, 0.94)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5 mb-2">
                <span className="text-[11px] font-mono-hud font-bold uppercase tracking-wider text-amber-400">
                  Radar Legend
                </span>
                <span className="text-[10px] text-zinc-400">Click to filter</span>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="legend-toggle-vehicles"
                  aria-pressed={legendLayers.vehicles}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setLegendLayers((prev) => ({ ...prev, vehicles: !prev.vehicles }));
                  }}
                  className={`w-full px-2 py-1.5 flex items-center justify-between gap-2 border text-xs transition-colors cursor-pointer ${
                    legendLayers.vehicles
                      ? 'border-zinc-700 bg-zinc-900/90 text-zinc-100'
                      : 'border-zinc-800/70 bg-zinc-950/60 text-zinc-500 opacity-65'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 flex items-center justify-center bg-zinc-950 border border-zinc-600 shrink-0">
                      <Car className="w-3 h-3 text-slate-200" />
                    </span>
                    <span className="truncate font-medium">Vehicles</span>
                  </span>
                  <span className="text-[10px] font-mono-hud text-zinc-300 tabular-nums shrink-0">
                    {nearbyVehicleCount} near
                  </span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="legend-toggle-police"
                  aria-pressed={legendLayers.policeStations}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setLegendLayers((prev) => ({
                      ...prev,
                      policeStations: !prev.policeStations,
                    }));
                  }}
                  className={`w-full px-2 py-1.5 flex items-center justify-between gap-2 border text-xs transition-colors cursor-pointer ${
                    legendLayers.policeStations
                      ? 'border-blue-500/45 bg-zinc-900/90 text-zinc-100'
                      : 'border-zinc-800/70 bg-zinc-950/60 text-zinc-500 opacity-65'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 flex items-center justify-center bg-zinc-950 border border-blue-500 shrink-0">
                      <Shield className="w-3 h-3 text-blue-400" />
                    </span>
                    <span className="truncate font-medium">Police Stations</span>
                  </span>
                  <span className="text-[10px] font-mono-hud text-blue-300 tabular-nums shrink-0">
                    {nearestPoliceStationKm.toFixed(1)} km
                  </span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="legend-toggle-missions"
                  aria-pressed={legendLayers.missions}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setLegendLayers((prev) => ({ ...prev, missions: !prev.missions }));
                  }}
                  className={`w-full px-2 py-1.5 flex items-center justify-between gap-2 border text-xs transition-colors cursor-pointer ${
                    legendLayers.missions
                      ? 'border-amber-400/45 bg-zinc-900/90 text-zinc-100'
                      : 'border-zinc-800/70 bg-zinc-950/60 text-zinc-500 opacity-65'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 flex items-center justify-center bg-zinc-950 border border-amber-400 shrink-0">
                      <Target className="w-3 h-3 text-yellow-400" />
                    </span>
                    <span className="truncate font-medium">Missions</span>
                  </span>
                  <span className="text-[10px] font-mono-hud text-amber-300 tabular-nums shrink-0">
                    {activeMissionKm.toFixed(2)} km
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
        {/* Health, Armor, Stamina & Hunger Bars tucked cleanly under Circular Radar */}
        <div
          className="w-[102px] md:w-[166px] mt-1.5 p-[3px] border border-zinc-800/90 shadow-xl"
          style={{ backgroundColor: 'rgba(12, 14, 18, 0.92)' }}
        >
          <div className="grid grid-cols-12 gap-[3px]">
            <div
              className="col-span-4 h-1.5 bg-zinc-900 overflow-hidden"
              title={`Health ${hud.hp}/${hud.maxHp}`}
            >
              <div
                className="h-full bg-emerald-500 transition-all duration-100"
                style={{ width: `${healthPct}%` }}
              />
            </div>
            <div
              className="col-span-3 h-1.5 bg-zinc-900 overflow-hidden"
              title={`Armor ${hud.armor}/${hud.maxArmor}`}
            >
              <div
                className="h-full bg-sky-400 transition-all duration-100"
                style={{ width: `${armorPct}%` }}
              />
            </div>
            <div
              className="col-span-2 h-1.5 bg-zinc-900 overflow-hidden"
              title={`Stamina ${hud.stamina}/${hud.maxStamina}`}
            >
              <div
                className="h-full bg-amber-400 transition-all duration-100"
                style={{ width: `${staminaPct}%` }}
              />
            </div>
            <div
              className="col-span-3 h-1.5 bg-zinc-900 overflow-hidden"
              title={`Hunger ${hud.hunger}/${hud.maxHunger}`}
              data-testid="hunger-bar"
            >
              <div
                className={`h-full transition-all duration-100 ${lowHunger ? 'bg-red-500' : 'bg-orange-400'}`}
                style={{ width: `${hungerPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Elevator Floor Directory Modal */}
      {elevatorOpen && hud.insideBuilding && hud.insideBuilding.totalFloors > 1 && (
        <div
          data-testid="elevator-modal"
          className="fixed bottom-24 right-5 z-20 w-72 max-w-[calc(100vw-2.5rem)] pointer-events-auto border border-sky-500/70 shadow-2xl animate-hud-modal"
          style={{ backgroundColor: 'rgba(9, 11, 15, 0.95)' }}
          role="dialog"
          aria-label="Elevator Floor Panel"
        >
          <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono-hud uppercase tracking-wider text-sky-400">
                Elevator Control
              </div>
              <h3 className="font-display text-lg font-extrabold text-zinc-50 tracking-wide truncate">
                {hud.insideBuilding.name}
              </h3>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-elevator-close="true"
              onClick={() => onCloseElevator()}
              className="px-2 py-1 text-[11px] font-mono-hud font-bold border border-zinc-700 text-zinc-300 hover:bg-zinc-800 cursor-pointer"
            >
              [Esc]
            </button>
          </div>
          <div className="p-3 grid grid-cols-2 gap-2 max-h-72 overflow-y-auto">
            {hud.insideBuilding.hasHelipad && (
              <button
                type="button"
                tabIndex={-1}
                data-elevator-floor="roof"
                onClick={() => onSelectElevatorFloor('roof')}
                className="col-span-2 px-3 py-2.5 border border-amber-400/80 bg-amber-500/15 hover:bg-amber-400 hover:text-zinc-950 text-amber-300 text-xs font-mono-hud font-bold uppercase tracking-wider cursor-pointer transition-colors"
              >
                R · Roof Helipad (Exterior)
              </button>
            )}
            {Array.from({ length: hud.insideBuilding.totalFloors }, (_, i) => hud.insideBuilding!.totalFloors - i).map(
              (floorNum) => {
                const isHere = hud.insideBuilding!.currentFloor === floorNum;
                return (
                  <button
                    key={floorNum}
                    type="button"
                    tabIndex={-1}
                    data-elevator-floor={floorNum}
                    onClick={() => onSelectElevatorFloor(floorNum)}
                    className={`px-3 py-2 border text-xs font-mono-hud font-bold cursor-pointer transition-colors flex items-center justify-between ${
                      isHere
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-zinc-700 bg-zinc-900 hover:border-sky-400 hover:bg-zinc-800 text-zinc-200'
                    }`}
                  >
                    <span>Floor {floorNum}</span>
                    {isHere && <span className="text-[9px] text-sky-300">HERE</span>}
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {/* Interactive Table / Counter NPC Dialog */}
      {counterNpcOpen && hud.insideBuilding && hud.insideBuilding.counterNpc && (
        <div
          data-testid="counter-npc-modal"
          className="fixed bottom-24 right-5 z-20 w-80 max-w-[calc(100vw-2.5rem)] pointer-events-auto border border-amber-400/75 shadow-2xl animate-hud-modal"
          style={{ backgroundColor: 'rgba(9, 11, 15, 0.95)' }}
          role="dialog"
          aria-label={hud.insideBuilding.counterNpc.name}
        >
          <div className="px-4 py-3 border-b border-zinc-800 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono-hud uppercase tracking-wider text-amber-400">
                Floor {hud.insideBuilding.counterNpc.floorNumber} of {hud.insideBuilding.counterNpc.totalFloors} · Counter Desk
              </div>
              <h3 className="font-display text-lg font-extrabold text-zinc-50 tracking-wide truncate">
                {hud.insideBuilding.counterNpc.name}
              </h3>
              <p className="text-[11px] text-sky-300 font-semibold">
                {hud.insideBuilding.counterNpc.role}
              </p>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-npc-close="true"
              onClick={() => onCloseCounterNpc()}
              className="px-2 py-1 text-[11px] font-mono-hud font-bold border border-zinc-700 text-zinc-300 hover:bg-zinc-800 cursor-pointer shrink-0"
            >
              [Esc]
            </button>
          </div>

          <div className="p-4 space-y-3">
            <p className="text-xs text-zinc-200 italic leading-relaxed border-l-2 border-amber-400 pl-3">
              &ldquo;{hud.insideBuilding.counterNpc.greeting}&rdquo;
            </p>

            {npcReply && (
              <div
                className={`p-2.5 border text-xs font-medium ${
                  npcReply.ok
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-amber-500/50 bg-amber-950/40 text-amber-200'
                }`}
              >
                {npcReply.message}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                tabIndex={-1}
                data-npc-action={hud.insideBuilding.counterNpc.actionKind}
                onClick={() => {
                  const res = onInteractCounterNpc(hud.insideBuilding!.counterNpc!.actionKind);
                  setNpcReply({ ok: res.ok, message: res.message });
                }}
                className="w-full px-3 py-2.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {hud.insideBuilding.counterNpc.actionLabel}
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-npc-greet="true"
                onClick={() => {
                  const res = onInteractCounterNpc('greet');
                  setNpcReply({ ok: res.ok, message: res.message });
                }}
                className="w-full px-3 py-2 border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Talk / Say Hello
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Shop Counter Drawer when inside shop trigger zone */}
      {shopOpen && hud.nearbyShop && (
        <div
          data-testid="shop-counter-modal"
          className="fixed bottom-24 right-5 z-20 w-80 max-w-[calc(100vw-2.5rem)] pointer-events-auto border border-zinc-700 shadow-2xl animate-hud-modal"
          style={{ backgroundColor: 'rgba(9, 11, 15, 0.94)' }}
          role="dialog"
          aria-label={hud.nearbyShop.name}
        >
          <div className="px-4 py-3 border-b border-zinc-800 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="px-1.5 py-0.5 text-[10px] font-mono-hud font-bold text-zinc-950 shrink-0"
                  style={{ backgroundColor: hud.nearbyShop.accentColor }}
                >
                  {hud.nearbyShop.radarCode}
                </span>
                <h3 className="font-display text-lg font-extrabold text-zinc-50 tracking-wide truncate">
                  {hud.nearbyShop.name}
                </h3>
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                {hud.nearbyShop.tagline}
              </p>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-shop-close="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onCloseShop();
              }}
              className="px-2 py-1 text-[11px] font-mono-hud font-bold border border-zinc-700 text-zinc-300 hover:bg-zinc-800 cursor-pointer shrink-0"
            >
              [Esc]
            </button>
          </div>

          <div
            data-testid="shop-owner-card"
            className="px-4 py-2.5 border-b border-zinc-800/80 bg-zinc-900/85 flex items-start gap-2.5"
          >
            <div
              className="w-8 h-8 flex items-center justify-center text-xs font-extrabold text-zinc-950 shrink-0"
              style={{ backgroundColor: hud.nearbyShop.accentColor }}
            >
              {hud.nearbyShop.ownerName
                .split(' ')
                .map((w) => w[0])
                .join('')
                .slice(0, 2)}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-zinc-100 truncate">
                {hud.nearbyShop.ownerName}{' '}
                <span className="text-[10px] font-normal text-amber-400">
                  · {hud.nearbyShop.ownerRole}
                </span>
              </div>
              <p className="text-[11px] text-zinc-300 italic leading-snug mt-0.5">
                &ldquo;{hud.nearbyShop.ownerGreeting}&rdquo;
              </p>
            </div>
          </div>

          <div className="px-4 py-2 border-b border-zinc-800/80 grid grid-cols-3 gap-1.5 text-[11px] font-mono-hud tabular-nums bg-zinc-900/60">
            <div>
              <span className="text-zinc-400 block text-[9px]">CASH</span>
              <span className="text-emerald-400 font-bold">${hud.cash.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-zinc-400 block text-[9px]">HUNGER</span>
              <span className={lowHunger ? 'text-red-400 font-bold' : 'text-orange-400 font-bold'}>
                {hud.hunger}%
              </span>
            </div>
            <div>
              <span className="text-zinc-400 block text-[9px]">
                {hud.inVehicle ? (hud.vehicleIsElectric ? 'BATT' : 'FUEL') : 'HEALTH'}
              </span>
              <span className="text-sky-300 font-bold">
                {hud.inVehicle ? `${hud.vehicleFuel}%` : `${hud.hp}%`}
              </span>
            </div>
          </div>

          {shopNotice && (
            <div
              className={`px-4 py-1.5 text-xs font-semibold border-b border-zinc-800 ${
                shopNotice.ok ? 'text-emerald-300 bg-emerald-950/40' : 'text-amber-300 bg-amber-950/40'
              }`}
            >
              {shopNotice.message}
            </div>
          )}

          <div className="p-3 space-y-2 max-h-72 overflow-y-auto">
            {hud.nearbyShop.items.map((item) => {
              const canAfford = hud.cash >= item.price;
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={-1}
                  data-shop-item={item.id}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (hud.nearbyShop) {
                      const res = onBuyShopItem(hud.nearbyShop.id, item.id);
                      setShopNotice(res);
                    }
                  }}
                  className={`w-full text-left px-3 py-2 border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    canAfford
                      ? 'border-zinc-700/80 bg-zinc-900/85 hover:border-amber-400 hover:bg-zinc-800'
                      : 'border-zinc-800 bg-zinc-950/80 opacity-60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-100 truncate">{item.label}</div>
                    <div className="text-[10.5px] text-zinc-400 leading-snug">{item.desc}</div>
                  </div>
                  <span className="px-2 py-1 text-xs font-mono-hud font-bold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 shrink-0 tabular-nums">
                    ${item.price}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-Right: Contextual Shop, Building Entry/Interior & Vehicle Prompts OR Driving HUD */}
      <div
        className={`fixed right-3 md:right-5 flex flex-col items-end gap-2 ${
          touchControlsEnabled ? 'bottom-44 md:bottom-5' : 'bottom-5'
        }`}
      >
        {hud.insideBuilding && (
          <div className="flex flex-col items-end gap-2">
            {hud.insideBuilding.nearElevator && hud.insideBuilding.totalFloors > 1 && (
              <button
                type="button"
                tabIndex={-1}
                data-elevator-open="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenElevator();
                }}
                className="pointer-events-auto px-4 py-2 border border-sky-400 text-sky-200 text-sm font-semibold cursor-pointer hover:bg-zinc-800 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(9, 11, 15, 0.92)' }}
              >
                [E] Use Elevator (Floors 1–{hud.insideBuilding.totalFloors})
              </button>
            )}

            {hud.insideBuilding.nearCounterNpc && hud.insideBuilding.counterNpc && (
              <button
                type="button"
                tabIndex={-1}
                data-counter-npc-open="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenCounterNpc();
                }}
                className="pointer-events-auto px-4 py-2 border border-amber-400 text-amber-200 text-sm font-semibold cursor-pointer hover:bg-zinc-800 whitespace-nowrap"
                style={{ backgroundColor: 'rgba(9, 11, 15, 0.92)' }}
              >
                [E] Meet {hud.insideBuilding.counterNpc.name} (Table)
              </button>
            )}

            {hud.insideBuilding.featureLabel &&
              !hud.insideBuilding.nearElevator &&
              !hud.insideBuilding.nearCounterNpc &&
              (hud.insideBuilding.interiorKind === 'shop_hotel' ||
                !hud.insideBuilding.interiorKind.startsWith('shop_')) &&
              !hud.insideBuilding.nearExit && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-interior-action="true"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTriggerBuildingInteract();
                  }}
                  className="pointer-events-auto px-4 py-2 border border-amber-400/80 text-zinc-100 text-sm font-semibold cursor-pointer hover:bg-zinc-800 whitespace-nowrap"
                  style={{ backgroundColor: 'rgba(9, 11, 15, 0.9)' }}
                >
                  [E] {hud.insideBuilding.featureLabel}
                </button>
              )}
            <button
              type="button"
              tabIndex={-1}
              data-exit-building="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onExitBuilding();
              }}
              className="pointer-events-auto px-4 py-2 border border-emerald-400/80 text-zinc-100 text-sm font-semibold cursor-pointer hover:bg-zinc-800 whitespace-nowrap"
              style={{ backgroundColor: 'rgba(9, 11, 15, 0.9)' }}
            >
              [E] Exit {hud.insideBuilding.name} to Street
            </button>
          </div>
        )}

        {!hud.insideBuilding && !hud.inVehicle && hud.nearbyBuildingDoor && (
          <button
            type="button"
            tabIndex={-1}
            data-enter-building="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onTriggerBuildingInteract();
            }}
            className="pointer-events-auto px-4 py-2 border border-sky-400/80 text-zinc-100 text-sm font-semibold cursor-pointer hover:bg-zinc-800 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(9, 11, 15, 0.9)' }}
          >
            [E] Open Door · {hud.nearbyBuildingDoor.name}
          </button>
        )}

        {hud.nearbyShop && (
          <button
            type="button"
            tabIndex={-1}
            data-shop-open="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleShop();
            }}
            className="pointer-events-auto px-4 py-2 border text-zinc-100 text-sm font-semibold cursor-pointer hover:bg-zinc-800 whitespace-nowrap"
            style={{
              backgroundColor: 'rgba(9, 11, 15, 0.9)',
              borderColor: hud.nearbyShop.accentColor,
            }}
          >
            [B] {shopOpen ? 'Close' : `Buy from ${hud.nearbyShop.ownerName}`} · {hud.nearbyShop.name}
          </button>
        )}

        {hud.nearbyVehicleName && !hud.inVehicle && !hud.insideBuilding && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTriggerInteract();
            }}
            className="pointer-events-auto px-4 py-2 border border-amber-400/80 text-zinc-100 text-sm font-semibold cursor-pointer hover:bg-zinc-800 whitespace-nowrap"
            style={{ backgroundColor: 'rgba(9, 11, 15, 0.88)' }}
          >
            [F] Enter {hud.nearbyVehicleName}
          </button>
        )}

        {hud.inVehicle && (
          <div
            className="px-4 py-2.5 border border-zinc-700/80 text-right min-w-[200px]"
            style={{ backgroundColor: 'rgba(9, 11, 15, 0.86)' }}
          >
            <div className="flex items-baseline justify-end gap-2">
              {(hud.vehicleIsHelicopter || hud.vehicleIsAirplane) && (
                <span
                  data-testid="heli-altitude"
                  className="text-xs font-mono-hud font-bold text-sky-300 mr-2 tabular-nums"
                >
                  ALT {hud.altitudeFt} FT
                </span>
              )}
              <span className="font-display text-4xl font-black text-zinc-50 font-mono-hud tabular-nums">
                {hud.speedMph}
              </span>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
                {hud.vehicleIsHelicopter || hud.vehicleIsAirplane ? 'KTS' : 'MPH'}
              </span>
            </div>
            <div className="text-xs font-semibold text-zinc-200 mt-0.5">
              {hud.vehicleName} · {hud.vehicleCategory}
            </div>
            {hud.vehicleIsHelicopter && (
              <div className="text-[10px] font-mono-hud text-sky-300/90 mt-0.5">
                Space Ascend · Shift Descend · WASD Fly
              </div>
            )}
            {hud.vehicleIsAirplane && (
              <div className="text-[10px] font-mono-hud text-sky-300/90 mt-0.5">
                W Thrust · Space Take Off/Climb · Shift Dive · A/D Bank
              </div>
            )}
            <div className="mt-1.5 flex items-center justify-end gap-2" data-testid="fuel-gauge">
              <span
                className={`text-[10px] font-mono-hud font-bold tabular-nums ${
                  lowFuel ? 'text-red-400' : hud.vehicleIsElectric ? 'text-cyan-300' : 'text-zinc-400'
                }`}
              >
                {hud.vehicleIsElectric ? 'BATTERY' : 'FUEL'} {hud.vehicleFuel}%
              </span>
              <div className="w-24 h-1.5 bg-zinc-900 overflow-hidden border border-zinc-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    lowFuel ? 'bg-red-500' : hud.vehicleIsElectric ? 'bg-cyan-400' : 'bg-orange-400'
                  }`}
                  style={{ width: `${fuelPct}%` }}
                />
              </div>
            </div>
            <div className="text-[11px] mt-1" style={{ color: hud.radioAccent }}>
              FM: {hud.radioName}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
