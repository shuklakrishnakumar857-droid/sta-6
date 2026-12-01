import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Car,
  Crosshair,
  DoorOpen,
  Flame,
  LogOut,
  MessageSquare,
  ShoppingBag,
} from 'lucide-react';
import { WEAPON_ORDER } from '../game/constants';
import type { HudSnapshot } from '../game/types';

export type TouchControlKey =
  | 'forward'
  | 'backward'
  | 'left'
  | 'right'
  | 'sprint'
  | 'handbrake'
  | 'fire';

interface MobileTouchControlsProps {
  hud: HudSnapshot;
  onSetTouchMove: (x: number, y: number, sprint?: boolean) => void;
  onSetTouchControl: (control: TouchControlKey, active: boolean) => void;
  onJump: () => void;
  onFireTap: () => void;
  onInteractVehicle: () => void;
  onInteractBuilding: () => void;
  onOpenElevator: () => void;
  onOpenCounterNpc: () => void;
  onOpenShop: () => void;
  onSelectWeapon: (slotIdx: number) => void;
  onClearAll: () => void;
}

interface TouchHoldButtonProps {
  label: string;
  controlKey: TouchControlKey;
  onSetTouchControl: (control: TouchControlKey, active: boolean) => void;
  className?: string;
  children: React.ReactNode;
}

const TouchHoldButton: React.FC<TouchHoldButtonProps> = ({
  label,
  controlKey,
  onSetTouchControl,
  className = '',
  children,
}) => {
  const activePointerRef = useRef<number | null>(null);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    return () => {
      if (activePointerRef.current !== null) {
        activePointerRef.current = null;
        onSetTouchControl(controlKey, false);
      }
    };
  }, [controlKey, onSetTouchControl]);

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerRef.current === e.pointerId) {
      activePointerRef.current = null;
      setPressed(false);
      onSetTouchControl(controlKey, false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
  };

  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      data-touch-control={controlKey}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (activePointerRef.current === null) {
          activePointerRef.current = e.pointerId;
          setPressed(true);
          onSetTouchControl(controlKey, true);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore pointer capture restriction
          }
        }
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={() => {
        if (activePointerRef.current !== null) {
          activePointerRef.current = null;
          setPressed(false);
          onSetTouchControl(controlKey, false);
        }
      }}
      className={`touch-none select-none flex flex-col items-center justify-center transition-transform ${
        pressed ? 'scale-95 brightness-125' : ''
      } ${className}`}
    >
      {children}
    </button>
  );
};

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  hud,
  onSetTouchMove,
  onSetTouchControl,
  onJump,
  onFireTap,
  onInteractVehicle,
  onInteractBuilding,
  onOpenElevator,
  onOpenCounterNpc,
  onOpenShop,
  onSelectWeapon,
  onClearAll,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; sprinting: boolean }>({
    x: 0,
    y: 0,
    sprinting: false,
  });

  // Reset held inputs whenever switching between on-foot and vehicle modes
  useEffect(() => {
    stickPointerRef.current = null;
    setKnob({ x: 0, y: 0, sprinting: false });
    onClearAll();
  }, [hud.inVehicle, hud.vehicleIsHelicopter, hud.vehicleIsAirplane, onClearAll]);

  useEffect(() => {
    return () => {
      onClearAll();
    };
  }, [onClearAll]);

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.38;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 1 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 1 ? Math.sin(angle) * clampedDist : 0;
    const nx = maxR > 0 ? kx / maxR : 0;
    const ny = maxR > 0 ? ky / maxR : 0;
    const sprinting = dist > maxR * 0.82 && ny < -0.2;
    setKnob({ x: kx, y: ky, sprinting });
    onSetTouchMove(nx, ny, sprinting);
  };

  const resetStick = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e && stickPointerRef.current !== e.pointerId) return;
    stickPointerRef.current = null;
    setKnob({ x: 0, y: 0, sprinting: false });
    onSetTouchMove(0, 0, false);
    if (e) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore capture release error
      }
    }
  };

  const isAircraft = hud.inVehicle && (hud.vehicleIsHelicopter || hud.vehicleIsAirplane);
  const isGroundVehicle = hud.inVehicle && !isAircraft;

  const cycleWeapon = () => {
    const idx = WEAPON_ORDER.indexOf(hud.weaponId);
    onSelectWeapon((idx + 1) % WEAPON_ORDER.length);
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none px-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-end justify-between gap-2 select-none"
      data-testid="mobile-touch-controls"
    >
      {/* LEFT THUMB ZONE: Ground Vehicle Steer Pads OR Virtual Analog Stick */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        {isGroundVehicle ? (
          <div className="flex items-center gap-2.5">
            <TouchHoldButton
              label="Steer Left"
              controlKey="left"
              onSetTouchControl={onSetTouchControl}
              className="w-[62px] h-[58px] rounded-xl border border-zinc-500/80 bg-zinc-950/90 text-zinc-100 active:bg-amber-400 active:text-zinc-950 shadow-lg"
            >
              <ArrowLeft className="w-6 h-6" />
              <span className="text-[9px] font-mono-hud font-bold mt-0.5">LEFT</span>
            </TouchHoldButton>

            <TouchHoldButton
              label="Steer Right"
              controlKey="right"
              onSetTouchControl={onSetTouchControl}
              className="w-[62px] h-[58px] rounded-xl border border-zinc-500/80 bg-zinc-950/90 text-zinc-100 active:bg-amber-400 active:text-zinc-950 shadow-lg"
            >
              <ArrowRight className="w-6 h-6" />
              <span className="text-[9px] font-mono-hud font-bold mt-0.5">RIGHT</span>
            </TouchHoldButton>
          </div>
        ) : (
          <div
            ref={stickRef}
            data-testid="virtual-thumbstick"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (stickPointerRef.current === null) {
                stickPointerRef.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore capture restriction
                }
                updateStickFromPointer(e.clientX, e.clientY);
              }
            }}
            onPointerMove={(e) => {
              if (stickPointerRef.current === e.pointerId) {
                e.preventDefault();
                updateStickFromPointer(e.clientX, e.clientY);
              }
            }}
            onPointerUp={resetStick}
            onPointerCancel={resetStick}
            className={`relative w-[116px] h-[116px] rounded-full touch-none border-2 flex items-center justify-center shadow-xl ${
              knob.sprinting
                ? 'border-amber-400 bg-zinc-950/88'
                : 'border-white/30 bg-zinc-950/78'
            }`}
          >
            <div className="absolute inset-3 rounded-full border border-white/10 pointer-events-none" />
            <div
              className={`w-12 h-12 rounded-full border shadow-lg pointer-events-none transition-colors ${
                knob.sprinting
                  ? 'bg-amber-400 border-amber-200'
                  : 'bg-zinc-100/85 border-zinc-900'
              }`}
              style={{
                transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
              }}
            />
            <span className="absolute bottom-1.5 text-[9px] font-mono-hud font-bold tracking-wider text-zinc-400 pointer-events-none">
              {isAircraft ? 'FLY' : knob.sprinting ? 'SPRINT' : 'MOVE'}
            </span>
          </div>
        )}
      </div>

      {/* RIGHT THUMB ZONE: Context-aware Pedals / Flight / Action Buttons */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        {/* Contextual Nearby Prompts Row */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {hud.nearbyShop && (
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenShop();
              }}
              className="min-h-[44px] px-3 rounded-xl border border-amber-400 bg-zinc-950/85 text-amber-300 text-xs font-bold flex items-center gap-1.5 shadow-lg active:scale-95"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Shop</span>
            </button>
          )}

          {!hud.inVehicle && hud.nearbyBuildingDoor && !hud.insideBuilding && (
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onInteractBuilding();
              }}
              className="min-h-[44px] px-3 rounded-xl border border-sky-400 bg-zinc-950/85 text-sky-300 text-xs font-bold flex items-center gap-1.5 shadow-lg active:scale-95"
            >
              <DoorOpen className="w-4 h-4" />
              <span>Enter</span>
            </button>
          )}

          {hud.insideBuilding && hud.insideBuilding.nearElevator && hud.insideBuilding.totalFloors > 1 && (
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenElevator();
              }}
              className="min-h-[44px] px-3 rounded-xl border border-sky-400 bg-zinc-950/92 text-sky-300 text-xs font-bold flex items-center gap-1.5 shadow-lg active:scale-95"
            >
              <ArrowUpDown className="w-4 h-4" />
              <span>Elevator</span>
            </button>
          )}

          {hud.insideBuilding && hud.insideBuilding.nearCounterNpc && hud.insideBuilding.counterNpc && (
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenCounterNpc();
              }}
              className="min-h-[44px] px-3 rounded-xl border border-amber-400 bg-zinc-950/92 text-amber-300 text-xs font-bold flex items-center gap-1.5 shadow-lg active:scale-95"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Counter</span>
            </button>
          )}

          {hud.insideBuilding && (
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onInteractBuilding();
              }}
              className="min-h-[44px] px-3 rounded-xl border border-emerald-400 bg-zinc-950/90 text-emerald-300 text-xs font-bold flex items-center gap-1.5 shadow-lg active:scale-95"
            >
              <LogOut className="w-4 h-4" />
              <span>{hud.insideBuilding.nearExit ? 'Exit' : 'Use'}</span>
            </button>
          )}

          {(hud.inVehicle || (!hud.insideBuilding && hud.nearbyVehicleName)) && (
            <button
              type="button"
              tabIndex={-1}
              data-touch-vehicle="true"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onInteractVehicle();
              }}
              className="min-h-[44px] px-3 rounded-xl border border-amber-400 bg-zinc-950/85 text-amber-300 text-xs font-bold flex items-center gap-1.5 shadow-lg active:scale-95"
            >
              <Car className="w-4 h-4" />
              <span>{hud.inVehicle ? 'Exit' : 'Drive'}</span>
            </button>
          )}
        </div>

        {isGroundVehicle ? (
          <div className="flex items-end gap-2">
            <div className="flex flex-col gap-2">
              <TouchHoldButton
                label="Nitro Boost"
                controlKey="sprint"
                onSetTouchControl={onSetTouchControl}
                className="w-12 h-11 rounded-xl border border-cyan-400/80 bg-zinc-950/80 text-cyan-300 shadow-lg"
              >
                <Flame className="w-4 h-4" />
                <span className="text-[8px] font-mono-hud font-bold">BOOST</span>
              </TouchHoldButton>
              <TouchHoldButton
                label="Handbrake Drift"
                controlKey="handbrake"
                onSetTouchControl={onSetTouchControl}
                className="w-12 h-11 rounded-xl border border-rose-400/80 bg-zinc-950/80 text-rose-300 shadow-lg"
              >
                <span className="text-[9px] font-mono-hud font-bold">DRIFT</span>
              </TouchHoldButton>
            </div>

            <TouchHoldButton
              label="Brake / Reverse"
              controlKey="backward"
              onSetTouchControl={onSetTouchControl}
              className="w-[54px] h-[64px] rounded-xl border border-red-400/80 bg-red-950/75 text-red-200 shadow-lg"
            >
              <ArrowDown className="w-5 h-5" />
              <span className="text-[9px] font-mono-hud font-bold mt-0.5">REV</span>
            </TouchHoldButton>

            <TouchHoldButton
              label="Accelerate Gas"
              controlKey="forward"
              onSetTouchControl={onSetTouchControl}
              className="w-[62px] h-[78px] rounded-xl border-2 border-emerald-400 bg-emerald-950/80 text-emerald-200 shadow-lg"
            >
              <ArrowUp className="w-6 h-6" />
              <span className="text-[10px] font-mono-hud font-bold mt-0.5">GAS</span>
            </TouchHoldButton>
          </div>
        ) : isAircraft ? (
          <div className="flex items-end gap-2">
            <TouchHoldButton
              label="Descend"
              controlKey="sprint"
              onSetTouchControl={onSetTouchControl}
              className="w-[56px] h-[56px] rounded-xl border border-amber-400/80 bg-zinc-950/80 text-amber-300 shadow-lg"
            >
              <ArrowDown className="w-5 h-5" />
              <span className="text-[8px] font-mono-hud font-bold">DOWN</span>
            </TouchHoldButton>

            {hud.vehicleIsAirplane && (
              <TouchHoldButton
                label="Thrust"
                controlKey="forward"
                onSetTouchControl={onSetTouchControl}
                className="w-[56px] h-[56px] rounded-xl border border-sky-400/80 bg-sky-950/80 text-sky-200 shadow-lg"
              >
                <Flame className="w-5 h-5" />
                <span className="text-[8px] font-mono-hud font-bold">THRUST</span>
              </TouchHoldButton>
            )}

            <TouchHoldButton
              label="Ascend"
              controlKey="handbrake"
              onSetTouchControl={onSetTouchControl}
              className="w-[62px] h-[72px] rounded-xl border-2 border-emerald-400 bg-emerald-950/80 text-emerald-200 shadow-lg"
            >
              <ArrowUp className="w-6 h-6" />
              <span className="text-[9px] font-mono-hud font-bold mt-0.5">CLIMB</span>
            </TouchHoldButton>
          </div>
        ) : (
          <div className="flex items-end gap-2.5">
            <div className="flex flex-col gap-2">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Next Weapon"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  cycleWeapon();
                }}
                className="w-12 h-11 rounded-xl border border-zinc-500/80 bg-zinc-950/80 text-zinc-200 flex flex-col items-center justify-center shadow-lg active:scale-95"
              >
                <span className="text-[9px] font-mono-hud font-bold text-amber-300">WEAP</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Jump"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onJump();
                }}
                className="w-12 h-12 rounded-full border border-sky-400/80 bg-zinc-950/80 text-sky-200 text-[10px] font-mono-hud font-bold flex items-center justify-center shadow-lg active:scale-95"
              >
                JUMP
              </button>
            </div>

            <TouchHoldButton
              label="Fire Weapon"
              controlKey="fire"
              onSetTouchControl={(ctrl, active) => {
                if (active) onFireTap();
                onSetTouchControl(ctrl, active);
              }}
              className="w-[68px] h-[68px] rounded-full border-2 border-amber-400 bg-amber-500/35 text-amber-200 shadow-xl"
            >
              <Crosshair className="w-7 h-7" />
              <span className="text-[9px] font-mono-hud font-bold">FIRE</span>
            </TouchHoldButton>
          </div>
        )}
      </div>
    </div>
  );
};
