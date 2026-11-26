import type { Timestamp } from 'firebase/firestore';

export type Shiur =
  | "שיעור א'"
  | "שיעור ב'"
  | "שיעור ג'"
  | "שיעור ד'"
  | "שיעור ה'"
  | "שיעור ו'"
  | 'שונות'
  | "שיעור ה'+";
export type Seder = 'בוקר' | 'צהריים' | 'ערב';
export type SwipeDirection = 'like' | 'pass' | 'superlike';
export type NotificationType = 'incoming_like' | 'incoming_superlike' | 'match';
export type NotificationStatus = 'pending' | 'accepted' | 'declined' | 'read';

export type ActiveTab = 'discover' | 'notifications' | 'matches' | 'leaderboard' | 'profile' | 'admin';

export interface StudentProfile {
  uid: string;
  displayName: string;
  shiur: Shiur;
  sedarim: Seder[];
  coffeeLevel: number;
  tefilaPunctuality: string;
  learningStyle: string;
  favoriteMasechet: string;
  bio: string;
  photoUrl: string;
  isAdminAce: boolean;
  aceTitle: string;
  aceVoteCount: number;
  likesReceivedCount: number;
  superLikesReceivedCount: number;
  lastSuperLikeDate: string;
  isDemo: boolean;
  isActive: boolean;
  availableNow?: boolean;
  claimedByUid?: string;
  claimedFromUid?: string;
  tags?: string[];
  lastActiveAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SwipeRecord {
  id: string;
  fromUid: string;
  toUid: string;
  direction: SwipeDirection;
  createdAt?: Timestamp | null;
}

export interface AceVoteRecord {
  id: string;
  voterUid: string;
  targetUid: string;
  createdAt?: Timestamp | null;
}

export interface NotificationRecord {
  id: string;
  toUid: string;
  fromUid: string;
  fromName: string;
  fromShiur: string;
  fromPhotoUrl: string;
  type: NotificationType;
  status: NotificationStatus;
  matchId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MatchRecord {
  id: string;
  userA: string;
  userB: string;
  participants: string[];
  isSuperMatch: boolean;
  lastMessageText: string;
  lastMessageAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChatMessageRecord {
  id: string;
  matchId: string;
  senderUid: string;
  senderName: string;
  participants: string[];
  text: string;
  messageType?: 'text' | 'voice';
  audioData?: string;
  audioDurationSec?: number;
  createdAt?: Timestamp | null;
}

export interface AnonymousReviewRecord {
  id: string;
  targetUid: string;
  rating: number;
  tags: string[];
  quote: string;
  createdAt?: Timestamp | null;
}

export interface PersonalCardMarkRecord {
  ownerUid: string;
  targetUid: string;
  tags: string[];
  note: string;
  updatedAt?: Timestamp | null;
}

export interface DeckFilters {
  shiurs: Shiur[];
  seder: Seder | 'הכל';
  acesOnly: boolean;
  availableNowOnly: boolean;
  masechet: string;
  learningStyle: string;
  sortBy: 'default' | 'compatibility' | 'lastActive';
}

/**
 * Verbatim validation constants synchronized with firebase-blueprint.json & firestore.rules
 */
export const BLUEPRINT_LIMITS = {
  displayNameMin: 2,
  displayNameMax: 60,
  tefilaMin: 2,
  tefilaMax: 48,
  learningStyleMin: 2,
  learningStyleMax: 48,
  masechetMin: 2,
  masechetMax: 48,
  bioMin: 4,
  bioMax: 260,
  photoUrlMax: 65000,
  aceTitleMax: 48,
  messageMin: 1,
  messageMax: 500,
  audioDataMax: 350000,
  voiceMaxDurationSec: 30,
  reviewQuoteMax: 120,
  cardMarkNoteMax: 120,
  profileTagsMax: 5,
  tagMaxLength: 60,
} as const;

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function makeSortedMatchId(uid1: string, uid2: string): [string, string, string] {
  if (uid1 < uid2) {
    return [`${uid1}_${uid2}`, uid1, uid2];
  }
  return [`${uid2}_${uid1}`, uid2, uid1];
}
