import { initializeApp, getApps, deleteApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { redactSensitivePath } from './utils/trackingSecurity';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'iamkauanalencar@gmail.com';
export const INTERNAL_AUTH_DOMAIN = 'luccacell.app';

const app = initializeApp(firebaseConfig);

function createFirestoreClient(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId || undefined;
  try {
    if (typeof window !== 'undefined') {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
        },
        databaseId
      );
    }
  } catch {
    // Fallback if Firestore was already initialized for this app/database
  }
  return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}

export const db = createFirestoreClient();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isFirestoreOfflineError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code.toLowerCase()
      : '';
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes('failed to get document because the client is offline') ||
    msg.includes('network')
  );
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Verifique a conexão do Firebase: cliente offline ou backend inacessível.');
    }
  }
}

export function normalizeLoginIdentifier(usernameOrEmail: string): string {
  const clean = usernameOrEmail.trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('@')) return clean;
  return `${clean}@${INTERNAL_AUTH_DOMAIN}`;
}

export function extractUsername(usernameOrEmail: string): string {
  const clean = usernameOrEmail.trim().toLowerCase();
  if (clean.includes('@')) {
    return clean.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 50);
  }
  return clean.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 50);
}

export function getSecondaryProvisioningAuth() {
  const name = 'SellerProvisioner';
  const existing = getApps().find((a) => a.name === name);
  const secondaryApp = existing || initializeApp(firebaseConfig, name);
  return {
    secondaryAuth: getAuth(secondaryApp),
    cleanup: async () => {
      try {
        await deleteApp(secondaryApp);
      } catch {
        // Ignore cleanup errors if already deleted
      }
    },
  };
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

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const safePath = redactSensitivePath(path);
  const rawMessage = error instanceof Error ? error.message : String(error);
  const safeError = rawMessage
    .replace(/(repairTracking\/)[^/\s"']+/gi, '$1[redacted]')
    .replace(/(\/reparo\/)[^/\s"']+/gi, '$1[redacted]');
  const errInfo: FirestoreErrorInfo = {
    error: safeError,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email ? '[redacted]' : null,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: null,
        })) || [],
    },
    operationType,
    path: safePath,
  };
  console.warn(`[Firestore Error - ${operationType} on ${safePath || 'unknown'}]:`, errInfo.error);
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}
