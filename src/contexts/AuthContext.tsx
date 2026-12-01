import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  clampMetric,
  db,
  GOOGLE_APP_SCOPES,
  googlePermissionsProvider,
  googleProvider,
  handleFirestoreError,
  OperationType,
  PROFILE_CONSTRAINTS,
  sanitizeCallsign,
  validateCallsignInput,
} from '../firebase';
import type { ProtagonistId } from '../game/types';

export interface PlayerProfile {
  uid: string;
  email: string;
  displayName: string;
  callsign: string;
  preferredProtagonist: ProtagonistId;
  photoUrl: string;
  totalCashEarned: number;
  highestCash: number;
  missionsCompleted: number;
  peakWantedStars: number;
  totalPlaySeconds: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CareerSyncInput {
  cash: number;
  cashEarned: number;
  missionsCompleted: number;
  peakStars: number;
  elapsedSeconds: number;
}

interface AuthContextValue {
  user: User | null;
  profile: PlayerProfile | null;
  isAuthReady: boolean;
  authBusy: boolean;
  authError: string | null;
  googleAccessToken: string | null;
  grantedGoogleScopes: string[];
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  requestGoogleAppPermissions: () => Promise<string | null>;
  clearGoogleAccessToken: () => void;
  signUpWithGoogle: (
    callsign: string,
    preferredProtagonist: ProtagonistId
  ) => Promise<boolean>;
  updateAccountProfile: (
    callsign: string,
    preferredProtagonist: ProtagonistId
  ) => Promise<boolean>;
  syncCareerStats: (stats: CareerSyncInput) => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthPopupError(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: unknown }).code ?? '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Sign-in window was closed before completing Google authentication.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while contacting Google Auth. Check your connection and retry.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not authorized in Firebase Authentication settings.';
    }
  }
  return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
}

function buildDisplayName(user: User): string {
  const raw = (user.displayName || user.email?.split('@')[0] || 'Los Solis Player').trim();
  return (raw.length > 0 ? raw : 'Los Solis Player').slice(0, PROFILE_CONSTRAINTS.DISPLAY_NAME_MAX);
}

function buildPhotoUrl(user: User): string {
  const raw = (user.photoURL || '').trim();
  return raw.slice(0, PROFILE_CONSTRAINTS.PHOTO_URL_MAX);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [grantedGoogleScopes, setGrantedGoogleScopes] = useState<string[]>([]);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const profileRef = useRef<PlayerProfile | null>(null);
  const lastSyncedPlayRef = useRef<number>(0);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setGoogleAccessToken(null);
        setGrantedGoogleScopes([]);
        lastSyncedPlayRef.current = 0;
      }
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady || !user) {
      setProfile(null);
      return;
    }

    const userPath = `users/${user.uid}`;
    const docRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(
      docRef,
      (snapshot) => {
        if (snapshot.exists()) {
          setProfile(snapshot.data() as PlayerProfile);
        } else {
          setProfile(null);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, userPath);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, user]);

  if (fatalError) {
    throw fatalError;
  }

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const ensureOrCreateProfile = useCallback(
    async (
      authedUser: User,
      preferredCallsign?: string,
      preferredProtagonist: ProtagonistId = 'jason',
      updateIfExists = false
    ) => {
      if (!authedUser.email || !authedUser.emailVerified) {
        throw new Error('A verified Google email address is required to save your cloud profile.');
      }
      const userPath = `users/${authedUser.uid}`;
      const docRef = doc(db, 'users', authedUser.uid);

      let existingSnap;
      try {
        existingSnap = await getDoc(docRef);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, userPath);
      }

      const displayName = buildDisplayName(authedUser);
      const photoUrl = buildPhotoUrl(authedUser);
      const defaultCallsign = sanitizeCallsign(
        preferredCallsign || displayName.split(' ')[0] || 'Solis Runner'
      );

      if (!existingSnap.exists()) {
        const newDoc = {
          uid: authedUser.uid,
          email: authedUser.email.slice(0, PROFILE_CONSTRAINTS.EMAIL_MAX),
          displayName,
          callsign: defaultCallsign,
          preferredProtagonist,
          photoUrl,
          totalCashEarned: 0,
          highestCash: 0,
          missionsCompleted: 0,
          peakWantedStars: 0,
          totalPlaySeconds: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(docRef, newDoc);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, userPath);
        }
      } else if (updateIfExists) {
        try {
          await updateDoc(docRef, {
            callsign: defaultCallsign,
            preferredProtagonist,
            displayName,
            photoUrl,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        }
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (cred?.accessToken) {
        setGoogleAccessToken(cred.accessToken);
      }
      await ensureOrCreateProfile(result.user, undefined, 'jason', false);
      return true;
    } catch (error) {
      setAuthError(formatAuthPopupError(error));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [ensureOrCreateProfile]);

  const requestGoogleAppPermissions = useCallback(async (): Promise<string | null> => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const result = await signInWithPopup(auth, googlePermissionsProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const token = cred?.accessToken ?? null;
      if (!token) {
        setAuthError('Google permission window completed without an access token.');
        return null;
      }
      setGoogleAccessToken(token);
      setGrantedGoogleScopes([...GOOGLE_APP_SCOPES]);
      await ensureOrCreateProfile(result.user, undefined, 'jason', false);
      return token;
    } catch (error) {
      setAuthError(formatAuthPopupError(error));
      return null;
    } finally {
      setAuthBusy(false);
    }
  }, [ensureOrCreateProfile]);

  const clearGoogleAccessToken = useCallback(() => {
    setGoogleAccessToken(null);
    setGrantedGoogleScopes([]);
  }, []);

  const signUpWithGoogle = useCallback(
    async (callsign: string, preferredProtagonist: ProtagonistId): Promise<boolean> => {
      const callsignIssue = validateCallsignInput(callsign);
      if (callsignIssue) {
        setAuthError(callsignIssue);
        return false;
      }
      setAuthError(null);
      setAuthBusy(true);
      try {
        const result = await signInWithPopup(auth, googleProvider);
        await ensureOrCreateProfile(result.user, callsign.trim(), preferredProtagonist, true);
        return true;
      } catch (error) {
        setAuthError(formatAuthPopupError(error));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureOrCreateProfile]
  );

  const updateAccountProfile = useCallback(
    async (callsign: string, preferredProtagonist: ProtagonistId): Promise<boolean> => {
      if (!user) {
        setAuthError('Please sign in first.');
        return false;
      }
      const callsignIssue = validateCallsignInput(callsign);
      if (callsignIssue) {
        setAuthError(callsignIssue);
        return false;
      }
      setAuthError(null);
      setAuthBusy(true);
      const userPath = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          callsign: sanitizeCallsign(callsign),
          preferredProtagonist,
          displayName: buildDisplayName(user),
          photoUrl: buildPhotoUrl(user),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        } catch (wrapped) {
          setAuthError(wrapped instanceof Error ? wrapped.message : 'Failed to update profile.');
        }
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [user]
  );

  const syncCareerStats = useCallback(
    async (stats: CareerSyncInput): Promise<void> => {
      const currentUser = auth.currentUser;
      const currentProfile = profileRef.current;
      if (!currentUser || !currentUser.emailVerified || !currentProfile) return;

      const deltaSeconds = Math.max(0, Math.round(stats.elapsedSeconds) - lastSyncedPlayRef.current);
      const nextHighestCash = Math.max(
        currentProfile.highestCash,
        clampMetric(stats.cash, PROFILE_CONSTRAINTS.MAX_CASH)
      );
      const nextPeakStars = Math.max(
        currentProfile.peakWantedStars,
        clampMetric(stats.peakStars, PROFILE_CONSTRAINTS.MAX_STARS)
      );
      const nextMissions = Math.max(
        currentProfile.missionsCompleted,
        clampMetric(stats.missionsCompleted, PROFILE_CONSTRAINTS.MAX_MISSIONS)
      );
      const nextCashEarned = Math.max(
        currentProfile.totalCashEarned,
        clampMetric(stats.cashEarned, PROFILE_CONSTRAINTS.MAX_CASH)
      );

      const changed =
        nextHighestCash > currentProfile.highestCash ||
        nextPeakStars > currentProfile.peakWantedStars ||
        nextMissions > currentProfile.missionsCompleted ||
        nextCashEarned > currentProfile.totalCashEarned ||
        deltaSeconds >= 10;

      if (!changed) return;

      lastSyncedPlayRef.current = Math.round(stats.elapsedSeconds);
      const nextTotalPlaySeconds = clampMetric(
        currentProfile.totalPlaySeconds + deltaSeconds,
        PROFILE_CONSTRAINTS.MAX_SECONDS
      );

      const userPath = `users/${currentUser.uid}`;
      try {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          totalCashEarned: nextCashEarned,
          highestCash: nextHighestCash,
          missionsCompleted: nextMissions,
          peakWantedStars: nextPeakStars,
          totalPlaySeconds: nextTotalPlaySeconds,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    },
    []
  );

  const signOutUser = useCallback(async (): Promise<void> => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signOut(auth);
      setProfile(null);
      setGoogleAccessToken(null);
      setGrantedGoogleScopes([]);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Failed to sign out.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAuthReady,
        authBusy,
        authError,
        googleAccessToken,
        grantedGoogleScopes,
        clearAuthError,
        signInWithGoogle,
        requestGoogleAppPermissions,
        clearGoogleAccessToken,
        signUpWithGoogle,
        updateAccountProfile,
        syncCareerStats,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
