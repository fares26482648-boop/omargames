import type { GameCategory } from './game';

export const ADMIN_BOOTSTRAP_EMAIL = 'fares26482648@gmail.com';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: 'user' | 'admin';
  subscriptionStatus: 'free' | 'active' | 'expired';
  subscriptionExpiresAt: string;
  banned: boolean;
  favorites: string[];
  recentSlugs: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentMethod =
  | 'vodafone_cash'
  | 'instapay'
  | 'orange_cash'
  | 'etisalat_cash';

export interface SubscriptionRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  planId: 'weekly_30_egp';
  amountEgp: number;
  durationDays: number;
  paymentMethod: PaymentMethod;
  transferRef: string;
  senderNumber: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppConfig {
  subscriptionPriceEgp: number;
  subscriptionDays: number;
  subscriptionRequired: boolean;
  freeGamesCount: number;
  vodafoneCashNumber: string;
  instapayHandle: string;
  announcementText: string;
  maintenanceMode: boolean;
  updatedAt?: unknown;
}

export const DEFAULT_APP_CONFIG: AppConfig = {
  subscriptionPriceEgp: 30,
  subscriptionDays: 7,
  subscriptionRequired: true,
  freeGamesCount: 5,
  vodafoneCashNumber: '01000000000',
  instapayHandle: 'omar.emulator@instapay',
  announcementText: '',
  maintenanceMode: false,
};

export interface GameOverride {
  slug: string;
  hidden: boolean;
  isFree: boolean;
  isPopular: boolean;
  isGta: boolean;
  isRealistic: boolean;
  customName: string;
  updatedAt?: unknown;
}

export interface CustomGame {
  slug: string;
  name: string;
  description: string;
  category: GameCategory;
  genre: string;
  coverImage: string;
  embedUrl: string;
  isPopular: boolean;
  isGta: boolean;
  isRealistic: boolean;
  isFree: boolean;
  hidden: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function isSubscriptionActive(profile: UserProfile | null): boolean {
  if (!profile) return false;
  if (profile.subscriptionStatus !== 'active') return false;
  if (!profile.subscriptionExpiresAt) return false;
  const expiresMs = Date.parse(profile.subscriptionExpiresAt);
  return Number.isFinite(expiresMs) && expiresMs > Date.now();
}
