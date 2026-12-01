import React from 'react';
import { LogIn, LogOut, ShieldCheck, User, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { AuthModalMode } from './AuthModal';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  onStartFreeRoam: () => void;
  onStartHeist: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartFreeRoam,
  onStartHeist,
  onOpenAuth,
}) => {
  const { user, profile, isAuthReady, signOutUser } = useAuth();

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 md:p-14 overflow-y-auto"
      style={{
        background:
          'linear-gradient(90deg, rgba(9,11,15,0.86) 0%, rgba(9,11,15,0.48) 44%, rgba(9,11,15,0.08) 100%)',
      }}
    >
      {/* Top Account & Install Bar */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <PWAInstallButton compact />
        {isAuthReady && user ? (
          <div className="flex flex-wrap items-center gap-2 border border-zinc-700/90 bg-zinc-950/90 px-3 py-1.5">
            {profile?.photoUrl || user.photoURL ? (
              <img
                src={profile?.photoUrl || user.photoURL || ''}
                alt={profile?.callsign || 'Player'}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full border border-amber-400/70 object-cover"
              />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            )}
            <div className="text-left pr-1">
              <div className="text-xs font-bold text-zinc-100 leading-tight">
                {profile?.callsign || user.displayName || 'Player'}
              </div>
              <div className="text-[10px] font-mono-hud text-emerald-400 leading-tight">
                Cloud Synced
              </div>
            </div>
            <button
              type="button"
              data-testid="title-account-btn"
              onClick={() => onOpenAuth('signin')}
              className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span>Account</span>
            </button>
            <button
              type="button"
              data-testid="title-signout-btn"
              onClick={() => void signOutUser()}
              className="px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="title-signin-btn"
              onClick={() => onOpenAuth('signin')}
              className="min-h-[40px] px-3.5 sm:px-4 py-2 bg-zinc-900/95 hover:bg-zinc-800 text-zinc-100 border border-zinc-600 font-semibold text-xs sm:text-sm tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 text-amber-400" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              data-testid="title-signup-btn"
              onClick={() => onOpenAuth('signup')}
              className="min-h-[40px] px-3.5 sm:px-4 py-2 bg-amber-400/95 hover:bg-amber-300 text-zinc-950 font-bold text-xs sm:text-sm tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Sign Up</span>
            </button>
          </div>
        )}
      </div>

      <div className="max-w-lg my-auto">
        {/* Bespoke GTA VI-inspired Sunset Emblem & Title Lockup */}
        <svg
          viewBox="0 0 470 165"
          className="w-full max-w-[440px] h-auto mb-6"
          role="img"
          aria-label="Los Solis VI"
        >
          <defs>
            <linearGradient id="viSunsetGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="52%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
            <filter id="titleShadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000000" floodOpacity="0.85" />
            </filter>
          </defs>

          <g filter="url(#titleShadow)">
            <text
              x="6"
              y="62"
              fill="#f8fafc"
              stroke="#09090b"
              strokeWidth="5"
              paintOrder="stroke fill"
              fontFamily="Big Shoulders Display, Oswald, Impact, sans-serif"
              fontWeight="900"
              fontSize="66"
              letterSpacing="3"
            >
              LOS SOLIS
            </text>

            {/* Iconic GTA VI Sunset Shield & Roman Numeral VI */}
            <path
              d="M312 12 L438 12 L420 144 L375 156 L320 144 Z"
              fill="url(#viSunsetGrad)"
              stroke="#09090b"
              strokeWidth="5"
            />
            <path
              d="M324 24 L424 24 L408 134 L374 143 L332 134 Z"
              fill="none"
              stroke="#fff1f2"
              strokeWidth="2"
              opacity="0.7"
            />
            <text
              x="375"
              y="112"
              textAnchor="middle"
              fill="#ffffff"
              stroke="#09090b"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="Big Shoulders Display, Georgia, serif"
              fontWeight="900"
              fontSize="88"
            >
              VI
            </text>

            {/* Stylized Sub-band */}
            <rect x="6" y="82" width="292" height="36" fill="#f59e0b" stroke="#09090b" strokeWidth="3.5" />
            <text
              x="152"
              y="107"
              textAnchor="middle"
              fill="#09090b"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="800"
              fontSize="16"
              letterSpacing="3.8"
            >
              VINEWOOD · LEONIDA 100 KM²
            </text>
          </g>
        </svg>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartFreeRoam();
            }}
            className="px-7 py-3.5 bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-base tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            style={{ boxShadow: '0 6px 20px rgba(0,0,0,0.45)' }}
          >
            Enter World
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartHeist();
            }}
            className="px-6 py-3.5 bg-zinc-900/90 hover:bg-zinc-800 text-zinc-100 border border-zinc-600 font-semibold text-base tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            Start Heist Contract
          </button>
        </div>
      </div>

      {/* Single flat bottom control hint line */}
      <p className="text-[11px] sm:text-xs md:text-sm text-zinc-200/90 tracking-wide hud-text-stroke">
        <span className="md:hidden">
          Touch Stick Move · Drag Screen Look · Pedals Drive &amp; Fly · Tap Phone &amp; Map · Installable PWA
        </span>
        <span className="hidden md:inline">
          WASD Move or Drive · F Enter Vehicle · C Switch Jason / Lucia · V 1P View · G 100 km² Map · T Phone · Esc Pause
        </span>
      </p>
    </div>
  );
};
