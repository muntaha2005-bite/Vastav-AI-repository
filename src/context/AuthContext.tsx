import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  RecaptchaVerifier,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import {
  auth,
  configureAuthPersistence,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { flushPendingScans, migrateLegacyScans } from '../lib/storage';

export interface HudPreferences {
  circuitMotion: boolean;
  cursorReticle: boolean;
}

export interface AuthUser {
  uid: string;
  email: string;
  phoneNumber: string | null;
  displayName: string;
  photoURL: string | null;
  emailVerified: boolean;
  memberSince: string | null;
  lastLoginAt: string | null;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  preferences: HudPreferences;
  updatePreferences: (next: Partial<HudPreferences>) => Promise<void>;
  signInWithGoogle: (rememberMe?: boolean) => Promise<void>;
  signInWithEmail: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string,
    rememberMe?: boolean
  ) => Promise<void>;
  sendPhoneOtp: (
    phoneNumberE164: string,
    recaptchaContainer: HTMLElement,
    rememberMe?: boolean
  ) => Promise<ConfirmationResult>;
  verifyPhoneOtp: (
    confirmation: ConfirmationResult,
    otpCode: string,
    rememberMe?: boolean
  ) => Promise<void>;
  clearPhoneRecaptcha: () => void;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUser: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const PREFS_CACHE_KEY = 'vastav_hud_prefs_v1';
const LAST_EMAIL_KEY = 'vastav_last_email_v1';
const LAST_PHONE_KEY = 'vastav_last_phone_v1';

const E164_PHONE_REGEX = /^\+[1-9]\d{6,14}$/;

function isFirebaseUserVerified(firebaseUser: User | null): boolean {
  if (!firebaseUser) return false;
  return Boolean(firebaseUser.emailVerified || firebaseUser.phoneNumber);
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function readCachedPrefs(): HudPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_CACHE_KEY);
    if (!raw) return { circuitMotion: true, cursorReticle: true };
    const parsed = JSON.parse(raw);
    return {
      circuitMotion: parsed.circuitMotion !== false,
      cursorReticle: parsed.cursorReticle !== false,
    };
  } catch {
    return { circuitMotion: true, cursorReticle: true };
  }
}

function writeCachedPrefs(prefs: HudPreferences): void {
  try {
    window.localStorage.setItem(PREFS_CACHE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function readRememberedEmail(): string {
  try {
    return window.localStorage.getItem(LAST_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

function saveRememberedEmail(email: string | null, remember: boolean): void {
  try {
    if (remember && email) {
      window.localStorage.setItem(LAST_EMAIL_KEY, email.trim());
    } else if (!remember) {
      window.localStorage.removeItem(LAST_EMAIL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function readRememberedPhone(): string {
  try {
    return window.localStorage.getItem(LAST_PHONE_KEY) || '';
  } catch {
    return '';
  }
}

function saveRememberedPhone(phone: string | null, remember: boolean): void {
  try {
    if (remember && phone) {
      window.localStorage.setItem(LAST_PHONE_KEY, phone.trim());
    } else if (!remember) {
      window.localStorage.removeItem(LAST_PHONE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function toIsoString(val: unknown): string | null {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return null;
}

function mapFirebaseUser(
  firebaseUser: User,
  memberSince: string | null = null,
  lastLoginAt: string | null = null
): AuthUser {
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email ?? '',
    phoneNumber: firebaseUser.phoneNumber ?? null,
    displayName:
      firebaseUser.displayName?.trim() ||
      firebaseUser.email?.split('@')[0] ||
      firebaseUser.phoneNumber ||
      'Forensic Analyst',
    photoURL: firebaseUser.photoURL ?? null,
    emailVerified: isFirebaseUserVerified(firebaseUser),
    memberSince: memberSince ?? firebaseUser.metadata.creationTime ?? null,
    lastLoginAt: lastLoginAt ?? firebaseUser.metadata.lastSignInTime ?? null,
  };
}

async function syncUserProfileAndPreferences(
  firebaseUser: User,
  fallbackPrefs: HudPreferences
): Promise<{
  memberSince: string | null;
  lastLoginAt: string | null;
  preferences: HudPreferences;
}> {
  if (!isFirebaseUserVerified(firebaseUser) || (!firebaseUser.email && !firebaseUser.phoneNumber)) {
    return {
      memberSince: firebaseUser.metadata.creationTime ?? null,
      lastLoginAt: firebaseUser.metadata.lastSignInTime ?? null,
      preferences: fallbackPrefs,
    };
  }

  const userRef = doc(db, 'users', firebaseUser.uid);
  const path = `users/${firebaseUser.uid}`;
  const safeDisplayName = (
    firebaseUser.displayName?.trim() ||
    firebaseUser.email?.split('@')[0] ||
    firebaseUser.phoneNumber ||
    'Forensic Analyst'
  ).slice(0, 120);
  const safePhoto = firebaseUser.photoURL ? firebaseUser.photoURL.slice(0, 500) : '';

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: firebaseUser.uid,
        displayName: safeDisplayName,
        circuitMotion: fallbackPrefs.circuitMotion,
        cursorReticle: fallbackPrefs.cursorReticle,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      if (firebaseUser.email) {
        payload.email = firebaseUser.email.slice(0, 256);
      }
      if (firebaseUser.phoneNumber && E164_PHONE_REGEX.test(firebaseUser.phoneNumber)) {
        payload.phoneNumber = firebaseUser.phoneNumber.slice(0, 32);
      }
      if (safePhoto) {
        payload.photoURL = safePhoto;
      }
      await setDoc(userRef, payload);
      return {
        memberSince: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        preferences: fallbackPrefs,
      };
    }

    const existing = snap.data();
    const loadedPrefs: HudPreferences = {
      circuitMotion:
        typeof existing.circuitMotion === 'boolean'
          ? existing.circuitMotion
          : fallbackPrefs.circuitMotion,
      cursorReticle:
        typeof existing.cursorReticle === 'boolean'
          ? existing.cursorReticle
          : fallbackPrefs.cursorReticle,
    };
    writeCachedPrefs(loadedPrefs);

    const updates: Record<string, unknown> = {
      lastLoginAt: serverTimestamp(),
    };
    if (existing.displayName !== safeDisplayName) {
      updates.displayName = safeDisplayName;
    }
    if (safePhoto && existing.photoURL !== safePhoto) {
      updates.photoURL = safePhoto;
    }
    await updateDoc(userRef, updates);

    return {
      memberSince: toIsoString(existing.createdAt) ?? firebaseUser.metadata.creationTime ?? null,
      lastLoginAt: new Date().toISOString(),
      preferences: loadedPrefs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [preferences, setPreferences] = useState<HudPreferences>(readCachedPrefs);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  const clearPhoneRecaptcha = () => {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore cleanup errors if DOM element was already removed
      }
      recaptchaVerifierRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearPhoneRecaptcha();
  }, []);

  const hydrateVerifiedAccount = async (firebaseUser: User) => {
    try {
      const synced = await syncUserProfileAndPreferences(firebaseUser, readCachedPrefs());
      setPreferences(synced.preferences);
      setUser(mapFirebaseUser(firebaseUser, synced.memberSince, synced.lastLoginAt));
      if (isFirebaseUserVerified(firebaseUser)) {
        await flushPendingScans(firebaseUser.uid);
        await migrateLegacyScans(firebaseUser.uid);
      }
    } catch (err) {
      console.error('Account cloud sync failed:', err);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setUser(mapFirebaseUser(firebaseUser));
        void hydrateVerifiedAccount(firebaseUser);
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const updatePreferences = async (partial: Partial<HudPreferences>) => {
    const merged: HudPreferences = { ...preferences, ...partial };
    setPreferences(merged);
    writeCachedPrefs(merged);

    const currentUser = auth.currentUser;
    if (!isFirebaseUserVerified(currentUser) || !currentUser) return;

    const path = `users/${currentUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        circuitMotion: merged.circuitMotion,
        cursorReticle: merged.cursorReticle,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const signInWithGoogle = async (rememberMe = true) => {
    await configureAuthPersistence(rememberMe);
    const credential = await signInWithPopup(auth, googleProvider);
    saveRememberedEmail(credential.user.email, rememberMe);
    setUser(mapFirebaseUser(credential.user));
    await hydrateVerifiedAccount(credential.user);
  };

  const signInWithEmail = async (email: string, password: string, rememberMe = true) => {
    await configureAuthPersistence(rememberMe);
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    saveRememberedEmail(credential.user.email, rememberMe);
    setUser(mapFirebaseUser(credential.user));
    await hydrateVerifiedAccount(credential.user);
  };

  const signUpWithEmail = async (
    email: string,
    password: string,
    displayName: string,
    rememberMe = true
  ) => {
    await configureAuthPersistence(rememberMe);
    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const trimmedName = displayName.trim().slice(0, 120);
    if (trimmedName) {
      await updateProfile(credential.user, { displayName: trimmedName });
    }
    saveRememberedEmail(credential.user.email, rememberMe);
    try {
      await sendEmailVerification(credential.user);
    } catch {
      // Non-fatal if verification email dispatch is throttled
    }
    setUser(mapFirebaseUser(credential.user));
  };

  const sendPhoneOtp = async (
    phoneNumberE164: string,
    recaptchaContainer: HTMLElement,
    rememberMe = true
  ): Promise<ConfirmationResult> => {
    const normalized = phoneNumberE164.replace(/[\s\-().]/g, '');
    if (!E164_PHONE_REGEX.test(normalized)) {
      throw new Error('Please enter a valid phone number with country code (e.g., +919876543210).');
    }

    await configureAuthPersistence(rememberMe);
    clearPhoneRecaptcha();
    recaptchaContainer.replaceChildren();

    const verifier = new RecaptchaVerifier(auth, recaptchaContainer, {
      size: 'invisible',
      callback: () => undefined,
      'expired-callback': () => {
        clearPhoneRecaptcha();
      },
    });
    recaptchaVerifierRef.current = verifier;

    try {
      const confirmation = await signInWithPhoneNumber(auth, normalized, verifier);
      saveRememberedPhone(normalized, rememberMe);
      return confirmation;
    } catch (err) {
      clearPhoneRecaptcha();
      throw err;
    }
  };

  const verifyPhoneOtp = async (
    confirmation: ConfirmationResult,
    otpCode: string,
    rememberMe = true
  ): Promise<void> => {
    const cleaned = otpCode.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      throw new Error('Please enter the 6-digit verification code sent via SMS.');
    }

    await configureAuthPersistence(rememberMe);
    const credential = await confirmation.confirm(cleaned);
    saveRememberedPhone(credential.user.phoneNumber, rememberMe);
    clearPhoneRecaptcha();
    setUser(mapFirebaseUser(credential.user));
    await hydrateVerifiedAccount(credential.user);
  };

  const sendResetEmail = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const refreshUser = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    const updated = mapFirebaseUser(auth.currentUser);
    setUser(updated);
    if (isFirebaseUserVerified(auth.currentUser)) {
      await hydrateVerifiedAccount(auth.currentUser);
    }
    return updated.emailVerified;
  };

  const logout = async () => {
    clearPhoneRecaptcha();
    await signOut(auth);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        preferences,
        updatePreferences,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPhoneOtp,
        verifyPhoneOtp,
        clearPhoneRecaptcha,
        sendResetEmail,
        resendVerificationEmail,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
