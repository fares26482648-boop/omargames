import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  DEFAULT_APP_CONFIG,
  isSubscriptionActive,
  type AppConfig,
  type CustomGame,
  type GameOverride,
  type SubscriptionRequest,
  type UserProfile,
} from '../types/app';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string;
  isAdmin: boolean;
  hasActiveSubscription: boolean;
  appConfig: AppConfig;
  gameOverrides: Record<string, GameOverride>;
  customGames: CustomGame[];
  myRequests: SubscriptionRequest[];
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  syncLibraryArrays: (favorites: string[], recentSlugs: string[]) => Promise<void>;
  refreshCatalogMeta: () => Promise<void>;
  refreshMyRequests: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isAdminClaim, setIsAdminClaim] = useState(false);

  const [appConfig, setAppConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [gameOverrides, setGameOverrides] = useState<Record<string, GameOverride>>({});
  const [customGames, setCustomGames] = useState<CustomGame[]>([]);
  const [myRequests, setMyRequests] = useState<SubscriptionRequest[]>([]);

  // Public global config listener (single doc, low quota cost)
  useEffect(() => {
    const configRef = doc(db, 'appConfig', 'main');
    const unsubscribe = onSnapshot(
      configRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AppConfig>;
          setAppConfig({
            subscriptionPriceEgp:
              typeof data.subscriptionPriceEgp === 'number'
                ? data.subscriptionPriceEgp
                : DEFAULT_APP_CONFIG.subscriptionPriceEgp,
            subscriptionDays:
              typeof data.subscriptionDays === 'number'
                ? data.subscriptionDays
                : DEFAULT_APP_CONFIG.subscriptionDays,
            subscriptionRequired:
              typeof data.subscriptionRequired === 'boolean'
                ? data.subscriptionRequired
                : DEFAULT_APP_CONFIG.subscriptionRequired,
            freeGamesCount:
              typeof data.freeGamesCount === 'number'
                ? data.freeGamesCount
                : DEFAULT_APP_CONFIG.freeGamesCount,
            vodafoneCashNumber:
              typeof data.vodafoneCashNumber === 'string'
                ? data.vodafoneCashNumber
                : DEFAULT_APP_CONFIG.vodafoneCashNumber,
            instapayHandle:
              typeof data.instapayHandle === 'string'
                ? data.instapayHandle
                : DEFAULT_APP_CONFIG.instapayHandle,
            announcementText:
              typeof data.announcementText === 'string' ? data.announcementText : '',
            maintenanceMode: Boolean(data.maintenanceMode),
          });
        }
      },
      (err) => {
        console.warn('Config load skipped:', err.message);
      }
    );
    return unsubscribe;
  }, []);

  const refreshCatalogMeta = useCallback(async () => {
    try {
      const [overrideSnap, customSnap] = await Promise.all([
        getDocs(query(collection(db, 'gameOverrides'), limit(500))),
        getDocs(query(collection(db, 'customGames'), limit(200))),
      ]);
      const nextOverrides: Record<string, GameOverride> = {};
      overrideSnap.forEach((d) => {
        const val = d.data() as GameOverride;
        nextOverrides[d.id] = val;
      });
      setGameOverrides(nextOverrides);

      const nextCustom: CustomGame[] = [];
      customSnap.forEach((d) => {
        nextCustom.push(d.data() as CustomGame);
      });
      setCustomGames(nextCustom);
    } catch (err) {
      console.warn('Catalog overrides fetch skipped:', err);
    }
  }, []);

  useEffect(() => {
    void refreshCatalogMeta();
  }, [refreshCatalogMeta]);

  const refreshMyRequests = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setMyRequests([]);
      return;
    }
    try {
      const q = query(
        collection(db, 'subscriptionRequests'),
        where('userId', '==', uid),
        limit(20)
      );
      const snap = await getDocs(q);
      const list: SubscriptionRequest[] = [];
      snap.forEach((d) => list.push(d.data() as SubscriptionRequest));
      list.sort((a, b) => {
        const ta =
          typeof (a.createdAt as { toMillis?: () => number })?.toMillis === 'function'
            ? (a.createdAt as { toMillis: () => number }).toMillis()
            : 0;
        const tb =
          typeof (b.createdAt as { toMillis?: () => number })?.toMillis === 'function'
            ? (b.createdAt as { toMillis: () => number }).toMillis()
            : 0;
        return tb - ta;
      });
      setMyRequests(list);
    } catch (err) {
      console.warn('Unable to load subscription requests:', err);
    }
  }, []);

  // Auth listener & profile hydration
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setIsAdminClaim(false);
        setMyRequests([]);
        return;
      }

      const emailLower = (nextUser.email || '').toLowerCase();
      let adminFlag =
        emailLower === ADMIN_BOOTSTRAP_EMAIL.toLowerCase() && nextUser.emailVerified;

      if (!adminFlag) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
          if (adminDoc.exists()) adminFlag = true;
        } catch {
          // Non-admin read may simply be absent
        }
      }
      setIsAdminClaim(adminFlag);

      // Ensure user profile exists before querying user-scoped requests
      try {
        const userRef = doc(db, 'users', nextUser.uid);
        const existingSnap = await getDoc(userRef);
        if (!existingSnap.exists() && nextUser.emailVerified && nextUser.email) {
          await setDoc(userRef, {
            uid: nextUser.uid,
            email: nextUser.email.slice(0, 254),
            displayName: (nextUser.displayName || nextUser.email.split('@')[0] || 'Player').slice(
              0,
              100
            ),
            photoURL: (nextUser.photoURL || '').slice(0, 500),
            role: 'user',
            subscriptionStatus: 'free',
            subscriptionExpiresAt: '',
            banned: false,
            favorites: [],
            recentSlugs: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Profile init failed:', err);
      }

      void refreshMyRequests();
    });
    return unsubAuth;
  }, [refreshMyRequests]);

  // Live listener on current user's profile doc
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const userPath = `users/${uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          if (data.role === 'admin') {
            setIsAdminClaim(true);
          }
        }
      },
      (error) => {
        // Log rich diagnostics without crashing the React tree via an unhandled snapshot error
        try {
          handleFirestoreError(error, OperationType.GET, userPath);
        } catch {
          console.warn('User profile listener paused:', error.message);
        }
      }
    );
    return unsub;
  }, [authReady, uid]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('');
        return;
      }

      console.error('Google Sign-In error:', code || err);

      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `هذا النطاق غير مصرح به لتسجيل الدخول بجوجل في إعدادات Firebase. أضف (${host}) داخل Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'تم حظر نافذة تسجيل الدخول من المتصفح. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم المحاولة مرة أخرى.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'تسجيل الدخول بحساب جوجل غير مفعّل حاليًا في Firebase Authentication. فعّل Google provider من لوحة Firebase.'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          'تعذر الاتصال بخدمة تسجيل الدخول. تحقق من اتصالك بالإنترنت أو من عدم حظر Google/Firebase ثم حاول مجددًا.'
        );
      } else if (code === 'auth/web-storage-unsupported' || code === 'auth/operation-not-supported-in-this-environment') {
        setAuthError(
          'المتصفح الحالي أو وضع العرض المضمّن يمنع نافذة تسجيل الدخول. افتح التطبيق في تبويب مستقل ثم سجّل الدخول.'
        );
      } else {
        setAuthError(
          `تعذر تسجيل الدخول بحساب جوجل حاليًا${code ? ` (${code})` : ''}. يرجى المحاولة مرة أخرى.`
        );
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError('');
    try {
      await signOut(auth);
      setProfile(null);
      setIsAdminClaim(false);
      setMyRequests([]);
    } catch {
      setAuthError('تعذر تسجيل الخروج حاليًا.');
    }
  }, []);

  const syncLibraryArrays = useCallback(
    async (favorites: string[], recentSlugs: string[]) => {
      const current = auth.currentUser;
      if (!current || !current.emailVerified || !profile || profile.banned) return;
      const safeFavs = favorites.slice(0, 100);
      const safeRecent = recentSlugs.slice(0, 40);
      const userRef = doc(db, 'users', current.uid);
      try {
        await updateDoc(userRef, {
          favorites: safeFavs,
          recentSlugs: safeRecent,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Cloud favorites sync skipped:', err);
      }
    },
    [profile]
  );

  const isAdmin = useMemo(() => {
    if (!user || !user.emailVerified) return false;
    return (
      isAdminClaim ||
      (user.email || '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase() ||
      profile?.role === 'admin'
    );
  }, [isAdminClaim, profile?.role, user]);

  const hasActiveSubscription = useMemo(() => {
    if (isAdmin) return true;
    return isSubscriptionActive(profile);
  }, [isAdmin, profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      authLoading,
      authError,
      isAdmin,
      hasActiveSubscription,
      appConfig,
      gameOverrides,
      customGames,
      myRequests,
      signInWithGoogle,
      signOutUser,
      clearAuthError: () => setAuthError(''),
      syncLibraryArrays,
      refreshCatalogMeta,
      refreshMyRequests,
    }),
    [
      user,
      profile,
      authReady,
      authLoading,
      authError,
      isAdmin,
      hasActiveSubscription,
      appConfig,
      gameOverrides,
      customGames,
      myRequests,
      signInWithGoogle,
      signOutUser,
      syncLibraryArrays,
      refreshCatalogMeta,
      refreshMyRequests,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
