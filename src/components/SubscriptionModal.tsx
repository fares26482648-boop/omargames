import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../lib/AuthContext';
import type { Language } from '../types/game';
import type { PaymentMethod } from '../types/app';
import { GoogleMark } from './Header';

interface SubscriptionModalProps {
  open: boolean;
  lang: Language;
  lockedGameName?: string;
  onClose: () => void;
}

const PAYMENT_OPTIONS: Array<{ key: PaymentMethod; ar: string; en: string }> = [
  { key: 'vodafone_cash', ar: 'فودافون كاش', en: 'Vodafone Cash' },
  { key: 'instapay', ar: 'إنستا باي (InstaPay)', en: 'InstaPay' },
  { key: 'orange_cash', ar: 'أورنج كاش', en: 'Orange Cash' },
  { key: 'etisalat_cash', ar: 'اتصالات كاش', en: 'Etisalat Cash' },
];

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  open,
  lang,
  lockedGameName,
  onClose,
}) => {
  const {
    user,
    profile,
    isAdmin,
    hasActiveSubscription,
    appConfig,
    myRequests,
    signInWithGoogle,
    authLoading,
    authError,
    refreshMyRequests,
  } = useAuth();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('vodafone_cash');
  const [transferRef, setTransferRef] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const price = appConfig.subscriptionPriceEgp;
  const days = appConfig.subscriptionDays;
  const isAr = lang === 'ar';

  const handleCopy = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!user || !user.email || !user.emailVerified) {
      setFeedback({
        ok: false,
        text: isAr ? 'يرجى تسجيل الدخول بحساب جوجل أولاً.' : 'Please sign in with Google first.',
      });
      return;
    }

    const cleanRef = transferRef.trim();
    const cleanPhone = senderNumber.trim();
    if (cleanRef.length < 4 || cleanRef.length > 100) {
      setFeedback({
        ok: false,
        text: isAr
          ? 'يرجى إدخال رقم العملية أو المرجع (4 أحرف على الأقل).'
          : 'Please enter a valid transfer reference (min 4 characters).',
      });
      return;
    }

    setSubmitting(true);
    const requestId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const reqPath = `subscriptionRequests/${requestId}`;
    try {
      await setDoc(doc(db, 'subscriptionRequests', requestId), {
        id: requestId,
        userId: user.uid,
        userEmail: user.email.slice(0, 254),
        userName: (profile?.displayName || user.displayName || user.email.split('@')[0]).slice(
          0,
          100
        ),
        planId: 'weekly_30_egp',
        amountEgp: price,
        durationDays: days,
        paymentMethod,
        transferRef: cleanRef,
        senderNumber: cleanPhone.slice(0, 32),
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTransferRef('');
      setSenderNumber('');
      setFeedback({
        ok: true,
        text: isAr
          ? 'تم إرسال طلب الاشتراك بنجاح! سيتم التفعيل فور مراجعة التحويل من الإدارة.'
          : 'Request sent! Your subscription will activate once verified by the admin.',
      });
      await refreshMyRequests();
    } catch (err) {
      console.error(err);
      try {
        handleFirestoreError(err, OperationType.CREATE, reqPath);
      } catch {
        setFeedback({
          ok: false,
          text: isAr
            ? 'تعذر إرسال الطلب حاليًا. يرجى التأكد من البيانات والمحاولة مرة أخرى.'
            : 'Unable to submit request right now. Please try again.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formattedExpiry = (() => {
    if (!profile?.subscriptionExpiresAt) return '';
    try {
      return new Intl.DateTimeFormat(isAr ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(profile.subscriptionExpiresAt));
    } catch {
      return profile.subscriptionExpiresAt;
    }
  })();

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'الاشتراك الأسبوعي' : 'Weekly Subscription'}
    >
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-sky-400/22 bg-[#080e1d] p-5 shadow-[0_30px_90px_rgba(0,0,0,0.88)] sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label={isAr ? 'إغلاق' : 'Close'}
          className="absolute end-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-400/20 bg-[#0d152a] text-slate-300 transition-colors hover:border-sky-400/40 hover:text-white"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {/* Plan Header */}
        <div className="mb-5 flex items-start gap-3.5 pe-12">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white shadow-[0_0_25px_rgba(245,158,11,0.4)]">
            <Crown className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-white sm:text-2xl">
              {isAr ? 'الاشتراك الأسبوعي الشامل' : 'Weekly VIP Pass'}
            </h2>
            <p className="mt-0.5 text-sm text-slate-300">
              {isAr
                ? `افتح جميع الألعاب بدون قيود لمدة ${days} أيام`
                : `Unlock the entire games library for ${days} days`}
            </p>
          </div>
        </div>

        {lockedGameName && !hasActiveSubscription && (
          <div className="mb-4 rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-200 sm:text-sm">
            {isAr
              ? `لعبة "${lockedGameName}" مخصصة للمشتركين. فعّل اشتراكك الآن لفتح جميع الألعاب.`
              : `"${lockedGameName}" requires an active weekly pass.`}
          </div>
        )}

        {/* Pricing Card */}
        <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-sky-400/22 bg-gradient-to-r from-sky-500/12 via-indigo-500/12 to-purple-500/12 p-4">
          <div>
            <p className="text-xs font-semibold text-sky-300">
              {isAr ? 'اشتراك أسبوعي مرن' : 'Weekly Access Plan'}
            </p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold tabular-nums text-white">{price}</span>
              <span className="text-sm font-bold text-slate-200">
                {isAr ? `جنيه / ${days} أيام` : `EGP / ${days} days`}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 text-[11px] font-medium text-emerald-300">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              {isAr ? 'تشغيل كامل للمكتبة' : 'Full library'}
            </span>
            <span className="inline-flex items-center gap-1 text-sky-200">
              {isAr ? 'بدون تجديد تلقائي' : 'No auto-charge'}
            </span>
          </div>
        </div>

        {/* Status / Actions */}
        {!user ? (
          <div className="space-y-4 rounded-2xl border border-slate-400/18 bg-[#0c1428] p-5 text-center">
            <p className="text-sm text-slate-200">
              {isAr
                ? 'سجّل الدخول بحساب جوجل أولاً لربط اشتراكك وحفظ مفضلاتك وألعابك.'
                : 'Sign in with Google first to link your subscription and sync your library.'}
            </p>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authLoading}
              className="mx-auto flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-white px-6 text-sm font-bold text-slate-900 shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
            >
              <GoogleMark className="h-4.5 w-4.5" />
              <span>
                {authLoading
                  ? isAr
                    ? 'جاري تسجيل الدخول...'
                    : 'Signing in...'
                  : isAr
                  ? 'تسجيل الدخول بحساب جوجل'
                  : 'Sign in with Google'}
              </span>
            </button>
            {authError && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-start text-xs leading-relaxed text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}
          </div>
        ) : hasActiveSubscription ? (
          <div className="space-y-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
            <h3 className="text-lg font-bold text-white">
              {isAdmin
                ? isAr
                  ? 'حساب المدير مفعّل بالكامل'
                  : 'Admin Full Access Active'
                : isAr
                ? 'اشتراكك نشط الآن!'
                : 'Your subscription is active!'}
            </h3>
            {!isAdmin && formattedExpiry && (
              <p className="text-xs text-emerald-200 tabular-nums">
                {isAr ? `صالح حتى: ${formattedExpiry}` : `Valid until: ${formattedExpiry}`}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Transfer Instructions */}
            <div className="space-y-2.5 rounded-2xl border border-slate-400/16 bg-[#0c1428] p-4">
              <p className="text-xs font-bold text-sky-300">
                {isAr
                  ? `1. حوّل مبلغ ${price} جنيه إلى أحد الحسابات التالية:`
                  : `1. Transfer ${price} EGP to one of the accounts below:`}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-400/14 bg-[#070c18] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">
                      {isAr ? 'فودافون كاش / محافظ' : 'Vodafone Cash'}
                    </p>
                    <p dir="ltr" className="truncate font-mono text-sm font-bold text-white">
                      {appConfig.vodafoneCashNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(appConfig.vodafoneCashNumber, 'vc')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-sky-500/20 hover:text-sky-300"
                    title={isAr ? 'نسخ' : 'Copy'}
                    aria-label={isAr ? 'نسخ رقم فودافون كاش' : 'Copy Vodafone Cash number'}
                  >
                    {copiedKey === 'vc' ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-400/14 bg-[#070c18] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">InstaPay</p>
                    <p dir="ltr" className="truncate font-mono text-xs font-bold text-white">
                      {appConfig.instapayHandle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(appConfig.instapayHandle, 'ip')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-sky-500/20 hover:text-sky-300"
                    title={isAr ? 'نسخ' : 'Copy'}
                    aria-label={isAr ? 'نسخ عنوان InstaPay' : 'Copy InstaPay handle'}
                  >
                    {copiedKey === 'ip' ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                {isAr
                  ? 'ملاحظة: يتم التفعيل بعد مراجعة الإدارة لرقم عملية التحويل. لتفعيل الدفع التلقائي بالبطاقة، يلزم ربط بوابة دفع مرخصة مثل Paymob أو Stripe.'
                  : 'Note: Access is activated after the admin verifies your transfer reference. Automated card charging requires connecting a live payment gateway (Paymob/Stripe).'}
              </p>
            </div>

            {/* Submit Transfer Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <p className="text-xs font-bold text-sky-300">
                {isAr ? '2. أدخل بيانات التحويل للتفعيل السريع:' : '2. Submit your transfer details:'}
              </p>

              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPaymentMethod(opt.key)}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      paymentMethod === opt.key
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : 'border-slate-400/18 bg-[#0c1428] text-slate-300 hover:border-slate-300/35'
                    }`}
                  >
                    {isAr ? opt.ar : opt.en}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <label htmlFor="sub-transfer-ref" className="block text-xs font-medium text-slate-300">
                  {isAr ? 'رقم العملية / المرجع *' : 'Transfer Reference ID *'}
                </label>
                <input
                  id="sub-transfer-ref"
                  type="text"
                  required
                  minLength={4}
                  maxLength={100}
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  placeholder={isAr ? 'مثال: TXN123456789' : 'e.g. TXN123456789'}
                  className="w-full rounded-xl border border-slate-400/20 bg-[#0c1428] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="sub-sender-phone" className="block text-xs font-medium text-slate-300">
                  {isAr ? 'رقم الهاتف المحوَّل منه (اختياري)' : 'Sender Phone Number (optional)'}
                </label>
                <input
                  id="sub-sender-phone"
                  type="tel"
                  maxLength={32}
                  dir="ltr"
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder="010xxxxxxxx"
                  className="w-full rounded-xl border border-slate-400/20 bg-[#0c1428] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              {feedback && (
                <div
                  role="status"
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    feedback.ok
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-sm font-bold text-white shadow-[0_10px_30px_-8px_rgba(245,158,11,0.55)] transition-opacity hover:opacity-95 disabled:opacity-60"
              >
                <Crown className="h-4.5 w-4.5" />
                <span>
                  {submitting
                    ? isAr
                      ? 'جاري إرسال الطلب...'
                      : 'Submitting...'
                    : isAr
                    ? `إرسال طلب الاشتراك (${price} جنيه / ${days} أيام)`
                    : `Request Weekly Pass (${price} EGP / ${days} days)`}
                </span>
              </button>
            </form>
          </div>
        )}

        {/* User's Subscription Request History */}
        {user && myRequests.length > 0 && (
          <div className="mt-6 space-y-2 border-t border-slate-400/14 pt-5">
            <h3 className="text-xs font-bold text-slate-300">
              {isAr ? 'طلباتك السابقة' : 'Your Previous Requests'}
            </h3>
            <div className="space-y-2">
              {myRequests.slice(0, 5).map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-400/14 bg-[#0c1428] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p dir="ltr" className="truncate font-mono font-semibold text-white">
                      {req.transferRef} · {req.amountEgp} EGP
                    </p>
                    {req.adminNote && (
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">{req.adminNote}</p>
                    )}
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold ${
                      req.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : req.status === 'rejected'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {req.status === 'approved' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : req.status === 'rejected' ? (
                      <XCircle className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    {req.status === 'approved'
                      ? isAr
                        ? 'مقبول'
                        : 'Approved'
                      : req.status === 'rejected'
                      ? isAr
                        ? 'مرفوض'
                        : 'Rejected'
                      : isAr
                      ? 'قيد المراجعة'
                      : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
