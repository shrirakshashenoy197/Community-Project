import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { StaffRole, StaffUserProfile } from '../types/library';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  staffProfile: StaffUserProfile | null;
  role: StaffRole;
  isAdmin: boolean;
  isStaff: boolean;
  canEdit: boolean;
  canDelete: boolean;
  authLoading: boolean;
  authError: string | null;
  staffDirectory: StaffUserProfile[];
  refreshStaffDirectory: () => Promise<void>;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  updateStaffRole: (
    targetUid: string,
    nextRole: StaffRole,
    active: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    const fn = (val as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') return fn().toISOString();
  }
  return new Date().toISOString();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [staffDirectory, setStaffDirectory] = useState<StaffUserProfile[]>([]);

  const isBootstrappedAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );

  const role: StaffRole = isBootstrappedAdmin
    ? 'admin'
    : staffProfile && staffProfile.active
    ? staffProfile.role
    : 'viewer';

  const isAdmin = Boolean(user && user.emailVerified && role === 'admin');
  const isStaff = Boolean(user && user.emailVerified && (role === 'admin' || role === 'librarian'));
  const canEdit = isStaff;
  const canDelete = isStaff;

  const ensureStaffProfile = async (firebaseUser: User): Promise<StaffUserProfile | null> => {
    const profileRef = doc(db, 'staffUsers', firebaseUser.uid);
    const privateRef = doc(db, 'staffUsers', firebaseUser.uid, 'private', 'info');
    const displayName = (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Library User')
      .trim()
      .slice(0, 120);
    const isBootstrap =
      firebaseUser.emailVerified &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    try {
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        const data = snap.data();
        const resolvedRole: StaffRole = isBootstrap
          ? 'admin'
          : (data.role as StaffRole) || 'viewer';

        // Keep private PII email isolated in subcollection
        if (firebaseUser.email && firebaseUser.emailVerified) {
          await setDoc(
            privateRef,
            {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }

        return {
          uid: firebaseUser.uid,
          displayName: String(data.displayName || displayName),
          role: resolvedRole,
          active: data.active !== false,
          email: firebaseUser.email || undefined,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      }

      if (!firebaseUser.emailVerified) {
        return {
          uid: firebaseUser.uid,
          displayName,
          role: 'viewer',
          active: true,
          email: firebaseUser.email || undefined,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }

      const initialRole: StaffRole = isBootstrap ? 'admin' : 'viewer';
      await setDoc(profileRef, {
        uid: firebaseUser.uid,
        displayName,
        role: initialRole,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (firebaseUser.email) {
        await setDoc(privateRef, {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        uid: firebaseUser.uid,
        displayName,
        role: initialRole,
        active: true,
        email: firebaseUser.email || undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Failed to load or initialize staff profile:', error);
      return {
        uid: firebaseUser.uid,
        displayName,
        role: isBootstrap ? 'admin' : 'viewer',
        active: true,
        email: firebaseUser.email || undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);
      if (firebaseUser) {
        const profile = await ensureStaffProfile(firebaseUser);
        setStaffProfile(profile);
      } else {
        setStaffProfile(null);
        setStaffDirectory([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const refreshStaffDirectory = async (): Promise<void> => {
    if (!authReady || !user || !isAdmin) return;
    try {
      const q = query(
        collection(db, 'staffUsers'),
        where('uid', '!=', ''),
        limit(100)
      );
      const snap = await getDocs(q);
      const items: StaffUserProfile[] = [];
      for (const docSnap of snap.docs) {
        const d = docSnap.data();
        let email: string | undefined;
        try {
          const privSnap = await getDoc(doc(db, 'staffUsers', docSnap.id, 'private', 'info'));
          if (privSnap.exists()) {
            email = String(privSnap.data().email || '');
          }
        } catch {
          // Ignore individual private read failure
        }
        items.push({
          uid: String(d.uid || docSnap.id),
          displayName: String(d.displayName || 'Library User'),
          role: (d.role as StaffRole) || 'viewer',
          active: d.active !== false,
          email,
          createdAt: tsToIso(d.createdAt),
          updatedAt: tsToIso(d.updatedAt),
        });
      }
      setStaffDirectory(items);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'staffUsers');
    }
  };

  useEffect(() => {
    if (authReady && user && isAdmin) {
      void refreshStaffDirectory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, isAdmin]);

  const signInWithGoogle = async (): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const signOutUser = async (): Promise<void> => {
    setAuthLoading(true);
    try {
      await signOut(auth);
      setStaffProfile(null);
      setStaffDirectory([]);
    } finally {
      setAuthLoading(false);
    }
  };

  const updateStaffRole = async (
    targetUid: string,
    nextRole: StaffRole,
    active: boolean
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isAdmin) {
      return { ok: false, error: 'Only an Administrator can change user roles.' };
    }
    try {
      const targetRef = doc(db, 'staffUsers', targetUid);
      await updateDoc(targetRef, {
        role: nextRole,
        active,
        updatedAt: serverTimestamp(),
      });
      await refreshStaffDirectory();
      return { ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `staffUsers/${targetUid}`);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        staffProfile,
        role,
        isAdmin,
        isStaff,
        canEdit,
        canDelete,
        authLoading,
        authError,
        staffDirectory,
        refreshStaffDirectory,
        signInWithGoogle,
        signOutUser,
        updateStaffRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
