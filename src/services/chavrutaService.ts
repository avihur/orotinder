import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CHAVRUTA_REVIEW_TAGS,
  CHAVRUTA_REVIEW_TAG_SET,
  CHAVRUTA_TAG_CATEGORIES,
  type ChavrutaTagCategory,
} from '../constants/chavrutaReviews';
import {
  CURATED_AVATARS,
  DEMO_STUDENTS,
  DEMO_STUDENT_UIDS,
  isLegacySeededBio,
  type DemoStudentSeed,
} from '../constants/yeshivaData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  clampText,
  getTodayDateKey,
  makeSortedMatchId,
  type AceVoteRecord,
  type MatchRecord,
  type NotificationRecord,
  type Seder,
  type Shiur,
  type StudentProfile,
  type SwipeDirection,
  type SwipeRecord,
} from '../types';

export const MAX_STUDENT_PROFILE_TAGS = BLUEPRINT_LIMITS.profileTagsMax;
export const STUDENT_TAG_CATEGORIES: readonly ChavrutaTagCategory[] = CHAVRUTA_TAG_CATEGORIES;
export const STUDENT_TAG_POOL: readonly string[] = CHAVRUTA_REVIEW_TAGS;

export function sanitizeStudentTags(rawTags?: string[]): string[] {
  if (!Array.isArray(rawTags)) return [];
  return Array.from(
    new Set(
      rawTags
        .map((t) => clampText(String(t || ''), BLUEPRINT_LIMITS.tagMaxLength))
        .filter((t) => t.length >= 2 && CHAVRUTA_REVIEW_TAG_SET.has(t))
    )
  ).slice(0, MAX_STUDENT_PROFILE_TAGS);
}

export interface ProfileFormInput {
  displayName: string;
  shiur: Shiur;
  sedarim: Seder[];
  coffeeLevel: number;
  tefilaPunctuality: string;
  learningStyle: string;
  favoriteMasechet: string;
  bio: string;
  photoUrl: string;
  tags?: string[];
  availableNow?: boolean;
}

export async function upsertMyProfile(
  uid: string,
  input: ProfileFormInput,
  existingProfile: StudentProfile | null
): Promise<void> {
  const path = `students/${uid}`;
  const cleanName = clampText(input.displayName, BLUEPRINT_LIMITS.displayNameMax);
  const cleanTefila = clampText(input.tefilaPunctuality, BLUEPRINT_LIMITS.tefilaMax);
  const cleanStyle = clampText(input.learningStyle, BLUEPRINT_LIMITS.learningStyleMax);
  const cleanMasechet = clampText(input.favoriteMasechet, BLUEPRINT_LIMITS.masechetMax);
  const cleanBio = clampText(input.bio, BLUEPRINT_LIMITS.bioMax);
  const cleanPhoto =
    input.photoUrl && input.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? input.photoUrl
      : CURATED_AVATARS[0].url;
  const cleanSedarim: Seder[] =
    input.sedarim.length > 0 ? input.sedarim.slice(0, 3) : ['בוקר'];
  const cleanCoffee = Math.max(1, Math.min(5, Math.round(input.coffeeLevel)));
  const cleanTags = sanitizeStudentTags(
    input.tags !== undefined ? input.tags : existingProfile?.tags
  );

  try {
    if (!existingProfile) {
      await setDoc(doc(db, 'students', uid), {
        uid,
        displayName: cleanName.length >= 2 ? cleanName : 'תלמיד אורות שאול',
        shiur: input.shiur,
        sedarim: cleanSedarim,
        coffeeLevel: cleanCoffee,
        tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : 'שעון מעורר שוויצרי',
        learningStyle: cleanStyle.length >= 2 ? cleanStyle : 'עיון עמוק ורמב"ן',
        favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : 'בבא מציעא',
        bio: cleanBio.length >= 4 ? cleanBio : 'מחפש חברותא טובה בבית המדרש.',
        photoUrl: cleanPhoto,
        tags: cleanTags,
        isAdminAce: false,
        aceTitle: '',
        aceVoteCount: 0,
        likesReceivedCount: 0,
        superLikesReceivedCount: 0,
        lastSuperLikeDate: '',
        isDemo: false,
        isActive: true,
        availableNow: Boolean(input.availableNow),
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'students', uid), {
        shiur: input.shiur,
        sedarim: cleanSedarim,
        coffeeLevel: cleanCoffee,
        tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : existingProfile.tefilaPunctuality,
        learningStyle: cleanStyle.length >= 2 ? cleanStyle : existingProfile.learningStyle,
        favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : existingProfile.favoriteMasechet,
        bio: cleanBio.length >= 4 ? cleanBio : existingProfile.bio,
        photoUrl: cleanPhoto,
        tags: cleanTags,
        isActive: true,
        availableNow:
          typeof input.availableNow === 'boolean'
            ? input.availableNow
            : Boolean(existingProfile.availableNow),
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingProfile ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function claimStudentCard(
  authUid: string,
  targetRosterUid: string,
  seedCard: StudentProfile | DemoStudentSeed | null,
  input: ProfileFormInput
): Promise<void> {
  const path = `students/${authUid}`;
  const cleanName = clampText(input.displayName, BLUEPRINT_LIMITS.displayNameMax);
  const cleanTefila = clampText(input.tefilaPunctuality, BLUEPRINT_LIMITS.tefilaMax);
  const cleanStyle = clampText(input.learningStyle, BLUEPRINT_LIMITS.learningStyleMax);
  const cleanMasechet = clampText(input.favoriteMasechet, BLUEPRINT_LIMITS.masechetMax);
  const cleanBio = clampText(input.bio, BLUEPRINT_LIMITS.bioMax);
  const cleanPhoto =
    input.photoUrl && input.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? input.photoUrl
      : seedCard?.photoUrl || CURATED_AVATARS[0].url;
  const cleanSedarim: Seder[] =
    input.sedarim.length > 0 ? input.sedarim.slice(0, 3) : ['בוקר'];
  const cleanCoffee = Math.max(1, Math.min(5, Math.round(input.coffeeLevel)));
  const cleanTags = sanitizeStudentTags(input.tags);

  // Check if another active student already claimed this roster identity
  const activeClaimSnap = await getDocs(
    query(
      collection(db, 'students'),
      where('isActive', '==', true),
      where('claimedFromUid', '==', targetRosterUid)
    )
  );
  const claimedByOther = activeClaimSnap.docs.some((d) => d.id !== authUid);
  if (claimedByOther) {
    throw new Error('CARD_ALREADY_CLAIMED');
  }

  let rosterData: Record<string, unknown> | null = null;
  let rosterExists = false;
  try {
    const rosterSnap = await getDoc(doc(db, 'students', targetRosterUid));
    if (rosterSnap.exists()) {
      rosterExists = true;
      rosterData = rosterSnap.data();
    }
  } catch {
    // If roster doc is already deactivated (isActive == false), get() fails permission check
    throw new Error('CARD_ALREADY_CLAIMED');
  }

  if (rosterExists && rosterData) {
    const existingClaimer =
      typeof rosterData.claimedByUid === 'string' ? rosterData.claimedByUid : '';
    if (rosterData.isActive === false || (existingClaimer && existingClaimer !== authUid)) {
      throw new Error('CARD_ALREADY_CLAIMED');
    }
  }

  try {
    if (rosterExists && rosterData) {
      const batch = writeBatch(db);
      const lockedDisplayName =
        typeof rosterData.displayName === 'string' && rosterData.displayName.length >= 2
          ? rosterData.displayName
          : seedCard?.displayName || cleanName;

      batch.set(doc(db, 'students', authUid), {
        uid: authUid,
        displayName: lockedDisplayName,
        shiur: input.shiur,
        sedarim: cleanSedarim,
        coffeeLevel: cleanCoffee,
        tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : 'שעון מעורר שוויצרי',
        learningStyle: cleanStyle.length >= 2 ? cleanStyle : 'עיון עמוק ורמב"ן',
        favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : 'בבא מציעא',
        bio: cleanBio.length >= 4 ? cleanBio : 'מחפש חברותא טובה בבית המדרש.',
        photoUrl: cleanPhoto,
        tags: cleanTags,
        isAdminAce: Boolean(rosterData.isAdminAce),
        aceTitle: typeof rosterData.aceTitle === 'string' ? rosterData.aceTitle : '',
        aceVoteCount: Number(rosterData.aceVoteCount || 0),
        likesReceivedCount: Number(rosterData.likesReceivedCount || 0),
        superLikesReceivedCount: Number(rosterData.superLikesReceivedCount || 0),
        lastSuperLikeDate: '',
        isDemo: false,
        isActive: true,
        availableNow: Boolean(input.availableNow),
        claimedByUid: authUid,
        claimedFromUid: targetRosterUid,
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'students', targetRosterUid), {
        isActive: false,
        claimedByUid: authUid,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
    } else {
      const lockedDisplayName =
        seedCard?.displayName && seedCard.displayName.length >= 2
          ? seedCard.displayName
          : cleanName.length >= 2
          ? cleanName
          : 'תלמיד אורות שאול';

      await setDoc(doc(db, 'students', authUid), {
        uid: authUid,
        displayName: lockedDisplayName,
        shiur: input.shiur,
        sedarim: cleanSedarim,
        coffeeLevel: cleanCoffee,
        tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : 'שעון מעורר שוויצרי',
        learningStyle: cleanStyle.length >= 2 ? cleanStyle : 'עיון עמוק ורמב"ן',
        favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : 'בבא מציעא',
        bio: cleanBio.length >= 4 ? cleanBio : 'מחפש חברותא טובה בבית המדרש.',
        photoUrl: cleanPhoto,
        tags: cleanTags,
        isAdminAce: false,
        aceTitle: '',
        aceVoteCount: 0,
        likesReceivedCount: 0,
        superLikesReceivedCount: 0,
        lastSuperLikeDate: '',
        isDemo: false,
        isActive: true,
        availableNow: Boolean(input.availableNow),
        claimedByUid: authUid,
        claimedFromUid: targetRosterUid,
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleMyAvailableNow(uid: string, nextValue: boolean): Promise<void> {
  const path = `students/${uid}`;
  try {
    await updateDoc(doc(db, 'students', uid), {
      availableNow: nextValue,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function touchMyLastActive(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'students', uid), {
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking activity heartbeat; ignore transient network errors
  }
}

export interface SwipeResult {
  matched: boolean;
  matchId?: string;
  isSuperMatch?: boolean;
}

export async function performSwipe(
  myProfile: StudentProfile,
  targetProfile: StudentProfile,
  direction: SwipeDirection
): Promise<SwipeResult> {
  const swipeId = `${myProfile.uid}_${targetProfile.uid}`;
  const reverseSwipeId = `${targetProfile.uid}_${myProfile.uid}`;
  const todayKey = getTodayDateKey();

  try {
    // If user previously passed on this target, clear pass first so new swipe is a clean create
    const existingMySwipeSnap = await getDoc(doc(db, 'swipes', swipeId));
    if (existingMySwipeSnap.exists()) {
      const prevDir = existingMySwipeSnap.data()?.direction;
      if (prevDir === 'pass') {
        await deleteDoc(doc(db, 'swipes', swipeId));
      } else {
        return { matched: false };
      }
    }

    // Check if the other student already liked or super-liked us
    let isMutual = false;
    let otherWasSuper = false;
    if (direction !== 'pass') {
      const reverseSnap = await getDoc(doc(db, 'swipes', reverseSwipeId));
      if (reverseSnap.exists()) {
        const revDir = reverseSnap.data()?.direction;
        if (revDir === 'like' || revDir === 'superlike') {
          isMutual = true;
          otherWasSuper = revDir === 'superlike';
        }
      }
    }

    const batch = writeBatch(db);
    const swipeRef = doc(db, 'swipes', swipeId);
    batch.set(swipeRef, {
      fromUid: myProfile.uid,
      toUid: targetProfile.uid,
      direction,
      createdAt: serverTimestamp(),
    });

    if (direction === 'like') {
      batch.update(doc(db, 'students', targetProfile.uid), {
        likesReceivedCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } else if (direction === 'superlike') {
      batch.update(doc(db, 'students', targetProfile.uid), {
        likesReceivedCount: increment(1),
        superLikesReceivedCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'students', myProfile.uid), {
        lastSuperLikeDate: todayKey,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    let createdMatchId: string | undefined;
    const isSuperMatch = direction === 'superlike' || otherWasSuper;

    if (direction !== 'pass') {
      if (isMutual) {
        const [matchId, userA, userB] = makeSortedMatchId(myProfile.uid, targetProfile.uid);
        createdMatchId = matchId;
        const matchSnap = await getDoc(doc(db, 'matches', matchId));
        if (!matchSnap.exists()) {
          batch.set(doc(db, 'matches', matchId), {
            userA,
            userB,
            participants: [userA, userB],
            isSuperMatch,
            lastMessageText: isSuperMatch
              ? 'הזמנה לסדר בוקר אושרה! קובעים שעה ומסכת?'
              : 'יש חברותא! שלחו הודעה ראשונה וקבעו סדר.',
            lastMessageAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Notify the other student of the match
        const safeFromName = clampText(myProfile.displayName || 'תלמיד אורות שאול', 60) || 'תלמיד';
        const safeFromShiur = clampText(myProfile.shiur || "שיעור ב'", 24) || "שיעור ב'";
        const safeFromPhoto =
          myProfile.photoUrl && myProfile.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
            ? myProfile.photoUrl
            : CURATED_AVATARS[0].url;
        const matchNotifRef = doc(collection(db, 'notifications'));
        batch.set(matchNotifRef, {
          toUid: targetProfile.uid,
          fromUid: myProfile.uid,
          fromName: safeFromName,
          fromShiur: safeFromShiur,
          fromPhotoUrl: safeFromPhoto,
          type: 'match',
          status: 'pending',
          matchId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        // Send real-time incoming like / superlike notification to target student
        const safeFromName = clampText(myProfile.displayName || 'תלמיד אורות שאול', 60) || 'תלמיד';
        const safeFromShiur = clampText(myProfile.shiur || "שיעור ב'", 24) || "שיעור ב'";
        const safeFromPhoto =
          myProfile.photoUrl && myProfile.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
            ? myProfile.photoUrl
            : CURATED_AVATARS[0].url;
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          toUid: targetProfile.uid,
          fromUid: myProfile.uid,
          fromName: safeFromName,
          fromShiur: safeFromShiur,
          fromPhotoUrl: safeFromPhoto,
          type: direction === 'superlike' ? 'incoming_superlike' : 'incoming_like',
          status: 'pending',
          matchId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();

    return {
      matched: isMutual,
      matchId: createdMatchId,
      isSuperMatch,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `swipes/${swipeId}`);
  }
}

export async function respondToNotification(
  myProfile: StudentProfile,
  notif: NotificationRecord,
  accept: boolean
): Promise<SwipeResult> {
  const swipeId = `${myProfile.uid}_${notif.fromUid}`;
  const notifRef = doc(db, 'notifications', notif.id);

  try {
    if (notif.type === 'match') {
      await updateDoc(notifRef, {
        status: 'read',
        matchId: notif.matchId || '',
        updatedAt: serverTimestamp(),
      });
      return { matched: false, matchId: notif.matchId };
    }

    // Clear any previous 'pass' swipe so the new swipe create succeeds cleanly
    const existingSwipeSnap = await getDoc(doc(db, 'swipes', swipeId));
    let swipeAlreadyExists = false;
    if (existingSwipeSnap.exists()) {
      if (existingSwipeSnap.data()?.direction === 'pass' && accept) {
        await deleteDoc(doc(db, 'swipes', swipeId));
      } else {
        swipeAlreadyExists = true;
      }
    }

    const batch = writeBatch(db);

    if (!accept) {
      if (!swipeAlreadyExists) {
        batch.set(doc(db, 'swipes', swipeId), {
          fromUid: myProfile.uid,
          toUid: notif.fromUid,
          direction: 'pass',
          createdAt: serverTimestamp(),
        });
      }
      batch.update(notifRef, {
        status: 'declined',
        matchId: '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { matched: false };
    }

    // Accept incoming like / superlike -> Create swipe + match + notify sender
    const [matchId, userA, userB] = makeSortedMatchId(myProfile.uid, notif.fromUid);
    const isSuperMatch = notif.type === 'incoming_superlike';

    if (!swipeAlreadyExists) {
      batch.set(doc(db, 'swipes', swipeId), {
        fromUid: myProfile.uid,
        toUid: notif.fromUid,
        direction: 'like',
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'students', notif.fromUid), {
        likesReceivedCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(notifRef, {
      status: 'accepted',
      matchId,
      updatedAt: serverTimestamp(),
    });

    const matchSnap = await getDoc(doc(db, 'matches', matchId));
    if (!matchSnap.exists()) {
      batch.set(doc(db, 'matches', matchId), {
        userA,
        userB,
        participants: [userA, userB],
        isSuperMatch,
        lastMessageText: isSuperMatch
          ? 'הזמנה לסדר בוקר אושרה! קובעים שעה ומסכת?'
          : 'יש חברותא! שלחו הודעה ראשונה וקבעו סדר.',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const safeReplyName = clampText(myProfile.displayName || 'תלמיד אורות שאול', 60) || 'תלמיד';
    const safeReplyShiur = clampText(myProfile.shiur || "שיעור ב'", 24) || "שיעור ב'";
    const safeReplyPhoto =
      myProfile.photoUrl && myProfile.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
        ? myProfile.photoUrl
        : CURATED_AVATARS[0].url;
    const replyNotifRef = doc(collection(db, 'notifications'));
    batch.set(replyNotifRef, {
      toUid: notif.fromUid,
      fromUid: myProfile.uid,
      fromName: safeReplyName,
      fromShiur: safeReplyShiur,
      fromPhotoUrl: safeReplyPhoto,
      type: 'match',
      status: 'pending',
      matchId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { matched: true, matchId, isSuperMatch };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notifications/${notif.id}`);
  }
}

export async function toggleAceVote(
  voterUid: string,
  targetUid: string,
  alreadyVoted: boolean
): Promise<void> {
  if (voterUid === targetUid) return;
  const voteId = `${voterUid}_${targetUid}`;

  try {
    const batch = writeBatch(db);
    const voteRef = doc(db, 'aceVotes', voteId);
    const studentRef = doc(db, 'students', targetUid);

    if (alreadyVoted) {
      batch.delete(voteRef);
      batch.update(studentRef, {
        aceVoteCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(voteRef, {
        voterUid,
        targetUid,
        createdAt: serverTimestamp(),
      });
      batch.update(studentRef, {
        aceVoteCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `aceVotes/${voteId}`);
  }
}

const BATCH_CHUNK_SIZE = 400;

export async function removeSwipe(
  myUid: string,
  targetUid: string
): Promise<SwipeDirection | null> {
  const swipeId = `${myUid}_${targetUid}`;
  try {
    const swipeSnap = await getDoc(doc(db, 'swipes', swipeId));
    if (!swipeSnap.exists()) return null;

    const direction = swipeSnap.data()?.direction as SwipeDirection;
    const batch = writeBatch(db);
    batch.delete(doc(db, 'swipes', swipeId));

    if (direction === 'like' || direction === 'superlike') {
      const targetSnap = await getDoc(doc(db, 'students', targetUid));
      if (targetSnap.exists()) {
        const data = targetSnap.data();
        const likesCount = Number(data.likesReceivedCount || 0);
        const supersCount = Number(data.superLikesReceivedCount || 0);
        if (direction === 'like' && likesCount >= 1) {
          batch.update(doc(db, 'students', targetUid), {
            likesReceivedCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        } else if (direction === 'superlike' && likesCount >= 1 && supersCount >= 1) {
          batch.update(doc(db, 'students', targetUid), {
            likesReceivedCount: increment(-1),
            superLikesReceivedCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const notifSnap = await getDocs(
        query(
          collection(db, 'notifications'),
          where('fromUid', '==', myUid),
          where('toUid', '==', targetUid)
        )
      );
      for (const nDoc of notifSnap.docs) {
        const nData = nDoc.data();
        if (
          nData.status === 'pending' &&
          (nData.type === 'incoming_like' || nData.type === 'incoming_superlike')
        ) {
          batch.delete(nDoc.ref);
        }
      }
    }

    await batch.commit();
    return direction;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `swipes/${swipeId}`);
  }
}

export async function resetMyPasses(passSwipes: SwipeRecord[]): Promise<void> {
  if (passSwipes.length === 0) return;
  try {
    for (let i = 0; i < passSwipes.length; i += BATCH_CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const swipe of passSwipes.slice(i, i + BATCH_CHUNK_SIZE)) {
        batch.delete(doc(db, 'swipes', swipe.id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'swipes');
  }
}

export interface AnonymousReviewInput {
  rating: number;
  tags: string[];
  quote: string;
}

export async function submitAnonymousReview(
  targetUid: string,
  input: AnonymousReviewInput
): Promise<void> {
  const path = `students/${targetUid}/reviews`;
  const cleanRating = Math.max(1, Math.min(5, Math.round(input.rating)));
  const cleanTags = Array.from(
    new Set(input.tags.filter((tag) => CHAVRUTA_REVIEW_TAG_SET.has(tag)))
  ).slice(0, 5);
  const cleanQuote = clampText(input.quote || '', BLUEPRINT_LIMITS.reviewQuoteMax);

  try {
    const reviewRef = doc(collection(db, 'students', targetUid, 'reviews'));
    await setDoc(reviewRef, {
      targetUid,
      rating: cleanRating,
      tags: cleanTags,
      quote: cleanQuote,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertPersonalCardMark(
  ownerUid: string,
  targetUid: string,
  input: { tags: string[]; note: string }
): Promise<void> {
  const path = `users/${ownerUid}/cardMarks/${targetUid}`;
  const cleanTags = Array.from(
    new Set(input.tags.filter((tag) => CHAVRUTA_REVIEW_TAG_SET.has(tag)))
  ).slice(0, 7);
  const cleanNote = clampText(input.note || '', BLUEPRINT_LIMITS.cardMarkNoteMax);

  try {
    const ref = doc(db, 'users', ownerUid, 'cardMarks', targetUid);
    if (cleanTags.length === 0 && cleanNote.length === 0) {
      await deleteDoc(ref);
      return;
    }
    await setDoc(ref, {
      ownerUid,
      targetUid,
      tags: cleanTags,
      note: cleanNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendChatMessage(
  match: MatchRecord,
  myProfile: StudentProfile,
  rawText: string
): Promise<void> {
  const text = clampText(rawText, BLUEPRINT_LIMITS.messageMax);
  if (!text) return;
  const msgPath = `matches/${match.id}/messages`;

  try {
    const batch = writeBatch(db);
    const msgRef = doc(collection(db, 'matches', match.id, 'messages'));
    batch.set(msgRef, {
      matchId: match.id,
      senderUid: myProfile.uid,
      senderName: clampText(myProfile.displayName, 60),
      participants: match.participants,
      text,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'matches', match.id), {
      lastMessageText: text,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function sendVoiceMessage(
  match: MatchRecord,
  myProfile: StudentProfile,
  audioData: string,
  durationSec: number
): Promise<void> {
  const cleanDuration = Math.max(
    1,
    Math.min(BLUEPRINT_LIMITS.voiceMaxDurationSec, Math.round(durationSec))
  );
  if (
    !audioData ||
    audioData.length < 30 ||
    audioData.length > BLUEPRINT_LIMITS.audioDataMax ||
    !/^data:audio\/(webm|ogg|mp4|mpeg|wav|aac);base64,[A-Za-z0-9+/=]+$/.test(audioData)
  ) {
    throw new Error('VOICE_PAYLOAD_INVALID');
  }

  const mm = Math.floor(cleanDuration / 60);
  const ss = String(cleanDuration % 60).padStart(2, '0');
  const previewText = `🎤 הודעה קולית (${mm}:${ss})`;
  const msgPath = `matches/${match.id}/messages`;

  try {
    const batch = writeBatch(db);
    const msgRef = doc(collection(db, 'matches', match.id, 'messages'));
    batch.set(msgRef, {
      matchId: match.id,
      senderUid: myProfile.uid,
      senderName: clampText(myProfile.displayName, 60),
      participants: match.participants,
      text: previewText,
      messageType: 'voice',
      audioData,
      audioDurationSec: cleanDuration,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'matches', match.id), {
      lastMessageText: previewText,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function adminUpdateAceStatus(
  targetUid: string,
  isAdminAce: boolean,
  aceTitle: string
): Promise<void> {
  const path = `students/${targetUid}`;
  try {
    await updateDoc(doc(db, 'students', targetUid), {
      isAdminAce,
      aceTitle: isAdminAce ? clampText(aceTitle, BLUEPRINT_LIMITS.aceTitleMax) : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminResetAllAces(aceStudents: StudentProfile[]): Promise<void> {
  if (aceStudents.length === 0) return;
  try {
    for (let i = 0; i < aceStudents.length; i += BATCH_CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const student of aceStudents.slice(i, i + BATCH_CHUNK_SIZE)) {
        batch.update(doc(db, 'students', student.uid), {
          isAdminAce: false,
          aceTitle: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'students');
  }
}

export async function adminSeedDemoStudents(
  existingStudents: StudentProfile[]
): Promise<{ added: number; removed: number }> {
  const existingUids = new Set(existingStudents.map((s) => s.uid));
  const claimedRosterUids = new Set(
    existingStudents
      .map((s) => s.claimedFromUid)
      .filter((v): v is string => Boolean(v))
  );
  const seedByUid = new Map(DEMO_STUDENTS.map((seed) => [seed.uid, seed]));

  const legacyDemoStudents = existingStudents.filter(
    (s) => s.isDemo && !DEMO_STUDENT_UIDS.has(s.uid) && !s.uid.startsWith('custom_')
  );
  const missingSeeds = DEMO_STUDENTS.filter(
    (seed) => !existingUids.has(seed.uid) && !claimedRosterUids.has(seed.uid)
  );
  const legacyTextDemoStudents = existingStudents.filter(
    (s) =>
      s.isDemo &&
      DEMO_STUDENT_UIDS.has(s.uid) &&
      !s.claimedByUid &&
      isLegacySeededBio(s.bio)
  );

  if (
    legacyDemoStudents.length === 0 &&
    missingSeeds.length === 0 &&
    legacyTextDemoStudents.length === 0
  ) {
    return { added: 0, removed: 0 };
  }

  try {
    type BatchOp = () => void;
    let currentBatch = writeBatch(db);
    let opCount = 0;
    const flushBatch = async () => {
      if (opCount > 0) {
        await currentBatch.commit();
        currentBatch = writeBatch(db);
        opCount = 0;
      }
    };
    const enqueue = async (apply: BatchOp) => {
      apply();
      opCount += 1;
      if (opCount >= BATCH_CHUNK_SIZE) {
        await flushBatch();
      }
    };

    for (const legacy of legacyDemoStudents) {
      await enqueue(() => {
        currentBatch.delete(doc(db, 'students', legacy.uid));
      });
    }

    for (const untouched of legacyTextDemoStudents) {
      const seed = seedByUid.get(untouched.uid);
      if (!seed) continue;
      await enqueue(() => {
        currentBatch.update(doc(db, 'students', untouched.uid), {
          sedarim: seed.sedarim,
          coffeeLevel: seed.coffeeLevel,
          tefilaPunctuality: seed.tefilaPunctuality,
          learningStyle: seed.learningStyle,
          favoriteMasechet: seed.favoriteMasechet,
          bio: seed.bio,
          updatedAt: serverTimestamp(),
        });
      });
    }

    for (const seed of missingSeeds) {
      await enqueue(() => {
        currentBatch.set(doc(db, 'students', seed.uid), {
          ...seed,
          lastSuperLikeDate: '',
          isDemo: true,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    }

    await flushBatch();
    return {
      added: missingSeeds.length + legacyTextDemoStudents.length,
      removed: legacyDemoStudents.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export async function adminCreateStudentCard(
  input: ProfileFormInput & { isAdminAce?: boolean; aceTitle?: string }
): Promise<string> {
  const uid = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `students/${uid}`;
  const cleanName = clampText(input.displayName, BLUEPRINT_LIMITS.displayNameMax);
  const cleanTefila = clampText(input.tefilaPunctuality, BLUEPRINT_LIMITS.tefilaMax);
  const cleanStyle = clampText(input.learningStyle, BLUEPRINT_LIMITS.learningStyleMax);
  const cleanMasechet = clampText(input.favoriteMasechet, BLUEPRINT_LIMITS.masechetMax);
  const cleanBio = clampText(input.bio, BLUEPRINT_LIMITS.bioMax);
  const cleanPhoto =
    input.photoUrl && input.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? input.photoUrl
      : CURATED_AVATARS[0].url;
  const cleanSedarim: Seder[] =
    input.sedarim.length > 0 ? input.sedarim.slice(0, 3) : ['בוקר'];
  const cleanCoffee = Math.max(1, Math.min(5, Math.round(input.coffeeLevel)));
  const cleanTags = sanitizeStudentTags(input.tags);
  const isAce = Boolean(input.isAdminAce);
  const cleanAceTitle = isAce
    ? clampText(input.aceTitle || '', BLUEPRINT_LIMITS.aceTitleMax)
    : '';

  try {
    await setDoc(doc(db, 'students', uid), {
      uid,
      displayName: cleanName.length >= 2 ? cleanName : 'תלמיד ישיבה',
      shiur: input.shiur,
      sedarim: cleanSedarim,
      coffeeLevel: cleanCoffee,
      tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : 'שעון מעורר שוויצרי',
      learningStyle: cleanStyle.length >= 2 ? cleanStyle : 'עיון עמוק ורמב"ן',
      favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : 'בבא מציעא',
      bio: cleanBio.length >= 4 ? cleanBio : 'מחפש חברותא טובה בבית המדרש.',
      photoUrl: cleanPhoto,
      tags: cleanTags,
      isAdminAce: isAce,
      aceTitle: cleanAceTitle,
      aceVoteCount: 0,
      likesReceivedCount: 0,
      superLikesReceivedCount: 0,
      lastSuperLikeDate: '',
      isDemo: true,
      isActive: true,
      availableNow: Boolean(input.availableNow),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return uid;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateStudentCard(
  targetUid: string,
  input: ProfileFormInput & { isAdminAce?: boolean; aceTitle?: string }
): Promise<void> {
  const path = `students/${targetUid}`;
  const cleanName = clampText(input.displayName, BLUEPRINT_LIMITS.displayNameMax);
  const cleanTefila = clampText(input.tefilaPunctuality, BLUEPRINT_LIMITS.tefilaMax);
  const cleanStyle = clampText(input.learningStyle, BLUEPRINT_LIMITS.learningStyleMax);
  const cleanMasechet = clampText(input.favoriteMasechet, BLUEPRINT_LIMITS.masechetMax);
  const cleanBio = clampText(input.bio, BLUEPRINT_LIMITS.bioMax);
  const cleanPhoto =
    input.photoUrl && input.photoUrl.length <= BLUEPRINT_LIMITS.photoUrlMax
      ? input.photoUrl
      : CURATED_AVATARS[0].url;
  const cleanSedarim: Seder[] =
    input.sedarim.length > 0 ? input.sedarim.slice(0, 3) : ['בוקר'];
  const cleanCoffee = Math.max(1, Math.min(5, Math.round(input.coffeeLevel)));

  const payload: Record<string, unknown> = {
    displayName: cleanName.length >= 2 ? cleanName : 'תלמיד ישיבה',
    shiur: input.shiur,
    sedarim: cleanSedarim,
    coffeeLevel: cleanCoffee,
    tefilaPunctuality: cleanTefila.length >= 2 ? cleanTefila : 'שעון מעורר שוויצרי',
    learningStyle: cleanStyle.length >= 2 ? cleanStyle : 'עיון עמוק ורמב"ן',
    favoriteMasechet: cleanMasechet.length >= 2 ? cleanMasechet : 'בבא מציעא',
    bio: cleanBio.length >= 4 ? cleanBio : 'מחפש חברותא טובה בבית המדרש.',
    photoUrl: cleanPhoto,
    updatedAt: serverTimestamp(),
  };

  if (input.tags !== undefined) {
    payload.tags = sanitizeStudentTags(input.tags);
  }

  if (typeof input.availableNow === 'boolean') {
    payload.availableNow = input.availableNow;
  }

  if (typeof input.isAdminAce === 'boolean') {
    payload.isAdminAce = input.isAdminAce;
    payload.aceTitle = input.isAdminAce
      ? clampText(input.aceTitle || '', BLUEPRINT_LIMITS.aceTitleMax)
      : '';
  }

  try {
    await updateDoc(doc(db, 'students', targetUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteStudentCard(targetUid: string): Promise<void> {
  const path = `students/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'students', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface AdminResetAdditionsResult {
  deletedSwipes: number;
  deletedAceVotes: number;
  deletedCustomCards: number;
  resetStudentsCount: number;
  deletedMatches: number;
  deletedNotifications: number;
}

export async function adminResetAllAdditions(
  students: StudentProfile[]
): Promise<AdminResetAdditionsResult> {
  try {
    const [swipesSnap, aceVotesSnap, notifsSnap, matchesSnap] = await Promise.all([
      getDocs(collection(db, 'swipes')),
      getDocs(collection(db, 'aceVotes')),
      getDocs(collection(db, 'notifications')),
      getDocs(collection(db, 'matches')),
    ]);

    const messageRefs = [];
    for (const mDoc of matchesSnap.docs) {
      const msgsSnap = await getDocs(collection(db, 'matches', mDoc.id, 'messages'));
      for (const msg of msgsSnap.docs) {
        messageRefs.push(msg.ref);
      }
    }

    let currentBatch = writeBatch(db);
    let opCount = 0;
    const flushBatch = async () => {
      if (opCount > 0) {
        await currentBatch.commit();
        currentBatch = writeBatch(db);
        opCount = 0;
      }
    };
    const enqueue = async (apply: () => void) => {
      apply();
      opCount += 1;
      if (opCount >= BATCH_CHUNK_SIZE) {
        await flushBatch();
      }
    };

    for (const msgRef of messageRefs) {
      await enqueue(() => currentBatch.delete(msgRef));
    }
    for (const mDoc of matchesSnap.docs) {
      await enqueue(() => currentBatch.delete(mDoc.ref));
    }
    for (const sDoc of swipesSnap.docs) {
      await enqueue(() => currentBatch.delete(sDoc.ref));
    }
    for (const vDoc of aceVotesSnap.docs) {
      await enqueue(() => currentBatch.delete(vDoc.ref));
    }
    for (const nDoc of notifsSnap.docs) {
      await enqueue(() => currentBatch.delete(nDoc.ref));
    }

    let deletedCustomCards = 0;
    let resetStudentsCount = 0;
    for (const student of students) {
      if (student.uid.startsWith('custom_')) {
        deletedCustomCards += 1;
        await enqueue(() => currentBatch.delete(doc(db, 'students', student.uid)));
      } else if (
        student.isAdminAce ||
        student.aceTitle ||
        (student.aceVoteCount || 0) > 0 ||
        (student.likesReceivedCount || 0) > 0 ||
        (student.superLikesReceivedCount || 0) > 0 ||
        student.lastSuperLikeDate
      ) {
        resetStudentsCount += 1;
        await enqueue(() =>
          currentBatch.update(doc(db, 'students', student.uid), {
            isAdminAce: false,
            aceTitle: '',
            aceVoteCount: 0,
            likesReceivedCount: 0,
            superLikesReceivedCount: 0,
            lastSuperLikeDate: '',
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    await flushBatch();

    return {
      deletedSwipes: swipesSnap.size,
      deletedAceVotes: aceVotesSnap.size,
      deletedCustomCards,
      resetStudentsCount,
      deletedMatches: matchesSnap.size,
      deletedNotifications: notifsSnap.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'adminResetAllAdditions');
  }
}

export async function adminClearDemoStudents(demoStudents: StudentProfile[]): Promise<void> {
  if (demoStudents.length === 0) return;
  try {
    for (let i = 0; i < demoStudents.length; i += BATCH_CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const student of demoStudents.slice(i, i + BATCH_CHUNK_SIZE)) {
        batch.delete(doc(db, 'students', student.uid));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'students');
  }
}

export async function adminSimulateIncomingLike(
  myUid: string,
  senderStudent: StudentProfile,
  isSuperLike: boolean
): Promise<void> {
  const path = 'notifications';
  try {
    const notifRef = doc(collection(db, 'notifications'));
    await setDoc(notifRef, {
      toUid: myUid,
      fromUid: senderStudent.uid,
      fromName: clampText(senderStudent.displayName, 60),
      fromShiur: senderStudent.shiur,
      fromPhotoUrl: senderStudent.photoUrl,
      type: isSuperLike ? 'incoming_superlike' : 'incoming_like',
      status: 'pending',
      matchId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface AdminAnalyticsPayload {
  swipes: SwipeRecord[];
  matches: MatchRecord[];
  aceVotes: AceVoteRecord[];
  fetchedAt: number;
}

export async function fetchAdminAnalytics(): Promise<AdminAnalyticsPayload> {
  let swipes: SwipeRecord[] = [];
  let matches: MatchRecord[] = [];
  let aceVotes: AceVoteRecord[] = [];

  try {
    const swipesSnap = await getDocs(collection(db, 'swipes'));
    swipes = swipesSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SwipeRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'swipes');
  }

  try {
    const matchesSnap = await getDocs(collection(db, 'matches'));
    matches = matchesSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MatchRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }

  try {
    const aceVotesSnap = await getDocs(collection(db, 'aceVotes'));
    aceVotes = aceVotesSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AceVoteRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'aceVotes');
  }

  return {
    swipes,
    matches,
    aceVotes,
    fetchedAt: Date.now(),
  };
}
