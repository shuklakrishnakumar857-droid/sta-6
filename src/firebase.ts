import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const GOOGLE_APP_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
] as const;

export const googlePermissionsProvider = new GoogleAuthProvider();
googlePermissionsProvider.setCustomParameters({ prompt: 'consent select_account' });
for (const scope of GOOGLE_APP_SCOPES) {
  googlePermissionsProvider.addScope(scope);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Blueprint-synced volumetric & regex constraints (firebase-blueprint.json)
export const PROFILE_CONSTRAINTS = {
  UID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  UID_MAX: 128,
  EMAIL_MAX: 254,
  DISPLAY_NAME_MAX: 60,
  CALLSIGN_MIN: 2,
  CALLSIGN_MAX: 24,
  CALLSIGN_PATTERN: /^[a-zA-Z0-9_\- ]+$/,
  PHOTO_URL_MAX: 512,
  MAX_CASH: 999999999,
  MAX_MISSIONS: 10000,
  MAX_STARS: 5,
  MAX_SECONDS: 100000000,
} as const;

export function sanitizeCallsign(raw: string, fallback = 'Solis Runner'): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PROFILE_CONSTRAINTS.CALLSIGN_MAX);
  if (cleaned.length < PROFILE_CONSTRAINTS.CALLSIGN_MIN) {
    return fallback.slice(0, PROFILE_CONSTRAINTS.CALLSIGN_MAX);
  }
  return cleaned;
}

export function validateCallsignInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < PROFILE_CONSTRAINTS.CALLSIGN_MIN) {
    return `Callsign must be at least ${PROFILE_CONSTRAINTS.CALLSIGN_MIN} characters.`;
  }
  if (trimmed.length > PROFILE_CONSTRAINTS.CALLSIGN_MAX) {
    return `Callsign must be ${PROFILE_CONSTRAINTS.CALLSIGN_MAX} characters or fewer.`;
  }
  if (!PROFILE_CONSTRAINTS.CALLSIGN_PATTERN.test(trimmed)) {
    return 'Use letters, numbers, spaces, hyphens, or underscores only.';
  }
  return null;
}

export function clampMetric(value: number, max: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(max, Math.round(value));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
