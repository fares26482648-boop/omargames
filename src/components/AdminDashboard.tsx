import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Gamepad2,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Shield,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import type { GameCategory, GameItem, Language } from '../types/game';
import {
  isSubscriptionActive,
  type AppConfig,
  type SubscriptionRequest,
  type UserProfile,
} from '../types/app';

interface AdminDashboardProps {
  games: GameItem[];
  lang: Language;
  onClose: () => void;
}

type AdminTab = 'overview' | 'requests' | 'users' | 'games' | 'settings';

const CATEGORIES: GameCategory[] = [
  'action',
  'racing',
  'adventure',
  'arcade',
  'puzzle',
  'sports',
  'shooting',
  'casual',
];

function slugifySafe(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ games, lang, onClose }) => {
  const {
    user,
    isAdmin,
    appConfig,
    gameOverrides,
    customGames,
    refreshCatalogMeta,
  } = useAuth();

  const isAr = lang === 'ar';
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [requests, setRequests] = useState<SubscriptionRequest[]>([]);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [gameSearch, setGameSearch] = useState('');

  // Editable app settings
  const [cfgForm, setCfgForm] = useState<AppConfig>(appConfig);
  const [savingCfg, setSavingCfg] = useState(false);

  // Add custom game form
  const [newGame, setNewGame] = useState({
    name: '',
    description: '',
    category: 'action' as GameCategory,
    genre: 'Action',
    coverImage: '',
    embedUrl: '',
    isPopular: true,
    isGta: false,
    isRealistic: false,
    isFree: false,
  });
  const [addingGame, setAddingGame] = useState(false);

  useEffect(() => {
    setCfgForm(appConfig);
  }, [appConfig]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    try {
      const [usersSnap, reqSnap] = await Promise.all([
        getDocs(queryLimitUsers()),
        getDocs(queryLimitRequests()),
      ]);
      const uList: UserProfile[] = [];
      usersSnap.forEach((d) => uList.push(d.data() as UserProfile));
      setUsers(uList);

      const rList: SubscriptionRequest[] = [];
      reqSnap.forEach((d) => rList.push(d.data() as SubscriptionRequest));
      rList.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        return 0;
      });
      setRequests(rList);
    } catch (err) {
      console.error(err);
      setToast({
        ok: false,
        text: isAr ? 'تعذر تحميل بيانات الإدارة.' : 'Failed to load admin data.',
      });
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin, isAr]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const activeSubscribersCount = useMemo(
    () => users.filter((u) => isSubscriptionActive(u)).length,
    [users]
  );
  const pendingRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );
  const estimatedWeeklyRevenue = activeSubscribersCount * appConfig.subscriptionPriceEgp;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredGames = useMemo(() => {
    const q = gameSearch.trim().toLowerCase();
    const list = !q
      ? games.slice(0, 40)
      : games
          .filter(
            (g) =>
              g.name.toLowerCase().includes(q) ||
              g.slug.toLowerCase().includes(q) ||
              g.category.toLowerCase().includes(q)
          )
          .slice(0, 50);
    return list;
  }, [games, gameSearch]);

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <Shield className="mx-auto mb-3 h-12 w-12 text-rose-400" />
        <h2 className="text-xl font-bold text-white">
          {isAr ? 'هذه الصفحة مخصصة للمدير فقط' : 'Admin access required'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 rounded-xl bg-sky-500 px-6 py-2.5 text-sm font-semibold text-white"
        >
          {isAr ? 'العودة للرئيسية' : 'Back to Home'}
        </button>
      </div>
    );
  }

  const handleReviewRequest = async (
    req: SubscriptionRequest,
    decision: 'approved' | 'rejected'
  ) => {
    const batch = writeBatch(db);
    const reqRef = doc(db, 'subscriptionRequests', req.id);
    const expiresAt = new Date(
      Date.now() + (req.durationDays || appConfig.subscriptionDays) * 24 * 60 * 60 * 1000
    ).toISOString();

    batch.update(reqRef, {
      status: decision,
      adminNote:
        decision === 'approved'
          ? isAr
            ? `تم التفعيل لمدة ${req.durationDays} أيام.`
            : `Activated for ${req.durationDays} days.`
          : isAr
          ? 'تم رفض الطلب لعدم تطابق التحويل.'
          : 'Rejected — transfer could not be verified.',
      updatedAt: serverTimestamp(),
    });

    if (decision === 'approved') {
      const userRef = doc(db, 'users', req.userId);
      batch.update(userRef, {
        subscriptionStatus: 'active',
        subscriptionExpiresAt: expiresAt,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      setToast({
        ok: true,
        text:
          decision === 'approved'
            ? isAr
              ? `تم تفعيل اشتراك ${req.userEmail} بنجاح!`
              : `Activated subscription for ${req.userEmail}!`
            : isAr
            ? 'تم رفض الطلب.'
            : 'Request rejected.',
      });
      await loadAdminData();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `subscriptionRequests/${req.id}`);
      } catch {
        setToast({
          ok: false,
          text: isAr ? 'تعذر تحديث الطلب.' : 'Failed to update request.',
        });
      }
    }
  };

  const handleSetSubscription = async (target: UserProfile, daysToAdd: number) => {
    const userRef = doc(db, 'users', target.uid);
    try {
      if (daysToAdd <= 0) {
        await updateDoc(userRef, {
          subscriptionStatus: 'expired',
          subscriptionExpiresAt: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        const baseMs = isSubscriptionActive(target)
          ? Date.parse(target.subscriptionExpiresAt)
          : Date.now();
        const expiresAt = new Date(baseMs + daysToAdd * 24 * 60 * 60 * 1000).toISOString();
        await updateDoc(userRef, {
          subscriptionStatus: 'active',
          subscriptionExpiresAt: expiresAt,
          updatedAt: serverTimestamp(),
        });
      }
      setToast({
        ok: true,
        text: isAr ? 'تم تحديث حالة الاشتراك.' : 'Subscription updated.',
      });
      await loadAdminData();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
      } catch {
        setToast({ ok: false, text: isAr ? 'تعذر تحديث حالة الاشتراك.' : 'Failed to update subscription.' });
      }
    }
  };

  const handleToggleBan = async (target: UserProfile) => {
    if (target.uid === user?.uid) return;
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        banned: !target.banned,
        updatedAt: serverTimestamp(),
      });
      setToast({
        ok: true,
        text: !target.banned
          ? isAr
            ? 'تم حظر المستخدم.'
            : 'User banned.'
          : isAr
          ? 'تم فك الحظر.'
          : 'User unbanned.',
      });
      await loadAdminData();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
      } catch {
        setToast({ ok: false, text: isAr ? 'تعذر تحديث حالة الحظر.' : 'Failed to update ban status.' });
      }
    }
  };

  const handleToggleAdmin = async (target: UserProfile) => {
    if (target.uid === user?.uid) return;
    const nextAdmin = target.role !== 'admin';
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', target.uid), {
      role: nextAdmin ? 'admin' : 'user',
      updatedAt: serverTimestamp(),
    });
    if (nextAdmin) {
      batch.set(doc(db, 'admins', target.uid), {
        uid: target.uid,
        email: target.email,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'admins', target.uid));
    }
    try {
      await batch.commit();
      setToast({
        ok: true,
        text: nextAdmin
          ? isAr
            ? 'تمت ترقية المستخدم إلى مدير.'
            : 'Promoted to admin.'
          : isAr
          ? 'تمت إزالة صلاحية المدير.'
          : 'Admin role removed.',
      });
      await loadAdminData();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `admins/${target.uid}`);
      } catch {
        setToast({ ok: false, text: isAr ? 'تعذر تعديل صلاحيات المستخدم.' : 'Failed to update user role.' });
      }
    }
  };

  const handleToggleGameOverride = async (
    game: GameItem,
    field: 'hidden' | 'isFree' | 'isPopular' | 'isGta' | 'isRealistic'
  ) => {
    const existing = gameOverrides[game.slug];
    const next = {
      slug: game.slug,
      hidden: existing?.hidden ?? false,
      isFree: existing?.isFree ?? false,
      isPopular: existing?.isPopular ?? Boolean(game.isPopular),
      isGta: existing?.isGta ?? Boolean(game.isGta),
      isRealistic: existing?.isRealistic ?? Boolean(game.isRealistic),
      customName: existing?.customName ?? '',
      updatedAt: serverTimestamp(),
    };
    next[field] = !next[field];
    try {
      await setDoc(doc(db, 'gameOverrides', game.slug), next);
      await refreshCatalogMeta();
      setToast({ ok: true, text: isAr ? 'تم حفظ تعديل اللعبة.' : 'Game updated.' });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `gameOverrides/${game.slug}`);
      } catch {
        setToast({ ok: false, text: isAr ? 'تعذر حفظ تعديل اللعبة.' : 'Failed to update game.' });
      }
    }
  };

  const handleAddCustomGame = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = slugifySafe(newGame.name);
    if (
      !slug ||
      newGame.name.trim().length < 2 ||
      !newGame.coverImage.startsWith('https://') ||
      !newGame.embedUrl.startsWith('https://')
    ) {
      setToast({
        ok: false,
        text: isAr
          ? 'تأكد من إدخال اسم اللعبة وروابط https:// صحيحة للغلاف والتشغيل.'
          : 'Provide a valid name and https:// cover/embed URLs.',
      });
      return;
    }

    setAddingGame(true);
    try {
      await setDoc(doc(db, 'customGames', slug), {
        slug,
        name: newGame.name.trim().slice(0, 140),
        description: newGame.description.trim().slice(0, 500) || `Play ${newGame.name.trim()}.`,
        category: newGame.category,
        genre: newGame.genre.trim().slice(0, 60) || newGame.category,
        coverImage: newGame.coverImage.trim().slice(0, 500),
        embedUrl: newGame.embedUrl.trim().slice(0, 500),
        isPopular: newGame.isPopular,
        isGta: newGame.isGta,
        isRealistic: newGame.isRealistic,
        isFree: newGame.isFree,
        hidden: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewGame({
        name: '',
        description: '',
        category: 'action',
        genre: 'Action',
        coverImage: '',
        embedUrl: '',
        isPopular: true,
        isGta: false,
        isRealistic: false,
        isFree: false,
      });
      await refreshCatalogMeta();
      setToast({ ok: true, text: isAr ? 'تمت إضافة اللعبة إلى قاعدة البيانات!' : 'Custom game added!' });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `customGames/${slug}`);
      } catch {
        setToast({ ok: false, text: isAr ? 'تعذر إضافة اللعبة.' : 'Failed to add game.' });
      }
    } finally {
      setAddingGame(false);
    }
  };

  const handleDeleteCustomGame = async (slug: string) => {
    try {
      await deleteDoc(doc(db, 'customGames', slug));
      await refreshCatalogMeta();
      setToast({ ok: true, text: isAr ? 'تم حذف اللعبة المخصصة.' : 'Custom game deleted.' });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `customGames/${slug}`);
      } catch {
        setToast({ ok: false, text: isAr ? 'تعذر حذف اللعبة.' : 'Failed to delete game.' });
      }
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      await setDoc(doc(db, 'appConfig', 'main'), {
        subscriptionPriceEgp: Math.max(0, Math.min(10000, Number(cfgForm.subscriptionPriceEgp) || 0)),
        subscriptionDays: Math.max(1, Math.min(365, Number(cfgForm.subscriptionDays) || 7)),
        subscriptionRequired: Boolean(cfgForm.subscriptionRequired),
        freeGamesCount: Math.max(0, Math.min(500, Number(cfgForm.freeGamesCount) || 0)),
        vodafoneCashNumber: cfgForm.vodafoneCashNumber.trim().slice(0, 40),
        instapayHandle: cfgForm.instapayHandle.trim().slice(0, 80),
        announcementText: cfgForm.announcementText.trim().slice(0, 300),
        maintenanceMode: Boolean(cfgForm.maintenanceMode),
        updatedAt: serverTimestamp(),
      });
      setToast({ ok: true, text: isAr ? 'تم حفظ إعدادات التطبيق!' : 'App settings saved!' });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'appConfig/main');
      } catch {
        setToast({ ok: false, text: isAr ? 'تعذر حفظ الإعدادات.' : 'Failed to save settings.' });
      }
    } finally {
      setSavingCfg(false);
    }
  };

  const tabs: Array<{ key: AdminTab; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'overview', label: isAr ? 'نظرة عامة' : 'Overview', Icon: LayoutDashboard },
    {
      key: 'requests',
      label: isAr ? `الطلبات (${pendingRequestsCount})` : `Requests (${pendingRequestsCount})`,
      Icon: Crown,
    },
    { key: 'users', label: isAr ? `المستخدمون (${users.length})` : `Users (${users.length})`, Icon: Users },
    { key: 'games', label: isAr ? 'الألعاب' : 'Games', Icon: Gamepad2 },
    { key: 'settings', label: isAr ? 'الإعدادات' : 'Settings', Icon: Settings },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-sky-400/20 glass-panel p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-purple-600 text-white">
            <Shield className="h-5.5 w-5.5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-white sm:text-2xl">
              {isAr ? 'لوحة تحكم المدير' : 'Admin Control Panel'}
            </h1>
            <p className="text-xs text-slate-400">
              {isAr ? 'تحكم كامل في الألعاب والمستخدمين والاشتراكات والإعدادات' : 'Manage games, users, subscriptions, and settings'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loadingData}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#0b1226] px-3.5 text-xs font-semibold text-slate-100 hover:border-sky-400/40"
          >
            <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] items-center rounded-xl bg-slate-800 px-4 text-xs font-semibold text-white hover:bg-slate-700"
          >
            {isAr ? 'العودة للتطبيق' : 'Back to App'}
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
            toast.ok
              ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
              : 'border-rose-400/30 bg-rose-500/12 text-rose-200'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="shelf-scroll flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors sm:text-sm ${
              tab === key
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-slate-400/16 bg-[#0b1226]/70 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-400/16 glass-panel p-5">
            <p className="text-xs text-slate-400">{isAr ? 'إجمالي المستخدمين' : 'Total Users'}</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-white">{users.length}</p>
          </div>
          <div className="rounded-2xl border border-emerald-400/20 glass-panel p-5">
            <p className="text-xs text-emerald-300">{isAr ? 'المشتركون النشطون' : 'Active Subscribers'}</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-white">{activeSubscribersCount}</p>
          </div>
          <div className="rounded-2xl border border-amber-400/20 glass-panel p-5">
            <p className="text-xs text-amber-300">{isAr ? 'طلبات قيد المراجعة' : 'Pending Requests'}</p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-white">{pendingRequestsCount}</p>
          </div>
          <div className="rounded-2xl border border-sky-400/20 glass-panel p-5">
            <p className="text-xs text-sky-300">
              {isAr ? 'الإيراد الأسبوعي المتوقع' : 'Est. Weekly Revenue'}
            </p>
            <p className="mt-2 text-3xl font-extrabold tabular-nums text-white">
              {estimatedWeeklyRevenue} <span className="text-sm font-bold text-slate-300">EGP</span>
            </p>
          </div>
          <div className="rounded-2xl border border-slate-400/16 glass-panel p-5 sm:col-span-2 lg:col-span-4">
            <p className="text-sm font-semibold text-white">
              {isAr ? 'ملخص الإعدادات الحالية' : 'Current Configuration'}
            </p>
            <p className="mt-1 text-xs text-slate-300">
              {isAr
                ? `الاشتراك: ${appConfig.subscriptionPriceEgp} جنيه كل ${appConfig.subscriptionDays} أيام · قفل الألعاب للمشتركين: ${
                    appConfig.subscriptionRequired ? 'مفعّل' : 'متوقف (الكل مجاني)'
                  } · ألعاب مجانية للمعاينة: ${appConfig.freeGamesCount} · إجمالي الألعاب: ${
                    games.length
                  } · وضع الصيانة: ${appConfig.maintenanceMode ? 'مفعّل' : 'متوقف'}`
                : `Plan: ${appConfig.subscriptionPriceEgp} EGP / ${appConfig.subscriptionDays} days · Subscription Gate: ${
                    appConfig.subscriptionRequired ? 'ON' : 'OFF'
                  } · Free preview: ${appConfig.freeGamesCount} · Total games: ${games.length}`}
            </p>
          </div>
        </div>
      )}

      {/* SUBSCRIPTION REQUESTS */}
      {tab === 'requests' && (
        <div className="space-y-3">
          {requests.length === 0 ? (
            <div className="rounded-2xl border border-slate-400/16 glass-panel p-10 text-center text-sm text-slate-400">
              {isAr ? 'لا توجد طلبات اشتراك حاليًا.' : 'No subscription requests yet.'}
            </div>
          ) : (
            requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-400/16 glass-panel p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{req.userName}</span>
                    <span dir="ltr" className="text-slate-400">{req.userEmail}</span>
                    <span
                      className={`rounded-lg px-2 py-0.5 font-semibold ${
                        req.status === 'approved'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : req.status === 'rejected'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {req.status === 'approved'
                        ? isAr ? 'مقبول' : 'Approved'
                        : req.status === 'rejected'
                        ? isAr ? 'مرفوض' : 'Rejected'
                        : isAr ? 'قيد المراجعة' : 'Pending'}
                    </span>
                  </div>
                  <p dir="ltr" className="font-mono text-sky-300">
                    {req.amountEgp} EGP / {req.durationDays}d · {req.paymentMethod} · Ref: {req.transferRef}
                    {req.senderNumber ? ` · Phone: ${req.senderNumber}` : ''}
                  </p>
                </div>

                {req.status === 'pending' && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReviewRequest(req, 'approved')}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{isAr ? 'موافقة وتفعيل' : 'Approve'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewRequest(req, 'rejected')}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-600/85 px-3.5 text-xs font-bold text-white hover:bg-rose-500"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>{isAr ? 'رفض' : 'Reject'}</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* USERS */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={isAr ? 'ابحث بالاسم أو البريد...' : 'Search by name or email...'}
              className="w-full rounded-xl border border-slate-400/20 bg-[#0b1226] py-2.5 ps-10 pe-4 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            {filteredUsers.map((u) => {
              const active = isSubscriptionActive(u);
              return (
                <div
                  key={u.uid}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-400/16 glass-panel p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {u.photoURL ? (
                      <img
                        src={u.photoURL}
                        alt={u.displayName}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sm font-bold text-sky-300">
                        {u.displayName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white">{u.displayName}</span>
                        {u.role === 'admin' && (
                          <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-bold text-purple-300">
                            ADMIN
                          </span>
                        )}
                        {active && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            VIP
                          </span>
                        )}
                        {u.banned && (
                          <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                            {isAr ? 'محظور' : 'BANNED'}
                          </span>
                        )}
                      </div>
                      <p dir="ltr" className="truncate text-xs text-slate-400">
                        {u.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSetSubscription(u, appConfig.subscriptionDays)}
                      className="rounded-xl bg-emerald-600/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      {isAr ? `+${appConfig.subscriptionDays} أيام VIP` : `+${appConfig.subscriptionDays}d VIP`}
                    </button>
                    {active && (
                      <button
                        type="button"
                        onClick={() => void handleSetSubscription(u, 0)}
                        className="rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                      >
                        {isAr ? 'إلغاء الاشتراك' : 'Revoke VIP'}
                      </button>
                    )}
                    {u.uid !== user?.uid && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleToggleAdmin(u)}
                          className="rounded-xl border border-purple-400/30 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/25"
                        >
                          {u.role === 'admin'
                            ? isAr ? 'إزالة الأدمن' : 'Demote'
                            : isAr ? 'جعله أدمن' : 'Make Admin'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleBan(u)}
                          className="flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>{u.banned ? (isAr ? 'فك الحظر' : 'Unban') : isAr ? 'حظر' : 'Ban'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* GAMES CONTROL */}
      {tab === 'games' && (
        <div className="space-y-6">
          {/* Add Custom Game */}
          <form
            onSubmit={handleAddCustomGame}
            className="space-y-4 rounded-2xl border border-sky-400/20 glass-panel p-5"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Plus className="h-4.5 w-4.5 text-sky-400" />
              <span>{isAr ? 'إضافة لعبة جديدة لقاعدة البيانات' : 'Add New Custom Game'}</span>
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                required
                placeholder={isAr ? 'اسم اللعبة' : 'Game Name'}
                value={newGame.name}
                onChange={(e) => setNewGame((p) => ({ ...p, name: e.target.value }))}
                className="rounded-xl border border-slate-400/20 bg-[#0b1226] px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
              <select
                value={newGame.category}
                onChange={(e) => setNewGame((p) => ({ ...p, category: e.target.value as GameCategory }))}
                className="rounded-xl border border-slate-400/20 bg-[#0b1226] px-3 py-2 text-sm text-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder={isAr ? 'النوع (Genre)' : 'Genre'}
                value={newGame.genre}
                onChange={(e) => setNewGame((p) => ({ ...p, genre: e.target.value }))}
                className="rounded-xl border border-slate-400/20 bg-[#0b1226] px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
              <input
                type="url"
                required
                dir="ltr"
                placeholder="Cover URL (https://...)"
                value={newGame.coverImage}
                onChange={(e) => setNewGame((p) => ({ ...p, coverImage: e.target.value }))}
                className="rounded-xl border border-slate-400/20 bg-[#0b1226] px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
              <input
                type="url"
                required
                dir="ltr"
                placeholder="Embed URL (https://...)"
                value={newGame.embedUrl}
                onChange={(e) => setNewGame((p) => ({ ...p, embedUrl: e.target.value }))}
                className="rounded-xl border border-slate-400/20 bg-[#0b1226] px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
              <input
                type="text"
                placeholder={isAr ? 'وصف مختصر' : 'Short description'}
                value={newGame.description}
                onChange={(e) => setNewGame((p) => ({ ...p, description: e.target.value }))}
                className="rounded-xl border border-slate-400/20 bg-[#0b1226] px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-200">
              {(['isPopular', 'isFree', 'isGta', 'isRealistic'] as const).map((flag) => (
                <label key={flag} className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newGame[flag]}
                    onChange={(e) => setNewGame((p) => ({ ...p, [flag]: e.target.checked }))}
                    className="h-4 w-4 accent-sky-500"
                  />
                  <span>
                    {flag === 'isPopular'
                      ? isAr ? 'مميزة' : 'Popular'
                      : flag === 'isFree'
                      ? isAr ? 'مجانية' : 'Free'
                      : flag === 'isGta'
                      ? 'GTA'
                      : isAr ? 'واقعية' : 'Realistic'}
                  </span>
                </label>
              ))}
              <button
                type="submit"
                disabled={addingGame}
                className="ms-auto flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 px-5 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إضافة اللعبة' : 'Add Game'}</span>
              </button>
            </div>
          </form>

          {/* Custom Games List */}
          {customGames.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-sky-300">
                {isAr ? 'الألعاب المضافة من لوحة التحكم' : 'Custom Games Added'}
              </h3>
              {customGames.map((cg) => (
                <div
                  key={cg.slug}
                  className="flex items-center justify-between gap-3 rounded-xl border border-sky-400/20 bg-[#0b1226] px-4 py-2.5 text-xs"
                >
                  <span dir="ltr" className="font-bold text-white">
                    {cg.name} ({cg.category})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCustomGame(cg.slug)}
                    className="flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-rose-300 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isAr ? 'حذف' : 'Delete'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Built-in Games Override Control */}
          <div className="space-y-3">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={gameSearch}
                onChange={(e) => setGameSearch(e.target.value)}
                placeholder={isAr ? 'ابحث في الألعاب لإدارتها...' : 'Search games to manage...'}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1226] py-2.5 ps-10 pe-4 text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-2">
              {filteredGames.map((g) => {
                const ov = gameOverrides[g.slug];
                const hidden = ov?.hidden ?? false;
                const isFree = ov?.isFree ?? false;
                const isPop = ov?.isPopular ?? Boolean(g.isPopular);
                return (
                  <div
                    key={g.slug}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-400/14 glass-panel px-4 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={g.coverImage}
                        alt={g.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-9 w-12 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p dir="ltr" className="truncate font-bold text-white">
                          {g.name}
                        </p>
                        <p className="text-[11px] text-slate-400">{g.category}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleGameOverride(g, 'isFree')}
                        className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                          isFree ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {isFree ? (isAr ? 'مجانية' : 'Free') : 'VIP'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleGameOverride(g, 'isPopular')}
                        className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                          isPop ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {isAr ? 'مميزة' : 'Popular'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleGameOverride(g, 'hidden')}
                        className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold ${
                          hidden ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        <span>{hidden ? (isAr ? 'مخفية' : 'Hidden') : isAr ? 'ظاهرة' : 'Visible'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-4 rounded-2xl border border-slate-400/18 glass-panel p-5 sm:p-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {isAr ? 'سعر الاشتراك (جنيه مصري)' : 'Subscription Price (EGP)'}
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={cfgForm.subscriptionPriceEgp}
                onChange={(e) =>
                  setCfgForm((p) => ({ ...p, subscriptionPriceEgp: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1226] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {isAr ? 'مدة الاشتراك (أيام)' : 'Subscription Duration (Days)'}
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={cfgForm.subscriptionDays}
                onChange={(e) =>
                  setCfgForm((p) => ({ ...p, subscriptionDays: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1226] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {isAr ? 'عدد الألعاب المجانية للمعاينة' : 'Free Preview Games Count'}
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={cfgForm.freeGamesCount}
                onChange={(e) =>
                  setCfgForm((p) => ({ ...p, freeGamesCount: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1226] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {isAr ? 'رقم فودافون كاش' : 'Vodafone Cash Number'}
              </label>
              <input
                type="text"
                dir="ltr"
                maxLength={40}
                value={cfgForm.vodafoneCashNumber}
                onChange={(e) =>
                  setCfgForm((p) => ({ ...p, vodafoneCashNumber: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1226] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-300">InstaPay Handle</label>
              <input
                type="text"
                dir="ltr"
                maxLength={80}
                value={cfgForm.instapayHandle}
                onChange={(e) => setCfgForm((p) => ({ ...p, instapayHandle: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1226] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-300">
                {isAr ? 'شريط الإعلانات العلوي (اختياري)' : 'Top Announcement Banner (optional)'}
              </label>
              <input
                type="text"
                maxLength={300}
                value={cfgForm.announcementText}
                onChange={(e) => setCfgForm((p) => ({ ...p, announcementText: e.target.value }))}
                placeholder={isAr ? 'مثال: عرض خاص هذا الأسبوع!' : 'e.g. Special weekend event!'}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1226] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2 text-sm text-slate-200">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.subscriptionRequired}
                onChange={(e) =>
                  setCfgForm((p) => ({ ...p, subscriptionRequired: e.target.checked }))
                }
                className="h-4.5 w-4.5 accent-sky-500"
              />
              <span>
                {isAr ? 'تفعيل قفل الألعاب للمشتركين فقط' : 'Require subscription to play full library'}
              </span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={cfgForm.maintenanceMode}
                onChange={(e) => setCfgForm((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                className="h-4.5 w-4.5 accent-rose-500"
              />
              <span>{isAr ? 'وضع الصيانة' : 'Maintenance Mode'}</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingCfg}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-purple-600 px-8 text-sm font-bold text-white"
          >
            <Save className="h-4 w-4" />
            <span>
              {savingCfg
                ? isAr ? 'جاري الحفظ...' : 'Saving...'
                : isAr ? 'حفظ جميع الإعدادات' : 'Save Settings'}
            </span>
          </button>
        </form>
      )}
    </div>
  );
};

function queryLimitUsers() {
  return query(collection(db, 'users'), limit(200));
}

function queryLimitRequests() {
  return query(collection(db, 'subscriptionRequests'), limit(200));
}
