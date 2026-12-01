import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { GameHud } from './components/GameHud';
import { MobileTouchControls, type TouchControlKey } from './components/MobileTouchControls';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PhoneCompanionView } from './components/PhoneCompanionView';
import { SmartphoneWidget } from './components/SmartphoneWidget';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import { useAuth } from './contexts/AuthContext';
import { usePhoneLink } from './contexts/PhoneLinkContext';
import { GameEngine } from './game/GameEngine';
import { buildHudSnapshot, createWorldSimulation } from './game/simulation';
import type { HudSnapshot, ProtagonistId } from './game/types';

export default function App() {
  const isCompanionMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('companion') === 'phone';

  if (isCompanionMode) {
    return (
      <>
        <PhoneCompanionView />
        <OfflineIndicator />
      </>
    );
  }

  return <LosSolisGameApp />;
}

function LosSolisGameApp() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [elevatorOpen, setElevatorOpen] = useState(false);
  const [counterNpcOpen, setCounterNpcOpen] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [touchControlsEnabled, setTouchControlsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0 ||
      window.innerWidth <= 900
    );
  });

  const { user, profile, syncCareerStats } = useAuth();
  const { pendingCommand, acknowledgeCommand } = usePhoneLink();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [hud, setHud] = useState<HudSnapshot>(() =>
    buildHudSnapshot(createWorldSimulation(autostart ? 'playing' : 'title', false))
  );

  const openAuthModal = useCallback((mode: AuthModalMode) => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const applyPreferredProtagonist = useCallback(
    (desired?: ProtagonistId) => {
      const target = desired ?? profile?.preferredProtagonist;
      if (target && hud.activeProtagonist !== target) {
        engineRef.current?.switchCharacter();
      }
    },
    [profile?.preferredProtagonist, hud.activeProtagonist]
  );

  const setMapVisibility = useCallback((open: boolean) => {
    setMapOpen(open);
    if (open) {
      setPhoneOpen(false);
      setShopOpen(false);
      setElevatorOpen(false);
      setCounterNpcOpen(false);
    }
  }, []);

  const handleTouchMove = useCallback((x: number, y: number, sprint = false) => {
    engineRef.current?.setTouchMove(x, y, sprint);
  }, []);

  const handleTouchControl = useCallback((ctrl: TouchControlKey, active: boolean) => {
    engineRef.current?.setTouchControl(ctrl, active);
  }, []);

  const handleTouchJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  const handleTouchFireTap = useCallback(() => {
    engineRef.current?.setTouchControl('fire', true);
  }, []);

  const handleClearTouchControls = useCallback(() => {
    engineRef.current?.clearTouchControls();
  }, []);

  useEffect(() => {
    engineRef.current?.setInputBlocked(
      mapOpen || shopOpen || authModalOpen || elevatorOpen || counterNpcOpen
    );
  }, [mapOpen, shopOpen, authModalOpen, elevatorOpen, counterNpcOpen]);

  useEffect(() => {
    if (!pendingCommand) return;
    const { cmd } = pendingCommand;
    if (cmd === 'snap_photo') {
      const shot = engineRef.current?.captureSnapshot();
      if (shot) {
        setPhotos((prev) => [shot, ...prev].slice(0, 6));
      }
      engineRef.current?.playPhoneTone('confirm');
    } else if (cmd === 'ring_phone') {
      engineRef.current?.playPhoneTone('ring');
      setPhoneOpen(true);
    } else if (cmd === 'open_maps') {
      setMapVisibility(true);
    } else if (cmd === 'toggle_mute') {
      engineRef.current?.toggleMute();
    }
    acknowledgeCommand();
  }, [pendingCommand, acknowledgeCommand, setMapVisibility]);

  useEffect(() => {
    if (shopOpen && (hud.mode !== 'playing' || !hud.nearbyShop || mapOpen)) {
      setShopOpen(false);
    }
  }, [shopOpen, hud.mode, hud.nearbyShop, mapOpen]);

  useEffect(() => {
    if ((elevatorOpen || counterNpcOpen) && (hud.mode !== 'playing' || !hud.insideBuilding || mapOpen)) {
      setElevatorOpen(false);
      setCounterNpcOpen(false);
    }
  }, [elevatorOpen, counterNpcOpen, hud.mode, hud.insideBuilding, mapOpen]);

  useEffect(() => {
    if (!user || !profile) return;
    if (hud.mode === 'paused' || hud.mode === 'gameover' || hud.mode === 'playing') {
      void syncCareerStats({
        cash: hud.cash,
        cashEarned: hud.stats.cashEarned,
        missionsCompleted: hud.stats.missionsCompleted,
        peakStars: hud.stats.peakStars,
        elapsedSeconds: hud.stats.elapsedSeconds,
      });
    }
  }, [
    user,
    profile,
    hud.mode,
    hud.cash,
    hud.stats.cashEarned,
    hud.stats.missionsCompleted,
    hud.stats.peakStars,
    Math.floor(hud.stats.elapsedSeconds / 15),
    syncCareerStats,
  ]);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new GameEngine(
      container,
      autostart,
      (snapshot) => setHud(snapshot),
      (lost) => setContextLost(lost)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [autostart]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (authModalOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setAuthModalOpen(false);
        }
        return;
      }
      if (hud.mode !== 'playing') return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isTyping) {
        if (e.code === 'Escape') {
          target.blur();
        }
        return;
      }
      if (e.code === 'KeyG') {
        e.preventDefault();
        setMapVisibility(!mapOpen);
      } else if (e.code === 'KeyB' && !mapOpen && !phoneOpen && hud.nearbyShop) {
        e.preventDefault();
        setElevatorOpen(false);
        setCounterNpcOpen(false);
        setShopOpen((prev) => {
          const next = !prev;
          engineRef.current?.playPhoneTone(next ? 'tap' : 'confirm');
          return next;
        });
      } else if (
        e.code === 'KeyE' &&
        !mapOpen &&
        !shopOpen &&
        !phoneOpen &&
        hud.insideBuilding &&
        !hud.insideBuilding.nearExit
      ) {
        if (hud.insideBuilding.nearElevator && hud.insideBuilding.totalFloors > 1) {
          e.preventDefault();
          e.stopPropagation();
          setCounterNpcOpen(false);
          setElevatorOpen((prev) => !prev);
          engineRef.current?.playPhoneTone('tap');
        } else if (hud.insideBuilding.nearCounterNpc && hud.insideBuilding.counterNpc) {
          e.preventDefault();
          e.stopPropagation();
          setElevatorOpen(false);
          setCounterNpcOpen((prev) => !prev);
          engineRef.current?.playPhoneTone('tap');
        }
      } else if (e.code === 'KeyT' && !mapOpen) {
        e.preventDefault();
        setShopOpen(false);
        setElevatorOpen(false);
        setCounterNpcOpen(false);
        setPhoneOpen((prev) => {
          const next = !prev;
          engineRef.current?.playPhoneTone(next ? 'tap' : 'confirm');
          return next;
        });
      } else if (e.code === 'Escape' && mapOpen) {
        e.preventDefault();
        e.stopPropagation();
        setMapVisibility(false);
      } else if (e.code === 'Escape' && elevatorOpen) {
        e.preventDefault();
        e.stopPropagation();
        setElevatorOpen(false);
      } else if (e.code === 'Escape' && counterNpcOpen) {
        e.preventDefault();
        e.stopPropagation();
        setCounterNpcOpen(false);
      } else if (e.code === 'Escape' && shopOpen) {
        e.preventDefault();
        e.stopPropagation();
        setShopOpen(false);
      } else if (e.code === 'Escape' && phoneOpen) {
        e.preventDefault();
        e.stopPropagation();
        setPhoneOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    authModalOpen,
    counterNpcOpen,
    elevatorOpen,
    hud.insideBuilding,
    hud.mode,
    hud.nearbyShop,
    mapOpen,
    phoneOpen,
    shopOpen,
    setMapVisibility,
  ]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-zinc-950">
      {/* Isolated WebGL canvas mount — never recreated by React HUD state updates */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-mount"
        className="absolute inset-0 w-full h-full"
      />

      {contextLost && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(9, 11, 15, 0.92)' }}
        >
          <div className="max-w-sm border border-zinc-700 bg-zinc-900 p-6 text-center">
            <h2 className="font-display text-3xl font-bold text-amber-400">WebGL Context Suspended</h2>
            <p className="text-sm text-zinc-300 mt-2">
              Graphics context was interrupted. Waiting for restoration or reload the page.
            </p>
          </div>
        </div>
      )}

      {hud.mode === 'title' && (
        <TitleScreen
          onStartFreeRoam={() => {
            engineRef.current?.startGame(false);
            if (profile?.preferredProtagonist === 'lucia') {
              engineRef.current?.switchCharacter();
            }
          }}
          onStartHeist={() => {
            engineRef.current?.startGame(true);
            if (profile?.preferredProtagonist === 'lucia') {
              engineRef.current?.switchCharacter();
            }
          }}
          onOpenAuth={openAuthModal}
        />
      )}

      {hud.mode === 'playing' && !mapOpen && (
        <GameHud
          hud={hud}
          phoneOpen={phoneOpen}
          shopOpen={shopOpen}
          elevatorOpen={elevatorOpen}
          counterNpcOpen={counterNpcOpen}
          touchControlsEnabled={touchControlsEnabled}
          accountLabel={profile?.callsign ?? (user ? user.displayName || 'Account' : null)}
          onOpenAuth={openAuthModal}
          onToggleTouchControls={() => setTouchControlsEnabled((prev) => !prev)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={() => engineRef.current?.setPaused(true)}
          onToggleCamera={() => engineRef.current?.toggleCamera()}
          onSwitchProtagonist={() => engineRef.current?.switchCharacter()}
          onOpenMap={() => setMapVisibility(true)}
          onTogglePhone={() =>
            setPhoneOpen((p) => {
              const next = !p;
              if (next) {
                setShopOpen(false);
                setElevatorOpen(false);
                setCounterNpcOpen(false);
              }
              engineRef.current?.playPhoneTone(next ? 'tap' : 'confirm');
              return next;
            })
          }
          onToggleShop={() => {
            if (!hud.nearbyShop) return;
            setPhoneOpen(false);
            setElevatorOpen(false);
            setCounterNpcOpen(false);
            setShopOpen((prev) => {
              const next = !prev;
              engineRef.current?.playPhoneTone(next ? 'tap' : 'confirm');
              return next;
            });
          }}
          onCloseShop={() => setShopOpen(false)}
          onOpenElevator={() => {
            setPhoneOpen(false);
            setShopOpen(false);
            setCounterNpcOpen(false);
            setElevatorOpen(true);
            engineRef.current?.playPhoneTone('tap');
          }}
          onCloseElevator={() => setElevatorOpen(false)}
          onSelectElevatorFloor={(target) => {
            engineRef.current?.selectElevatorFloor(target);
            setElevatorOpen(false);
          }}
          onOpenCounterNpc={() => {
            setPhoneOpen(false);
            setShopOpen(false);
            setElevatorOpen(false);
            setCounterNpcOpen(true);
            engineRef.current?.playPhoneTone('tap');
          }}
          onCloseCounterNpc={() => setCounterNpcOpen(false)}
          onInteractCounterNpc={(action) => {
            const res = engineRef.current?.interactCounterNpc(action) ?? {
              ok: false,
              message: 'Desk offline.',
            };
            if (res.openShop) {
              setCounterNpcOpen(false);
              setShopOpen(true);
            }
            return res;
          }}
          onBuyShopItem={(shopId, itemId) =>
            engineRef.current?.buyShopItem(shopId, itemId) ?? {
              ok: false,
              message: 'Counter offline.',
            }
          }
          onNextRadio={() => engineRef.current?.nextRadio()}
          onSelectWeapon={(slotIdx) => engineRef.current?.selectWeapon(slotIdx)}
          onTriggerInteract={() => engineRef.current?.triggerInteract()}
          onTriggerBuildingInteract={() => engineRef.current?.triggerBuildingInteract(false)}
          onExitBuilding={() => engineRef.current?.triggerBuildingInteract(true)}
        />
      )}

      {hud.mode === 'playing' &&
        touchControlsEnabled &&
        !mapOpen &&
        !phoneOpen &&
        !shopOpen &&
        !elevatorOpen &&
        !counterNpcOpen &&
        !authModalOpen && (
          <MobileTouchControls
            hud={hud}
            onSetTouchMove={handleTouchMove}
            onSetTouchControl={handleTouchControl}
            onJump={handleTouchJump}
            onFireTap={handleTouchFireTap}
            onInteractVehicle={() => engineRef.current?.triggerInteract()}
            onInteractBuilding={() => engineRef.current?.triggerBuildingInteract(false)}
            onOpenElevator={() => {
              setPhoneOpen(false);
              setShopOpen(false);
              setCounterNpcOpen(false);
              setElevatorOpen(true);
              engineRef.current?.playPhoneTone('tap');
            }}
            onOpenCounterNpc={() => {
              setPhoneOpen(false);
              setShopOpen(false);
              setElevatorOpen(false);
              setCounterNpcOpen(true);
              engineRef.current?.playPhoneTone('tap');
            }}
            onOpenShop={() => {
              if (!hud.nearbyShop) return;
              setPhoneOpen(false);
              setShopOpen(true);
            }}
            onSelectWeapon={(slotIdx) => engineRef.current?.selectWeapon(slotIdx)}
            onClearAll={handleClearTouchControls}
          />
        )}

      {hud.mode === 'playing' && phoneOpen && !mapOpen && (
        <SmartphoneWidget
          hud={hud}
          photos={photos}
          onClose={() => setPhoneOpen(false)}
          onOpenWorldMap={() => setMapVisibility(true)}
          onSwitchProtagonist={() => engineRef.current?.switchCharacter()}
          onCallMechanic={(kind) =>
            engineRef.current?.callMechanic(kind) ?? { ok: false, message: 'Service unavailable.' }
          }
          onBuyVehicle={(kind) =>
            engineRef.current?.buyVehicle(kind) ?? { ok: false, message: 'Dealership offline.' }
          }
          onBribePolice={() =>
            engineRef.current?.bribePolice() ?? { ok: false, message: 'Service unavailable.' }
          }
          onCall911={(service) =>
            engineRef.current?.call911(service) ?? { ok: false, message: 'Dispatch offline.' }
          }
          onCallMorsMutual={() =>
            engineRef.current?.callMorsMutual() ?? { ok: false, message: 'Insurance offline.' }
          }
          onCallCab={(loc) =>
            engineRef.current?.callCab(loc) ?? { ok: false, message: 'Cab service offline.' }
          }
          onSelectRadio={(idx) => engineRef.current?.selectRadio(idx)}
          onSetWaypoint={(loc) => {
            engineRef.current?.setWaypoint(loc.x, loc.z, loc.name);
            setPhoneOpen(false);
          }}
          onClearWaypoint={() => engineRef.current?.clearWaypoint()}
          onCapturePhoto={() => {
            const shot = engineRef.current?.captureSnapshot();
            if (shot) {
              setPhotos((prev) => [shot, ...prev].slice(0, 6));
            }
          }}
          onToggleCameraMode={() => engineRef.current?.toggleCamera()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSetHudDensity={(mode) => engineRef.current?.setHudDensity(mode)}
          onSetWeather={(weather) => engineRef.current?.setWeather(weather)}
          onSetWeatherAuto={(auto) => engineRef.current?.setWeatherAuto(auto)}
          onMarkSmsRead={() => engineRef.current?.readAllSms()}
          onPlayTone={(kind) => engineRef.current?.playPhoneTone(kind)}
          onRefreshChallenges={() => engineRef.current?.refreshDailyChallenges()}
          onOpenAuth={() => openAuthModal('signin')}
        />
      )}

      {hud.mode === 'playing' && mapOpen && (
        <WorldMapModal
          hud={hud}
          onClose={() => setMapVisibility(false)}
          onSetWaypoint={(loc) => {
            engineRef.current?.setWaypoint(loc.x, loc.z, loc.name);
            setMapVisibility(false);
          }}
          onClearWaypoint={() => engineRef.current?.clearWaypoint()}
          onFastTravel={(loc) => {
            engineRef.current?.fastTravel(loc.x, loc.z, loc.name);
            setMapVisibility(false);
          }}
        />
      )}

      <StatusModal
        hud={hud}
        onResume={() => engineRef.current?.setPaused(false)}
        onRestart={() => {
          setMapVisibility(false);
          setPhoneOpen(false);
          setShopOpen(false);
          engineRef.current?.startGame(false);
        }}
        onReturnTitle={() => {
          setMapVisibility(false);
          setPhoneOpen(false);
          setShopOpen(false);
          engineRef.current?.returnToTitle();
        }}
        onOpenAuth={openAuthModal}
      />

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onProtagonistSaved={(hero) => {
          if (hud.mode === 'playing') {
            applyPreferredProtagonist(hero);
          }
        }}
      />

      <OfflineIndicator />
    </main>
  );
}
