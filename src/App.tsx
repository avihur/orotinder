import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  Award,
  Bell,
  BookOpen,
  Flame,
  HelpCircle,
  MessageSquare,
  Moon,
  Radio,
  Shield,
  Star,
  Sun,
  Sunrise,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AuthLanding } from './components/AuthLanding';
import { ClaimCardModal } from './components/ClaimCardModal';
import { InstallGateModal } from './components/InstallGateModal';
import { InstructionsModal } from './components/InstructionsModal';
import { LeaderboardView } from './components/LeaderboardView';
import { MatchCelebrationModal } from './components/MatchCelebrationModal';
import { MatchesChatView } from './components/MatchesChatView';
import { NotificationsView } from './components/NotificationsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SwipeDeck } from './components/SwipeDeck';
import {
  calculateChavrutaCompatibility,
  DEMO_STUDENTS,
  DEMO_STUDENT_UIDS,
  getStudentLastActiveMs,
  isAnyAce,
  isLegacySeededBio,
  matchesShiursFilter,
  type DemoStudentSeed,
} from './constants/yeshivaData';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isBootstrappedAdminEmail,
  OperationType,
} from './firebase';
import { useBrowserNotifications } from './hooks/useBrowserNotifications';
import { useMorningCheckin } from './hooks/useMorningCheckin';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  adminClearDemoStudents,
  adminCreateStudentCard,
  adminDeleteStudentCard,
  adminResetAllAdditions,
  adminResetAllAces,
  adminSeedDemoStudents,
  adminSimulateIncomingLike,
  adminUpdateAceStatus,
  adminUpdateStudentCard,
  claimStudentCard,
  performSwipe,
  removeSwipe,
  resetMyPasses,
  respondToNotification,
  toggleAceVote,
  toggleMyAvailableNow,
  touchMyLastActive,
  upsertMyProfile,
  type ProfileFormInput,
} from './services/chavrutaService';
import {
  getTodayDateKey,
  type AceVoteRecord,
  type ActiveTab,
  type DeckFilters,
  type MatchRecord,
  type NotificationRecord,
  type StudentProfile,
  type SwipeDirection,
  type SwipeRecord,
} from './types';

interface CelebrationState {
  peer: StudentProfile;
  matchId: string;
  isSuperMatch: boolean;
}

const INSTALL_DONE_STORAGE_PREFIX = 'chavrutinder_install_done_v2_';
const INSTRUCTIONS_SEEN_STORAGE_PREFIX = 'chavrutinder_tutorial_v2_';
const DARK_MODE_STORAGE_KEY = 'chavrutinder_dark_mode_v1';
const CLAIM_UID_STORAGE_KEY = 'chavrutinder_claim_uid_v1';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [preselectedClaimUid, setPreselectedClaimUid] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.sessionStorage.getItem(CLAIM_UID_STORAGE_KEY) || '';
  });
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(DARK_MODE_STORAGE_KEY) === '1';
  });

  // Post-login PWA install gate & instructions tutorial state (per signed-in user)
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [installConfirmed, setInstallConfirmed] = useState<boolean>(false);
  const [instructionsSeen, setInstructionsSeen] = useState<boolean>(false);
  const [dismissedInstructionsThisVisit, setDismissedInstructionsThisVisit] =
    useState<boolean>(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [showLandingInstructions, setShowLandingInstructions] = useState(false);

  // Live Firestore collections
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [mySwipes, setMySwipes] = useState<SwipeRecord[]>([]);
  const [myAceVotes, setMyAceVotes] = useState<AceVoteRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [profileLoaded, setProfileLoaded] = useState(false);

  // UI state
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  const [editingProfile, setEditingProfile] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<CelebrationState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [filters, setFilters] = useState<DeckFilters>({
    shiurs: [],
    seder: 'הכל',
    acesOnly: false,
    availableNowOnly: false,
    masechet: 'הכל',
    learningStyle: 'הכל',
    sortBy: 'default',
  });

  // Sync Night Mode class and browser theme-color
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B111E' : '#F8F7F4');
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DARK_MODE_STORAGE_KEY, isDark ? '1' : '0');
    }
  }, [isDark]);

  const toggleDarkMode = () => setIsDark((prev) => !prev);

  const {
    isSupported: browserNotifSupported,
    permission: browserNotifPermission,
    requestPermission: requestBrowserNotifPermission,
    notify: fireBrowserNotification,
  } = useBrowserNotifications();

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadedRef = useRef(false);
  const autoSyncRosterRef = useRef(false);
  const lastActivePingRef = useRef<{ uid: string; at: number }>({ uid: '', at: 0 });

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const needsInstallGate = Boolean(user) && !isInstalled && !installConfirmed;
  const shouldShowInstructionsModal =
    Boolean(user) &&
    !needsInstallGate &&
    (showInstructions || !dismissedInstructionsThisVisit || !instructionsSeen);

  const handleInstallGateComplete = () => {
    if (user && typeof window !== 'undefined') {
      window.localStorage.setItem(`${INSTALL_DONE_STORAGE_PREFIX}${user.uid}`, '1');
    }
    setInstallConfirmed(true);
    setShowInstructions(true);
  };

  const handleCloseInstructions = () => {
    if (user && typeof window !== 'undefined') {
      window.localStorage.setItem(`${INSTRUCTIONS_SEEN_STORAGE_PREFIX}${user.uid}`, '1');
      setInstructionsSeen(true);
    }
    setDismissedInstructionsThisVisit(true);
    setShowInstructions(false);
  };

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        setIsAdmin(isBootstrappedAdminEmail(fbUser.email));
        setShowLandingInstructions(false);
        setDismissedInstructionsThisVisit(false);
        if (typeof window !== 'undefined') {
          setInstallConfirmed(
            window.localStorage.getItem(`${INSTALL_DONE_STORAGE_PREFIX}${fbUser.uid}`) === '1'
          );
          setInstructionsSeen(
            window.localStorage.getItem(`${INSTRUCTIONS_SEEN_STORAGE_PREFIX}${fbUser.uid}`) === '1'
          );
        }
      } else {
        setIsAdmin(false);
        setInstallConfirmed(false);
        setInstructionsSeen(false);
        setDismissedInstructionsThisVisit(false);
        setShowInstructions(false);
        setStudents([]);
        setMySwipes([]);
        setMyAceVotes([]);
        setNotifications([]);
        setMatches([]);
        setProfileLoaded(false);
        seenNotifIdsRef.current.clear();
        initialNotifLoadedRef.current = false;
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Live Firestore subscriptions (only when authenticated)
  useEffect(() => {
    if (!authReady || !user) return;

    // 1. Active Yeshiva Students
    const studentsQ = query(collection(db, 'students'), where('isActive', '==', true));
    const unsubStudents = onSnapshot(
      studentsQ,
      (snap) => {
        const list: StudentProfile[] = snap.docs.map((d) => ({
          uid: d.id,
          ...(d.data() as Omit<StudentProfile, 'uid'>),
        }));
        setStudents(list);
        setProfileLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'students')
    );

    // 2. My Outgoing Swipes
    const swipesQ = query(collection(db, 'swipes'), where('fromUid', '==', user.uid));
    const unsubSwipes = onSnapshot(
      swipesQ,
      (snap) => {
        setMySwipes(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SwipeRecord, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'swipes')
    );

    // 3. Real-Time Incoming Notifications
    const notifsQ = query(collection(db, 'notifications'), where('toUid', '==', user.uid));
    const unsubNotifs = onSnapshot(
      notifsQ,
      (snap) => {
        const list: NotificationRecord[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationRecord, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });

        // Fire real-time alert + browser notification for brand-new incoming items
        if (initialNotifLoadedRef.current) {
          for (const item of list) {
            if (!seenNotifIdsRef.current.has(item.id) && item.status === 'pending') {
              const title =
                item.type === 'incoming_superlike'
                  ? `הזמנה לסדר בוקר מ-${item.fromName}!`
                  : item.type === 'match'
                  ? `יש חברותא עם ${item.fromName}!`
                  : `${item.fromName} עשה עליך סוויפ ימינה`;
              const body =
                item.type === 'match'
                  ? 'היכנס לצ׳אט וקבעו מסכת ושעה.'
                  : 'היכנס עכשיו לאפליקציה כדי לאשר או לדלג בלחיצה.';
              showToast(title);
              void fireBrowserNotification(title, body, item.id);
            }
          }
        }
        seenNotifIdsRef.current = new Set(list.map((n) => n.id));
        initialNotifLoadedRef.current = true;
        setNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    // 4. My Ace Votes (daily 2-per-day limit tracking)
    const aceVotesQ = query(collection(db, 'aceVotes'), where('voterUid', '==', user.uid));
    const unsubAceVotes = onSnapshot(
      aceVotesQ,
      (snap) => {
        setMyAceVotes(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AceVoteRecord, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'aceVotes')
    );

    // 5. My Matches
    const matchesQ = query(
      collection(db, 'matches'),
      where('participants', 'array-contains', user.uid)
    );
    const unsubMatches = onSnapshot(
      matchesQ,
      (snap) => {
        const list: MatchRecord[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MatchRecord, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.lastMessageAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
            const tb = b.lastMessageAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setMatches(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'matches')
    );

    return () => {
      unsubStudents();
      unsubSwipes();
      unsubNotifs();
      unsubAceVotes();
      unsubMatches();
    };
  }, [authReady, user, fireBrowserNotification]);

  // Derived selectors
  const studentsByUid = useMemo(() => {
    const map = new Map<string, StudentProfile>();
    for (const s of students) map.set(s.uid, s);
    return map;
  }, [students]);

  const myProfile = useMemo(
    () => (user ? studentsByUid.get(user.uid) || null : null),
    [studentsByUid, user]
  );

  const pingMyLastActive = (force = false) => {
    if (!user || !myProfile) return;
    const now = Date.now();
    const minInterval = force ? 15_000 : 90_000;
    if (
      lastActivePingRef.current.uid === user.uid &&
      now - lastActivePingRef.current.at < minInterval
    ) {
      return;
    }
    lastActivePingRef.current = { uid: user.uid, at: now };
    void touchMyLastActive(user.uid);
  };

  useEffect(() => {
    if (!authReady || !user || !myProfile) return;
    pingMyLastActive(false);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        pingMyLastActive(false);
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pingMyLastActive(false);
      }
    }, 120_000);

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [authReady, user?.uid, Boolean(myProfile)]);

  const otherStudents = useMemo(
    () => (user ? students.filter((s) => s.uid !== user.uid) : []),
    [students, user]
  );

  const swipesByTargetUid = useMemo(() => {
    const map = new Map<string, SwipeRecord>();
    for (const s of mySwipes) map.set(s.toUid, s);
    return map;
  }, [mySwipes]);

  const matchesByPeerUid = useMemo(() => {
    const map = new Map<string, MatchRecord>();
    if (!user) return map;
    for (const m of matches) {
      const peerUid = m.userA === user.uid ? m.userB : m.userA;
      map.set(peerUid, m);
    }
    return map;
  }, [matches, user]);

  const swipedUids = useMemo(() => new Set(mySwipes.map((s) => s.toUid)), [mySwipes]);
  const passSwipes = useMemo(() => mySwipes.filter((s) => s.direction === 'pass'), [mySwipes]);
  const myAceVotedUids = useMemo(
    () => new Set(myAceVotes.map((v) => v.targetUid)),
    [myAceVotes]
  );
  const aceVotesUsedToday = useMemo(() => {
    const today = getTodayDateKey();
    return myAceVotes.filter((v) => {
      const dt = v.createdAt?.toDate?.();
      if (!dt) return true;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
      return key === today;
    }).length;
  }, [myAceVotes]);
  const remainingAceVotesToday = Math.max(0, 2 - aceVotesUsedToday);

  const pendingNotifications = useMemo(
    () => notifications.filter((n) => n.status === 'pending'),
    [notifications]
  );

  const demoStudents = useMemo(
    () => students.filter((s) => s.isDemo && !s.uid.startsWith('custom_')),
    [students]
  );
  const realDemoStudents = useMemo(
    () => demoStudents.filter((s) => DEMO_STUDENT_UIDS.has(s.uid)),
    [demoStudents]
  );
  const legacyDemoStudents = useMemo(
    () => demoStudents.filter((s) => !DEMO_STUDENT_UIDS.has(s.uid)),
    [demoStudents]
  );
  const legacyTextDemoStudents = useMemo(
    () =>
      realDemoStudents.filter(
        (s) => !s.claimedByUid && isLegacySeededBio(s.bio)
      ),
    [realDemoStudents]
  );

  // Automatically upgrade legacy demo cards (and convert old invented bios to unset placeholder) for admin
  useEffect(() => {
    if (!authReady || !user || !isAdmin || !profileLoaded) return;
    if (autoSyncRosterRef.current) return;

    const clearedFlag =
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem('chavrutinder_cleared_demo') === '1';

    const shouldUpgradeLegacy =
      legacyDemoStudents.length > 0 || legacyTextDemoStudents.length > 0;
    const shouldInitRoster = realDemoStudents.length === 0 && !clearedFlag;

    if (!shouldUpgradeLegacy && !shouldInitRoster) {
      autoSyncRosterRef.current = true;
      return;
    }

    autoSyncRosterRef.current = true;
    void adminSeedDemoStudents(students).then(({ added, removed }) => {
      if (added > 0 || removed > 0) {
        showToast(`כרטיסיות תלמידי הישיבה עודכנו (${DEMO_STUDENTS.length})!`);
      }
    });
  }, [
    authReady,
    user,
    isAdmin,
    profileLoaded,
    legacyDemoStudents.length,
    legacyTextDemoStudents.length,
    realDemoStudents.length,
    students,
  ]);

  const allAceStudents = useMemo(
    () =>
      students
        .filter((s) => isAnyAce(s))
        .sort((a, b) => b.likesReceivedCount - a.likesReceivedCount),
    [students]
  );

  const deckCards = useMemo(() => {
    if (!user) return [];
    return students
      .filter((s) => s.uid !== user.uid && !swipedUids.has(s.uid) && !matchesByPeerUid.has(s.uid))
      .filter((s) => matchesShiursFilter(s.shiur, filters.shiurs))
      .filter((s) => (filters.seder === 'הכל' ? true : s.sedarim.includes(filters.seder)))
      .filter((s) => (filters.acesOnly ? isAnyAce(s) : true))
      .filter((s) => (filters.availableNowOnly ? Boolean(s.availableNow) : true))
      .filter((s) => (filters.masechet === 'הכל' ? true : s.favoriteMasechet === filters.masechet))
      .filter((s) =>
        filters.learningStyle === 'הכל' ? true : s.learningStyle === filters.learningStyle
      )
      .sort((a, b) => {
        const aLastMs = getStudentLastActiveMs(a);
        const bLastMs = getStudentLastActiveMs(b);

        if (filters.sortBy === 'lastActive') {
          if (aLastMs !== bLastMs) return bLastMs - aLastMs;
        } else if (filters.sortBy === 'compatibility') {
          const scoreA = calculateChavrutaCompatibility(myProfile, a)?.score ?? 0;
          const scoreB = calculateChavrutaCompatibility(myProfile, b)?.score ?? 0;
          if (scoreA !== scoreB) return scoreB - scoreA;
        }

        const aAvail = a.availableNow ? 1 : 0;
        const bAvail = b.availableNow ? 1 : 0;
        if (aAvail !== bAvail) return bAvail - aAvail;
        const aAce = isAnyAce(a) ? 1 : 0;
        const bAce = isAnyAce(b) ? 1 : 0;
        if (aAce !== bAce) return bAce - aAce;

        const aHasActivity = aLastMs > 0 ? 1 : 0;
        const bHasActivity = bLastMs > 0 ? 1 : 0;
        if (aHasActivity !== bHasActivity) return bHasActivity - aHasActivity;

        if (b.likesReceivedCount !== a.likesReceivedCount) {
          return b.likesReceivedCount - a.likesReceivedCount;
        }
        return bLastMs - aLastMs;
      });
  }, [students, user, swipedUids, matchesByPeerUid, filters, myProfile]);

  const canSuperLikeToday = useMemo(() => {
    if (!myProfile) return false;
    return myProfile.lastSuperLikeDate !== getTodayDateKey();
  }, [myProfile]);

  // Handlers
  const handleSignIn = async (claimUid?: string) => {
    const cleanClaimUid = claimUid || '';
    setPreselectedClaimUid(cleanClaimUid);
    if (typeof window !== 'undefined') {
      if (cleanClaimUid) {
        window.sessionStorage.setItem(CLAIM_UID_STORAGE_KEY, cleanClaimUid);
      } else {
        window.sessionStorage.removeItem(CLAIM_UID_STORAGE_KEY);
      }
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('חלון ההתחברות נסגר לפני השלמת הכניסה.');
      } else {
        setAuthError('לא הצלחנו להתחבר עם Google. נסה שוב.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setPreselectedClaimUid('');
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(CLAIM_UID_STORAGE_KEY);
    }
    await signOut(auth);
  };

  const handleSaveProfile = async (input: ProfileFormInput) => {
    if (!user) return;
    await upsertMyProfile(user.uid, input, myProfile);
    showToast(myProfile ? 'הכרטיסייה שלך עודכנה!' : 'ברוך הבא לחברותינדר של אורות שאול!');
  };

  const handleClaimCard = async (
    targetRosterUid: string,
    seedCard: StudentProfile | DemoStudentSeed | null,
    input: ProfileFormInput
  ) => {
    if (!user) return;
    await claimStudentCard(user.uid, targetRosterUid, seedCard, input);
    setPreselectedClaimUid('');
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(CLAIM_UID_STORAGE_KEY);
    }
    showToast('הכרטיסייה שויכה בהצלחה! ברוך הבא לחברותינדר.');
  };

  const handleToggleAvailableNow = async (nextValue: boolean) => {
    if (!user) return;
    await toggleMyAvailableNow(user.uid, nextValue);
    showToast(nextValue ? 'סומנת כפנוי לסדר עכשיו!' : 'סטטוס פנוי עכשיו כובה.');
  };

  const morningCheckin = useMorningCheckin({
    enabledForUser: Boolean(authReady && user && profileLoaded && myProfile),
    isAvailableNow: Boolean(myProfile?.availableNow),
    onActivateAvailableNow: async () => {
      if (!user) return;
      await toggleMyAvailableNow(user.uid, true);
      showToast('בוקר טוב! מצב "פנוי עכשיו" הופעל לסדר בוקר!');
    },
    fireBrowserNotification,
  });

  const handleSwipe = async (target: StudentProfile, direction: SwipeDirection) => {
    if (!myProfile) return;
    const result = await performSwipe(myProfile, target, direction);
    pingMyLastActive(true);
    if (result.matched && result.matchId) {
      setCelebration({
        peer: target,
        matchId: result.matchId,
        isSuperMatch: Boolean(result.isSuperMatch),
      });
    } else if (direction === 'superlike') {
      showToast(`שלחת הזמנה לסדר בוקר ל-${target.displayName}!`);
    } else if (direction === 'like') {
      showToast(`נשלחה התראה ל-${target.displayName} שאתה מעוניין בחברותא.`);
    }
  };

  const handleRemoveLike = async (target: StudentProfile) => {
    if (!user) return;
    const removedDir = await removeSwipe(user.uid, target.uid);
    if (removedDir) {
      showToast(`הלייק מ-${target.displayName} הוסר.`);
    }
  };

  const handleUndoSwipe = async (targetUid: string) => {
    if (!user) return;
    const removedDir = await removeSwipe(user.uid, targetUid);
    if (removedDir === 'like' || removedDir === 'superlike') {
      showToast('הלייק בוטל והכרטיסייה חזרה לחפיסה.');
    }
  };

  const handleRespondNotification = async (notif: NotificationRecord, accept: boolean) => {
    if (!myProfile) return;
    const result = await respondToNotification(myProfile, notif, accept);
    pingMyLastActive(true);
    if (result.matched && result.matchId) {
      const peer = studentsByUid.get(notif.fromUid);
      if (peer) {
        setCelebration({
          peer,
          matchId: result.matchId,
          isSuperMatch: Boolean(result.isSuperMatch),
        });
      } else {
        showToast('יש חברותא! המאץ׳ נוסף לצ׳אט.');
      }
    } else if (!accept) {
      showToast('דחית בנימוס — אולי בזמן אלול.');
    }
  };

  const handleDoubleTapAceVote = async (target: StudentProfile) => {
    if (!user || target.uid === user.uid) return;
    if (myAceVotedUids.has(target.uid)) {
      showToast(`כבר הצבעת אס עבור ${target.displayName}.`);
      return;
    }
    if (remainingAceVotesToday <= 0) {
      showToast('ניצלת את 2 הצבעות האס היומיות שלך — יתחדש מחר!');
      return;
    }
    await toggleAceVote(user.uid, target.uid, false);
    const left = Math.max(0, remainingAceVotesToday - 1);
    showToast(`הצבעת אס ל-${target.displayName}! (נותרו ${left}/2 להיום)`);
  };

  const handleOpenMatchChat = (matchId: string) => {
    setCelebration(null);
    setSelectedMatchId(matchId);
    setActiveTab('matches');
  };

  // Loading state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center">
        <div className="text-center space-y-3">
          <img
            src="/assets/aistudio/IMG_4842_ca7503fe.jpeg"
            alt="לוגו ישיבת אורות שאול"
            className="w-16 h-16 mx-auto rounded-full object-cover border border-[#E7E5E0] bg-white shadow-md"
          />
          <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#1E3A8A] border-t-transparent animate-spin" />
          <p className="font-display text-xl font-bold text-[#1C1917]">חברותינדר</p>
        </div>
      </div>
    );
  }

  // Signed-out Landing
  if (!user) {
    return (
      <>
        <AuthLanding
          onSignIn={handleSignIn}
          signingIn={signingIn}
          authError={authError}
          onOpenInstructions={() => setShowLandingInstructions(true)}
          isDark={isDark}
          onToggleDark={toggleDarkMode}
        />
        {showLandingInstructions && (
          <InstructionsModal
            isFirstTime={false}
            onClose={() => setShowLandingInstructions(false)}
          />
        )}
        <OfflineIndicator />
      </>
    );
  }

  // Waiting for initial students load to know if onboarding is needed
  if (!profileLoaded) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center">
        <div className="text-center space-y-3">
          <img
            src="/assets/aistudio/IMG_4842_ca7503fe.jpeg"
            alt="לוגו ישיבת אורות שאול"
            className="w-16 h-16 mx-auto rounded-full object-cover border border-[#E7E5E0] bg-white shadow-md"
          />
          <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#1E3A8A] border-t-transparent animate-spin" />
          <p className="text-sm text-[#57534E]">טוען את בית המדרש...</p>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'discover', label: 'סוויפ', icon: <Flame className="w-5 h-5" /> },
    {
      id: 'notifications',
      label: 'התראות',
      icon: <Bell className="w-5 h-5" />,
      badge: pendingNotifications.length + (morningCheckin.isPromptOpen ? 1 : 0),
    },
    {
      id: 'matches',
      label: 'חברותות',
      icon: <MessageSquare className="w-5 h-5" />,
      badge: matches.length,
    },
    { id: 'leaderboard', label: 'דירוגים', icon: <Trophy className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col pb-20 lg:pb-0 overflow-x-clip">
      {/* Top Bar Contract: 1-line brand, 4-5 concise single-line nav links, 1 primary action */}
      <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-[#E7E5E0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            className="inline-flex items-center gap-2.5 font-display text-2xl font-black tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/assets/aistudio/IMG_4842_ca7503fe.jpeg"
              alt="לוגו ישיבת אורות שאול"
              className="w-9 h-9 rounded-full object-cover border border-[#E7E5E0] bg-white shadow-sm shrink-0"
            />
            <span>חברותינדר</span>
          </button>

          {/* Desktop Navigation Links (Clean Typography, No Capsule Pills) */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'text-[#1E3A8A] font-semibold'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && item.id === 'notifications' && (
                    <span className="font-mono-num text-xs font-bold text-[#BE123C]">
                      ({item.badge})
                    </span>
                  )}
                  {active && (
                    <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#1E3A8A] rounded-full" />
                  )}
                </button>
              );
            })}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`relative py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'admin'
                    ? 'text-[#B45309] font-semibold'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                ניהול כרטיסיות
                {activeTab === 'admin' && (
                  <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#B45309] rounded-full" />
                )}
              </button>
            )}
          </nav>

          {/* Right Action Zone */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={isDark ? 'מצב יום' : 'מצב לילה'}
              title={isDark ? 'מצב יום' : 'מצב לילה'}
              className="w-9 h-9 rounded-full flex items-center justify-center border border-[#E7E5E0] bg-white text-[#57534E] hover:bg-[#F1EFEA] hover:text-[#1E3A8A] transition-colors cursor-pointer shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowInstructions(true)}
              aria-label="הוראות שימוש"
              title="הוראות שימוש"
              className="w-9 h-9 rounded-full flex items-center justify-center border border-[#E7E5E0] bg-white text-[#57534E] hover:bg-[#F1EFEA] hover:text-[#1E3A8A] transition-colors cursor-pointer shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                aria-label="ניהול כרטיסיות"
                className={`lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                  activeTab === 'admin'
                    ? 'bg-[#FFFBEB] border-[#D97706] text-[#B45309]'
                    : 'bg-white border-[#E7E5E0] text-[#57534E]'
                }`}
              >
                <Shield className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`inline-flex items-center gap-2 min-h-[40px] px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                  : 'bg-white text-[#1C1917] border-[#E7E5E0] hover:bg-[#F1EFEA]'
              }`}
            >
              <UserIcon className="w-4 h-4" />
              <span className="max-w-[96px] truncate">
                {myProfile?.displayName || 'הכרטיסייה שלי'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Multi-Column Shell (1440px full presence + 375px mobile thumb UX) */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-3 lg:py-5">
        {/* Proactive 08:30 Morning Seder Notification Banner */}
        {morningCheckin.isPromptOpen && activeTab !== 'notifications' && (
          <div
            role="region"
            aria-label="התראת סדר בוקר 08:30"
            className="mb-4 rounded-2xl border-2 border-emerald-400/80 bg-gradient-to-l from-emerald-50 via-[#FFFDF7] to-white dark:from-emerald-950/45 dark:via-[#162238] dark:to-[#131B2E] px-4 py-3 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Sunrise className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-display text-lg font-bold text-[#1C1917]">
                    פנוי לסדר בוקר?
                  </p>
                  <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-[#92400E]">
                    08:30
                  </span>
                </div>
                <p className="text-xs text-[#57534E]">
                  הפעל מצב ״פנוי עכשיו״ בלחיצה אחת כדי שחברותות יראו שאתה זמין.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={morningCheckin.activating}
                onClick={() => void morningCheckin.acceptMorningAvailable()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>
                  {morningCheckin.activating ? 'מפעיל...' : 'כן, הפעל "פנוי עכשיו"'}
                </span>
              </button>
              <button
                type="button"
                onClick={morningCheckin.dismissMorningPrompt}
                className="min-h-[38px] px-3 rounded-xl border border-[#D6D3CD] bg-white text-xs font-medium text-[#57534E] hover:bg-[#F1EFEA] cursor-pointer"
              >
                לא עכשיו
              </button>
            </div>
          </div>
        )}

        {activeTab === 'discover' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Desktop Start Rail: My Quick Status + Live Top Aces */}
            <aside className="hidden lg:flex lg:col-span-3 flex-col gap-5 sticky top-24">
              {myProfile && (
                <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-14 rounded-xl overflow-hidden bg-[#F1EFEA] border border-[#E7E5E0] shrink-0">
                      <img
                        src={myProfile.photoUrl}
                        alt={myProfile.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-lg font-bold text-[#1C1917] truncate">
                        {myProfile.displayName}
                      </p>
                      <p className="text-xs text-[#78716C] truncate">
                        {myProfile.shiur} · {myProfile.favoriteMasechet}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-[#F1EFEA] grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[#78716C]">סופר-לייק יומי</span>
                      <p className="font-semibold text-[#B45309] mt-0.5 flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        <span>{canSuperLikeToday ? 'זמין עכשיו' : 'נוצל היום'}</span>
                      </p>
                    </div>
                    <div>
                      <span className="text-[#78716C]">לייקים שקיבלת</span>
                      <p className="font-mono-num font-bold text-[#1C1917] mt-0.5">
                        {myProfile.likesReceivedCount}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleAvailableNow(!myProfile.availableNow)}
                    className={`mt-3.5 w-full min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      myProfile.availableNow
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-[#FAF9F7] text-[#57534E] border-[#E7E5E0] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>
                      {myProfile.availableNow ? 'פנוי לסדר עכשיו ✓' : 'סמן: פנוי לסדר עכשיו'}
                    </span>
                  </button>
                </div>
              )}

              {/* Quick Top Aces Rail */}
              <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-lg font-bold text-[#1C1917]">
                    האסים המובילים
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('leaderboard')}
                    className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                  >
                    לדירוגים
                  </button>
                </div>
                <div className="space-y-3">
                  {students
                    .filter((s) => isAnyAce(s))
                    .sort((a, b) => b.likesReceivedCount - a.likesReceivedCount)
                    .slice(0, 4)
                    .map((ace) => (
                      <div key={ace.uid} className="flex items-center gap-2.5 text-xs">
                        <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F1EFEA] shrink-0">
                          <img
                            src={ace.photoUrl}
                            alt={ace.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#1C1917] truncate">
                            {ace.displayName}
                          </p>
                          <p className="text-[#B45309] truncate">
                            {ace.aceTitle || 'אס רשמי'}
                          </p>
                        </div>
                      </div>
                    ))}
                  {students.filter((s) => isAnyAce(s)).length === 0 && (
                    <p className="text-xs text-[#78716C]">
                      {isAdmin
                        ? 'אין עדיין אסים מסומנים. תוכל לסמן אסים ישירות על הכרטיסייה או בלשונית ניהול כרטיסיות.'
                        : 'אין כרגע אסים מסומנים — המנהל עדיין לא חילק תגי אס.'}
                    </p>
                  )}
                </div>
              </div>
            </aside>

            {/* Center Focal Swipe Deck */}
            <section className="lg:col-span-6">
              <SwipeDeck
                cards={deckCards}
                allStudents={otherStudents}
                allAceStudents={allAceStudents}
                myUid={user.uid}
                myProfile={myProfile}
                swipesByTargetUid={swipesByTargetUid}
                matchesByPeerUid={matchesByPeerUid}
                myAceVotedUids={myAceVotedUids}
                remainingAceVotesToday={remainingAceVotesToday}
                filters={filters}
                onChangeFilters={setFilters}
                canSuperLikeToday={canSuperLikeToday}
                passedCount={passSwipes.length}
                isAdmin={isAdmin}
                demoCount={realDemoStudents.length}
                hasLegacyDemo={legacyDemoStudents.length > 0}
                onSwipe={handleSwipe}
                onAceVote={handleDoubleTapAceVote}
                onResetPasses={() => resetMyPasses(passSwipes)}
                onResetFilteredPasses={(swipes) => resetMyPasses(swipes)}
                onUndoSwipe={handleUndoSwipe}
                onRemoveLike={handleRemoveLike}
                onToggleAvailableNow={handleToggleAvailableNow}
                onOpenMatchChat={handleOpenMatchChat}
                onSeedDemoStudents={
                  isAdmin
                    ? async () => {
                        if (typeof window !== 'undefined') {
                          window.sessionStorage.removeItem('chavrutinder_cleared_demo');
                        }
                        const { added, removed } = await adminSeedDemoStudents(students);
                        showToast(
                          added > 0 || removed > 0
                            ? `כרטיסיות הישיבה עודכנו (${DEMO_STUDENTS.length} תלמידים)!`
                            : `כל ${DEMO_STUDENTS.length} כרטיסיות התלמידים כבר קיימות.`
                        );
                      }
                    : undefined
                }
              />
            </section>

            {/* Desktop End Rail: Live Incoming Notifications & Quick Matches */}
            <aside className="hidden lg:flex lg:col-span-3 flex-col gap-5 sticky top-24">
              <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-lg font-bold text-[#1C1917]">
                    התראות ממתינות
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('notifications')}
                    className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                  >
                    הכל ({pendingNotifications.length})
                  </button>
                </div>

                {pendingNotifications.length === 0 ? (
                  <p className="text-xs text-[#78716C] leading-relaxed">
                    אין כרגע בקשות פתוחות. כשמישהו יעשה עליך סוויפ ימינה הוא יופיע כאן מיידית.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {pendingNotifications.slice(0, 3).map((notif) => (
                      <div
                        key={notif.id}
                        className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E7E5E0] space-y-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={notif.fromPhotoUrl}
                            alt={notif.fromName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-lg object-cover object-top shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#1C1917] truncate">
                              {notif.fromName}
                            </p>
                            <p className="text-[11px] text-[#B45309] truncate">
                              {notif.type === 'incoming_superlike'
                                ? 'הזמנה לסדר בוקר!'
                                : notif.type === 'match'
                                ? 'יש חברותא!'
                                : 'מעוניין בחברותא'}
                            </p>
                          </div>
                        </div>
                        {notif.type !== 'match' ? (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleRespondNotification(notif, true)}
                              className="min-h-[34px] rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
                            >
                              אשר
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRespondNotification(notif, false)}
                              className="min-h-[34px] rounded-lg border border-[#D6D3CD] bg-white text-[#BE123C] text-xs font-medium hover:bg-rose-50 cursor-pointer"
                            >
                              מיתותא
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await handleRespondNotification(notif, true);
                              if (notif.matchId) handleOpenMatchChat(notif.matchId);
                            }}
                            className="w-full min-h-[34px] rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer"
                          >
                            פתח צ׳אט
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Matches Quick Jump */}
              <div className="bg-white rounded-2xl border border-[#E7E5E0] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-lg font-bold text-[#1C1917]">
                    חברותות אחרונות
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('matches')}
                    className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                  >
                    לצ׳אט
                  </button>
                </div>
                {matches.length === 0 ? (
                  <p className="text-xs text-[#78716C]">
                    עדיין אין מאצ׳ים — החלק ימינה כדי להתחיל!
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {matches.slice(0, 4).map((m) => {
                      const peerUid = m.userA === user.uid ? m.userB : m.userA;
                      const peer = studentsByUid.get(peerUid);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleOpenMatchChat(m.id)}
                          className="w-full flex items-center gap-2.5 text-right hover:bg-[#F8F7F4] p-1.5 rounded-xl transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#F1EFEA] shrink-0">
                            {peer?.photoUrl ? (
                              <img
                                src={peer.photoUrl}
                                alt={peer.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[#78716C]">
                                <BookOpen className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#1C1917] truncate">
                              {peer?.displayName || 'חברותא'}
                            </p>
                            <p className="text-[11px] text-[#78716C] truncate">
                              {m.lastMessageText}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </aside>
          </div>
        ) : activeTab === 'notifications' ? (
          <div className="max-w-3xl mx-auto">
            <NotificationsView
              notifications={notifications}
              studentsByUid={studentsByUid}
              browserNotifSupported={browserNotifSupported}
              browserNotifPermission={browserNotifPermission}
              onRequestBrowserPermission={requestBrowserNotifPermission}
              onRespond={handleRespondNotification}
              onOpenMatchChat={handleOpenMatchChat}
              isMorningPromptOpen={morningCheckin.isPromptOpen}
              morningActivating={morningCheckin.activating}
              morningReminderEnabled={morningCheckin.reminderEnabled}
              isAvailableNow={Boolean(myProfile?.availableNow)}
              onToggleMorningReminder={morningCheckin.setMorningReminderEnabled}
              onAcceptMorningAvailable={morningCheckin.acceptMorningAvailable}
              onDismissMorningPrompt={morningCheckin.dismissMorningPrompt}
              onTriggerMorningPreview={morningCheckin.triggerPreviewNow}
            />
          </div>
        ) : activeTab === 'matches' && myProfile ? (
          <MatchesChatView
            myProfile={myProfile}
            matches={matches}
            studentsByUid={studentsByUid}
            selectedMatchId={selectedMatchId}
            myAceVotedUids={myAceVotedUids}
            onAceVote={handleDoubleTapAceVote}
            onSelectMatch={setSelectedMatchId}
          />
        ) : activeTab === 'leaderboard' ? (
          <div className="max-w-4xl mx-auto">
            <LeaderboardView
              students={students}
              myUid={user.uid}
              myProfile={myProfile}
            />
          </div>
        ) : activeTab === 'admin' && isAdmin ? (
          <div className="max-w-4xl mx-auto">
            <AdminPanel
              students={students}
              myUid={user.uid}
              onUpdateAce={adminUpdateAceStatus}
              onResetAllAces={async (aceStudents) => {
                await adminResetAllAces(aceStudents);
                showToast('כל תגי האס אופסו בהצלחה!');
              }}
              onResetAllAdditions={async (all) => {
                const res = await adminResetAllAdditions(all);
                showToast('כל ההוספות, האסים והסוויפים נמחקו בהצלחה!');
                return res;
              }}
              onCreateStudentCard={async (input) => {
                await adminCreateStudentCard(input);
                showToast(`נוצרה כרטיסייה חדשה עבור ${input.displayName}!`);
              }}
              onEditStudentCard={async (targetUid, input) => {
                await adminUpdateStudentCard(targetUid, input);
                showToast(`הכרטיסייה של ${input.displayName} עודכנה!`);
              }}
              onDeleteStudentCard={async (target) => {
                await adminDeleteStudentCard(target.uid);
                showToast(`הכרטיסייה של ${target.displayName} הוסרה.`);
              }}
              onSeedDemoStudents={async () => {
                if (typeof window !== 'undefined') {
                  window.sessionStorage.removeItem('chavrutinder_cleared_demo');
                }
                await adminSeedDemoStudents(students);
              }}
              onClearDemoStudents={async () => {
                if (typeof window !== 'undefined') {
                  window.sessionStorage.setItem('chavrutinder_cleared_demo', '1');
                }
                await adminClearDemoStudents(demoStudents);
              }}
              onSimulateIncomingLike={(sender, isSuper) =>
                adminSimulateIncomingLike(user.uid, sender, isSuper)
              }
            />
          </div>
        ) : activeTab === 'profile' && myProfile ? (
          <ProfileView
            profile={myProfile}
            mySwipes={mySwipes}
            matches={matches}
            studentsByUid={studentsByUid}
            myAceVotedUids={myAceVotedUids}
            remainingAceVotesToday={remainingAceVotesToday}
            onToggleAvailableNow={handleToggleAvailableNow}
            onAceVote={handleDoubleTapAceVote}
            onOpenMatchChat={handleOpenMatchChat}
            onRemoveLike={handleRemoveLike}
            onEdit={() => setEditingProfile(true)}
            onSignOut={() => void handleSignOut()}
          />
        ) : null}
      </main>

      <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 text-center text-xs text-[#78716C] border-t border-[#E7E5E0]/70">
        כל הזכויות שמורות לאבינעם הורביץ 2026
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (Thumb Zone, <= 15% sticky height cap) */}
      <nav
        aria-label="ניווט ראשי"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E7E5E0]"
      >
        <div className="grid grid-cols-4 items-center h-16 pb-safe">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-[#1E3A8A]' : 'text-[#78716C]'
                }`}
              >
                <div className="relative">
                  {item.icon}
                  {item.badge !== undefined && item.badge > 0 && item.id === 'notifications' && (
                    <span className="absolute -top-1.5 -left-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#BE123C] text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Live Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed top-20 inset-x-4 sm:inset-x-auto sm:left-6 z-50 max-w-sm mx-auto sm:mx-0 bg-[#1C1917] text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium"
        >
          {toast}
        </div>
      )}

      {/* First-Time Claim Your Card Onboarding (when signed in without own card) */}
      {!myProfile && !needsInstallGate && !shouldShowInstructionsModal && (
        <ClaimCardModal
          students={students}
          initialRosterUid={preselectedClaimUid}
          onClaimCard={handleClaimCard}
          onSignOut={() => void handleSignOut()}
        />
      )}

      {/* Own Profile Editor Modal */}
      {editingProfile && myProfile && (
        <ProfileSetupModal
          existingProfile={myProfile}
          defaultDisplayName={myProfile.displayName}
          isFirstTime={false}
          lockDisplayName={true}
          onSave={handleSaveProfile}
          onClose={() => setEditingProfile(false)}
        />
      )}

      {/* Match Celebration Modal */}
      {celebration && myProfile && (
        <MatchCelebrationModal
          myProfile={myProfile}
          peerProfile={celebration.peer}
          matchId={celebration.matchId}
          isSuperMatch={celebration.isSuperMatch}
          onOpenChat={handleOpenMatchChat}
          onClose={() => setCelebration(null)}
        />
      )}

      {/* First-Open Mandatory PWA Shortcut Install Gate */}
      {needsInstallGate && (
        <InstallGateModal
          isInstallable={isInstallable}
          isIOS={isIOS}
          onInstall={install}
          onConfirmInstalled={handleInstallGateComplete}
        />
      )}

      {/* Instructions Modal (interactive 3-card tutorial on first open, or via ? button) */}
      {shouldShowInstructionsModal && (
        <InstructionsModal
          isFirstTime={!instructionsSeen}
          onClose={handleCloseInstructions}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
