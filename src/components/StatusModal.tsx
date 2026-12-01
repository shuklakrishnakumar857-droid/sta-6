import React from 'react';
import { LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { HudSnapshot } from '../game/types';
import type { AuthModalMode } from './AuthModal';
import { PWAInstallButton } from './PWAInstallButton';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
  onOpenAuth,
}) => {
  const { user, profile } = useAuth();

  if (hud.mode !== 'paused' && hud.mode !== 'gameover') return null;

  const isPaused = hud.mode === 'paused';
  const isKingpin = hud.outcome === 'kingpin';
  const heading = isPaused ? 'PAUSED' : isKingpin ? 'KINGPIN OF LOS SOLIS' : 'WASTED';
  const subtitle = isPaused
    ? 'Simulation suspended. Adjust audio, manage your account, or resume patrolling the streets.'
    : isKingpin
      ? 'All three heist contracts cleared. Los Solis belongs to your crew.'
      : 'Discharged from Pillbox Hill Medical Center. Ready to hit the streets again.';

  const mins = Math.floor(hud.stats.elapsedSeconds / 60);
  const secs = Math.round(hud.stats.elapsedSeconds % 60);
  const timeFormatted = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6"
      style={{ backgroundColor: 'rgba(9, 11, 15, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
    >
      <div
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto border border-zinc-700 p-5 sm:p-7 animate-hud-modal"
        style={{ backgroundColor: '#111318', boxShadow: '0 24px 60px rgba(0,0,0,0.65)' }}
      >
        <h2
          id="modal-heading"
          className={`font-display text-5xl font-black tracking-wide ${
            isPaused ? 'text-zinc-100' : isKingpin ? 'text-amber-400' : 'text-red-500'
          }`}
        >
          {heading}
        </h2>
        <p className="text-sm text-zinc-300 mt-2 leading-relaxed">{subtitle}</p>

        {/* Mastery / Progress Metrics */}
        <div className="grid grid-cols-2 gap-3 mt-6">
          <div className="p-3 border border-zinc-800 bg-zinc-950/70">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">Cash Earned</div>
            <div className="text-xl font-bold text-emerald-400 font-mono-hud mt-0.5">
              ${hud.stats.cashEarned.toLocaleString()}
            </div>
          </div>
          <div className="p-3 border border-zinc-800 bg-zinc-950/70">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">Peak Wanted</div>
            <div className="text-xl font-bold text-zinc-100 font-mono-hud mt-0.5">
              {hud.stats.peakStars} / 5 Stars
            </div>
          </div>
          <div className="p-3 border border-zinc-800 bg-zinc-950/70">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">Contracts</div>
            <div className="text-xl font-bold text-amber-400 font-mono-hud mt-0.5">
              {hud.stats.missionsCompleted} / {hud.totalMissions}
            </div>
          </div>
          <div className="p-3 border border-zinc-800 bg-zinc-950/70">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400">Session Time</div>
            <div className="text-xl font-bold text-zinc-100 font-mono-hud mt-0.5">
              {timeFormatted}
            </div>
          </div>
        </div>

        {/* Cloud Account Strip */}
        <div className="mt-4 p-3 border border-zinc-800 bg-zinc-950/80 flex items-center justify-between gap-3">
          {user ? (
            <>
              <div className="min-w-0">
                <div className="text-[11px] font-mono-hud uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Cloud Profile Synced</span>
                </div>
                <div className="text-sm font-bold text-zinc-100 truncate">
                  {profile?.callsign || user.displayName || user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 text-xs font-semibold cursor-pointer shrink-0"
              >
                Account
              </button>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-200">Guest Session</div>
                <div className="text-[11px] text-zinc-400">
                  Sign in or sign up to save career progress.
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signin')}
                  className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <LogIn className="w-3 h-3 text-amber-400" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="px-2.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>Sign Up</span>
                </button>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-6">
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm tracking-wide cursor-pointer whitespace-nowrap"
            >
              Resume Game
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm tracking-wide cursor-pointer whitespace-nowrap"
            >
              {isKingpin ? 'Play Again' : 'Respawn & Try Again'}
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              onClick={onRestart}
              className="px-5 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 font-semibold text-sm cursor-pointer whitespace-nowrap"
            >
              Restart
            </button>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="px-5 py-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 font-medium text-sm cursor-pointer whitespace-nowrap"
          >
            Back to Title
          </button>

          <PWAInstallButton compact />
        </div>
      </div>
    </div>
  );
};
