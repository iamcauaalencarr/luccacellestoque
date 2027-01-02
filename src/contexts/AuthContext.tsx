import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  extractUsername,
  googleProvider,
  isFirestoreOfflineError,
  logFirestoreError,
  normalizeLoginIdentifier,
  OperationType,
} from '../firebase';
import { SCHEMA_LIMITS, type UserAccount } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserAccount | null;
  authReady: boolean;
  isGoogleUser: boolean;
  needsGoogleUsernameSetup: boolean;
  accessDeniedReason: 'inactive' | 'unregistered' | null;
  connectionError: string | null;
  retryConnection: () => void;
  signInWithCredentials: (usernameOrEmail: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accessDeniedReason, setAccessDeniedReason] = useState<'inactive' | 'unregistered' | null>(
    null
  );
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;
    let cancelled = false;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (cancelled) return;
      setFirebaseUser(user);

      if (!user) {
        setProfile(null);
        setAccessDeniedReason(null);
        setConnectionError(null);
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      setAccessDeniedReason(null);
      setConnectionError(null);

      const userRef = doc(db, 'users', user.uid);
      const directoryRef = doc(db, 'staffDirectory', user.uid);

      const isBootstrappedAdmin =
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified;

      if (isBootstrappedAdmin) {
        let existingSnap;
        try {
          existingSnap = await getDoc(userRef);
        } catch (error) {
          logFirestoreError(error, OperationType.GET, `users/${user.uid}`);
          if (!cancelled && isFirestoreOfflineError(error)) {
            setConnectionError(
              'Não foi possível conectar ao servidor do banco de dados. Verifique sua internet e tente novamente.'
            );
          }
        }

        if (cancelled) return;

        if (existingSnap && !existingSnap.exists()) {
          const rawName = (user.displayName || '').trim().slice(0, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
          const displayName =
            rawName.length >= SCHEMA_LIMITS.DISPLAY_NAME_MIN ? rawName : 'Administrador Lucca Cell';
          const username = extractUsername(user.email || 'admin');
          const batch = writeBatch(db);

          batch.set(userRef, {
            uid: user.uid,
            username,
            email: (user.email || BOOTSTRAPPED_ADMIN_EMAIL).slice(0, 120),
            displayName,
            role: 'admin',
            active: true,
            usernameConfirmed: false,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          batch.set(directoryRef, {
            uid: user.uid,
            username,
            displayName,
            role: 'admin',
            active: true,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          try {
            await batch.commit();
          } catch (error) {
            logFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
          }
        }
      }

      if (cancelled) return;

      unsubscribeProfile = onSnapshot(
        userRef,
        (docSnap) => {
          if (cancelled) return;
          setConnectionError(null);
          if (!docSnap.exists()) {
            setProfile(null);
            setAccessDeniedReason('unregistered');
            setAuthReady(true);
            return;
          }

          const data = docSnap.data() as UserAccount;
          if (!data.active) {
            setProfile(data);
            setAccessDeniedReason('inactive');
          } else {
            setProfile(data);
            setAccessDeniedReason(null);
          }
          setAuthReady(true);
        },
        (error) => {
          if (cancelled) return;
          logFirestoreError(error, OperationType.GET, `users/${user.uid}`);
          if (isFirestoreOfflineError(error)) {
            setConnectionError(
              'Não foi possível conectar ao servidor do banco de dados. Verifique sua internet e tente novamente.'
            );
          }
          setAuthReady(true);
        }
      );
    });

    return () => {
      cancelled = true;
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, [retryTick]);

  const retryConnection = () => {
    setConnectionError(null);
    setAuthReady(false);
    setRetryTick((prev) => prev + 1);
  };

  const signInWithCredentials = async (usernameOrEmail: string, password: string) => {
    const email = normalizeLoginIdentifier(usernameOrEmail);
    await signInWithEmailAndPassword(auth, email, password);
  };

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const isGoogleUser = Boolean(
    firebaseUser?.providerData.some((p) => p.providerId === 'google.com')
  );
  const needsGoogleUsernameSetup = Boolean(
    authReady &&
      isGoogleUser &&
      profile &&
      profile.active &&
      !accessDeniedReason &&
      profile.usernameConfirmed !== true
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        isGoogleUser,
        needsGoogleUsernameSetup,
        accessDeniedReason,
        connectionError,
        retryConnection,
        signInWithCredentials,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  }
  return ctx;
}
