import React, { useEffect, useState } from 'react';
import { LogIn, LogOut, ShieldCheck, UserCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PROFILE_CONSTRAINTS, validateCallsignInput } from '../firebase';
import type { ProtagonistId } from '../game/types';

export type AuthModalMode = 'signin' | 'signup';

interface AuthModalProps {
  open: boolean;
  initialMode: AuthModalMode;
  onClose: () => void;
  onProtagonistSaved?: (protagonist: ProtagonistId) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode,
  onClose,
  onProtagonistSaved,
}) => {
  const {
    user,
    profile,
    authBusy,
    authError,
    clearAuthError,
    signInWithGoogle,
    signUpWithGoogle,
    updateAccountProfile,
    signOutUser,
  } = useAuth();

  const [tab, setTab] = useState<AuthModalMode>(initialMode);
  const [callsign, setCallsign] = useState('Solis Runner');
  const [protagonist, setProtagonist] = useState<ProtagonistId>('jason');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialMode);
      setSaveFeedback(null);
      clearAuthError();
      if (profile) {
        setCallsign(profile.callsign);
        setProtagonist(profile.preferredProtagonist);
      }
    }
  }, [open, initialMode, profile, clearAuthError]);

  if (!open) return null;

  const callsignValidation = validateCallsignInput(callsign);

  const handleGoogleSignIn = async () => {
    setSaveFeedback(null);
    const ok = await signInWithGoogle();
    if (ok) {
      onClose();
    }
  };

  const handleGoogleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveFeedback(null);
    const ok = await signUpWithGoogle(callsign, protagonist);
    if (ok) {
      onProtagonistSaved?.(protagonist);
      onClose();
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveFeedback(null);
    const ok = await updateAccountProfile(callsign, protagonist);
    if (ok) {
      onProtagonistSaved?.(protagonist);
      setSaveFeedback('Cloud profile updated.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      style={{ backgroundColor: 'rgba(9, 11, 15, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      data-testid="auth-modal"
    >
      <div
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto border border-zinc-700 p-5 sm:p-7 relative text-zinc-100 animate-hud-modal"
        style={{ backgroundColor: '#111318', boxShadow: '0 24px 64px rgba(0,0,0,0.75)' }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account dialog"
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {user ? (
          <div>
            <div className="flex items-center gap-3 pr-10">
              {profile?.photoUrl || user.photoURL ? (
                <img
                  src={profile?.photoUrl || user.photoURL || ''}
                  alt={profile?.callsign || 'Player Avatar'}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full border border-amber-400/70 object-cover shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full border border-amber-400/70 bg-zinc-900 flex items-center justify-center text-amber-400 shrink-0">
                  <UserCheck className="w-6 h-6" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-mono-hud uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Los Solis Cloud Account</span>
                </div>
                <h2
                  id="auth-modal-heading"
                  className="font-display text-3xl font-black tracking-wide text-zinc-100 truncate"
                >
                  {profile?.callsign || user.displayName || 'Player'}
                </h2>
                <p className="text-xs text-zinc-400 truncate">{user.email}</p>
              </div>
            </div>

            {profile && (
              <div className="grid grid-cols-2 gap-2.5 mt-5">
                <div className="p-2.5 border border-zinc-800 bg-zinc-950/80">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                    Career Cash Earned
                  </div>
                  <div className="text-base font-bold text-emerald-400 font-mono-hud mt-0.5">
                    ${profile.totalCashEarned.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 border border-zinc-800 bg-zinc-950/80">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                    Contracts Cleared
                  </div>
                  <div className="text-base font-bold text-amber-400 font-mono-hud mt-0.5">
                    {profile.missionsCompleted}
                  </div>
                </div>
                <div className="p-2.5 border border-zinc-800 bg-zinc-950/80">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                    Peak Cash Balance
                  </div>
                  <div className="text-base font-bold text-zinc-100 font-mono-hud mt-0.5">
                    ${profile.highestCash.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 border border-zinc-800 bg-zinc-950/80">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                    Peak Wanted
                  </div>
                  <div className="text-base font-bold text-zinc-100 font-mono-hud mt-0.5">
                    {profile.peakWantedStars} / 5 Stars
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleProfileSave} className="mt-5 space-y-3.5">
              <div>
                <label
                  htmlFor="account-callsign"
                  className="block text-xs uppercase tracking-wider text-zinc-300 font-semibold mb-1"
                >
                  Street Callsign
                </label>
                <input
                  id="account-callsign"
                  type="text"
                  maxLength={PROFILE_CONSTRAINTS.CALLSIGN_MAX}
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 text-zinc-100 text-sm focus:outline-none focus:border-amber-400"
                  placeholder="Enter callsign (2-24 chars)"
                />
                {callsignValidation && (
                  <p className="text-[11px] text-amber-300 mt-1">{callsignValidation}</p>
                )}
              </div>

              <div>
                <span className="block text-xs uppercase tracking-wider text-zinc-300 font-semibold mb-1.5">
                  Default Protagonist
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['jason', 'lucia'] as const).map((hero) => (
                    <button
                      key={hero}
                      type="button"
                      onClick={() => setProtagonist(hero)}
                      className={`py-2 px-3 text-xs font-mono-hud font-bold uppercase border cursor-pointer transition-colors ${
                        protagonist === hero
                          ? hero === 'lucia'
                            ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                            : 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-zinc-950 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {hero}
                    </button>
                  ))}
                </div>
              </div>

              {authError && (
                <div className="p-2.5 border border-red-500/60 bg-red-950/40 text-xs text-red-200">
                  {authError}
                </div>
              )}
              {saveFeedback && (
                <div className="p-2.5 border border-emerald-500/60 bg-emerald-950/40 text-xs text-emerald-200">
                  {saveFeedback}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="submit"
                  disabled={authBusy || Boolean(callsignValidation)}
                  className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-zinc-950 font-bold text-sm cursor-pointer"
                >
                  {authBusy ? 'Saving...' : 'Save Profile'}
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signOutUser()}
                  className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div>
            <h2
              id="auth-modal-heading"
              className="font-display text-4xl font-black tracking-wide text-amber-400"
            >
              {tab === 'signin' ? 'SIGN IN' : 'SIGN UP'}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Sync your Los Solis VI callsign, preferred protagonist, and career stats to the cloud.
            </p>

            {/* Mode Switch Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-950 border border-zinc-800 mt-4">
              <button
                type="button"
                data-testid="auth-tab-signin"
                onClick={() => {
                  clearAuthError();
                  setTab('signin');
                }}
                className={`py-2 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  tab === 'signin'
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-zinc-300 hover:bg-zinc-900'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                data-testid="auth-tab-signup"
                onClick={() => {
                  clearAuthError();
                  setTab('signup');
                }}
                className={`py-2 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  tab === 'signup'
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-zinc-300 hover:bg-zinc-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Sign Up</span>
              </button>
            </div>

            {authError && (
              <div className="mt-4 p-2.5 border border-red-500/60 bg-red-950/40 text-xs text-red-200">
                {authError}
              </div>
            )}

            {tab === 'signin' ? (
              <div className="mt-5 space-y-4">
                <div className="p-3.5 border border-zinc-800 bg-zinc-950/75 text-xs text-zinc-300 leading-relaxed">
                  Use your verified Google account to sign in and restore your saved Los Solis VI profile and progression.
                </div>

                <button
                  type="button"
                  data-testid="google-signin-submit"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-zinc-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{authBusy ? 'Connecting to Google...' : 'Sign In with Google'}</span>
                </button>

                <p className="text-center text-xs text-zinc-400">
                  First time in Los Solis VI?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthError();
                      setTab('signup');
                    }}
                    className="text-amber-400 hover:text-amber-300 font-semibold underline cursor-pointer"
                  >
                    Create a new account
                  </button>
                </p>
              </div>
            ) : (
              <form onSubmit={handleGoogleSignUp} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="signup-callsign"
                    className="block text-xs uppercase tracking-wider text-zinc-300 font-semibold mb-1"
                  >
                    Choose Street Callsign
                  </label>
                  <input
                    id="signup-callsign"
                    type="text"
                    maxLength={PROFILE_CONSTRAINTS.CALLSIGN_MAX}
                    value={callsign}
                    onChange={(e) => setCallsign(e.target.value)}
                    className="w-full px-3 py-2 bg-zinc-950 border border-zinc-700 text-zinc-100 text-sm focus:outline-none focus:border-amber-400"
                    placeholder="e.g. ViceAce_88"
                    required
                  />
                  {callsignValidation && (
                    <p className="text-[11px] text-amber-300 mt-1">{callsignValidation}</p>
                  )}
                </div>

                <div>
                  <span className="block text-xs uppercase tracking-wider text-zinc-300 font-semibold mb-1.5">
                    Starting Protagonist
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(['jason', 'lucia'] as const).map((hero) => (
                      <button
                        key={hero}
                        type="button"
                        onClick={() => setProtagonist(hero)}
                        className={`py-2 px-3 text-xs font-mono-hud font-bold uppercase border cursor-pointer transition-colors ${
                          protagonist === hero
                            ? hero === 'lucia'
                              ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                              : 'bg-amber-400/20 border-amber-400 text-amber-200'
                            : 'bg-zinc-950 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {hero}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="google-signup-submit"
                  disabled={authBusy || Boolean(callsignValidation)}
                  className="w-full py-3 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-zinc-950 font-bold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{authBusy ? 'Creating Account...' : 'Sign Up with Google'}</span>
                </button>

                <p className="text-center text-xs text-zinc-400">
                  Already have a cloud profile?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthError();
                      setTab('signin');
                    }}
                    className="text-amber-400 hover:text-amber-300 font-semibold underline cursor-pointer"
                  >
                    Sign In instead
                  </button>
                </p>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
